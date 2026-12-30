import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { get, onDisconnect, onValue, ref, remove, runTransaction, set, update } from 'firebase/database';
import { rtdb } from './firebase';
import { answerKeyOf, isLearnerCopy, mergeAnswer, questionOf, type Places, type Saved } from './copies';
import type { Pointed, Selected } from './pointAt';
import type { Response, Responses } from './questions';
import type { MiniPlace } from '../minigames/together';
import type { MiniFinal } from '../minigames/final';

// The copies of a task while it is taught live, in the Realtime Database (database.rules.json, "copies"):
//   copies/{class}/{task}/who/{uid}            which shared copy a learner works in; written by the teacher
//   copies/{class}/{task}/was/{uid}            the shared copy they were in before that one
//   copies/{class}/{task}/c/{copy}/r/{version}/{question}   one answer: { v: JSON, b: who wrote it, t: when }
//   copies/{class}/{task}/c/{copy}/p/{uid}     who is in the copy now, where they are typing, and what they
//                                              are pointing at (h) or have selected (t)
//   copies/{class}/{task}/c/{copy}/done/{version}   the group has checked it; written by the server
//   copies/{class}/{task}/shut                 the lesson is hidden or locked, so no copy takes answers; written by the server
// A learner reads and writes only the copy they are in. {task} is always the main task of its versions.

/** Someone in a copy now. q, i, s: the question, which of its boxes, and the place in the text. */
export type Here = { n: string; a?: string | null; l?: string | null; teacher?: boolean; /** A teacher who plays with the one learner here (playWith.tsx): since when. */ plays?: number | null; v?: string | null; q?: string | null; i?: number | null; s?: number | null };
/** What someone points at (pointAt.ts). n is new each time it is said; c is new each time they click or tap. */
export type Pointing = Pointed & { n: number; c?: number };
/** The words someone has selected; null once they are not. */
export type Selecting = Selected & { n: number };
export type Shown = { h?: Pointing | null; t?: Selecting | null };
export type Say = (what: Shown, version: string) => void;
export type CopyData = { r?: Record<string, Record<string, Saved>>; p?: Record<string, Here>; done?: Record<string, { by: string; at: number }>; /** The leaderboard of each minigame that has one, for the learner whose copy it is; written by the teacher. */ board?: Record<string, MiniPlace[]>; /** The final scores of its minigames; written by the teacher. */ final?: Record<string, MiniFinal> };
export type Me = { uid: string } & Pick<Here, 'n' | 'a' | 'l' | 'teacher' | 'plays'>;

/** Only people who have said who they are. */
const named = (c: CopyData): CopyData => (c.p ? { ...c, p: Object.fromEntries(Object.entries(c.p).filter(([, h]) => !!h?.n)) } : c);

/** What people in a copy point at. It changes many times a second, so it goes past the screens that draw the
 *  task, straight to the layer that shows it (components/Pointing.tsx). */
export type Pointers = { now: () => Record<string, Shown> | null; watch: (f: () => void) => () => void };
type Raw = { p?: Record<string, Here & Shown> } & CopyData;
function pointerStore() {
  let at = '', all: Record<string, Record<string, Shown>> | null = null;
  const watching = new Set<() => void>();
  return {
    /** Takes what people point at out of the copies as they arrive, and gives back the rest. */
    take(path: string, copies: Record<string, Raw>): Record<string, CopyData> {
      const next: Record<string, Record<string, Shown>> = {}, rest: Record<string, CopyData> = {};
      for (const [id, c] of Object.entries(copies)) {
        next[id] = {};
        rest[id] = !c.p ? c : { ...c, p: Object.fromEntries(Object.entries(c.p).map(([uid, { h, t, ...who }]) => { if ((h || t) && who.n) next[id][uid] = { h, t }; return [uid, who]; })) };
      }
      at = path; all = next;
      watching.forEach((f) => f());
      return rest;
    },
    of: (path: string, copyId: string): Pointers => ({ now: () => (all && at === path ? all[copyId] ?? {} : null), watch: (f) => { watching.add(f); return () => { watching.delete(f); }; } }),
  };
}

const base = (classId: string, taskId: string) => `copies/${classId}/${taskId}`;

/** The shared copy this learner works in. undefined: not known yet; null: their own. */
export function useMyPlace(classId: string, taskId: string, uid: string | undefined, on: boolean) {
  const at = on && classId && taskId && uid ? `${base(classId, taskId)}/who/${uid}` : '';
  const [place, setPlace] = useState<{ at: string; id: string | null } | null>(null);
  useEffect(() => {
    if (!at) return;
    // With no word from the database, they work on their own until there is.
    const wait = window.setTimeout(() => setPlace((p) => (p?.at === at ? p : { at, id: null })), 4000);
    const stop = onValue(ref(rtdb, at), (s) => setPlace({ at, id: (s.val() as string | null) ?? null }), () => setPlace({ at, id: null }));
    return () => { window.clearTimeout(wait); stop(); };
  }, [at]);
  return !at ? null : place?.at === at ? place.id : undefined;
}

/** Every copy of one task, for its teachers. */
export function useCopies(classId: string, taskId: string, on: boolean) {
  const at = on && classId && taskId ? `${base(classId, taskId)}/c` : '';
  const [data, setData] = useState<{ at: string; c: Record<string, CopyData> } | null>(null);
  const [points] = useState(pointerStore), last = useRef('');
  useEffect(() => {
    if (!at) return;
    last.current = '';
    return onValue(ref(rtdb, at), (s) => {
      const c = points.take(at, (s.val() as Record<string, Raw> | null) ?? {}), j = JSON.stringify(c);
      if (j === last.current) return; // someone only pointed at something
      last.current = j;
      setData({ at, c: Object.fromEntries(Object.entries(c).map(([id, x]) => [id, named(x)])) });
    }, () => {});
  }, [at, points]);
  return { data: data?.at === at ? data.c : EMPTY, pointers: useCallback((copyId: string) => points.of(at, copyId), [at, points]) };
}
const EMPTY: Record<string, CopyData> = {};

/** One copy, for whoever works in it. */
export function useCopy(classId: string, taskId: string, copyId: string, on = true) {
  const at = on && classId && taskId && copyId ? `${base(classId, taskId)}/c/${copyId}` : '';
  const [data, setData] = useState<{ at: string; c: CopyData } | null>(null);
  const [points] = useState(pointerStore), last = useRef('');
  useEffect(() => {
    if (!at) return;
    last.current = '';
    return onValue(ref(rtdb, at), (s) => {
      const { [copyId]: c } = points.take(at, { [copyId]: (s.val() as Raw | null) ?? {} }), j = JSON.stringify(c);
      if (j === last.current) return; // someone only pointed at something
      last.current = j;
      setData({ at, c: named(c) });
    }, () => {});
  }, [at, copyId, points]);
  return { ready: !!at && data?.at === at, data: data?.at === at ? data.c : null, pointers: useMemo(() => points.of(at, copyId), [at, copyId, points]) };
}

/**
 * Typing in a copy. What this person types shows at once and stays until the database has it, so a slower
 * change from someone else never takes it off the screen; both are then put together (mergeAnswer).
 */
export function useCopyAnswers(o: { classId: string; taskId: string; copyId: string; versionId: string; uid: string; saved: Record<string, Saved> | undefined; /** Whether the copy has loaded. */ ready?: boolean; onFail?: () => void }) {
  const at = o.classId && o.taskId && o.copyId && o.versionId ? `${base(o.classId, o.taskId)}/c/${o.copyId}/r/${o.versionId}` : '';
  const [mine, setMine] = useState<{ at: string; values: Record<string, { v: Response; n: number }> }>({ at, values: {} });
  const local = mine.at === at ? mine.values : NONE;
  const n = useRef(0);
  const shown = useRef<Responses>({});
  const responses = useMemo(() => {
    const out: Responses = {};
    for (const [k, s] of Object.entries(o.saved ?? {})) { try { out[questionOf(k)] = JSON.parse(s.v) as Response; } catch { /* left out */ } }
    for (const [q, x] of Object.entries(local)) out[q] = x.v;
    return out;
  }, [o.saved, local]);
  shown.current = responses;
  const fail = useRef(o.onFail);
  fail.current = o.onFail;
  // What is written in a shared copy is kept on this device until the copy has it: a closed lesson takes no answers, and
  // the page may go while there is no connection. It is put into the copy when that opens again. On their own, the lesson
  // keeps a learner's answers itself.
  const turns = useRef<Record<string, number>>({});
  const keptAt = at && !isLearnerCopy(o.copyId) ? `ll.copyDraft:${o.uid}:${at}` : '';
  const write = useCallback((q: string, next: Response, was?: { from: unknown }) => {
    if (!at) return;
    const from = (was ? was.from : shown.current[q]) as Response, turn = ++n.current;
    shown.current = { ...shown.current, [q]: next };
    setMine((m) => ({ at, values: { ...(m.at === at ? m.values : {}), [q]: { v: next, n: turn } } }));
    turns.current[q] = turn;
    if (keptAt) keepWord(keptAt, q, { from, v: next, t: Date.now() });
    const settle = () => setMine((m) => {
      if (m.at !== at || m.values[q]?.n !== turn) return m;
      const { [q]: _gone, ...rest } = m.values; // eslint-disable-line @typescript-eslint/no-unused-vars
      return { at, values: rest };
    });
    runTransaction(ref(rtdb, `${at}/${answerKeyOf(q)}`), (cur: Saved | null) => {
      let theirs: unknown;
      try { theirs = cur ? JSON.parse(cur.v) : undefined; } catch { theirs = undefined; }
      return { v: JSON.stringify(mergeAnswer(from, next, theirs) ?? null), b: o.uid, t: Date.now() };
    }).then(() => { settle(); if (keptAt && turns.current[q] === turn) keepWord(keptAt, q, null); }, () => { settle(); fail.current?.(); });
  }, [at, keptAt, o.uid]);
  const ready = !!keptAt && o.ready !== false;
  useEffect(() => {
    if (ready) for (const [q, w] of Object.entries(keptWords(keptAt))) write(q, w.v, { from: w.from });
  }, [ready, keptAt, write]);
  return { responses, write, settled: !Object.keys(local).length };
}
const NONE: Record<string, { v: Response; n: number }> = {};
type KeptWord = { from?: unknown; v: Response; t: number };
const KEPT_MS = 14 * 24 * 3600_000;
function keptWords(key: string): Record<string, KeptWord> {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, KeptWord>).filter(([, w]) => Date.now() - w.t < KEPT_MS)); } catch { return {}; }
}
function keepWord(key: string, q: string, w: KeptWord | null) {
  try {
    const all = keptWords(key), first = all[q];
    if (!w && !first) return;
    delete all[q];
    // Tried again and refused again: it is still against what the copy had the first time.
    if (w) all[q] = first ? { ...w, from: first.from, t: first.t } : w;
    if (Object.keys(all).length) localStorage.setItem(key, JSON.stringify(all)); else localStorage.removeItem(key);
  } catch { /* Nothing can be kept on this device. */ }
}

/** Says this person is in the copy, where they are typing and what they point at, until they leave it. */
export function useBeHere(classId: string, taskId: string, copyId: string, me: Me | null, on: boolean) {
  const at = on && classId && taskId && copyId && me?.uid ? `${base(classId, taskId)}/c/${copyId}/p/${me.uid}` : '';
  const plays = useRef<number | null>(null);
  plays.current = me?.plays ?? null;
  const who = JSON.stringify(me ? { n: me.n, a: me.a ?? null, l: me.l ?? null, ...(me.teacher ? { teacher: true } : {}) } : null);
  useEffect(() => {
    if (!at) return;
    const r = ref(rtdb, at);
    const say = () => void set(r, { ...JSON.parse(who), ...(plays.current ? { plays: plays.current } : {}) }).catch(() => {});
    // After a lost connection the database has taken this person out: they say they are here again.
    const stop = onValue(ref(rtdb, '.info/connected'), (s) => { if (s.val()) { void onDisconnect(r).remove().catch(() => {}); say(); } });
    return () => { stop(); void onDisconnect(r).cancel().catch(() => {}); void remove(r).catch(() => {}); };
  }, [at, who]);
  const since = me?.plays ?? null, saidPlays = useRef<{ at: string; n: number | null }>({ at: '', n: null });
  useEffect(() => {
    // Said with the rest when they come in; after that, only when it changes.
    const was = saidPlays.current; saidPlays.current = { at, n: since };
    if (at && was.at === at && was.n !== since) void update(ref(rtdb, at), { plays: since }).catch(() => {});
  }, [at, since]);
  const last = useRef(''), timer = useRef<number>(), now = useRef('');
  // A move said just after leaving must not bring back a person who has gone.
  useEffect(() => { now.current = at; last.current = ''; return () => { now.current = ''; window.clearTimeout(timer.current); }; }, [at]);
  const move = useCallback((c: Pick<Here, 'v' | 'q' | 'i' | 's'> | null) => {
    if (!at || now.current !== at) return;
    const next = { v: c?.v ?? null, q: c?.q ?? null, i: c?.i ?? null, s: c?.s ?? null }, j = JSON.stringify(next);
    if (j === last.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { last.current = j; void update(ref(rtdb, at), next).catch(() => {}); }, 90);
  }, [at]);
  // The version goes with it, so what is pointed at in one version is never looked for in another.
  const point = useCallback<Say>((what, v) => {
    if (at && now.current === at) void update(ref(rtdb, at), what.h || what.t ? { ...what, v } : what).catch(() => {});
  }, [at]);
  return { move, point };
}

/** The teacher's screen says which shared copy each learner is in, for every task of the lesson. `left`: the copies
 *  they leave now, so the server still knows whose work it was (functions/learning/shared-copy.js). */
export async function savePlaces(classId: string, places: Places, left: Places = {}) {
  const patch: Record<string, unknown> = Object.fromEntries(Object.entries(places).map(([taskId, who]) => [`${taskId}/who`, Object.keys(who).length ? who : null]));
  for (const [taskId, who] of Object.entries(left)) for (const [uid, place] of Object.entries(who)) patch[`${taskId}/was/${uid}`] = place;
  if (Object.keys(patch).length) await update(ref(rtdb, `copies/${classId}`), patch);
}
/** Empties a copy for a new start. */
export const clearCopy = (classId: string, taskId: string, copyId: string) =>
  update(ref(rtdb, `${base(classId, taskId)}/c/${copyId}`), { r: null, done: null, board: null, final: null });
/** Gives each learner the leaderboard of the task's minigames, in their own copy, or takes it away. */
export const saveBoards = (classId: string, taskId: string, boards: Record<string, Record<string, MiniPlace[]> | null>) =>
  update(ref(rtdb, `${base(classId, taskId)}/c`), Object.fromEntries(Object.entries(boards).map(([copyId, b]) => [`${copyId}/board`, b])));
/** Gives every copy the final scores of a minigame, or takes them away. */
export const saveFinals = (classId: string, taskId: string, gameId: string, finals: Record<string, MiniFinal | null>) =>
  update(ref(rtdb, `${base(classId, taskId)}/c`), Object.fromEntries(Object.entries(finals).map(([copyId, f]) => [`${copyId}/final/${gameId}`, f])));

/** The answers in the shared copy this learner was in, or nothing. A copy the group checked is kept by the server, with its score. */
export async function sharedAnswers(classId: string, taskId: string, versionId: string, uid: string): Promise<Record<string, Saved> | null> {
  const place = (await get(ref(rtdb, `${base(classId, taskId)}/who/${uid}`))).val() as string | null;
  if (!place) return null;
  // One read of the whole copy: that is what the rules let its people read.
  const copy = (await get(ref(rtdb, `${base(classId, taskId)}/c/${place}`))).val() as CopyData | null;
  return copy?.done?.[versionId] ? null : copy?.r?.[versionId] ?? null;
}
