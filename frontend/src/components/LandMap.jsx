'use client';

import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { filterLocalLocations, searchOnlineLocations } from '../lib/locationSearch';
import {
  buildParcelCornersLatLng,
  geoJsonToLatLngRing,
  getParcelStatusStyle,
  latLngRingToClosedGeoJson
} from '../lib/geojsonHelper';

// 4 Nagpur MRV Demo Presets + Indian Agroforestry Hubs
export const PRESET_LOCATIONS = [
  {
    name: 'Katol Orchard, Nagpur (Valid Agroforestry)',
    lat: 21.3413,
    lng: 78.5169,
    state: 'Maharashtra',
    district: 'Nagpur',
    demoSpecies: 'neem',
    demoTreeCount: 500,
    demoAgeYears: 6,
    demoAcres: 3.5
  },
  {
    name: 'Ambazari Lake, Nagpur (Water Block Demo)',
    lat: 21.1312,
    lng: 79.0417,
    state: 'Maharashtra',
    district: 'Nagpur',
    demoSpecies: 'neem',
    demoTreeCount: 200,
    demoAgeYears: 5,
    demoAcres: 3.0
  },
  {
    name: 'Koradi Power Station (Industrial Block Demo)',
    lat: 21.2489,
    lng: 79.0989,
    state: 'Maharashtra',
    district: 'Nagpur',
    demoSpecies: 'neem',
    demoTreeCount: 300,
    demoAgeYears: 5,
    demoAcres: 3.0
  },
  {
    name: 'Nagpur Seasonal Cropland (Mismatch Demo)',
    lat: 21.0376,
    lng: 78.8510,
    state: 'Maharashtra',
    district: 'Nagpur',
    demoSpecies: 'neem',
    demoTreeCount: 500,
    demoAgeYears: 6,
    demoAcres: 3.5
  },
  { name: 'Wayanad, KL (Bamboo & Forest)', lat: 11.6854, lng: 76.1320, state: 'Kerala', district: 'Wayanad' },
  { name: 'Sundarbans, WB (Mangroves)', lat: 21.9497, lng: 88.9004, state: 'West Bengal', district: 'South 24 Parganas' }
];

export default function LandMap({
  initialLat = 21.3413,
  initialLng = 78.5169,
  landAreaAcres = 3.5,
  parcels = null,
  onLocationSelect,
  readOnly = false,
  showScanEffect = false
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const polygonRef = useRef(null);
  const portfolioLayersRef = useRef([]);
  const vertexMarkersRef = useRef([]);
  const LRef = useRef(null);

  const [currentCoords, setCurrentCoords] = useState({ lat: initialLat, lng: initialLng });
  const [mapType, setMapType] = useState('satellite');
  const [activeLayers, setActiveLayers] = useState({ satellite: null, streets: null });
  const [isLocating, setIsLocating] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const emitSelection = (lat, lng, ringLatLng, extra = {}) => {
    const formatted = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;
    setCurrentCoords({ lat, lng });
    if (onLocationSelect) {
      onLocationSelect({
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        coordinatesString: formatted,
        geometry: latLngRingToClosedGeoJson(ringLatLng),
        ...extra
      });
    }
  };

  const clearVertexMarkers = (map) => {
    for (const vm of vertexMarkersRef.current) {
      try {
        map.removeLayer(vm);
      } catch {
        // ignore
      }
    }
    vertexMarkersRef.current = [];
  };

  const renderPolygon = (L, map, ringCoords, centerLat, centerLng, acres) => {
    if (polygonRef.current) {
      try {
        map.removeLayer(polygonRef.current);
      } catch {
        // ignore
      }
    }
    const areaM2 = (Number(acres) || 2) * 4046.86;

    polygonRef.current = L.polygon(ringCoords, {
      color: '#2e7d32',
      weight: 3,
      fillColor: '#81c784',
      fillOpacity: showScanEffect ? 0.5 : 0.35,
      dashArray: showScanEffect ? '6, 6' : null
    }).addTo(map);

    polygonRef.current.bindPopup(`
      <div style="font-family: sans-serif; font-size: 13px; line-height: 1.5;">
        <strong style="color: #2e7d32;">Parcel Boundary (GeoJSON)</strong><br/>
        Declared Area: <strong>${acres} Acres</strong> (~${Math.round(areaM2).toLocaleString()} m²)<br/>
        Lat: <strong>${centerLat.toFixed(5)}</strong>, Lng: <strong>${centerLng.toFixed(5)}</strong>
      </div>
    `);
  };

  const updateParcelBoundary = (L, map, lat, lng, acres) => {
    if (!map || !L) return;
    const polygonCoords = buildParcelCornersLatLng(lat, lng, acres);
    renderPolygon(L, map, polygonCoords, lat, lng, acres);
    clearVertexMarkers(map);

    if (!readOnly) {
      const vertexIcon = L.divIcon({
        className: 'parcel-vertex-handle',
        html: '<div style="width:12px;height:12px;border-radius:50%;background:#ffffff;border:2px solid #1b5e20;cursor:grab;"></div>',
        iconSize: [12, 12],
        iconAnchor: [6, 6]
      });

      vertexMarkersRef.current = polygonCoords.map((pt, idx) => {
        const vm = L.marker(pt, { icon: vertexIcon, draggable: true }).addTo(map);
        vm.on('dragend', () => {
          const updatedRing = vertexMarkersRef.current.map((m) => {
            const p = m.getLatLng();
            return [p.lat, p.lng];
          });
          renderPolygon(L, map, updatedRing, lat, lng, acres);
          const avgLat = updatedRing.reduce((s, p) => s + p[0], 0) / updatedRing.length;
          const avgLng = updatedRing.reduce((s, p) => s + p[1], 0) / updatedRing.length;
          if (markerRef.current) markerRef.current.setLatLng([avgLat, avgLng]);
          emitSelection(avgLat, avgLng, updatedRing, { origin: 'user-vertex' });
        });
        vm.bindTooltip(`Vertex ${idx + 1} (drag to adjust boundary)`, { direction: 'top' });
        return vm;
      });
    }

    return polygonCoords;
  };

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (typeof window === 'undefined' || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return;

      const container = mapContainerRef.current;
      const L = await import('leaflet');
      if (!isMounted || !mapContainerRef.current) return;
      LRef.current = L;

      if (container._leaflet_id) {
        delete container._leaflet_id;
      }

      const map = L.map(container, {
        center: [initialLat, initialLng],
        zoom: 15,
        zoomControl: true,
        scrollWheelZoom: !readOnly
      });
      mapInstanceRef.current = map;

      const satelliteLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics',
          maxZoom: 18
        }
      );

      const streetsLayer = L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }
      );

      satelliteLayer.addTo(map);
      setActiveLayers({ satellite: satelliteLayer, streets: streetsLayer });

      const customPinIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `
          <div style="
            background: #2e7d32;
            border: 2px solid #ffffff;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            width: 32px;
            height: 32px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.4);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          ">
            <svg style="transform: rotate(45deg); width: 16px; height: 16px; fill: white;" viewBox="0 0 24 24">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
            </svg>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -32]
      });

      const marker = L.marker([initialLat, initialLng], {
        icon: customPinIcon,
        draggable: !readOnly
      }).addTo(map);
      markerRef.current = marker;

      if (readOnly && Array.isArray(parcels) && parcels.length > 0) {
        marker.remove();
        const boundsPts = [];
        for (const parcel of parcels) {
          const ring = geoJsonToLatLngRing(parcel.geometry);
          const fallbackRing = ring.length >= 3
            ? ring
            : buildParcelCornersLatLng(initialLat, initialLng, parcel.landArea || landAreaAcres);
          const style = getParcelStatusStyle(parcel.status);
          const layer = L.polygon(fallbackRing, {
            color: style.color,
            weight: 3,
            fillColor: style.fillColor,
            fillOpacity: 0.42
          }).addTo(map);
          layer.bindPopup(`
            <div style="font-family: sans-serif; font-size: 13px; line-height: 1.5;">
              <strong style="color:${style.color};">${style.label} (${parcel.status})</strong><br/>
              Serial: <code>${parcel.serialId || parcel.surveyNumber || 'Pending'}</code><br/>
              Species: <strong>${parcel.species}</strong> • Net: <strong>${parcel.co2OffsetTons || 0} tCO₂e/yr</strong><br/>
              NDVI: <strong>${parcel.ndviScore ?? 'N/A'}</strong>
            </div>
          `);
          portfolioLayersRef.current.push(layer);
          boundsPts.push(...fallbackRing);
        }
        if (boundsPts.length > 0) {
          map.fitBounds(boundsPts, { padding: [30, 30], maxZoom: 15 });
        }
      } else {
        const initialRing = updateParcelBoundary(L, map, initialLat, initialLng, landAreaAcres);
        emitSelection(initialLat, initialLng, initialRing, { origin: 'init' });
      }

      if (!readOnly) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const ring = updateParcelBoundary(L, map, pos.lat, pos.lng, landAreaAcres);
          emitSelection(pos.lat, pos.lng, ring, { origin: 'user-drag' });
        });

        map.on('click', (e) => {
          const { lat, lng } = e.latlng;
          marker.setLatLng([lat, lng]);
          const ring = updateParcelBoundary(L, map, lat, lng, landAreaAcres);
          emitSelection(lat, lng, ring, { origin: 'user-click' });
        });
      }
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch {
          // ignore
        }
        mapInstanceRef.current = null;
      }
      if (mapContainerRef.current && mapContainerRef.current._leaflet_id) {
        delete mapContainerRef.current._leaflet_id;
      }
    };
  }, []);

  useEffect(() => {
    if (mapInstanceRef.current && LRef.current && !(readOnly && Array.isArray(parcels) && parcels.length > 0)) {
      const movedExternally =
        Math.abs(initialLat - currentCoords.lat) > 0.001 ||
        Math.abs(initialLng - currentCoords.lng) > 0.001;
      const targetLat = movedExternally ? initialLat : currentCoords.lat;
      const targetLng = movedExternally ? initialLng : currentCoords.lng;

      if (movedExternally) {
        mapInstanceRef.current.flyTo([targetLat, targetLng], 15, { duration: 0.9 });
        if (markerRef.current) markerRef.current.setLatLng([targetLat, targetLng]);
        setCurrentCoords({ lat: targetLat, lng: targetLng });
      }
      updateParcelBoundary(LRef.current, mapInstanceRef.current, targetLat, targetLng, landAreaAcres);
    }
  }, [initialLat, initialLng, landAreaAcres]);

  const toggleMapType = (type) => {
    if (!mapInstanceRef.current || !activeLayers.satellite) return;
    const map = mapInstanceRef.current;

    if (type === 'streets') {
      map.removeLayer(activeLayers.satellite);
      activeLayers.streets.addTo(map);
      setMapType('streets');
    } else {
      map.removeLayer(activeLayers.streets);
      activeLayers.satellite.addTo(map);
      setMapType('satellite');
    }
  };

  const jumpToLocation = (loc) => {
    if (!mapInstanceRef.current || !markerRef.current || !LRef.current) return;
    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    const L = LRef.current;

    const targetAcres = loc.demoAcres || landAreaAcres;
    map.flyTo([loc.lat, loc.lng], 15, { duration: 1.0 });
    marker.setLatLng([loc.lat, loc.lng]);
    const ring = updateParcelBoundary(L, map, loc.lat, loc.lng, targetAcres);

    emitSelection(loc.lat, loc.lng, ring, {
      origin: 'user-search',
      name: loc.name,
      state: loc.state,
      district: loc.district,
      presetMeta: loc.demoSpecies
        ? {
            species: loc.demoSpecies,
            treeCount: loc.demoTreeCount,
            treeAgeYears: loc.demoAgeYears,
            landArea: loc.demoAcres
          }
        : null
    });
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (val.trim().length >= 2) {
      const localMatches = filterLocalLocations(val);
      setSearchResults(localMatches);
      setShowDropdown(true);
    } else {
      setSearchResults([]);
      setShowDropdown(false);
    }
  };

  const executeSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    const localMatches = filterLocalLocations(searchQuery);

    try {
      const onlineMatches = await searchOnlineLocations(searchQuery);
      const combined = [...localMatches];
      for (const onl of onlineMatches) {
        if (!combined.some((c) => Math.abs(c.lat - onl.lat) < 0.05 && Math.abs(c.lng - onl.lng) < 0.05)) {
          combined.push(onl);
        }
      }
      setSearchResults(combined);
      setShowDropdown(true);
      if (combined.length > 0) jumpToLocation(combined[0]);
    } catch {
      if (localMatches.length > 0) jumpToLocation(localMatches[0]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      executeSearch();
    }
  };

  const selectSearchResult = (item) => {
    setSearchQuery(item.name);
    setShowDropdown(false);
    jumpToLocation(item);
  };

  const handleUseCurrentLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) return;

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        jumpToLocation({
          name: 'Current Location',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          state: 'Local Region',
          district: 'GPS Fixed'
        });
      },
      () => {
        setIsLocating(false);
        jumpToLocation(PRESET_LOCATIONS[0]);
      },
      { timeout: 5000 }
    );
  };

  const formattedDisplay = `${Math.abs(currentCoords.lat).toFixed(4)}° ${currentCoords.lat >= 0 ? 'N' : 'S'}, ${Math.abs(currentCoords.lng).toFixed(4)}° ${currentCoords.lng >= 0 ? 'E' : 'W'}`;

  return (
    <div className="land-map-wrapper">
      {!readOnly && (
        <search className="map-search-bar-container">
          <div className="search-input-wrapper">
            <label htmlFor="parcel-location-search" className="visually-hidden">
              Search village, district, or PIN code
            </label>
            <svg
              className="search-icon-svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#2e7d32"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ marginRight: '8px' }}
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              id="parcel-location-search"
              name="locationQuery"
              type="search"
              placeholder="Search village, district, or pin code (e.g. Katol, Pune, Wayanad)..."
              value={searchQuery}
              onChange={handleSearchChange}
              onKeyDown={handleKeyDown}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="map-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowDropdown(false);
                }}
                className="clear-search-btn"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
            <button
              type="button"
              onClick={executeSearch}
              className="search-submit-btn"
              disabled={isSearching}
            >
              {isSearching ? 'Searching...' : 'Locate on Map'}
            </button>
          </div>

          {showDropdown && searchResults.length > 0 && (
            <div className="search-dropdown-menu">
              {searchResults.map((item, idx) => (
                <button
                  type="button"
                  key={idx}
                  className="search-result-item"
                  style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none' }}
                  onClick={() => selectSearchResult(item)}
                >
                  <div className="result-name">{item.name}</div>
                  <div className="result-sub">
                    {item.district}, {item.state} • {item.lat.toFixed(4)}° N, {item.lng.toFixed(4)}° E
                  </div>
                </button>
              ))}
            </div>
          )}
        </search>
      )}

      {!readOnly && (
        <div className="map-toolbar">
          <div className="map-layer-selector">
            <button
              type="button"
              className={`layer-btn ${mapType === 'satellite' ? 'active' : ''}`}
              onClick={() => toggleMapType('satellite')}
            >
              Satellite Imagery
            </button>
            <button
              type="button"
              className={`layer-btn ${mapType === 'streets' ? 'active' : ''}`}
              onClick={() => toggleMapType('streets')}
            >
              Street Map
            </button>
          </div>

          <button
            type="button"
            className="action-button secondary gps-btn"
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
          >
            {isLocating ? 'Pinpointing GPS...' : 'Use My GPS Location'}
          </button>
        </div>
      )}

      <div className="map-container-frame">
        <div ref={mapContainerRef} className="map-view-box" />

        {showScanEffect && (
          <div className="map-satellite-scan-overlay">
            <div className="satellite-scan-line" />
            <div className="satellite-tag">SENTINEL-2 MULTI-SPECTRAL CANOPY SCAN ACTIVE</div>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="presets-bar">
          <span className="presets-label">Nagpur MRV Demos &amp; Hubs:</span>
          {PRESET_LOCATIONS.map((loc) => (
            <button
              key={loc.name}
              type="button"
              className="preset-chip"
              onClick={() => jumpToLocation(loc)}
            >
              {loc.name}
            </button>
          ))}
        </div>
      )}

      <div className="coordinates-readout-card">
        <div className="coord-info">
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--primary-green)' }} />
          <div>
            <div className="coord-val">
              <strong>{formattedDisplay}</strong>
            </div>
            <div className="coord-hint">
              {readOnly
                ? 'Target parcel polygon (RFC-7946 GeoJSON)'
                : 'Click map, drag pin, or drag the 4 white corner handles to refine your parcel polygon.'}
            </div>
          </div>
        </div>

        <div className="area-badge">
          Parcel: <strong>{landAreaAcres} Acres</strong>
        </div>
      </div>
    </div>
  );
}
