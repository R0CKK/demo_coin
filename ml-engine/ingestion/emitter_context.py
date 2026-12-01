from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
import json
import math
import time
import httpx
from shapely.geometry import LineString, Polygon, shape
from pyproj import Geod
from config import settings

_CLIMATE_TRACE_CACHE: dict[str, tuple[float, list[dict]]] = {}
_CACHE_TTL_SECONDS = 6 * 3600


def _read_pg_emitter_cache(cache_key: str) -> list[dict] | None:
    if not settings.database_url:
        return None
    try:
        import psycopg
        with psycopg.connect(settings.database_url, connect_timeout=2) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT payload_json, fetched_at FROM emitter_cache WHERE cache_key = %s",
                    (cache_key,),
                )
                row = cur.fetchone()
                if not row:
                    return None
                payload_json, fetched_at = row
                age_sec = (datetime.now(timezone.utc) - fetched_at).total_seconds()
                if age_sec < _CACHE_TTL_SECONDS:
                    return payload_json if isinstance(payload_json, list) else json.loads(payload_json)
    except Exception:
        return None
    return None


def _write_pg_emitter_cache(cache_key: str, sources: list[dict]) -> None:
    if not settings.database_url or not sources:
        return
    try:
        import psycopg
        with psycopg.connect(settings.database_url, connect_timeout=2) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO emitter_cache (cache_key, payload_json, fetched_at)
                    VALUES (%s, %s::jsonb, NOW())
                    ON CONFLICT (cache_key) DO UPDATE
                    SET payload_json = EXCLUDED.payload_json, fetched_at = NOW()
                    """,
                    (cache_key, json.dumps(sources)),
                )
            conn.commit()
    except Exception:
        pass


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def _geodesic_area_m2(geom) -> float:
    geod = Geod(ellps="WGS84")
    area_m2, _ = geod.geometry_area_perimeter(geom)
    return abs(area_m2)


def compute_osm_industrial_overlap_pct(parcel_geom, overpass_elements: list[dict]) -> tuple[float, list[dict]]:
    """Compute true geometric polygon intersection % against OSM industrial/power shapes."""
    parcel_area = max(_geodesic_area_m2(parcel_geom), 1.0)
    centroid = parcel_geom.centroid
    overlap_area = 0.0
    nearby_facilities: list[dict] = []

    for el in overpass_elements:
        tags = el.get("tags") or {}
        pts = [(pt["lon"], pt["lat"]) for pt in (el.get("geometry") or []) if "lon" in pt and "lat" in pt]

        el_geom = None
        if len(pts) >= 4 and pts[0] == pts[-1]:
            el_geom = Polygon(pts)
        elif len(pts) >= 3:
            el_geom = Polygon(pts + [pts[0]])
        elif len(pts) >= 2:
            el_geom = LineString(pts).buffer(0.0002)

        if el_geom is not None and not el_geom.is_empty:
            inter = parcel_geom.intersection(el_geom)
            if not inter.is_empty:
                overlap_area += _geodesic_area_m2(inter)
            c = el_geom.centroid
            clat, clon = c.y, c.x
        else:
            center = el.get("center") or {}
            clat = center.get("lat", centroid.y)
            clon = center.get("lon", centroid.x)

        nearby_facilities.append(
            {
                "name": tags.get("name", "Industrial / Power Facility"),
                "sector": tags.get("power") or tags.get("industrial") or tags.get("landuse") or "industrial",
                "distanceKm": _haversine_km(centroid.y, centroid.x, clat, clon),
                "annualCo2eTons": None,
                "source": "OpenStreetMap",
                "latitude": round(float(clat), 5),
                "longitude": round(float(clon), 5),
            }
        )

    overlap_pct = round(min(100.0, (overlap_area / parcel_area) * 100.0), 2)
    return overlap_pct, nearby_facilities


def _fetch_india_climate_trace_sources() -> list[dict]:
    """Fetch and cache Climate TRACE v7 India sources (in-memory + optional Postgres emitter_cache)."""
    now = time.time()
    cached = _CLIMATE_TRACE_CACHE.get("IND")
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    pg_cached = _read_pg_emitter_cache("climate_trace_IND")
    if pg_cached:
        _CLIMATE_TRACE_CACHE["IND"] = (now, pg_cached)
        return pg_cached

    url = f"{settings.climate_trace_base_url}/sources"
    current_year = date.today().year
    sources: list[dict] = []
    for query_year in (current_year, current_year - 1):
        resp = httpx.get(
            url,
            params={
                "gadmId": "IND",
                "year": query_year,
                "gas": "co2e_100yr",
                "sectors": "power,manufacturing",
                "limit": 500,
            },
            timeout=6.0,
        )
        if resp.status_code != 200:
            continue
        payload = resp.json()
        sources = payload if isinstance(payload, list) else payload.get("sources", [])
        if sources:
            break

    if not sources:
        return cached[1] if cached else []

    _CLIMATE_TRACE_CACHE["IND"] = (now, sources)
    _write_pg_emitter_cache("climate_trace_IND", sources)
    return sources


def parse_climate_trace_nearby(sources: list[dict], lat: float, lon: float, radius_km: float) -> list[dict]:
    """Filter Climate TRACE v7 sources within radius_km using lowercase centroid fields."""
    results: list[dict] = []
    for src in sources:
        loc = src.get("centroid") or {}
        slat = loc.get("latitude") if "latitude" in loc else loc.get("Latitude")
        slon = loc.get("longitude") if "longitude" in loc else loc.get("Longitude")
        if slat is None or slon is None:
            continue
        dist = _haversine_km(lat, lon, float(slat), float(slon))
        if dist <= radius_km:
            results.append(
                {
                    "name": src.get("name", "Industrial Asset"),
                    "sector": src.get("subsector") or src.get("sector") or "industry",
                    "distanceKm": dist,
                    "annualCo2eTons": src.get("emissionsQuantity"),
                    "source": "Climate TRACE v7",
                    "latitude": round(float(slat), 5),
                    "longitude": round(float(slon), 5),
                }
            )
    return results


def _query_overpass(parcel_geom, lat: float, lon: float) -> tuple[float, list[dict]]:
    overpass_q = f"""
    [out:json][timeout:6];
    (
      way["landuse"="industrial"](around:1500,{lat},{lon});
      way["power"="plant"](around:5000,{lat},{lon});
      relation["power"="plant"](around:5000,{lat},{lon});
    );
    out tags center geom;
    """
    try:
        r = httpx.post(settings.overpass_url, data={"data": overpass_q}, timeout=6.0)
        if r.status_code == 200:
            elements = r.json().get("elements", [])
            if elements:
                return compute_osm_industrial_overlap_pct(parcel_geom, elements)
    except Exception:
        pass
    return 0.0, []


def _query_climate_trace(lat: float, lon: float, radius_km: float) -> list[dict]:
    try:
        ct_sources = _fetch_india_climate_trace_sources()
        return parse_climate_trace_nearby(ct_sources, lat, lon, radius_km)
    except Exception:
        return []


def fetch_area_context(geojson_polygon: dict, thermal_anomalies_12m: int, radius_km: float = 15.0) -> dict:
    """Gather informational regional emitter context concurrently without deducting neighbor emissions."""
    parcel_geom = shape(geojson_polygon)
    centroid = parcel_geom.centroid
    lat, lon = centroid.y, centroid.x
    nearby_emitters: list[dict] = []
    osm_industrial_overlap = 0.0

    executor = ThreadPoolExecutor(max_workers=2)
    try:
        osm_future = executor.submit(_query_overpass, parcel_geom, lat, lon)
        ct_future = executor.submit(_query_climate_trace, lat, lon, radius_km)
        osm_industrial_overlap, osm_facilities = osm_future.result()
        nearby_emitters.extend(osm_facilities)
        nearby_emitters.extend(ct_future.result())
    finally:
        executor.shutdown(wait=False, cancel_futures=True)

    nearby_emitters.sort(key=lambda x: x["distanceKm"])
    return {
        "note": "Regional emissions are informational only and are NOT deducted from parcel credits.",
        "searchRadiusKm": radius_km,
        "nearbyEmitters": nearby_emitters[:5],
        "viirsThermalAnomalies12m": thermal_anomalies_12m,
        "osmIndustrialOverlapPct": osm_industrial_overlap,
    }
