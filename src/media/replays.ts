import { useContext, useEffect, useState } from 'react';
import { doc, increment, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { learnerMayPlay } from '../lib/liveAudio';
import { Replays } from '../lib/replayed';
import type { Engine } from './engine';
import { KeepPlays } from './HearAlike';
import { heardEnough } from './plays';

// What a class played again (classes/{id}/replays): totals only. One record for a recording in a task, with how many
// learners played it and how many heard each two seconds of it again. It has no names, no times and nothing about who
// added to it. That a learner is counted once is remembered on their own device. Never in an exam.

/** v: a recording that was replaced is counted anew. */
export const replaysRef = (classId: string, taskId: string, place: string, v: number) => doc(db, 'classes', classId, 'replays', `${taskId}_${place}_${v}`);
export type ReplaysDoc = { all: number; n?: Record<string, number> };

const MANY = 80, AT_ONCE = 8; // the rules look at each cell that is added, eight in one write
type Done = Record<string, number[]>; // the recordings this person was counted for, and the cells
const shelf = () => { const uid = auth.currentUser?.uid; return uid ? `ll.replays.${uid}` : ''; };
const read = (): Done => { try { return (JSON.parse(localStorage.getItem(shelf()) ?? '{}') as Done) ?? {}; } catch { return {}; } };
const keep = (id: string, cells: number[]) => {
  const { [id]: _was, ...all } = read(), next = { ...all, [id]: cells };
  try { localStorage.setItem(shelf(), JSON.stringify(Object.fromEntries(Object.entries(next).slice(-MANY)))); return true; } catch { return false; }
};

type Where = { classId: string; itemId: string; taskId: string; place: string; v: number };
class Counting {
  private waiting = new Set<number>();
  private timer = 0;
  readonly replays: Replays;
  constructor(private w: Where, long: () => number, from: () => number) { this.replays = new Replays(() => heardEnough(long()), from); }
  private get id() { return `${this.w.classId}/${this.w.taskId}_${this.w.place}_${this.w.v}`; }
  hear = (t: number) => {
    // What the teacher plays for the class says nothing about a learner.
    if (!learnerMayPlay()) return this.replays.skip();
    const { played, cells } = this.replays.hear(t);
    cells.forEach((k) => this.waiting.add(k));
    if (played || (cells.length && read()[this.id])) { window.clearTimeout(this.timer); this.timer = window.setTimeout(this.send, 3000); }
  };
  send = () => {
    window.clearTimeout(this.timer);
    const { w } = this, done = read()[this.id], base = { itemId: w.itemId, taskId: w.taskId, media: w.place, v: w.v }, ref = replaysRef(w.classId, w.taskId, w.place, w.v);
    // Without a place to remember it, nothing is counted: it would be counted again each time.
    if (!keep(this.id, done ?? [])) return;
    if (!done) void setDoc(ref, { ...base, all: increment(1), now: [] }, { merge: true }).catch(() => {});
    const fresh = [...this.waiting].filter((k) => !done?.includes(k));
    this.waiting.clear();
    if (!fresh.length || !keep(this.id, [...(done ?? []), ...fresh])) return;
    for (let i = 0; i < fresh.length; i += AT_ONCE) {
      const now = fresh.slice(i, i + AT_ONCE).map(String);
      void setDoc(ref, { ...base, n: Object.fromEntries(now.map((k) => [k, increment(1)])), now }, { merge: true }).catch(() => {});
    }
  };
}
/** A learner’s player: on where they can go back, and not in an exam. */
export function useReplays(e: Engine, on: boolean, itemId = '', taskId = '', classId = '', place = '') {
  const uid = useContext(KeepPlays), { sound } = e, v = e.m?.v ?? 0, yes = on && !!uid && !!taskId && !!classId && !classId.includes(':') && !!sound;
  useEffect(() => {
    // It goes on while the player is out of sight, so it belongs to the sound.
    (sound?.memo.replaysOff as (() => void) | undefined)?.();
    if (sound) sound.memo.replaysOff = undefined;
    if (!yes || !sound) return;
    const c = new Counting({ classId, itemId, taskId, place, v }, () => sound.end - sound.from, () => sound.from);
    // Another part heard on its own is asked for by the page, not by going back.
    const off = sound.on((t) => (sound.apart ? c.replays.skip() : c.hear(t)));
    sound.memo.replaysOff = off;
  }, [yes, sound, classId, itemId, taskId, place, v]);
}

/** For the teacher: the totals. */
export function useReplayed(classId: string, taskId: string, place: string, v: number | undefined) {
  const [d, set] = useState<ReplaysDoc | null>(null);
  useEffect(() => { set(null); return v === undefined || !classId || classId.includes(':') ? undefined : onSnapshot(replaysRef(classId, taskId, place, v), (s) => set((s.data() as ReplaysDoc | undefined) ?? null), () => {}); }, [classId, taskId, place, v]);
  return d;
}
