import { useEffect, useState } from 'react';
import type { InLine } from '../lib/fileStore';
import type { Editor } from '@tiptap/core';
import * as Y from 'yjs';
import { ySyncPluginKey, yUndoPluginKey } from 'y-prosemirror';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { tell } from '../lib/ask';
import { newSharedDoc } from '../lib/sharedDocs';
import { asPictures, openPages, PROTECTED_OTHER, ProtectedPdf } from './protected';
import { shownPage } from './shownPage';
import { dropFilePdf, forgetPdf, loadOriginalPdf, loadPdf, openPdf, pageSizes, saveFilePdf, type PageSize } from './pdfData';
import { copyEdits, moveEdits, takeEditsAlong } from './edit/records';
import type { OcrWord } from './ocr';
import { keepPdfWords } from './pdfWords';
import { turnRead } from './edit/scan';
import { follow, moveUnits, plan, stepOf, turnNote, type PageOp, type Paper, type Step, type Trail, type Unit } from './pagePlan';
import { moveAb, type Ab } from './screen/abPlan';
import { moveWords, type Words } from './screen/explain';
import { bringBack, keepVersion, newRev, startWriting, stoppedWriting, tidyVersions } from './versions';

// Changing a PDF's pages: turn, move, copy, add, delete; and pages of other files, or a new PDF.
// The file itself changes, and everything on the pages (boxes, highlights, drawings, shapes, changed
// words, comments, words read from scans) goes with its page. The file as it was is kept
// (versions.ts), so Undo and Redo switch between the two.
//
// The notes are changed straight in the shared document, in one step of their own: that is what lets
// one Undo take back a page change with everything that moved.
export type { PageOp, Paper } from './pagePlan';

const FROM_PAGES = 'pdf-pages';
const lib = () => import('pdf-lib/dist/pdf-lib.esm.js');
type Doc = Awaited<ReturnType<(typeof import('pdf-lib'))['PDFDocument']['load']>>;
type Pg = ReturnType<Doc['getPage']>;
// The trail of page changes isn't part of Undo: it is how a comment finds its page whichever way we went.
const trailMap = (d: Y.Doc) => d.getMap<Step>('pdfPages');
const sharedOf = (e: Editor) => ySyncPluginKey.getState(e.state)?.doc as Y.Doc | undefined;
const blockIn = (d: Y.Doc) => d.getXmlFragment('default').toArray().find((n): n is Y.XmlElement => n instanceof Y.XmlElement && n.nodeName === 'pdfBlock');
const notesIn = (d: Y.Doc) => (blockIn(d)?.toArray() ?? []).filter((n): n is Y.XmlElement => n instanceof Y.XmlElement);
const attr = <T,>(n: Y.XmlElement | undefined, k: string) => n?.getAttribute(k as never) as T | undefined;
const put = (n: Y.XmlElement, a: Record<string, unknown>) => Object.entries(a).forEach(([k, v]) => { if (JSON.stringify(n.getAttribute(k)) !== JSON.stringify(v)) n.setAttribute(k, v as string); });
type SmallerNote = { was: number; rev: number; from: number; to: number };
const originalOf = (d: Y.Doc) => d.getMap<SmallerNote>('pdfSetup').get('smaller')?.was;
export const trailOf = (d: Y.Doc): Trail => Object.fromEntries(trailMap(d).entries());

// Lines as on our printed worksheets, 7.4 mm apart.
const MM = 72 / 25.4;
function rule(page: Pg, paper: Paper, rgb: (r: number, g: number, b: number) => unknown) {
  if (paper === 'plain') return;
  const { width: w, height: h } = page.getSize(), step = (paper === 'lined' ? 7.4 : 5) * MM, m = 16 * MM, color = rgb(0.66, 0.64, 0.61) as never, right = paper === 'lined' ? w - m : m + Math.floor((w - 2 * m) / step) * step, low = 16 * MM;
  const rows = Math.floor((h - 22 * MM - low) / step), top = low + rows * step;
  for (let k = 0; k <= rows; k++) page.drawLine({ start: { x: m, y: low + k * step }, end: { x: right, y: low + k * step }, thickness: 0.5, color });
  if (paper === 'squared') for (let x = m; x <= right + 0.1; x += step) page.drawLine({ start: { x, y: low }, end: { x, y: top }, thickness: 0.5, color });
}
// The file with its pages changed. Pages keep their own objects, so links and the outline still work.
async function remake(bytes: Uint8Array, op: PageOp): Promise<Uint8Array> {
  const { PDFDocument, PDFName, degrees, rgb } = await lib();
  const pdf = await openPages(bytes);
  const pages = pdf.getPages().slice();
  if (op.kind === 'rotate') op.pages.forEach((n) => pages[n].setRotation(degrees((pages[n].getRotation().angle + 90 * op.dir + 360) % 360)));
  else if (op.kind === 'replace') {
    const took = await pdf.copyPages(await PDFDocument.load(op.bytes), op.pages.map((_, i) => i));
    op.pages.forEach((n, i) => { pdf.removePage(n); pdf.insertPage(n, took[i]); });
  } else {
    // What a page has from the list it stood in goes with it.
    for (const p of pages) for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) { const n = PDFName.of(k); if (!p.node.get(n)) { const v = p.node.getInheritableAttribute(n); if (v) p.node.set(n, v); } }
    const other = op.kind === 'insert' ? await openPages(op.bytes, PROTECTED_OTHER) : null;
    const slots = plan(pages.length, op), took = other ? await pdf.copyPages(other, slots.flatMap((s) => ('from' in s ? [s.from] : []))) : [];
    const next: (Pg | [number, number, Paper])[] = [];
    for (const s of slots) {
      if ('from' in s) next.push(took.shift()!);
      else if ('blank' in s) { const like = pages[s.like], { width, height } = shownPage(like); next.push([width, height, s.blank]); }
      else next.push(s.copy ? (await pdf.copyPages(pdf, [s.old]))[0] : pages[s.old]);
    }
    for (let k = pages.length - 1; k >= 0; k--) pdf.removePage(k);
    next.forEach((p, k) => { if (Array.isArray(p)) rule(pdf.insertPage(k, [p[0], p[1]]), p[2], rgb); else pdf.insertPage(k, p); });
  }
  return pdf.save();
}

export async function changePages(editor: Editor, fileId: string, op: PageOp) {
  const shared = sharedOf(editor), block = shared && blockIn(shared);
  if (!shared || !block) throw new Error('No PDF here.');
  const src = 'file:' + fileId, rev = Number(attr(block, 'rev')) || 0, sizes = attr<PageSize[]>(block, 'pages') ?? [];
  if (op.kind === 'delete' && op.pages.length >= sizes.length) throw new Error('A PDF needs at least one page.');
  const bytes = op.kind === 'smaller' ? op.bytes : await remake(await loadOriginalPdf(src, '', rev), op), pages = await pageSizes(await openPdf(bytes)), next = newRev(rev);
  await startWriting(fileId, rev, next);
  try {
    await keepVersion(fileId, rev, sizes);
    await saveFilePdf(fileId, bytes, pages, next);
  } catch (e) { void stoppedWriting(fileId); throw e; }
  forgetPdf(src);
  const step = stepOf(sizes.length, op, rev), slots = plan(sizes.length, op);
  const um = yUndoPluginKey.getState(editor.state)?.undoManager;
  um?.addTrackedOrigin(FROM_PAGES);
  um?.stopCapturing();
  shared.transact(() => {
    const notes = notesIn(shared), copies: Y.XmlElement[] = [];
    slots.forEach((s, to) => { if ('old' in s && s.copy) notes.filter((n) => (Number(attr(n, 'page')) || 0) === s.old).forEach((n) => { const c = twin(n); c.setAttribute('page', to as never); copies.push(c); }); });
    let i = 0;
    for (const n of block.toArray()) {
      if (!(n instanceof Y.XmlElement)) { i++; continue; }
      const page = Number(attr(n, 'page')) || 0, to = step.map[page];
      if (to === null || to === undefined) { block.delete(i, 1); continue; }
      const dir = step.turn?.[page];
      const box = attr<{ ex: string; order: string }>(n, 'box');
      put(n, { page: to, ...(box ? { box: { ...box, ex: box.ex.replace(/^p?\d+/, (m) => (m[0] === 'p' ? 'p' : '') + to) } } : {}), ...(dir ? turnNote(n.nodeName, n.getAttributes() as Record<string, unknown>, dir, sizes[page]) : {}) });
      i++;
    }
    if (copies.length) block.insert(block.length, copies);
    put(block, { pages, units: moveUnits(attr<Unit[]>(block, 'units') ?? [], step.map), rev: next });
    trailMap(shared).set(String(next), step);
    // The word box of an exercise, and the pages with a header, go by page too.
    const setup = shared.getMap<{ pages?: number[] | null }>('pdfSetup'), head = setup.get('header');
    if (head?.pages) setup.set('header', { ...head, pages: head.pages.map((p) => step.map[p]).filter((p): p is number => typeof p === 'number') });
    const ab = shared.getMap<Ab>('pdfSetup').get('ab'), extra = slots.flatMap((s, to) => ('old' in s && s.copy ? [{ from: s.old, to }] : []));
    const said = shared.getMap<Words>('pdfSetup'), w = said.get('words'), then = (op.kind === 'blank' || op.kind === 'delete') && op.words !== undefined ? op.words : w && moveWords(w, step, extra);
    if (then) said.set('words', then); else if (w) said.delete('words');
    if (op.kind === 'smaller') { const m = shared.getMap<SmallerNote>('pdfSetup'); if (op.note) m.set('smaller', { ...op.note, rev: next }); else m.delete('smaller'); }
    if (ab) shared.getMap<Ab>('pdfSetup').set('ab', moveAb(ab, step, extra));
    const twins = copyEdits(shared, extra, rev, next);
    // A page made again has its changes in the picture already.
    moveEdits(shared, step.map.map((to, n) => (step.fresh?.includes(n) ? null : to)), rev, next, step.turn);
    twins();
  }, FROM_PAGES);
  um?.stopCapturing();
  // The words read from scans go with their pages, and turn with them.
  const col = collection(db, 'sharedDocs', fileId, 'ocr'), all = await getDocs(col).catch(() => null);
  if (all?.docs.length) {
    const had = new Map(all.docs.map((d) => [Number(d.id.slice(1)), d.data()])), now = new Map<number, Record<string, unknown>>();
    slots.forEach((s, to) => { if (!('old' in s) || !had.has(s.old) || step.fresh?.includes(s.old)) return;
      const data = had.get(s.old)!, dir = step.turn?.[s.old];
      if (!dir) return void now.set(to, data);
      try { const t = turnRead({ words: JSON.parse(String(data.words ?? '[]')) as OcrWord[], conf: Number(data.conf) || 0, turn: Number(data.turn) || 0 }, dir); if (t) now.set(to, { ...data, words: JSON.stringify(t.words), turn: t.turn }); } catch { /* damaged: read again */ }
    });
    await Promise.all([...all.docs.filter((d) => !now.has(Number(d.id.slice(1)))).map((d) => deleteDoc(d.ref)), ...[...now].map(([n, data]) => setDoc(doc(col, 'p' + n), data))]);
  }
  void tidyVersions(fileId, next, originalOf(shared)).catch((e) => console.error('pdf versions', e));
}
function twin(n: Y.XmlElement): Y.XmlElement {
  const c = new Y.XmlElement(n.nodeName);
  Object.entries(n.getAttributes()).forEach(([k, v]) => c.setAttribute(k, v as string));
  c.insert(0, n.toArray().map((x) => (x instanceof Y.XmlElement ? twin(x) : (x as Y.XmlText).clone())));
  return c;
}

// Undo and Redo of a page change: the shared document goes back by itself; this brings the file along,
// and puts what a colleague added in the meantime on the page it belongs to. When a colleague changes
// the pages, our own steps from before are for pages that are no longer there, so Undo starts afresh.
export function usePageHistory(editor: Editor | null, fileId: string, canEdit: boolean) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const shared = editor && !editor.isDestroyed ? sharedOf(editor) : undefined, um = editor ? yUndoPluginKey.getState(editor.state)?.undoManager : undefined;
    if (!shared || !um || !canEdit) return;
    const revNow = () => Number(attr(blockIn(shared), 'rev')) || 0, sizes = () => attr<PageSize[]>(blockIn(shared), 'pages') ?? [];
    // The notes each page change moved, so the others can be told apart.
    let known = blockIn(shared) ? revNow() : -1, before: { rev: number; sizes: PageSize[]; notes: Set<Y.XmlElement> } | null = null;
    const moved = new Map<number, Set<Y.XmlElement>>();
    let line: Promise<unknown> = Promise.resolve();
    const start = (tr: Y.Transaction) => { if (tr.origin === um || tr.origin === FROM_PAGES) before = { rev: revNow(), sizes: sizes(), notes: new Set(notesIn(shared)) }; };
    const end = (tr: Y.Transaction) => {
      if (!blockIn(shared)) return;
      const now = revNow(), was = before;
      if (tr.origin === um || tr.origin === FROM_PAGES) before = null;
      if (now === known) return;
      const left = known;
      known = now;
      if (left < 0) return um.clear(); // only now put in place: Undo never takes the PDF away
      if (tr.origin === FROM_PAGES) return void moved.set(now, new Set(notesIn(shared)));
      if (tr.origin !== um || !was) return um.clear();
      const trail = trailOf(shared), ours = moved.get(trail[left]?.from === now ? left : now) ?? new Set();
      shared.transact(() => {
        for (const n of notesIn(shared)) {
          if (!was.notes.has(n)) { ours.add(n); continue; } // brought back by Undo, already in its place
          if (ours.has(n)) continue;
          const page = Number(attr(n, 'page')) || 0, to = follow(trail, left, now, { page, x: 0, y: 0 });
          if (to && to.page !== page) put(n, { page: to.page });
        }
        takeEditsAlong(shared, left, now, (page) => follow(trail, left, now, { page, x: 0, y: 0 })?.page ?? null, (page) => { const c = follow(trail, left, now, { page, x: 0, y: 0 }); return c ? (c.x ? (c.y ? 2 : 1) : c.y ? 3 : 0) : 0; });
      }, 'pdf-pages-after');
      setBusy(true);
      line = line.then(async () => {
        for (let k = 0; ; k++) try { return await bringBack(fileId, now, left, was.sizes, sizes(), originalOf(shared)); } catch (e) { console.error('pdf version', e); if (k === 2) throw e; await new Promise((r) => setTimeout(r, 1500)); }
      }).catch(() => tell('We couldn’t save the pages. Check your connection, then change a page or press Undo again. Your work is still here.')).finally(() => setBusy(false));
    };
    shared.on('beforeTransaction', start);
    shared.on('afterTransaction', end);
    return () => { shared.off('beforeTransaction', start); shared.off('afterTransaction', end); };
  }, [editor, fileId, canEdit]);
  // Older versions of the pages go when their time is up, also when nobody changes the pages again.
  useEffect(() => {
    if (!editor || !canEdit) return;
    const t = window.setTimeout(() => { const shared = editor.isDestroyed ? undefined : sharedOf(editor), rev = Number(attr(shared && blockIn(shared), 'rev')) || 0; if (rev) void tidyVersions(fileId, rev, originalOf(shared!)).catch(() => { /* the next time */ }); }, 8000);
    return () => window.clearTimeout(t);
  }, [editor, fileId, canEdit]);
  return busy;
}

// "1-3, 5" → [0, 1, 2, 4], within the PDF.
export function parsePages(text: string, count: number): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= count) out.add(i - 1);
  }
  return [...out].sort((x, y) => x - y);
}

type Owner = { uid: string; name: string };
export async function newPdf(owner: Owner, title: string, bytes: Uint8Array, path = '', at?: (part: number) => void, line: InLine = {}): Promise<string> {
  const make = () => (line.create ? line.create('pdf', title, { uploadStatus: 'ready', size: 0 }) : newSharedDoc(owner, 'pdf', title, path)), pdf = await openPdf(bytes), pages = await pageSizes(pdf), id = await (line.make ? line.make(make) : make());
  // Half a PDF is no use to anyone: if its pages can't all be kept, the file isn't left behind either.
  try { await saveFilePdf(id, bytes, pages, 0, at, line.turn); } catch (e) { await dropFilePdf(id, bytes).catch(() => {}); throw e; }
  void keepPdfWords(id, pdf, '0~[]').catch(() => { /* kept when it is next opened */ });
  return id;
}
// Some pages as a new PDF file in Files (the pages only, without the notes).
export async function pagesToNewFile(src: string, rev: number, owner: Owner, title: string, pick: number[]): Promise<string> {
  const { PDFDocument } = await lib();
  const from = await openPages(await loadPdf(src, '', rev));
  const out = await PDFDocument.create();
  (await out.copyPages(from, pick)).forEach((p) => out.addPage(p));
  return newPdf(owner, title, await out.save());
}
/** Some pages of a PDF as a PDF of their own, with nothing of the others in it: whoever opens the lesson can save the file.
 *  A link to another page would bring that page along, so only links to the web stay. */
export async function onlyPages(bytes: Uint8Array, pick: number[]): Promise<Uint8Array> {
  const { PDFDocument, PDFArray, PDFDict, PDFName } = await lib(), name = PDFName.of;
  const from = await openPages(bytes).catch((e) => { if (e instanceof ProtectedPdf) return null; throw e; });
  if (!from) return (await asPictures(bytes, pick)).save();
  for (const n of pick) {
    const page = from.getPage(n).node, notes = page.lookup(name('Annots'));
    for (const k of ['B', 'AA', 'PieceInfo', 'StructParents']) page.delete(name(k));
    if (notes instanceof PDFArray) for (let i = 0; i < notes.size(); i++) {
      const a = notes.lookup(i);
      if (!(a instanceof PDFDict)) continue;
      const does = a.lookup(name('A'));
      if (does instanceof PDFDict && does.lookup(name('S')) === name('URI')) does.delete(name('Next')); else a.delete(name('A'));
      for (const k of ['P', 'Parent', 'Popup', 'IRT', 'Dest', 'AA', 'StructParent']) a.delete(name(k));
    }
  }
  const out = await PDFDocument.create();
  (await out.copyPages(from, pick)).forEach((p) => out.addPage(p));
  return out.save();
}
// Several PDFs one after the other.
export async function joinPdfs(files: Uint8Array[]): Promise<Uint8Array> {
  const { PDFDocument } = await lib(), out = await PDFDocument.create();
  for (const f of files) { const from = await openPages(f); (await out.copyPages(from, from.getPageIndices())).forEach((p) => out.addPage(p)); }
  return out.save();
}
// Photos as pages: each fills an A4 page, upright or on its side, whichever suits it.
export async function photosToPdf(files: Blob[], ready?: (c: HTMLCanvasElement) => Promise<HTMLCanvasElement>): Promise<Uint8Array> {
  const { PDFDocument } = await lib(), out = await PDFDocument.create();
  for (const f of files) {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height)); let c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    if (ready) c = await ready(c);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.86));
    if (!blob) throw new Error('picture');
    const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer())), wide = c.width > c.height, [w, h] = wide ? [841.89, 595.28] : [595.28, 841.89], s = Math.min(w / img.width, h / img.height);
    out.addPage([w, h]).drawImage(img, { x: (w - img.width * s) / 2, y: (h - img.height * s) / 2, width: img.width * s, height: img.height * s });
  }
  return out.save();
}
