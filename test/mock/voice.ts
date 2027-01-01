import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { fromWords, WORDS_NOW } from '../../functions/messaging/voice-words.js';
import { db } from '../../src/lib/firebase';

// What our server does with a voice note (functions/messaging/voice-notes.js), without a service: the words come from
// `mockVoiceSays` and are spread over the note. `mockVoice` in sessionStorage: 'wait' (never finished), 'failed',
// 'limit', 'none', 'off', or how long it takes in milliseconds. `mockVoiceUnsure` is a list of words the service wasn't sure of,
// and `mockVoiceCheck` what the small model answers about them ({ heard: word }): the server's own rules decide what comes of it.
const busy = new Set<string>();
// A time for each word, as a service gives them: here a word takes as long as it is long.
function timed(text: string, start: number, end: number) {
  const words = text.split(/\s+/).filter(Boolean), size = (x: string) => x.length + 1.5, all = words.reduce((n, x) => n + size(x), 0);
  let at = start;
  return words.map((text) => { const from = at; at += ((end - start) * size(text)) / all; return { text, start: from, end: at }; });
}
export async function writeWords(path: string): Promise<string> {
  const [, chat, , mid] = path.split('/'), ref = doc(db, 'chats', chat, 'voice', mid), says = sessionStorage.getItem('mockVoice') ?? '';
  const was = (await getDoc(ref)).data(), old = was?.w ? was : null, tries = Number(was?.tries ?? 0) + 1;
  await setDoc(ref, { ...old, state: 'writing', at: Date.now(), tries });
  // Without the speaker's yes to AI the note is sent all the same, and its sound goes nowhere (functions/messaging/voice-notes.js).
  const by = (await getDoc(doc(db, 'chats', chat, 'msgs', mid))).data()?.by, all = JSON.parse(localStorage.getItem('mockfs') ?? '{}');
  const uid = Object.keys(all).find((k) => k.startsWith('users/') && all[k].learnerId === by)?.slice(6) ?? by;
  const { saidYes } = await import('../../functions/ai/permission.js'), { adminDb } = await import('./quiz-admin');
  if (!(await saidYes(adminDb as never, uid))) { await setDoc(ref, { state: 'off', at: Date.now(), tries }); return 'off'; }
  if (says === 'wait') return 'writing';
  await new Promise((r) => setTimeout(r, Number(says) || 400));
  if (['failed', 'limit', 'none', 'off'].includes(says)) { await setDoc(ref, old ? { ...old, tries } : { state: says, at: Date.now(), tries }); return says; }
  const secs = Number((await getDoc(doc(db, 'chats', chat, 'msgs', mid))).data()?.voice?.secs ?? 1);
  const text = sessionStorage.getItem('mockVoiceSays') ?? 'Hello, this is a voice note.';
  const doubt: string[] = JSON.parse(sessionStorage.getItem('mockVoiceUnsure') ?? '[]');
  const at = Date.now(), said = fromWords(timed(text, 0.05, secs).map((x) => ({ ...x, ...(doubt.includes(bare(x.text)) ? { logprob: -2 } : {}) })), secs);
  await setDoc(ref, { state: 'ready', at, tries, made: WORDS_NOW, ...said });
  await updateDoc(doc(db, 'chats', chat), { voiceAt: at });
  void check(chat, mid, said, at).catch((e) => console.error(e));
  return 'ready';
}
const bare = (x: string) => x.replace(/[^\w'’-]/g, '');
async function check(chat: string, mid: string, { w, u }: { w: string[]; u?: number[] }, at: number) {
  const says: Record<string, string> = JSON.parse(sessionStorage.getItem('mockVoiceCheck') ?? '{}'), { agreed, placesIn } = await import('../../functions/messaging/voice-check.js');
  const places = placesIn(w, u), msg = (await getDoc(doc(db, 'chats', chat, 'msgs', mid))).data(), ref = doc(db, 'chats', chat, 'voice', mid);
  await new Promise((r) => setTimeout(r, 300));
  const found = agreed(w, places, { words: places.map((i) => ({ at: i, word: says[bare(w[i])] ?? '', sure: true })) }, []);
  if (!Object.keys(found).length) return;
  if (msg?.role !== 'teacher' || msg?.voice?.from) return void await updateDoc(ref, { maybe: found });
  await updateDoc(ref, { w: w.map((x, i) => found[i] ?? x), first: Object.fromEntries(Object.keys(found).map((i) => [i, w[Number(i)]])), at: at + 1 });
  await updateDoc(doc(db, 'chats', chat), { voiceAt: at + 1 });
}
export async function putBack(path: string, place: number) {
  const [, chat, , mid] = path.split('/'), ref = doc(db, 'chats', chat, 'voice', mid), x = (await getDoc(ref)).data()!, { [place]: word, ...first } = x.first;
  const at = Date.now(); await updateDoc(ref, { w: x.w.map((v: string, i: number) => (i === place ? word : v)), first, at }); await updateDoc(doc(db, 'chats', chat), { voiceAt: at });
  return 'ready';
}
export const noteSent = (path: string) => { if (busy.has(path)) return; busy.add(path); void writeWords(path).catch((e) => console.error(e)); };
