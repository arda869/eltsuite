import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { onItsWay } from './onItsWay';

// Small audio clips (a word or a sentence) stored as data URLs in Firestore.
// Kept short so each clip stays well under the 1 MB document limit.

// Where media lives: a class ("classes/<id>/media"), or a teacher's own space for things added
// straight to the resources library ("user:<uid>" → "users/<uid>/media").
// A shared copy ("share:<id>") keeps its own media too.
// "doc:<id>": a file in Files (a PDF), whose sounds live with it so everyone it is shared with can play them.
export const mediaCol = (space: string) => (space.startsWith('doc:') ? collection(db, 'sharedDocs', space.slice(4), 'media') : space.startsWith('user:') ? collection(db, 'users', space.slice(5), 'media') : space.startsWith('share:') ? collection(db, 'shares', space.slice(6), 'media') : space.startsWith('chat:') ? collection(db, 'chats', space.slice(5), 'media') : collection(db, 'classes', space, 'media'));
export const mediaDoc = (space: string, id: string) => (space.startsWith('doc:') ? doc(db, 'sharedDocs', space.slice(4), 'media', id) : space.startsWith('user:') ? doc(db, 'users', space.slice(5), 'media', id) : space.startsWith('share:') ? doc(db, 'shares', space.slice(6), 'media', id) : space.startsWith('chat:') ? doc(db, 'chats', space.slice(5), 'media', id) : doc(db, 'classes', space, 'media', id));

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
    const asked = getDoc(mediaDoc(classId, id)).then((s) => (s.data()?.data as string) ?? '');
    cache.set(k, asked);
    // One that couldn't be reached is asked for again next time.
    asked.catch(() => cache.delete(k));
  }
  return cache.get(k)!;
}

export function speak(text: string, accent: 'RP' | 'GA' = 'RP') {
  try {
    const synth = window.speechSynthesis;
    const lang = accent === 'GA' ? 'en-US' : 'en-GB';
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.9;
    const v = synth.getVoices().find((x) => x.lang === lang) ?? synth.getVoices().find((x) => x.lang.startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    synth.cancel();
    synth.speak(u);
  } catch {
    /* no speech in this browser */
  }
}

export async function playAudio(classId: string, id: string) {
  const url = await audioUrl(classId, id);
  if (url) await new Audio(url).play().catch(() => {});
}
