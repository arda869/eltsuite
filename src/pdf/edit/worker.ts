// The engine, away from the page so typing never waits for it. It loads only when a teacher chooses
// Edit text, or opens a PDF whose words have been changed. The PDF stays on this computer.
import * as lib from 'pdf-lib/dist/pdf-lib.esm.js';
import { PdfEditor, Refused, finish, type Assets } from './engine';
import { smaller, type Draw } from './smaller';
import type { Ask } from './types';

type Lib = typeof import('pdf-lib');
const L = lib as unknown as Lib;
const fonts = new Map<string, Promise<Uint8Array>>();
let pictures: Record<string, { type: string; bytes: Uint8Array }> = {};
const assets: Assets = {
  font: (f) => {
    if (!fonts.has(f)) {
      const p = fetch(`${import.meta.env.BASE_URL}fonts/${f}`).then(async (r) => { if (!r.ok) throw new Error('font'); return new Uint8Array(await r.arrayBuffer()); });
      p.catch(() => fonts.delete(f));
      fonts.set(f, p);
    }
    return fonts.get(f)!;
  },
  picture: async (id) => { if (!pictures[id]) throw new Error('picture'); return pictures[id]; },
};
// Halved step by step, so thin lines and small letters in a picture aren't lost.
const drawPicture: Draw = async (from, w, h, q) => {
  let pic: ImageBitmap | OffscreenCanvas;
  if ('jpeg' in from) pic = await createImageBitmap(new Blob([from.jpeg as BlobPart], { type: 'image/jpeg' }), { imageOrientation: 'none', colorSpaceConversion: 'none' });
  else {
    const c = new OffscreenCanvas(from.w, from.h), g = c.getContext('2d')!, px = g.createImageData(from.w, from.h);
    for (let i = 0, k = 0; i < px.data.length; i += 4, k += from.comps) { px.data[i] = from.data[k]; px.data[i + 1] = from.data[from.comps === 3 ? k + 1 : k]; px.data[i + 2] = from.data[from.comps === 3 ? k + 2 : k]; px.data[i + 3] = 255; }
    g.putImageData(px, 0, 0);
    pic = c;
  }
  for (;;) {
    const nw = Math.max(w, Math.ceil(pic.width / 2)), nh = Math.max(h, Math.ceil(pic.height / 2)), c = new OffscreenCanvas(nw, nh), g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, 0, 0, nw, nh);
    if ('close' in pic) pic.close();
    pic = c;
    if (nw === w && nh === h) return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: q })).arrayBuffer());
  }
};
const files = new Map<string, { bytes: Uint8Array; ed: Promise<PdfEditor> }>();

let spare: PdfEditor | undefined; // a line of a scan is measured with our fonts alone
async function answer(m: Ask): Promise<unknown> {
  if (m.kind === 'open') {
    const ed = PdfEditor.open(L, m.bytes, assets);
    ed.catch(() => files.delete(m.key));
    files.set(m.key, { bytes: m.bytes, ed });
    for (const k of [...files.keys()].slice(0, -3)) files.delete(k);
    return (await ed).count;
  }
  if (m.kind === 'smaller') return smaller(L, m.bytes, m.level, drawPicture, (b) => PdfEditor.open(L, b, assets));
  if (m.kind === 'scan') return (spare ??= new PdfEditor(L, await L.PDFDocument.create(), assets)).makeScan(m.line, m.runs, m, m.base);
  if (m.kind === 'finish') return finish(L, m.bytes, m.keep, m.stamps, assets);
  const file = files.get(m.key);
  if (!file) throw new Error('closed');
  const ed = await file.ed;
  if (m.kind === 'blocks') return ed.listBlocks(m.page, m.edits);
  if (m.kind === 'edit') return ed.makeEdit(m.page, m.block, m.change, m.base, m.edits);
  if (m.kind === 'fit') return ed.makeFit(m.page, m.block, m.change, m.base, m.edits);
  if (m.kind === 'gaps') return ed.setGaps(m.page, m.block, m.gaps, m.length, m.base, m.edits);
  if (m.kind === 'words') return ed.listWords(m.page, m.edits);
  if (m.kind === 'clearer') return ed.clearer(m.page, m.edits);
  if (m.kind === 'answers') return ed.answersIn(m.page, m.edits);
  if (m.kind === 'font') return ed.browserFont(m.page, m.letter);
  if (m.kind !== 'page' && m.kind !== 'apply') return;
  pictures = m.pictures;
  if (m.kind === 'page') return ed.pageAlone(m.page, m.edits);
  const whole = await PdfEditor.open(L, file.bytes, assets);
  await whole.apply(m.edits);
  return whole.save();
}
// One job at a time: they share the opened file.
let line: Promise<unknown> = Promise.resolve();
self.onmessage = (ev: MessageEvent<{ id: number; ask: Ask }>) => {
  const { id, ask } = ev.data;
  line = line.then(() => answer(ask)).then((result) => self.postMessage({ id, result }), (e) => {
    if (!(e instanceof Refused)) console.error('pdf edit', e);
    self.postMessage({ id, error: e instanceof Refused ? e.why : String((e as Error)?.message || 'failed') });
  });
};
