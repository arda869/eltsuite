// A PDF learners answer on screen: the teacher puts boxes on its gaps, each learner writes on their own copy and
// hands it in, and the teacher sees who wrote what. Used by test/smoke.mjs.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export const shot = async (p, n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); };
/** A one-page worksheet with four sentences to complete, and a part to write in. `spots`: its gaps, in fractions of the page. */
export async function sheet() {
  const pdf = await PDFDocument.create(), page = pdf.addPage([595, 842]), sans = await pdf.embedFont(StandardFonts.HelveticaBold), serif = await pdf.embedFont(StandardFonts.TimesRoman), spots = [];
  const say = (t, x, y, size = 13, font = serif, ink = rgb(.14, .13, .12)) => { page.drawText(t, { x, y: 842 - y, size, font, color: ink }); return x + font.widthOfTextAtSize(t, size); };
  say('Unit 4', 48, 60, 9); say('Things I have done', 48, 84, 20, sans);
  page.drawLine({ start: { x: 48, y: 842 - 98 }, end: { x: 547, y: 842 - 98 }, thickness: 1, color: rgb(.5, .5, .5) });
  say('A   Complete the sentences. Use the present perfect.', 48, 130, 12, sans);
  const rows = [['I ', 0, ' never ', 1, ' sushi.   (eat)'], ['My brother ', 0, ' to Rome twice.   (go)'], ['We ', 1, ' our homework.   (finish)'], ['They ', 0, ' that film.   (see)']];
  rows.forEach((row, i) => {
    const y = 160 + i * 32; let x = say(String(i + 1), 48, y, 12, sans) + 16;
    for (const part of row) if (typeof part === 'string') x = say(part, x, y); else {
      const from = x, to = x + 100;
      // Lines and underscores: both are found.
      if (part) say('_'.repeat(Math.round(100 / serif.widthOfTextAtSize('_', 13))), from, y); else page.drawLine({ start: { x: from, y: 842 - y - 2 }, end: { x: to, y: 842 - y - 2 }, thickness: .8, color: rgb(.2, .2, .2) });
      spots.push({ x: (from + 50) / 595, y: (y - 4) / 842, w: 100 / 595 }); x = to + 2;
    }
  });
  say('B   Write about one thing you have done. When was it? Who were you with?', 48, 310, 12, sans);
  return { bytes: await pdf.save(), spots };
}
export const RIGHT = [['have'], ['eaten'], ['has been', 'has gone'], ['have finished'], ['have seen']];
/** The worksheet in the demo lesson, with or without its boxes. */
export async function seedSheet(p, demo, boxes = true) {
  const { bytes, spots } = await sheet();
  return p.evaluate(async ({ b64, spots, demo, boxes, RIGHT }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { saveClassPdf } = await import('/src/pdf/pdfData.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const pages = [{ w: 595, h: 842 }], src = 'media:' + (await saveClassPdf(demo.classId, bytes, pages, 'Things I have done'));
    const gap = (i) => ({ type: 'pdfBox', attrs: { page: 0, x: spots[i].x - spots[i].w / 2, y: spots[i].y - .016, w: spots[i].w, h: .027, fs: 13 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'pg' + i, answers: RIGHT[i] } }] }] });
    const content = !boxes ? [] : [...RIGHT.map((_, i) => gap(i)),
      { type: 'pdfBox', attrs: { page: 0, x: .08, y: .39, w: .84, h: .16, fs: 13 }, content: [{ type: 'writing', attrs: { id: 'pw', rich: false, model: 'ZEBRA model answer' } }] },
      { type: 'pdfBox', attrs: { page: 0, x: .6, y: .03, w: .3, fs: 11, key: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'GIRAFFE only for teachers' }] }] }];
    return addTask(demo.classId, demo.itemId, 1.5, 'task', { title: 'Things I have done', instructions: 'Complete the worksheet.', content: { type: 'doc', content: [{ type: 'pdfBlock', attrs: { src, pages, title: 'Things I have done', inLesson: true }, content }, { type: 'paragraph' }] } });
  }, { b64: Buffer.from(bytes).toString('base64'), spots, demo, boxes, RIGHT });
}
