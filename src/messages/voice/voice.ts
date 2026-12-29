import { useEffect, useState } from 'react';
import { arrayUnion, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { aiAnswer, aiCallable, askAiYes } from '../../lib/aiYes';
import { db } from '../../lib/firebase';
import { currentOrg } from '../../lib/admin';
import { hereNow, pieceIds, soundUrl, toBase64 } from '../../lib/archive';
import { msgsCol, sendMsg, type Chat, type Msg, type Person } from '../../lib/chat';
import type { Directory } from '../../lib/directory';
import { mediaCol, mediaDoc } from '../../lib/media';
import { serverNow } from '../../lib/serverTime';
import { voiceLine } from '../../../functions/messaging/preview.js';

// Voice notes in chats. A note is a message with `voice`: its sound (an MP3 every browser plays, kept with the chat in
// pieces), its length and its levels. Our server writes down what is said in it, a moment later and once
// (functions/messaging/voice-notes.js): the page only reads the words.

export type Voice = NonNullable<Msg['voice']>;
export type Said = { state: 'writing' | 'ready' | 'none' | 'off' | 'limit' | 'failed'; at?: number; tries?: number; w?: string[]; t?: number[] };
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
  if (m.waiting || said === undefined) return null;
  if (!open) return said;
  return { ...said, state: serverNow() - (said?.at ?? m.at) > SLOW ? 'failed' : 'writing' };
}
export const askAgain = (chatId: string, msgId: string) => aiCallable('voiceNoteWords', { timeout: 240000 })({ chatId, msgId });
