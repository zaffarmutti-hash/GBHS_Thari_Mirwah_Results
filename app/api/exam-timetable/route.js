import { fetchTimetable, saveTimetable } from '../../../lib/exam-slips';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';
import { getActiveSubjectSession } from '../../../lib/subject-auth';
import { getActiveTeacherSession } from '../../../lib/teacher-auth';

export const dynamic = 'force-dynamic';

function errorResponse(label, err) {
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'The school database is not connected.', code: 'NO_DB_URL' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { error: err?.message || label },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request) {
  const isStaff = isStaffAuthenticated(request);
  const viewTeacher = isStaff ? null : await getActiveTeacherSession(request);
  const subjectTeacher = isStaff || viewTeacher ? null : await getActiveSubjectSession(request);
  if (!isStaff && !viewTeacher && !subjectTeacher) return unauthorizedStaffResponse();

  try {
    const timetable = await fetchTimetable();
    return Response.json({ timetable }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not load exam timetable', err);
  }
}

export async function PUT(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const body = await request.json();
    const timetable = await saveTimetable(body?.entries || []);
    return Response.json({ ok: true, timetable }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not save exam timetable', err);
  }
}
