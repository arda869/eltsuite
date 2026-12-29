import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, withCosts } from '../costs/callable.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { transcribeAudio } from '../speech/transcribe.js';
import { saidYes } from '../ai/permission.js';
import { blankWords, patternNow } from '../safety/words.js';
import { checkMessage } from './class-check.js';
import { fromSegments, fromWords, mp3Seconds, VOICE_A_DAY, VOICE_LONGEST } from './voice-words.js';

// The words of a voice note in a chat. A browser only ever sends the sound; the words are written down here, once, and
// kept in chats/{chat}/voice/{message}, which the people in the chat read and nobody writes. `state` says how it went:
//   writing   being written down now (a claim: nobody else starts)
//   ready     w and t (voice-words.js)
//   none      nobody spoke
//   off       the sender's organisation keeps voices from the transcription service, or the sender hasn't agreed to use AI
//   limit     the sender has reached a day's worth
//   failed    it didn't work: anyone in the chat can ask again
// The sound and its words are never logged.

const CLAIM = 6 * 60e3; // a claim older than this was left by a server that stopped
const TRIES = 5;
export const UNDO_WAIT = 75e3; // a deleted message can come back for a minute (UNDO_MS in src/lib/chat.ts)
const FALLBACK = 'gpt-4o-transcribe-diarize';
const okId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 200 && !x.includes('/') && !/^\.\.?$/.test(x);

/** A sound's own parts, and what is in them. Only the sound that was sent with this very message. */
async function soundOf(chat, mid, voice) {
  if (!okId(voice?.media)) return null;
  const m = await chat.collection('media').doc(voice.media).get();
  const parts = Number(m.get('parts'));
  if (m.get('msg') !== mid || m.get('kind') !== 'audio' || !(parts >= 1 && parts <= 4)) return null;
  const refs = [m.ref, ...Array.from({ length: parts }, (_, k) => chat.collection('media').doc(`${voice.media}_p${k}`))];
  return { refs, bytes: async () => Buffer.concat((await chat.firestore.getAll(...refs.slice(1))).map((p) => Buffer.from(String(p.get('data') ?? ''), 'base64'))) };
}

/** Whether the sender, or a learner's teacher, has agreed to use AI, and their organisation lets words be written down. A learner's is their class's. */
async function wordsAllowed(db, chat, msg) {
  let org = null;
  const who = msg.role === 'learner' ? await db.collection('users').where('learnerId', '==', msg.by).limit(1).get() : null;
  if (!(await saidYes(db, who ? who.docs[0]?.id : msg.by))) return false;
  if (who) {
    const classId = who.docs[0]?.get('classId') ?? chat.classId;
    org = okId(classId) ? (await db.doc(`classes/${classId}`).get()).get('org') : null;
  } else org = (await db.doc(`accounts/${msg.by}`).get()).get('org');
  if (!okId(org)) return true;
  const policy = (await db.doc(`orgs/${org}`).get()).get('policy') ?? {};
  return policy.voiceNotes !== false && policy.voiceWords !== false;
}

/** The real service: the one chosen for voice notes, or the other when it has no saved key. */
export async function writeWords(bytes, secs) {
  let model = await liveMediaModelFor('voice_note_transcription'), key;
  if (model.startsWith('scribe_')) key = await readProviderSecret('elevenlabs').catch(() => { model = FALLBACK; return undefined; });
  const said = await transcribeAudio(key, bytes, secs, { model, allowEmpty: true, language: 'en', costMetadata: { action: 'voice_note_transcription' }, timeout: 150000 });
  return said.words ? fromWords(said.words, secs) : fromSegments(said.segments, secs);
}

/** Writes one note's words down, once. again: somebody pressed Try again. */
export async function writeDown(db, chatId, mid, { again = false, write = writeWords, now = Date.now() } = {}) {
  const chatRef = db.doc(`chats/${chatId}`), msgRef = chatRef.collection('msgs').doc(mid), ref = chatRef.collection('voice').doc(mid);
  const claimed = await db.runTransaction(async (tx) => {
    const [chat, msg, was] = await tx.getAll(chatRef, msgRef, ref);
    const m = msg.data();
    if (!chat.exists || !m?.voice || m.deleted || !chat.get('members')?.includes(m.by)) return null;
    const state = was.get('state'), tries = Number(was.get('tries') ?? 0);
    const left = state === 'writing' && now - Number(was.get('at')) > CLAIM;
    if (was.exists && !(again && tries < TRIES && (left || state === 'failed' || state === 'limit'))) return null;
    tx.set(ref, { state: 'writing', at: now, tries: tries + 1 });
    return { chat: chat.data(), msg: m, at: now };
  });
  if (!claimed) return (await ref.get()).get('state') ?? 'gone';
  const { chat, msg } = claimed;
  const end = (state, more = {}) => db.runTransaction(async (tx) => {
    const [m, w, c] = await tx.getAll(msgRef, ref, chatRef);
    // Deleted meanwhile, or somebody else took over: these words belong nowhere.
    if (w.get('at') !== claimed.at) return state;
    if (!m.get('voice')) { tx.delete(ref); return 'gone'; }
    // Search asks for the words that are newer than what it has, so in one chat these times only go up.
    const at = Math.max(Date.now(), Number(c.get('voiceAt') ?? 0) + 1);
    tx.set(ref, { ...w.data(), ...more, state, at });
    if (state === 'ready') tx.update(chatRef, { voiceAt: at });
    return state;
  });
  let use = null;
  try {
    if (!(await wordsAllowed(db, chat, msg))) return await end('off');
    const sound = await soundOf(chatRef, mid, msg.voice), bytes = await sound?.bytes(), secs = bytes ? mp3Seconds(bytes) : 0;
    if (!secs || secs > VOICE_LONGEST + 10) return await end('failed', { tries: TRIES });
    const hash = createHash('sha256').update(bytes).digest('hex');
    // Forwarded: the very same sound was written down before.
    const from = msg.voice.from;
    if (okId(from?.chat) && okId(from?.msg)) {
      const old = await db.doc(`chats/${from.chat}/voice/${from.msg}`).get();
      if (old.get('state') === 'ready' && old.get('hash') === hash) return await end('ready', { hash, w: old.get('w'), t: old.get('t') });
    }
    // A day's worth for each person. What could not be written down is given back.
    const day = new Date(now).toISOString().slice(0, 10), useRef = db.doc(`voiceNoteUse/${msg.by}`);
    const room = await db.runTransaction(async (tx) => {
      const u = await tx.get(useRef), used = u.get('day') === day ? Number(u.get('secs') ?? 0) : 0;
      if (used + secs > VOICE_A_DAY) return false;
      tx.set(useRef, { day, secs: used + secs });
      return true;
    });
    if (!room) return await end('limit', { tries: 0 });
    use = { ref: useRef, day, secs };
    const said = await write(bytes, secs);
    use = null;
    // In a chat with a learner, a word we don't allow is left out of what is written down. The sound stays as it was sent:
    // somebody can report it.
    const learners = Object.values(chat.roles ?? {}).includes('learner') && chat.members.length > 1;
    return await end(said.w.length ? 'ready' : 'none', { hash, ...said, ...(learners && said.w.length ? { w: blankWords(await patternNow(db), said.w) } : {}) });
  } catch (e) {
    console.error('voice_note_words_failed', e?.code ?? e?.name ?? 'error');
    if (use) await db.runTransaction(async (tx) => { const u = await tx.get(use.ref); if (u.get('day') === use.day) tx.update(use.ref, { secs: Math.max(0, Number(u.get('secs')) - use.secs) }); }).catch(() => {});
    return await end('failed').catch(() => 'failed');
  }
}

/** The message is gone, or was taken back and stayed so: its sound and words go. */
export async function clearVoice(db, chatId, mid, voice, { wait = UNDO_WAIT, gone = false } = {}) {
  const chat = db.doc(`chats/${chatId}`);
  if (!gone) {
    await new Promise((r) => setTimeout(r, wait));
    if ((await chat.collection('msgs').doc(mid).get()).get('voice')) return false; // Undo
  }
  const sound = await soundOf(chat, mid, voice), batch = db.batch();
  for (const r of [...(sound?.refs ?? []), chat.collection('voice').doc(mid)]) batch.delete(r);
  await batch.commit();
  return true;
}

/** A file taken back goes with its message, once it can't come back with Undo. */
export async function clearFile(db, chatId, mid, att, { gone = false, wait = UNDO_WAIT } = {}) {
  if (!okId(att?.media)) return false;
  const chat = db.doc(`chats/${chatId}`);
  if (!gone) {
    await new Promise((r) => setTimeout(r, wait));
    if ((await chat.collection('msgs').doc(mid).get()).data()?.att) return false;
  }
  const kept = await chat.collection('media').doc(att.media).get();
  if (!kept.exists || kept.get('msg') !== mid) return false; // only the file sent with this message
  const batch = db.batch();
  for (let k = 0; k < Math.min(Number(kept.get('parts')) || 0, 40); k++) batch.delete(chat.collection('media').doc(`${att.media}_p${k}`));
  batch.delete(kept.ref);
  await batch.commit();
  return true;
}

// Who pays in the app's AI costs: never a teacher's own AI allowance.
const counted = async (db, by, role, classId, work) => {
  const uid = role === 'learner' ? (await db.collection('users').where('learnerId', '==', by).limit(1).get()).docs[0]?.id ?? by : by;
  return withCosts({ uid, classId: classId ?? '', feature: 'voiceNotes' }, work);
};

export const voiceNoteWritten = onDocumentWritten({ document: 'chats/{chatId}/msgs/{msgId}', region: 'us-central1', maxInstances: 10, timeoutSeconds: 240, memory: '512MiB' }, async (event) => {
  const was = event.data?.before.data()?.voice, after = event.data?.after, is = after?.data()?.voice, { chatId, msgId } = event.params, db = getFirestore();
  const now = after?.data(), before = event.data?.before.data();
  if (now?.role === 'learner' && (!before || now.text !== before.text || JSON.stringify(now.content) !== JSON.stringify(before.content))) await checkMessage(db, chatId, msgId, now);
  if (before?.att && !now?.att) await clearFile(db, chatId, msgId, before.att, { gone: !after?.exists });
  if (is && !was && !event.data.before.exists) await counted(db, after.get('by'), after.get('role'), null, () => writeDown(db, chatId, msgId));
  if (was && !is) await clearVoice(db, chatId, msgId, was, { gone: !after?.exists });
});

export async function tryAgainFor(db, auth, data, run = writeDown) {
  if (!auth?.uid || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  if (!okId(data?.chatId) || !okId(data?.msgId)) throw new HttpsError('invalid-argument', 'Choose a voice note.');
  const [profile, account, chat, msg] = await db.getAll(db.doc(`users/${auth.uid}`), db.doc(`accounts/${auth.uid}`), db.doc(`chats/${data.chatId}`), db.doc(`chats/${data.chatId}/msgs/${data.msgId}`));
  const me = profile.get('role') === 'learner' ? profile.get('learnerId') : auth.uid;
  if (!me || !chat.get('members')?.includes(me) || account.get('suspended') === true) throw new HttpsError('permission-denied', 'You’re not in this chat.');
  if (!msg.get('voice')) throw new HttpsError('not-found', 'This voice note was deleted.');
  return { state: await counted(db, msg.get('by'), msg.get('role'), chat.get('classId'), () => run(db, data.chatId, data.msgId, { again: true })) };
}
export const voiceNoteWords = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 240, memory: '512MiB' }, (req) => tryAgainFor(getFirestore(), req.auth, req.data));
