from pathlib import Path
from accounting.growth_curves import annual_rate_tco2_per_ha
from config import settings

# IPCC 2019 Refinement conservative Tier-1 emission factors (tCO2e / ha / yr, AR5 GWP100 CH4 = 28)
RICE_PADDY_CH4_TCO2E_HA_YR = 4.2
INLAND_POND_CH4_TCO2E_HA_YR = 3.5
CLEARING_LOSS_TCO2E_HA = 120.0

_LOADED_AGB_BUNDLE = None


def _load_optional_agb_bundle() -> dict | None:
    global _LOADED_AGB_BUNDLE
    if _LOADED_AGB_BUNDLE is not None:
        return _LOADED_AGB_BUNDLE
    candidate = settings.agb_model_path or str(Path(__file__).resolve().parent.parent / "artifacts" / "agb_head_v1.joblib")
    model_file = Path(candidate)
    if not model_file.exists():
        return None
    import joblib
    _LOADED_AGB_BUNDLE = joblib.load(model_file)
    return _LOADED_AGB_BUNDLE


def resolve_uncertainty_pct(base_pct: float | None = None, parcel_area_ha: float | None = None) -> float:
    """Use parcel-area OOF RMSE % from Phase 4 AGB artifact when available, else Tier-1 default."""
    default_pct = settings.uncertainty_pct if base_pct is None else base_pct
    bundle = _load_optional_agb_bundle()
    if bundle:
        by_area = bundle.get("uncertainty_by_area_ha")
        if isinstance(by_area, dict) and by_area and parcel_area_ha is not None:
            area = float(parcel_area_ha)
            nearest_key = min(by_area.keys(), key=lambda k: abs(float(k) - area))
            return round(max(15.0, min(40.0, float(by_area[nearest_key]))), 2)
        if "empirical_uncertainty_pct" in bundle:
            return round(max(15.0, min(40.0, float(bundle["empirical_uncertainty_pct"]))), 2)
    return round(float(default_pct), 2)


def compute_carbon_accounting(
    evidence: dict,
    declared,
    eligible: bool,
    decision: str | None = None,
) -> dict:
    """Compute conservative net creditable tCO2e/yr (1 CarbonCoin = 1 tCO2e)."""
    area_ha = float(evidence["parcel_area_ha"])
    lc = evidence["land_cover"]
    veg = evidence["vegetation_evidence"]

    # Effective woody canopy area verified by satellite (trees + mangroves)
    verified_woody_fraction = (lc["treeCoverPct"] + lc["mangrovePct"]) / 100.0
    effective_canopy_ha = area_ha * verified_woody_fraction

    # Health scalar from 12-month NDVI (caps at 1.0; penalizes stressed canopies)
    health_scalar = max(0.0, min(1.0, (veg["ndviMean12m"] - 0.25) / 0.45))
    rate_ha = annual_rate_tco2_per_ha(declared.species, declared.treeAgeYears)
    gross_removals = round(effective_canopy_ha * rate_ha * health_scalar, 3)

    # Parcel-OWN emissions ONLY (never neighbor factories)
    rice_ha = area_ha * (lc["croplandPct"] / 100.0) if declared.hasRicePaddy else 0.0
    water_ha = area_ha * (lc["waterPct"] / 100.0)
    loss_pct = veg.get("recentForestLossPct5yr") or 0.0
    cleared_ha = area_ha * (loss_pct / 100.0)

    rice_ch4 = round(rice_ha * RICE_PADDY_CH4_TCO2E_HA_YR, 3)
    pond_ch4 = round(water_ha * INLAND_POND_CH4_TCO2E_HA_YR, 3)
    clearing_loss = round((cleared_ha * CLEARING_LOSS_TCO2E_HA) / 5.0, 3)
    total_parcel_emissions = round(rice_ch4 + pond_ch4 + clearing_loss, 3)

    uncertainty_pct = resolve_uncertainty_pct(parcel_area_ha=area_ha)
    buffer_pct = float(settings.buffer_pool_pct)

    net_central = max(0.0, gross_removals - total_parcel_emissions)
    uncertainty_deduction = round(net_central * (uncertainty_pct / 100.0), 3)
    after_uncertainty = max(0.0, net_central - uncertainty_deduction)
    buffer_deduction = round(after_uncertainty * (buffer_pct / 100.0), 3)
    conservative_net = round(max(0.0, after_uncertainty - buffer_deduction), 3)

    effective_decision = decision or ("APPROVED" if eligible else "BLOCKED")
    provisional = conservative_net if effective_decision in ("APPROVED", "MANUAL_REVIEW") else 0.0
    eligible_coins = conservative_net if effective_decision == "APPROVED" else 0.0

    return {
        "unit": "tCO2e/yr",
        "tokenRatio": "1 CarbonCoin = 1 tCO2e",
        "grossRemovalsCentral": gross_removals,
        "parcelOwnEmissions": {
            "ricePaddyCh4Co2e": rice_ch4,
            "pondWaterCh4Co2e": pond_ch4,
            "recentClearingLossCo2e": clearing_loss,
            "total": total_parcel_emissions,
        },
        "uncertaintyDiscountPct": uncertainty_pct,
        "uncertaintyDeduction": uncertainty_deduction,
        "bufferPoolPct": buffer_pct,
        "bufferDeduction": buffer_deduction,
        "netCreditableTco2eYr": provisional,
        "provisionalCreditableTco2eYr": provisional,
        "eligibleCarbonCoins": eligible_coins,
    }
