// One QR code for a whole printed lesson. The code opens a page (/p/<code>) with the lesson's name and what
// there is to play: Listening 1, Listening 2, Video 1, Game 1. A game opens at its own link
// (functions/minigames/link.js). The list is kept as it was printed, so Listening 2 stays
// Listening 2 after the lesson changes. Everything on it is checked again, one by one, each time it is opened:
// the page never shows more than a code for each recording did (functions/media/script-access.js). The scripts
// are not here: the player asks for each with its own grant, as before.
import { createHash, randomInt } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { accountGone, creditOf } from './public-media.js';
import { teachesIn } from './places.js';
import { gameLinkNow, makeGameLink } from '../minigames/link.js';
import { gameIn } from '../minigames/play.js';
import { issueMediaQrGrantForTeacher, qrGrant, savedMediaMode } from './script-access.js';
import { testOf } from './media-mode.js';
import { partOf, partsIn, samePart } from './recording-part.js';

const id = value => typeof value === 'string' && /^[\w-]{1,150}$/.test(value);
const denied = () => new HttpsError('permission-denied', 'You can’t make a code for this lesson.');
const gone = () => new HttpsError('not-found', 'We couldn’t find this page. It may have been deleted.');
const MAX = 80;

// Nobody can guess an address or list them: 12 letters and digits, about 59 bits. No letters that look alike,
// so it can be typed from paper.
const LETTERS = '23456789abcdefghjkmnpqrstvwxyz';
export const newCode = () => Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const isCode = value => typeof value === 'string' && /^[2-9a-z]{12}$/.test(value);

const contentOf = async (ref, task) => (task.restricted ? (await ref.collection('private').doc('body').get()).get('content') : task.content);

/** A teacher of the class, or a learner printing their own copy, asks for the lesson's code. The same list
 *  printed again gets the code it had. */
export async function issueLessonCode(db, auth, input) {
  const { classId, itemId, title = '', accent = '', items } = input || {};
  if (![classId, itemId].every(id) || typeof title !== 'string' || !Array.isArray(items) || !items.length || items.length > MAX
    || items.some(x => !x || id(x.mediaId) === id(x.gameId) || !id(x.taskId) || typeof x.title !== 'string' || typeof x.video !== 'boolean')
    || new Set(items.map(x => { const p = partOf(x); return (x.mediaId ?? x.gameId) + (p ? `~${p.a}-${p.b}` : ''); })).size !== items.length)
    throw new HttpsError('invalid-argument', 'Choose a lesson with a recording, a video or a game.');
  if (!auth?.uid || auth.token?.proxyBy) throw denied();
  const cls = db.doc(`classes/${classId}`), itemRef = cls.collection('items').doc(itemId);
  const [classSnap, itemSnap, memberSnap, accountSnap] = await Promise.all([cls.get(), itemRef.get(), cls.collection('members').doc(auth.uid).get(), db.doc(`accounts/${auth.uid}`).get()]);
  if (accountSnap.get('suspended') === true || !classSnap.exists || !itemSnap.exists || classSnap.get('status') === 'deleted') throw denied();
  const teacher = teachesIn(classSnap.data(), auth.uid);
  if (!teacher && !memberSnap.exists) throw denied();
  if (!teacher && (itemSnap.get('hidden') || itemSnap.get('locked'))) throw denied();

  let listening = 0, video = 0, games = 0;
  const entries = [];
  for (const x of items) {
    const taskRef = itemRef.collection('tasks').doc(x.taskId), taskSnap = await taskRef.get();
    const task = taskSnap.data();
    const closed = task && (task.hidden || task.locked || (task.restricted && !(task.allowed ?? []).includes(memberSnap.get('learnerId'))));
    if (x.gameId) {
      const game = task && task.kind !== 'section' ? gameIn(await contentOf(taskRef, task), x.gameId) : null;
      if (!teacher && (!game || closed)) throw denied();
      // The link is the class's: its scores go to the teacher who printed it, or the class's teacher when a learner did.
      if (game) await makeGameLink(db, { classId, itemId, taskId: x.taskId, gameId: x.gameId }, classSnap.data(), teacher ? auth.uid : '');
      entries.push({ label: `Game ${++games}`, title: x.title.trim().slice(0, 200), video: false, gameId: x.gameId, taskId: x.taskId });
      continue;
    }
    const mode = task && task.kind !== 'section' ? savedMediaMode(await contentOf(taskRef, task), x.mediaId) : null;
    // A learner's copy lists only what is in the tasks they have. It carries no grant: without signing in it
    // plays the sound, and the script stays closed, as a learner's printed codes always did.
    if (!teacher && (!mode || closed)) throw denied();
    const grant = teacher && mode && mode !== 'none' ? (await issueMediaQrGrantForTeacher(db, auth, { classId, itemId, taskId: x.taskId, mediaId: x.mediaId })).grant : '';
    entries.push({ label: x.video ? `Video ${++video}` : `Listening ${++listening}`, title: x.title.trim().slice(0, 200), video: x.video, mediaId: x.mediaId, taskId: x.taskId, grant, ...(partOf(x) ? { part: partOf(x) } : {}) });
  }
  const list = { classId, itemId, title: title.trim().slice(0, 200), accent: /^[0-9a-f]{6}$/i.test(accent) ? accent.toLowerCase() : '', entries };
  const key = createHash('sha256').update(JSON.stringify(list)).digest('hex');
  const codes = db.collection('lessonCodes');
  const old = await codes.where('key', '==', key).limit(1).get();
  if (!old.empty) {
    // A teacher who prints it again keeps it open if the colleague who printed it first has gone.
    if (teacher && old.docs[0].get('by') !== auth.uid && !teachesIn(classSnap.data(), old.docs[0].get('by'))) await old.docs[0].ref.update({ by: auth.uid, learner: false });
    return { code: old.docs[0].id };
  }
  const code = newCode();
  await codes.doc(code).create({ ...list, key, by: auth.uid, learner: !teacher, createdAt: new Date() });
  return { code };
}

/** The part of the recording that plays: the one that was printed, or, if the teacher has changed it, the one there is now. */
function partNow(content, e) {
  const parts = partsIn(content, e.mediaId), now = parts.some(p => samePart(p, e.part)) ? e.part : parts[0];
  return now ? { part: now } : {};
}

/** What a code opens, without signing in: the lesson's name and its list, each item checked now. */
export async function openLessonCode(db, input) {
  const { code } = input || {};
  if (!isCode(code)) throw gone();
  const saved = await db.doc(`lessonCodes/${code}`).get();
  if (!saved.exists) throw gone();
  const { classId, itemId, title, accent, entries, by, learner } = saved.data();
  const cls = db.doc(`classes/${classId}`), itemRef = cls.collection('items').doc(itemId);
  const [classSnap, itemSnap] = await Promise.all([cls.get(), itemRef.get()]);
  if (!classSnap.exists || classSnap.get('status') === 'deleted' || !itemSnap.exists) throw gone();
  // It is the work of the teacher who printed it, or the class's teacher when a learner did. It ends with the
  // account of either.
  const owner = classSnap.get('teacherId');
  // Codes made before this was kept: someone with a learner's account.
  const byLearner = learner ?? (!!by && (await db.doc(`users/${by}`).get()).get('role') === 'learner');
  const author = !by || byLearner ? owner : by;
  for (const uid of new Set([owner, author])) if (await accountGone(db, uid)) throw gone();
  // The lesson's other tasks, read once, only if a recording is no longer where it was printed.
  let others;
  const elsewhere = async mediaId => {
    others ??= itemRef.collection('tasks').get().then(s => Promise.all(s.docs.filter(d => d.get('kind') !== 'section').map(async d => ({ id: d.id, locked: !!d.get('locked'), exam: d.get('exam'), content: await contentOf(d.ref, d.data()) }))));
    return (await others).find(t => savedMediaMode(t.content, mediaId));
  };
  // In a test the page opens no script: the sound only.
  const shown = (mode, task) => (testOf(itemSnap.data(), task) ? 'none' : mode);
  const items = await Promise.all(entries.map(async e => {
    const said = { label: e.label, video: e.video, ...(e.gameId ? { game: true } : {}) };
    if (e.gameId) {
      const taskSnap = await itemRef.collection('tasks').doc(e.taskId).get(), task = taskSnap.data();
      if (itemSnap.get('locked') || taskSnap.get('locked')) return { ...said, state: 'locked' };
      // Off, or taken out of its task: it isn't here. The link checks the rest each time it is opened.
      const link = task && gameIn(await contentOf(taskSnap.ref, task), e.gameId) ? await gameLinkNow(db, { classId, itemId, taskId: e.taskId, gameId: e.gameId }) : null;
      return link ? { ...said, state: 'ready', title: e.title, link } : { ...said, state: 'gone' };
    }
    const taskRef = itemRef.collection('tasks').doc(e.taskId);
    const [media, taskSnap] = await Promise.all([cls.collection('media').doc(e.mediaId).get(), taskRef.get()]);
    if (!media.exists || media.get('public') !== true) return { ...said, state: 'gone' };
    // A lesson or task the teacher keeps locked: not even its title.
    if (itemSnap.get('locked') || taskSnap.get('locked')) return { ...said, state: 'locked' };
    const task = taskSnap.data();
    const content = task && task.kind !== 'section' ? await contentOf(taskRef, task) : null, mode = content ? savedMediaMode(content, e.mediaId) : null;
    if (mode) return { ...said, state: 'ready', title: e.title, mediaId: e.mediaId, taskId: e.taskId, mode: shown(mode, task), ...partNow(content, e), ...(e.grant ? { grant: e.grant } : {}) };
    // The teacher took it out of its task: it plays only if it is in another task of the lesson.
    const now = await elsewhere(e.mediaId);
    if (!now) return { ...said, state: 'gone' };
    if (now.locked) return { ...said, state: 'locked' };
    const moved = savedMediaMode(now.content, e.mediaId);
    const grant = e.grant && moved !== 'none' ? await qrGrant(db, { classId, itemId, taskId: now.id, mediaId: e.mediaId }) : '';
    return { ...said, state: 'ready', title: e.title, mediaId: e.mediaId, taskId: now.id, mode: shown(moved, now), ...partNow(now.content, e), ...(grant ? { grant } : {}) };
  }));
  return { title, accent, classId, itemId, items, credit: await creditOf(db, author) };
}

// When a class is deleted for good, so are its codes and the grants its codes carry. Printed papers then open
// a page that says it isn't here any more.
export async function clearClassCodes(db, classId) {
  for (const name of ['lessonCodes', 'mediaQrGrants']) {
    for (;;) {
      const rows = await db.collection(name).where('classId', '==', classId).limit(400).get();
      if (rows.empty) break;
      const batch = db.batch();
      rows.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  }
}

export const makeLessonCode = onCall({ region: 'us-central1', maxInstances: 10 }, req => issueLessonCode(getFirestore(), req.auth, req.data));
export const lessonCode = onCall({ region: 'us-central1', maxInstances: 10 }, req => openLessonCode(getFirestore(), req.data));
export const clearLessonCodes = onDocumentDeleted({ document: 'classes/{classId}', region: 'us-central1', maxInstances: 5, retry: true }, event => clearClassCodes(getFirestore(), event.params.classId));
