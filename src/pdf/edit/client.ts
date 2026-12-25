import { loadOriginalPdf } from '../pdfData';
import type { Ask, Change, EditRun, Gap, Made, PageBlocks, PageWords, PdfEdit, PictureEdit, ScanLine, Stamp } from './types';
import { loadPicture } from './records';
import type { Level, Smaller } from './smaller';

// Asking the engine (worker.ts) from the page. Other PDF tools use listBlocks, listWords and setGaps.

// why: 'restricted' · 'encrypted' · 'damaged' · 'locked' · or what went wrong
export class EditError extends Error { constructor(public why: string) { super('pdf-edit:' + why); } }
export type PdfRef = { src: string; classId?: string; rev: number };

let worker: Worker | null = null, seq = 0;
const waiting = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>();
const opened = new Map<string, Promise<unknown>>();
function stop() {
  worker?.terminate();
  worker = null;
  opened.clear();
  waiting.forEach((w) => w.no(new EditError('stopped')));
  waiting.clear();
}
function send<T>(ask: Ask): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => {
      const { id, result, error } = ev.data as { id: number; result?: unknown; error?: string };
      const w = waiting.get(id);
      waiting.delete(id);
      if (error) w?.no(new EditError(error)); else w?.ok(result);
    };
    worker.onerror = stop;
  }
  const id = ++seq;
  return new Promise<T>((ok, no) => { waiting.set(id, { ok: ok as (v: unknown) => void, no }); worker!.postMessage({ id, ask }); });
}
const keyOf = (p: PdfRef) => `${p.classId ?? ''}|${p.src}#${p.rev}`;
async function ready(p: PdfRef): Promise<string> {
  const key = keyOf(p);
  if (!opened.has(key)) {
    const o = loadOriginalPdf(p.src, p.classId ?? '', p.rev).then((bytes) => send({ kind: 'open', key, bytes }));
    o.catch(() => opened.delete(key));
    opened.set(key, o);
    for (const k of [...opened.keys()].slice(0, -3)) opened.delete(k); // the worker keeps the last three too
  }
  await opened.get(key);
  return key;
}
const picturesFor = async (p: PdfRef, edits: PdfEdit[]) => Object.fromEntries(await Promise.all(edits.filter((e): e is PictureEdit & { src: string } => e.k === 'picture' && !!e.src && !e.del).map(async (e) => [e.src, await loadPicture(p.src, e.src)] as const)));

// The blocks of text on a page, and its pictures, with the box each takes up.
export const listBlocks = async (p: PdfRef, page: number, edits: PdfEdit[] = []) => send<PageBlocks>({ kind: 'blocks', key: await ready(p), page, edits });
export const makeEdit = async (p: PdfRef, page: number, block: string, change: Change, edits: PdfEdit[]) => send<Made>({ kind: 'edit', key: await ready(p), page, block, change, base: p.rev, edits });
export const makeFit = async (p: PdfRef, page: number, block: string, change: Change, edits: PdfEdit[]) => send<Made | null>({ kind: 'fit', key: await ready(p), page, block, change, base: p.rev, edits });
// A line of a scanned page with other words (scan.ts).
export const makeScan = (line: ScanLine, runs: EditRun[], at: { mx: number; my: number; lead?: number; fit?: number }, base: number) => send<Made>({ kind: 'scan', line, runs, ...at, base });
// The words of a page one by one, for tools that work by clicking a word (Make gaps, Highlight).
export const listWords = async (p: PdfRef, page: number, edits: PdfEdit[] = []) => send<PageWords>({ kind: 'words', key: await ready(p), page, edits });
// The gaps of a block, all of them: none puts it back as it was. `length` is 'same' as the words, or in points.
export const setGaps = async (p: PdfRef, page: number, block: string, gaps: Gap[], length: 'same' | number, edits: PdfEdit[] = []) => send<Made>({ kind: 'gaps', key: await ready(p), page, block, gaps, length, base: p.rev, edits });
// The same changes with the answers in the gaps, for the teacher's copy.
export const withAnswersIn = async (p: PdfRef, page: number, edits: PdfEdit[]) => send<PdfEdit[]>({ kind: 'answers', key: await ready(p), page, edits });
// A page's changes with its words in the clearer font, where they can be.
export const clearerPage = async (p: PdfRef, page: number, edits: PdfEdit[]) => { const r = await send<{ edits: PdfEdit[]; left: number }>({ kind: 'clearer', key: await ready(p), page, edits }); return { ...r, edits: r.edits.map((e) => (e.base ? e : { ...e, base: p.rev })) }; };
export const letterFont = async (p: PdfRef, page: number, letter: number) => send<Uint8Array | null>({ kind: 'font', key: await ready(p), page, letter });
export const editedPage = async (p: PdfRef, page: number, edits: PdfEdit[]) => send<Uint8Array>({ kind: 'page', key: await ready(p), page, edits, pictures: await picturesFor(p, edits) });
// With no changes it is the file itself: a protected one can't be opened to change, but can still be copied as pictures.
export const editedFile = async (p: PdfRef, edits: PdfEdit[]) => !edits.length ? loadOriginalPdf(p.src, p.classId ?? '', p.rev) : send<Uint8Array>({ kind: 'apply', key: await ready(p), page: 0, edits, pictures: await picturesFor(p, edits) });
// The file with lighter pictures, and what that saves.
export const smallerFile = async (p: PdfRef, level: Level) => send<Smaller>({ kind: 'smaller', bytes: await loadOriginalPdf(p.src, p.classId ?? '', p.rev), level });
// A finished file: some of its pages, as a file of their own that holds nothing of the others, and words put on them.
export const finishPdf = (bytes: Uint8Array, keep: number[] | null, stamps: Stamp[]) => send<Uint8Array>({ kind: 'finish', bytes, keep, stamps });
