import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

process.env.STAFF_SESSION_SECRET ||= 'test-secret-for-unit-tests-only-32bytes!';

import { subjectLimits } from '../lib/subjects.js';
import { computeStudentResult } from '../lib/results.js';
import {
  buildResultCardsPdf,
  buildResultSheetPdf,
  buildSubjectAwardPdf,
} from '../lib/pdf-documents.js';

function extractPdfText(pdfBuffer) {
  const raw = pdfBuffer.toString('latin1');
  const streams = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const chunk = Buffer.from(m[1], 'latin1');
    let body = m[1];
    try {
      body = zlib.inflateSync(chunk).toString('latin1');
    } catch {}
    // Join TJ kerning fragments [<...> -10 <...>] or [(...) -10 (...)] and decode hex strings
    const unkerned = body
      .replace(/<([0-9a-fA-F]+)>/g, (_, hex) => {
        try {
          return '(' + Buffer.from(hex, 'hex').toString('latin1') + ')';
        } catch {
          return '';
        }
      })
      .replace(/\)\s*-?\d+(?:\.\d+)?\s*\(/g, '');
    streams.push(unkerned);
  }
  return streams.join('\n');
}

function countPdfPages(pdfBuffer) {
  const raw = pdfBuffer.toString('latin1');
  const matches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

test('Class IX and X Urdu use 75 max marks and 17 passing marks while VI-VIII keep 100/33', () => {
  const cfg = { school: 'GBHS Thari Mirwah', exam: 'Mid Term 2026-27', max: 100, pass: 33 };
  assert.deepEqual(subjectLimits('X-A', 'Urdu', cfg), { max: 75, passMark: 17, passPct: 23 });
  assert.deepEqual(subjectLimits('IX-A', 'Urdu', cfg), { max: 75, passMark: 17, passPct: 23 });
  assert.deepEqual(subjectLimits('VI-A', 'Urdu', cfg), { max: 100, passMark: 33, passPct: 33 });
  assert.deepEqual(subjectLimits('X-A', 'English', cfg), { max: 100, passMark: 33, passPct: 33 });

  const passUrdu = computeStudentResult(
    { id: '1', seat: '901', name: 'Student A', father: 'Father A' },
    { English: '50', Physics: '50', Mathematics: '50', Biology: '50', Chemistry: '50', Urdu: '17', 'Pak Study': '50' },
    'X-A',
    cfg
  );
  assert.equal(passUrdu.maxTotal, 675);
  assert.equal(passUrdu.result, 'PASS');
  assert.deepEqual(passUrdu.fails, []);

  const failUrdu = computeStudentResult(
    { id: '2', seat: '902', name: 'Student B', father: 'Father B' },
    { English: '50', Physics: '50', Mathematics: '50', Biology: '50', Chemistry: '50', Urdu: '16', 'Pak Study': '50' },
    'X-A',
    cfg
  );
  assert.equal(failUrdu.result, 'FAIL');
  assert.deepEqual(failUrdu.fails, ['Urdu']);
});

test('Subject award PDF renders 72 students on 1 portrait page without GB logo and marks unentered as Absent', async () => {
  const cfg = { school: 'Government Boys High School, Thari Mirwah', exam: 'Mid Term Examination 2026-27', max: 100, pass: 33 };
  const rows = Array.from({ length: 72 }, (_, i) => {
    const entered = i < 51;
    const mark = entered ? String(15 + (i % 55)) : '';
    const fail = entered && Number(mark) < 17;
    return {
      id: `X-A-${i}`,
      cls: 'X-A',
      seat: String(901 + i),
      name: `Student Name ${i + 1}`,
      father: '',
      mark,
      max: 75,
      passMark: 17,
      pending: !entered,
      fail,
      status: !entered ? '' : fail ? 'Fail' : 'Pass',
    };
  });

  const pdf = await buildSubjectAwardPdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    award: { cfg, subject: 'Urdu', rows, max: 100, passMark: 33, passPct: 33 },
    classLabel: 'X-A',
    teacherName: 'Test Teacher',
  });

  assert.equal(countPdfPages(pdf.buffer), 1);
  const raw = pdf.buffer.toString('latin1');
  assert.match(raw, /\/MediaBox\s*\[\s*0\s+0\s+595\.28\s+841\.89\s*\]/);
  const text = extractPdfText(pdf.buffer);
  assert.ok(!text.includes('(GB)'), 'Should not render GB circle crest text');
  assert.ok(text.includes('Absent'), 'Unentered marks should render Absent');
  assert.ok(text.includes('Max 75'), 'Class X Urdu should display Max 75');
  assert.ok(text.includes('Pass 17'), 'Class X Urdu should display Pass 17');
});

test('Subject award PDF uses 2 columns cleanly for 23 students on 1 portrait page', async () => {
  const cfg = { school: 'Government Boys High School, Thari Mirwah', exam: 'Mid Term Examination 2026-27', max: 100, pass: 33 };
  const rows = Array.from({ length: 23 }, (_, i) => ({
    id: `X-B-${i}`,
    cls: 'X-B',
    seat: String(1001 + i),
    name: `Student ${i + 1}`,
    father: '',
    mark: i === 22 ? '' : '40',
    max: 75,
    passMark: 17,
    pending: i === 22,
    fail: false,
    status: i === 22 ? '' : 'Pass',
  }));
  const pdf = await buildSubjectAwardPdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    award: { cfg, subject: 'Urdu', rows, max: 100, passMark: 33, passPct: 33 },
    classLabel: 'X-B',
  });
  assert.equal(countPdfPages(pdf.buffer), 1);
  const text = extractPdfText(pdf.buffer);
  assert.ok(text.includes('Absent'));
});

test('Result sheet and result cards PDFs render successfully with Absent for missing marks and 675 total for Class X', async () => {
  const cfg = { school: 'Government Boys High School, Thari Mirwah', exam: 'Mid Term Examination 2026-27', max: 100, pass: 33 };
  const stu1 = computeStudentResult(
    { id: 'X-A-0', seat: '901', name: 'Ahmed Raza', father: 'Ali' },
    { English: '45', Urdu: '17' },
    'X-A',
    cfg
  );
  const stu2 = computeStudentResult(
    { id: 'X-A-1', seat: '902', name: 'Absent Student', father: 'Bux' },
    {},
    'X-A',
    cfg
  );
  const exam = {
    cfg,
    cls: 'X-A',
    subjects: ['English', 'Physics', 'Mathematics', 'Biology', 'Chemistry', 'Urdu', 'Pak Study'],
    max: 100,
    passMark: 33,
    rows: [stu1, stu2],
  };

  const sheet = await buildResultSheetPdf({ origin: 'https://gbhsmirwahresult.vercel.app', exam });
  assert.equal(countPdfPages(sheet.buffer), 1);
  const sheetText = extractPdfText(sheet.buffer);
  assert.ok(sheetText.includes('Absent'));
  assert.ok(sheetText.includes('Tot/675'));

  const cards = await buildResultCardsPdf({ origin: 'https://gbhsmirwahresult.vercel.app', exam });
  assert.equal(countPdfPages(cards.buffer), 1);
  const cardsText = extractPdfText(cards.buffer);
  assert.ok(cardsText.includes('Absent'));
  assert.ok(cardsText.includes('675'));
  assert.ok(cardsText.includes('75'));
  assert.ok(cardsText.includes('17'));
});
