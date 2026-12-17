import { fetchOffice, applyOfficePatch, replaceRegister, replaceTeachers } from '../../../lib/office';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';

export const dynamic = 'force-dynamic';

function errorResponse(label, err) {
  if (['23503', '23001'].includes(err?.code) && err.constraint === 'teacher_leaves_teacher_id_fkey') {
    return Response.json({ error: 'Keep teachers with recorded leave in the register. You can update their service status or import records with their existing IDs.' }, { status: 409 });
  }
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'DATABASE_URL is missing in Vercel Environment Variables', code: 'NO_DB_URL' },
      { status: 503 }
    );
  }
  return Response.json({ error: label }, { status: 500 });
}

export async function GET(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const office = await fetchOffice();
    return Response.json(office, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Failed to load office records', err);
  }
}

export async function PATCH(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const patch = await request.json();
    await applyOfficePatch(patch);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse('Failed to save office records', err);
  }
}

export async function PUT(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();
    if (Array.isArray(body?.register)) await replaceRegister(body.register);
    if (Array.isArray(body?.teachers)) await replaceTeachers(body.teachers);
    const office = await fetchOffice();
    return Response.json(office);
  } catch (err) {
    return errorResponse('Failed to replace office records', err);
  }
}
