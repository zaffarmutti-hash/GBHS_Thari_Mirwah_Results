import { fetchFullState, applyPatch, replaceFullState } from '../../../lib/db';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';

export const dynamic = 'force-dynamic';

function errorResponse(label, err) {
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
    const state = await fetchFullState();
    return Response.json(state, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return errorResponse('Failed to load data from database', err);
  }
}

export async function PATCH(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const patch = await request.json();
    await applyPatch(patch);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse('Failed to save changes to database', err);
  }
}

export async function PUT(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();
    if (!body?.db?.students || typeof body.db.students !== 'object') {
      return Response.json({ error: 'Invalid backup payload' }, { status: 400 });
    }
    await replaceFullState(body);
    const state = await fetchFullState();
    return Response.json(state);
  } catch (err) {
    return errorResponse('Failed to restore backup to database', err);
  }
}
