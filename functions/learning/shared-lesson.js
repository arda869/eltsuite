import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { splitKey } from '../ai/import-question-core.js';

// A lesson file a teacher shared (sharedDocs/{id}, kind lesson). Its tasks hold their answers, as its teachers edit them, so
// firestore.rules gives them to teachers only. Learners get them from here, split as in a class: the task without its
// answers, and a task's answers once they have checked theirs. Its pictures and sounds are in the owner's own files: for
// everyone else they are copied beside the lesson, where the rules open them for whoever the lesson is shared with.

const id = (v) => typeof v === 'string' && /^[\w-]{1,150}$/.test(v);
const denied = () => new HttpsError('permission-denied', 'This lesson isn’t shared with you any more. Ask your teacher to share it again.');

/** The lesson, if this person may open it now. `teacher`: with its answers, as firestore.rules says it. */
export async function sharedLesson(db, auth, docId) {
  if (!auth?.uid || auth.token?.proxyBy) throw denied();
  if (!id(docId)) throw new HttpsError('invalid-argument', 'Choose a lesson.');
  const ref = db.doc(`sharedDocs/${docId}`), [file, me, account] = await Promise.all([ref.get(), db.doc(`users/${auth.uid}`).get(), db.doc(`accounts/${auth.uid}`).get()]);
  const d = file.exists ? file.data() : null;
  if (!d || d.kind !== 'lesson' || d.deletedAt || d.purgingAt || !me.exists || account.get('suspended') === true) throw denied();
  if (d.owner !== auth.uid && !(d.memberIds ?? []).includes(auth.uid)) throw denied();
  return { ref, file: d, teacher: me.get('role') === 'teacher' && !/@learners\.lesson-lit\.firebaseapp\.com$/.test(auth.token?.email ?? '') };
}

/** Learners have the tasks that aren't hidden, and the first version of each until their teacher gives out the others. */
const learnersHave = (t) => !t.hidden && !t.locked;
const inOrder = (snap) => snap.docs.map((t) => ({ id: t.id, ...t.data() })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** A timer has nothing to keep from anyone. Every other activity stays with the teacher, who starts it in class. */
const withTimers = (n, kept) => (n.type === 'communicativeActivity' && n.attrs?.kind === 'speaking' && kept[n.attrs.id] ? kept[n.attrs.id] : n.content ? { ...n, content: n.content.map((c) => withTimers(c, kept)) } : n);
function forLearner(t) {
  const { content, activities } = splitKey(t.content ?? { type: 'doc', content: [] }, false);
  const out = { id: t.id, order: t.order ?? 0, kind: t.kind ?? 'task', title: t.title ?? '', instructions: t.instructions ?? '', instrDoc: t.instrDoc ? splitKey(t.instrDoc, false).content : null, content: withTimers(content, activities) };
  for (const k of ['layout', 'colScroll', 'print', 'ylIcon']) if (t[k] !== undefined) out[k] = t[k];
  return out;
}

const answered = (v) => (Array.isArray(v) ? v.some(answered) : v && typeof v === 'object' ? Object.values(v).some(answered) : typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && !!v.trim()));

// ---- its pictures and sounds
/** As mediaIds in src/lib/fullcopy.ts, with the private pictures of its activities. */
function usedIn(value, media, pictures) {
  if (typeof value === 'string') {
    const m = /^(?:pdf-page:\d+:)?media:([\w-]{1,150})$/.exec(value), a = /^private-activity:(?:([\w~-]+):)?([\w-]{1,150})$/.exec(value);
    if (m) media.add(m[1]);
    if (a) pictures.set(a[2], a[1] ?? '');
  } else if (Array.isArray(value)) value.forEach((v) => usedIn(v, media, pictures));
  else if (value && typeof value === 'object' && typeof value.toMillis !== 'function')
    for (const [k, v] of Object.entries(value)) if ((k === 'audioId' || k === 'media') && id(v)) media.add(v); else usedIn(v, media, pictures);
}
const fewAtOnce = async (list, run, n = 4) => { const left = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (left.length) await run(left.shift()); })); };
const pieces = (mediaId, m) => (m.data ? [] : Array.from({ length: Math.min(400, Number(m.parts ?? (m.kind === 'audio' ? 1 : 0)) || 0) }, (_, k) => `${mediaId}_p${(Number(m.first ?? 0) || 0) + k}`));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Puts what is missing beside the lesson, and a newer version of a sound over the older one. What somebody who can edit
 *  added there goes to the owner's files too, where the owner's pages look. Nothing is taken away. Gives how many it copied. */
export async function bringMedia(db, ref, file) {
  const media = new Set(), pictures = new Map(), [tasks, notes] = await Promise.all([ref.collection('tasks').get(), ref.collection('taskNotes').get()]);
  for (const t of [...tasks.docs, ...notes.docs]) usedIn(t.data(), media, pictures);
  const own = db.doc(`users/${file.owner}`), seen = new Set(media);
  let n = 0;
  const copyPieces = (from, to, mediaId, m) => fewAtOnce(pieces(mediaId, m), async (p) => { const part = await from.collection('media').doc(p).get(); if (part.exists) await to.collection('media').doc(p).set(part.data()); });
  const one = async (mediaId) => {
    const here = ref.collection('media').doc(mediaId), words = ref.collection('mediaScripts').doc(mediaId);
    const [theirs, copy, said] = await Promise.all([own.collection('media').doc(mediaId).get(), here.get(), words.get()]);
    const was = copy.exists ? copy.data() : null;
    if (theirs.exists) {
      const m = theirs.data(); if (m.coming || m.purgingAt) return;
      for (const s of [m.stems?.vocals, m.stems?.instrumental]) if (id(s) && !seen.has(s)) { seen.add(s); await one(s); }
      // What is said in it is kept apart, as in a class: each task says when learners see it (media/script-access.js).
      // Its tracks have the words in them too, and stay with the owner.
      const { script, project: _project, videoProject: _video, ...open } = m; void _project; void _video;
      // Words somebody put right beside the lesson stay as they are (they have the time they were written, ours don't).
      if (Array.isArray(script) && !said.get('updatedAt') && !same(script, said.get('script'))) await words.set({ script, aiGenerated: !!m.aiGenerated });
      if (was && ((was.v ?? 0) > (m.v ?? 0) || ((was.v ?? 0) === (m.v ?? 0) && was.title === m.title && same(was.pauses, m.pauses)))) return;
      await copyPieces(own, ref, mediaId, m); // its pieces first: nobody is given a sound that isn't all there
      await here.set({ ...open, from: file.owner }); n++;
    } else if (was && !was.coming && was.from !== file.owner) {
      await copyPieces(ref, own, mediaId, was);
      const { from: _from, ...m } = was; void _from;
      await own.collection('media').doc(mediaId).set({ ...m, ...(said.exists ? { script: said.get('script') ?? [] } : {}) }); n++;
    }
  };
  await fewAtOnce(media, one);
  // An activity's pictures belong to its teachers: learners never read these (firestore.rules).
  await fewAtOnce(pictures, async ([assetId, scope]) => {
    if (scope && scope !== 'user~' + file.owner) return;
    const from = own.collection('activityMedia').doc(assetId), to = ref.collection('activityMedia').doc(assetId), [pic, there] = await Promise.all([from.get(), to.get()]);
    if (there.exists || !pic.exists) return;
    for (let k = 0; k < Math.min(4, Number(pic.get('chunks')) || 0); k++) { const part = await from.collection('chunks').doc(String(k)).get(); if (part.exists) await to.collection('chunks').doc(String(k)).set(part.data()); }
    await to.set(pic.data()); n++;
  });
  return n;
}

export async function openSharedLessonFor(db, auth, input) {
  const { docId, op, taskId, responses } = input ?? {};
  const { ref, file } = await sharedLesson(db, auth, docId);
  if (op === 'media') return { brought: await bringMedia(db, ref, file) };
  if (op === 'tasks') {
    const rows = inOrder(await ref.collection('tasks').get()).filter((t) => learnersHave(t) && (!t.family || t.family === t.id)).map(forLearner);
    return { rows };
  }
  if (op === 'check') {
    if (!id(taskId)) throw new HttpsError('invalid-argument', 'Choose a task.');
    const task = await ref.collection('tasks').doc(taskId).get(), t = task.exists ? task.data() : null;
    if (!t || !learnersHave(t) || (t.family && t.family !== taskId)) throw denied();
    const { key } = splitKey(t.content ?? { type: 'doc', content: [] }, false);
    // As in a class: the answers come after theirs.
    if (!responses || typeof responses !== 'object' || !Object.values(responses).some(answered)) throw new HttpsError('failed-precondition', 'Answer first, then check.');
    return { key: Object.fromEntries(Object.entries(key).filter(([, k]) => k?.kind !== 'brief')) };
  }
  throw new HttpsError('invalid-argument', 'Choose what to open.');
}

export const openSharedLesson = onCall({ region: 'us-central1', maxInstances: 20, memory: '512MiB', timeoutSeconds: 120 }, (req) => openSharedLessonFor(getFirestore(), req.auth, req.data));
