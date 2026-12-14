import { fetchFullState, applyPatch, replaceFullState } from '../../../lib/db';

export async function GET() {
  try {
    const state = await fetchFullState();
    return Response.json(state, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/state failed:', err.message);
    return Response.json({ error: 'Failed to load data from database' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const patch = await request.json();
    await applyPatch(patch);
    return Response.json({ ok: true });
  } catch (err) {
    console.error('PATCH /api/state failed:', err.message);
    return Response.json({ error: 'Failed to save changes to database' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const body = await request.json();
    if (!body?.db?.students || typeof body.db.students !== 'object') {
      return Response.json({ error: 'Invalid backup payload' }, { status: 400 });
    }
    await replaceFullState(body);
    const state = await fetchFullState();
    return Response.json(state);
  } catch (err) {
    console.error('PUT /api/state failed:', err.message);
    return Response.json({ error: 'Failed to restore backup to database' }, { status: 500 });
  }
}
