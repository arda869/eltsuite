import { useEffect, useRef, useState } from 'react';
import { deleteField, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { plainOf, type Card, type FlashConfig, type Field } from '../lib/flash';
import { normalise } from './scoring';
import { applyAttempt, blank, type Attempt, type Progress } from './evidence';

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
  star: (id: string) => void;
  reset: (ids?: string[]) => void;
  opened: (mode?: string) => void;
};

export function useProgress(set: string, at?: ProgressAt, scope: ProgressScope = 'own'): Study {
  const signedIn = auth.currentUser?.uid;
  const who = scopeOf(scope, signedIn);
  const [progress, setProgress] = useState<Progress>(() => readLocal(set, who));
  const latest = useRef(progress);
  // Another person, set or scope on the same screen starts from their own record.
  const [shownFor, setShownFor] = useState(`${set}::${who}`);
  if (shownFor !== `${set}::${who}`) {
    const p = readLocal(set, who);
    setShownFor(`${set}::${who}`);
    setProgress(p);
    latest.current = p;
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
  useEffect(() => {
    first.current = null;
    if (!uid) return;
    return onSnapshot(ref(), (s) => {
      if (first.current === null) {
        first.current = Number(s.data()?.firstAt ?? 0);
        const waiting = pending.current;
        pending.current = null;
        if (waiting) writeOpened(waiting.mode);
      }
      const remote = (s.data()?.cards ?? {}) as Progress;
      // The newer record of each card wins, so a device that studied offline keeps its answers.
      const merged: Progress = { ...remote };
      for (const [id, p] of Object.entries(latest.current)) if (!merged[id] || (p.last ?? 0) > (merged[id].last ?? 0)) merged[id] = p;
      latest.current = merged;
      setProgress(merged);
      writeLocal(set, who, merged);
    }, () => { /* no access to save progress: the device copy is used */ });
  }, [set, uid, where, who]); // eslint-disable-line react-hooks/exhaustive-deps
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
    record: (a) => save(clean({ [a.card]: applyAttempt(latest.current[a.card], a) })),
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
        remote[id] = { ...patch[id], ev: deleteField(), log: deleteField(), was: deleteField() };
      }
      save(patch, remote);
    },
  };
}

// Due in Review: the cards answered before whose time has come (review.ts says which come first).
export const due = (p: { seen: number; due: number } | undefined, now = Date.now()) => !p || p.seen === 0 || p.due <= now;

// ------------------------------------------------------------------ the two sides as text

const TEXTY: Field['type'][] = ['text', 'rich', 'ipa'];
// frontField and backField say which field gave the text, so its accepted alternatives can be found.
export type Sides = { front: string; back: string; frontPic?: string; backPic?: string; frontAudio?: string; backAudio?: string; frontField?: string; backField?: string };
export function sidesOf(cfg: FlashConfig, card: Card): Sides {
  const find = (ids: string[], type: Field['type'][]): [string, string] => {
    for (const id of ids) {
      const f = cfg.fields.find((x) => x.id === id);
      if (!f || !type.includes(f.type)) continue;
      const v = card.f[id];
      const t = f.type === 'image' || f.type === 'audio' ? (typeof v === 'string' ? v : '') : plainOf(v ?? null).trim();
      if (t) return [t, id];
    }
    return ['', ''];
  };
  const pick = (ids: string[], type: Field['type'][]) => find(ids, type)[0];
  const [front, frontField] = find(cfg.front, TEXTY), [back, backField] = find(cfg.back, TEXTY);
  return {
    front, back, frontField: frontField || undefined, backField: backField || undefined,
    frontPic: pick(cfg.front, ['image']) || undefined, backPic: pick(cfg.back, ['image']) || undefined,
    frontAudio: pick(cfg.front, ['audio']) || undefined, backAudio: pick(cfg.back, ['audio']) || undefined,
  };
}

// ------------------------------------------------------------------ checking a typed answer

// The rules live in scoring.ts, apart from the screens.
export { check, normalise, ruleFor, type Verdict } from './scoring';

// ------------------------------------------------------------------ questions

export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export type Ask = 'back' | 'front';
export type Question =
  | { kind: 'choice'; card: Card; prompt: Sides; answer: string; options: string[] }
  | { kind: 'written'; card: Card; prompt: Sides; answer: string }
  | { kind: 'truefalse'; card: Card; prompt: Sides; shown: string; answer: string; isTrue: boolean }
  | { kind: 'match'; cards: Card[]; left: { id: string; text: string; pic?: string }[]; right: { id: string; text: string }[] };

// The prompt shows one side; the answer is the other. With ask = 'front', learners answer with the front.
export function promptOf(s: Sides, ask: Ask): Sides { return ask === 'back' ? s : { front: s.back, back: s.front, frontPic: s.backPic, backPic: s.frontPic, frontAudio: s.backAudio, backAudio: s.frontAudio, frontField: s.backField, backField: s.frontField }; }
export function choices(cfg: FlashConfig, card: Card, pool: Card[], ask: Ask, n = 4): string[] {
  const answer = promptOf(sidesOf(cfg, card), ask).back;
  const others = shuffle(pool.filter((c) => c.id !== card.id).map((c) => promptOf(sidesOf(cfg, c), ask).back).filter((t) => t && normalise(t) !== normalise(answer)));
  const unique = [...new Map(others.map((t) => [normalise(t), t])).values()].slice(0, n - 1);
  return shuffle([answer, ...unique]);
}

export function makeTest(cfg: FlashConfig, cards: Card[], opts: { count: number; kinds: Question['kind'][]; ask: Ask }): Question[] {
  const usable = cards.filter((c) => { const s = promptOf(sidesOf(cfg, c), opts.ask); return (s.front || s.frontPic || s.frontAudio) && s.back; });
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

let voices: SpeechSynthesisVoice[] = [];
if (typeof speechSynthesis !== 'undefined') { voices = speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => { voices = speechSynthesis.getVoices(); }); }
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
export type Accent = 'en-GB' | 'en-US' | 'en-AU';
export function speak(text: string, accent: Accent = 'en-GB', rate = 1) {
  if (!canSpeak() || !text.trim()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = accent;
  u.rate = rate;
  const v = voices.find((x) => x.lang === accent) ?? voices.find((x) => x.lang.startsWith('en'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
export function play(textOrAudio: { text?: string; audio?: string }, accent: Accent, rate = 1) {
  if (textOrAudio.audio) { const a = new Audio(textOrAudio.audio); a.playbackRate = rate; void a.play().catch(() => speak(textOrAudio.text ?? '', accent, rate)); return; }
  speak(textOrAudio.text ?? '', accent, rate);
}
