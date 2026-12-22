import { loadOriginalPdf } from '../pdfData';
import type { Ask, Change, Made, PageBlocks, PdfEdit, PictureEdit } from './types';
import { loadPicture } from './records';

// Asking the engine (worker.ts) from the page. Other PDF tools use listBlocks and replaceWithGap.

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
// Chosen words out, a gap in. `length` is 'same' or a length in points; `removed` is for an answer key.
export const replaceWithGap = async (p: PdfRef, page: number, block: string, from: number, to: number, length: 'same' | number, edits: PdfEdit[] = []) => send<Made & { removed: string }>({ kind: 'gap', key: await ready(p), page, block, from, to, length, base: p.rev, edits });
export const letterFont = async (p: PdfRef, page: number, letter: number) => send<Uint8Array | null>({ kind: 'font', key: await ready(p), page, letter });
export const editedPage = async (p: PdfRef, page: number, edits: PdfEdit[]) => send<Uint8Array>({ kind: 'page', key: await ready(p), page, edits, pictures: await picturesFor(p, edits) });
export const editedFile = async (p: PdfRef, edits: PdfEdit[]) => send<Uint8Array>({ kind: 'apply', key: await ready(p), page: 0, edits, pictures: await picturesFor(p, edits) });
