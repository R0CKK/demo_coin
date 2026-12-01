from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from contextlib import asynccontextmanager
from datetime import date
import ee
from fastapi import FastAPI, HTTPException
from config import settings
from schemas import (
    AnalyzeParcelRequest,
    AnalyzeParcelResponse,
    UncertaintyLookupRequest,
    UncertaintyLookupResponse,
)
from ingestion.gee_evidence import extract_gee_evidence
from ingestion.stac_fallback import extract_stac_evidence, geodesic_area_ha
from ingestion.emitter_context import fetch_area_context
from accounting.carbon_math import (
    _load_optional_agb_bundle,
    compute_carbon_accounting,
    resolve_uncertainty_pct,
)
from accounting.gates import evaluate_eligibility


def _init_gee() -> bool:
    if not settings.gee_project_id:
        return False
    try:
        if settings.gee_service_account_json:
            import json
            with open(settings.gee_service_account_json, "r", encoding="utf-8") as fh:
                sa_info = json.load(fh)
            creds = ee.ServiceAccountCredentials(sa_info["client_email"], settings.gee_service_account_json)
            ee.Initialize(credentials=creds, project=settings.gee_project_id)
        else:
            ee.Initialize(project=settings.gee_project_id)
        return True
    except Exception as exc:
        print(f"[WARN] GEE init failed, using Planetary Computer fallback: {exc}")
        return False


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.gee_ready = _init_gee()
    yield


app = FastAPI(title="CarbonCoin Geospatial Evidence Engine", version="1.0.0", lifespan=lifespan)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "gee_ready": getattr(app.state, "gee_ready", False),
        "default_provider": settings.default_provider,
    }


@app.post("/api/v1/uncertainty-lookup", response_model=UncertaintyLookupResponse)
def uncertainty_lookup(req: UncertaintyLookupRequest):
    bundle = _load_optional_agb_bundle()
    curve = (
        {str(k): round(float(v), 2) for k, v in bundle["uncertainty_by_area_ha"].items()}
        if bundle and isinstance(bundle.get("uncertainty_by_area_ha"), dict)
        else {"0.5": 20.0, "1.5": 20.0, "5.0": 20.0, "25.0": 20.0}
    )
    return UncertaintyLookupResponse(
        areaHa=round(float(req.areaHa), 4),
        uncertaintyDiscountPct=resolve_uncertainty_pct(parcel_area_ha=req.areaHa),
        curve=curve,
        source=bundle.get("source", "Tier-1 default") if bundle else "Tier-1 default",
    )


def _extract_satellite(
    geom: dict,
    use_gee: bool,
    allow_stac_fallback: bool,
    include_spatial_preview: bool = False,
) -> tuple[dict, str]:
    if use_gee:
        try:
            ev = (
                extract_gee_evidence(geom, include_spatial_preview=True)
                if include_spatial_preview
                else extract_gee_evidence(geom)
            )
            return ev, "gee"
        except Exception as exc:
            if not allow_stac_fallback:
                raise
            print(f"[WARN] GEE extraction failed, falling back to Planetary Computer STAC: {exc}")
    ev = (
        extract_stac_evidence(geom, include_spatial_preview=True)
        if include_spatial_preview
        else extract_stac_evidence(geom)
    )
    return ev, "planetary_computer"


def _timeout_degraded_evidence(geom: dict) -> dict:
    return {
        "analysis_date": date.today().isoformat(),
        "parcel_area_ha": geodesic_area_ha(geom),
        "degraded_reasons": ["SATELLITE_TIMEOUT"],
        "land_cover": {
            "treeCoverPct": 0.0,
            "croplandPct": 0.0,
            "grassShrubPct": 0.0,
            "mangrovePct": 0.0,
            "waterPct": 0.0,
            "builtUpPct": 0.0,
            "bareSoilPct": 0.0,
        },
        "vegetation_evidence": {
            "ndviMean12m": 0.0,
            "ndviMin12m": 0.0,
            "ndviMax12m": 0.0,
            "ndviSeasonalityAmp": 0.0,
            "ndreMean12m": 0.0,
            "canopyHeightMeanM": None,
            "canopyHeightP90M": None,
            "recentForestLossPct5yr": None,
            "claimConsistencyScore": 0.0,
        },
        "viirs_thermal_count": 0,
        "data_sources": ["Satellite Timeout Fallback (Manual Review Required)"],
    }


@app.post("/api/v1/analyze-parcel", response_model=AnalyzeParcelResponse)
def analyze_parcel(req: AnalyzeParcelRequest):
    gee_ready = getattr(app.state, "gee_ready", False)
    if req.options.provider == "auto":
        requested = "gee" if gee_ready else settings.default_provider
    else:
        requested = req.options.provider

    use_gee = (requested == "gee") and gee_ready
    geom = req.geometry.model_dump()

    executor = ThreadPoolExecutor(max_workers=2)
    try:
        sat_future = executor.submit(
            _extract_satellite,
            geom,
            use_gee,
            req.options.provider == "auto",
            req.options.includeSpatialPreview,
        )
        area_future = (
            executor.submit(fetch_area_context, geom, 0)
            if req.options.includeAreaContext
            else None
        )

        try:
            evidence, provider_used = sat_future.result(timeout=settings.satellite_timeout_sec)
        except FuturesTimeoutError:
            evidence = _timeout_degraded_evidence(geom)
            provider_used = "gee" if use_gee else "planetary_computer"
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Satellite extraction failed: {exc}") from exc

        area_context = None
        if area_future is not None:
            try:
                area_context = area_future.result(timeout=settings.area_context_timeout_sec)
                area_context["viirsThermalAnomalies12m"] = evidence.get("viirs_thermal_count", 0)
            except Exception:
                area_context = {
                    "note": "Area context timed out; regional emissions are not deducted from parcel credits.",
                    "searchRadiusKm": 15.0,
                    "nearbyEmitters": [],
                    "viirsThermalAnomalies12m": evidence.get("viirs_thermal_count", 0),
                    "osmIndustrialOverlapPct": 0.0,
                }
    finally:
        executor.shutdown(wait=False, cancel_futures=True)

    gate_result = evaluate_eligibility(evidence, req.declared, area_context)
    accounting = compute_carbon_accounting(
        evidence=evidence,
        declared=req.declared,
        eligible=gate_result["eligible"],
        decision=gate_result["decision"],
    )

    sources = list(evidence["data_sources"])
    if area_context is not None:
        sources.extend(["Climate TRACE API v7", "OpenStreetMap Overpass"])

    degraded_reasons = evidence.get("degraded_reasons", [])
    return AnalyzeParcelResponse(
        analysisDate=evidence["analysis_date"],
        engineVersion="evidence-v1.0",
        providerUsed=provider_used,
        degradedMode=len(degraded_reasons) > 0,
        degradedReasons=degraded_reasons,
        eligible=gate_result["eligible"],
        decision=gate_result["decision"],
        flags=gate_result["flags"],
        parcelAreaHa=evidence["parcel_area_ha"],
        landCover=evidence["land_cover"],
        vegetationEvidence=evidence["vegetation_evidence"],
        carbonAccounting=accounting,
        areaContext=area_context,
        spatialPreview=evidence.get("spatial_preview", []),
        dataSources=sources,
    )
