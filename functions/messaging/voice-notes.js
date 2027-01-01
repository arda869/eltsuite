import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, withCosts } from '../costs/callable.js';
import { generate } from '../ai/provider.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { transcribeWithAny } from '../speech/transcribe.js';
import { saidYes } from '../ai/permission.js';
import { blankWords, patternNow } from '../safety/words.js';
import { withoutAddress } from './preview.js';
import { checkMessage } from './class-check.js';
import { moveMedia, movePictures } from './kept.js';
import { agreed, checkInput, checkInstructions, checkSchema, MOST, placesIn } from './voice-check.js';
import { fromSegments, fromWords, langOf, mp3Seconds, VOICE_A_DAY, VOICE_LONGEST, WORDS_NOW } from './voice-words.js';
import { inChatNow } from '../learning/cover-rules.js';

// The words of a voice note in a chat. A browser only ever sends the sound; the words are written down here, once, and
// kept in chats/{chat}/voice/{message}, which the people in the chat read and nobody writes. `state` says how it went:
//   writing   being written down now (a claim: nobody else starts)
//   ready     w and t, u for the words the service wasn't sure of, lang when it isn't English, and `made`: how they were
//             written down (voice-words.js). While older ones are written again they stay beside `writing`, and come back if it fails.
//             After that the unsure words are looked at once more (voice-check.js). In a teacher's note a misheard word is put
//             right in w, and `first` keeps what was heard; in a learner's, w stays and `maybe` holds the likelier word. Both
//             are by the word's place, so its time is still its own.
//   none      nobody spoke
//   off       the sender's organisation keeps voices from the transcription service, or the sender hasn't agreed to use AI
//   limit     the sender has reached a day's worth
//   failed    it didn't work: anyone in the chat can ask again
// The sound and its words are never logged.

const CLAIM = 6 * 60e3; // a claim older than this was left by a server that stopped
const TRIES = 5;
export const UNDO_WAIT = 75e3; // a deleted message can come back for a minute (UNDO_MS in src/lib/chat.ts)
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

/** The real service: the one chosen for voice notes, or another when it can't answer or has no saved key. */
export async function writeWords(bytes, secs, options = {}) {
  const { chosen = await liveMediaModelFor('voice_note_transcription'), ...more } = options, end = Date.now() + 210_000;
  const ask = (how, within) => transcribeWithAny(bytes, secs, { chosen, ...how, costMetadata: { action: 'voice_note_transcription' }, timeout: Math.min(150_000, within), within, ...more });
  // The language is never forced: a note in Turkish told to be English comes back as words nobody said.
  let said = await ask({ oneVoice: true }, 210_000), lang = langOf(said.language);
  // A short note, or English with a strong accent, can be taken for another language. When the service isn't sure of the
  // language, it listens once more for English, and the words it is surer of stay.
  if (lang && lang !== 'en' && !(said.languageSure >= LANGUAGE_SURE) && end - Date.now() > 30_000) {
    const english = await ask({ language: 'en' }, end - Date.now()).catch(() => null);
    if (english?.words && sureness(english.words) >= sureness(said.words)) { said = english; lang = 'en'; }
  }
  const how = { english: !lang || lang === 'en' }, out = said.words ? fromWords(said.words, secs, how) : fromSegments(said.segments, secs, how);
  return { ...out, ...(how.english || !out.w.length ? {} : { lang }) };
}
const LANGUAGE_SURE = 0.8;
/** How sure the service is of its words, all together: the mean of what it says of each, 0 at most. */
function sureness(words) {
  const all = (words ?? []).filter((x) => (x.type ?? 'word') === 'word' && Number.isFinite(x.logprob));
  return all.length ? all.reduce((n, x) => n + x.logprob, 0) / all.length : -Infinity;
}

/** Writes one note's words down, once. again: somebody pressed Try again, or asked for older words to be written again. */
export async function writeDown(db, chatId, mid, { again = false, write = writeWords, now = Date.now(), ask = askAbout } = {}) {
  const chatRef = db.doc(`chats/${chatId}`), msgRef = chatRef.collection('msgs').doc(mid), ref = chatRef.collection('voice').doc(mid);
  const claimed = await db.runTransaction(async (tx) => {
    const [chat, msg, was] = await tx.getAll(chatRef, msgRef, ref);
    const m = msg.data();
    if (!chat.exists || !m?.voice || m.deleted || !chat.get('members')?.includes(m.by)) return null;
    const state = was.get('state'), tries = Number(was.get('tries') ?? 0);
    const left = state === 'writing' && now - Number(was.get('at')) > CLAIM;
    // Older words, written before notes were heard as well as now. They stay until there are better ones.
    const old = was.get('w')?.length && (was.get('made') ?? 1) < WORDS_NOW ? was.data() : null;
    if (was.exists && !(again && tries < TRIES && (left || state === 'failed' || state === 'limit' || (state === 'ready' && old)))) return null;
    tx.set(ref, { ...old, state: 'writing', at: now, tries: tries + 1 });
    return { chat: chat.data(), msg: m, at: now, old };
  });
  if (!claimed) return (await ref.get()).get('state') ?? 'gone';
  const { chat, msg, old } = claimed;
  let written = 0; // when the words were put there, if they were
  const end = (state, more = {}) => db.runTransaction(async (tx) => {
    const [m, w, c] = await tx.getAll(msgRef, ref, chatRef);
    // Deleted meanwhile, or somebody else took over: these words belong nowhere.
    if (w.get('at') !== claimed.at) return state;
    if (!m.get('voice')) { tx.delete(ref); return 'gone'; }
    // No better words: the older ones are there again. Heard properly and still nothing, so they aren't asked for again.
    if (old && state !== 'ready') { tx.set(ref, { ...old, state: 'ready', tries: more.tries ?? w.get('tries'), ...(state === 'none' ? { made: WORDS_NOW } : {}) }); return state; }
    // Search asks for the words that are newer than what it has, so in one chat these times only go up.
    const at = Math.max(Date.now(), Number(c.get('voiceAt') ?? 0) + 1);
    tx.set(ref, { tries: w.get('tries'), ...more, state, at });
    if (state === 'ready') { tx.update(chatRef, { voiceAt: at }); written = at; }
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
      const first = await db.doc(`chats/${from.chat}/voice/${from.msg}`).get();
      if (first.get('state') === 'ready' && first.get('hash') === hash && (!old || first.get('made') === WORDS_NOW)) return await end('ready', wordsOf(first.data()));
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
    const state = await end(said.w.length ? 'ready' : 'none', { hash, made: WORDS_NOW, ...said, ...(learners && said.w.length ? { w: blankWords(await patternNow(db), said.w) } : {}) });
    // The words are on the page by now. Whatever happens from here, they stay.
    if (state === 'ready' && written && Date.now() - now < 215_000) await checkWords(db, chatId, mid, { chat, msg, written, learners, ask }).catch((e) => console.error('voice_note_check_failed', e?.code ?? e?.reason ?? e?.name ?? 'error'));
    return state;
  } catch (e) {
    console.error('voice_note_words_failed', e?.code ?? e?.name ?? 'error');
    if (use) await db.runTransaction(async (tx) => { const u = await tx.get(use.ref); if (u.get('day') === use.day) tx.update(use.ref, { secs: Math.max(0, Number(u.get('secs')) - use.secs) }); }).catch(() => {});
    return await end('failed').catch(() => 'failed');
  }
}

/** The small model, asked about the unsure words of one note. */
const askAbout = async (input) => (await generate({ apiKey: undefined, schema: checkSchema, name: 'voice_note_check', instructions: checkInstructions, input, maxOutputTokens: 400, timeoutMs: 12_000 })).value;
/** The unsure words of a note that has just been written down, looked at once. Nothing unsure: nothing is asked. */
async function checkWords(db, chatId, mid, { chat, msg, written, learners, ask }) {
  const chatRef = db.doc(`chats/${chatId}`), ref = chatRef.collection('voice').doc(mid), said = (await ref.get()).data(), places = said?.at === written ? placesIn(said.w, said.u, said.lang) : [];
  if (!places.length) return;
  // Only what was written by people who let AI read their words, and their first names.
  const before = (await chatRef.collection('msgs').where('at', '<=', msg.at).orderBy('at', 'desc').limit(MOST.before + 1).get()).docs.filter((d) => d.id !== mid).map((d) => d.data())
    .filter((m) => !m.deleted && !m.voice && typeof m.text === 'string' && m.text.trim() && m.at > Number(chat.hidden?.[msg.by] ?? 0));
  const people = [...new Set([msg.by, ...before.map((m) => m.by), ...chat.members.slice(0, MOST.names)])].filter(okId), yes = new Set();
  await Promise.all(people.map(async (by) => { if (by === msg.by || await wordsAllowed(db, chat, { by, role: chat.roles?.[by] ?? 'teacher' })) yes.add(by); }));
  const names = people.filter((by) => yes.has(by)).slice(0, MOST.names).map((by) => String(chat.names?.[by] ?? '').trim().split(/\s+/)[0]).filter((n) => /^\p{L}{2,}/u.test(n));
  const answer = await ask(checkInput(said.w, places, before.filter((m) => yes.has(m.by)).reverse().map((m) => withoutAddress(m.text)), names));
  let found = agreed(said.w, places, answer, names);
  if (learners) { const pattern = await patternNow(db); found = Object.fromEntries(Object.entries(found).filter(([, x]) => blankWords(pattern, [x])[0] === x)); }
  if (!Object.keys(found).length) return;
  // A forwarded note is somebody else's voice, so it is never put right as if the sender had said it.
  const teacher = msg.role === 'teacher' && !msg.voice.from;
  await db.runTransaction(async (tx) => {
    const [m, x, c] = await tx.getAll(chatRef.collection('msgs').doc(mid), ref, chatRef);
    if (!m.get('voice') || x.get('at') !== written || x.get('state') !== 'ready') return;
    if (!teacher) { tx.update(ref, { maybe: found }); return; }
    const at = Math.max(Date.now(), Number(c.get('voiceAt') ?? 0) + 1), w = x.get('w');
    tx.update(ref, { w: w.map((word, i) => found[i] ?? word), first: Object.fromEntries(Object.keys(found).map((i) => [i, w[i]])), at });
    tx.update(chatRef, { voiceAt: at });
  });
}
/** What was first heard, put back by the person who said it. */
async function putBack(db, chatId, mid, place) {
  const chatRef = db.doc(`chats/${chatId}`), ref = chatRef.collection('voice').doc(mid);
  return db.runTransaction(async (tx) => {
    const [x, c] = await tx.getAll(ref, chatRef), first = { ...x.get('first') }, w = [...(x.get('w') ?? [])], word = first[place];
    if (x.get('state') !== 'ready' || word === undefined || !(place < w.length)) return x.get('state') ?? 'gone';
    delete first[place]; w[place] = word;
    const at = Math.max(Date.now(), Number(c.get('voiceAt') ?? 0) + 1);
    tx.update(ref, { w, first, at }); tx.update(chatRef, { voiceAt: at });
    return 'ready';
  });
}

const wordsOf = (x) => Object.fromEntries(['hash', 'made', 'w', 't', 'u', 'lang', 'first', 'maybe'].filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));

/** The message is gone, or was taken back and stayed so: its sound and words go. */
export async function clearVoice(db, chatId, mid, voice, { wait = UNDO_WAIT, gone = false } = {}) {
  const chat = db.doc(`chats/${chatId}`);
  if (!gone) {
    await new Promise((r) => setTimeout(r, wait));
    if ((await chat.collection('msgs').doc(mid).get()).get('voice')) return false; // Undo
  }
  const sound = await soundOf(chat, mid, voice);
  if (!gone && sound) await moveMedia(db, chatId, mid, sound.refs.map((r) => r.id)); // kept for a report
  const batch = db.batch();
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
  if (!gone) await moveMedia(db, chatId, mid, [att.media, ...Array.from({ length: Math.min(Number(kept.get('parts')) || 0, 40) }, (_, k) => `${att.media}_p${k}`)]); // kept for a report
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
  if (after?.exists && before && JSON.stringify(before.content) !== JSON.stringify(now.content)) await movePictures(db, chatId, msgId, before, now, UNDO_WAIT);
  if (was && !is) await clearVoice(db, chatId, msgId, was, { gone: !after?.exists });
});

export async function tryAgainFor(db, auth, data, run = writeDown) {
  if (!auth?.uid || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  if (!okId(data?.chatId) || !okId(data?.msgId)) throw new HttpsError('invalid-argument', 'Choose a voice note.');
  const [profile, account, chat, msg] = await db.getAll(db.doc(`users/${auth.uid}`), db.doc(`accounts/${auth.uid}`), db.doc(`chats/${data.chatId}`), db.doc(`chats/${data.chatId}/msgs/${data.msgId}`));
  const me = profile.get('role') === 'learner' ? profile.get('learnerId') : auth.uid;
  if (!inChatNow(chat.data(), me) || account.get('suspended') === true) throw new HttpsError('permission-denied', 'You’re not in this chat.');
  if (!msg.get('voice')) throw new HttpsError('not-found', 'This voice note was deleted.');
  if (data.putBack !== undefined) {
    if (!Number.isInteger(data.putBack) || data.putBack < 0) throw new HttpsError('invalid-argument', 'Choose a word.');
    if (msg.get('by') !== me) throw new HttpsError('permission-denied', 'Only the person who sent this voice note can change its words.');
    return { state: await putBack(db, data.chatId, data.msgId, data.putBack) };
  }
  return { state: await counted(db, msg.get('by'), msg.get('role'), chat.get('classId'), () => run(db, data.chatId, data.msgId, { again: true })) };
}
export const voiceNoteWords = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 240, memory: '512MiB' }, (req) => tryAgainFor(getFirestore(), req.auth, req.data));
