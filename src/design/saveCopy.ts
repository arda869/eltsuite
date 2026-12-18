import { deleteDoc, doc, getDoc, setDoc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { mediaDoc } from '../lib/media';
import { newSharedDoc } from '../lib/sharedDocs';
import { clean, elsCol, metaRef, pagesCol, type DMeta, type DPage, type El } from './model';

// Writing what the print tools make. A resized copy becomes a new file of the teacher's own; pages
// made in bulk are added to the design. Either all of it is saved or none of it: anything written
// before a failure is taken back, so there is never half a copy.

const BATCH = 400;

async function writeAll(id: string, pages: DPage[], els: El[], written: DocumentReference[]) {
  const sets: [DocumentReference, object][] = [
    ...pages.map((p) => [doc(pagesCol(id), p.id), clean({ ...p, id: undefined })] as [DocumentReference, object]),
    ...els.map((e) => [doc(elsCol(id), e.id), clean({ ...e, id: undefined })] as [DocumentReference, object]),
  ];
  for (let i = 0; i < sets.length; i += BATCH) {
    const b = writeBatch(db);
    const part = sets.slice(i, i + BATCH);
    for (const [r, v] of part) b.set(r, v);
    await b.commit();
    written.push(...part.map(([r]) => r));
  }
}
const takeBack = (refs: DocumentReference[]) => Promise.all(refs.map((r) => deleteDoc(r).catch(() => {})));

// A new design, owned by the teacher making it and shared with no one, holding the pages given and
// the pictures they use (copied from the source design, with the same ids).
export async function saveAsNewDesign(me: { uid: string; name: string }, title: string, from: { id: string; meta: DMeta }, copy: { pages: DPage[]; els: El[]; media: string[] }): Promise<string> {
  const id = await newSharedDoc(me, 'design', title);
  const written: DocumentReference[] = [];
  try {
    const b = writeBatch(db);
    const m = from.meta;
    b.set(metaRef(id), clean({ type: 'image', accent: m.accent, print: m.print, styles: m.styles, palettes: m.palettes, pairs: m.pairs, logos: m.logos, from: m.from }), { merge: true });
    b.update(doc(db, 'sharedDocs', id), { designType: 'image' });
    await b.commit();
    written.push(metaRef(id));
    for (const m of new Set([...copy.media, ...(from.meta.logos ?? []).map((l) => l.img)])) {
      const s = await getDoc(mediaDoc('doc:' + from.id, m));
      if (!s.exists()) continue; // a missing picture stays missing, as it was
      const r = mediaDoc('doc:' + id, m);
      await setDoc(r, s.data());
      written.push(r);
    }
    await writeAll(id, copy.pages, copy.els, written);
    return id;
  } catch (e) {
    await takeBack(written);
    await deleteDoc(doc(db, 'sharedDocs', id)).catch(() => {});
    throw e;
  }
}

// New pages in this design (made in bulk), and the order of every page after them.
export async function addPages(designId: string, pages: DPage[], els: El[], order: { id: string; order: number }[]) {
  const written: DocumentReference[] = [];
  try {
    await writeAll(designId, pages, els, written);
  } catch (e) {
    await takeBack(written);
    throw e;
  }
  const mine = new Set(pages.map((p) => p.id));
  const moves = order.filter((o) => !mine.has(o.id));
  for (let i = 0; i < moves.length; i += BATCH) {
    const b = writeBatch(db);
    for (const o of moves.slice(i, i + BATCH)) b.update(doc(pagesCol(designId), o.id), { order: o.order });
    await b.commit().catch(() => {});
  }
}
