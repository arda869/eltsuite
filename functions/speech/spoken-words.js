// The AI voice for words, sentences and documents. A word is said once, checked, and kept for everyone, so the next
// person who needs it hears it at once and it costs nothing more.
//
// spokenWords/{hash}      the sound (MP3) and when it was made, nothing else: the key is a hash, so nobody can read
//                         from it what is said, who asked or where it is used.
// spokenWordWork/{hash}   a word being made now, or one that couldn't be, so ten learners who press together make one.
// spokenWordUse/{uid}     how many new ones somebody has asked for today.
// Only this file reads or writes them (firestore.rules lets no browser in).
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { HttpsError } from 'firebase-functions/v2/https';
import { aiWaits } from '../ai/permission.js';
import { heardRight } from './heard-right.js';
import { itemKey, sayItem, waysToSay } from './say-text.js';
import { trimTake } from './talk.js';
import { wav } from '../ai/media-contract.js';

/** Change this when the way a voice is told to speak changes: everything is made afresh, a word at a time, as it is needed. */
const VERSION = 1;
export const MOST_LOOK = 60, MOST_MAKE = 4;
/** New sounds a person can have made in a day, and letters read aloud that aren't kept. What is already made is free. */
export const DAILY = { teacher: { made: 800, letters: 60000 }, learner: { made: 150, letters: 15000 } };
const REPLY_BYTES = 6_000_000;   // of sound in one answer
const WORKING = 100_000;         // one word: longer than two tries take
const REST = 6 * 3600_000;       // before a word that failed its check is tried again
const RATE = 24000;

export const soundId = item => createHash('sha256').update(`${VERSION}|${itemKey(item)}`).digest('hex');
const ACCENT = { 'en-GB': 'British English, a standard southern British accent', 'en-US': 'American English, a general American accent', 'en-AU': 'Australian English, a general Australian accent' };

// ------------------------------------------------------------------ the voices
// Each of the three voices, and the one that tries again when its take fails the check.
const VOICES = {
  google: [['google:Kore', 'google:Erinome'], ['google:Charon', 'google:Iapetus'], ['google:Leda', 'google:Aoede']],
  openai: [['marin', 'coral'], ['cedar', 'ash'], ['sage', 'alloy']],
};
const NATIVE = { 'en-GB': /british|english \(uk\)/i, 'en-US': /american/i, 'en-AU': /australian/i };
export const providerOf = model => (model.startsWith('gemini-') ? 'google' : model.startsWith('eleven_') ? 'elevenlabs' : 'openai');
/** When the chosen voice can't be had, these are asked in turn, with whatever keys are set up. Last, the one made to talk with people. */
export const CHAIN = ['gemini-3.8-flash-tts', 'eleven_multilingual_v2', 'gpt-audio-1.5', 'gpt-realtime-2.1-mini'];
async function voiceFor(model, item, again, deps) {
  const provider = providerOf(model);
  if (provider !== 'elevenlabs') return VOICES[provider][item.voice][again];
  // These voices take no directions, so they can't be told which “read” is meant, or which half of a pair matters.
  if (item.way || item.sentence) return null;
  const mine = (await deps.elevenVoices(model)).filter(v => NATIVE[item.accent].test(v.nativeAccent ?? '')).map(v => v.id).sort();
  return mine.length ? mine[(item.voice + again * 3) % mine.length] : null;
}

// ------------------------------------------------------------------ the sound
/** Whether a take can be what was asked for, before anybody listens to it: long enough, not too long, and not silent. */
export function soundsRight(pcm, item) {
  const seconds = pcm.length / 2 / RATE, n = item.text.length, step = RATE / 50, quiet = [];
  if (seconds < Math.max(0.12, n / 45) || seconds > 2.2 + n / 5 + (item.text.match(/…/g)?.length ?? 0) * 1.5) return false;
  let peak = 0;
  for (let k = 0; (k + 1) * step * 2 <= pcm.length; k++) { let most = 0; for (let i = 0; i < step; i += 2) most = Math.max(most, Math.abs(pcm.readInt16LE((k * step + i) * 2))); quiet.push(most); peak = Math.max(peak, most); }
  if (peak < 900) return false;
  let run = 0, longest = 0;
  for (const v of quiet) { run = v < Math.max(120, peak * 0.012) ? run + 1 : 0; longest = Math.max(longest, run); }
  return longest / 50 <= (n <= 20 ? 0.9 : 2.5);
}
/** Every sound equally loud, with a little quiet at each end so a player that wakes up slowly doesn't cut the first letter. */
export function levelled(pcm) {
  let sum = 0, count = 0, peak = 1;
  for (let i = 0; i + 1 < pcm.length; i += 2) { const v = Math.abs(pcm.readInt16LE(i)); peak = Math.max(peak, v); if (v > 200) { sum += v * v; count++; } }
  const gain = Math.min(8, 31000 / peak, 4600 / Math.max(1, Math.sqrt(sum / Math.max(1, count)))), lead = Math.round(RATE * 0.1) * 2, out = Buffer.alloc(lead + pcm.length + Math.round(RATE * 0.16) * 2);
  for (let i = 0; i + 1 < pcm.length; i += 2) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm.readInt16LE(i) * gain))), lead + i);
  return out;
}
/** Plain MP3 frames and nothing round them, so the pieces of a longer text can be put one after another. */
export async function toMp3(pcm) {
  const { default: ffmpeg } = await import('ffmpeg-static');
  return new Promise((resolve, reject) => {
    const child = execFile(ffmpeg, ['-v', 'error', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '48k', '-reservoir', '0', '-write_xing', '0', '-id3v2_version', '0', '-write_id3v1', '0', '-f', 'mp3', 'pipe:1'], { encoding: 'buffer', maxBuffer: 4_000_000, timeout: 30_000 }, (error, out) => (error || !out.length ? reject(Error('The sound could not be packed.')) : resolve(out)));
    child.stdin.on('error', () => {}); child.stdin.end(pcm);
  });
}

// ------------------------------------------------------------------ making one
// A provider that has no key, no money or no answer isn't asked again for a while by this server.
const down = new Map();
const DOWN = { access: 600_000, credentials: 600_000, billing: 600_000, model_access: 600_000, rate_limit: 15_000, timeout: 20_000, connection: 20_000, provider: 20_000 };
export const forgetDown = () => down.clear();
const unavailable = () => Object.assign(Error('We couldn’t get an AI voice. Try again.'), { why: 'unavailable' });
const wrong = () => Object.assign(Error('We couldn’t make the right recording. Try again.'), { why: 'wrong' });

/** The take that says it, as PCM. Two tries that are heard and wrong are enough; a provider that can't answer isn't a try. */
export async function sayIt(item, deps, now = Date.now) {
  const chosen = await deps.model(), models = [...new Set([chosen, ...CHAIN])], ways = item.way !== undefined ? waysToSay(item.text)[item.way] : null;
  const exact = { ...(ways ? { like: ways.like, ipa: item.accent === 'en-US' ? ways.us : ways.uk } : item.sentence ? { like: `the way it is said in “${item.sentence}”` } : {}), ...(item.against ? { against: item.against } : {}), ...(item.passing ? { part: true } : {}) };
  let tried = 0;
  for (const model of models) {
    const provider = providerOf(model);
    for (; tried < 2;) {
      if ((down.get(provider) ?? 0) > now()) break;
      let take;
      try {
        const voice = await voiceFor(model, item, tried, deps);
        if (!voice) break;
        take = await deps.speak(model, { text: item.text, voice, accent: ACCENT[item.accent], direction: '', exact });
      } catch (error) {
        // Our own spending safeguard, or our own records too busy to write: nobody else is asked instead.
        if (error?.code === 'resource-exhausted' || typeof error?.code === 'number') throw unavailable();
        const why = error?.code === 'voice-credit-exhausted' ? 'billing' : error?.reason, rest = DOWN[why] ?? (error?.reason ? 0 : 20_000);
        if (rest) down.set(provider, now() + rest);
        break;
      }
      const pcm = trimTake(Buffer.from(take.pcm, 'base64'));
      const fine = take.rate === RATE && soundsRight(pcm, item) && (item.passing || heardRight(item, await deps.hear(wav(Buffer.concat([Buffer.alloc(RATE), pcm, Buffer.alloc(RATE)])), pcm.length / 2 / RATE + 1)));
      if (fine) return pcm;
      tried++;
    }
    if (tried >= 2) throw wrong();
  }
  throw tried ? wrong() : unavailable();
}

const sleep = ms => new Promise(done => setTimeout(done, ms));
const busy = () => new HttpsError('resource-exhausted', 'You’ve reached today’s limit for new sounds. You can still hear sounds we’ve already made.');

/** Counts what is about to be made. Returns how to give it back when nothing could be. */
async function count(db, uid, role, made, letters, now) {
  const ref = db.doc(`spokenWordUse/${uid}`), day = new Date(now).toISOString().slice(0, 10), most = DAILY[role];
  const change = sign => db.runTransaction(async tx => {
    const s = await tx.get(ref), same = s.get('day') === day, was = { made: same ? s.get('made') ?? 0 : 0, letters: same ? s.get('letters') ?? 0 : 0 };
    if (sign > 0 && (was.made + made > most.made || was.letters + letters > most.letters)) throw busy();
    tx.set(ref, { day, made: Math.max(0, was.made + sign * made), letters: Math.max(0, was.letters + sign * letters) });
  });
  await change(1);
  return () => change(-1).catch(() => {});
}

/** One sound, made now unless it is there already or somebody else is making it: {data} or {why}. */
export async function makeOne(db, who, item, deps, now = Date.now) {
  if (item.passing) {
    const back = await count(db, who.uid, who.role, 0, item.text.length, now());
    try { return { data: await deps.pack(levelled(await sayIt(item, deps, now))) }; } catch (error) { if (error instanceof HttpsError) throw error; if (!error.why) deps.log?.(error); await back(); return { why: error.why ?? 'unavailable' }; }
  }
  const id = soundId(item), kept = db.doc(`spokenWords/${id}`), work = db.doc(`spokenWordWork/${id}`);
  const here = async () => { const s = await kept.get(); return s.exists ? { data: Buffer.from(s.get('data')) } : null; };
  for (const until = now() + 60_000; ;) {
    const ready = await here();
    if (ready) return ready;
    const turn = await db.runTransaction(async tx => {
      const s = await tx.get(work);
      if ((s.get('restUntil') ?? 0) > now()) return 'rest';
      if ((s.get('until') ?? 0) > now()) return 'wait';
      tx.set(work, { until: now() + WORKING });
      return 'mine';
    });
    if (turn === 'rest') return { why: 'wrong' };
    if (turn === 'mine') break;
    if (now() > until) return { why: 'unavailable' };
    await (deps.sleep ?? sleep)(900);
  }
  let back;
  try {
    // Made by somebody else a moment before it was our turn.
    const ready = await here();
    if (ready) { await work.delete(); return ready; }
    back = await count(db, who.uid, who.role, 1, 0, now());
    const data = await deps.pack(levelled(await sayIt(item, deps, now)));
    await kept.set({ data, at: now() });
    await work.delete();
    return { data };
  } catch (error) {
    if (error?.why === 'wrong') { await work.set({ restUntil: now() + REST }); return { why: 'wrong' }; }
    await work.delete().catch(() => {});
    if (error instanceof HttpsError) throw error;
    await back?.();
    if (!error.why) deps.log?.(error);
    return { why: 'unavailable' };
  }
}

/** The sounds that are already made. Never makes one, so it needs no limit. */
export async function lookFor(db, items) {
  const rows = items.length ? await db.getAll(...items.map(i => db.doc(`spokenWords/${i && !i.passing ? soundId(i) : 'none'}`))) : [];
  let bytes = 0;
  return rows.map(s => {
    if (!s.exists) return {};
    const data = Buffer.from(s.get('data'));
    return (bytes += data.length) > REPLY_BYTES ? { later: true } : { sound: data.toString('base64') };
  });
}

/** who: {uid, role, may} · may: only these words can be made (a game's own link). */
export async function spokenWordsService(db, who, data, deps, now = Date.now) {
  const list = Array.isArray(data?.items) ? data.items : [], making = data?.action === 'make';
  if (!making && data?.action !== 'look') throw new HttpsError('invalid-argument', 'Choose what to hear.');
  if (!list.length || list.length > (making ? MOST_MAKE : MOST_LOOK)) throw new HttpsError('invalid-argument', 'Ask for fewer words at once.');
  const items = list.map(sayItem), allowed = item => !who.may || who.may.has(itemKey(item));
  if (!making) return { sounds: await lookFor(db, items.map(i => (i && allowed(i) ? i : null))) };
  if (who.role === 'guest') return { sounds: (await lookFor(db, items)).map(s => (s.sound ? s : { why: 'unavailable' })) };
  // A teacher's words, or a learner's own (data.own), are sent to an AI company only when that person has agreed. What was
  // made before is theirs to hear all the same. A game's link and a learner hearing their teacher's words aren't asked.
  if (!who.may && (who.role === 'teacher' || data.own === true)) {
    const waits = await aiWaits(db, who.uid);
    if (waits) return { sounds: (await lookFor(db, items)).map(s => (s.sound ? s : { why: waits === 'off' || waits === 'teacher' ? 'off' : 'ask' })) };
  }
  let full = false;
  const sounds = await Promise.all(items.map(async item => {
    if (!item || !allowed(item) || (item.passing && who.may)) return { why: 'wrong' };
    try { const got = await makeOne(db, who, item, deps, now); return got.data ? { sound: got.data.toString('base64') } : got; }
    catch (error) { if (error?.code !== 'resource-exhausted') throw error; full = true; return { why: 'limit' }; }
  }));
  return { sounds, ...(full ? { limit: true } : {}) };
}
