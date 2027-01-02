import { copyName } from './copyName';
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { readState, writeState, copyState } from '../collab/provider';
import { fileLesson, loadPlan, placePlan } from './lessonPlanStore';
import { atOnce } from './atOnce';
import { carryMedia, remap } from './fullcopy';
import { lessonSpace } from './media';
import { rehomeActivityPictures } from '../communicative/privatePictures';
import { newDocInFolder, newSharedDoc, removeSharedDoc, setDocPath, type SharedDoc, type SharedFolder } from './sharedDocs';

// A copy of a file, with everything in it: the text written together, the cards, the reading,
// the lesson's tasks with their teacher's notes and its plan, or the PDF's pages. Into My files, or into a folder of the organisation library.

/** Make a copy: “Title (copy)”, beside the file when it is the teacher's own, else at the top of My Files. */
export async function copyBeside(d: SharedDoc, me: { uid: string; name: string }) {
  const id = await copyFile(d, me, null, copyName(d.title));
  if (d.path && d.owner === me.uid) await setDocPath(id, d.path);
  return id;
}

// What a PDF or a plain file is made of: a copy without all of it would be a file that doesn't open.
const WHOLE = ['pdf', 'blob'];
/** The same pictures and sounds, where the copy's owner has them: a colleague's are in their own files. */
async function carryLesson(d: SharedDoc, id: string, owner: string) {
  const from = lessonSpace(d.id, d.owner), to = lessonSpace(id, owner);
  if (d.owner === owner || from === to) return;
  const at = ['tasks', 'taskNotes'].map((p) => collection(db, 'sharedDocs', id, p)), rows = (await Promise.all(at.map((c) => getDocs(c).catch(() => null)))).flatMap((s) => s?.docs ?? []);
  const map = await carryMedia(from, to, rows.map((r) => r.data()));
  await atOnce(rows, async (r) => {
    const was = r.data(), now = remap(was, map) as typeof was;
    if (now.content) now.content = await rehomeActivityPictures(now.content, to);
    if (JSON.stringify(now) !== JSON.stringify(was)) await updateDoc(r.ref, Object.fromEntries(['content', 'instrDoc', 'doc'].filter((k) => now[k] !== undefined).map((k) => [k, now[k]])));
  }, 4);
}

const PARTS = ['cards', 'sources', 'tasks', 'pdf', 'scenes', 'sbitems', 'media', 'blob', 'start'];
export async function copyFile(d: SharedDoc, me: { uid: string; name: string }, to: SharedFolder | null, title = d.title): Promise<string> {
  // A document is read first: if that fails there is no copy, rather than an empty one that looks like it.
  const words = d.kind === 'doc' ? await readState(d.docKey, true) : null;
  const lessonOrigin = d.kind === 'lesson' ? { standaloneLesson: d.standaloneLesson === true, originClassId: d.originClassId, originItemId: d.originItemId } : undefined;
  const src = d as SharedDoc & { flash?: unknown; pd?: unknown; citeStyle?: string; size?: number };
  const extra = Object.fromEntries(Object.entries({ flash: src.flash, mini: d.mini, survey: d.survey, dash: d.dash, tool: d.tool, pd: src.pd, citeStyle: src.citeStyle, ltype: d.ltype, mode: d.mode, lessonStyle: d.lessonStyle, density: d.density, start: d.start, size: src.size, file: src.file }).filter(([, v]) => v !== undefined));
  // In a folder the file belongs to the folder's owner, so it starts with all of this. A PDF or a file is in the lists once it has its size.
  const whole = WHOLE.includes(d.kind === 'file' ? 'blob' : d.kind), full = Math.max(1, Number(src.size) || 1);
  const id = to ? await newDocInFolder(to, me, d.kind, { ltype: d.ltype, title, ...lessonOrigin, more: { ...extra, ...(whole ? { uploadStatus: 'ready', size: 0 } : {}) } }) : await newSharedDoc(me, d.kind, title, '', lessonOrigin);
  const made = (await getDoc(doc(db, 'sharedDocs', id))).data() as SharedDoc;
  if (!to && Object.keys(extra).length) await updateDoc(doc(db, "sharedDocs", id), extra as Record<string, string>);
  // The comments stay with the original, so their marks do too.
  if (words) await writeState(made.docKey, (await import('../collab/commentPlaces')).withoutComments(words));
  else if (d.kind !== 'doc') await copyState(d.docKey, made.docKey).catch(() => false);
  // A copy of a lesson for yourself keeps your teacher's notes and its plan. One put in a shared library doesn't: they are the teacher's own.
  const own = d.kind === 'lesson' && !to;
  try { for (const p of own ? [...PARTS, 'taskNotes'] : PARTS) {
    if (d.kind === 'lesson' && p === 'media') continue; // what is beside a lesson comes from its owner (carryLesson)
    const rows = await getDocs(collection(db, 'sharedDocs', d.id, p)).catch((e) => { if (WHOLE.includes(p)) throw e; return null; });
    // New pages stopped half way: the copy is made of the whole version kept before them (src/pdf/versions.ts).
    const info = p === 'pdf' ? rows?.docs.find((r) => r.id === 'info')?.data() : undefined, kept = info?.writing ? `v${Number(info.rev) || 0}-` : '';
    if (info && kept && rows!.docs.some((r) => r.id.startsWith(kept))) {
      const { writing: _w, writingAt: _at, ...whole } = info;
      void _w; void _at;
      await Promise.all([...rows!.docs.filter((r) => /^v\d+-\d+$/.test(r.id) && r.id.startsWith(kept)).map((r) => setDoc(doc(db, 'sharedDocs', id, p, 'p' + r.id.slice(kept.length)), { part: Number(r.id.slice(kept.length)), data: r.data().data })), setDoc(doc(db, 'sharedDocs', id, p, 'info'), whole)]);
      continue;
    }
    // A PDF's older versions (kept for Undo) stay with the file they belong to.
    await Promise.all((rows?.docs ?? []).filter((r) => p !== 'pdf' || !/^v\d/.test(r.id)).map((r) => setDoc(doc(db, 'sharedDocs', id, p, r.id), r.data())));
  }
  if (d.kind === 'lesson') await carryLesson(d, id, made.owner);
  } catch (e) { void removeSharedDoc(id).catch(() => {}); throw e; }
  // Everything is there now, so it shows in lists and in Search like any uploaded file.
  if (to && whole) await updateDoc(doc(db, 'sharedDocs', id), { size: full, updatedAt: serverTimestamp() });
  if (made.uploadStatus === 'uploading') await updateDoc(doc(db, 'sharedDocs', id), { uploadStatus: 'ready' });
  // Its tasks keep their ids, so the plan's stages find them.
  if (own) await placePlan(await loadPlan(...fileLesson(d.id)), ...fileLesson(id), Object.fromEntries((await getDocs(collection(db, 'sharedDocs', id, 'tasks'))).docs.map((t) => [t.id, t.id])), d.owner === me.uid ? 'other' : 'colleague');
  return id;
}
