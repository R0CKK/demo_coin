import math
import joblib
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.model_selection import GroupKFold


def export_indian_agroforestry_training_table(roi_geojson: dict, year: int = 2025, gcs_bucket: str = "carboncoin-ml") -> str:
    """Export matched 10m AlphaEarth 64-D embeddings + 25m NASA GEDI L4A biomass footprints."""
    import ee

    roi = ee.Geometry(roi_geojson)

    emb = (
        ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL")
        .filterDate(f"{year}-01-01", f"{year + 1}-01-01")
        .filterBounds(roi)
        .mosaic()
    )

    gedi = (
        ee.ImageCollection("LARSE/GEDI/GEDI04_A_002_MONTHLY")
        .filterBounds(roi)
        .filterDate("2022-01-01", "2025-07-01")
        .map(
            lambda img: img.updateMask(
                img.select("l4_quality_flag")
                .eq(1)
                .And(img.select("algorithm_run_flag").eq(1))
                .And(img.select("agbd").gt(0))
            )
        )
        .select(["agbd", "agbd_se", "shot_number"])
        .median()
    )

    stacked = emb.addBands(gedi)
    samples = stacked.sample(
        region=roi,
        scale=25,
        numPixels=25000,
        seed=42,
        geometries=True,
    )

    task = ee.batch.Export.table.toCloudStorage(
        collection=samples,
        description=f"india_alphaearth_gedi_{year}",
        bucket=gcs_bucket,
        fileNamePrefix=f"training/india_agb_{year}",
        fileFormat="CSV",
    )
    task.start()
    return task.id


def generate_synthetic_benchmark_dataset(n_samples: int = 240, seed: int = 42) -> dict:
    """Generate deterministic spatial-block agroforestry benchmark data matching GEDI+AlphaEarth schema."""
    rng = np.random.default_rng(seed)
    n_blocks = 6
    groups = np.repeat(np.arange(n_blocks), n_samples // n_blocks)
    if groups.size < n_samples:
        groups = np.pad(groups, (0, n_samples - groups.size), mode="edge")

    # 64-D AlphaEarth embeddings + 3 baseline optical/landcover features (NDVI, NDRE, Woody%)
    alphaearth = rng.normal(0.0, 1.0, size=(n_samples, 64))
    woody_frac = np.clip(0.15 + 0.7 * (1.0 / (1.0 + np.exp(-alphaearth[:, 0]))), 0.05, 0.98)
    ndvi = np.clip(0.25 + 0.55 * woody_frac + rng.normal(0, 0.04, n_samples), 0.1, 0.92)
    ndre = np.clip(0.15 + 0.40 * woody_frac + rng.normal(0, 0.03, n_samples), 0.05, 0.75)
    baseline_x = np.column_stack([ndvi, ndre, woody_frac * 100.0])

    # True AGBD (Mg/ha) driven by nonlinear embedding structure + spatial block shift
    block_shift = (groups - 2.5) * 2.0
    agbd = np.clip(
        55.0 * woody_frac + 18.0 * np.tanh(alphaearth[:, 1] + 0.5 * alphaearth[:, 2]) + block_shift + rng.normal(0, 5.0, n_samples),
        5.0,
        220.0,
    )
    parcel_sizes_ha = rng.choice([0.5, 1.5, 5.0, 25.0], size=n_samples)
    return {
        "alphaearth_x": alphaearth,
        "baseline_x": baseline_x,
        "agbd": agbd,
        "groups": groups,
        "parcel_sizes_ha": parcel_sizes_ha,
    }


def evaluate_spatial_cv_benchmark(dataset: dict, output_model_path: str | None = None) -> dict:
    """Compare Sentinel-2/WorldCover baseline vs 64-D AlphaEarth head under GroupKFold spatial CV."""
    gkf = GroupKFold(n_splits=min(5, len(np.unique(dataset["groups"]))))
    y = dataset["agbd"]
    groups = dataset["groups"]

    preds_base = np.zeros_like(y, dtype=float)
    preds_ae = np.zeros_like(y, dtype=float)

    for train_idx, val_idx in gkf.split(dataset["alphaearth_x"], y, groups):
        base_model = RandomForestRegressor(n_estimators=50, random_state=42)
        base_model.fit(dataset["baseline_x"][train_idx], y[train_idx])
        preds_base[val_idx] = base_model.predict(dataset["baseline_x"][val_idx])

        ae_model = HistGradientBoostingRegressor(max_iter=80, max_depth=4, random_state=42)
        ae_model.fit(dataset["alphaearth_x"][train_idx], y[train_idx])
        preds_ae[val_idx] = ae_model.predict(dataset["alphaearth_x"][val_idx])

    base_rmse = float(np.sqrt(np.mean((y - preds_base) ** 2)))
    ae_rmse = float(np.sqrt(np.mean((y - preds_ae) ** 2)))
    mean_agbd = float(np.mean(y)) or 1.0
    empirical_uncertainty_pct = round(max(15.0, min(40.0, (ae_rmse / mean_agbd) * 100.0)), 2)

    by_parcel_size = {}
    for size_ha in sorted(set(dataset["parcel_sizes_ha"].tolist())):
        mask = dataset["parcel_sizes_ha"] == size_ha
        by_parcel_size[str(size_ha)] = {
            "baseline_rmse": round(float(np.sqrt(np.mean((y[mask] - preds_base[mask]) ** 2))), 3),
            "alphaearth_rmse": round(float(np.sqrt(np.mean((y[mask] - preds_ae[mask]) ** 2))), 3),
            "alphaearth_bias": round(float(np.mean(preds_ae[mask] - y[mask])), 3),
        }

    if output_model_path:
        final_model = HistGradientBoostingRegressor(max_iter=80, max_depth=4, random_state=42)
        final_model.fit(dataset["alphaearth_x"], y)
        joblib.dump(
            {
                "model": final_model,
                "empirical_uncertainty_pct": empirical_uncertainty_pct,
                "ae_rmse": ae_rmse,
                "baseline_rmse": base_rmse,
            },
            output_model_path,
        )

    return {
        "baseline_rmse": round(base_rmse, 3),
        "alphaearth_rmse": round(ae_rmse, 3),
        "empirical_uncertainty_pct": empirical_uncertainty_pct,
        "by_parcel_size_ha": by_parcel_size,
    }


if __name__ == "__main__":
    ds = generate_synthetic_benchmark_dataset()
    metrics = evaluate_spatial_cv_benchmark(ds)
    print(metrics)
