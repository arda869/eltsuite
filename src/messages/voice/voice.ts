import { useEffect, useState, useSyncExternalStore } from 'react';
import { arrayUnion, doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { aiAnswer, aiCallable, askAiYes } from '../../lib/aiYes';
import { db } from '../../lib/firebase';
import { currentOrg } from '../../lib/admin';
import { archiveAdd, dropMedia, hereNow, pieceIds, saveSound, soundUrl, toBase64 } from '../../lib/archive';
import { msgsCol, sendMsg, type Chat, type Msg, type Person } from '../../lib/chat';
import type { Directory } from '../../lib/directory';
import { mediaCol, mediaDoc } from '../../lib/media';
import { serverNow } from '../../lib/serverTime';
import { voiceLine } from '../../../functions/messaging/preview.js';
import { scriptOf, WORDS_NOW } from '../../../functions/messaging/voice-words.js';

// Voice notes in chats. A note is a message with `voice`: its sound (an MP3 every browser plays, kept with the chat in
// pieces), its length and its levels. Our server writes down what is said in it, a moment later and once
// (functions/messaging/voice-notes.js): the page only reads the words.

export type Voice = NonNullable<Msg['voice']>;
export type Said = { state: 'writing' | 'ready' | 'none' | 'off' | 'limit' | 'failed'; at?: number; tries?: number; w?: string[]; t?: number[]; /** Places of the words the service wasn’t sure of. */ u?: number[]; /** A teacher’s misheard words that were put right, by place: what was heard first. */ first?: Record<string, string>; /** In a learner’s note nothing is changed: what an unsure word may have been, by place. */ maybe?: Record<string, string>; /** When it isn’t English. */ lang?: string; made?: number };
const PIECE = 450 * 1024;

/** Whether this person may send voice notes here: their organisation decides, and it is on unless it was turned off. */
export function useMaySpeak(teacher: boolean, dir: Directory) {
  const [off, setOff] = useState(false), org = teacher ? '' : dir.orgId ?? '';
  useEffect(() => {
    setOff(false);
    if (org) return onSnapshot(doc(db, 'orgs', org, 'shown', 'messages'), (s) => setOff(s.data()?.voiceNotes === false), () => {});
  }, [org]);
  return teacher ? currentOrg()?.policy?.voiceNotes !== false : !off;
}

/** The sound, the message and the chat's line go in one write, so there is never one without the others. */
export async function sendVoice(c: Chat, me: Person, v: { blob: Blob; secs: number; levels: number[]; from?: Voice['from'] }, more: Pick<Msg, 'replyTo' | 'fwd'> = {}, late?: (e: unknown) => void) {
  const bytes = new Uint8Array(await v.blob.arrayBuffer()), space = 'chat:' + c.id, media = doc(mediaCol(space)), parts = Math.max(1, Math.ceil(bytes.length / PIECE));
  const secs = Math.round(v.secs * 10) / 10, voice: Voice = { media: media.id, parts, secs, levels: v.levels, ...(v.from ? { from: v.from } : {}) };
  hereNow(space, media.id, v.blob); // it plays from this page at once, also without a connection
  await sendMsg(c, me, { text: voiceLine(secs), content: null, blocks: 0, mentions: [], voice, ...more }, late, (batch, mid) => {
    pieceIds(media.id, { parts }).forEach((p, k) => { const piece = bytes.subarray(k * PIECE, (k + 1) * PIECE); batch.set(mediaDoc(space, p), { part: k, data: toBase64(piece), size: piece.length }); });
    batch.set(media, { kind: 'audio', type: 'audio/mpeg', size: 0, parts, duration: secs, msg: mid, createdAt: serverTimestamp() });
  });
}
/** Before somebody's first voice note: may AI write down what they say? Their answer is kept and not asked for again here,
 *  and the note is sent either way. */
export async function askForWords() { if (aiAnswer() === null && currentOrg()?.policy?.voiceWords !== false) await askAiYes('voice').catch(() => false); }
export const voiceUrl = (chatId: string, v: Voice) => soundUrl('chat:' + chatId, v.media, { kind: 'audio', type: 'audio/mpeg', size: 0, parts: v.parts });
export async function forwardVoice(from: Chat, m: Msg, to: Chat, me: Person, fwd: Msg['fwd']) {
  const blob = await (await fetch(await voiceUrl(from.id, m.voice!))).blob();
  await sendVoice(to, me, { blob, secs: m.voice!.secs, levels: m.voice!.levels, from: { chat: from.id, msg: m.id } }, { fwd });
}

/** A copy in the teacher's My Files: a recording like any other, with its words as the script when they are written down. */
export async function keepVoice(uid: string, chatId: string, m: Msg, who: string) {
  const v = m.voice!, space = 'user:' + uid, blob = await (await fetch(await voiceUrl(chatId, v))).blob();
  const said = (await getDoc(doc(db, 'chats', chatId, 'voice', m.id)).catch(() => null))?.data() as Said | undefined;
  const script = said?.w?.length && said.t?.length === said.w.length * 2 ? scriptOf(said.w, said.t, said.lang) : [];
  const name = `Voice note from ${who}, ${new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  const { mediaId, bytes } = await saveSound(space, blob, { title: name, script, duration: v.secs });
  await archiveAdd(uid, { kind: 'audio', name, folder: '', tags: [], size: Math.round((bytes * 4) / 3), home: { classId: space, mediaId }, script, duration: v.secs, kept: true })
    .catch(async (e) => { await dropMedia(space, mediaId).catch(() => {}); throw e; });
}

export const heardIt = (m: Msg, me: string) => m.by === me || !!m.heard?.includes(me);
export const markHeard = (chatId: string, m: Msg, me: string) => { if (!heardIt(m, me)) void updateDoc(doc(msgsCol(chatId), m.id), { heard: arrayUnion(me) }).catch(() => {}); };

const SLOW = 6 * 60e3; // the server gives up its own claim after this long
/** What was said, as far as it is known. Null while the note itself is still on its way, or while we look. */
export function useSaid(chatId: string, m: Msg): Said | null {
  const [said, setSaid] = useState<Said | null | undefined>(undefined), [, tick] = useState(0);
  useEffect(() => {
    if (m.waiting) return;
    return onSnapshot(doc(db, 'chats', chatId, 'voice', m.id), (s) => setSaid(s.exists() ? (s.data() as Said) : null), () => {});
  }, [chatId, m.id, m.waiting]);
  const open = said === null || said?.state === 'writing';
  useEffect(() => { if (!open) return; const t = window.setInterval(() => tick((n) => n + 1), 20000); return () => window.clearInterval(t); }, [open]);
  const late = open && serverNow() - (said?.at ?? m.at) > SLOW;
  // Older words that nobody finished writing again are still the words.
  const now: Said | null = m.waiting || said === undefined ? null : !open ? said : { ...said, state: !late ? 'writing' : said?.w?.length ? 'ready' : 'failed' };
  const key = chatId + '/' + m.id, older = now?.state === 'ready' && (now.made ?? 1) < WORDS_NOW && (now.tries ?? 0) < TRIES;
  useEffect(() => { if (!older) return; old.add(key); told.forEach((f) => f()); return () => { old.delete(key); told.forEach((f) => f()); }; }, [key, older]);
  return now;
}
export const TRIES = 5; // as the server counts (voice-notes.js)
// The notes on this page whose words were written before notes were heard as well as now: their menu offers to write them again.
const old = new Set<string>(), told = new Set<() => void>(), hear = (f: () => void) => { told.add(f); return () => void told.delete(f); };
export const useOldWords = (chatId: string, msgId: string) => useSyncExternalStore(hear, () => old.has(chatId + '/' + msgId));
/** Written again. What to tell the person when the older words had to stay, or ''. */
export async function writeAgain(chatId: string, msgId: string): Promise<string> {
  try {
    const { state } = (await askAgain(chatId, msgId)).data as { state?: string };
    return state === 'limit' ? 'We can’t write down any more voice notes today. The older words are still here.'
      : state === 'failed' || state === 'off' ? 'We couldn’t write the words again. The older words are still here.' : '';
  } catch (e) { console.error(e); return 'We couldn’t write the words again. Check your connection and try again. The older words are still here.'; }
}
export const askAgain = (chatId: string, msgId: string) => aiCallable('voiceNoteWords', { timeout: 240000 })({ chatId, msgId });
/** What was first heard goes back in the place of a word we put right. */
export const putBack = (chatId: string, msgId: string, place: number) => aiCallable('voiceNoteWords', { timeout: 20000 })({ chatId, msgId, putBack: place });
