// What stops an answer from reaching a learner in a PDF given to a class: the words of real PDFs are read, not guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import * as lib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { answerLeft, boxesHoldAnswers, readingOrder } from '../functions/learning/give-pdf-core.js';
import { readPdfWith } from '../functions/learning/read-pdf.js';

const W = 595, H = 842, SIZE = 12;
/** A page with one sentence. `word` stands where the gap is, or the gap is empty. */
async function sheet(word, more) {
  const d = await PDFDocument.create(), font = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([W, H]);
  const before = 'She ', after = ' to school every day.', x = 60, y = 700, w = font.widthOfTextAtSize('walks', SIZE), at = x + font.widthOfTextAtSize(before, SIZE);
  p.drawText(before, { x, y, size: SIZE, font });
  if (word) p.drawText(word, { x: at, y, size: SIZE, font });
  p.drawText(after, { x: at + w, y, size: SIZE, font });
  await more?.(d, p, font);
  return { bytes: await d.save(), box: { type: 'pdfBox', attrs: { page: 0, x: (at - 2) / W, y: 1 - (y + SIZE) / H, w: (w + 4) / W, h: (SIZE + 4) / H }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'q1', answers: ['walks'] } }] }] } };
}
const check = async (s, hidden) => answerLeft(await readPdfWith(lib, s.bytes.slice()), [s.box], hidden);

test('a copy with the word taken out can be given', async () => assert.equal(await check(await sheet('')), ''));
test('a word still in the text layer stops it', async () => assert.equal(await check(await sheet('walks')), 'answer'));
test('one line of text that still holds the word stops it', async () => {
  const s = await sheet('', () => {}), d = await PDFDocument.create(), font = await d.embedFont(StandardFonts.Helvetica);
  d.addPage([W, H]).drawText('She walks to school every day.', { x: 60, y: 700, size: SIZE, font });
  assert.equal(await check({ ...s, bytes: await d.save() }), 'answer');
});
test('the same word elsewhere on the page, such as in the story, does not', async () => assert.equal(await check(await sheet('', (d, p, font) => p.drawText('He walks home.', { x: 60, y: 300, size: SIZE, font }))), ''));
test('an answer beside the page, where nobody sees it, stops it', async () => assert.equal(await check(await sheet('', (d, p, font) => p.drawText('walks', { x: W + 40, y: 300, size: SIZE, font }))), 'beside'));
test('other words beside the page do not', async () => assert.equal(await check(await sheet('', (d, p, font) => p.drawText('printer’s mark', { x: W + 40, y: 300, size: SIZE, font }))), ''));
test('an answer in the file’s details stops it', async () => assert.equal(await check(await sheet('', (d) => d.setSubject('Key: walks'))), 'details'));
test('a file inside the PDF stops it', async () => assert.equal(await check(await sheet('', (d) => d.attach(new Uint8Array([1, 2, 3]), 'key.txt'))), 'files'));
test('a page on its side is read where it shows', async () => {
  const d = await PDFDocument.create(), font = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([W, H]);
  p.setRotation(degrees(90)); p.drawText('walks', { x: 300, y: 400, size: SIZE, font });
  const read = await readPdfWith(lib, await d.save()), i = read.pages[0].items[0];
  assert.equal(answerLeft(read, [{ type: 'pdfBox', attrs: { page: 0, x: i.x - 0.01, y: i.y - 0.01, w: i.w + 0.02, h: i.h + 0.02 }, content: [{ type: 'gap', attrs: { answers: ['walks'] } }] }]), 'answer');
  assert.ok(i.h > i.w, 'the word runs down the page');
});
test('a box only teachers see stops it when its words are on the page', async () => {
  const s = await sheet('', (d, p, font) => p.drawText('Ask about habits', { x: 60, y: 200, size: SIZE, font })), hidden = [{ page: 0, x: 0.05, y: 0.7, w: 0.6, h: 0.2, text: 'Ask about habits' }];
  assert.equal(await check(s, hidden), 'teacher');
  assert.equal(await check(await sheet(''), hidden), '');
});
test('a learner goes from box to box in reading order', () => {
  const b = (n, page, x, y, h = 0.03) => ({ n, attrs: { page, x, y, w: 0.1, h } });
  assert.equal(readingOrder([b('f', 1, 0.1, 0.1), b('c', 0, 0.6, 0.203), b('e', 0, 0.1, 0.3, 0.3), b('a', 0, 0.1, 0.2), b('d', 0, 0.2, 0.25), b('b', 0, 0.4, 0.2)]).map((x) => x.n).join(''), 'abcdef');
});
test('boxes that still hold an answer are noticed', () => {
  assert.ok(boxesHoldAnswers({ content: [{ type: 'gap', attrs: { id: 'a', answers: ['walks'] } }] }));
  assert.ok(boxesHoldAnswers({ content: [{ type: 'pdfBox', attrs: { key: true } }] }));
  assert.ok(!boxesHoldAnswers({ content: [{ type: 'gap', attrs: { id: 'a' } }, { type: 'pdfBox', attrs: { page: 0 } }] }));
});
