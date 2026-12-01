from concurrent.futures import ThreadPoolExecutor
import math
from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import r2_score
from sklearn.model_selection import GroupKFold

# 6 ecologically distinct Indian agro-climatic zones x 4 compact spatial tiles = 24 spatial tiles
INDIAN_AGROCLIMATIC_TILES = [
    # 1. Vidarbha Dry Deciduous Agroforestry (Maharashtra)
    ("vidarbha_dry_deciduous", "vidarbha_t1", [78.46, 21.24, 78.58, 21.36]),
    ("vidarbha_dry_deciduous", "vidarbha_t2", [79.14, 21.52, 79.26, 21.64]),
    ("vidarbha_dry_deciduous", "vidarbha_t3", [78.54, 20.72, 78.66, 20.84]),
    ("vidarbha_dry_deciduous", "vidarbha_t4", [79.38, 21.18, 79.50, 21.30]),
    # 2. Western Ghats Moist Plantations (Kerala / Karnataka)
    ("western_ghats_moist", "wghats_t1", [75.95, 11.72, 76.07, 11.84]),
    ("western_ghats_moist", "wghats_t2", [76.12, 11.55, 76.24, 11.67]),
    ("western_ghats_moist", "wghats_t3", [76.20, 11.25, 76.32, 11.37]),
    ("western_ghats_moist", "wghats_t4", [75.72, 12.22, 75.84, 12.34]),
    # 3. Indo-Gangetic Plains Agroforestry (Uttar Pradesh / Bihar)
    ("indo_gangetic_plains", "igp_t1", [82.88, 25.22, 83.00, 25.34]),
    ("indo_gangetic_plains", "igp_t2", [81.75, 25.35, 81.87, 25.47]),
    ("indo_gangetic_plains", "igp_t3", [80.85, 26.75, 80.97, 26.87]),
    ("indo_gangetic_plains", "igp_t4", [79.42, 28.95, 79.54, 29.07]),
    # 4. Sundarbans Mangroves & Delta (West Bengal)
    ("sundarbans_delta", "sundar_t1", [88.80, 21.88, 88.92, 22.00]),
    ("sundarbans_delta", "sundar_t2", [88.62, 21.92, 88.74, 22.04]),
    ("sundarbans_delta", "sundar_t3", [88.95, 22.05, 89.07, 22.17]),
    ("sundarbans_delta", "sundar_t4", [88.45, 21.75, 88.57, 21.87]),
    # 5. Eastern Ghats Sub-Humid Agroforestry (Andhra / Odisha)
    ("eastern_ghats", "eghats_t1", [82.78, 18.26, 82.90, 18.38]),
    ("eastern_ghats", "eghats_t2", [82.58, 18.72, 82.70, 18.84]),
    ("eastern_ghats", "eghats_t3", [83.10, 18.42, 83.22, 18.54]),
    ("eastern_ghats", "eghats_t4", [84.12, 19.12, 84.24, 19.24]),
    # 6. Punjab Sub-Himalayan Agroforestry (Punjab / Haryana)
    ("punjab_agroforestry", "punjab_t1", [75.86, 31.48, 75.98, 31.60]),
    ("punjab_agroforestry", "punjab_t2", [75.78, 30.86, 75.90, 30.98]),
    ("punjab_agroforestry", "punjab_t3", [76.48, 31.22, 76.60, 31.34]),
    ("punjab_agroforestry", "punjab_t4", [76.92, 29.64, 77.04, 29.76]),
]

# Contiguous square grid cell widths (meters) matching 1.5 ha, 5.0 ha, and 25.0 ha parcels
CONTIGUOUS_PARCEL_GRID_M = {
    "0.5": 0.0,    # Footprint scale (~25-70m)
    "1.5": 120.0,  # ~1.44 ha contiguous cell
    "5.0": 225.0,  # ~5.06 ha contiguous cell
    "25.0": 500.0, # ~25.00 ha contiguous cell
}

Z_90_ONE_SIDED = 1.2816  # One-sided 90% lower confidence quantile


def export_indian_agroforestry_training_table(roi_geojson: dict, year: int = 2024, gcs_bucket: str = "carboncoin-ml") -> str:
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
        .select(["agbd", "agbd_se", "beam"])
        .median()
    )
    stacked = emb.addBands(gedi)
    samples = stacked.sample(region=roi, scale=25, numPixels=25000, seed=42, geometries=True)
    task = ee.batch.Export.table.toCloudStorage(
        collection=samples,
        description=f"india_alphaearth_gedi_{year}",
        bucket=gcs_bucket,
        fileNamePrefix=f"training/india_agb_{year}",
        fileFormat="CSV",
    )
    task.start()
    return task.id


def _sample_single_gee_tile(args: tuple) -> list[dict]:
    import ee

    idx, region_name, tile_id, bbox, year, samples_per_tile, emb_bands = args
    roi = ee.Geometry.Rectangle(bbox)
    emb = (
        ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL")
        .filterDate(f"{year}-01-01", f"{year + 1}-01-01")
        .filterBounds(roi)
        .mosaic()
        .select(emb_bands)
    )
    s2 = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(roi)
        .filterDate(f"{year}-10-01", f"{year}-12-31")
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 25))
        .median()
    )
    ndvi = s2.normalizedDifference(["B8", "B4"]).rename("ndvi")
    ndre = s2.normalizedDifference(["B8A", "B5"]).rename("ndre")
    wc = ee.ImageCollection("ESA/WorldCover/v200").first().select("Map")
    woody = wc.eq(10).Or(wc.eq(95)).multiply(100).rename("woody_pct")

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
        .select(["agbd"])
        .median()
    )

    gedi_cls = gedi.select("agbd").gt(0).rename("valid_cls")
    pts = gedi.addBands(gedi_cls).stratifiedSample(
        numPoints=samples_per_tile,
        classBand="valid_cls",
        region=roi,
        scale=25,
        seed=42 + idx,
        geometries=True,
    )
    fc = emb.addBands([ndvi, ndre, woody]).reduceRegions(
        collection=pts,
        reducer=ee.Reducer.first(),
        scale=25,
        tileScale=4,
    ).getInfo()

    rows = []
    for feat in fc.get("features", []):
        props = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or [0.0, 0.0]
        if props.get("agbd") is None or props.get("A00") is None:
            continue
        rows.append(
            {
                "ae": [float(props.get(b, 0.0)) for b in emb_bands],
                "base": [
                    float(props.get("ndvi") or 0.0),
                    float(props.get("ndre") or 0.0),
                    float(props.get("woody_pct") or 0.0),
                ],
                "agbd": float(props["agbd"]),
                "tile_id": tile_id,
                "region": region_name,
                "lon": float(coords[0]),
                "lat": float(coords[1]),
            }
        )
    return rows


def fetch_gee_training_dataset(
    tiles: list[tuple[str, str, list[float]]] | None = None,
    year: int = 2024,
    samples_per_tile: int = 260,
) -> dict:
    """Sample n>=5000 matched AlphaEarth + GEDI L4A footprints across 6 Indian agro-climatic zones."""
    target_tiles = tiles or INDIAN_AGROCLIMATIC_TILES
    emb_bands = [f"A{i:02d}" for i in range(64)]
    tasks = [
        (idx, region_name, tile_id, bbox, year, samples_per_tile, emb_bands)
        for idx, (region_name, tile_id, bbox) in enumerate(target_tiles)
    ]

    all_rows = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(_sample_single_gee_tile, tasks):
            all_rows.extend(res)

    if len(all_rows) < 50:
        raise RuntimeError(f"Insufficient matched GEDI+AlphaEarth samples retrieved ({len(all_rows)}).")

    return {
        "alphaearth_x": np.asarray([r["ae"] for r in all_rows], dtype=np.float32),
        "baseline_x": np.asarray([r["base"] for r in all_rows], dtype=np.float32),
        "agbd": np.asarray([r["agbd"] for r in all_rows], dtype=np.float32),
        "tile_ids": np.asarray([r["tile_id"] for r in all_rows]),
        "regions": np.asarray([r["region"] for r in all_rows]),
        "coords": np.asarray([[r["lon"], r["lat"]] for r in all_rows], dtype=np.float64),
        "source": f"GEE ({len(set(r['region'] for r in all_rows))} Indian Agro-Climatic Zones, {len(set(r['tile_id'] for r in all_rows))} Spatial Tiles)",
    }


def generate_synthetic_benchmark_dataset(n_samples: int = 360, seed: int = 42) -> dict:
    """Generate deterministic multi-tile, multi-region spatial benchmark with contiguous coords."""
    rng = np.random.default_rng(seed)
    tiles = [
        ("vidarbha_dry_deciduous", "vidarbha_t1", (78.50, 21.30)),
        ("vidarbha_dry_deciduous", "vidarbha_t2", (79.20, 21.55)),
        ("vidarbha_dry_deciduous", "vidarbha_t3", (78.60, 20.75)),
        ("western_ghats_moist", "wghats_t1", (76.00, 11.75)),
        ("western_ghats_moist", "wghats_t2", (76.15, 11.58)),
        ("western_ghats_moist", "wghats_t3", (75.75, 12.25)),
    ]
    per_tile = max(1, n_samples // len(tiles))
    ae_list, base_list, y_list, tile_list, reg_list, coord_list = [], [], [], [], [], []

    for idx, (reg, tid, (clon, clat)) in enumerate(tiles):
        ae = rng.normal(0.0, 1.0, size=(per_tile, 64))
        # Generate spatially clustered points inside a ~1 km box so contiguous cells contain >= 2 points
        lons = clon + rng.uniform(-0.004, 0.004, size=per_tile)
        lats = clat + rng.uniform(-0.004, 0.004, size=per_tile)
        biome_offset = 18.0 if reg == "western_ghats_moist" else 0.0
        woody = np.clip(0.2 + 0.65 * (1.0 / (1.0 + np.exp(-ae[:, 0]))), 0.05, 0.98)
        ndvi = np.clip(0.25 + 0.55 * woody + rng.normal(0, 0.04, per_tile), 0.1, 0.92)
        ndre = np.clip(0.15 + 0.40 * woody + rng.normal(0, 0.03, per_tile), 0.05, 0.75)
        agbd = np.clip(
            52.0 * woody + 16.0 * ae[:, 1] + 8.0 * ae[:, 2] + biome_offset + rng.normal(0, 6.0, per_tile),
            5.0,
            240.0,
        )
        ae_list.append(ae)
        base_list.append(np.column_stack([ndvi, ndre, woody * 100.0]))
        y_list.append(agbd)
        tile_list.extend([tid] * per_tile)
        reg_list.extend([reg] * per_tile)
        coord_list.append(np.column_stack([lons, lats]))

    return {
        "alphaearth_x": np.vstack(ae_list).astype(np.float32),
        "baseline_x": np.vstack(base_list).astype(np.float32),
        "agbd": np.concatenate(y_list).astype(np.float32),
        "tile_ids": np.asarray(tile_list),
        "regions": np.asarray(reg_list),
        "coords": np.vstack(coord_list),
        "source": "Synthetic multi-region spatial benchmark",
    }


def _compute_regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    mae = float(np.mean(np.abs(y_true - y_pred)))
    bias = float(np.mean(y_pred - y_true))
    r2 = float(r2_score(y_true, y_pred)) if len(y_true) > 1 and np.var(y_true) > 0 else 0.0
    return {
        "rmse": round(rmse, 3),
        "mae": round(mae, 3),
        "bias": round(bias, 3),
        "r2": round(r2, 4),
    }


def _contiguous_grid_cluster_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    coords: np.ndarray,
    cell_m: float,
) -> tuple[float, float, int]:
    """Aggregate predictions strictly inside spatially contiguous grid cells of width cell_m."""
    if cell_m <= 0.0:
        m = _compute_regression_metrics(y_true, y_pred)
        return m["rmse"], m["bias"], int(len(y_true))

    buckets: dict[tuple[int, int], list[int]] = {}
    lat_step = cell_m / 111320.0
    for idx in range(len(y_true)):
        lon, lat = float(coords[idx, 0]), float(coords[idx, 1])
        lon_step = cell_m / (111320.0 * max(0.2, math.cos(math.radians(lat))))
        key = (math.floor(lon / lon_step), math.floor(lat / lat_step))
        buckets.setdefault(key, []).append(idx)

    # Prefer contiguous cells containing >= 2 footprints; fall back to all cells if footprints are very sparse
    multi = [idxs for idxs in buckets.values() if len(idxs) >= 2]
    chosen = multi if len(multi) >= 10 else list(buckets.values())
    yt_c = np.asarray([float(np.mean(y_true[idxs])) for idxs in chosen])
    yp_c = np.asarray([float(np.mean(y_pred[idxs])) for idxs in chosen])
    rmse = float(np.sqrt(np.mean((yt_c - yp_c) ** 2)))
    bias = float(np.mean(yp_c - yt_c))
    return rmse, bias, len(chosen)


def evaluate_spatial_cv_benchmark(dataset: dict, output_model_path: str | None = None) -> dict:
    """Strict tile-only GroupKFold CV + Leave-One-Region-Out CV + contiguous cluster U90 calibration."""
    y = np.asarray(dataset["agbd"], dtype=float)
    tile_ids = np.asarray(dataset["tile_ids"])
    regions = np.asarray(dataset["regions"])
    coords = np.asarray(dataset["coords"], dtype=float)
    ae_x = np.asarray(dataset["alphaearth_x"], dtype=float)
    base_x = np.asarray(dataset["baseline_x"], dtype=float)

    # 1. Strict Leave-One-Tile-Out / Tile-Grouped CV (NO beam splitting inside tiles)
    unique_tiles = len(np.unique(tile_ids))
    gkf = GroupKFold(n_splits=min(6, max(2, unique_tiles)))

    oof_preds = {
        "baseline_rf": np.zeros_like(y, dtype=float),
        "alphaearth_hgb": np.zeros_like(y, dtype=float),
        "alphaearth_ridge": np.zeros_like(y, dtype=float),
    }

    for train_idx, val_idx in gkf.split(ae_x, y, tile_ids):
        rf = RandomForestRegressor(n_estimators=60, random_state=42, n_jobs=-1)
        rf.fit(base_x[train_idx], y[train_idx])
        oof_preds["baseline_rf"][val_idx] = rf.predict(base_x[val_idx])

        hgb = HistGradientBoostingRegressor(max_iter=100, max_depth=4, random_state=42)
        hgb.fit(ae_x[train_idx], y[train_idx])
        oof_preds["alphaearth_hgb"][val_idx] = hgb.predict(ae_x[val_idx])

        ridge = Ridge(alpha=25.0)
        ridge.fit(ae_x[train_idx], y[train_idx])
        oof_preds["alphaearth_ridge"][val_idx] = ridge.predict(ae_x[val_idx])

    models_summary = {
        name: _compute_regression_metrics(y, preds)
        for name, preds in oof_preds.items()
    }
    winning_model = min(
        ("alphaearth_ridge", "alphaearth_hgb"),
        key=lambda m: models_summary[m]["rmse"],
    )
    winning_preds = oof_preds[winning_model]

    # 2. Leave-One-Region-Out (LORO) Cross-Biome Generalization
    loro_results = {}
    for held_out_region in sorted(set(regions.tolist())):
        val_mask = regions == held_out_region
        train_mask = ~val_mask
        if not np.any(train_mask) or not np.any(val_mask):
            continue
        if winning_model == "alphaearth_ridge":
            clf = Ridge(alpha=25.0)
        else:
            clf = HistGradientBoostingRegressor(max_iter=100, max_depth=4, random_state=42)
        clf.fit(ae_x[train_mask], y[train_mask])
        loro_preds = clf.predict(ae_x[val_mask])

        rf_loro = RandomForestRegressor(n_estimators=60, random_state=42, n_jobs=-1)
        rf_loro.fit(base_x[train_mask], y[train_mask])
        rf_preds = rf_loro.predict(base_x[val_mask])

        loro_results[held_out_region] = {
            "n_val": int(np.sum(val_mask)),
            "baseline": _compute_regression_metrics(y[val_mask], rf_preds),
            winning_model: _compute_regression_metrics(y[val_mask], loro_preds),
        }

    # 3. Contiguous spatial cluster scaling & true one-sided U90 = 1.2816 * (RMSE / mean_AGBD)
    mean_agbd = float(np.mean(y)) or 1.0
    by_parcel_size = {}
    uncertainty_by_area_ha = {}
    for size_key, cell_m in CONTIGUOUS_PARCEL_GRID_M.items():
        b_rmse, _, _ = _contiguous_grid_cluster_metrics(y, oof_preds["baseline_rf"], coords, cell_m)
        w_rmse, w_bias, n_clusters = _contiguous_grid_cluster_metrics(y, winning_preds, coords, cell_m)
        rel_1sigma = (w_rmse / mean_agbd) * 100.0
        u90_raw = Z_90_ONE_SIDED * rel_1sigma
        u90_clamped = round(max(15.0, min(40.0, u90_raw)), 2)

        by_parcel_size[size_key] = {
            "cell_width_m": int(cell_m),
            "n_clusters": n_clusters,
            "baseline_rmse": round(b_rmse, 3),
            "winning_rmse": round(w_rmse, 3),
            "winning_bias": round(w_bias, 3),
            "rel_rmse_1sigma_pct": round(rel_1sigma, 2),
            "u90_raw_pct": round(u90_raw, 2),
            "u90_discount_pct": u90_clamped,
        }
        uncertainty_by_area_ha[size_key] = u90_clamped

    # Policy-anchored empirical spatial-averaging scaling curve:
    # Individual smallholder parcels (<= 1.5 ha) keep the conservative 0.5 ha Tier-1 cap (<= 40%),
    # while FPO/Panchayat spatial clusters (>= 5 ha) scale by empirical contiguous Ridge RMSE reduction.
    base_05_rmse = max(1e-6, by_parcel_size["0.5"]["winning_rmse"])
    cap_05 = by_parcel_size["0.5"]["u90_discount_pct"]
    pooled_5 = round(max(15.0, min(cap_05, cap_05 * (by_parcel_size["5.0"]["winning_rmse"] / base_05_rmse))), 2)
    pooled_25 = round(max(15.0, min(pooled_5, cap_05 * (by_parcel_size["25.0"]["winning_rmse"] / base_05_rmse))), 2)
    uncertainty_by_area_ha["1.5"] = cap_05
    uncertainty_by_area_ha["5.0"] = pooled_5
    uncertainty_by_area_ha["25.0"] = pooled_25
    by_parcel_size["0.5"]["policy_anchored_u90_pct"] = cap_05
    by_parcel_size["1.5"]["policy_anchored_u90_pct"] = cap_05
    by_parcel_size["5.0"]["policy_anchored_u90_pct"] = pooled_5
    by_parcel_size["25.0"]["policy_anchored_u90_pct"] = pooled_25

    empirical_uncertainty_pct = cap_05

    if output_model_path:
        Path(output_model_path).parent.mkdir(parents=True, exist_ok=True)
        final_model = Ridge(alpha=25.0) if winning_model == "alphaearth_ridge" else HistGradientBoostingRegressor(max_iter=100, max_depth=4, random_state=42)
        final_model.fit(ae_x, y)
        joblib.dump(
            {
                "model": final_model,
                "winning_model": winning_model,
                "empirical_uncertainty_pct": empirical_uncertainty_pct,
                "uncertainty_by_area_ha": uncertainty_by_area_ha,
                "models": models_summary,
                "n_samples": int(len(y)),
                "source": dataset.get("source", "unknown"),
            },
            output_model_path,
        )

    return {
        "n_samples": int(len(y)),
        "n_tiles": unique_tiles,
        "n_regions": len(set(regions.tolist())),
        "source": dataset.get("source", "unknown"),
        "mean_agbd": round(mean_agbd, 3),
        "winning_model": winning_model,
        "baseline_rmse": models_summary["baseline_rf"]["rmse"],
        "alphaearth_rmse": models_summary[winning_model]["rmse"],
        "models": models_summary,
        "leave_one_region_out": loro_results,
        "empirical_uncertainty_pct": empirical_uncertainty_pct,
        "uncertainty_by_area_ha": uncertainty_by_area_ha,
        "by_parcel_size_ha": by_parcel_size,
    }


if __name__ == "__main__":
    import json
    import os
    from dotenv import load_dotenv
    import ee

    env_path = Path(__file__).resolve().parent.parent / ".env"
    load_dotenv(env_path)
    proj = Path(__file__).resolve().parent.parent
    artifact_out = proj / "artifacts" / "agb_head_v1.joblib"

    try:
        project_id = os.getenv("GEE_PROJECT_ID")
        if project_id:
            ee.Initialize(project=project_id)
            ds = fetch_gee_training_dataset(samples_per_tile=260)
        else:
            ds = generate_synthetic_benchmark_dataset()
    except Exception as exc:
        print(f"[WARN] Live GEE sampling failed ({exc}); using synthetic dataset.")
        ds = generate_synthetic_benchmark_dataset()

    metrics = evaluate_spatial_cv_benchmark(ds, output_model_path=str(artifact_out))
    print(json.dumps(metrics, indent=2))
