import {
  fetchExamAttendance,
  scanExamSlipQr,
  updateExamAttendanceEntries,
} from '../../../lib/exam-slips';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';
import { getActiveSubjectSession } from '../../../lib/subject-auth';
import { CLASSES } from '../../../lib/subjects';

export const dynamic = 'force-dynamic';

async function resolveActor(request) {
  if (isStaffAuthenticated(request)) {
    return { role: 'staff', label: 'Office Staff', allowedClasses: null, subject: null };
  }
  const teacher = await getActiveSubjectSession(request);
  if (teacher) {
    const label = teacher.teacherName
      ? `${teacher.teacherName} (${teacher.subject})`
      : `${teacher.subject} Teacher`;
    return {
      role: 'subject',
      label,
      allowedClasses: teacher.allowedClasses,
      subject: teacher.subject,
      teacherName: teacher.teacherName,
    };
  }
  return null;
}

function errorResponse(label, err) {
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'The school database is not connected.', code: 'NO_DB_URL' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (err?.code === 'WRONG_SUBJECT') {
    return Response.json(
      {
        error: err.message,
        code: 'WRONG_SUBJECT',
        scannedSubject: err.scannedSubject,
        expectedSubject: err.expectedSubject,
      },
      { status: 409, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (err?.code === 'INVALID_QR' || err?.code === 'INVALID_SUBJECT' || err?.code === 'NOT_FOUND') {
    return Response.json(
      { error: err.message, code: err.code },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (err?.code === 'FORBIDDEN_CLASS') {
    return Response.json(
      { error: err.message, code: err.code },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  console.error(`${label} failed:`, err.message);
  return Response.json(
    { error: label },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const checkOnly = searchParams.get('check') === '1';
  const who = await resolveActor(request);

  if (!who) {
    if (checkOnly) {
      return Response.json(
        { authenticated: false },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return unauthorizedStaffResponse();
  }

  if (checkOnly) {
    return Response.json(
      {
        authenticated: true,
        role: who.role,
        subject: who.subject,
        allowedClasses: who.allowedClasses,
        label: who.label,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const rawClasses = searchParams.get('classes') || searchParams.get('class') || '';
    const requested = rawClasses
      .split(',')
      .map((c) => c.trim())
      .filter((c) => CLASSES.includes(c));

    let targetClasses = requested.length ? requested : CLASSES;
    if (who.role === 'subject') {
      targetClasses = targetClasses.filter((c) => who.allowedClasses.includes(c));
      if (!targetClasses.length) targetClasses = who.allowedClasses;
    }

    const subject = who.role === 'subject' ? who.subject : String(searchParams.get('subject') || '').trim();
    const data = await fetchExamAttendance({ classes: targetClasses, subject });
    return Response.json(
      { ...data, actor: { role: who.role, subject: who.subject, label: who.label } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return errorResponse('Could not load exam attendance', err);
  }
}

export async function POST(request) {
  const who = await resolveActor(request);
  if (!who) return unauthorizedStaffResponse();

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const expectedSubject =
    who.role === 'subject'
      ? who.subject
      : String(body?.expectedSubject || '').trim();

  try {
    const result = await scanExamSlipQr({
      rawInput: body?.token || body?.url || '',
      actorLabel: who.label,
      expectedSubject,
      allowedClasses: who.allowedClasses,
    });
    return Response.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not mark QR attendance', err);
  }
}

export async function PATCH(request) {
  const who = await resolveActor(request);
  if (!who) return unauthorizedStaffResponse();

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  try {
    await updateExamAttendanceEntries({
      entries: body?.entries || [],
      actorLabel: who.label,
      allowedSubjects: who.role === 'subject' ? [who.subject] : null,
      allowedClasses: who.allowedClasses,
    });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return errorResponse('Could not update exam attendance', err);
  }
}
