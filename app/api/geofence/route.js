import { getGeofenceSettings, saveGeofenceSettings } from '../../../lib/geofence.js';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth.js';

export const dynamic = 'force-dynamic';

function errorResponse(label, err, status = 400) {
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'DATABASE_URL is missing in Environment Variables', code: 'NO_DB_URL' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { error: err?.message || label },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request) {
  try {
    const geofence = await getGeofenceSettings();
    if (isStaffAuthenticated(request)) {
      return Response.json({ geofence }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return Response.json(
      {
        geofence: {
          enabled: geofence.enabled,
          radiusMeters: geofence.radiusMeters,
          scope: geofence.scope,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return errorResponse('Could not load geofence settings', err, 500);
  }
}

export async function PUT(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();
    const geofence = await saveGeofenceSettings(body);
    return Response.json({ ok: true, geofence }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not save geofence settings', err, 400);
  }
}
