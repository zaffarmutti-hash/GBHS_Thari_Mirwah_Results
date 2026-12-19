import { fetchStudentResult } from './db.js';
import { formatDateFigures, formatDobInWords } from './dob.js';
import { verifyDocToken } from './doc-verify.js';
import { formatExamDate, lookupSlipVerification } from './exam-slips.js';
import { fetchRegisterByIds, fetchTeachersByIds } from './office.js';
import { SCHOOL } from './school.js';

const KIND_LABELS = {
  sheet: 'Class result sheet',
  result: 'Individual result card',
  subject: 'Subject award list',
  gr: 'General Register extract',
  teachers: 'Teachers’ service register',
  sid: 'Student identity card',
  tid: 'Staff identity card',
  slc: 'School Leaving Certificate',
  slip: 'Examination admit slip',
  att: 'Examination attendance register',
};

export async function resolveVerifiedDocument(token) {
  const payload = verifyDocToken(token);
  if (!payload?.k || !KIND_LABELS[payload.k]) {
    return { ok: false, error: 'This QR code is not a valid GBHS official document.' };
  }

  const kind = payload.k;
  const issued = payload.d || '';
  const base = {
    ok: true,
    kind,
    title: KIND_LABELS[kind],
    school: SCHOOL.full,
    semis: SCHOOL.semis,
    issued,
  };

  try {
    if (kind === 'slc' || kind === 'sid') {
      const rows = await fetchRegisterByIds([String(payload.id || '')]);
      const row = rows[0];
      if (!row) return { ok: false, error: 'No matching student record was found in the General Register.' };
      return {
        ...base,
        fields: [
          ['Student', row.student_name],
          ['Father', row.father_name],
          ['GR No.', row.gr_no],
          ['Class', `${row.student_class || '—'} ${row.class_section || ''}`.trim()],
          ['Date of birth', formatDateFigures(row.dob)],
          kind === 'slc' ? ['Date of birth (in words)', formatDobInWords(row.dob)] : null,
          ['Date of leaving', formatDateFigures(row.leaving_date)],
          ['Status', row.status],
          kind === 'slc' ? ['Certificate', payload.n || ''] : ['B-Form', row.cnic_bform],
        ].filter((pair) => pair && pair[1]),
      };
    }

    if (kind === 'tid') {
      const rows = await fetchTeachersByIds([String(payload.id || '')]);
      const row = rows[0];
      if (!row) return { ok: false, error: 'No matching staff record was found.' };
      return {
        ...base,
        fields: [
          ['Name', row.name],
          ['Designation', row.designation],
          ['Employee No.', row.emp_no],
          ['Subject', row.subject],
          ['Status', row.status],
        ],
      };
    }

    if (kind === 'slip') {
      const info = await lookupSlipVerification(payload);
      if (!info) {
        return { ok: false, error: 'No matching student was found in the examination roster for this slip.' };
      }
      const presentCount = info.schedule.filter((s) => s.attendance?.status === 'P').length;
      const todayPaper = info.schedule.find((s) => s.isToday);
      return {
        ...base,
        fields: [
          ['Student', info.student.name],
          ['Father', info.student.father],
          ['Class & Section', info.student.cls],
          ['Seat / Roll No.', info.student.seat],
          ['Examination', info.exam],
          todayPaper
            ? ['Scheduled Today', `${todayPaper.subject} (${todayPaper.examTime})`]
            : null,
          ['Papers Attended', `${presentCount} of ${info.schedule.length} subjects marked Present`],
        ].filter(Boolean),
        slip: {
          token,
          studentId: info.student.id,
          cls: info.student.cls,
          seat: info.student.seat,
          name: info.student.name,
          father: info.student.father,
          schedule: info.schedule,
          suggestedSubject: info.suggestedSubject,
          todayIso: info.todayIso,
        },
      };
    }

    if (kind === 'result') {
      const data = await fetchStudentResult({ cls: payload.c, seat: payload.s });
      if (!data?.result) return { ok: false, error: 'No matching result card was found for that seat number.' };
      const r = data.result;
      return {
        ...base,
        fields: [
          ['Student', r.name],
          ['Class', r.cls],
          ['Seat', r.seat],
          ['Examination', data.cfg.exam],
          ['Result', r.result === 'INCOMPLETE' ? 'PENDING' : r.result],
          ['Grade', r.grade],
          ['Total', `${r.total} / ${r.maxTotal}`],
        ],
      };
    }

    return {
      ...base,
      fields: [
        ['Document', KIND_LABELS[kind]],
        ['Issued', issued],
        payload.c ? ['Class', payload.c] : null,
        payload.sub ? ['Subject', payload.sub] : null,
        payload.n !== undefined ? ['Records on this copy', String(payload.n)] : null,
      ].filter(Boolean),
      note: 'This QR confirms the PDF was issued by Government Boys High School, Thari Mirwah. Compare the issue date and record count with the printed copy.',
    };
  } catch (err) {
    if (err?.code === 'NO_DB_URL') {
      return { ok: false, error: 'The school database is not connected, so this document cannot be verified yet.' };
    }
    console.error('Document verify failed:', err.message);
    return { ok: false, error: 'Could not verify this document right now.' };
  }
}
