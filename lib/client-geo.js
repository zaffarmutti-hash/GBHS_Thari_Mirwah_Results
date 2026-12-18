'use client';

const EARTH_RADIUS_M = 6371000;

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

let cachedGeo = null;
let cachedAt = 0;
const GEO_CACHE_MS = 35 * 1000;

export function getCachedBrowserGeo() {
  if (cachedGeo && Date.now() - cachedAt < GEO_CACHE_MS) {
    return cachedGeo;
  }
  return null;
}

export function requestBrowserGeo({ forceFresh = false, timeoutMs = 12000 } = {}) {
  if (!forceFresh) {
    const cached = getCachedBrowserGeo();
    if (cached) return Promise.resolve(cached);
  }

  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS / Location is not supported by this web browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(Number(pos.coords.accuracy) || 0),
        };
        cachedGeo = coords;
        cachedAt = Date.now();
        resolve(coords);
      },
      (err) => {
        if (err?.code === 1) {
          reject(
            new Error(
              'Location permission was blocked. Tap the lock icon in your browser address bar, allow Location, and try again.'
            )
          );
          return;
        }
        if (err?.code === 3) {
          reject(new Error('GPS location timed out. Step near a window or turn on phone Location / GPS and retry.'));
          return;
        }
        reject(new Error('Could not read device GPS location. Turn on Location services and try again.'));
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: forceFresh ? 0 : 25000,
      }
    );
  });
}

/**
 * Sends a JSON fetch request, and if the server responds with HTTP 403 + code === 'GEOFENCE_REQUIRED',
 * automatically requests browser GPS coordinates once and retries the request with `geo`.
 */
export async function fetchWithGeofenceRetry(url, { method = 'POST', payload = {} } = {}) {
  const preCached = getCachedBrowserGeo();
  const firstBody = preCached && !payload.geo ? { ...payload, geo: preCached } : payload;

  const firstRes = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(firstBody),
  });

  const firstJson = await firstRes.json().catch(() => ({}));
  if (firstRes.status !== 403 || firstJson?.code !== 'GEOFENCE_REQUIRED') {
    return { res: firstRes, body: firstJson };
  }

  const geo = await requestBrowserGeo({ forceFresh: true });
  const retryRes = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, geo }),
  });
  const retryJson = await retryRes.json().catch(() => ({}));
  return { res: retryRes, body: retryJson };
}
