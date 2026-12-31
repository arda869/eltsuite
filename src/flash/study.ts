import { useEffect, useRef, useState } from 'react';
import { deleteField, doc, increment, onSnapshot, setDoc } from 'firebase/firestore';
import { canSay, playUrl, say, type Said, type ToSay } from '../lib/aiVoice';
import { auth, db } from '../lib/firebase';
import type { Card, FlashConfig } from '../lib/flash';
import { askable, promptOf, sidesOf, targetFirst, type Ask, type Sides } from './sides';
import { normalise } from './scoring';
import { applyAttempt, blank, type Attempt, type CardProgress, type Progress } from './evidence';
import { mergeTest, practised, withTest, type TestScore } from './classReport';

// Study progress for one person and one set: every answer as an attempt (evidence.ts), which cards
// they starred and when each comes back in Review. Kept in sharedDocs/{set}/study/{uid}, which only
// that person and the set's owner read, or with a class (deck.ts), and mirrored on the device so
// studying works offline and before the first save.

export { BOXES, earlier, known, learning, saidKnown, statusOf, strengthOf, summarise, type CardProgress, type Progress, type Summary } from './evidence';

// Whose progress this is. own: the signed-in person's (saved where `at` says). group: a pair or group
// sharing one device: kept on that device only, apart from the signed-in learner's own record.
// preview: a teacher trying the cards: kept in memory only, and gone when the screen closes.
export type ProgressScope = 'own' | 'group' | 'preview';

// The device copy is kept apart for each person, so on a shared computer one learner's answers never
// show as another's. Progress saved before that had one copy for the set: only progress with no
// account takes it over, as a signed-in person's own record is the saved one.
const legacyKey = (set: string) => 'll.study.' + set;
export function scopeOf(scope: ProgressScope, uid?: string): string | null {
  if (scope === 'preview') return null;
  return scope === 'group' ? `g:${uid ?? 'anon'}` : uid ? `u:${uid}` : 'd:anon';
}
function readLocal(set: string, who: string | null): Progress {
  if (!who) return {};
  try {
    const v = localStorage.getItem(`${legacyKey(set)}::${who}`);
    if (v) return JSON.parse(v) as Progress;
    return who === 'd:anon' ? (JSON.parse(localStorage.getItem(legacyKey(set)) || '{}') as Progress) : {};
  } catch { return {}; }
}
function writeLocal(set: string, who: string | null, p: Progress) {
  if (!who) return;
  try { localStorage.setItem(`${legacyKey(set)}::${who}`, JSON.stringify(p)); } catch { /* full or private: fine */ }
}
// The Test scores kept for a person on a set, beside their cards on the device.
function readTest(set: string, who: string | null): TestScore | null {
  if (!who) return null;
  try { return JSON.parse(localStorage.getItem(`${legacyKey(set)}::${who}::test`) || 'null') as TestScore | null; } catch { return null; }
}
function writeTest(set: string, who: string | null, t: TestScore | null) {
  if (!who) return;
  try { if (t) localStorage.setItem(`${legacyKey(set)}::${who}::test`, JSON.stringify(t)); else localStorage.removeItem(`${legacyKey(set)}::${who}::test`); } catch { /* full or private: fine */ }
}
// Firestore keeps no empty values.
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// Where progress is saved. By default with the set (sharedDocs/{set}/study/{uid}); a deck brought
// into a class saves in the class instead (see deck.ts); null keeps it on this device only.
export type ProgressAt = { path: string[]; extra?: Record<string, unknown> } | null;

export type Study = {
  progress: Progress;
  // Who the device copy belongs to (scopeOf), or null in a preview.
  who: string | null;
  // Add one answer, or change it: an attempt recorded again with the same id replaces it.
  record: (a: Attempt) => void;
  /** The last answer taken back: the card as it was before it. */
  putBack: (id: string, was: CardProgress | undefined) => void;
  star: (id: string) => void;
  reset: (ids?: string[]) => void;
  opened: (mode?: string) => void;
  // The Test scores kept: the best one that counted and the latest. In a class a Test score can be
  // what counts as done (classReport.ts).
  test: TestScore | null;
  // A finished test: its score as a percentage, how many cards it asked about, and how many the set has.
  scored: (pct: number, asked: number, cards: number) => void;
  // A tap or a key while studying. Practice time is the gaps between them, saved with a class.
  active: () => void;
  // Studying stopped (the way was closed, or the screen was hidden): save the time so far.
  rest: () => void;
};

export function useProgress(set: string, at?: ProgressAt, scope: ProgressScope = 'own'): Study {
  const signedIn = auth.currentUser?.uid;
  const who = scopeOf(scope, signedIn);
  const [progress, setProgress] = useState<Progress>(() => readLocal(set, who));
  const latest = useRef(progress);
  // Another person, set or scope on the same screen starts from their own record.
  const [shownFor, setShownFor] = useState(`${set}::${who}`);
  const [test, setTest] = useState<TestScore | null>(() => readTest(set, who));
  const testNow = useRef(test);
  if (shownFor !== `${set}::${who}`) {
    const p = readLocal(set, who);
    setShownFor(`${set}::${who}`);
    setProgress(p);
    latest.current = p;
    testNow.current = readTest(set, who);
    setTest(testNow.current);
  } else latest.current = progress;
  const uid = scope === 'own' && at !== null ? signedIn : undefined;
  const path = at ? at.path : ['sharedDocs', set, 'study', uid ?? ''];
  const where = path.join('/');
  const ref = () => doc(db, where);
  // firstAt is kept from the saved record, so it waits for the first read before an opening is written.
  const first = useRef<number | null>(null);
  const pending = useRef<{ mode?: string } | null>(null);
  const writeOpened = (mode?: string) => {
    if (!uid || !at) return;
    const now = Date.now();
    const firstAt = first.current || now;
    first.current = firstAt;
    void setDoc(ref(), { ...(at.extra ?? {}), name: auth.currentUser?.displayName ?? '', firstAt, lastAt: now, ...(mode ? { modes: { [mode]: now } } : {}) }, { merge: true }).catch(() => {});
  };
  // Whether the device copy has been compared with the saved record since it was opened.
  const synced = useRef(false);
  useEffect(() => {
    first.current = null;
    synced.current = false;
    if (!uid) return;
    // Metadata changes too, so the first answer from the server (not the device's cache) is seen
    // even when it brings no change: that is when answers kept only on this device are sent.
    return onSnapshot(ref(), { includeMetadataChanges: true }, (s) => {
      if (first.current === null) {
        first.current = Number(s.data()?.firstAt ?? 0);
        const waiting = pending.current;
        pending.current = null;
        if (waiting) writeOpened(waiting.mode);
      }
      const remote = (s.data()?.cards ?? {}) as Progress;
      // The newer record of each card wins, so a device that studied offline keeps its answers.
      const merged: Progress = { ...remote };
      const ahead: Progress = {};
      for (const [id, p] of Object.entries(latest.current)) if (!merged[id] || (p.last ?? 0) > (merged[id].last ?? 0)) merged[id] = ahead[id] = p;
      latest.current = merged;
      setProgress(merged);
      writeLocal(set, who, merged);
      // The best Test score of this device and the saved record, and the later test.
      const saved = (s.data()?.test ?? null) as TestScore | null;
      const scores = mergeTest(testNow.current, saved);
      if (JSON.stringify(scores) !== JSON.stringify(testNow.current)) { testNow.current = scores; setTest(scores); writeTest(set, who, scores); }
      // Answers this device kept while its saves didn't arrive (it was offline and the tab was
      // closed, for example) go to the saved record once it is back, so the teacher sees them too.
      if (!synced.current && !s.metadata?.fromCache) {
        synced.current = true;
        const late = Object.keys(ahead).length > 0, test = scores && JSON.stringify(scores) !== JSON.stringify(saved);
        if (late || test) void setDoc(ref(), { ...(at?.extra ?? {}), ...(late ? { cards: clean(ahead) } : {}), ...(test ? { test: scores } : {}), name: auth.currentUser?.displayName ?? '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
      }
    }, () => { /* no access to save progress: the device copy is used */ });
  }, [set, uid, where, who]); // eslint-disable-line react-hooks/exhaustive-deps
  // Practice time: the gaps between one tap or key and the next (classReport.ts), sent in small
  // parts and added to the saved time, so two devices or two tabs never overwrite each other.
  const clock = useRef({ last: 0, unsent: 0 });
  const sendTime = () => {
    const ms = Math.round(clock.current.unsent);
    if (!uid || !at || ms < 1000) return;
    clock.current.unsent = 0;
    void setDoc(ref(), { ...(at.extra ?? {}), time: increment(ms) }, { merge: true }).catch(() => { clock.current.unsent += ms; });
  };
  const tick = () => {
    const now = Date.now();
    if (clock.current.last) clock.current.unsent += practised(clock.current.last, now);
    clock.current.last = now;
  };
  // Time not sent yet goes when the person, set or place changes, and when the screen closes.
  useEffect(() => () => { tick(); clock.current.last = 0; sendTime(); }, [set, uid, where]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (patch: Progress, remote: Record<string, unknown> = patch) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setProgress(next);
    writeLocal(set, who, next);
    if (uid) void setDoc(ref(), { ...(at?.extra ?? {}), cards: remote, name: auth.currentUser?.displayName ?? '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
  };
  return {
    progress,
    who,
    test,
    scored: (pct, asked, cards) => {
      const next = withTest(testNow.current, pct, asked, cards);
      testNow.current = next;
      setTest(next);
      writeTest(set, who, next);
      if (uid) void setDoc(ref(), { ...(at?.extra ?? {}), test: next, name: auth.currentUser?.displayName ?? '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
    },
    active: () => { tick(); if (clock.current.unsent >= 20_000) sendTime(); },
    rest: () => { tick(); clock.current.last = 0; sendTime(); },
    record: (a) => save(clean({ [a.card]: applyAttempt(latest.current[a.card], a) })),
    putBack: (id, was) => {
      const now = latest.current[id], p = clean({ ...blank(), ...was, star: !!now?.star, last: Date.now() });
      // What the answer added is taken out of the saved record too, where a save only adds.
      const gone = (from: object | undefined, to: object | undefined) => Object.fromEntries(Object.keys(from ?? {}).filter((k) => !(k in (to ?? {}))).map((k) => [k, deleteField()]));
      save({ [id]: p }, { [id]: { ...p, ...gone(now, p), ...(p.ev ? { ev: { ...p.ev, ...gone(now?.ev, p.ev) } } : {}) } });
    },
    star: (id) => { const p = { ...blank(), ...latest.current[id] }; save(clean({ [id]: { ...p, star: !p.star, last: Date.now() } })); },
    // When the learner opened the set, and each way of studying they used: for the teacher's view in a
    // class. Only where progress is kept with a class (the teacher reads deckProgress).
    opened: (mode) => {
      if (!uid || !at) return;
      if (first.current === null) pending.current = { mode };
      else writeOpened(mode);
    },
    // Starting again clears the answers too, in the saved record as well as on the device.
    reset: (ids) => {
      const now = Date.now();
      const patch: Progress = {}, remote: Record<string, unknown> = {};
      for (const id of ids ?? Object.keys(latest.current)) {
        patch[id] = { ...blank(), star: !!latest.current[id]?.star, last: now };
        remote[id] = { ...patch[id], ev: deleteField(), log: deleteField(), was: deleteField(), up: deleteField() };
      }
      save(patch, remote);
      // Starting again with the whole set clears the Test scores too.
      if (!ids || ids.length >= Object.keys(latest.current).length) {
        testNow.current = null;
        setTest(null);
        writeTest(set, who, null);
        if (uid) void setDoc(ref(), { ...(at?.extra ?? {}), test: deleteField() }, { merge: true }).catch(() => {});
      }
    },
  };
}

// Which cards are due in Review is decided in one place: reviewPlan in review.ts.

// ------------------------------------------------------------------ the two sides

// What each side shows and asks for is decided in sides.ts, apart from the screens.
export { listenOf, listening, previewOf, promptOf, revealed, rolesOf, showsFront, sidesOf, targetFirst, withGap, type Ask, type Cue, type Listen, type Sides } from './sides';

// ------------------------------------------------------------------ checking a typed answer

// The rules live in scoring.ts, apart from the screens.
export { check, normalise, ruleFor, type Verdict } from './scoring';

// ------------------------------------------------------------------ questions

export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export type Question =
  | { kind: 'choice'; card: Card; prompt: Sides; answer: string; options: string[] }
  | { kind: 'written'; card: Card; prompt: Sides; answer: string }
  | { kind: 'truefalse'; card: Card; prompt: Sides; shown: string; answer: string; isTrue: boolean }
  | { kind: 'match'; cards: Card[]; left: { id: string; text: string; pic?: string }[]; right: { id: string; text: string }[] };

export function choices(cfg: FlashConfig, card: Card, pool: Card[], ask: Ask, n = 4): string[] {
  const answer = promptOf(sidesOf(cfg, card), ask).back;
  const others = shuffle(pool.filter((c) => c.id !== card.id).map((c) => promptOf(sidesOf(cfg, c), ask).back).filter((t) => t && normalise(t) !== normalise(answer)));
  const unique = [...new Map(others.map((t) => [normalise(t), t])).values()].slice(0, n - 1);
  return shuffle([answer, ...unique]);
}

export function makeTest(cfg: FlashConfig, cards: Card[], opts: { count: number; kinds: Question['kind'][]; ask: Ask }): Question[] {
  const usable = askable(cfg, cards, opts.ask);
  const picked = shuffle(usable).slice(0, Math.min(opts.count, usable.length));
  const kinds = opts.kinds.filter((k) => k !== 'match');
  const out: Question[] = [];
  const matchOn = opts.kinds.includes('match') && picked.length >= 4;
  const forMatch = matchOn ? picked.slice(0, Math.min(6, Math.max(4, Math.round(picked.length / (kinds.length + 1))))) : [];
  const rest = picked.slice(forMatch.length);
  rest.forEach((card, i) => {
    const kind = kinds.length ? kinds[i % kinds.length] : 'written';
    const prompt = promptOf(sidesOf(cfg, card), opts.ask);
    if (kind === 'choice') out.push({ kind, card, prompt, answer: prompt.back, options: choices(cfg, card, usable, opts.ask) });
    else if (kind === 'truefalse') {
      const isTrue = Math.random() < 0.5 || usable.length < 2;
      const other = shuffle(usable.filter((c) => c.id !== card.id))[0];
      const shown = isTrue || !other ? prompt.back : promptOf(sidesOf(cfg, other), opts.ask).back;
      out.push({ kind, card, prompt, shown, answer: prompt.back, isTrue: normalise(shown) === normalise(prompt.back) });
    } else out.push({ kind: 'written', card, prompt, answer: prompt.back });
  });
  const ordered = shuffle(out).sort((a, b) => ['truefalse', 'choice', 'written'].indexOf(a.kind) - ['truefalse', 'choice', 'written'].indexOf(b.kind));
  if (forMatch.length) {
    const left = forMatch.map((c) => { const s = promptOf(sidesOf(cfg, c), opts.ask); return { id: c.id, text: s.front, pic: s.frontPic }; });
    const right = shuffle(forMatch.map((c) => ({ id: c.id, text: promptOf(sidesOf(cfg, c), opts.ask).back })));
    ordered.push({ kind: 'match', cards: forMatch, left, right });
  }
  return ordered;
}

// ------------------------------------------------------------------ reading aloud

// A card's own recording is always played first. The rest is said by the AI voice (src/lib/aiVoice.ts).
export type Accent = 'en-GB' | 'en-US' | 'en-AU';
/** What the AI voice says for one side. The card's IPA and word class show which pronunciation is meant. */
export const saysOn = (s: Sides, side: 'front' | 'back', accent: Accent = 'en-GB'): ToSay => ({ text: s[side], ipa: s[side === 'front' ? 'frontIpa' : 'backIpa'], accent, ...(s.pos ? { pos: s.pos } : {}) });
// The back is often a translation. An English voice can't read one in other letters, so nobody waits for it.
const readable = (text: string) => !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text);
/** Whether a side can be heard: a recording, or words in English letters. */
export const canHearSide = (s: Sides, side: 'front' | 'back') => !!s[side === 'front' ? 'frontAudio' : 'backAudio'] || (readable(s[side]) && canSay(saysOn(s, side)));
/** Reads a side aloud by itself, as the learner asked for in Study options. It says nothing when there is no sound. */
export async function readSide(s: Sides, side: 'front' | 'back', accent: Accent): Promise<Said> {
  const own = side === 'front' ? s.frontAudio : s.backAudio, what = saysOn(s, side, accent);
  if (own && (await playUrl(own)) !== 'failed') return 'said';
  return canHearSide(s, side) ? say(what) : 'failed';
}
/** The words of these cards with no recording of their own: what is fetched before anybody presses Listen. */
export const saidOn = (cfg: FlashConfig, cards: Card[], accent: Accent): ToSay[] => cards.map((c) => targetFirst(cfg, sidesOf(cfg, c))).filter((s) => !s.frontAudio && s.front).map((s) => saysOn(s, 'front', accent));
/** Everything these cards say on either side: what a downloaded file has in it. */
export const saidEitherSide = (cfg: FlashConfig, cards: Card[]): ToSay[] => cards.flatMap((c) => { const s = targetFirst(cfg, sidesOf(cfg, c)); return (['front', 'back'] as const).filter((side) => !s[side === 'front' ? 'frontAudio' : 'backAudio'] && canHearSide(s, side)).map((side) => saysOn(s, side)); });
