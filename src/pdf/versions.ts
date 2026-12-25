import { collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { fromBase64, loadOriginalPdf, partsOf, saveFilePdf, toBase64, type PageSize } from './pdfData';

// The file as it was before a change to its pages, so Undo and Redo can bring it back. Kept beside the
// file (sharedDocs/{id}/pdf/v{rev}, its parts v{rev}-{k} and the words read from scans v{rev}-o{n}).
// `rev` names one version of the pages and is never used twice. Kept for 30 days, ten at most.
const KEEP = 10, DAYS = 30;
type Kept = { rev: number; at: number; parts: number; bytes: number; pages: PageSize[]; read: number[] };
const col = (id: string) => collection(db, 'sharedDocs', id, 'pdf');
const words = (id: string) => collection(db, 'sharedDocs', id, 'ocr');
export const newRev = (was: number) => Math.max(was + 1, Date.now() * 4 + Math.floor(Math.random() * 4));

export async function keepVersion(id: string, rev: number, pages: PageSize[]) {
  if (rev < 0) return;
  const bytes = await loadOriginalPdf('file:' + id, '', rev), had = await getDoc(doc(col(id), 'v' + rev)), parts = partsOf(bytes);
  if (!had.exists()) await Promise.all(parts.map((p, k) => setDoc(doc(col(id), `v${rev}-${k}`), { data: toBase64(p) })));
  const read = await getDocs(words(id)).catch(() => null), list = (read?.docs ?? []).filter((d) => /^p\d+$/.test(d.id));
  await Promise.all(list.map((d) => setDoc(doc(col(id), `v${rev}-o${d.id.slice(1)}`), d.data())));
  await setDoc(doc(col(id), 'v' + rev), { rev, at: Date.now(), parts: parts.length, bytes: bytes.length, pages, read: list.map((d) => Number(d.id.slice(1))) } satisfies Kept);
}
// New pages take the place of the old ones part by part. While that goes on the file says so (`writing`), and is
// read from the version kept before it (loadOriginalPdf): a window closed half way never leaves half a PDF.
// One window at a time: two at once would mix their pages.
export class PagesBusy extends Error {}
const infoRef = (id: string) => doc(col(id), 'info');
export async function startWriting(id: string, from: number, to: number) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(infoRef(id)), i = snap.data() as { rev?: number; at?: number; writing?: number; writingAt?: number } | undefined;
    if (!i) return;
    if ((i.writing && Date.now() - (i.writingAt ?? 0) < 60_000) || ((i.rev || 0) !== from && Date.now() - (i.at ?? 0) < 20_000)) throw new PagesBusy('This PDF’s pages are being changed in another window, or by a colleague. Wait a moment, then try again. Nothing is lost.');
    tx.update(infoRef(id), { writing: to, writingAt: Date.now() });
  });
}
// It didn't finish: the version from before stays the file, and another try may start at once.
export const stoppedWriting = (id: string) => updateDoc(infoRef(id), { writingAt: 0 }).catch(() => {});
export const hasVersion = async (id: string, rev: number) => (await getDoc(doc(col(id), 'v' + rev))).exists();
export async function versionBytes(id: string, rev: number): Promise<Uint8Array[] | null> {
  const v = (await getDoc(doc(col(id), 'v' + rev))).data() as Kept | undefined;
  return v ? Promise.all(Array.from({ length: v.parts }, async (_, k) => fromBase64(String((await getDoc(doc(col(id), `v${rev}-${k}`))).data()?.data ?? '')))) : null;
}
// Undo or Redo brought the pages of `rev` back: the file follows.
export async function bringBack(id: string, rev: number, left: number, leftPages: PageSize[], pages: PageSize[], stay?: number) {
  await keepVersion(id, left, leftPages);
  const bytes = await loadOriginalPdf('file:' + id, '', rev);
  await updateDoc(infoRef(id), { writing: rev, writingAt: Date.now() });
  await saveFilePdf(id, bytes, pages, rev);
  const v = (await getDoc(doc(col(id), 'v' + rev))).data() as Kept | undefined, now = await getDocs(words(id));
  const back = await Promise.all((v?.read ?? []).map(async (n) => ({ n, data: (await getDoc(doc(col(id), `v${rev}-o${n}`))).data() })));
  await Promise.all(now.docs.filter((d) => !back.some((b) => 'p' + b.n === d.id)).map((d) => deleteDoc(d.ref)));
  await Promise.all(back.map((b) => b.data && setDoc(doc(words(id), 'p' + b.n), b.data)));
  await tidyVersions(id, rev, stay);
}
// Only the notes about each version are read here, never the pages themselves.
const keptOnes = async (id: string) => (await getDocs(query(col(id), where('rev', '>=', 0)))).docs.filter((d) => /^v\d+$/.test(d.id)).map((d) => d.data() as Kept);
// Run when the pages change, and when someone who can edit opens the PDF.
// `stay` is the original of a file made smaller: it stays until the teacher says otherwise.
export async function tidyVersions(id: string, now: number, stay?: number) {
  const kept = (await keptOnes(id)).sort((a, b) => b.at - a.at), old = kept.filter((v, i) => v.rev !== now && v.rev !== stay && (i >= KEEP || v.at < Date.now() - DAYS * 864e5));
  for (const v of old) await Promise.all([...Array.from({ length: v.parts }, (_, k) => `v${v.rev}-${k}`), ...v.read.map((n) => `v${v.rev}-o${n}`), 'v' + v.rev].map((d) => deleteDoc(doc(col(id), d))));
  // The space the file takes counts what is kept.
  const size = await pdfSpace(id);
  if (size) await updateDoc(doc(db, 'sharedDocs', id), { size }).catch(() => { /* counted again later */ });
}
// Everything this PDF keeps, for the space it uses.
export async function pdfSpace(id: string): Promise<number> {
  const [info, kept] = await Promise.all([getDoc(doc(col(id), 'info')).catch(() => null), keptOnes(id).catch(() => [])]);
  return Math.round(((Number(info?.data()?.bytes) || 0) + kept.reduce((n, v) => n + (Number(v.bytes) || 0), 0)) * 4 / 3);
}
