from datetime import date, timedelta
import ee


def _mask_s2_clouds(img: ee.Image) -> ee.Image:
    # SCL valid land/vegetation/water/unclassified classes: 4, 5, 6, 7
    scl = img.select("SCL")
    mask = scl.eq(4).Or(scl.eq(5)).Or(scl.eq(6)).Or(scl.eq(7))
    return img.updateMask(mask)


def _add_indices(img: ee.Image) -> ee.Image:
    ndvi = img.normalizedDifference(["B8", "B4"]).rename("NDVI")
    ndre = img.normalizedDifference(["B8A", "B5"]).rename("NDRE")
    return img.addBands([ndvi, ndre])


def parse_gee_result(raw: dict, analysis_date: str) -> dict:
    """Parse batched GEE ee.Dictionary output into canonical evidence schema."""
    hist = raw.get("wc_hist") or {}
    total_px = sum(hist.values()) or 1
    pct = lambda code: round(100.0 * hist.get(str(code), 0) / total_px, 2)

    wc_water = pct(80)
    jrc_water = float(raw.get("jrc_water") or 0.0) * 100.0

    land_cover = {
        "treeCoverPct": pct(10),
        "grassShrubPct": round(pct(20) + pct(30), 2),
        "croplandPct": pct(40),
        "builtUpPct": pct(50),
        "bareSoilPct": pct(60),
        "waterPct": round(max(wc_water, jrc_water), 2),
        "mangrovePct": pct(95),
    }

    ndvi_stats = raw.get("ndvi_stats") or {}
    ndvi_min = round(float(ndvi_stats.get("NDVI_p10") or 0.0), 3)
    ndvi_max = round(float(ndvi_stats.get("NDVI_p90") or 0.0), 3)
    ndvi_mean = round(float(ndvi_stats.get("NDVI_mean") or 0.0), 3)
    ndre_mean = round(float(raw.get("ndre_mean") or 0.0), 3)
    chm_stats = raw.get("chm_stats") or {}

    return {
        "analysis_date": analysis_date,
        "parcel_area_ha": round(float(raw.get("area_ha") or 0.0), 4),
        "degraded_reasons": [],
        "land_cover": land_cover,
        "vegetation_evidence": {
            "ndviMean12m": ndvi_mean,
            "ndviMin12m": ndvi_min,
            "ndviMax12m": ndvi_max,
            "ndviSeasonalityAmp": round(max(0.0, ndvi_max - ndvi_min), 3),
            "ndreMean12m": ndre_mean,
            "canopyHeightMeanM": round(float(chm_stats.get("chm_mean") or 0.0), 2),
            "canopyHeightP90M": round(float(chm_stats.get("chm_p90") or 0.0), 2),
            "recentForestLossPct5yr": round(float(raw.get("recent_loss") or 0.0) * 100.0, 2),
            "claimConsistencyScore": 0.0,
        },
        "viirs_thermal_count": int(raw.get("firms_fire_pixels") or 0),
        "data_sources": [
            "ESA/WorldCover/v200",
            "JRC/GSW1_4/GlobalSurfaceWater",
            "COPERNICUS/S2_SR_HARMONIZED",
            "users/nlang/ETH_GlobalCanopyHeight_2020_10m_v1",
            "UMD/hansen/global_forest_change_2025_v1_13",
            "FIRMS",
        ],
    }


def extract_gee_evidence(geojson_polygon: dict) -> dict:
    """Single-RPC batched Earth Engine extraction for a parcel polygon."""
    geom = ee.Geometry(geojson_polygon)
    end_dt = date.today()
    start_dt = end_dt - timedelta(days=365)

    wc = ee.ImageCollection("ESA/WorldCover/v200").first().select("Map")
    wc_hist = wc.reduceRegion(
        reducer=ee.Reducer.frequencyHistogram(),
        geometry=geom,
        scale=10,
        maxPixels=1e7,
    ).get("Map")

    jrc_water = (
        ee.Image("JRC/GSW1_4/GlobalSurfaceWater")
        .select("occurrence")
        .gte(50)
        .reduceRegion(ee.Reducer.mean(), geom, scale=30, maxPixels=1e7)
        .get("occurrence")
    )

    s2_strict = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geom)
        .filterDate(start_dt.isoformat(), end_dt.isoformat())
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 30))
        .map(_mask_s2_clouds)
        .map(_add_indices)
    )
    s2_relaxed = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geom)
        .filterDate((end_dt - timedelta(days=545)).isoformat(), end_dt.isoformat())
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 65))
        .map(_mask_s2_clouds)
        .map(_add_indices)
    )
    s2 = ee.ImageCollection(ee.Algorithms.If(s2_strict.size().gt(0), s2_strict, s2_relaxed))

    ndvi_stats = ee.Algorithms.If(
        s2.size().gt(0),
        s2.select("NDVI")
        .reduce(ee.Reducer.mean().combine(ee.Reducer.percentile([10, 90]), sharedInputs=True))
        .reduceRegion(ee.Reducer.mean(), geom, scale=10, maxPixels=1e7),
        ee.Dictionary({"NDVI_mean": 0.0, "NDVI_p10": 0.0, "NDVI_p90": 0.0}),
    )

    ndre_mean = ee.Algorithms.If(
        s2.size().gt(0),
        s2.select("NDRE").mean().reduceRegion(ee.Reducer.mean(), geom, scale=20, maxPixels=1e7).get("NDRE"),
        0.0,
    )

    eth_chm = ee.Image("users/nlang/ETH_GlobalCanopyHeight_2020_10m_v1").rename("chm")
    chm_stats = eth_chm.reduceRegion(
        reducer=ee.Reducer.mean().combine(ee.Reducer.percentile([90]), sharedInputs=True),
        geometry=geom,
        scale=10,
        maxPixels=1e7,
    )

    hansen = ee.Image("UMD/hansen/global_forest_change_2025_v1_13")
    lossyear_cutoff = max(1, (end_dt.year - 2000) - 5)
    recent_loss = (
        hansen.select("lossyear")
        .gte(lossyear_cutoff)
        .unmask(0)
        .reduceRegion(ee.Reducer.mean(), geom, scale=30, maxPixels=1e7)
        .get("lossyear")
    )

    # FIRMS asset uses daily images; count active high-confidence fire pixels, not image count
    firms = (
        ee.ImageCollection("FIRMS")
        .filterBounds(geom.buffer(500))
        .filterDate(start_dt.isoformat(), end_dt.isoformat())
        .map(lambda img: img.select("T21").updateMask(img.select("confidence").gte(70).And(img.select("T21").gte(325))).gt(0))
        .sum()
        .reduceRegion(ee.Reducer.sum(), geom.buffer(500), scale=1000, maxPixels=1e6)
        .get("T21")
    )

    payload = ee.Dictionary(
        {
            "area_ha": geom.area(maxError=1).divide(10000),
            "wc_hist": wc_hist,
            "jrc_water": jrc_water,
            "ndvi_stats": ndvi_stats,
            "ndre_mean": ndre_mean,
            "chm_stats": chm_stats,
            "recent_loss": recent_loss,
            "firms_fire_pixels": firms,
        }
    ).getInfo()

    return parse_gee_result(payload, end_dt.isoformat())
