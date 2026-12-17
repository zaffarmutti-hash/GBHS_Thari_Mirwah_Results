import test from 'node:test';
import assert from 'node:assert/strict';
import { bufferPdf, createDoc, drawOfficialHead, drawTable, stampPages } from '../lib/pdf-engine.js';

test('continuation rows start below the repeated heading and footers stay on their own pages', async () => {
  const doc = createDoc({ landscape: true, margin: 28 });
  const header = () => drawOfficialHead(doc, { title: 'Subject award list', context: 'Class VI-A · Subject English' });
  const top = header();
  const rowHeight = 15;
  const end = drawTable(doc, {
    x: 28, y: top, widths: [90], headers: ['Student'], rows: [['First student'], ['Second student']],
    fontSize: 8, maxY: top + 2 * rowHeight, onNewPage: header,
  });
  assert.equal(end, top + 2 * rowHeight);
  assert.equal(doc.bufferedPageRange().count, 2);
  stampPages(doc, 'Subject award list');
  assert.equal(doc.bufferedPageRange().count, 2);
  await bufferPdf(doc);
});
