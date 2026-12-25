import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { readState, writeState, copyState } from '../collab/provider';
import { fileLesson, loadPlan, placePlan } from './lessonPlanStore';
import { newDocInFolder, newSharedDoc, setDocPath, type SharedDoc, type SharedFolder } from './sharedDocs';

// A copy of a file, with everything in it: the text written together, the cards, the reading,
// the lesson's tasks with their teacher's notes and its plan, or the PDF's pages. Into My files, or into a folder of the organisation library.

/** Make a copy: “Title (copy)”, beside the file when it is the teacher's own, else at the top of My Files. */
export async function copyBeside(d: SharedDoc, me: { uid: string; name: string }) {
  const id = await copyFile(d, me, null, `${d.title} (copy)`);
  if (d.path && d.owner === me.uid) await setDocPath(id, d.path);
  return id;
}

const PARTS = ['cards', 'sources', 'tasks', 'pdf', 'scenes', 'sbitems', 'media', 'blob', 'start'];
export async function copyFile(d: SharedDoc, me: { uid: string; name: string }, to: SharedFolder | null, title = d.title): Promise<string> {
  // A document is read first: if that fails there is no copy, rather than an empty one that looks like it.
  const words = d.kind === 'doc' ? await readState(d.docKey, true) : null;
  const lessonOrigin = d.kind === 'lesson' ? { standaloneLesson: d.standaloneLesson === true, originClassId: d.originClassId, originItemId: d.originItemId } : undefined;
  const id = to ? await newDocInFolder(to, me, d.kind, { ltype: d.ltype, title, ...lessonOrigin }) : await newSharedDoc(me, d.kind, title, '', lessonOrigin);
  const made = (await getDoc(doc(db, 'sharedDocs', id))).data() as SharedDoc;
  const src = d as SharedDoc & { flash?: unknown; pd?: unknown; citeStyle?: string; size?: number };
  const extra = Object.fromEntries(Object.entries({ flash: src.flash, mini: d.mini, pd: src.pd, citeStyle: src.citeStyle, ltype: d.ltype, mode: d.mode, lessonStyle: d.lessonStyle, density: d.density, start: d.start, size: src.size, file: src.file }).filter(([, v]) => v !== undefined));
  if (Object.keys(extra).length) await updateDoc(doc(db, "sharedDocs", id), extra as Record<string, string>);
  // The comments stay with the original, so their marks do too.
  if (words) await writeState(made.docKey, (await import('../collab/commentPlaces')).withoutComments(words));
  else if (d.kind !== 'doc') await copyState(d.docKey, made.docKey).catch(() => false);
  // A copy of a lesson for yourself keeps your teacher's notes and its plan. One put in a shared library doesn't: they are the teacher's own.
  const own = d.kind === 'lesson' && !to;
  for (const p of own ? [...PARTS, 'taskNotes'] : PARTS) {
    const rows = await getDocs(collection(db, 'sharedDocs', d.id, p)).catch(() => null);
    // A PDF's older versions (kept for Undo) stay with the file they belong to.
    await Promise.all((rows?.docs ?? []).filter((r) => p !== 'pdf' || !/^v\d/.test(r.id)).map((r) => setDoc(doc(db, 'sharedDocs', id, p, r.id), r.data())));
  }
  // Its tasks keep their ids, so the plan's stages find them.
  if (own) await placePlan(await loadPlan(...fileLesson(d.id)), ...fileLesson(id), Object.fromEntries((await getDocs(collection(db, 'sharedDocs', id, 'tasks'))).docs.map((t) => [t.id, t.id])), d.owner === me.uid ? 'other' : 'colleague');
  return id;
}
