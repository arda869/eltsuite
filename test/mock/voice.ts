import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { fromSegments } from '../../functions/messaging/voice-words.js';
import { db } from '../../src/lib/firebase';

// What our server does with a voice note (functions/messaging/voice-notes.js), without a service: the words come from
// `mockVoiceSays` and are spread over the note. `mockVoice` in sessionStorage: 'wait' (never finished), 'failed',
// 'limit', 'none', 'off', or how long it takes in milliseconds.
const busy = new Set<string>();
export async function writeWords(path: string): Promise<string> {
  const [, chat, , mid] = path.split('/'), ref = doc(db, 'chats', chat, 'voice', mid), says = sessionStorage.getItem('mockVoice') ?? '';
  const tries = Number((await getDoc(ref)).data()?.tries ?? 0) + 1;
  await setDoc(ref, { state: 'writing', at: Date.now(), tries });
  // Without the speaker's yes to AI the note is sent all the same, and its sound goes nowhere (functions/messaging/voice-notes.js).
  const by = (await getDoc(doc(db, 'chats', chat, 'msgs', mid))).data()?.by, all = JSON.parse(localStorage.getItem('mockfs') ?? '{}');
  const uid = Object.keys(all).find((k) => k.startsWith('users/') && all[k].learnerId === by)?.slice(6) ?? by;
  const { saidYes } = await import('../../functions/ai/permission.js'), { adminDb } = await import('./quiz-admin');
  if (!(await saidYes(adminDb as never, uid))) { await setDoc(ref, { state: 'off', at: Date.now(), tries }); return 'off'; }
  if (says === 'wait') return 'writing';
  await new Promise((r) => setTimeout(r, Number(says) || 400));
  if (['failed', 'limit', 'none', 'off'].includes(says)) { await setDoc(ref, { state: says, at: Date.now(), tries }); return says; }
  const secs = Number((await getDoc(doc(db, 'chats', chat, 'msgs', mid))).data()?.voice?.secs ?? 1);
  const text = sessionStorage.getItem('mockVoiceSays') ?? 'Hello, this is a voice note.';
  const at = Date.now();
  await setDoc(ref, { state: 'ready', at, tries, ...fromSegments([{ text, start: 0.05, end: secs }], secs) });
  await updateDoc(doc(db, 'chats', chat), { voiceAt: at });
  return 'ready';
}
export const noteSent = (path: string) => { if (busy.has(path)) return; busy.add(path); void writeWords(path).catch((e) => console.error(e)); };
