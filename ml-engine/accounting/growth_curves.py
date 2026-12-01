import math

# Peak annual net sequestration rate (tCO2e / hectare / year) at 100% closed canopy.
# Conservative defaults calibrated to Indian agroforestry (ICFRE / IPCC Tier 1 tropical moist/dry).
SPECIES_PARAMS = {
    "neem": {"peak_tco2_ha_yr": 11.5, "peak_age": 12.0},
    "teak": {"peak_tco2_ha_yr": 15.0, "peak_age": 14.0},
    "bamboo": {"peak_tco2_ha_yr": 18.0, "peak_age": 6.0},
    "banyan": {"peak_tco2_ha_yr": 14.0, "peak_age": 18.0},
    "mango": {"peak_tco2_ha_yr": 9.5, "peak_age": 11.0},
    "mangrove": {"peak_tco2_ha_yr": 16.5, "peak_age": 15.0},
    "default": {"peak_tco2_ha_yr": 10.5, "peak_age": 12.0},
}


def annual_rate_tco2_per_ha(species: str, age_years: float) -> float:
    """Compute conservative annual CO2e sequestration per ha using a skewed CAI curve."""
    key = next((k for k in SPECIES_PARAMS if k in (species or "").lower()), "default")
    params = SPECIES_PARAMS[key]
    age = max(0.0, float(age_years))
    if age < 1.0:
        return round(params["peak_tco2_ha_yr"] * 0.05, 3)

    ratio = age / params["peak_age"]
    multiplier = (ratio ** 1.6) * math.exp(1.6 * (1.0 - ratio))
    multiplier = max(0.10, min(1.0, multiplier))
    return round(params["peak_tco2_ha_yr"] * multiplier, 3)


def expected_min_canopy_height_m(age_years: float) -> float:
    """Minimum plausible mean canopy height (m) for established plantations."""
    age = max(0.0, float(age_years))
    if age < 3.0:
        return 0.5
    if age < 6.0:
        return 1.5
    return 2.5
