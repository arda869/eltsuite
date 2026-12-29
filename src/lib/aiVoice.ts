import { claimSound, releaseSound } from './oneSound';
import { useEffect, useRef } from 'react';
import { itemKey, PIECE, pieces, sayItem, type SayItem, type ToSay } from '../../functions/speech/say-text.js';

// The one voice of ELT Suite: every word, sentence and paragraph the app says aloud is asked for here. It is an AI
// voice on our server (functions/speech/spoken-words.js), which says a word once, checks it and keeps it for everyone.
// The device's own voice is never used: when a sound can't be had, the page says so and can be asked again.
//
//   prepare([{ text: 'ship', against: ['sheep'] }]);     // ahead: as the teacher writes, as a learner opens a task
//   await say({ text: 'ship', against: ['sheep'] });     // 'said', 'stopped' or 'failed', once it has been said
//   stopSaying();
//
// A teacher's or a learner's own recording always comes first: whoever has one plays it and never asks here.
// In a downloaded file the sounds are inside it (src/offline/voices.ts) and nothing is fetched.

export type { ToSay } from '../../functions/speech/say-text.js';
export type Said = 'said' | 'stopped' | 'failed';
type Why = 'wrong' | 'unavailable' | 'limit' | 'ask' | 'off';
type Got = { bytes: Uint8Array } | { why: Why };

export const NO_SOUND = 'We couldn’t get the sound. Try again.';
export const TODAY = 'You’ve reached today’s limit for new sounds. Try again tomorrow.';
export const NOT_AGREED = 'The AI voice says your words, so you need to agree to AI first. You can do that in Settings.';
const whyNot = (why: Why) => (why === 'limit' ? TODAY : why === 'off' ? 'AI is off here, so we can’t say these words.' : why === 'ask' ? NOT_AGREED : NO_SOUND);

// ------------------------------------------------------------------ getting them
const LOOK = 60, MAKE = 3, AT_ONCE = 3, KEEP = 500, PATIENCE = 40_000;
const had = new Map<string, Uint8Array>();
type Row = { item: SayItem; make: boolean; step: 'look' | 'missing' | 'make' | 'asked'; got: Promise<Got>; give: (g: Got) => void };
const rows = new Map<string, Row>();
let looking = 0, asking = 0, line: string[] = [], game = '';
/** A player with a game's own link asks through it: the server gives out that game's words. '' for everybody else. */
export const askThrough = (code: string) => { game = code; };
/** Read aloud in a Collab document says what the people in it wrote, so a learner is asked about AI there too. */
let own = false;
export const sayingOwn = (on: boolean) => { own = on; };

type Reply = { sounds: { sound?: string; why?: Why; later?: boolean }[]; limit?: boolean };
// Fetched when the first sound is wanted, so what only names a word (the games' rules, the tests) needs no server.
const fetchSounds = async (action: 'look' | 'make', items: SayItem[]) => {
  const [{ getFunctions, httpsCallable }, { app }] = await Promise.all([import('firebase/functions'), import('./firebase')]);
  return (await httpsCallable<object, Reply>(getFunctions(app, 'us-central1'), 'spokenWords', { timeout: 110_000 })({ action, items, ...(own ? { own } : {}), ...(game ? { code: game } : {}) })).data;
};
const bytesOf = (text: string) => { const raw = atob(text), out = new Uint8Array(raw.length); for (let n = 0; n < raw.length; n++) out[n] = raw.charCodeAt(n); return out; };

function settle(key: string, got: Got) {
  const row = rows.get(key);
  rows.delete(key);
  if ('bytes' in got) { had.set(key, got.bytes); if (had.size > KEEP) had.delete(had.keys().next().value!); }
  row?.give(got);
}
function look() {
  looking = 0;
  const all = [...rows].filter(([, r]) => r.step === 'look');
  for (let at = 0; at < all.length; at += LOOK) {
    const some = all.slice(at, at + LOOK);
    for (const [, r] of some) r.step = 'asked';
    void fetchSounds('look', some.map(([, r]) => r.item)).then(({ sounds }) => {
      some.forEach(([key, r], n) => {
        const s = sounds[n];
        if (s?.sound) return settle(key, { bytes: bytesOf(s.sound) });
        if (s?.later) { r.step = 'look'; looking ||= window.setTimeout(look, 20); return; }
        r.step = r.make ? 'make' : 'missing';
        if (r.make) line.push(key);
      });
      next();
    }, () => { for (const [key] of some) settle(key, { why: 'unavailable' }); });
  }
}
function next(most = MAKE) {
  while (asking < AT_ONCE && line.length) {
    const some = line.splice(0, most).filter((k) => rows.get(k)?.step === 'make').map((k) => [k, rows.get(k)!] as const);
    if (!some.length) continue;
    for (const [, r] of some) r.step = 'asked';
    asking++;
    void fetchSounds('make', some.map(([, r]) => r.item))
      .then(({ sounds }) => some.forEach(([key], n) => settle(key, sounds[n]?.sound ? { bytes: bytesOf(sounds[n].sound!) } : { why: sounds[n]?.why ?? 'unavailable' })), () => { for (const [key] of some) settle(key, { why: 'unavailable' }); })
      .finally(() => { asking--; next(); });
  }
}
/** now: somebody has pressed Listen. It goes to the front, on its own, and is made if it isn't there. */
function get(item: SayItem, { make = true, now = false } = {}): Promise<Got> {
  const key = itemKey(item), ready = had.get(key);
  if (ready) return Promise.resolve({ bytes: ready });
  let row = rows.get(key);
  if (!row) {
    let give!: Row['give'];
    const got = new Promise<Got>((done) => { give = done; });
    row = { item, make, step: 'look', got, give };
    rows.set(key, row);
    // A paragraph isn't kept, so there is nothing to look for.
    if (now || item.passing) { row.step = 'make'; if (now) line.unshift(key); else line.push(key); next(); }
    else looking ||= window.setTimeout(look, 20);
  } else if (make) {
    row.make = true;
    if (row.step === 'missing' || (now && row.step === 'look')) row.step = 'make';
    if (row.step === 'make') { line = line.filter((k) => k !== key); if (now) line.unshift(key); else line.push(key); next(); }
  }
  // Pressed while others wait to be made: one more is asked at once, so it doesn't wait behind them.
  if (now && row.step === 'make') { const was = asking; asking = Math.min(asking, AT_ONCE - 1); const free = was - asking; next(1); asking += free; }
  return row.got;
}

/** What is really asked for: one sound, or the pieces of a longer text. Empty when there is nothing to say. */
export function itemsOf(what: ToSay): SayItem[] {
  const one = sayItem(what);
  return one ? [one] : pieces(what.text ?? '', PIECE).map((text) => sayItem({ ...what, text })).filter((x): x is SayItem => !!x);
}
export const canSay = (what: ToSay | null | undefined) => !!what && itemsOf(what).length > 0;
export const keyOf = (what: ToSay) => itemsOf(what).map(itemKey).join('\n');

declare global { interface Window { /** In a downloaded file: the address of a sound that is inside it, or ''. */ __eltVoice?: (key: string) => string } }
const inFile = () => (typeof window === 'undefined' ? undefined : window.__eltVoice);

/** The sound of something, as an MP3. A longer text's pieces are put one after another. */
export async function soundFor(what: ToSay, how: { make?: boolean; now?: boolean } = {}): Promise<Got> {
  const items = itemsOf(what), file = inFile();
  if (!items.length) return { why: 'wrong' };
  if (file) {
    // A file has one accent for its flashcards, whichever the learner chose in the app.
    const at = ['', 'en-GB', 'en-US', 'en-AU'].map((accent) => file(keyOf(accent ? { ...what, accent } : what))).find(Boolean);
    return at ? { bytes: new Uint8Array(await (await fetch(at)).arrayBuffer()) } : { why: 'unavailable' };
  }
  const all = await Promise.all(items.map((i) => get(i, how))), bad = all.find((g): g is { why: Why } => 'why' in g);
  if (bad) return bad;
  const parts = all.map((g) => (g as { bytes: Uint8Array }).bytes), out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return { bytes: out };
}

/** How long after the last key a teacher's words are fetched. */
export const WRITING = 2500;
/** Fetches what will be listened to, so that Listen plays at once. It holds nothing up and says nothing when it can't.
 *  make: false looks only for what is already there: for words that may never be pressed. */
export function prepare(list: readonly (ToSay | null | undefined)[], { make = true } = {}) {
  if (inFile()) return;
  for (const what of list) if (what) for (const item of itemsOf(what)) void get(item, { make });
}
/** The same for what is on the page: at once as it opens, and after a change once the writing stops for a moment, so half
 *  a word is never made. wait: a moment before the first ones too, where they are only just being written. */
export function usePrepare(list: readonly (ToSay | null | undefined)[], { wait = 0, make = true, on = true } = {}) {
  const key = on ? JSON.stringify(list.filter(canSay)) : '', opened = useRef(false);
  useEffect(() => {
    if (!key || key === '[]') return;
    const t = window.setTimeout(() => prepare(JSON.parse(key), { make }), opened.current ? Math.max(wait, WRITING) : wait);
    opened.current = true;
    return () => window.clearTimeout(t);
  }, [key, wait, make]);
}

// ------------------------------------------------------------------ saying them
// One player for the whole page, so two things are never said at once. Browsers let a page make a sound only after a
// press: this one is started, silent, in the press itself, and what was asked for plays in it when it arrives.
const WHO = {};
const HUSH = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQIAAAAAAA==';
let player: HTMLAudioElement | null = null, unlocked = false, turn = 0, end: (() => void) | null = null;
function ready() {
  player ??= new Audio();
  if (!unlocked) { player.src = HUSH; void player.play().then(() => { unlocked = true; }, () => { /* not in a press */ }); }
  return player;
}
/** In a press that will say something a little later, so the browser lets it. */
export const wakeVoice = () => { if (typeof Audio !== 'undefined') ready(); };
/** Plays an address, instead of anything still being said. */
export async function playUrl(url: string, rate = 1, mine = ++turn): Promise<Said> {
  if (mine === turn) { end?.(); end = null; }
  const p = ready();
  p.pause();
  return new Promise<Said>((done) => {
    const over = (how: Said) => { if (end !== stop) return; end = null; releaseSound(WHO); p.onended = p.onerror = null; done(how); }, stop = () => { p.pause(); over('stopped'); };
    end = stop;
    claimSound(WHO, stop);
    p.onended = () => over('said'); p.onerror = () => over('failed');
    p.src = url; p.playbackRate = p.defaultPlaybackRate = rate;
    p.play().then(() => { unlocked = true; }, (e) => { if ((e as Error)?.name !== 'AbortError') over('failed'); });
  });
}
let last: { why: Why } | null = null;
/** Says it, instead of anything still being said. start: it has arrived and begins now. */
export async function say(what: ToSay, { rate = 1, start }: { rate?: number; start?: () => void } = {}): Promise<Said> {
  const mine = ++turn;
  end?.(); end = null; last = null;
  if (typeof Audio === 'undefined') return 'failed';
  ready();
  const find = () => Promise.race([soundFor(what, { now: true }), new Promise<Got>((r) => window.setTimeout(() => r({ why: 'unavailable' }), PATIENCE))]).catch((): Got => ({ why: 'unavailable' }));
  let got = await find();
  if (mine !== turn) return 'stopped';
  // Their own words, and they haven't agreed to AI: asked now, because they pressed Listen. Sounds fetched ahead never ask.
  if ('why' in got && got.why === 'ask' && await import('./aiYes').then((m) => m.askAiYes())) { ready(); got = await find(); }
  if (mine !== turn) return 'stopped';
  if ('why' in got) { last = got; return 'failed'; }
  start?.();
  const url = URL.createObjectURL(new Blob([got.bytes], { type: 'audio/mpeg' }));
  try { return await playUrl(url, rate, mine); } finally { URL.revokeObjectURL(url); }
}
export function stopSaying() { turn++; end?.(); end = null; }
/** What to tell the person after something wasn't said. */
export const saidWhy = () => whyNot(last?.why ?? 'unavailable');
