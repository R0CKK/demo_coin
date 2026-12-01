/**
 * API Client with JWT Auth, /auth/me Sync & Honest Offline Preview Fallback
 */

import { buildClosedParcelGeoJson } from './geojsonHelper';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

function getAuthHeaders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

export function broadcastCoinUpdate(coins) {
  if (typeof window !== 'undefined') {
    const val = Number(Number(coins || 0).toFixed(3));
    localStorage.setItem('carbonCoins', val.toString());
    window.dispatchEvent(new CustomEvent('carbonCoinsUpdated', { detail: val }));
  }
}

const DEFAULT_DEMO_ASSETS = [
  {
    id: 'ast_demo_01',
    userEmail: 'demo@carboncoin.in',
    assetType: 'Agroforestry & Teak Plantation',
    species: 'Teak & Bamboo',
    treeCount: 350,
    landArea: 3.5,
    verifiedAreaHa: 1.4164,
    state: 'Maharashtra',
    district: 'Nagpur',
    surveyNumber: 'MH-NGP-712-44A',
    status: 'VERIFIED',
    ndviScore: 0.74,
    co2OffsetTons: 12.0,
    carbonCoinsEarned: 12.0,
    serialId: 'IN-CC-2026-MH-000101',
    tco2eAvailable: 12.0,
    geometry: buildClosedParcelGeoJson(21.2721, 78.5869, 3.5),
    verifiedAt: '2026-02-15T10:00:00.000Z'
  }
];

const DEFAULT_DEMO_BUYERS = [
  { id: 'cb_01', name: 'Viksit Bharat Clean Energy Corp', sector: 'Renewable Energy', pricePerTco2eInr: 1550, verified: true },
  { id: 'cb_02', name: 'Tata Steel Carbon Offset Program', sector: 'Steel & Manufacturing', pricePerTco2eInr: 1780, verified: true },
  { id: 'cb_03', name: 'Infosys Eco Action Initiative', sector: 'IT & Cloud Services', pricePerTco2eInr: 1620, verified: true }
];

export const api = {
  getUser() {
    if (typeof window === 'undefined') return null;
    const name = localStorage.getItem('userName') || 'Demo Contributor';
    const email = localStorage.getItem('userEmail') || 'demo@carboncoin.in';
    const role = localStorage.getItem('userRole') || 'farmer';
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const isIdentityVerified = localStorage.getItem('identityVerified') === 'true';
    const carbonCoins = parseFloat(localStorage.getItem('carbonCoins') || '12');
    return {
      name,
      email,
      role,
      isLoggedIn,
      isIdentityVerified,
      carbonCoins: Number.isFinite(carbonCoins) ? carbonCoins : 0
    };
  },

  async getMe() {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem('authToken');
    if (!token) return null;
    try {
      const res = await fetch(`${BACKEND_URL}/auth/me`, { headers: getAuthHeaders() });
      if (res.status === 401) {
        api.logout();
        return null;
      }
      if (res.ok) {
        const data = await res.json();
        const u = data.user;
        localStorage.setItem('isLoggedIn', 'true');
        localStorage.setItem('userName', u.name);
        localStorage.setItem('userEmail', u.email);
        localStorage.setItem('userRole', u.role || 'farmer');
        localStorage.setItem('identityVerified', u.isIdentityVerified ? 'true' : 'false');
        broadcastCoinUpdate(u.carbonCoins || 0);
        return u;
      }
    } catch {
      // Backend offline — fall back to cached local session
    }
    return api.getUser();
  },

  async signup({ name, email, phone, password }) {
    try {
      const res = await fetch(`${BACKEND_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password })
      });
      const data = await res.json();
      if (res.ok) {
        if (typeof window !== 'undefined') {
          if (data.token) localStorage.setItem('authToken', data.token);
          localStorage.setItem('userRole', data.user?.role || 'farmer');
        }
        return data;
      }
      return { error: data.error || 'Signup failed' };
    } catch {
      const mockUser = {
        id: `usr_${Date.now()}`,
        name,
        email: email.toLowerCase(),
        phone,
        role: 'farmer',
        isIdentityVerified: false,
        carbonCoins: 0
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem('userName', name);
        localStorage.setItem('userEmail', email);
        localStorage.setItem('userRole', 'farmer');
      }
      return { message: 'Account created (Offline Preview)', user: mockUser, offlinePreview: true };
    }
  },

  async login({ emailOrPhone, password }) {
    try {
      const res = await fetch(`${BACKEND_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrPhone, password })
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof window !== 'undefined') {
          localStorage.setItem('isLoggedIn', 'true');
          if (data.token) localStorage.setItem('authToken', data.token);
          localStorage.setItem('userName', data.user.name);
          localStorage.setItem('userEmail', data.user.email);
          localStorage.setItem('userRole', data.user.role || 'farmer');
          localStorage.setItem('identityVerified', data.user.isIdentityVerified ? 'true' : 'false');
          broadcastCoinUpdate(data.user.carbonCoins || 0);
        }
        return { success: true, user: data.user };
      }
      if (res.status === 401) {
        const err = await res.json();
        return { success: false, error: err.error || 'Invalid credentials' };
      }
    } catch {
      // Backend offline fallback
    }

    if (typeof window !== 'undefined') {
      const savedName = localStorage.getItem('userName') || 'Raghav Sharma';
      const isReviewer = emailOrPhone.includes('reviewer');
      const isDemo = emailOrPhone.includes('demo') || emailOrPhone.includes('raghav') || isReviewer;
      const role = isReviewer ? 'reviewer' : 'farmer';
      const name = isReviewer ? 'MRV Reviewer' : isDemo ? 'Raghav Sharma' : savedName;
      const verified = isDemo;
      const coins = isReviewer ? 0 : isDemo ? 12.0 : 0;

      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userName', name);
      localStorage.setItem('userEmail', emailOrPhone);
      localStorage.setItem('userRole', role);
      localStorage.setItem('identityVerified', verified ? 'true' : 'false');
      broadcastCoinUpdate(coins);

      return {
        success: true,
        offlinePreview: true,
        user: { name, email: emailOrPhone, role, isIdentityVerified: verified, carbonCoins: coins }
      };
    }

    return { success: false, error: 'Login failed' };
  },

  async verifyIdentity({ email, aadhaarProvided = true, selfieProvided = true }) {
    try {
      const res = await fetch(`${BACKEND_URL}/verify/identity`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ email, aadhaarProvided, selfieProvided })
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof window !== 'undefined') {
          localStorage.setItem('identityVerified', 'true');
          if (data.token) localStorage.setItem('authToken', data.token);
        }
        return data;
      }
    } catch {
      // Offline fallback
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('identityVerified', 'true');
    }
    return {
      verified: true,
      offlinePreview: true,
      status: 'Verified (Offline Preview)',
      matchScore: 98.4,
      aadhaarMasked: 'XXXX-XXXX-8921',
      verificationMethod: 'Offline Biometric Preview'
    };
  },

  async getAssets(email) {
    try {
      const res = await fetch(`${BACKEND_URL}/assets`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        return data.assets || [];
      }
    } catch {
      // Backend offline fallback
    }

    if (typeof window !== 'undefined') {
      const local = localStorage.getItem('userAssets');
      if (local) {
        try {
          return JSON.parse(local);
        } catch {
          // ignore
        }
      }
      localStorage.setItem('userAssets', JSON.stringify(DEFAULT_DEMO_ASSETS));
    }
    return DEFAULT_DEMO_ASSETS;
  },

  async analyzeDemoParcel(payload) {
    const geometry = payload.geometry || buildClosedParcelGeoJson(21.3413, 78.5169, payload.landArea || 3.5);
    const res = await fetch(`${BACKEND_URL}/demo/analyze-parcel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        species: payload.species || 'neem',
        treeCount: Number(payload.treeCount) || 500,
        treeAgeYears: Number(payload.treeAgeYears) || 6,
        landArea: Number(payload.landArea) || 3.5,
        hasRicePaddy: Boolean(payload.hasRicePaddy),
        hasFarmPond: Boolean(payload.hasFarmPond),
        provider: payload.provider || 'auto',
        geometry
      })
    });
    const rawText = await res.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        `Backend returned HTTP ${res.status} (non-JSON response). Restart the backend server so /api/demo/analyze-parcel is loaded.`
      );
    }
    if (!res.ok) {
      throw new Error(data.error || `Live satellite demo scan failed (HTTP ${res.status})`);
    }
    return data;
  },

  async scanParcel(payload) {
    const geometry = payload.geometry || buildClosedParcelGeoJson(21.2721, 78.5869, payload.landArea || 3.5);
    const body = { ...payload, geometry };

    try {
      const res = await fetch(`${BACKEND_URL}/assets/scan`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          eligible: false,
          decision: 'BLOCKED',
          flags: [data.code || 'SCAN_REJECTED'],
          error: data.error || 'Parcel scan rejected',
          offlinePreview: false
        };
      }
      return { ...data, offlinePreview: false };
    } catch {
      const { calculateCarbonSequestration } = await import('./carbonEngine');
      const metrics = calculateCarbonSequestration(payload);
      return {
        offlinePreview: true,
        analysisDate: new Date().toISOString().slice(0, 10),
        engineVersion: 'offline-preview',
        providerUsed: 'offline',
        degradedMode: true,
        eligible: false,
        decision: 'OFFLINE_PREVIEW',
        flags: ['OFFLINE_PREVIEW_UNVERIFIED'],
        parcelAreaHa: Number(((Number(payload.landArea) || 3.5) * 0.404686).toFixed(4)),
        landCover: {
          treeCoverPct: 0,
          croplandPct: 0,
          grassShrubPct: 0,
          mangrovePct: 0,
          waterPct: 0,
          builtUpPct: 0,
          bareSoilPct: 0
        },
        vegetationEvidence: {
          ndviMean12m: 0,
          ndviMin12m: 0,
          ndviMax12m: 0,
          ndviSeasonalityAmp: 0,
          ndreMean12m: 0,
          canopyHeightMeanM: null,
          canopyHeightP90M: null,
          recentForestLossPct5yr: null,
          claimConsistencyScore: 0
        },
        carbonAccounting: {
          unit: 'tCO2e/yr',
          tokenRatio: '1 CarbonCoin = 1 tCO2e',
          grossRemovalsCentral: metrics.grossCentral,
          parcelOwnEmissions: { ricePaddyCh4Co2e: 0, pondWaterCh4Co2e: 0, recentClearingLossCo2e: 0, total: 0 },
          uncertaintyDiscountPct: 20,
          uncertaintyDeduction: Number((metrics.grossCentral * 0.2).toFixed(3)),
          bufferPoolPct: 15,
          bufferDeduction: Number((metrics.grossCentral * 0.8 * 0.15).toFixed(3)),
          netCreditableTco2eYr: metrics.co2OffsetTons,
          provisionalCreditableTco2eYr: 0,
          eligibleCarbonCoins: 0
        },
        areaContext: {
          note: 'Satellite engine offline; connect backend + ml-engine to fetch Climate TRACE v7 & OpenStreetMap context.',
          searchRadiusKm: 15,
          nearbyEmitters: [],
          viirsThermalAnomalies12m: 0,
          osmIndustrialOverlapPct: 0
        },
        dataSources: ['Offline Calculator Preview (Minting Disabled)']
      };
    }
  },

  async verifyAndMintParcel(payload) {
    const geometry = payload.geometry || buildClosedParcelGeoJson(21.2721, 78.5869, payload.landArea || 3.5);
    const res = await fetch(`${BACKEND_URL}/assets/verify`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ ...payload, geometry })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Verification failed');
    }
    if (typeof window !== 'undefined' && data.updatedWalletBalance !== undefined) {
      broadcastCoinUpdate(data.updatedWalletBalance);
    }
    return data;
  },

  async getCreditsSummary() {
    try {
      const res = await fetch(`${BACKEND_URL}/credits/balance`, { headers: getAuthHeaders() });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Offline fallback
    }

    const user = api.getUser();
    const coins = user?.carbonCoins || 0;
    return {
      offlinePreview: true,
      unit: 'tCO2e',
      tokenRatio: '1 CarbonCoin = 1 tCO2e',
      carbonCoins: coins,
      batches: coins > 0
        ? [{ id: 'batch_demo_01', serialId: 'IN-CC-2026-MH-000101', vintageYear: 2026, tco2eIssued: coins, tco2eAvailable: coins, status: 'ACTIVE', species: 'Teak & Bamboo', district: 'Nagpur' }]
        : [],
      corporateBuyers: DEFAULT_DEMO_BUYERS,
      retirements: []
    };
  },

  async retireCredits({ batchId, tco2eToSell, buyerName, buyerId, pricePerTco2eInr = 1550 }) {
    try {
      const res = await fetch(`${BACKEND_URL}/credits/retire`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ batchId, tco2eToSell, buyerName, buyerId, pricePerTco2eInr })
      });
      const data = await res.json();
      if (res.ok) {
        broadcastCoinUpdate(data.newBalance);
        return {
          success: true,
          receiptId: data.retirement?.receipt_code,
          serialId: data.serialId,
          coinsSold: Number(data.retirement?.tco2e_retired || tco2eToSell),
          pricePerCoin: Number(data.retirement?.price_per_tco2e_inr || pricePerTco2eInr),
          payoutAmount: Number(data.retirement?.payout_inr || 0),
          buyerName: data.retirement?.buyer_name || buyerName,
          newBalance: data.newBalance
        };
      }
      return { success: false, error: data.error || 'Retirement failed' };
    } catch {
      return { success: false, error: 'Backend offline: credit retirement requires live Postgres ledger.' };
    }
  },

  async verifyRetirementReceipt(receiptCode) {
    const res = await fetch(`${BACKEND_URL}/credits/retirements/${encodeURIComponent(receiptCode)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Receipt not found');
    }
    return data;
  },

  async getReviewQueue() {
    const res = await fetch(`${BACKEND_URL}/review/queue`, { headers: getAuthHeaders() });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load review queue');
    }
    return data.queue || [];
  },

  async submitReviewDecision(parcelId, { decision, notes = '' }) {
    const res = await fetch(`${BACKEND_URL}/review/${encodeURIComponent(parcelId)}/decision`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ decision, notes })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to submit review decision');
    }
    return data;
  },

  async runReverify({ parcelId, simulatedNdviDrop } = {}) {
    const res = await fetch(`${BACKEND_URL}/review/run-reverify`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        ...(parcelId ? { parcelId } : {}),
        ...(simulatedNdviDrop !== undefined ? { simulatedNdviDrop } : {})
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to run annual re-verification');
    }
    return data;
  },

  async getClusters() {
    try {
      const res = await fetch(`${BACKEND_URL}/clusters`, { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return data.clusters || [];
    } catch {
      return [];
    }
  },

  async createCluster(payload) {
    const res = await fetch(`${BACKEND_URL}/clusters`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create FPO cluster');
    }
    return data;
  },

  async assignParcelsToCluster(clusterId, parcelIds) {
    const res = await fetch(`${BACKEND_URL}/clusters/${encodeURIComponent(clusterId)}/assign`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ parcelIds })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to assign parcels to FPO cluster');
    }
    return data;
  },

  logout() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('authToken');
      localStorage.removeItem('identityVerified');
      localStorage.removeItem('userName');
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userRole');
      broadcastCoinUpdate(0);
    }
  }
};
