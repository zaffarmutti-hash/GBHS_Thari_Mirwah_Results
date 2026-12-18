import { fetchClassExam, fetchSubjectAwardList, getSql } from '../../../lib/db';
import { fetchExamAttendance, fetchExamSlipStudents, JUNIOR_CLASSES } from '../../../lib/exam-slips';
import { isLeaveMonth, leaveCountsByTeacher } from '../../../lib/teacher-leave';
import { listLeave } from '../../../lib/teacher-leave-store';
import { fetchRegisterByIds, fetchTeachersByIds } from '../../../lib/office';
import { publicOrigin } from '../../../lib/doc-verify';
import {
  buildExamAttendancePdf,
  buildExamSlipsPdf,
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
import { getActiveTeacherSession } from '../../../lib/teacher-auth';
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
  'exam-slips',
  'attendance-sheet',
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

const TEACHER_VIEW_KINDS = new Set([
  'attendance-sheet',
  'exam-slips',
  'sheet',
  'cards',
  'subject-sheet',
  'gr-sheet',
]);

async function actor(request) {
  if (isStaffAuthenticated(request)) return { role: 'staff' };
  const viewTeacher = await getActiveTeacherSession(request);
  if (viewTeacher) return { role: 'teacher', teacher: viewTeacher };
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
  if (who.role === 'subject' && kind !== 'subject-sheet' && kind !== 'attendance-sheet') {
    return Response.json(
      { error: 'Subject teachers may download only their subject award list or subject attendance register.' },
      { status: 403 }
    );
  }
  if (who.role === 'teacher' && !TEACHER_VIEW_KINDS.has(kind)) {
    return Response.json(
      { error: 'View-only Teacher PINs may download attendance registers, exam slips, class result sheets, result cards, subject award lists, and General Register extracts.' },
      { status: 403 }
    );
  }

  const origin = publicOrigin(request);
  const ids = cleanIds(body?.ids);
  if (kind !== 'sheet' && kind !== 'exam-slips' && kind !== 'attendance-sheet' && Array.isArray(body.ids) && !ids.length) {
    return Response.json({ error: 'No records match the print selection.' }, { status: 400 });
  }

  try {
    if (kind === 'exam-slips') {
      const requestedClasses = Array.isArray(body?.classes)
        ? body.classes.filter((c) => CLASSES.includes(c))
        : body?.class && CLASSES.includes(String(body.class).trim())
          ? [String(body.class).trim()]
          : JUNIOR_CLASSES;
      const slipData = await fetchExamSlipStudents({
        classes: requestedClasses,
        studentIds: ids,
      });
      const built = await buildExamSlipsPdf({
        origin,
        cfg: slipData.cfg,
        timetable: slipData.timetable,
        students: slipData.students,
        label: String(body?.classLabel || (ids.length === 1 ? '' : requestedClasses.join('-'))),
      });
      return pdfFileResponse(built.buffer, built.filename);
    }

    if (kind === 'attendance-sheet') {
      const subject =
        who.role === 'subject'
          ? who.teacher.subject
          : String(body?.subject || '').trim();
      if (subject && !ALL_SUBJECTS.includes(subject)) {
        return Response.json({ error: 'Select a valid subject.' }, { status: 400 });
      }
      let targetClasses = Array.isArray(body?.classes)
        ? body.classes.filter((c) => CLASSES.includes(c))
        : body?.class && CLASSES.includes(String(body.class).trim())
          ? [String(body.class).trim()]
          : JUNIOR_CLASSES;
      if (who.role === 'subject') {
        targetClasses = targetClasses.filter((c) => who.teacher.allowedClasses.includes(c));
        if (!targetClasses.length) targetClasses = who.teacher.allowedClasses;
      }
      const attData = await fetchExamAttendance({ classes: targetClasses, subject });
      const filteredStudents = ids.length
        ? attData.students.filter((s) => ids.includes(s.id))
        : attData.students;
      const built = await buildExamAttendancePdf({
        origin,
        cfg: attData.cfg,
        classes: targetClasses,
        subject,
        students: filteredStudents,
        attendance: attData.attendance,
      });
      return pdfFileResponse(built.buffer, built.filename);
    }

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
