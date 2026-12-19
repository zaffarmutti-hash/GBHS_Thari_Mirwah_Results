import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

process.env.STAFF_SESSION_SECRET ||= 'test-secret-for-gbhs-thari-mirwah-results-2026-27-key';

const { formatDateFigures, formatDobInWords, normalizeIsoDate } = await import('../lib/dob.js');
const { GR_COLUMNS, formatGrCellValue, normalizeGrRow, rowFromCsv } = await import(
  '../lib/office-fields.js'
);
const { buildLeavingCertificatesPdf, buildRegisterPdf } = await import('../lib/pdf-documents.js');

function extractPdfText(buffer) {
  const raw = buffer.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const chunks = [];
  let match;
  while ((match = streamRegex.exec(raw)) !== null) {
    try {
      const inflated = zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
      const normalized = inflated
        .replace(/<([0-9a-fA-F]+)>/g, (_, hex) => {
          let s = '';
          for (let i = 0; i < hex.length; i += 2) {
            s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
          }
          return `(${s})`;
        })
        .replace(/\)\s*-?\d+(?:\.\d+)?\s*\(/g, '');
      const textMatches = normalized.match(/\((?:\\.|[^\\()])*\)/g) || [];
      for (const tm of textMatches) {
        chunks.push(tm.slice(1, -1).replace(/\\([()\\])/g, '$1'));
      }
    } catch {
      // non-Flate stream (e.g. embedded QR PNG)
    }
  }
  return chunks.join(' ');
}

test('formatDateFigures and formatDobInWords convert ISO and flexible dates accurately', () => {
  assert.equal(formatDateFigures('2012-01-01'), '01-Jan-2012');
  assert.equal(formatDobInWords('2012-01-01'), 'First January Two Thousand Twelve');

  assert.equal(normalizeIsoDate('01-Jan-2012'), '2012-01-01');
  assert.equal(formatDobInWords('01-Jan-2012'), 'First January Two Thousand Twelve');

  assert.equal(normalizeIsoDate('23/10/2011'), '2011-10-23');
  assert.equal(formatDateFigures('23/10/2011'), '23-Oct-2011');
  assert.equal(formatDobInWords('23/10/2011'), 'Twenty-Third October Two Thousand Eleven');

  assert.equal(formatDateFigures('2008-12-31'), '31-Dec-2008');
  assert.equal(formatDobInWords('2008-12-31'), 'Thirty-First December Two Thousand Eight');

  assert.equal(formatDateFigures('2000-02-29'), '29-Feb-2000');
  assert.equal(formatDobInWords('2000-02-29'), 'Twenty-Ninth February Two Thousand');

  assert.equal(formatDobInWords('2011-02-29'), '');

  assert.equal(formatDateFigures('1999-09-19'), '19-Sep-1999');
  assert.equal(formatDobInWords('1999-09-19'), 'Nineteenth September Nineteen Hundred Ninety-Nine');
});

test('GR_COLUMNS places Date of birth (in words) immediately next to Date of birth and auto-populates', () => {
  const dobIdx = GR_COLUMNS.findIndex((c) => c.key === 'dob');
  assert.ok(dobIdx >= 0);
  assert.equal(GR_COLUMNS[dobIdx + 1]?.key, 'dob_words');

  const row = normalizeGrRow({
    id: 'gr-1',
    gr_no: '1042',
    student_name: 'ali raza',
    father_name: 'ghulam mustafa',
    student_class: 'VIII',
    dob: '2012-01-01',
  });
  assert.equal(row.dob, '2012-01-01');
  assert.equal(row.dob_words, 'First January Two Thousand Twelve');
  assert.equal(formatGrCellValue('dob', row), '01-Jan-2012');
  assert.equal(formatGrCellValue('dob_words', row), 'First January Two Thousand Twelve');

  const imported = rowFromCsv(
    { gr_no: '1043', student_name: 'AHMED', dob: '15-Mar-2013' },
    'gr',
    0
  );
  assert.equal(imported.dob, '2013-03-15');
  assert.equal(imported.dob_words, 'Fifteenth March Two Thousand Thirteen');
});

test('General Register PDF and Leaving Certificate PDF include DOB in figures (01-Jan-2012) and in words', async () => {
  const sampleRow = normalizeGrRow({
    id: 'gr-101',
    sr_no: 1,
    gr_no: '4501',
    student_name: 'MUHAMMAD BILAL',
    father_name: 'ABDUL KARIM',
    cnic_bform: '45205-1234567-1',
    gender: 'Male',
    religion: 'Islam',
    student_class: 'IX',
    class_section: 'A',
    dob: '2012-01-01',
    admission_date: '2023-04-03',
    leaving_date: '2026-05-15',
    status: 'Active',
  });

  const regPdf = await buildRegisterPdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    rows: [sampleRow],
  });
  const regText = extractPdfText(regPdf.buffer);
  assert.match(regText, /01-Jan-2012/);
  assert.match(regText, /First January Two Thousand Twelve/);

  const slcPdf = await buildLeavingCertificatesPdf({
    origin: 'https://gbhsmirwahresult.vercel.app',
    rows: [sampleRow],
  });
  const slcText = extractPdfText(slcPdf.buffer);
  assert.match(slcText, /01-Jan-2012/);
  assert.match(slcText, /First January Two Thousand Twelve/);
});
