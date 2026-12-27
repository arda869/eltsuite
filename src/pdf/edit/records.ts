import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { newWordsIn } from '../searchNote';
import { movedEdits } from './moved';
import type { PdfEdit, ScanEdit, TextEdit } from './types';

// The changes made to a PDF's own words. The uploaded file is never touched: each changed block is
// one record in the PDF's shared document (a map beside its notes), so people work on different
// blocks at once, Undo covers them, and going back to the original is taking the records away.
// A copy is kept with the file (sharedDocs/{id}/pdf/edits) for places that show or copy the PDF
// without opening it for editing. `base` is the file's `rev`: records belong to one version of it.

type Live = { rev: number; edits: PdfEdit[]; version: number; open: { page: number; id: string; pic?: boolean } | null };
const live = new Map<string, Live>();
const bell = new EventTarget();
const ring = (src: string) => bell.dispatchEvent(new CustomEvent('change', { detail: src }));

// While a PDF is open in its editor, its records come from here and not from the kept copy.
export function goLive(src: string) {
  if (!live.has(src)) live.set(src, { rev: -1, edits: [], version: 0, open: null });
  return () => void live.delete(src);
}
export const isLive = (src: string) => live.has(src);
export const editsVersion = (src: string) => live.get(src)?.version ?? 0;
export const liveEdits = (src: string) => live.get(src)?.edits ?? [];
// The block being typed in: the page is drawn without it, on this screen only.
export function setOpenBlock(src: string, open: Live['open']) {
  const l = live.get(src);
  if (!l || JSON.stringify(l.open) === JSON.stringify(open)) return;
  l.open = open;
  ring(src);
}
const hidden = (l: Live): PdfEdit | null => {
  if (!l.open) return null;
  const { page, id } = l.open, had = l.edits.find((e) => e.id === id);
  if (l.open.pic) return null;
  if (scans.has(id)) return { ...scans.get(id)!, base: l.rev };
  // The letters to leave out: those of the record there is, or of the whole block (blockLetters, when it was opened).
  const g = had?.k === 'text' ? had.g : gone.get(id);
  return g ? ({ k: 'text', id, page, base: l.rev, g, runs: [], from: 0, to: 0, al: 'left', lead: 0, ind: 0, ang: 0, u: 0, v: 0, w: 0 } as TextEdit) : null;
};
const gone = new Map<string, TextEdit['g']>();
const scans = new Map<string, ScanEdit>(); // a line of a scan: covered from end to end, with nothing on it
export const blockCover = (id: string, e: ScanEdit) => void scans.set(id, e);
export const blockLetters = (id: string, g: TextEdit['g']) => void gone.set(id, g);

export function useEdits(src: string): PdfEdit[] {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = (e: Event) => (e as CustomEvent<string>).detail === src && tick((n) => n + 1);
    bell.addEventListener('change', f);
    return () => bell.removeEventListener('change', f);
  }, [src]);
  return liveEdits(src);
}
// What one page shows now, as text to compare; '' when it is as uploaded.
export const pageNow = (src: string, page: number): string => { const l = live.get(src); if (!l) return ''; const h = hidden(l), list = [...l.edits.filter((e) => e.page === page && e.id !== h?.id), ...(h?.page === page ? [h] : [])]; return list.length ? JSON.stringify(list) : ''; };
export function usePageEdits(src: string, page: number): string {
  const read = () => pageNow(src, page);
  const [now, set] = useState(read);
  useEffect(() => {
    set(read());
    const f = (e: Event) => (e as CustomEvent<string>).detail === src && set(read());
    bell.addEventListener('change', f);
    return () => bell.removeEventListener('change', f);
  }, [src, page]); // eslint-disable-line react-hooks/exhaustive-deps
  return now;
}

/** Whether the changes to these pages are known yet. Until then they aren't drawn: what somebody took out must never show for a moment. */
export function useEditsKnown(src: string, rev: number): boolean {
  const read = () => !live.has(src) || live.get(src)!.rev === rev;
  const [known, set] = useState(read);
  useEffect(() => {
    set(read());
    const f = (e: Event) => (e as CustomEvent<string>).detail === src && set(read());
    bell.addEventListener('change', f);
    return () => bell.removeEventListener('change', f);
  }, [src, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return known;
}

// ---- the shared document -----------------------------------------------------------------------
const MAP = 'pdfEdits';
export const editsMap = (d: Y.Doc) => d.getMap<PdfEdit>(MAP);
export const FROM_EDITS = 'pdf-edits'; // the origin of these changes, so Undo knows them
const mirror = (fileId: string) => doc(db, 'sharedDocs', fileId, 'pdf', 'edits');
const inForce = (m: Y.Map<PdfEdit>, rev: number) => [...m.values()].filter((e) => e && e.base === rev && /^(text|picture|scan)$/.test(e.k));

export type EditStore = { save: (e: PdfEdit) => void; saveAll: (l: [string, PdfEdit | null][]) => void; remove: (id: string) => void; clear: () => void; stop: () => void };
export function bindEdits(d: Y.Doc, fileId: string, revOf: () => number, by: string, write: boolean): EditStore {
  const src = 'file:' + fileId, m = editsMap(d);
  let timer = 0, dirty = false, scans = false; // scans: words on a scanned page changed, which search reads
  const copy = () => {
    window.clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    if (scans) { scans = false; newWordsIn(fileId); }
    const rev = revOf(), list = inForce(m, rev);
    (list.length ? setDoc(mirror(fileId), { rev, edits: JSON.stringify(list) }) : deleteDoc(mirror(fileId))).catch((e) => { console.error('pdf edits', e); dirty = true; });
  };
  const read = (): void => {
    const l = live.get(src);
    if (!l) return;
    const rev = revOf(), edits = inForce(m, rev), same = JSON.stringify(edits) === JSON.stringify(l.edits), known = l.rev === rev;
    l.rev = rev;
    if (same) return known ? undefined : ring(src);
    l.edits = edits;
    l.version++;
    ring(src);
  };
  // The kept copy says what the shared document says. Two people saving in the same moment could each
  // leave out the other's change, so whoever saved here looks again once things are quiet.
  const check = () => void getDoc(mirror(fileId)).then((s) => {
    const rev = revOf(), now = inForce(m, rev), kept = s.exists() ? (s.data() as { rev: number; edits: string }) : null, had = kept ? (JSON.parse(kept.edits) as PdfEdit[]) : [];
    const flat = (l: PdfEdit[]) => l.map((e) => JSON.stringify(e)).sort().join();
    if (kept ? kept.rev !== rev || flat(had) !== flat(now) : now.length) { dirty = true; copy(); }
  }).catch(() => {});
  let wrote = false, later = 0;
  const changed = (ev: Y.YMapEvent<PdfEdit>, tr: Y.Transaction) => {
    read();
    if (!write) return;
    if (tr.local && [...ev.changes.keys].some(([k, c]) => (m.get(k) ?? (c.oldValue as PdfEdit | undefined))?.k === 'scan')) scans = true;
    if (tr.local) { wrote = dirty = true; window.clearTimeout(timer); timer = window.setTimeout(copy, 1200); }
    if (wrote) { window.clearTimeout(later); later = window.setTimeout(check, 4000 + Math.random() * 2000); }
  };
  m.observe(changed);
  d.on('update', read); // the file's rev is in the notes
  read();
  // A copy left behind (a tab closed too soon) is put right by the next person who can change it.
  if (write) check();
  window.addEventListener('pagehide', copy);
  const act = (f: () => void) => { if (write) d.transact(f, FROM_EDITS); };
  return {
    save: (e) => act(() => m.set(e.id, { ...e, at: Date.now(), by })),
    saveAll: (l) => act(() => l.forEach(([id, e]) => (e ? m.set(id, { ...e, at: Date.now(), by }) : m.delete(id)))),
    remove: (id) => act(() => m.delete(id)),
    clear: () => act(() => { for (const k of [...m.keys()]) m.delete(k); }),
    stop: () => { copy(); window.clearTimeout(timer); window.clearTimeout(later); window.removeEventListener('pagehide', copy); m.unobserve(changed); d.off('update', read); },
  };
}
// Both are called inside the step that changes the pages, so Undo takes all of it back together.
export function moveEdits(d: Y.Doc, map: (number | null)[], from: number, rev: number, turn: Record<number, 1 | -1> = {}) {
  const m = editsMap(d);
  if (!m.size) return;
  const next = movedEdits(inForce(m, from), map, rev, (n) => turn[n] ?? 0);
  for (const k of [...m.keys()]) m.delete(k);
  next.forEach((e) => m.set(e.id, e));
}
// The changed words of a page that was copied, for the copy. Read before the pages move, written after.
export function copyEdits(d: Y.Doc, pairs: { from: number; to: number }[], from: number, rev: number) {
  const m = editsMap(d), had = inForce(m, from), made = pairs.flatMap((p) => movedEdits(had.filter((e) => e.page === p.from), Object.assign([] as (number | null)[], { [p.from]: p.to }), rev));
  return () => made.forEach((e) => m.set(e.id, e));
}
// Words a colleague changed on pages that Undo has since put back: they go with their page.
export function takeEditsAlong(d: Y.Doc, left: number, now: number, to: (page: number) => number | null, turns: (page: number) => number = () => 0) {
  const m = editsMap(d);
  for (const [k, e] of [...m.entries()]) if (e.base === left) { m.delete(k); const page = to(e.page); if (page !== null) movedEdits([e], Object.assign([] as (number | null)[], { [e.page]: page }), now, turns).forEach((x) => m.set(x.id, x)); }
}

// ---- without the editor ------------------------------------------------------------------------
export async function keptEdits(fileId: string, rev: number | null): Promise<{ rev: number; edits: PdfEdit[] } | null> {
  const s = await getDoc(mirror(fileId)).catch(() => null);
  if (!s?.exists()) return null;
  const { rev: at, edits } = s.data() as { rev: number; edits: string };
  if (rev !== null && at !== rev) return null; // made for the file before its pages changed
  try { return { rev: at, edits: JSON.parse(edits) as PdfEdit[] }; } catch { return null; }
}

// ---- pictures put in place of the PDF's own ----------------------------------------------------
const pics = new Map<string, Promise<{ type: string; bytes: Uint8Array }>>();
const picDoc = (src: string, id: string) => doc(db, 'sharedDocs', src.replace(/^file:/, ''), 'pdf', id);
export function loadPicture(src: string, id: string) {
  const key = src + '/' + id;
  if (!pics.has(key)) {
    const p = getDoc(picDoc(src, id)).then((s) => { const d = s.data() as { type: string; data: string } | undefined; if (!d) throw new Error('picture'); return { type: d.type, bytes: Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)) }; });
    p.catch(() => pics.delete(key));
    pics.set(key, p);
  }
  return pics.get(key)!;
}
// Kept with the file, made small enough for one record (about 700 KB).
export async function savePicture(src: string, file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file), clear = /png|webp|gif|svg/.test(file.type);
  let blob: Blob | null = null;
  for (const max of [1800, 1200, 800, 500]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise<Blob | null>((r) => c.toBlob(r, clear ? 'image/png' : 'image/jpeg', 0.88));
    if (blob && blob.size < 680_000) break;
  }
  if (!blob || blob.size > 700_000) throw new Error('large');
  const bytes = new Uint8Array(await blob.arrayBuffer()), id = 'img-' + crypto.randomUUID();
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  await setDoc(picDoc(src, id), { type: blob.type, data: btoa(s) });
  return id;
}
