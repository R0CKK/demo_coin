def evaluate_ndvi_reversal(baseline_ndvi: float | None, current_ndvi: float | None, threshold: float = -0.18) -> dict:
    """Detect significant canopy loss between baseline verification and current 12m NDVI."""
    if baseline_ndvi is None or current_ndvi is None:
        return {"reversal_detected": False, "delta": 0.0, "reason": "INSUFFICIENT_NDVI_HISTORY"}
    delta = round(float(current_ndvi) - float(baseline_ndvi), 3)
    return {
        "reversal_detected": delta < threshold,
        "delta": delta,
        "threshold": threshold,
        "reason": "NDVI_DROP_EXCEEDS_THRESHOLD" if delta < threshold else "STABLE_CANOPY",
    }


def run_reverification_batch(parcels: list[dict], evidence_fetcher) -> list[dict]:
    """Evaluate a batch of VERIFIED parcels and emit actions for backend reversal handling."""
    actions = []
    for parcel in parcels:
        evidence = evidence_fetcher(parcel["geometry"])
        current_ndvi = evidence["vegetation_evidence"]["ndviMean12m"]
        check = evaluate_ndvi_reversal(parcel.get("last_ndvi"), current_ndvi)
        if check["reversal_detected"]:
            actions.append(
                {
                    "parcel_id": parcel["id"],
                    "new_status": "REVERSAL_FLAGGED",
                    "freeze_batches": True,
                    "baseline_ndvi": parcel.get("last_ndvi"),
                    "current_ndvi": current_ndvi,
                    "delta": check["delta"],
                }
            )
    return actions
