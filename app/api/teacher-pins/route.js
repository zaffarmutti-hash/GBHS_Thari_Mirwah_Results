import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth.js';
import {
  bulkIssueTeacherPins,
  deleteTeacherPin,
  listTeachersWithPinStatus,
  upsertTeacherPin,
} from '../../../lib/teacher-auth.js';

export const dynamic = 'force-dynamic';

function errorResponse(label, err) {
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'DATABASE_URL is missing in Environment Variables', code: 'NO_DB_URL' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { error: err?.message || label },
    { status: 400, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const teachers = await listTeachersWithPinStatus();
    return Response.json({ teachers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not load Teacher PINs', err);
  }
}

export async function POST(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();

    if (body?.bulkMode) {
      const bulkResult = await bulkIssueTeacherPins({
        mode: String(body.bulkMode),
        commonPin: body.commonPin || '',
        onlyMissing: Boolean(body.onlyMissing),
        onlyTeaching: Boolean(body.onlyTeaching),
      });
      const teachers = await listTeachersWithPinStatus();
      return Response.json(
        { ok: true, bulkResult, teachers },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await upsertTeacherPin({
      teacherId: body?.teacherId,
      pin: body?.pin,
      active: body?.active !== undefined ? Boolean(body.active) : true,
    });
    const teachers = await listTeachersWithPinStatus();
    return Response.json({ ok: true, teachers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not save Teacher PIN', err);
  }
}

export async function DELETE(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const { searchParams } = new URL(request.url);
    let teacherId = searchParams.get('teacherId') || searchParams.get('id');
    if (!teacherId) {
      const body = await request.json().catch(() => ({}));
      teacherId = body?.teacherId || body?.id;
    }
    if (!teacherId) {
      return Response.json(
        { error: 'Missing teacherId.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    await deleteTeacherPin(teacherId);
    const teachers = await listTeachersWithPinStatus();
    return Response.json({ ok: true, teachers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not remove Teacher PIN', err);
  }
}
