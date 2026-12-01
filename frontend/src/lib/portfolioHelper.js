/**
 * Dashboard & Portfolio State Aggregation Helpers (1 CarbonCoin = 1 tCO2e)
 */

export function aggregateDashboardMetrics(assets = [], walletBalance = 0) {
  let verifiedAssetsCount = 0;
  let pendingDocumentsCount = 0;
  let totalCo2OffsetTons = 0;
  let totalTrees = 0;

  for (const asset of assets) {
    const status = (asset.status || '').toUpperCase();
    if (status === 'VERIFIED' || (asset.status && asset.status.includes('Verified'))) {
      verifiedAssetsCount += 1;
      totalCo2OffsetTons += Number(asset.co2OffsetTons) || 0;
    } else if (status !== 'BLOCKED') {
      pendingDocumentsCount += 1;
    }
    totalTrees += Number(asset.treeCount) || 0;
  }

  return {
    verifiedAssetsCount,
    pendingDocumentsCount,
    totalCo2OffsetTons: Number(totalCo2OffsetTons.toFixed(3)),
    totalTrees,
    carbonCoins: Number((Number(walletBalance) || 0).toFixed(3))
  };
}

export function calculateTradePayout(coinsToSell, pricePerTco2e = 1550, currentBalance = 0) {
  const coins = Number(coinsToSell) || 0;
  const balance = Number(currentBalance) || 0;

  if (coins <= 0) {
    return { valid: false, error: 'Must retire at least 0.001 CarbonCoin (tCO2e).' };
  }

  if (coins > balance + 1e-6) {
    return { valid: false, error: `Insufficient balance: you have ${balance} tCO2e, requested ${coins}` };
  }

  const payoutINR = Number((coins * Number(pricePerTco2e)).toFixed(2));
  return {
    valid: true,
    coinsSold: Number(coins.toFixed(3)),
    pricePerCoin: Number(pricePerTco2e),
    payoutINR,
    remainingCoins: Number(Math.max(0, balance - coins).toFixed(3))
  };
}

export function generateCertificateData({ userName, totalCo2Tons, totalTrees, assetType, serialNumber }) {
  const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
  const resolvedSerial = serialNumber || `IN-CC-${new Date().getFullYear()}-${randomSuffix}`;

  return {
    serialNumber: resolvedSerial,
    userName: userName || 'Registered Contributor',
    totalCo2Tons: Number(totalCo2Tons) || 0,
    totalTrees: Number(totalTrees) || 0,
    assetType: assetType || 'Agroforestry & Green Asset Portfolio',
    issueDate: new Date().toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }),
    issuer: 'CarbonCoin CCTS-Aligned Agroforestry Registry',
    registryStatus: 'Satellite-Verified & Serialized (1 CarbonCoin = 1 tCO2e)'
  };
}
