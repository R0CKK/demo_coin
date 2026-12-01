from typing import Literal
from pydantic import BaseModel, Field, field_validator


class GeoJsonPolygon(BaseModel):
    type: Literal["Polygon"]
    coordinates: list[list[list[float]]]

    @field_validator("coordinates")
    @classmethod
    def validate_closed_ring(cls, coords: list[list[list[float]]]) -> list[list[list[float]]]:
        if not coords or len(coords[0]) < 4:
            raise ValueError("Polygon exterior ring must contain at least 4 coordinates.")
        ring = coords[0]
        if ring[0] != ring[-1]:
            raise ValueError("Polygon exterior ring must be closed (first coordinate == last coordinate).")
        return coords


class DeclaredParcelInfo(BaseModel):
    species: str = "neem"
    treeCount: int = Field(ge=0)
    treeAgeYears: float = Field(ge=0, le=150)
    landAreaAcres: float = Field(gt=0)
    hasRicePaddy: bool = False
    hasFarmPond: bool = False


class AnalyzeOptions(BaseModel):
    provider: Literal["auto", "gee", "planetary_computer"] = "auto"
    includeAreaContext: bool = True
    includeSpatialPreview: bool = False


class SpatialPreviewCell(BaseModel):
    geometry: GeoJsonPolygon
    wcClass: int
    ndvi: float
    canopyHeightM: float | None = None


class AnalyzeParcelRequest(BaseModel):
    geometry: GeoJsonPolygon
    declared: DeclaredParcelInfo
    options: AnalyzeOptions = Field(default_factory=AnalyzeOptions)


class LandCoverBreakdown(BaseModel):
    treeCoverPct: float
    croplandPct: float
    grassShrubPct: float
    mangrovePct: float
    waterPct: float
    builtUpPct: float
    bareSoilPct: float


class VegetationEvidence(BaseModel):
    ndviMean12m: float
    ndviMin12m: float
    ndviMax12m: float
    ndviSeasonalityAmp: float
    ndreMean12m: float
    canopyHeightMeanM: float | None = None
    canopyHeightP90M: float | None = None
    recentForestLossPct5yr: float | None = None
    claimConsistencyScore: float


class ParcelOwnEmissions(BaseModel):
    ricePaddyCh4Co2e: float
    pondWaterCh4Co2e: float
    recentClearingLossCo2e: float
    total: float


class CarbonAccounting(BaseModel):
    unit: str = "tCO2e/yr"
    tokenRatio: str = "1 CarbonCoin = 1 tCO2e"
    grossRemovalsCentral: float
    parcelOwnEmissions: ParcelOwnEmissions
    uncertaintyDiscountPct: float
    uncertaintyDeduction: float
    bufferPoolPct: float
    bufferDeduction: float
    netCreditableTco2eYr: float
    provisionalCreditableTco2eYr: float = 0.0
    eligibleCarbonCoins: float


class NearbyEmitter(BaseModel):
    name: str
    sector: str
    distanceKm: float
    annualCo2eTons: float | None = None
    source: str
    latitude: float | None = None
    longitude: float | None = None


class AreaContext(BaseModel):
    note: str
    searchRadiusKm: float
    nearbyEmitters: list[NearbyEmitter]
    viirsThermalAnomalies12m: int
    osmIndustrialOverlapPct: float


class UncertaintyLookupRequest(BaseModel):
    areaHa: float = Field(gt=0)


class UncertaintyLookupResponse(BaseModel):
    areaHa: float
    uncertaintyDiscountPct: float
    curve: dict[str, float]
    source: str


class AnalyzeParcelResponse(BaseModel):
    analysisDate: str
    engineVersion: str
    providerUsed: Literal["gee", "planetary_computer"]
    degradedMode: bool = False
    degradedReasons: list[str] = Field(default_factory=list)
    eligible: bool
    decision: Literal["APPROVED", "BLOCKED", "MANUAL_REVIEW"]
    flags: list[str]
    parcelAreaHa: float
    landCover: LandCoverBreakdown
    vegetationEvidence: VegetationEvidence
    carbonAccounting: CarbonAccounting
    areaContext: AreaContext | None = None
    spatialPreview: list[SpatialPreviewCell] = Field(default_factory=list)
    dataSources: list[str]
