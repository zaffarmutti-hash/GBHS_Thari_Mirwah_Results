import { ensureInitialized, getSql } from './db.js';
import { ensureOfficeSchema } from './office.js';

const EARTH_RADIUS_M = 6371000;
const VALID_SCOPES = new Set(['attendance', 'both']);

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export function normalizeGeofenceSettings(raw = {}) {
  const latNum = raw.lat === null || raw.lat === '' || raw.lat === undefined ? null : Number(raw.lat);
  const lngNum = raw.lng === null || raw.lng === '' || raw.lng === undefined ? null : Number(raw.lng);
  const validCoords =
    latNum !== null &&
    lngNum !== null &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180;

  const radius = Math.min(5000, Math.max(50, Math.round(Number(raw.radiusMeters) || 250)));
  const scope = VALID_SCOPES.has(raw.scope) ? raw.scope : 'attendance';
  const enabled = Boolean(raw.enabled) && validCoords;

  return {
    enabled,
    lat: validCoords ? Number(latNum.toFixed(6)) : null,
    lng: validCoords ? Number(lngNum.toFixed(6)) : null,
    radiusMeters: radius,
    scope,
  };
}

export function evaluateGeofence(settings, suppliedGeo, actionScope = 'attendance') {
  const cfg = normalizeGeofenceSettings(settings);
  if (!cfg.enabled || cfg.lat === null || cfg.lng === null) {
    return { allowed: true, distanceMeters: null, radiusMeters: cfg.radiusMeters };
  }
  if (actionScope === 'login' && cfg.scope !== 'both') {
    return { allowed: true, distanceMeters: null, radiusMeters: cfg.radiusMeters };
  }

  const lat = Number(suppliedGeo?.lat);
  const lng = Number(suppliedGeo?.lng);
  const accuracy = Number(suppliedGeo?.accuracy);

  if (
    !suppliedGeo ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return {
      allowed: false,
      code: 'GEOFENCE_REQUIRED',
      radiusMeters: cfg.radiusMeters,
      message:
        'Campus GPS geofencing is enabled. Please allow browser Location / GPS access on your device and try again.',
    };
  }

  const distanceMeters = Math.round(haversineMeters(cfg.lat, cfg.lng, lat, lng));
  const gpsJitterAllowance =
    Number.isFinite(accuracy) && accuracy > 0 && accuracy <= 350
      ? Math.min(50, Math.round(accuracy))
      : 0;

  if (distanceMeters <= cfg.radiusMeters + gpsJitterAllowance) {
    return {
      allowed: true,
      distanceMeters,
      radiusMeters: cfg.radiusMeters,
    };
  }

  const coarseHint =
    Number.isFinite(accuracy) && accuracy > 800
      ? ` (device location accuracy is coarse: ±${Math.round(accuracy)}m — use a mobile phone with GPS enabled on school campus)`
      : '';

  return {
    allowed: false,
    code: 'OUTSIDE_GEOFENCE',
    distanceMeters,
    radiusMeters: cfg.radiusMeters,
    message: `Outside school geofence: your device is ~${distanceMeters}m from GBHS Thari Mirwah campus (allowed radius: ${cfg.radiusMeters}m)${coarseHint}.`,
  };
}

export async function getGeofenceSettings() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT geofence_enabled, geofence_lat, geofence_lng, geofence_radius_m, geofence_scope
     FROM app_settings
     WHERE id = 1`
  );
  const r = rows[0] || {};
  return normalizeGeofenceSettings({
    enabled: r.geofence_enabled,
    lat: r.geofence_lat,
    lng: r.geofence_lng,
    radiusMeters: r.geofence_radius_m,
    scope: r.geofence_scope,
  });
}

export async function saveGeofenceSettings(input = {}) {
  const wantEnabled = Boolean(input.enabled);
  const normalized = normalizeGeofenceSettings(input);
  if (wantEnabled && (normalized.lat === null || normalized.lng === null)) {
    throw new Error('Capture or enter valid school GPS coordinates (Latitude & Longitude) before enabling geofencing.');
  }

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  await sql.query(
    `UPDATE app_settings
     SET geofence_enabled = $1,
         geofence_lat = $2,
         geofence_lng = $3,
         geofence_radius_m = $4,
         geofence_scope = $5,
         updated_at = NOW()
     WHERE id = 1`,
    [
      normalized.enabled,
      normalized.lat,
      normalized.lng,
      normalized.radiusMeters,
      normalized.scope,
    ]
  );
  return normalized;
}

export async function enforceCampusGeofence({
  actionScope = 'attendance',
  suppliedGeo = null,
  bypass = false,
} = {}) {
  if (bypass) return { allowed: true };
  const settings = await getGeofenceSettings();
  const check = evaluateGeofence(settings, suppliedGeo, actionScope);
  if (!check.allowed) {
    const err = new Error(check.message);
    err.code = check.code;
    err.distanceMeters = check.distanceMeters;
    err.radiusMeters = check.radiusMeters;
    err.status = 403;
    throw err;
  }
  return check;
}
