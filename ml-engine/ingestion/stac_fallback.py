from datetime import date, timedelta
import numpy as np
import planetary_computer
import pystac_client
import odc.stac
from shapely.geometry import shape
from pyproj import Geod
from ingestion.spatial_grid import build_parcel_preview_cells, safe_worldcover_int

PC_STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"


def geodesic_area_ha(geojson_polygon: dict) -> float:
    """Compute exact WGS84 geodesic area in hectares."""
    geod = Geod(ellps="WGS84")
    area_m2, _ = geod.geometry_area_perimeter(shape(geojson_polygon))
    return round(abs(area_m2) / 10000.0, 4)


def compute_worldcover_breakdown(wc_arr: np.ndarray) -> dict:
    """Compute WorldCover class percentages ignoring masked/nodata (0 or 255) pixels."""
    flat = np.asarray(wc_arr).ravel()
    valid = flat[(flat > 0) & (flat < 255)]
    total = valid.size or 1
    pct = lambda code: round(float(np.sum(valid == code)) * 100.0 / total, 2)
    return {
        "treeCoverPct": pct(10),
        "grassShrubPct": round(pct(20) + pct(30), 2),
        "croplandPct": pct(40),
        "builtUpPct": pct(50),
        "bareSoilPct": pct(60),
        "waterPct": pct(80),
        "mangrovePct": pct(95),
    }


def compute_ndvi_ndre_summary(ndvi_series: np.ndarray, ndre_series: np.ndarray) -> dict:
    """Summarize valid finite NDVI and NDRE observations across time."""
    ndvi_vals = np.asarray(ndvi_series, dtype=np.float32)
    ndre_vals = np.asarray(ndre_series, dtype=np.float32)
    ndvi_vals = ndvi_vals[np.isfinite(ndvi_vals)]
    ndre_vals = ndre_vals[np.isfinite(ndre_vals)]

    ndvi_mean = round(float(np.mean(ndvi_vals)) if ndvi_vals.size else 0.0, 3)
    ndvi_min = round(float(np.percentile(ndvi_vals, 10)) if ndvi_vals.size else 0.0, 3)
    ndvi_max = round(float(np.percentile(ndvi_vals, 90)) if ndvi_vals.size else 0.0, 3)
    ndre_mean = round(float(np.mean(ndre_vals)) if ndre_vals.size else 0.0, 3)
    return {
        "ndviMean12m": ndvi_mean,
        "ndviMin12m": ndvi_min,
        "ndviMax12m": ndvi_max,
        "ndviSeasonalityAmp": round(max(0.0, ndvi_max - ndvi_min), 3),
        "ndreMean12m": ndre_mean,
    }


def extract_stac_evidence(geojson_polygon: dict, include_spatial_preview: bool = False) -> dict:
    """Open commercial-safe Planetary Computer STAC extraction clipped to geopolygon in UTM."""
    catalog = pystac_client.Client.open(
        PC_STAC_URL,
        modifier=planetary_computer.sign_inplace,
    )
    end_dt = date.today()
    start_dt = end_dt - timedelta(days=365)

    # 1. ESA WorldCover 2021 (10m) clipped strictly to polygon in local UTM meters
    wc_items = list(
        catalog.search(
            collections=["esa-worldcover"],
            intersects=geojson_polygon,
            datetime="2021-01-01/2021-12-31",
            max_items=4,
        ).items()
    )
    if not wc_items:
        raise RuntimeError("No ESA WorldCover items found for parcel geometry.")

    wc_ds = odc.stac.load(
        wc_items,
        bands=["map"],
        geopolygon=geojson_polygon,
        crs="utm",
        resolution=10,
    )
    land_cover = compute_worldcover_breakdown(wc_ds["map"].isel(time=0).values)

    # 2. Sentinel-2 L2A 12-month NDVI & NDRE (capped to 6 scenes at 20m for bounded latency)
    s2_items = list(
        catalog.search(
            collections=["sentinel-2-l2a"],
            intersects=geojson_polygon,
            datetime=f"{start_dt.isoformat()}/{end_dt.isoformat()}",
            query={"eo:cloud_cover": {"lt": 30}},
            max_items=6,
        ).items()
    )
    if not s2_items:
        s2_items = list(
            catalog.search(
                collections=["sentinel-2-l2a"],
                intersects=geojson_polygon,
                datetime=f"{(end_dt - timedelta(days=545)).isoformat()}/{end_dt.isoformat()}",
                query={"eo:cloud_cover": {"lt": 65}},
                max_items=6,
            ).items()
        )

    if s2_items:
        s2_ds = odc.stac.load(
            s2_items,
            bands=["B04", "B05", "B08", "B8A", "SCL"],
            geopolygon=geojson_polygon,
            crs="utm",
            resolution=20,
            groupby="solar_day",
        )
        valid = s2_ds["SCL"].isin([4, 5, 6, 7])
        nir = s2_ds["B08"].where(valid).astype("float32")
        red = s2_ds["B04"].where(valid).astype("float32")
        re1 = s2_ds["B05"].where(valid).astype("float32")
        re4 = s2_ds["B8A"].where(valid).astype("float32")

        ndvi_grid = (nir - red) / (nir + red + 1e-6)
        ndvi_t = ndvi_grid.mean(dim=("x", "y"), skipna=True).values
        ndre_t = ((re4 - re1) / (re4 + re1 + 1e-6)).mean(dim=("x", "y"), skipna=True).values
        veg_summary = compute_ndvi_ndre_summary(ndvi_t, ndre_t)
        ndvi_mean_2d = ndvi_grid.mean(dim="time", skipna=True).values
    else:
        veg_summary = compute_ndvi_ndre_summary(np.array([]), np.array([]))
        ndvi_mean_2d = None

    spatial_preview: list[dict] = []
    if include_spatial_preview:
        wc_2d = np.asarray(wc_ds["map"].isel(time=0).values)
        parcel_shape = shape(geojson_polygon)
        minx, miny, maxx, maxy = parcel_shape.bounds
        span_x = max(maxx - minx, 1e-6)
        span_y = max(maxy - miny, 1e-6)
        h_wc, w_wc = wc_2d.shape[-2], wc_2d.shape[-1]
        for cell in build_parcel_preview_cells(geojson_polygon, grid_n=6):
            fx = max(0.0, min(0.999, (cell["centroidLon"] - minx) / span_x))
            fy = max(0.0, min(0.999, (maxy - cell["centroidLat"]) / span_y))
            rw = min(h_wc - 1, max(0, int(fy * h_wc)))
            cw = min(w_wc - 1, max(0, int(fx * w_wc)))
            wc_val = int(wc_2d[rw, cw]) if wc_2d.size else 30
            ndvi_cell = veg_summary["ndviMean12m"]
            if ndvi_mean_2d is not None and ndvi_mean_2d.size:
                hs, ws = ndvi_mean_2d.shape[-2], ndvi_mean_2d.shape[-1]
                rs = min(hs - 1, max(0, int(fy * hs)))
                cs = min(ws - 1, max(0, int(fx * ws)))
                raw_ndvi = float(ndvi_mean_2d[rs, cs])
                if np.isfinite(raw_ndvi):
                    ndvi_cell = round(raw_ndvi, 3)
            spatial_preview.append(
                {
                    "geometry": cell["geometry"],
                    "wcClass": safe_worldcover_int(wc_val if wc_val not in (0, 255) else 30),
                    "ndvi": ndvi_cell,
                    "canopyHeightM": None,
                }
            )

    return {
        "analysis_date": end_dt.isoformat(),
        "parcel_area_ha": geodesic_area_ha(geojson_polygon),
        "degraded_reasons": ["STAC_NO_HANSEN_5YR", "STAC_NO_CHM"],
        "land_cover": land_cover,
        "vegetation_evidence": {
            **veg_summary,
            "canopyHeightMeanM": None,
            "canopyHeightP90M": None,
            "recentForestLossPct5yr": None,
            "claimConsistencyScore": 0.0,
        },
        "viirs_thermal_count": 0,
        "spatial_preview": spatial_preview,
        "data_sources": [
            "Planetary Computer: sentinel-2-l2a",
            "Planetary Computer: esa-worldcover",
        ],
    }
