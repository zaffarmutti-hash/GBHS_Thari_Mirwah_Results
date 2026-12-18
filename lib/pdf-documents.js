import { SCHOOL } from './school.js';
import { CASUAL_LIMIT } from './teacher-leave.js';
import { classStats, examLimits, remarkOf, subjectLimits } from './results.js';
import { formatExamDate, levelOfClass } from './exam-slips.js';
import { subjectsFor } from './subjects.js';
import {
  bufferPdf,
  contentBox,
  createDoc,
  dash,
  drawCrest,
  drawOfficialHead,
  drawPrintHeading,
  drawPageBorder,
  drawSignatures,
  drawTable,
  drawWatermark,
  fitWidths,
  GOLD,
  GREEN,
  NAVY,
  PRINT_SCHOOL,
  signedQr,
  stampPages,
  todayIso,
  todayLong,
} from './pdf-engine.js';

function issuedPayload(kind, extra = {}) {
  return { k: kind, d: todayIso(), ...extra };
}

function isAbsentMark(v) {
  return v === '' || v === undefined || v === null || v === 'A';
}

function markText(v) {
  if (isAbsentMark(v)) return 'Absent';
  return String(v);
}

function registerClassContext(rows) {
  const classes = [...new Set(rows.filter((r) => r.student_class)
    .map((r) => [r.student_class, r.class_section].filter(Boolean).join('-')))];
  if (!classes.length) return '';
  return (classes.length === 1 ? 'Class ' : 'Classes ') + classes.join(', ');
}

export async function buildResultSheetPdf({ origin, exam }) {
  const { cfg, cls, subjects, max, passMark, rows } = exam;
  const stats = classStats(rows);
  const qr = await signedQr(origin, issuedPayload('sheet', { c: cls, n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 28, title: `${cfg.exam} result sheet ${cls}` });
  const classMaxTotal = rows[0]?.maxTotal ?? subjects.reduce((acc, sub) => acc + subjectLimits(cls, sub, cfg).max, 0);
  const hasUrdu75 = subjects.includes('Urdu') && subjectLimits(cls, 'Urdu', cfg).max === 75;
  const limitText = hasUrdu75 ? `Max ${max} (Urdu 75)  ·  Pass ${passMark} (Urdu 17)` : `Max ${max} / subject  ·  Pass ${passMark}`;
  const header = () => drawOfficialHead(doc, {
    title: 'Class result sheet', context: `Class ${cls}`, qr: qr.png, qrCaption: 'Official sheet',
    subtitle: `${cfg.exam}  ·  ${limitText}  ·  ${todayLong()}  ·  ${rows.length} students`,
  });
  let y = header();
  const box = contentBox(doc);
  const parts = [26, 40, 108, ...subjects.map(() => 38), 48, 32, 28, 28, 44];
  const widths = fitWidths(box.width, parts);
  const headers = ['S.No', 'Seat', 'Name', ...subjects.map((s) => s.slice(0, 10)), `Tot/${classMaxTotal}`, '%', 'Gr.', 'Pos.', 'Result'];
  const tableRows = rows.map((r, i) => {
    const failIndexes = [];
    const cells = [
      i + 1,
      r.seat || '',
      r.name || '',
      ...subjects.map((s, si) => {
        const paper = r.papers.find((p) => p.subject === s);
        const v = paper?.mark ?? '';
        const abs = isAbsentMark(v);
        if (abs || paper?.fail) failIndexes.push(3 + si);
        return markText(v);
      }),
      r.total,
      r.result === 'INCOMPLETE' ? '—' : r.pct.toFixed(1),
      r.grade === '-' ? '—' : r.grade,
      r.rank || '',
      r.result === 'INCOMPLETE' ? (r.entered === 0 ? 'Absent' : 'Pending') : r.result,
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
    onNewPage: header,
  });
  const box2 = contentBox(doc);
  if (y > box2.bottom - 52) {
    doc.addPage();
    y = header();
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
    .text('Grades: A-1 80%+ · A 70%+ · B 60%+ · C 50%+ · D 40%+ · E 33%+ · F below pass · Absent = not appeared / not entered · Red marks = below pass / absent.', box2.left, y + 20, { width: box2.width });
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
  const headingEnd = drawPrintHeading(doc, {
    x: box.left + 68, y: top + 10, width: box.width - 136, context: `Class ${r.cls}`, compact: true,
  });
  doc.fillColor(NAVY).font('Helvetica').fontSize(8)
    .text(`Result card  ·  ${cfg.exam}`, box.left + 68, headingEnd + 3, { width: box.width - 136, align: 'center' });
  const infoY = Math.max(doc.y + 9, top + 66);
  doc.image(qr.png, box.right - 72, top + 8, { width: 56, height: 56 });
  doc.fillColor(GREEN).font('Helvetica').fontSize(6)
    .text('Verify online', box.right - 72, top + 65, { width: 56, align: 'center' });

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
  const cardMaxTotal = r.maxTotal ?? papers.reduce((sum, p) => sum + (p.max ?? max), 0);
  const widths = fitWidths(box.width - 24, [160, 50, 50, 70, 70]);
  const tableRows = papers.map((p) => {
    const abs = isAbsentMark(p.mark);
    const subMax = p.max ?? max;
    const subPass = p.passMark ?? passMark;
    return {
      cells: [p.subject, subMax, subPass, abs ? 'Absent' : p.mark, abs ? 'Absent' : p.fail ? 'Fail' : 'Pass'],
      failIndexes: (abs || p.fail) ? [3, 4] : [],
    };
  });
  tableRows.push({
    cells: ['Total', cardMaxTotal, '', r.total, ''],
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
  const cardResultLabel = r.result === 'INCOMPLETE' ? (r.entered === 0 ? 'Absent' : 'PENDING') : r.result;
  doc.font('Helvetica').fontSize(8).fillColor('#111')
    .text(
      `Percentage: ${r.result === 'INCOMPLETE' ? '—' : `${r.pct.toFixed(1)}%`}    Grade: ${r.grade}    Position: ${r.rank || '—'}    Result: ${cardResultLabel}`,
      box.left + 12,
      y + 6,
      { width: box.width - 24 }
    );
  doc.text(`Remarks: ${remarkOf(r) || (r.entered === 0 ? 'Absent' : '—')}${r.fails?.length ? ` — failed in ${r.fails.join(', ')}` : ''}`, box.left + 12, y + 18, {
    width: box.width - 24,
  });
  drawSignatures(doc, ['Class Teacher', 'Head Master'], top + height - 28);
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
  const { cfg, subject, rows } = award;
  const qr = await signedQr(origin, issuedPayload('subject', { sub: subject, n: rows.length }));
  const doc = createDoc({ landscape: false, margin: 18, title: `${subject} award list` });
  const who = teacherName ? `  ·  Teacher: ${teacherName}` : '';
  const box = contentBox(doc);

  const byClass = new Map();
  for (const student of rows) {
    if (!byClass.has(student.cls)) byClass.set(student.cls, []);
    byClass.get(student.cls).push(student);
  }
  if (!rows.length) byClass.set(classLabel, []);

  let firstClass = true;
  for (const [cls, students] of byClass) {
    if (!firstClass) doc.addPage();
    firstClass = false;

    const clsLim = subjectLimits(cls, subject, cfg);
    drawWatermark(doc);

    // Compact portrait header without school logo, smaller school name heading
    const qrSize = 44;
    doc.image(qr.png, box.right - qrSize, box.top, { width: qrSize, height: qrSize });
    doc.fillColor(GREEN).font('Helvetica').fontSize(5.5)
      .text('Award list', box.right - qrSize, box.top + qrSize + 1, { width: qrSize, align: 'center' });

    const headX = box.left + qrSize + 6;
    const headW = box.width - (qrSize + 6) * 2;
    const headEnd = drawPrintHeading(doc, {
      x: headX,
      y: box.top,
      width: headW,
      context: [cls && `Class ${cls}`, `Subject: ${subject}`].filter(Boolean).join('  ·  '),
      compact: true,
    });
    doc.fillColor('#333').font('Helvetica').fontSize(7)
      .text(
        `${cfg.exam}  ·  Max ${clsLim.max}  ·  Pass ${clsLim.passMark}${who}  ·  ${todayLong()}`,
        box.left,
        headEnd + 3,
        { width: box.width - qrSize - 6, align: 'center' }
      );

    const ruleY = Math.max(doc.y + 4, box.top + qrSize + 9);
    doc.moveTo(box.left, ruleY).lineTo(box.right, ruleY).lineWidth(1.1).strokeColor(GOLD).stroke();
    doc.moveTo(box.left, ruleY + 2.5).lineTo(box.right, ruleY + 2.5).lineWidth(0.4).strokeColor(GREEN).stroke();

    const tableTop = ruleY + 7;
    const bottomReserved = 56;
    const availH = box.bottom - bottomReserved - tableTop;

    const n = students.length;
    const cols = n <= 3 ? 1 : n <= 46 ? 2 : 3;
    const gap = cols === 3 ? 7 : 10;
    const colW = (box.width - gap * (cols - 1)) / cols;
    const rowsPerCol = Math.max(1, Math.ceil(n / cols));
    const rowH = Math.min(18, Math.max(10.5, Math.floor(availH / (rowsPerCol + 1))));
    const fontSize = cols === 3 ? (rowH < 13 ? 6 : 6.6) : cols === 2 ? (rowH < 14 ? 6.8 : 7.5) : 8;
    const widths = cols === 3
      ? fitWidths(colW, [16, 24, 79, 31, 30])
      : cols === 2
        ? fitWidths(colW, [20, 30, 142, 40, 40])
        : fitWidths(colW, [34, 65, 250, 75, 75]);

    let maxColBottom = tableTop;
    for (let c = 0; c < cols; c += 1) {
      const start = c * rowsPerCol;
      const slice = students.slice(start, start + rowsPerCol);
      if (!slice.length && c > 0) continue;
      const tableRows = slice.map((stu, idx) => {
        const abs = isAbsentMark(stu.mark);
        const markVal = abs ? 'Absent' : String(stu.mark);
        const statusVal = abs ? 'Absent' : stu.fail ? 'Fail' : 'Pass';
        return {
          cells: [start + idx + 1, stu.seat || '', stu.name || '', markVal, statusVal],
          failIndexes: abs || stu.fail ? [3, 4] : [],
        };
      });
      const colBottom = drawTable(doc, {
        x: box.left + c * (colW + gap),
        y: tableTop,
        widths,
        headers: ['#', 'Seat', 'Name of student', 'Marks', 'Status'],
        rows: tableRows,
        fontSize,
        rowHeight: rowH,
        aligns: ['center', 'center', 'left', 'center', 'center'],
        maxY: box.bottom + 100, // guaranteed single page
      });
      if (colBottom > maxColBottom) maxColBottom = colBottom;
    }

    let absent = 0;
    let passed = 0;
    let failed = 0;
    for (const stu of students) {
      if (isAbsentMark(stu.mark)) absent += 1;
      else if (stu.fail) failed += 1;
      else passed += 1;
    }
    const appeared = passed + failed;
    const rate = appeared ? Math.round((passed / appeared) * 100) : 0;

    const sumY = Math.min(maxColBottom + 8, box.bottom - 48);
    doc.font('Helvetica').fontSize(7.5).fillColor('#222')
      .text(
        `Total: ${n}  ·  Appeared: ${appeared}  ·  Passed: ${passed}  ·  Failed: ${failed}  ·  Absent: ${absent}  ·  Pass %: ${rate}%`,
        box.left,
        sumY,
        { width: box.width, align: 'center' }
      );

    drawSignatures(
      doc,
      [teacherName ? `Subject Teacher (${teacherName})` : 'Subject Teacher', 'Examination In-charge', 'Head Master'],
      box.bottom - 26
    );
  }
  stampPages(doc, `Award list · ${subject} · ${cfg.exam}`);
  return { buffer: await bufferPdf(doc), filename: `gbhs-award-list-${subject.replace(/\s+/g, '-')}.pdf` };
}

export async function buildRegisterPdf({ origin, rows }) {
  const qr = await signedQr(origin, issuedPayload('gr', { n: rows.length }));
  const doc = createDoc({ landscape: true, margin: 24, title: 'General Register' });
  const title = 'General Register (Admission Register)';
  const sub = `SEMIS ${SCHOOL.semis}  ·  ${SCHOOL.district}  ·  ${todayLong()}  ·  ${rows.length} records  ·  Scan QR to verify this official extract`;
  const context = registerClassContext(rows);
  const header = () => drawOfficialHead(doc, { title, context, subtitle: sub, qr: qr.png, qrCaption: 'Verify register' });
  const y = header();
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
    onNewPage: header,
  });
  drawSignatures(doc, ['Class Teacher', 'In-charge / Clerk', 'Head Master'], contentBox(doc).bottom - 34);
  stampPages(doc, `General Register · SEMIS ${SCHOOL.semis}`);
  return { buffer: await bufferPdf(doc), filename: 'gbhs-general-register.pdf' };
}

export async function buildTeacherRegisterPdf({ origin, rows, month, balances }) {
  const qr = await signedQr(origin, issuedPayload('teachers', { n: rows.length }));
  const title = month ? 'Teacher roster and monthly leave' : 'Teachers’ service register';
  const doc = createDoc({ landscape: true, margin: 24, title });
  const monthLabel = month && new Date(month + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const sub = [monthLabel, `SEMIS ${SCHOOL.semis}`, todayLong(), `${rows.length} records`].filter(Boolean).join('  ·  ');
  const header = () => drawOfficialHead(doc, { title, subtitle: sub, qr: qr.png, qrCaption: 'Verify list' });
  const y = header();
  const box = contentBox(doc);
  const widths = fitWidths(box.width, month ? [68, 150, 85, 82, 67, 60, 68, 52, 52] : [28, 55, 110, 100, 85, 70, 32, 70, 90, 58, 50]);
  const headers = month
    ? ['Personal ID', 'Teacher name', 'Designation', 'Subject', 'Status', 'CL availed', 'CL remaining', 'Earned', 'Medical']
    : ['S.No', 'Personal ID', 'Teacher name', 'Father', 'CNIC', 'Designation', 'BPS', 'Subject', 'Qualification', 'Joining', 'Status'];
  const tableRows = rows.map((r, i) => {
    if (!month) return [i + 1, r.emp_no, r.name, r.father_name, r.cnic, r.designation, r.bps, r.subject, r.qualification, r.joining_date, r.status];
    const count = balances.get(r.id);
    const used = count?.CL || 0;
    return [r.emp_no, r.name, r.designation, r.subject, r.status, used, CASUAL_LIMIT - used, count?.EL || 0, count?.ML || 0];
  });
  drawTable(doc, {
    x: box.left,
    y,
    widths,
    headers,
    rows: tableRows,
    fontSize: 7.5,
    maxY: box.bottom - 44,
    onNewPage: header,
  });
  drawSignatures(doc, ['Head Clerk', 'Head Master'], contentBox(doc).bottom - 34);
  stampPages(doc, `Teachers’ register · SEMIS ${SCHOOL.semis}`);
  return { buffer: await bufferPdf(doc), filename: month ? `gbhs-teacher-roster-${month}.pdf` : 'gbhs-teachers-register.pdf' };
}

async function drawIdCard(doc, { x, y, w, h, row, kind, qr }) {
  doc.save();
  doc.roundedRect(x, y, w, h, 4).lineWidth(1.4).strokeColor(GREEN).stroke();
  doc.rect(x, y, w, 22).fill(GREEN);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(7.5)
    .text(PRINT_SCHOOL, x + 6, y + 3, { width: w - 12, align: 'center' });
  doc.font('Helvetica').fontSize(6.5)
    .text(kind === 'id-students' ? 'Student identity card' : 'Staff identity card', x + 6, y + 13, { width: w - 12, align: 'center' });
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
  let gridTop;
  for (let i = 0; i < rows.length; i += 1) {
    if (i % perPage === 0) {
      if (i > 0) doc.addPage();
      const box = contentBox(doc);
      const context = kind === 'id-students' ? registerClassContext(rows.slice(i, i + perPage)) : '';
      const end = drawPrintHeading(doc, { x: box.left, y: box.top, width: box.width, context });
      doc.fillColor(NAVY).font('Helvetica').fontSize(9).text(
        kind === 'id-students' ? 'Student identity cards' : 'Staff identity cards',
        box.left, end + 3, { width: box.width, align: 'center' }
      );
      gridTop = doc.y + 12;
    }
    const slot = i % perPage;
    const col = slot % cols;
    const rowi = Math.floor(slot / cols);
    const x = (doc.page.width - cols * cardW - gapX) / 2 + col * (cardW + gapX);
    const y = gridTop + rowi * (cardH + gapY);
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
    const y0 = drawOfficialHead(doc, {
      title: 'SCHOOL LEAVING CERTIFICATE',
      context: registerClassContext([r]),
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

export async function buildExamSlipsPdf({ origin, cfg, timetable, students, label = '' }) {
  if (!Array.isArray(students) || !students.length) {
    throw new Error('No students selected for Examination Admit Slips.');
  }
  const doc = createDoc({
    margin: 22,
    title: `${cfg.exam} — Examination Admit Slips`,
  });

  for (let sIdx = 0; sIdx < students.length; sIdx += 1) {
    if (sIdx > 0) doc.addPage();
    const stu = students[sIdx];
    const lv = levelOfClass(stu.cls);
    const subs = subjectsFor(stu.cls);
    const levelSchedule = Array.isArray(timetable?.[lv]) ? timetable[lv] : [];
    const bySub = new Map(levelSchedule.map((item) => [item.subject, item]));

    const scheduleRows = subs.map((sub, idx) => {
      const found = bySub.get(sub);
      return {
        subject: sub,
        sortOrder: found?.sortOrder || idx + 1,
        examDate: found?.examDate || '',
        examTime: found?.examTime || '09:00 AM - 12:00 PM',
        room: found?.room || '',
      };
    });

    const qrs = await Promise.all(
      scheduleRows.map((item) =>
        signedQr(
          origin,
          issuedPayload('slip', {
            id: stu.id,
            c: stu.cls,
            s: stu.seat || '',
            sub: item.subject,
          })
        )
      )
    );

    const box = contentBox(doc);
    drawPageBorder(doc, 14);
    drawWatermark(doc);
    drawCrest(doc, box.left + 4, box.top + 2, 38);

    const headX = box.left + 48;
    const headW = box.width - 96;
    doc.fillColor(GREEN).font('Times-Bold').fontSize(12)
      .text(PRINT_SCHOOL, headX, box.top + 1, { width: headW, align: 'center' });
    doc.fillColor('#445').font('Helvetica').fontSize(7.3)
      .text(
        `${SCHOOL.department}  ·  ${SCHOOL.province}  ·  SEMIS ${SCHOOL.semis}`,
        headX,
        doc.y + 1,
        { width: headW, align: 'center' }
      );
    doc.fillColor(NAVY).font('Times-Bold').fontSize(10.5)
      .text('EXAMINATION ADMIT SLIP & SUBJECT TIMETABLE', headX, doc.y + 2, {
        width: headW,
        align: 'center',
      });
    doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(8.2)
      .text(cfg.exam || 'Examination', headX, doc.y + 1, { width: headW, align: 'center' });

    const ruleY = box.top + 60;
    doc.moveTo(box.left, ruleY).lineTo(box.right, ruleY).lineWidth(1.2).strokeColor(GOLD).stroke();

    // Candidate details card
    const infoTop = ruleY + 5;
    const infoH = 64;
    doc.save();
    doc.roundedRect(box.left, infoTop, box.width, infoH, 4).fillAndStroke('#f6faf7', GREEN);
    const photoW = 48;
    const photoH = 54;
    const photoX = box.right - photoW - 7;
    const photoY = infoTop + 5;
    doc.rect(photoX, photoY, photoW, photoH).lineWidth(0.6).strokeColor('#7a8a80').stroke();
    doc.fillColor('#7a8a80').font('Helvetica').fontSize(6.5)
      .text('Candidate\nPhoto', photoX, photoY + 19, { width: photoW, align: 'center' });

    const leftX = box.left + 10;
    const midX = box.left + 255;
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5)
      .text('Seat / Roll No.: ', leftX, infoTop + 8, { continued: true, lineBreak: false })
      .fillColor(GREEN).fontSize(10.5).text(dash(stu.seat), { lineBreak: false });

    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5)
      .text('Class & Section: ', midX, infoTop + 8, { continued: true, lineBreak: false })
      .fillColor(GREEN).fontSize(10.5).text(stu.cls, { lineBreak: false });

    doc.fillColor('#333').font('Helvetica-Bold').fontSize(8.5)
      .text('Candidate Name: ', leftX, infoTop + 27, { continued: true, lineBreak: false })
      .fillColor(NAVY).fontSize(9.5).text(dash(stu.name), { width: box.width - 175, ellipsis: true, lineBreak: false });

    doc.fillColor('#333').font('Helvetica-Bold').fontSize(8.5)
      .text("Father's Name: ", leftX, infoTop + 44, { continued: true, lineBreak: false })
      .fillColor('#111').font('Helvetica').fontSize(9).text(dash(stu.father), {
        width: box.width - 175,
        ellipsis: true,
        lineBreak: false,
      });
    doc.restore();

    // Section banner
    const bannerY = infoTop + infoH + 6;
    doc.save();
    doc.rect(box.left, bannerY, box.width, 16).fill(GREEN);
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(7.5).text(
      'SUBJECT TIMETABLE & ATTENDANCE QR CODES  —  SCAN EACH SUBJECT QR ON EXAM DAY',
      box.left + 6,
      bannerY + 4,
      { width: box.width - 12, align: 'center', lineBreak: false }
    );
    doc.restore();

    // 2-column Subject Timetable + Per-Subject QR grid
    const gridTop = bannerY + 21;
    const cols = 2;
    const gapX = 11.28;
    const cardW = (box.width - gapX) / cols;
    const numRows = Math.max(1, Math.ceil(scheduleRows.length / cols));
    const gapY = 6;
    const availH = 720 - gridTop;
    const cardH = Math.min(104, Math.floor((availH - (numRows - 1) * gapY) / numRows));
    const qrSize = Math.min(62, cardH - 29);

    for (let i = 0; i < scheduleRows.length; i += 1) {
      const item = scheduleRows[i];
      const qr = qrs[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = box.left + col * (cardW + gapX);
      const cy = gridTop + row * (cardH + gapY);
      const lim = subjectLimits(stu.cls, item.subject, cfg);

      doc.save();
      doc.roundedRect(cx, cy, cardW, cardH, 4).lineWidth(0.75).strokeColor('#2a6f48').stroke();
      doc.rect(cx + 0.5, cy + 0.5, cardW - 1, 16).fill('#e7f1ea');

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.2).text(
        `${String(i + 1).padStart(2, '0')}. ${item.subject.toUpperCase()}`,
        cx + 7,
        cy + 4,
        { width: cardW - 88, ellipsis: true, lineBreak: false }
      );
      doc.fillColor('#355').font('Helvetica').fontSize(6.8).text(
        `Max ${lim.max} · Pass ${lim.passMark}`,
        cx + cardW - 82,
        cy + 4.5,
        { width: 76, align: 'right', lineBreak: false }
      );

      const qrBoxX = cx + cardW - qrSize - 8;
      const qrBoxY = cy + 19;
      doc.image(qr.png, qrBoxX, qrBoxY, { width: qrSize, height: qrSize });
      doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(5.7).text(
        `QR: ${item.subject.slice(0, 14)}`,
        qrBoxX - 3,
        qrBoxY + qrSize + 1.5,
        { width: qrSize + 6, align: 'center', lineBreak: false }
      );

      const tx = cx + 7;
      const tw = cardW - qrSize - 20;
      doc.fillColor('#222').font('Helvetica-Bold').fontSize(7.4)
        .text('Date: ', tx, cy + 23, { continued: true, lineBreak: false })
        .font('Helvetica').text(formatExamDate(item.examDate), { width: tw, ellipsis: true, lineBreak: false });

      doc.fillColor('#222').font('Helvetica-Bold').fontSize(7.3)
        .text('Time: ', tx, cy + 38, { continued: true, lineBreak: false })
        .font('Helvetica').text(item.examTime || '09:00 AM - 12:00 PM', {
          width: tw,
          ellipsis: true,
          lineBreak: false,
        });

      doc.fillColor('#222').font('Helvetica-Bold').fontSize(7.3)
        .text('Venue: ', tx, cy + 53, { continued: true, lineBreak: false })
        .font('Helvetica').text(item.room || `Class ${stu.cls} Hall`, {
          width: tw,
          ellipsis: true,
          lineBreak: false,
        });

      doc.fillColor('#555').font('Helvetica').fontSize(6.6).text(
        'Invigilator Sign: __________________',
        tx,
        cy + cardH - 14,
        { width: tw, lineBreak: false }
      );
      doc.restore();
    }

    doc.fillColor('#333').font('Helvetica').fontSize(7.2).text(
      'Instructions: Bring this Examination Slip to every paper. Invigilators scan the specific subject QR code above to mark candidate attendance.',
      box.left,
      728,
      { width: box.width, align: 'center', lineBreak: false }
    );
    drawSignatures(doc, ['Class Teacher', 'Examination In-charge', 'Head Master'], 776);
  }

  const tag = label || (students.length === 1 ? `${students[0].cls}-${students[0].seat || 'slip'}` : students[0].cls);
  stampPages(doc, `Exam Admit Slip · ${cfg.exam}`);
  return {
    buffer: await bufferPdf(doc),
    filename: `gbhs-exam-slips-${String(tag).replace(/[^\w\-]+/g, '-')}.pdf`,
  };
}

export async function buildExamAttendancePdf({ origin, cfg, classes, subject, students, attendance }) {
  if (!students.length) throw new Error('No students found for attendance sheet.');
  const singleSubject = Boolean(subject);
  const subs = singleSubject ? [subject] : subjectsFor(classes[0] || 'VI-A');
  const classLabel = classes.join(', ');
  const qr = await signedQr(
    origin,
    issuedPayload('att', {
      c: classes.length === 1 ? classes[0] : `${classes.length}-classes`,
      ...(singleSubject ? { sub: subject } : {}),
      n: students.length,
    })
  );

  const doc = createDoc({
    landscape: !singleSubject && subs.length > 5,
    margin: 26,
    title: `Exam Attendance Register ${singleSubject ? subject : classLabel}`,
  });

  const header = () =>
    drawOfficialHead(doc, {
      title: singleSubject
        ? `EXAMINATION ATTENDANCE REGISTER — ${subject.toUpperCase()}`
        : 'CLASS EXAMINATION ATTENDANCE REGISTER (QR VERIFIED)',
      context: `Classes: ${classLabel}`,
      subtitle: `${cfg.exam}  ·  ${todayLong()}  ·  ${students.length} candidates`,
      qr: qr.png,
      qrCaption: 'Verify sheet',
    });

  let y = header();
  const box = contentBox(doc);

  if (singleSubject) {
    let presentCount = 0;
    let absentCount = 0;
    const widths = fitWidths(box.width, [30, 48, 52, 138, 128, 56, 86]);
    const headers = ['S.No', 'Class', 'Seat', 'Candidate Name', "Father's Name", 'Status', 'Scanned Time'];
    const tableRows = students.map((s, idx) => {
      const rec = attendance?.[s.id]?.[subject];
      const st = rec?.status || '';
      if (st === 'P') presentCount += 1;
      else if (st === 'A') absentCount += 1;
      const timeStr =
        st === 'P' && rec?.scannedAt
          ? new Date(rec.scannedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          : '—';
      return {
        cells: [
          idx + 1,
          s.cls,
          s.seat || '',
          s.name || '',
          s.father || '',
          st === 'P' ? 'PRESENT' : st === 'A' ? 'ABSENT' : '—',
          timeStr,
        ],
        failIndexes: st === 'A' ? [5] : [],
        aligns: ['center', 'center', 'center', 'left', 'left', 'center', 'center'],
      };
    });

    y = drawTable(doc, {
      x: box.left,
      y,
      widths,
      headers,
      rows: tableRows,
      fontSize: 7.8,
      maxY: box.bottom - 56,
      onNewPage: header,
    });

    const b2 = contentBox(doc);
    if (y > b2.bottom - 50) {
      doc.addPage();
      y = header();
    }
    const unmarked = students.length - presentCount - absentCount;
    doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#111').text(
      `Total Candidates: ${students.length}   ·   Present (QR/Manual): ${presentCount}   ·   Absent: ${absentCount}   ·   Unmarked: ${unmarked}`,
      b2.left,
      y + 8,
      { width: b2.width }
    );
    drawSignatures(doc, ['Invigilator / Subject Teacher', 'Examination In-charge', 'Head Master'], y + 40);
  } else {
    const widths = fitWidths(box.width, [26, 42, 118, ...subs.map(() => 38), 44]);
    const headers = ['S.No', 'Seat', 'Candidate Name', ...subs.map((s) => s.slice(0, 9)), 'Present'];
    const tableRows = students.map((s, idx) => {
      const stuAtt = attendance?.[s.id] || {};
      let pCount = 0;
      const failIndexes = [];
      const subCells = subs.map((sub, si) => {
        const st = stuAtt[sub]?.status || '';
        if (st === 'P') pCount += 1;
        if (st === 'A') failIndexes.push(3 + si);
        return st === 'P' ? 'P' : st === 'A' ? 'A' : '—';
      });
      return {
        cells: [idx + 1, s.seat || '', s.name || '', ...subCells, `${pCount}/${subs.length}`],
        failIndexes,
        aligns: ['center', 'center', 'left'],
      };
    });

    y = drawTable(doc, {
      x: box.left,
      y,
      widths,
      headers,
      rows: tableRows,
      fontSize: subs.length > 8 ? 6.8 : 7.6,
      maxY: box.bottom - 52,
      onNewPage: header,
    });
    const b2 = contentBox(doc);
    if (y > b2.bottom - 48) {
      doc.addPage();
      y = header();
    }
    doc.font('Helvetica').fontSize(7.5).fillColor('#333').text(
      'Legend: P = Present (QR Scanned / Verified)  ·  A = Absent  ·  — = Not yet conducted / unmarked',
      b2.left,
      y + 8,
      { width: b2.width }
    );
    drawSignatures(doc, ['Class Teacher', 'Examination In-charge', 'Head Master'], y + 38);
  }

  stampPages(doc, `Exam Attendance Register · ${cfg.exam}`);
  const slug = singleSubject ? `${subject}-${classes[0] || 'all'}` : classes.join('-');
  return {
    buffer: await bufferPdf(doc),
    filename: `gbhs-exam-attendance-${String(slug).replace(/[^\w\-]+/g, '-')}.pdf`,
  };
}
