from accounting.growth_curves import expected_min_canopy_height_m

ACRES_TO_HA = 0.404686


def evaluate_eligibility(evidence: dict, declared, area_context: dict | None) -> dict:
    """Apply hard eligibility blocks and manual-review integrity checks."""
    lc = evidence["land_cover"]
    veg = evidence["vegetation_evidence"]
    area_ha = max(float(evidence["parcel_area_ha"]), 0.01)
    degraded_reasons: list[str] = evidence.get("degraded_reasons", [])
    flags: list[str] = []
    hard_block = False

    if "SATELLITE_TIMEOUT" in degraded_reasons:
        veg["claimConsistencyScore"] = 0.0
        flags.extend(f"FLAG_{reason}" for reason in degraded_reasons)
        flags.append("FLAG_MANUAL_REVIEW_REQUIRED")
        return {"eligible": False, "decision": "MANUAL_REVIEW", "flags": flags}

    # 1. Industrial / built-up / active thermal block
    osm_ind = (area_context or {}).get("osmIndustrialOverlapPct", 0.0)
    if lc["builtUpPct"] >= 35.0 or osm_ind >= 25.0 or evidence.get("viirs_thermal_count", 0) >= 3:
        flags.append("HARD_BLOCK_INDUSTRIAL_OR_BUILTUP")
        hard_block = True

    # 2. Open waterbody block (lakes/reservoirs cannot mint terrestrial forestry credits)
    if lc["waterPct"] >= 40.0 and lc["mangrovePct"] < 15.0:
        flags.append("HARD_BLOCK_OPEN_WATERBODY")
        hard_block = True
    elif lc["waterPct"] >= 5.0:
        flags.append("FLAG_POND_METHANE_DEDUCTION")

    # 3. Recent forest clearing (anti-additionality gaming)
    loss_5yr = veg.get("recentForestLossPct5yr")
    if loss_5yr is not None and loss_5yr >= 10.0:
        flags.append("HARD_BLOCK_RECENT_CLEARING")
        hard_block = True

    # 4. Cropland vs. tree claim mismatch (phenology + canopy check)
    woody_pct = lc["treeCoverPct"] + lc["mangrovePct"]
    expected_trees_ha = declared.treeCount / area_ha
    if expected_trees_ha >= 100 and woody_pct < 20.0 and lc["croplandPct"] >= 40.0:
        flags.append("HARD_BLOCK_CLAIM_MISMATCH_CROPLAND")
        hard_block = True

    if woody_pct < 15.0 and not hard_block:
        flags.append("HARD_BLOCK_INSUFFICIENT_CANOPY")
        hard_block = True

    # 5. Claim consistency score (0..1)
    canopy_score = min(1.0, woody_pct / 50.0)
    phenology_penalty = 0.25 if veg["ndviSeasonalityAmp"] > 0.40 and lc["croplandPct"] > 35.0 else 0.0
    consistency = round(max(0.0, canopy_score - phenology_penalty), 2)
    veg["claimConsistencyScore"] = consistency

    if hard_block:
        return {"eligible": False, "decision": "BLOCKED", "flags": flags}

    # Manual review triggers for non-blocked parcels
    manual_review = False
    declared_ha = max(float(declared.landAreaAcres) * ACRES_TO_HA, 0.01)
    area_diff_ratio = abs(area_ha - declared_ha) / declared_ha
    if area_diff_ratio > 0.25:
        flags.append("FLAG_AREA_MISMATCH")
        manual_review = True

    chm = veg.get("canopyHeightMeanM")
    if chm is not None and chm < expected_min_canopy_height_m(declared.treeAgeYears):
        flags.append("FLAG_HEIGHT_AGE_MISMATCH")
        manual_review = True

    if consistency < 0.55:
        flags.append("FLAG_LOW_CLAIM_CONSISTENCY")
        manual_review = True

    if degraded_reasons:
        flags.extend(f"FLAG_{reason}" for reason in degraded_reasons)
        manual_review = True

    if manual_review:
        flags.append("FLAG_MANUAL_REVIEW_REQUIRED")
        return {"eligible": False, "decision": "MANUAL_REVIEW", "flags": flags}

    return {"eligible": True, "decision": "APPROVED", "flags": flags}
