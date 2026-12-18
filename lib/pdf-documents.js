import { SCHOOL } from './school.js';
import { classStats, examLimits, remarkOf } from './results.js';
import {
  bufferPdf,
  contentBox,
  createDoc,
  dash,
  drawOfficialHead,
  drawPageBorder,
  drawSignatures,
  drawTable,
  drawWatermark,
  fitWidths,
  GOLD,
  GREEN,
  NAVY,
  signedQr,
  stampPages,
  todayIso,
  todayLong,
} from './pdf-engine.js';

function issuedPayload(kind, extra = {}) {
  return { k: kind, d: todayIso(), ...extra };
}

function markText(v) {
  if (v === '' || v === undefined) return '';
  return v === 'A' ? 'Ab' : String(v);
}

function continueHead(doc, title, qr) {
  drawWatermark(doc);
  const box = contentBox(doc);
  doc.fillColor(GREEN).font('Times-Bold').fontSize(11).text(`${SCHOOL.short} — ${title} (continued)`, box.left, box.top, {
    width: box.width - (qr ? 80 : 0),
  });
  if (qr) doc.image(qr, box.right - 54, box.top - 4, { width: 52, height: 52 });
  return box.top + (qr ? 54 : 18);
}

export async function buildResultSheetPdf({ origin, exam }) {
  const { cfg, cls, subjects, max, passMark, rows } = exam;
  const stats = classStats(rows);
  const qr = await signedQr(origin, issuedPayload('sheet', { c: cls, n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 28, title: `${cfg.exam} result sheet ${cls}` });
  const title = `${cfg.exam} — Class result sheet`;
  const sub = `Class ${cls}  ·  Max ${max} / subject  ·  Pass ${passMark}  ·  ${todayLong()}  ·  ${rows.length} students`;
  let y = drawOfficialHead(doc, { title, subtitle: sub, qr: qr.png, qrCaption: 'Official sheet' });
  const box = contentBox(doc);
  const parts = [28, 42, 110, ...subjects.map(() => 36), 48, 32, 28, 28, 42];
  const widths = fitWidths(box.width, parts);
  const headers = ['S.No', 'Seat', 'Name', ...subjects.map((s) => s.slice(0, 10)), `Tot/${subjects.length * max}`, '%', 'Gr.', 'Pos.', 'Result'];
  const tableRows = rows.map((r, i) => {
    const failIndexes = [];
    const cells = [
      i + 1,
      r.seat || '',
      r.name || '',
      ...subjects.map((s, si) => {
        const paper = r.papers.find((p) => p.subject === s);
        const v = paper?.mark ?? '';
        if (paper?.fail) failIndexes.push(3 + si);
        return markText(v);
      }),
      r.total,
      r.result === 'INCOMPLETE' ? '' : r.pct.toFixed(1),
      r.grade === '-' ? '' : r.grade,
      r.rank || '',
      r.result === 'INCOMPLETE' ? '' : r.result,
    ];
    return { cells, failIndexes, aligns: ['center', 'left', 'left'] };
  });
  const maxY = box.bottom - 58;
  y = drawTable(doc, {
    x: box.left,
    y,
    widths,
    headers,
    rows: tableRows,
    fontSize: subjects.length > 8 ? 6.5 : 7.5,
    maxY,
    onNewPage: () => continueHead(doc, `Class ${cls} result sheet`, qr.png),
  });
  const box2 = contentBox(doc);
  if (y > box2.bottom - 52) {
    doc.addPage();
    y = continueHead(doc, `Class ${cls} result sheet`, qr.png);
  }
  doc.font('Helvetica').fontSize(8).fillColor('#222')
    .text(
      `Total ${stats.n}  ·  Declared ${stats.done}  ·  Passed ${stats.pass}  ·  Failed ${stats.fail}  ·  Pass % ${stats.rate}%` +
        (stats.top ? `  ·  Topper ${stats.top.name} (${stats.top.total})` : ''),
      box2.left,
      y + 8,
      { width: box2.width }
    );
  doc.fontSize(7).fillColor('#444')
    .text('Grades: A-1 80%+ · A 70%+ · B 60%+ · C 50%+ · D 40%+ · E 33%+ · F below pass · A/Ab = Absent · Red marks = below pass.', box2.left, y + 20, { width: box2.width });
  drawSignatures(doc, ['Class Teacher', 'Examination In-charge', 'Head Master'], y + 42);
  stampPages(doc, `Result sheet · ${cls} · ${cfg.exam}`);
  return {
    buffer: await bufferPdf(doc),
    filename: `gbhs-result-sheet-${cls}.pdf`,
  };
}

async function drawResultCard(doc, { cfg, r, qr, max, passMark, y0 }) {
  const box = contentBox(doc);
  const top = y0;
  const height = (doc.page.height / 2) - 24;
  doc.save();
  doc.lineWidth(1.2).strokeColor(GREEN).rect(box.left, top, box.width, height).stroke();
  doc.lineWidth(0.4).strokeColor(GOLD).rect(box.left + 4, top + 4, box.width - 8, height - 8).stroke();
  doc.restore();
  drawCrestMini(doc, box.left + 10, top + 10, 28);
  doc.fillColor(GREEN).font('Times-Bold').fontSize(12)
    .text(cfg.school, box.left + 44, top + 10, { width: box.width - 130 });
  doc.fillColor(NAVY).font('Helvetica').fontSize(8)
    .text(`${cfg.exam} — Result card`, box.left + 44, top + 26, { width: box.width - 130 });
  doc.image(qr.png, box.right - 78, top + 8, { width: 62, height: 62 });
  doc.fillColor(GREEN).font('Helvetica').fontSize(6)
    .text('Verify online', box.right - 78, top + 70, { width: 62, align: 'center' });

  const infoY = top + 48;
  doc.font('Helvetica').fontSize(8).fillColor('#222');
  const info = [
    [`Name`, r.name],
    [`Father`, r.father || '________________'],
    [`Class`, r.cls],
    [`Seat No.`, r.seat || '______'],
  ];
  info.forEach((pair, i) => {
    const x = box.left + 12 + (i % 2) * ((box.width - 90) / 2);
    const y = infoY + Math.floor(i / 2) * 12;
    doc.font('Helvetica-Bold').text(`${pair[0]}: `, x, y, { continued: true, width: 200 });
    doc.font('Helvetica').text(String(pair[1]));
  });

  const papers = r.papers || [];
  const widths = fitWidths(box.width - 24, [160, 50, 50, 70, 70]);
  const tableRows = papers.map((p) => {
    const subMax = p.max != null ? p.max : max;
    const subPass = p.passMark != null ? p.passMark : passMark;
    return {
      cells: [p.subject, subMax, subPass, p.mark === 'A' ? 'Absent' : p.mark || '', p.mark === '' ? '' : p.fail ? 'Fail' : 'Pass'],
      failIndexes: p.fail ? [3, 4] : [],
    };
  });
  tableRows.push({
    cells: ['Total', r.maxTotal != null ? r.maxTotal : papers.length * max, '', r.total, ''],
    bold: true,
  });
  let y = drawTable(doc, {
    x: box.left + 12,
    y: infoY + 30,
    widths,
    headers: ['Subject', 'Max', 'Pass', 'Obtained', 'Status'],
    rows: tableRows,
    fontSize: 8,
    maxY: top + height - 52,
    aligns: ['left', 'center', 'center', 'center', 'center'],
  });
  doc.font('Helvetica').fontSize(8).fillColor('#111')
    .text(
      `Percentage: ${r.result === 'INCOMPLETE' ? '—' : `${r.pct.toFixed(1)}%`}    Grade: ${r.grade}    Position: ${r.rank || '—'}    Result: ${r.result === 'INCOMPLETE' ? 'PENDING' : r.result}`,
      box.left + 12,
      y + 6,
      { width: box.width - 24 }
    );
  doc.text(`Remarks: ${remarkOf(r) || '—'}${r.fails?.length ? ` — failed in ${r.fails.join(', ')}` : ''}`, box.left + 12, y + 18, {
    width: box.width - 24,
  });
  drawSignatures(doc, ['Class Teacher', 'Head Master'], top + height - 28);
}

function drawCrestMini(doc, x, y, size) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  doc.save();
  doc.circle(cx, cy, size / 2).fill(GREEN);
  doc.circle(cx, cy, size / 2 - 1.2).lineWidth(1).strokeColor(GOLD).stroke();
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(size * 0.32);
  doc.text('GB', x, y + size * 0.3, { width: size, align: 'center' });
  doc.restore();
}

export async function buildResultCardsPdf({ origin, exam, studentIds }) {
  const { cfg, rows, max, passMark } = exam;
  const wanted = Array.isArray(studentIds) && studentIds.length
    ? rows.filter((r) => studentIds.includes(r.id))
    : rows;
  if (!wanted.length) throw new Error('No students to put on result cards.');
  const doc = createDoc({ margin: 28, title: `${cfg.exam} result cards ${exam.cls}` });
  for (let i = 0; i < wanted.length; i += 1) {
    if (i > 0 && i % 2 === 0) doc.addPage();
    const r = wanted[i];
    const qr = await signedQr(origin, issuedPayload('result', { c: r.cls, s: r.seat, id: r.id }));
    const y0 = i % 2 === 0 ? 28 : doc.page.height / 2 + 4;
    await drawResultCard(doc, { cfg, r, qr, max, passMark, y0 });
  }
  stampPages(doc, `Result cards · ${exam.cls} · ${cfg.exam}`);
  return { buffer: await bufferPdf(doc), filename: `gbhs-result-cards-${exam.cls}.pdf` };
}

export async function buildSingleResultCardPdf({ origin, data }) {
  const { cfg, result: r } = data;
  const { max, passMark } = examLimits(cfg);
  const exam = { cfg, cls: r.cls, rows: [r], max, passMark };
  return buildResultCardsPdf({ origin, exam, studentIds: [r.id] });
}

export async function buildSubjectAwardPdf({ origin, award, classLabel, teacherName }) {
  const { cfg, subject, rows, max, passMark, passPct } = award;
  const qr = await signedQr(origin, issuedPayload('subject', { sub: subject, n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 28, title: `${subject} award list` });
  const title = `${cfg.exam} — Subject award list (${subject})`;
  const who = teacherName ? `  ·  Teacher ${teacherName}` : '';
  const sub = `Subject ${subject}  ·  Classes ${classLabel || '—'}  ·  Max ${max}  ·  Pass ${passMark} (${passPct}%)${who}  ·  ${todayLong()}`;
  let y = drawOfficialHead(doc, { title, subtitle: sub, qr: qr.png, qrCaption: 'Award list' });
  const box = contentBox(doc);
  const widths = fitWidths(box.width, [36, 70, 70, 180, 160, 70, 60]);
  const tableRows = rows.map((stu, i) => ({
    cells: [
      i + 1,
      stu.cls,
      stu.seat,
      stu.name,
      stu.father,
      stu.mark === 'A' ? 'Absent' : stu.mark,
      stu.status,
    ],
    failIndexes: stu.fail ? [5, 6] : [],
    aligns: ['center', 'center', 'center', 'left', 'left', 'center', 'center'],
  }));
  drawTable(doc, {
    x: box.left,
    y,
    widths,
    headers: ['S.No', 'Class', 'Seat No.', 'Name of student', "Father's name", `Obt. / ${max}`, 'Status'],
    rows: tableRows,
    fontSize: 8,
    maxY: box.bottom - 48,
    onNewPage: () => continueHead(doc, `${subject} award list`, qr.png),
  });
  const last = contentBox(doc);
  drawSignatures(doc, [
    teacherName ? `Subject Teacher (${teacherName})` : 'Subject Teacher',
    'Examination In-charge',
    'Head Master',
  ], last.bottom - 36);
  stampPages(doc, `Award list · ${subject} · ${cfg.exam}`);
  return { buffer: await bufferPdf(doc), filename: `gbhs-award-list-${subject.replace(/\s+/g, '-')}.pdf` };
}

export async function buildRegisterPdf({ origin, rows }) {
  const qr = await signedQr(origin, issuedPayload('gr', { n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 24, title: 'General Register' });
  const title = 'General Register (Admission Register)';
  const sub = `SEMIS ${SCHOOL.semis}  ·  ${SCHOOL.district}  ·  ${todayLong()}  ·  ${rows.length} records  ·  Scan QR to verify this official extract`;
  let y = drawOfficialHead(doc, { title, subtitle: sub, qr: qr.png, qrCaption: 'Verify register' });
  const box = contentBox(doc);
  const widths = fitWidths(box.width, [28, 48, 110, 100, 78, 36, 40, 28, 58, 58, 58, 52]);
  const tableRows = rows.map((r, i) => ({
    cells: [
      r.sr_no || i + 1,
      r.gr_no,
      r.student_name,
      r.father_name,
      r.cnic_bform,
      r.gender,
      r.student_class,
      r.class_section,
      r.dob,
      r.admission_date,
      r.leaving_date,
      r.status,
    ],
  }));
  drawTable(doc, {
    x: box.left,
    y,
    widths,
    headers: ['S.No', 'GR No', 'Name of student', "Father's name", 'B-Form', 'Sex', 'Class', 'Sec', 'DOB', 'Admission', 'Leaving', 'Status'],
    rows: tableRows,
    fontSize: 7,
    maxY: box.bottom - 44,
    onNewPage: () => continueHead(doc, 'General Register', qr.png),
  });
  drawSignatures(doc, ['Class Teacher', 'In-charge / Clerk', 'Head Master'], contentBox(doc).bottom - 34);
  stampPages(doc, `General Register · SEMIS ${SCHOOL.semis}`);
  return { buffer: await bufferPdf(doc), filename: 'gbhs-general-register.pdf' };
}

export async function buildTeacherRegisterPdf({ origin, rows }) {
  const qr = await signedQr(origin, issuedPayload('teachers', { n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 24, title: 'Teachers service register' });
  const title = 'Teachers’ service register';
  const sub = `SEMIS ${SCHOOL.semis}  ·  ${todayLong()}  ·  ${rows.length} records  ·  Scan QR to verify this official list`;
  let y = drawOfficialHead(doc, { title, subtitle: sub, qr: qr.png, qrCaption: 'Verify list' });
  const box = contentBox(doc);
  const widths = fitWidths(box.width, [28, 55, 110, 100, 85, 70, 32, 70, 90, 58, 50]);
  const tableRows = rows.map((r, i) => ({
    cells: [
      i + 1,
      r.emp_no,
      r.name,
      r.father_name,
      r.cnic,
      r.designation,
      r.bps,
      r.subject,
      r.qualification,
      r.joining_date,
      r.status,
    ],
  }));
  drawTable(doc, {
    x: box.left,
    y,
    widths,
    headers: ['S.No', 'Emp. No', 'Name', 'Father', 'CNIC', 'Designation', 'BPS', 'Subject', 'Qualification', 'Joining', 'Status'],
    rows: tableRows,
    fontSize: 7.5,
    maxY: box.bottom - 44,
    onNewPage: () => continueHead(doc, 'Teachers’ register', qr.png),
  });
  drawSignatures(doc, ['Head Clerk', 'Head Master'], contentBox(doc).bottom - 34);
  stampPages(doc, `Teachers’ register · SEMIS ${SCHOOL.semis}`);
  return { buffer: await bufferPdf(doc), filename: 'gbhs-teachers-register.pdf' };
}

async function drawIdCard(doc, { x, y, w, h, row, kind, qr }) {
  doc.save();
  doc.roundedRect(x, y, w, h, 4).lineWidth(1.4).strokeColor(GREEN).stroke();
  doc.rect(x, y, w, 22).fill(GREEN);
  doc.fillColor('#fff').font('Helvetica').fontSize(6)
    .text(SCHOOL.province, x + 6, y + 3, { width: w - 12 });
  doc.font('Helvetica-Bold').fontSize(8)
    .text(SCHOOL.short, x + 6, y + 11, { width: w - 12 });
  const photo = { x: x + 8, y: y + 30, w: 48, h: 58 };
  doc.rect(photo.x, photo.y, photo.w, photo.h).lineWidth(0.6).strokeColor('#888').stroke();
  doc.fillColor('#889').font('Helvetica').fontSize(7)
    .text('Photo', photo.x, photo.y + 24, { width: photo.w, align: 'center' });
  const tx = photo.x + photo.w + 8;
  const tw = w - 16 - photo.w - 58;
  const name = row.student_name || row.name || '—';
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9)
    .text(name, tx, y + 30, { width: tw });
  doc.fillColor('#333').font('Helvetica').fontSize(7.5);
  if (kind === 'id-students') {
    doc.text(row.father_name ? `S/O ${row.father_name}` : '—', tx, y + 44, { width: tw });
    doc.text(`GR ${dash(row.gr_no)}  ·  ${dash(row.student_class)} ${dash(row.class_section)}`, tx, y + 56, { width: tw });
    doc.text(`DOB ${dash(row.dob)}`, tx, y + 68, { width: tw });
    doc.text(`B-Form ${dash(row.cnic_bform)}`, tx, y + 80, { width: tw });
  } else {
    doc.text(row.designation || 'Staff', tx, y + 44, { width: tw });
    doc.text(`${dash(row.emp_no)}  ·  BPS ${dash(row.bps)}`, tx, y + 56, { width: tw });
    doc.text(dash(row.subject || row.qualification), tx, y + 68, { width: tw });
    doc.text(`CNIC ${dash(row.cnic)}`, tx, y + 80, { width: tw });
  }
  if (qr) doc.image(qr.png, x + w - 58, y + 28, { width: 48, height: 48 });
  doc.rect(x, y + h - 16, w, 16).fill('#f3f6f1');
  doc.fillColor('#333').font('Helvetica').fontSize(6.5)
    .text(`${SCHOOL.place}  ·  SEMIS ${SCHOOL.semis}`, x + 8, y + h - 12, { width: w - 80 });
  doc.text('Head Master', x + w - 70, y + h - 12, { width: 62, align: 'right' });
  doc.restore();
}

export async function buildIdCardsPdf({ origin, rows, kind }) {
  if (!rows.length) throw new Error('No records to put on identity cards.');
  const doc = createDoc({ margin: 24, title: kind === 'id-teachers' ? 'Staff identity cards' : 'Student identity cards' });
  const cardW = 252;
  const cardH = 156;
  const gapX = 16;
  const gapY = 14;
  const cols = 2;
  const rowsPerPage = 4;
  const perPage = cols * rowsPerPage;
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0 && i % perPage === 0) doc.addPage();
    const box = contentBox(doc);
    const slot = i % perPage;
    const col = slot % cols;
    const rowi = Math.floor(slot / cols);
    const x = box.left + col * (cardW + gapX);
    const y = box.top + rowi * (cardH + gapY);
    const row = rows[i];
    const qr = await signedQr(
      origin,
      issuedPayload(kind === 'id-teachers' ? 'tid' : 'sid', { id: row.id, n: row.student_name || row.name || '' })
    );
    await drawIdCard(doc, { x, y, w: cardW, h: cardH, row, kind, qr });
  }
  stampPages(doc, kind === 'id-teachers' ? 'Staff identity cards' : 'Student identity cards');
  return {
    buffer: await bufferPdf(doc),
    filename: kind === 'id-teachers' ? 'gbhs-staff-id-cards.pdf' : 'gbhs-student-id-cards.pdf',
  };
}

function fieldLine(doc, label, value, x, y, w) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#333').text(`${label}:  `, x, y, { continued: true, width: w });
  doc.font('Times-Bold').fontSize(11).fillColor(NAVY).text(dash(value));
  return y + 16;
}

export async function buildLeavingCertificatesPdf({ origin, rows }) {
  if (!rows.length) throw new Error('No General Register records selected for leaving certificates.');
  const year = new Date().getFullYear();
  const doc = createDoc({ margin: 36, title: 'School Leaving Certificate' });
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0) doc.addPage();
    const r = rows[i];
    const certNo = `SLC/${dash(r.gr_no).replace('—', r.sr_no || i + 1)}/${year}`;
    const qr = await signedQr(origin, issuedPayload('slc', { id: r.id, g: r.gr_no || '', n: certNo }));
    drawPageBorder(doc, 18);
    drawWatermark(doc);
    const y0 = drawOfficialHead(doc, {
      title: 'SCHOOL LEAVING CERTIFICATE',
      subtitle: `Certificate No. ${certNo}  ·  Issued ${todayLong()}`,
      qr: qr.png,
      qrCaption: 'Scan to verify',
    });
    const box = contentBox(doc);
    doc.save();
    doc.rect(box.left, y0 + 4, box.width, 18).fill('#f4f0e4');
    doc.restore();
    doc.fillColor(GOLD).font('Times-Bold').fontSize(10)
      .text('Government of Sindh  ·  School Education & Literacy Department', box.left, y0 + 8, {
        width: box.width,
        align: 'center',
      });

    let y = y0 + 36;
    doc.fillColor('#222').font('Times-Roman').fontSize(11)
      .text(
        'This is to certify that the following student was enrolled in this institution and has left as recorded in the school General Register. This certificate is issued from the office of the Head Master and may be verified by scanning the QR code.',
        box.left,
        y,
        { width: box.width, align: 'justify', lineGap: 2 }
      );
    y += 48;

    y = fieldLine(doc, 'Name of student', r.student_name, box.left, y, box.width);
    y = fieldLine(doc, "Father's name", r.father_name, box.left, y, box.width);
    y = fieldLine(doc, 'General Register No.', r.gr_no, box.left, y, box.width / 2);
    fieldLine(doc, 'B-Form / CNIC', r.cnic_bform, box.left + box.width / 2, y - 16, box.width / 2);
    y = fieldLine(doc, 'Date of birth', r.dob, box.left, y, box.width / 2);
    fieldLine(doc, 'Religion / Caste', `${dash(r.religion)}${r.caste ? ` / ${r.caste}` : ''}`, box.left + box.width / 2, y - 16, box.width / 2);
    y = fieldLine(doc, 'Residence', r.address, box.left, y, box.width);
    y = fieldLine(doc, 'Date of admission', r.admission_date, box.left, y, box.width / 2);
    fieldLine(doc, 'Admitted in class', `${dash(r.student_class)} ${r.class_section || ''}`.trim(), box.left + box.width / 2, y - 16, box.width / 2);
    y = fieldLine(doc, 'Date of leaving', r.leaving_date, box.left, y, box.width / 2);
    fieldLine(doc, 'Last class attended', `${dash(r.student_class)} Sec ${dash(r.class_section)}`, box.left + box.width / 2, y - 16, box.width / 2);
    y = fieldLine(doc, 'Reason of leaving', r.reason_leaving, box.left, y, box.width);
    y = fieldLine(doc, 'Status in register', r.status, box.left, y, box.width / 2);
    fieldLine(doc, 'SEMIS code', r.semis_code || SCHOOL.semis, box.left + box.width / 2, y - 16, box.width / 2);
    y = fieldLine(doc, 'Conduct / remarks', r.remarks, box.left, y, box.width);
    y += 8;

    doc.font('Times-Italic').fontSize(10).fillColor('#333')
      .text(
        'Nothing is known against the character of the student so far as school records are concerned. This certificate is invalid without the Head Master’s signature and the verification QR code.',
        box.left,
        y,
        { width: box.width, align: 'justify' }
      );

    drawSignatures(doc, ['Class Teacher', 'Office / Clerk', 'Head Master'], box.bottom - 70);
    doc.font('Helvetica').fontSize(7.5).fillColor(GREEN)
      .text(
        `QR verification: ${qr.url}`,
        box.left,
        box.bottom - 28,
        { width: box.width, align: 'center' }
      );
  }
  stampPages(doc, 'School Leaving Certificate · GBHS Thari Mirwah');
  const slug = rows.length === 1 ? dash(rows[0].gr_no).replace('—', 'record') : `${rows.length}-students`;
  return { buffer: await bufferPdf(doc), filename: `gbhs-school-leaving-certificate-${slug}.pdf` };
}
