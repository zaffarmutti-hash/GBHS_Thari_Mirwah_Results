import { getSql } from '../../../lib/db';
import { ensureOfficeSchema } from '../../../lib/office';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';
import { checkLeave, isLeaveDate, isLeaveMonth } from '../../../lib/teacher-leave';
import { leaveError, listLeave, removeLeave, writeLeave } from '../../../lib/teacher-leave-store';

async function handle(request, action) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    return await action();
  } catch (error) {
    let message = error.status ? error.message : 'Could not access the leave register. Please retry.';
    let status = error.status || 500;
    if (error.constraint === 'teacher_leave_allowance') {
      message = 'Both casual leave dates have been used for this month.';
      status = 409;
    } else if (error.code === '23505') {
      message = 'Leave already exists for this teacher and date. Reopen the register to edit it.';
      status = 409;
    }
    if (status === 500) console.error('Teacher leave request failed', error.code || error.name);
    return Response.json({ error: message }, { status });
  }
}

export function GET(request) {
  return handle(request, async () => {
    const month = new URL(request.url).searchParams.get('month');
    if (!isLeaveMonth(month)) throw leaveError('Choose a valid month.', 400);
    await ensureOfficeSchema();
    return Response.json({ entries: await listLeave(getSql(), month) }, { headers: { 'Cache-Control': 'no-store' } });
  });
}

function mutate(request) {
  return handle(request, async () => {
    const body = await request.json().catch(() => { throw leaveError('Send a valid leave entry.', 400); });
    const original = body?.original;
    if (request.method !== 'POST') {
      if (!isLeaveDate(original?.date) || typeof original?.revision !== 'string' ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(original.revision)) {
        throw leaveError('Reopen the entry before changing it.', 400);
      }
    }
    if (request.method === 'DELETE') {
      if (typeof body?.teacherId !== 'string' || !body.teacherId.trim()) throw leaveError('Choose a teacher.', 400);
      await ensureOfficeSchema();
      await removeLeave(getSql(), body.teacherId, original);
      return Response.json({ ok: true });
    }
    const error = checkLeave(body);
    if (error) throw leaveError(error, 400);
    await ensureOfficeSchema();
    const entry = await writeLeave(getSql(), body, request.method === 'PATCH' ? original : null);
    return Response.json({ entry }, { status: request.method === 'POST' ? 201 : 200 });
  });
}

export { mutate as POST, mutate as PATCH, mutate as DELETE };
