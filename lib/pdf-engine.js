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

export function drawOfficialHead(doc, { title, subtitle, qr, qrCaption }) {
  const box = contentBox(doc);
  drawWatermark(doc);
  drawCrest(doc, box.left, box.top, 46);
  const textX = box.left + 56;
  const qrW = qr ? 72 : 0;
  const textW = box.width - 56 - qrW - 8;
  doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(8)
    .text(SCHOOL.province.toUpperCase(), textX, box.top, { width: textW });
  doc.fillColor(NAVY).font('Helvetica').fontSize(9)
    .text(SCHOOL.department, textX, box.top + 11, { width: textW });
  doc.fillColor(GREEN).font('Times-Bold').fontSize(15)
    .text(SCHOOL.full, textX, box.top + 24, { width: textW });
  doc.fillColor('#445').font('Helvetica').fontSize(8)
    .text(`${SCHOOL.place}, ${SCHOOL.district}  ·  SEMIS ${SCHOOL.semis}`, textX, box.top + 42, { width: textW });
  if (qr) {
    doc.image(qr, box.right - 72, box.top - 2, { width: 70, height: 70 });
    doc.fillColor(GREEN).font('Helvetica').fontSize(6)
      .text(qrCaption || 'Scan to verify', box.right - 72, box.top + 70, { width: 70, align: 'center' });
  }
  const ruleY = box.top + 86;
  doc.moveTo(box.left, ruleY).lineTo(box.right, ruleY).lineWidth(1.4).strokeColor(GOLD).stroke();
  doc.moveTo(box.left, ruleY + 3).lineTo(box.right, ruleY + 3).lineWidth(0.5).strokeColor(GREEN).stroke();
  doc.fillColor(NAVY).font('Times-Bold').fontSize(13)
    .text(title, box.left, ruleY + 10, { width: box.width, align: 'center' });
  let y = ruleY + 28;
  if (subtitle) {
    doc.fillColor('#333').font('Helvetica').fontSize(9)
      .text(subtitle, box.left, y, { width: box.width, align: 'center' });
    y += 14;
  }
  return y;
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
    doc.font('Helvetica').fontSize(7).fillColor('#666')
      .text(
        `${note || `Official document — ${SCHOOL.full}`}   ·   Page ${i + 1} of ${range.count}`,
        box.left,
        y,
        { width: box.width, align: 'center' }
      );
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
}) {
  const rowH = Math.max(14, fontSize + 7);

  const headerRow = (top) => {
    let cx = x;
    headers.forEach((h, i) => {
      doc.save();
      doc.rect(cx, top, widths[i], rowH).fillAndStroke('#e7efe8', '#1a1a1a');
      doc.fillColor('#111').font('Helvetica-Bold').fontSize(fontSize - 0.5);
      doc.text(String(h), cx + 2, top + 3.5, {
        width: widths[i] - 4,
        align: 'center',
        lineBreak: false,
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
      if (onNewPage) onNewPage();
      cy = headerRow(doc.page.margins.top + 4);
    }
    const cells = Array.isArray(row) ? row : row.cells;
    const fail = new Set(row.failIndexes || []);
    let cx = x;
    cells.forEach((cell, i) => {
      if (row.bg) doc.rect(cx, cy, widths[i], rowH).fill(row.bg);
      doc.rect(cx, cy, widths[i], rowH).lineWidth(0.4).strokeColor('#222').stroke();
      const align = aligns?.[i] || (i <= 1 ? 'left' : 'center');
      if (fail.has(i)) doc.fillColor('#8b0000').font('Helvetica-Bold');
      else if (row.bold) doc.fillColor('#111').font('Helvetica-Bold');
      else doc.fillColor('#111').font('Helvetica');
      doc.fontSize(fontSize).text(String(cell ?? ''), cx + 2, cy + 3.5, {
        width: widths[i] - 4,
        align,
        lineBreak: false,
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
