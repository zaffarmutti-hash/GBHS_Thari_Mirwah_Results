import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';
import {
  deleteSubjectTeacherPin,
  listSubjectTeacherPins,
  upsertSubjectTeacherPin,
} from '../../../lib/subject-auth';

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
    const pins = await listSubjectTeacherPins();
    return Response.json({ pins }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not load Subject Teacher PINs', err);
  }
}

export async function POST(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();
    await upsertSubjectTeacherPin({
      id: body?.id,
      teacherName: body?.teacherName,
      subject: body?.subject,
      allowedClasses: body?.allowedClasses,
      pin: body?.pin,
      active: body?.active !== undefined ? Boolean(body.active) : true,
    });
    const pins = await listSubjectTeacherPins();
    return Response.json({ ok: true, pins }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not save Subject Teacher PIN', err);
  }
}

export async function DELETE(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = body?.id;
    }
    if (!id) {
      return Response.json(
        { error: 'Missing subject PIN id.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    await deleteSubjectTeacherPin(id);
    const pins = await listSubjectTeacherPins();
    return Response.json({ ok: true, pins }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not delete Subject Teacher PIN', err);
  }
}
