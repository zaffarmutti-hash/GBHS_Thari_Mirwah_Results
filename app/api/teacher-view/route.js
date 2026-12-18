import { enforceCampusGeofence } from '../../../lib/geofence.js';
import { isStaffAuthConfigured } from '../../../lib/staff-auth.js';
import {
  clearTeacherSessionCookie,
  createTeacherSessionCookie,
  fetchTeacherViewPayload,
  getActiveTeacherSession,
  verifyTeacherPin,
} from '../../../lib/teacher-auth.js';

export const dynamic = 'force-dynamic';

function cookieIsSecure(request) {
  return new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production';
}

function errorResponse(label, err) {
  if (err?.code === 'GEOFENCE_REQUIRED' || err?.code === 'OUTSIDE_GEOFENCE') {
    return Response.json(
      {
        error: err.message,
        code: err.code,
        distanceMeters: err.distanceMeters,
        radiusMeters: err.radiusMeters,
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'Results database is not configured.', code: 'NO_DB_URL' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { error: label },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request) {
  if (!isStaffAuthConfigured()) {
    return Response.json(
      { error: 'STAFF_SESSION_SECRET must be set to at least 32 characters.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { searchParams } = new URL(request.url);
  const checkOnly = searchParams.get('check') === '1';

  try {
    const teacher = await getActiveTeacherSession(request);
    if (!teacher) {
      if (checkOnly) {
        return Response.json(
          { authenticated: false },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return Response.json(
        { error: 'Teacher PIN sign-in required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const data = await fetchTeacherViewPayload(teacher);
    return Response.json(
      { authenticated: true, ...data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return errorResponse('Could not load teacher portal records', err);
  }
}

export async function POST(request) {
  if (!isStaffAuthConfigured()) {
    return Response.json(
      { error: 'STAFF_SESSION_SECRET must be set to at least 32 characters.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const identifier = String(body?.identifier || '').trim();
  const pin = typeof body?.pin === 'string' ? body.pin : '';
  if (!pin || pin.trim().length < 4) {
    return Response.json(
      { error: 'Enter your Teacher PIN (at least 4 digits/characters).' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await enforceCampusGeofence({
      actionScope: 'login',
      suppliedGeo: body?.geo || null,
      bypass: false,
    });

    const verified = await verifyTeacherPin({ identifier, pin });
    if (verified.ambiguous) {
      return Response.json(
        { error: verified.message, code: 'NEEDS_IDENTIFIER' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    if (!verified.teacher) {
      return Response.json(
        {
          error:
            'Incorrect Personal ID / Name or Teacher PIN, or no active PIN has been issued yet by the school office.',
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const data = await fetchTeacherViewPayload(verified.teacher);
    return Response.json(
      { ok: true, authenticated: true, ...data },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': createTeacherSessionCookie(verified.teacher.id, cookieIsSecure(request)),
        },
      }
    );
  } catch (err) {
    return errorResponse('Could not sign in with Teacher PIN', err);
  }
}

export async function DELETE(request) {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': clearTeacherSessionCookie(cookieIsSecure(request)),
      },
    }
  );
}
