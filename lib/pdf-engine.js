import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { SCHOOL } from './school.js';
import { verifyLink } from './doc-verify.js';

export const GREEN = '#01411c';
export const GOLD = '#b8860b';
export const NAVY = '#0b2447';

export function todayLong() {
  return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export async function qrPng(url) {
  return QRCode.toBuffer(url, {
    type: 'png',
    margin: 1,
    width: 280,
    errorCorrectionLevel: 'M',
    color: { dark: '#01411c', light: '#ffffff' },
  });
}

export async function signedQr(origin, payload) {
  const url = verifyLink(origin, payload);
  const png = await qrPng(url);
  return { url, png };
}

export function createDoc({ landscape = false, margin = 32, title } = {}) {
  return new PDFDocument({
    size: 'A4',
    layout: landscape ? 'landscape' : 'portrait',
    margin,
    bufferPages: true,
    info: {
      Title: title || SCHOOL.full,
      Author: SCHOOL.full,
      Creator: 'GBHS Result System',
    },
  });
}

export function bufferPdf(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export function pdfFileResponse(buf, filename) {
  const safe = String(filename || 'document.pdf').replace(/[^\w.\-]+/g, '_');
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safe}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export function dash(v) {
  const s = String(v ?? '').trim();
  return s || '—';
}

export function contentBox(doc) {
  return {
    left: doc.page.margins.left,
    right: doc.page.width - doc.page.margins.right,
    top: doc.page.margins.top,
    bottom: doc.page.height - doc.page.margins.bottom,
    width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
  };
}

export function drawWatermark(doc) {
  const { width, height } = doc.page;
  doc.save();
  doc.fillColor(GREEN).opacity(0.05);
  doc.rotate(-28, { origin: [width / 2, height / 2] });
  doc.font('Times-Bold').fontSize(36);
  doc.text(SCHOOL.short.toUpperCase(), 60, height / 2 - 18, {
    width: width - 120,
    align: 'center',
  });
  doc.restore();
}

export function drawPageBorder(doc, inset = 14) {
  const { width, height } = doc.page;
  doc.save();
  doc.lineWidth(1.8).strokeColor(GREEN);
  doc.rect(inset, inset, width - inset * 2, height - inset * 2).stroke();
  doc.lineWidth(0.5).strokeColor(GOLD);
  doc.rect(inset + 3.5, inset + 3.5, width - (inset + 3.5) * 2, height - (inset + 3.5) * 2).stroke();
  doc.restore();
}

export function drawCrest(doc, x, y, size = 44) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  doc.save();
  doc.circle(cx, cy, size / 2).fill(GREEN);
  doc.circle(cx, cy, size / 2 - 1.6).lineWidth(1.4).strokeColor(GOLD).stroke();
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(size * 0.3);
  doc.text('GB', x, y + size * 0.3, { width: size, align: 'center' });
  doc.restore();
}

export const PRINT_SCHOOL = 'GOVT. BOYS HIGH SCHOOL THARI MIRWAH';

export function drawPrintHeading(doc, { x, y, width, context, compact = false }) {
  const centered = { width, align: 'center' };
  doc.fillColor(GREEN).font('Times-Bold').fontSize(compact ? 9.5 : 11.5)
    .text(PRINT_SCHOOL, x, y, centered);
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(compact ? 7.5 : 9)
    .text('MID TERM EXAM RESULT', x, doc.y + 2, centered);
  if (context) {
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(compact ? 7 : 8)
      .text(context, x, doc.y + 2, centered);
  }
  return doc.y;
}

export function drawOfficialHead(doc, { title, context, subtitle, qr, qrCaption }) {
  const box = contentBox(doc);
  drawWatermark(doc);
  const inset = qr ? 68 : 0;
  const width = box.width - 2 * inset;
  const end = drawPrintHeading(doc, { x: box.left + inset, y: box.top, width, context });
  doc.fillColor('#445').font('Helvetica').fontSize(7.5).text(
    `${SCHOOL.department}  ·  ${SCHOOL.province}  ·  SEMIS ${SCHOOL.semis}`,
    box.left + inset, end + 4, { width, align: 'center' }
  );
  const ruleY = Math.max(doc.y + 6, qr ? box.top + 66 : box.top + 42);
  if (qr) {
    doc.image(qr, box.right - 58, box.top - 2, { width: 56, height: 56 });
    doc.fillColor(GREEN).font('Helvetica').fontSize(6)
      .text(qrCaption || 'Scan to verify', box.right - 58, box.top + 55, { width: 56, align: 'center' });
  }
  doc.moveTo(box.left, ruleY).lineTo(box.right, ruleY).lineWidth(1.4).strokeColor(GOLD).stroke();
  doc.moveTo(box.left, ruleY + 3).lineTo(box.right, ruleY + 3).lineWidth(0.5).strokeColor(GREEN).stroke();
  doc.fillColor(NAVY).font('Times-Bold').fontSize(12)
    .text(title, box.left, ruleY + 8, { width: box.width, align: 'center' });
  if (subtitle) {
    doc.fillColor('#333').font('Helvetica').fontSize(8.5)
      .text(subtitle, box.left, doc.y + 2, { width: box.width, align: 'center' });
  }
  return doc.y + 7;
}

export function drawSignatures(doc, labels, y) {
  const box = contentBox(doc);
  const n = labels.length;
  const slot = box.width / n;
  labels.forEach((label, i) => {
    const x = box.left + i * slot;
    const w = slot - 18;
    doc.moveTo(x + 10, y).lineTo(x + 10 + w, y).lineWidth(0.7).strokeColor('#222').stroke();
    doc.font('Helvetica').fontSize(8).fillColor('#222')
      .text(label, x + 10, y + 5, { width: w, align: 'center' });
  });
}

export function stampPages(doc, note) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const box = contentBox(doc);
    const y = doc.page.height - 22;
    const footer = `${note || SCHOOL.full}   ·   Page ${i + 1} of ${range.count}`;
    doc.font('Helvetica').fontSize(7).fillColor('#666');
    doc.text(footer, box.left + (box.width - doc.widthOfString(footer)) / 2, y, { lineBreak: false });
  }
}

export function drawTable(doc, {
  x,
  y,
  widths,
  headers,
  rows,
  fontSize = 8,
  aligns,
  maxY,
  onNewPage,
  rowHeight,
}) {
  const rowH = rowHeight || Math.max(14, fontSize + 7);
  const padY = Math.max(2, (rowH - fontSize) / 2 - 1);

  const headerRow = (top) => {
    let cx = x;
    headers.forEach((h, i) => {
      doc.save();
      doc.rect(cx, top, widths[i], rowH).fillAndStroke('#e7efe8', '#1a1a1a');
      doc.fillColor('#111').font('Helvetica-Bold').fontSize(Math.max(5.5, fontSize - 0.4));
      doc.text(String(h), cx + 2, top + padY, {
        width: widths[i] - 4,
        align: 'center',
        lineBreak: false,
        ellipsis: true,
      });
      doc.restore();
      cx += widths[i];
    });
    return top + rowH;
  };

  let cy = headerRow(y);
  for (const row of rows) {
    if (cy + rowH > maxY) {
      doc.addPage();
      cy = headerRow(onNewPage ? onNewPage() : doc.page.margins.top + 4);
    }
    const cells = Array.isArray(row) ? row : row.cells;
    const fail = new Set(row.failIndexes || []);
    let cx = x;
    cells.forEach((cell, i) => {
      if (row.bg) doc.rect(cx, cy, widths[i], rowH).fill(row.bg);
      doc.rect(cx, cy, widths[i], rowH).lineWidth(0.4).strokeColor('#222').stroke();
      const align = row.aligns?.[i] || aligns?.[i] || (i <= 1 ? 'left' : 'center');
      if (fail.has(i)) doc.fillColor('#8b0000').font('Helvetica-Bold');
      else if (row.bold) doc.fillColor('#111').font('Helvetica-Bold');
      else doc.fillColor('#111').font('Helvetica');
      doc.fontSize(fontSize).text(String(cell ?? ''), cx + 2, cy + padY, {
        width: widths[i] - 4,
        align,
        lineBreak: false,
        ellipsis: true,
      });
      cx += widths[i];
    });
    cy += rowH;
  }
  return cy;
}

export function fitWidths(total, parts) {
  const sum = parts.reduce((a, b) => a + b, 0);
  return parts.map((p) => (total * p) / sum);
}
