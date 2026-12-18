import { fetchClassExam, fetchSubjectAwardList, getSql } from '../../../lib/db';
import { isLeaveMonth, leaveCountsByTeacher } from '../../../lib/teacher-leave';
import { listLeave } from '../../../lib/teacher-leave-store';
import { fetchRegisterByIds, fetchTeachersByIds } from '../../../lib/office';
import { publicOrigin } from '../../../lib/doc-verify';
import {
  buildIdCardsPdf,
  buildLeavingCertificatesPdf,
  buildRegisterPdf,
  buildResultCardsPdf,
  buildResultSheetPdf,
  buildSubjectAwardPdf,
  buildTeacherRegisterPdf,
} from '../../../lib/pdf-documents';
import { pdfFileResponse } from '../../../lib/pdf-engine';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';
import { getActiveSubjectSession } from '../../../lib/subject-auth';
import { ALL_SUBJECTS, CLASSES } from '../../../lib/subjects';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const KINDS = new Set([
  'sheet',
  'cards',
  'subject-sheet',
  'gr-sheet',
  'teacher-sheet',
  'id-students',
  'id-teachers',
  'leaving',
]);

function cleanIds(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 2000);
}

function errorResponse(label, err) {
  console.error(`${label} failed:`, err.message);
  if (err?.code === 'NO_DB_URL') {
    return Response.json(
      { error: 'The school database is not connected.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { error: err.message && err.message.length < 180 ? err.message : label },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  );
}

async function actor(request) {
  if (isStaffAuthenticated(request)) return { role: 'staff' };
  const teacher = await getActiveSubjectSession(request);
  if (teacher) return { role: 'subject', teacher };
  return null;
}

export async function POST(request) {
  const who = await actor(request);
  if (!who) return unauthorizedStaffResponse();

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const kind = String(body?.kind || '').trim();
  if (!KINDS.has(kind)) {
    return Response.json({ error: 'Unknown document type.' }, { status: 400 });
  }
  if (who.role === 'subject' && kind !== 'subject-sheet') {
    return Response.json(
      { error: 'Subject teachers may download only their subject award list.' },
      { status: 403 }
    );
  }

  const origin = publicOrigin(request);
  const ids = cleanIds(body?.ids);
  if (kind !== 'sheet' && Array.isArray(body.ids) && !ids.length) {
    return Response.json({ error: 'No records match the print selection.' }, { status: 400 });
  }

  try {
    if (kind === 'sheet' || kind === 'cards') {
      const cls = String(body?.class || '').trim();
      if (!CLASSES.includes(cls)) {
        return Response.json({ error: 'Select a valid class.' }, { status: 400 });
      }
      const exam = await fetchClassExam(cls);
      if (!exam) return Response.json({ error: 'Class not found.' }, { status: 404 });
      const built =
        kind === 'sheet'
          ? await buildResultSheetPdf({ origin, exam })
          : await buildResultCardsPdf({ origin, exam, studentIds: ids });
      return pdfFileResponse(built.buffer, built.filename);
    }

    if (kind === 'subject-sheet') {
      const subject = who.role === 'subject' ? who.teacher.subject : String(body?.subject || '').trim();
      if (!ALL_SUBJECTS.includes(subject)) {
        return Response.json({ error: 'Select a valid subject.' }, { status: 400 });
      }
      const classes =
        who.role === 'subject'
          ? who.teacher.allowedClasses
          : Array.isArray(body?.classes)
            ? body.classes.filter((c) => CLASSES.includes(c))
            : CLASSES;
      const award = await fetchSubjectAwardList({
        subject,
        studentIds: ids,
        classes,
      });
      const built = await buildSubjectAwardPdf({
        origin,
        award,
        classLabel: String(body?.classLabel || classes.join(', ')),
        teacherName: String(body?.teacherName || who.teacher?.teacherName || ''),
      });
      return pdfFileResponse(built.buffer, built.filename);
    }

    if (kind === 'gr-sheet' || kind === 'id-students' || kind === 'leaving') {
      const rows = await fetchRegisterByIds(ids);
      if (kind === 'gr-sheet') {
        const built = await buildRegisterPdf({ origin, rows });
        return pdfFileResponse(built.buffer, built.filename);
      }
      if (kind === 'leaving') {
        const built = await buildLeavingCertificatesPdf({ origin, rows: ids.length ? rows : rows.slice(0, 50) });
        return pdfFileResponse(built.buffer, built.filename);
      }
      const built = await buildIdCardsPdf({ origin, rows, kind: 'id-students' });
      return pdfFileResponse(built.buffer, built.filename);
    }

    const rows = await fetchTeachersByIds(ids);
    if (kind === 'teacher-sheet') {
      const month = body.month;
      if (month !== undefined && !isLeaveMonth(month)) {
        return Response.json({ error: 'Choose a valid leave month.' }, { status: 400 });
      }
      const balances = month ? leaveCountsByTeacher(await listLeave(getSql(), month)) : null;
      const built = await buildTeacherRegisterPdf({ origin, rows, month, balances });
      return pdfFileResponse(built.buffer, built.filename);
    }
    const built = await buildIdCardsPdf({ origin, rows, kind: 'id-teachers' });
    return pdfFileResponse(built.buffer, built.filename);
  } catch (err) {
    return errorResponse('Could not generate PDF', err);
  }
}
