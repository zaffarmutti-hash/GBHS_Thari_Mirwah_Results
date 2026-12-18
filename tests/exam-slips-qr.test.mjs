import test from 'node:test';
import assert from 'node:assert/strict';
import PDFDocument from 'pdfkit';
import { verifyLink } from '../lib/doc-verify.js';
import { formatExamDate, parseSlipQrToken, subjectsForLevel } from '../lib/exam-slips.js';
import { buildExamAttendancePdf, buildExamSlipsPdf } from '../lib/pdf-documents.js';

process.env.STAFF_SESSION_SECRET =
  process.env.STAFF_SESSION_SECRET || 'test-secret-for-gbhs-exam-slips-1234567890';

test('Junior classes VI, VII, VIII have 10 subjects and signed per-subject QR tokens verify cleanly', () => {
  for (const lv of ['VI', 'VII', 'VIII']) {
    const subs = subjectsForLevel(lv);
    assert.equal(subs.length, 10);
    assert.ok(subs.includes('Urdu'));
    assert.ok(subs.includes('English'));
  }

  const url = verifyLink('https://gbhsmirwahresult.vercel.app', {
    k: 'slip',
    d: '2026-12-18',
    id: 'VI-A-0',
    c: 'VI-A',
    s: '601',
    sub: 'Urdu',
  });
  const parsed = parseSlipQrToken(url);
  assert.ok(parsed);
  assert.equal(parsed.studentId, 'VI-A-0');
  assert.equal(parsed.cls, 'VI-A');
  assert.equal(parsed.seat, '601');
  assert.equal(parsed.subject, 'Urdu');

  // Tampered token must fail verification
  assert.equal(parseSlipQrToken(`${url}tamper`), null);
  assert.equal(formatExamDate('2026-12-21'), 'Mon, 21 Dec 2026');
});

test('buildExamSlipsPdf renders exactly 1 page per student with 10-subject timetable and QRs for VI, VII, VIII', async () => {
  const cfg = {
    school: 'Government Boys High School, Thari Mirwah',
    exam: 'Mid Term Examination 2026-27',
    max: 100,
    pass: 33,
  };
  const timetable = {};
  for (const lv of ['VI', 'VII', 'VIII']) {
    timetable[lv] = subjectsForLevel(lv).map((subject, idx) => ({
      classLevel: lv,
      subject,
      sortOrder: idx + 1,
      examDate: `2026-12-${String(21 + idx).padStart(2, '0')}`,
      examTime: '09:00 AM - 12:00 PM',
      room: `Class ${lv} Hall`,
    }));
  }
  const students = [
    { id: 'VI-A-0', cls: 'VI-A', seat: '601', name: 'Ali Raza', father: 'Ghulam Qadir' },
    { id: 'VII-A-0', cls: 'VII-A', seat: '701', name: 'Bilal Ahmed', father: 'Manzoor Hussain' },
    { id: 'VIII-A-0', cls: 'VIII-A', seat: '801', name: 'Danish Ali', father: 'Ayaz Ali' },
  ];

  // Spy page count via PDF markers
  const built = await buildExamSlipsPdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    cfg,
    timetable,
    students,
    label: 'VI-VII-VIII',
  });

  assert.equal(built.filename, 'gbhs-exam-slips-VI-VII-VIII.pdf');
  assert.ok(Buffer.isBuffer(built.buffer));
  assert.equal(built.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  const rawPdf = built.buffer.toString('latin1');
  const pageMatches = rawPdf.match(/\/Type\s*\/Page\b/g) || [];
  assert.equal(pageMatches.length, 3, 'Expected exactly 1 page per student (3 pages total)');
});

test('buildExamAttendancePdf generates single-subject and class-matrix attendance sheets', async () => {
  const cfg = {
    school: 'Government Boys High School, Thari Mirwah',
    exam: 'Mid Term Examination 2026-27',
    max: 100,
    pass: 33,
  };
  const students = [
    { id: 'VI-A-0', cls: 'VI-A', seat: '601', name: 'Ali Raza', father: 'Ghulam Qadir' },
    { id: 'VI-A-1', cls: 'VI-A', seat: '602', name: 'Bilal Ahmed', father: 'Manzoor Hussain' },
  ];
  const attendance = {
    'VI-A-0': { Urdu: { status: 'P', scannedAt: '2026-12-21T04:15:00.000Z', method: 'qr' } },
    'VI-A-1': { Urdu: { status: 'A', scannedAt: '2026-12-21T05:00:00.000Z', method: 'manual' } },
  };

  const singleSub = await buildExamAttendancePdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    cfg,
    classes: ['VI-A'],
    subject: 'Urdu',
    students,
    attendance,
  });
  assert.equal(singleSub.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

  const matrix = await buildExamAttendancePdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    cfg,
    classes: ['VI-A'],
    subject: '',
    students,
    attendance,
  });
  assert.equal(matrix.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
});
