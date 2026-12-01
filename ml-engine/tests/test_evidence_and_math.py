import numpy as np
from fastapi.testclient import TestClient
from shapely.geometry import Polygon

from accounting.carbon_math import compute_carbon_accounting
from accounting.gates import evaluate_eligibility
from accounting.growth_curves import annual_rate_tco2_per_ha
from app import app
from ingestion.emitter_context import compute_osm_industrial_overlap_pct, parse_climate_trace_nearby
from ingestion.gee_evidence import parse_gee_result
from ingestion.stac_fallback import compute_worldcover_breakdown, geodesic_area_ha
from jobs.annual_reverify import evaluate_ndvi_reversal, run_reverification_batch
from research.train_agb_head import evaluate_spatial_cv_benchmark, generate_synthetic_benchmark_dataset
from schemas import DeclaredParcelInfo


KATOL_POLY = {
    "type": "Polygon",
    "coordinates": [[[78.5849, 21.2701], [78.5889, 21.2701], [78.5889, 21.2741], [78.5849, 21.2741], [78.5849, 21.2701]]],
}


def _make_evidence(**overrides):
    base = {
        "analysis_date": "2026-12-01",
        "parcel_area_ha": 1.416,
        "degraded_reasons": [],
        "land_cover": {
            "treeCoverPct": 64.2,
            "croplandPct": 24.5,
            "grassShrubPct": 7.1,
            "mangrovePct": 0.0,
            "waterPct": 1.2,
            "builtUpPct": 1.8,
            "bareSoilPct": 1.2,
        },
        "vegetation_evidence": {
            "ndviMean12m": 0.68,
            "ndviMin12m": 0.52,
            "ndviMax12m": 0.79,
            "ndviSeasonalityAmp": 0.27,
            "ndreMean12m": 0.44,
            "canopyHeightMeanM": 9.8,
            "canopyHeightP90M": 13.5,
            "recentForestLossPct5yr": 0.0,
            "claimConsistencyScore": 0.0,
        },
        "viirs_thermal_count": 0,
        "data_sources": ["ESA/WorldCover/v200"],
    }
    for k, v in overrides.items():
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            base[k] = {**base[k], **v}
        else:
            base[k] = v
    return base


def test_growth_curve_follows_biological_cai_shape():
    sapling = annual_rate_tco2_per_ha("neem", 0.5)
    young = annual_rate_tco2_per_ha("neem", 2.0)
    peak = annual_rate_tco2_per_ha("neem", 12.0)
    old = annual_rate_tco2_per_ha("neem", 40.0)
    assert sapling < young < peak
    assert peak == 11.5
    assert old < peak


def test_conservative_carbon_math_deducts_only_parcel_emissions_and_discounts(monkeypatch):
    from accounting import carbon_math
    monkeypatch.setattr(carbon_math, "_load_optional_agb_bundle", lambda: None)
    ev = _make_evidence()
    declared = DeclaredParcelInfo(species="neem", treeCount=500, treeAgeYears=6, landAreaAcres=3.5, hasRicePaddy=True)
    res = compute_carbon_accounting(ev, declared, eligible=True)
    assert res["tokenRatio"] == "1 CarbonCoin = 1 tCO2e"
    assert res["parcelOwnEmissions"]["ricePaddyCh4Co2e"] > 0
    assert res["parcelOwnEmissions"]["pondWaterCh4Co2e"] > 0
    expected_after_u = max(0.0, (res["grossRemovalsCentral"] - res["parcelOwnEmissions"]["total"])) * 0.80
    assert abs(res["netCreditableTco2eYr"] - round(expected_after_u * 0.85, 3)) <= 0.02
    assert res["eligibleCarbonCoins"] == res["netCreditableTco2eYr"]


def test_blocked_parcel_issues_zero_carbon_coins():
    ev = _make_evidence(land_cover={"waterPct": 85.0, "treeCoverPct": 5.0})
    declared = DeclaredParcelInfo(species="neem", treeCount=200, treeAgeYears=5, landAreaAcres=3.0)
    gate = evaluate_eligibility(ev, declared, None)
    assert gate["decision"] == "BLOCKED"
    assert "HARD_BLOCK_OPEN_WATERBODY" in gate["flags"]
    acc = compute_carbon_accounting(ev, declared, eligible=gate["eligible"])
    assert acc["eligibleCarbonCoins"] == 0.0


def test_cropland_mismatch_and_industrial_blocks():
    cropland_ev = _make_evidence(
        land_cover={"treeCoverPct": 8.0, "croplandPct": 78.0},
        vegetation_evidence={"ndviSeasonalityAmp": 0.48},
    )
    declared = DeclaredParcelInfo(species="neem", treeCount=500, treeAgeYears=6, landAreaAcres=3.5)
    gate_crop = evaluate_eligibility(cropland_ev, declared, None)
    assert gate_crop["decision"] == "BLOCKED"
    assert "HARD_BLOCK_CLAIM_MISMATCH_CROPLAND" in gate_crop["flags"]

    ind_ev = _make_evidence(land_cover={"builtUpPct": 55.0, "treeCoverPct": 10.0})
    gate_ind = evaluate_eligibility(ind_ev, declared, None)
    assert gate_ind["decision"] == "BLOCKED"
    assert "HARD_BLOCK_INDUSTRIAL_OR_BUILTUP" in gate_ind["flags"]


def test_stac_degraded_evidence_routes_to_manual_review_not_auto_approved():
    ev = _make_evidence(
        degraded_reasons=["STAC_NO_HANSEN_5YR", "STAC_NO_CHM"],
        vegetation_evidence={"canopyHeightMeanM": None, "recentForestLossPct5yr": None},
    )
    declared = DeclaredParcelInfo(species="neem", treeCount=500, treeAgeYears=6, landAreaAcres=3.5)
    gate = evaluate_eligibility(ev, declared, None)
    assert gate["decision"] == "MANUAL_REVIEW"
    assert "FLAG_STAC_NO_HANSEN_5YR" in gate["flags"]


def test_gee_single_rpc_parser_and_stac_nodata_masking():
    parsed = parse_gee_result(
        {
            "area_ha": 1.42,
            "wc_hist": {"10": 70, "40": 20, "50": 10},
            "jrc_water": 0.02,
            "ndvi_stats": {"NDVI_mean": 0.71, "NDVI_p10": 0.55, "NDVI_p90": 0.82},
            "ndre_mean": 0.45,
            "chm_stats": {"chm_mean": 9.2, "chm_p90": 13.0},
            "recent_loss": 0.0,
            "firms_fire_pixels": 0,
        },
        "2026-12-01",
    )
    assert parsed["land_cover"]["treeCoverPct"] == 70.0
    assert parsed["viirs_thermal_count"] == 0

    # Masked pixels (0 and 255) outside polygon must be ignored
    arr = np.array([[0, 0, 10, 10], [255, 40, 10, 80]])
    wc = compute_worldcover_breakdown(arr)
    assert wc["treeCoverPct"] == 60.0
    assert wc["croplandPct"] == 20.0
    assert wc["waterPct"] == 20.0
    assert geodesic_area_ha(KATOL_POLY) > 10.0


def test_osm_polygon_overlap_vs_nearby_neighbor_and_climate_trace_lowercase_centroid():
    parcel = Polygon([(79.08, 21.14), (79.09, 21.14), (79.09, 21.15), (79.08, 21.15)])
    # Nearby factory 300m away (not intersecting) must give 0% overlap!
    elements = [
        {
            "tags": {"name": "Nearby Substation", "power": "plant"},
            "geometry": [
                {"lon": 79.095, "lat": 21.14},
                {"lon": 79.098, "lat": 21.14},
                {"lon": 79.098, "lat": 21.145},
                {"lon": 79.095, "lat": 21.145},
                {"lon": 79.095, "lat": 21.14},
            ],
        }
    ]
    overlap_pct, facilities = compute_osm_industrial_overlap_pct(parcel, elements)
    assert overlap_pct == 0.0
    assert len(facilities) == 1

    nearby = parse_climate_trace_nearby(
        [
            {
                "name": "Koradi Thermal Power Station",
                "subsector": "electricity-generation",
                "emissionsQuantity": 8450000,
                "centroid": {"latitude": 21.2489, "longitude": 79.0989},
            }
        ],
        lat=21.24,
        lon=79.09,
        radius_km=15.0,
    )
    assert len(nearby) == 1
    assert nearby[0]["name"] == "Koradi Thermal Power Station"


def test_fastapi_analyze_parcel_contract(monkeypatch):
    monkeypatch.setattr("app.extract_stac_evidence", lambda _geom: _make_evidence())
    monkeypatch.setattr(
        "app.fetch_area_context",
        lambda _geom, t: {
            "note": "Regional emissions are informational only and are NOT deducted from parcel credits.",
            "searchRadiusKm": 15.0,
            "nearbyEmitters": [],
            "viirsThermalAnomalies12m": t,
            "osmIndustrialOverlapPct": 0.0,
        },
    )
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {
                    "species": "neem",
                    "treeCount": 500,
                    "treeAgeYears": 6,
                    "landAreaAcres": 3.5,
                },
                "options": {"provider": "planetary_computer", "includeAreaContext": True},
            },
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["decision"] == "APPROVED"
    assert body["carbonAccounting"]["eligibleCarbonCoins"] > 0


def test_annual_reverification_detects_ndvi_reversal():
    check = evaluate_ndvi_reversal(0.76, 0.50)
    assert check["reversal_detected"] is True
    actions = run_reverification_batch(
        [{"id": "p1", "last_ndvi": 0.76, "geometry": KATOL_POLY}],
        lambda _g: _make_evidence(vegetation_evidence={"ndviMean12m": 0.50}),
    )
    assert len(actions) == 1
    assert actions[0]["new_status"] == "REVERSAL_FLAGGED"
    assert actions[0]["freeze_batches"] is True


def test_phase4_alphaearth_spatial_cv_benchmark(tmp_path):
    ds = generate_synthetic_benchmark_dataset(n_samples=180)
    model_file = tmp_path / "agb_head.joblib"
    metrics = evaluate_spatial_cv_benchmark(ds, output_model_path=str(model_file))
    assert model_file.exists()
    assert metrics["alphaearth_rmse"] < metrics["baseline_rmse"]
    assert 15.0 <= metrics["empirical_uncertainty_pct"] <= 40.0


def test_analyze_parcel_runs_satellite_and_area_context_concurrently(monkeypatch):
    import time

    def slow_stac(_geom):
        time.sleep(0.30)
        return _make_evidence()

    def slow_area(_geom, t):
        time.sleep(0.30)
        return {
            "note": "Regional emissions are informational only and are NOT deducted from parcel credits.",
            "searchRadiusKm": 15.0,
            "nearbyEmitters": [],
            "viirsThermalAnomalies12m": t,
            "osmIndustrialOverlapPct": 0.0,
        }

    monkeypatch.setattr("app._init_gee", lambda: False)
    monkeypatch.setattr("app.extract_stac_evidence", slow_stac)
    monkeypatch.setattr("app.fetch_area_context", slow_area)

    with TestClient(app) as client:
        t0 = time.perf_counter()
        resp = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {"species": "neem", "treeCount": 500, "treeAgeYears": 6, "landAreaAcres": 3.5},
                "options": {"provider": "planetary_computer", "includeAreaContext": True},
            },
        )
        elapsed = time.perf_counter() - t0
    assert resp.status_code == 200
    assert elapsed < 0.50, f"Expected parallel execution (<0.50s), took {elapsed:.2f}s"


def test_fetch_area_context_runs_overpass_and_climate_trace_concurrently(monkeypatch):
    import time
    from ingestion import emitter_context

    class _FakeResp:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    def slow_post(*_args, **_kwargs):
        time.sleep(0.25)
        return _FakeResp(200, {"elements": []})

    captured_years = []

    def slow_get(*_args, **kwargs):
        captured_years.append((kwargs.get("params") or {}).get("year"))
        time.sleep(0.25)
        return _FakeResp(200, [{"name": "Dummy Plant", "centroid": {"latitude": 0.0, "longitude": 0.0}}])

    emitter_context._CLIMATE_TRACE_CACHE.clear()
    monkeypatch.setattr("ingestion.emitter_context.httpx.post", slow_post)
    monkeypatch.setattr("ingestion.emitter_context.httpx.get", slow_get)

    t0 = time.perf_counter()
    res = emitter_context.fetch_area_context(KATOL_POLY, thermal_anomalies_12m=2)
    elapsed = time.perf_counter() - t0
    assert res["viirsThermalAnomalies12m"] == 2
    assert captured_years == [2026]
    assert elapsed < 0.42, f"Expected parallel Overpass + Climate TRACE (<0.42s), took {elapsed:.2f}s"


def test_auto_provider_prefers_gee_when_ready_and_falls_back_on_error(monkeypatch):
    monkeypatch.setattr("app._init_gee", lambda: True)
    monkeypatch.setattr("app.settings.default_provider", "planetary_computer")
    monkeypatch.setattr("app.extract_gee_evidence", lambda _g: _make_evidence(data_sources=["ESA/WorldCover/v200"]))
    monkeypatch.setattr("app.fetch_area_context", lambda _g, t: {"note": "", "searchRadiusKm": 15.0, "nearbyEmitters": [], "viirsThermalAnomalies12m": t, "osmIndustrialOverlapPct": 0.0})

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {"species": "neem", "treeCount": 500, "treeAgeYears": 6, "landAreaAcres": 3.5},
                "options": {"provider": "auto", "includeAreaContext": True},
            },
        )
    assert resp.status_code == 200
    assert resp.json()["providerUsed"] == "gee"

    # Now simulate GEE throwing while STAC succeeds
    def failing_gee(_g):
        raise RuntimeError("GEE transient error")

    monkeypatch.setattr("app.extract_gee_evidence", failing_gee)
    monkeypatch.setattr("app.extract_stac_evidence", lambda _g: _make_evidence(degraded_reasons=["STAC_NO_HANSEN_5YR"]))
    with TestClient(app) as client:
        resp2 = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {"species": "neem", "treeCount": 500, "treeAgeYears": 6, "landAreaAcres": 3.5},
                "options": {"provider": "auto", "includeAreaContext": True},
            },
        )
    assert resp2.status_code == 200
    assert resp2.json()["providerUsed"] == "planetary_computer"
    assert resp2.json()["degradedMode"] is True


def test_analyze_parcel_respects_timeout_budget_and_degrades_to_manual_review(monkeypatch):
    import time

    def hanging_stac(_g):
        time.sleep(1.5)
        return _make_evidence()

    monkeypatch.setattr("app._init_gee", lambda: False)
    monkeypatch.setattr("app.settings.satellite_timeout_sec", 0.15)
    monkeypatch.setattr("app.settings.area_context_timeout_sec", 0.15)
    monkeypatch.setattr("app.extract_stac_evidence", hanging_stac)
    monkeypatch.setattr("app.fetch_area_context", lambda _g, t: (time.sleep(1.5) or {}))

    with TestClient(app) as client:
        t0 = time.perf_counter()
        resp = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {"species": "neem", "treeCount": 500, "treeAgeYears": 6, "landAreaAcres": 3.5},
                "options": {"provider": "planetary_computer", "includeAreaContext": True},
            },
        )
        elapsed = time.perf_counter() - t0
    assert resp.status_code == 200
    body = resp.json()
    assert elapsed < 0.60
    assert body["degradedMode"] is True
    assert body["decision"] == "MANUAL_REVIEW"
    assert body["eligible"] is False
    assert "SATELLITE_TIMEOUT" in body["degradedReasons"]


def test_stac_fallback_caps_sentinel_scenes_for_bounded_latency(monkeypatch):
    from ingestion import stac_fallback

    search_calls = []

    class _FakeSearch:
        def __init__(self, items):
            self._items = items

        def items(self):
            return self._items

    class _FakeCatalog:
        def search(self, **kwargs):
            search_calls.append(kwargs)
            return _FakeSearch(["item1"])

    class _FakeBand:
        def __init__(self, arr):
            self._arr = arr

        @property
        def values(self):
            return self._arr

        def isel(self, **_kw):
            return self

        def isin(self, _vals):
            return _FakeBand(np.ones((2, 2), dtype=bool))

        def where(self, _mask):
            return self

        def astype(self, _dt):
            return self

        def __sub__(self, other):
            return _FakeBand(self._arr - other._arr)

        def __add__(self, other):
            return _FakeBand(self._arr + (other._arr if isinstance(other, _FakeBand) else other))

        def __truediv__(self, other):
            return _FakeBand(self._arr / (other._arr if isinstance(other, _FakeBand) else other))

        def mean(self, **_kw):
            return _FakeBand(np.array([0.6, 0.7], dtype=np.float32))

    fake_wc = {"map": _FakeBand(np.array([[10, 10], [10, 40]]))}
    fake_s2 = {
        "SCL": _FakeBand(np.array([[4, 4], [4, 4]])),
        "B04": _FakeBand(np.full((2, 2), 0.1, dtype=np.float32)),
        "B05": _FakeBand(np.full((2, 2), 0.2, dtype=np.float32)),
        "B08": _FakeBand(np.full((2, 2), 0.5, dtype=np.float32)),
        "B8A": _FakeBand(np.full((2, 2), 0.6, dtype=np.float32)),
    }

    monkeypatch.setattr("ingestion.stac_fallback.pystac_client.Client.open", lambda *_a, **_kw: _FakeCatalog())
    monkeypatch.setattr(
        "ingestion.stac_fallback.odc.stac.load",
        lambda _items, bands=None, **_kw: fake_wc if bands == ["map"] else fake_s2,
    )

    stac_fallback.extract_stac_evidence(KATOL_POLY)
    s2_calls = [c for c in search_calls if c.get("collections") == ["sentinel-2-l2a"]]
    assert s2_calls
    assert s2_calls[0]["max_items"] <= 8


def test_manual_review_preserves_provisional_tco2e_while_zeroing_eligible_coins():
    ev = _make_evidence()
    declared = DeclaredParcelInfo(species="neem", treeCount=500, treeAgeYears=6, landAreaAcres=3.5)

    review_acc = compute_carbon_accounting(ev, declared, eligible=False, decision="MANUAL_REVIEW")
    assert review_acc["eligibleCarbonCoins"] == 0.0
    assert review_acc["provisionalCreditableTco2eYr"] > 0.0
    assert review_acc["netCreditableTco2eYr"] == review_acc["provisionalCreditableTco2eYr"]

    blocked_acc = compute_carbon_accounting(ev, declared, eligible=False, decision="BLOCKED")
    assert blocked_acc["eligibleCarbonCoins"] == 0.0
    assert blocked_acc["provisionalCreditableTco2eYr"] == 0.0
    assert blocked_acc["netCreditableTco2eYr"] == 0.0


def test_parcel_area_based_uncertainty_lookup(monkeypatch, tmp_path):
    import joblib
    from accounting import carbon_math

    artifact = tmp_path / "agb_test.joblib"
    joblib.dump(
        {
            "empirical_uncertainty_pct": 18.5,
            "uncertainty_by_area_ha": {"0.5": 24.0, "1.5": 19.0, "5.0": 16.5, "25.0": 15.0},
        },
        artifact,
    )
    monkeypatch.setattr(carbon_math, "_LOADED_AGB_BUNDLE", None)
    monkeypatch.setattr(carbon_math.settings, "agb_model_path", str(artifact))

    assert carbon_math.resolve_uncertainty_pct(parcel_area_ha=0.5) == 24.0
    assert carbon_math.resolve_uncertainty_pct(parcel_area_ha=5.0) == 16.5
    monkeypatch.setattr(carbon_math, "_LOADED_AGB_BUNDLE", None)


def test_phase4_contiguous_clustering_u90_and_loro_cv(tmp_path):
    ds = generate_synthetic_benchmark_dataset(n_samples=360)
    model_file = tmp_path / "agb_head_v1.joblib"
    metrics = evaluate_spatial_cv_benchmark(ds, output_model_path=str(model_file))
    assert model_file.exists()
    # All 3 models must report RMSE, MAE, Bias, and R2
    for key in ("baseline_rf", "alphaearth_hgb", "alphaearth_ridge"):
        assert set(metrics["models"][key].keys()) >= {"rmse", "mae", "bias", "r2"}
    assert metrics["winning_model"] in ("alphaearth_hgb", "alphaearth_ridge")
    # Leave-One-Region-Out cross-biome CV must be reported
    assert len(metrics["leave_one_region_out"]) >= 2
    # U90 must use 1.28 * 1-sigma relative RMSE (clamped to [15, 40])
    for size_key, row in metrics["by_parcel_size_ha"].items():
        assert row["u90_discount_pct"] >= row["rel_rmse_1sigma_pct"] or row["u90_discount_pct"] == 40.0
        assert "n_clusters" in row


def test_uncertainty_lookup_endpoint():
    with TestClient(app) as client:
        resp = client.post("/api/v1/uncertainty-lookup", json={"areaHa": 25.0})
    assert resp.status_code == 200
    body = resp.json()
    assert 15.0 <= body["uncertaintyDiscountPct"] <= 40.0
    assert set(body["curve"].keys()) == {"0.5", "1.5", "5.0", "25.0"}


def test_emitters_preserve_coordinates_and_analyze_returns_spatial_preview(monkeypatch):
    from ingestion import emitter_context

    ct_matches = emitter_context.parse_climate_trace_nearby(
        [{"name": "Koradi TPS", "sector": "power", "centroid": {"latitude": 21.2489, "longitude": 79.0989}, "emissionsQuantity": 4200000}],
        lat=21.3413,
        lon=78.5169,
        radius_km=80.0,
    )
    assert len(ct_matches) == 1
    assert ct_matches[0]["latitude"] == 21.2489
    assert ct_matches[0]["longitude"] == 79.0989

    def fake_extract(_geom, use_gee, allow_fallback, include_spatial_preview=False):
        ev = _make_evidence()
        if include_spatial_preview:
            ev["spatial_preview"] = [
                {
                    "geometry": KATOL_POLY,
                    "wcClass": 10,
                    "ndvi": 0.74,
                    "canopyHeightM": 8.4,
                }
            ]
        return ev, "gee"

    monkeypatch.setattr("app._init_gee", lambda: True)
    monkeypatch.setattr("app._extract_satellite", fake_extract)
    monkeypatch.setattr(
        "app.fetch_area_context",
        lambda _g, t: {
            "note": "Info only",
            "searchRadiusKm": 15.0,
            "nearbyEmitters": [
                {"name": "Koradi TPS", "sector": "power", "distanceKm": 11.2, "annualCo2eTons": 4200000, "source": "Climate TRACE v7", "latitude": 21.2489, "longitude": 79.0989}
            ],
            "viirsThermalAnomalies12m": t,
            "osmIndustrialOverlapPct": 0.0,
        },
    )

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze-parcel",
            json={
                "geometry": KATOL_POLY,
                "declared": {"species": "neem", "treeCount": 500, "treeAgeYears": 6, "landAreaAcres": 3.5},
                "options": {"provider": "auto", "includeAreaContext": True, "includeSpatialPreview": True},
            },
        )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["spatialPreview"]) == 1
    assert body["spatialPreview"][0]["wcClass"] == 10
    assert body["areaContext"]["nearbyEmitters"][0]["latitude"] == 21.2489
    assert body["areaContext"]["nearbyEmitters"][0]["longitude"] == 79.0989



