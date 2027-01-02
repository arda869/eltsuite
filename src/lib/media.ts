import { playShort } from './oneSound';
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth, db } from './firebase';
import { onItsWay } from './onItsWay';

// Small audio clips (a word or a sentence) stored as data URLs in Firestore.
// Kept short so each clip stays well under the 1 MB document limit.

// Where media lives: a class ("classes/<id>/media"), or a teacher's own space for things added
// straight to the resources library ("user:<uid>" → "users/<uid>/media").
// A shared copy ("share:<id>") keeps its own media too.
// "doc:<id>": a file in Files (a PDF), whose sounds live with it so everyone it is shared with can play them.
// "lesson:<id>": a lesson file, for everyone who isn't its owner (lessonSpace).
export const mediaCol = (space: string) => (space.startsWith('lesson:') ? collection(db, 'sharedDocs', space.slice(7), 'media') : space.startsWith('doc:') ? collection(db, 'sharedDocs', space.slice(4), 'media') : space.startsWith('user:') ? collection(db, 'users', space.slice(5), 'media') : space.startsWith('share:') ? collection(db, 'shares', space.slice(6), 'media') : space.startsWith('chat:') ? collection(db, 'chats', space.slice(5), 'media') : collection(db, 'classes', space, 'media'));
export const mediaDoc = (space: string, id: string) => (space.startsWith('lesson:') ? doc(db, 'sharedDocs', space.slice(7), 'media', id) : space.startsWith('doc:') ? doc(db, 'sharedDocs', space.slice(4), 'media', id) : space.startsWith('user:') ? doc(db, 'users', space.slice(5), 'media', id) : space.startsWith('share:') ? doc(db, 'shares', space.slice(6), 'media', id) : space.startsWith('chat:') ? doc(db, 'chats', space.slice(5), 'media', id) : doc(db, 'classes', space, 'media', id));

/** Where a lesson file keeps its pictures and sounds: in its owner's own files for them, which nobody else can read, and
 *  beside the lesson for everyone it is shared with. Our server puts them there (functions/learning/shared-lesson.js). */
export function lessonSpace(id: string, owner: string) {
  if (owner && owner === auth.currentUser?.uid) return 'user:' + owner;
  (sharedBy.get(owner) ?? sharedBy.set(owner, new Set()).get(owner)!).add(id);
  return 'lesson:' + id;
}
const sharedBy = new Map<string, Set<string>>();
/** The lessons of somebody else’s this page has looked in: an activity’s picture names its owner, not the lesson. */
export const lessonsOf = (owner: string) => [...(sharedBy.get(owner) ?? [])];
const coming = new Map<string, Promise<unknown>>(), homes = new Map<string, string>(), asked = new Map<string, Promise<boolean>>();
/** Asks for what isn't beside a lesson yet. One question at a time for each lesson. */
export function bringMedia(docId: string): Promise<unknown> {
  const now = coming.get(docId) ?? httpsCallable(getFunctions(app, 'us-central1'), 'openSharedLesson')({ docId, op: 'media' }).catch((e) => console.warn('The lesson’s pictures and sounds', e)).finally(() => coming.delete(docId));
  coming.set(docId, now);
  return now;
}
/** A lesson file is open. Its owner's page also finds what others added to it. */
export function lessonOpen(id: string, owner: string) {
  const space = lessonSpace(id, owner);
  if (space.startsWith('user:')) homes.set(space, id); else void bringMedia(id);
}
/** The lesson a space belongs to, if it is one that can be shared. */
export const lessonIn = (space: string) => (space.startsWith('lesson:') ? space.slice(7) : homes.get(space) ?? '');
/** One that isn't there is asked for once. Then it is there, or it was deleted. */
export function bringOne(space: string, id: string): Promise<boolean> {
  const lesson = lessonIn(space), key = `${lesson} ${id}`;
  if (!lesson || !id) return Promise.resolve(false);
  const ask = async () => {
    // What was on its way may have been asked for before this one was put in the lesson.
    if (coming.has(lesson)) { await coming.get(lesson); if ((await getDoc(mediaDoc(space, id))).exists()) return true; }
    await bringMedia(lesson);
    return true;
  };
  return asked.get(key) ?? asked.set(key, ask()).get(key)!;
}
/** A picture or a sound's record, wherever it is. */
export async function mediaGet(space: string, id: string) {
  const s = await getDoc(mediaDoc(space, id));
  return s.exists() || !(await bringOne(space, id)) ? s : getDoc(mediaDoc(space, id));
}

export const MAX_AUDIO_BYTES = 600 * 1024;

// use: what a sound is for, where its space is counted by it (scripts/space.mjs).
export async function saveAudio(classId: string, blob: Blob, use?: 'minigame'): Promise<string> {
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('too-big');
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  const media = { data, type: blob.type, size: blob.size, ...(use ? { use } : {}), createdAt: serverTimestamp() };
  // For a message without a connection: kept like the message, and sent before it, as it was written first.
  if (classId.startsWith('chat:')) {
    const kept = doc(mediaCol(classId));
    await onItsWay(setDoc(kept, media), (e) => console.error(e), Infinity);
    return kept.id;
  }
  const ref = await addDoc(mediaCol(classId), media);
  return ref.id;
}

// Pictures for boards, already shrunk by the caller.
export async function saveImage(classId: string, blob: Blob): Promise<string> {
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('too-big');
  return saveAudio(classId, blob);
}

const cache = new Map<string, Promise<string>>();
export function audioUrl(classId: string, id: string) {
  const k = classId + '/' + id;
  if (!cache.has(k)) {
    const found = mediaGet(classId, id).then((s) => (s.data()?.data as string) ?? '');
    cache.set(k, found);
    // One that couldn't be reached is asked for again next time.
    found.then((v) => { if (!v && lessonIn(classId)) cache.delete(k); }, () => cache.delete(k));
  }
  return cache.get(k)!;
}

export async function playAudio(classId: string, id: string) {
  const url = await audioUrl(classId, id);
  if (url) await playShort(new Audio(url)).catch(() => {});
}
