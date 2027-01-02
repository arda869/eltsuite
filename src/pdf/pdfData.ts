import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { db } from '../lib/firebase';
import { mediaCol, mediaDoc, mediaGet } from '../lib/media';
import { editsVersion, isLive, keptEdits, liveEdits } from './edit/records';

// PDF files. The file is kept in parts (a database document holds up to 1 MB): in the file itself
// for a PDF in Files ("file:<id>"), or in a class's media for a PDF in a lesson ("media:<id>").
// Pages are drawn in the browser with pdf.js.

export const MAX_PDF = 30 * 1024 * 1024;
const PART = 450 * 1024;
export type PageSize = { w: number; h: number };

export const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
};
export const partsOf = (bytes: Uint8Array) => Array.from({ length: Math.max(1, Math.ceil(bytes.length / PART)) }, (_, k) => bytes.subarray(k * PART, (k + 1) * PART));

// pdf.js loads only when a PDF is opened.
let lib: Promise<typeof import('pdfjs-dist')> | null = null;
export function pdfjs() {
  lib ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([m, w]) => {
    m.GlobalWorkerOptions.workerSrc = (w as { default: string }).default;
    return m;
  });
  return lib;
}
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  return m.getDocument({ data: bytes.slice() }).promise;
}
export async function pageSizes(pdf: PDFDocumentProxy): Promise<PageSize[]> {
  const out: PageSize[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const v = (await pdf.getPage(i)).getViewport({ scale: 1 });
    out.push({ w: Math.round(v.width), h: Math.round(v.height) });
  }
  return out;
}

// A PDF in Files: its parts live in the file.
const filePart = (id: string, k: number) => doc(db, 'sharedDocs', id, 'pdf', 'p' + k);
export async function saveFilePdf(id: string, bytes: Uint8Array, pages: PageSize[], rev = 0, at?: (part: number) => void, /** Waited for before it is in the lists. */ turn?: () => Promise<unknown>) {
  const parts = partsOf(bytes);
  let done = 0;
  await Promise.all(parts.map((p, k) => setDoc(filePart(id, k), { part: k, data: toBase64(p) }).then(() => at?.(++done / parts.length))));
  await setDoc(doc(db, 'sharedDocs', id, 'pdf', 'info'), { parts: parts.length, bytes: bytes.length, pages, rev, at: Date.now() }); // and no `writing`: it is whole again
  await turn?.();
  // Last of all: only now is it a PDF in the lists, that can be shared.
  await updateDoc(doc(db, 'sharedDocs', id), { size: Math.round((bytes.length * 4) / 3), uploadStatus: 'ready', updatedAt: serverTimestamp() });
}
// A PDF whose upload didn't finish: what was kept of it, and the file.
export async function dropFilePdf(id: string, bytes: Uint8Array) {
  await Promise.all(partsOf(bytes).map((_, k) => deleteDoc(filePart(id, k))));
  await deleteDoc(doc(db, 'sharedDocs', id));
}
// A PDF in a class, for a lesson.
export async function saveClassPdf(classId: string, bytes: Uint8Array, pages: PageSize[], title: string) {
  const ref = doc(mediaCol(classId));
  const parts = partsOf(bytes);
  await Promise.all(parts.map((p, k) => setDoc(mediaDoc(classId, `${ref.id}_p${k}`), { part: k, data: toBase64(p), size: p.length })));
  await setDoc(ref, { kind: 'pdf', title, size: 0, parts: parts.length, bytes: bytes.length, pages });
  return ref.id;
}

const cache = new Map<string, Promise<Uint8Array>>();
// src: "file:<id>" or "media:<id>" (in the class given).
// The PDF as uploaded. `rev` goes up when its pages change (Page tools), so a new copy is read.
export function loadOriginalPdf(src: string, classId = '', rev = 0): Promise<Uint8Array> {
  const key = (src.startsWith('media:') ? classId + '/' + src : src) + (rev ? '#' + rev : '');
  if (!cache.has(key)) {
    const p = (async () => {
      // Fetched already, for a PDF in a folder a class has (beside/Files.tsx).
      if (src.startsWith('blob:')) return new Uint8Array(await (await fetch(src)).arrayBuffer());
      if (src.startsWith('file:')) {
        const id = src.slice(5);
        const info = await getDoc(doc(db, 'sharedDocs', id, 'pdf', 'info'));
        const n = Number(info.data()?.parts ?? 0), saved = Number(info.data()?.rev) || 0;
        // Open in its editor, and Undo has just gone back past a page change: that version of the file.
        if (n && isLive(src) && saved !== rev) {
          const was = await import('./versions').then((v) => v.versionBytes(id, rev));
          if (was) return join(was);
        }
        if (!n) {
          const all = await getDocs(collection(db, 'sharedDocs', id, 'pdf'));
          return join(all.docs.filter((d) => d.id.startsWith('p')).sort((a, b) => a.data().part - b.data().part).map((d) => fromBase64(d.data().data)));
        }
        // New pages are on their way in, or stopped half way: until they are all there, the file is as it was before.
        if (n && info.data()?.writing) {
          const was = await import('./versions').then((v) => v.versionBytes(id, saved));
          if (was) return join(was);
        }
        const parts = await Promise.all(Array.from({ length: n }, (_, k) => getDoc(filePart(id, k))));
        return join(parts.map((d) => fromBase64(String(d.data()?.data ?? ''))));
      }
      const id = src.replace(/^media:/, '');
      const m = await mediaGet(classId, id);
      const n = Number(m.data()?.parts ?? 0);
      const parts = await Promise.all(Array.from({ length: n }, (_, k) => getDoc(mediaDoc(classId, `${id}_p${k}`))));
      return join(parts.map((d) => fromBase64(String(d.data()?.data ?? ''))));
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key)!;
}
// The PDF as it reads now: the upload, with every change made to its own words (src/pdf/edit). The
// engine loads only for a file that has changes.
const changed = new Map<string, Promise<Uint8Array>>();
export async function loadPdf(src: string, classId = '', rev = 0): Promise<Uint8Array> {
  if (!src.startsWith('file:')) return loadOriginalPdf(src, classId, rev);
  const id = src.slice(5);
  let edits = isLive(src) ? liveEdits(src) : [], at = rev;
  if (!isLive(src)) {
    const known = await getDoc(doc(db, 'sharedDocs', id, 'pdf', 'info')).then((s) => s.data()?.rev as number | undefined, () => undefined);
    const kept = await keptEdits(id, known ?? null);
    if (kept) { edits = kept.edits; at = kept.rev; }
  }
  if (!edits.length) return loadOriginalPdf(src, classId, rev);
  const key = `${src}#${at}~${isLive(src) ? editsVersion(src) : JSON.stringify(edits)}`;
  if (!changed.has(key)) {
    const p = import('./edit/client').then((m) => m.editedFile({ src, rev: at }, edits));
    p.catch(() => changed.delete(key));
    changed.clear(); // a changed copy is remade in a moment; keep one
    changed.set(key, p);
  }
  return changed.get(key)!;
}
export function forgetPdf(src: string) {
  for (const k of [...cache.keys()]) if (k === src || k.startsWith(src + '#') || k.endsWith('/' + src)) cache.delete(k);
}
export async function filePdfInfo(id: string): Promise<{ pages: PageSize[]; rev?: number } | null> {
  const s = await getDoc(doc(db, 'sharedDocs', id, 'pdf', 'info'));
  return s.exists() ? (s.data() as { pages: PageSize[]; rev?: number }) : null;
}
