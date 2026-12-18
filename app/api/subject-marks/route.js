import { enforceCampusGeofence } from '../../../lib/geofence';
import { isStaffAuthConfigured } from '../../../lib/staff-auth';
import {
  clearSubjectSessionCookie,
  createSubjectSessionCookie,
  fetchSubjectDeskData,
  getActiveSubjectSession,
  saveSubjectTeacherMarks,
  verifySubjectTeacherPin,
} from '../../../lib/subject-auth';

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
    const teacher = await getActiveSubjectSession(request);
    if (!teacher) {
      if (checkOnly) {
        return Response.json(
          { authenticated: false },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return Response.json(
        { error: 'Subject teacher sign-in required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const data = await fetchSubjectDeskData(teacher);
    return Response.json(
      { authenticated: true, ...data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return errorResponse('Could not load subject marks', err);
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

  const subject = String(body?.subject || '').trim();
  const pin = typeof body?.pin === 'string' ? body.pin : '';
  if (!subject || !pin) {
    return Response.json(
      { error: 'Select your subject and enter your Subject Teacher PIN.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await enforceCampusGeofence({
      actionScope: 'login',
      suppliedGeo: body?.geo || null,
      bypass: false,
    });
    const teacher = await verifySubjectTeacherPin(subject, pin);
    if (!teacher) {
      return Response.json(
        { error: 'Incorrect PIN or no active Subject Teacher PIN assigned for this subject.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const data = await fetchSubjectDeskData(teacher);
    return Response.json(
      { ok: true, authenticated: true, ...data },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': createSubjectSessionCookie(teacher.id, cookieIsSecure(request)),
        },
      }
    );
  } catch (err) {
    return errorResponse('Could not sign in subject teacher', err);
  }
}

export async function PATCH(request) {
  try {
    const teacher = await getActiveSubjectSession(request);
    if (!teacher) {
      return Response.json(
        { error: 'Subject teacher session expired. Please sign in again.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const body = await request.json();
    if (Array.isArray(body?.upsertMarks) && body.upsertMarks.length) {
      await saveSubjectTeacherMarks(teacher, body.upsertMarks);
    }
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not save subject marks', err);
  }
}

export async function DELETE(request) {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': clearSubjectSessionCookie(cookieIsSecure(request)),
      },
    }
  );
}
