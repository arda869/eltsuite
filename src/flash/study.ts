import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { plainOf, type Card, type FlashConfig, type Field } from '../lib/flash';

// Study progress for one person and one set: which cards they know, which they starred and when each
// is due again. Kept in sharedDocs/{set}/study/{uid}, which only that person and the set's owner read,
// and mirrored on the device so studying works offline and before the first save.

export type CardProgress = { box: number; due: number; right: number; wrong: number; seen: number; star?: boolean; last?: number };
export type Progress = Record<string, CardProgress>;
export const BOXES = 5;
// Days until a card in each box is due again (the Leitner system). Box 0 is “still learning”.
const GAP_DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86_400_000;
const blank = (): CardProgress => ({ box: 0, due: 0, right: 0, wrong: 0, seen: 0 });

const localKey = (set: string) => 'll.study.' + set;
function readLocal(set: string): Progress {
  try { return JSON.parse(localStorage.getItem(localKey(set)) || '{}') as Progress; } catch { return {}; }
}
function writeLocal(set: string, p: Progress) {
  try { localStorage.setItem(localKey(set), JSON.stringify(p)); } catch { /* full or private: fine */ }
}

// Where progress is saved. By default with the set (sharedDocs/{set}/study/{uid}); a deck brought
// into a class saves in the class instead (see deck.ts); null keeps it on this device only (a preview).
export type ProgressAt = { path: string[]; extra?: Record<string, unknown> } | null;

export function useProgress(set: string, at?: ProgressAt): { progress: Progress; mark: (id: string, right: boolean, opts?: { strong?: boolean; hard?: boolean }) => void; star: (id: string) => void; reset: (ids?: string[]) => void; opened: (mode?: string) => void } {
  const [progress, setProgress] = useState<Progress>(() => readLocal(set));
  const latest = useRef(progress);
  latest.current = progress;
  const signedIn = auth.currentUser?.uid;
  const uid = at === null ? undefined : signedIn;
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
      setProgress(merged);
      writeLocal(set, merged);
    }, () => { /* no access to save progress: the device copy is used */ });
  }, [set, uid, where]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (patch: Progress) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setProgress(next);
    writeLocal(set, next);
    if (uid) void setDoc(ref(), { ...(at?.extra ?? {}), cards: patch, name: auth.currentUser?.displayName ?? '', updatedAt: Date.now() }, { merge: true }).catch(() => {});
  };
  return {
    progress,
    mark: (id, right, opts) => {
      const p = { ...blank(), ...latest.current[id] };
      const box = opts?.hard ? Math.max(1, p.box) : right ? Math.min(BOXES, p.box + (opts?.strong ? 2 : 1)) : 0;
      const now = Date.now();
      save({ [id]: { ...p, box, due: now + (opts?.hard ? 1 : GAP_DAYS[box]) * DAY, right: p.right + (right ? 1 : 0), wrong: p.wrong + (right ? 0 : 1), seen: p.seen + 1, last: now } });
    },
    star: (id) => { const p = { ...blank(), ...latest.current[id] }; save({ [id]: { ...p, star: !p.star, last: Date.now() } }); },
    // When the learner opened the set, and each way of studying they used: for the teacher's view in a
    // class. Only where progress is kept with a class (the teacher reads deckProgress).
    opened: (mode) => {
      if (!uid || !at) return;
      if (first.current === null) pending.current = { mode };
      else writeOpened(mode);
    },
    reset: (ids) => {
      const now = Date.now();
      const patch: Progress = {};
      for (const id of ids ?? Object.keys(latest.current)) patch[id] = { ...blank(), star: latest.current[id]?.star, last: now };
      save(patch);
    },
  };
}

export const known = (p?: CardProgress) => !!p && p.box >= 2;
export const learning = (p?: CardProgress) => !!p && p.seen > 0 && p.box < 2;
export const due = (p: CardProgress | undefined, now = Date.now()) => !p || p.seen === 0 || p.due <= now;

// ------------------------------------------------------------------ the two sides as text

const TEXTY: Field['type'][] = ['text', 'rich', 'ipa'];
export type Sides = { front: string; back: string; frontPic?: string; backPic?: string; frontAudio?: string; backAudio?: string };
export function sidesOf(cfg: FlashConfig, card: Card): Sides {
  const pick = (ids: string[], type: Field['type'][]) => {
    for (const id of ids) {
      const f = cfg.fields.find((x) => x.id === id);
      if (!f || !type.includes(f.type)) continue;
      const v = card.f[id];
      const t = f.type === 'image' || f.type === 'audio' ? (typeof v === 'string' ? v : '') : plainOf(v ?? null).trim();
      if (t) return t;
    }
    return '';
  };
  return {
    front: pick(cfg.front, TEXTY), back: pick(cfg.back, TEXTY),
    frontPic: pick(cfg.front, ['image']) || undefined, backPic: pick(cfg.back, ['image']) || undefined,
    frontAudio: pick(cfg.front, ['audio']) || undefined, backAudio: pick(cfg.back, ['audio']) || undefined,
  };
}

// ------------------------------------------------------------------ checking a typed answer

export const normalise = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export type Verdict = 'right' | 'close' | 'wrong';
// Any of the answers split by “/”, “;” or “,” counts. A small slip (one letter in five) is “close”:
// it counts as right, and the correct spelling is shown.
export function check(typed: string, answer: string, strict = false): Verdict {
  const t = normalise(typed);
  if (!t) return 'wrong';
  const options = [answer, ...answer.split(/[\/;,]| or /)].map(normalise).filter(Boolean);
  if (options.includes(t)) return 'right';
  if (strict) return 'wrong';
  const near = options.some((o) => o.length > 3 && distance(t, o) <= Math.max(1, Math.floor(o.length / 5)));
  return near ? 'close' : 'wrong';
}

// ------------------------------------------------------------------ questions

export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export type Ask = 'back' | 'front';
export type Question =
  | { kind: 'choice'; card: Card; prompt: Sides; answer: string; options: string[] }
  | { kind: 'written'; card: Card; prompt: Sides; answer: string }
  | { kind: 'truefalse'; card: Card; prompt: Sides; shown: string; answer: string; isTrue: boolean }
  | { kind: 'match'; cards: Card[]; left: { id: string; text: string; pic?: string }[]; right: { id: string; text: string }[] };

// The prompt shows one side; the answer is the other. With ask = 'front', learners answer with the front.
export function promptOf(s: Sides, ask: Ask): Sides { return ask === 'back' ? s : { front: s.back, back: s.front, frontPic: s.backPic, backPic: s.frontPic, frontAudio: s.backAudio, backAudio: s.frontAudio }; }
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
