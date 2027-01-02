import { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { doc, increment, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { learnerMayPlay } from '../lib/liveAudio';
import type { Engine } from './engine';
import { KeepPlays } from './HearAlike';

// A recording with a number of plays. One play is from its beginning to its end: pausing, or looking at another task,
// is still the same play. It counts as soon as it is heard, so loading the page again, or leaving it, never gives a play
// back. A recording that never starts costs nothing, and one the connection cut off in its first five seconds goes on as
// the same play when it starts again. What the teacher plays for the class doesn’t count.
//
// The count is kept in the class (classes/{id}/plays), so it is the same after a reload and on another device. A learner
// can only add one to their own; a teacher can give more. Without a connection it waits on the device and is sent later.

/** Seconds of sound before a play counts: it has really started. */
export const STARTED = 0.3;
/** Seconds that are enough to have played it: for what the class plays again (replays.ts), and for a play that was cut off. */
export const heardEnough = (long: number) => (long > 0 ? Math.min(5, long / 2) : 5);
export const playsRef = (classId: string, taskId: string, media: string, uid: string) => doc(db, 'classes', classId, 'plays', `${taskId}_${media}_${uid}`);
/** Plays counted, and the ones a teacher gave on top. */
export type PlaysKept = { n: number; more: number };

type Where = { classId: string; itemId: string; taskId: string; media: string; uid: string };
export class PlayCount {
  st = { n: 0, more: 0, /** The play that is on, or paused, is counted: it may go on to its end. */ on: false };
  long = 0;
  /** Another device used the plays: this one is over. */ stop = () => {};
  allowed = 0;
  private heard = 0;
  private last = 0;
  private cutOff = false;
  private told = new Set<() => void>();
  constructor(private where?: Where) {}
  subscribe = (f: () => void) => { this.told.add(f); return () => void this.told.delete(f); };
  state = () => this.st;
  private set(x: Partial<PlayCount['st']>) { this.st = { ...this.st, ...x }; this.told.forEach((f) => f()); }
  get left() { return this.allowed + this.st.more - this.st.n; }
  get spent() { return this.left <= 0 && !this.st.on; }
  /** The time, as it plays or is moved. */
  hear = (t: number) => {
    const step = t - this.last;
    this.last = t;
    // From the beginning again: another play, unless the connection ended this one before it was heard.
    if (step < -1) { if (this.cutOff) this.cutOff = false; else { this.heard = 0; if (this.st.on) this.set({ on: false }); } }
    if (step <= 0 || step > 1.5 || !learnerMayPlay()) return;
    this.heard += step;
    if (this.heard >= heardEnough(this.long)) this.cutOff = false;
    if (!this.st.on && this.heard >= Math.min(STARTED, this.long > 0 ? this.long / 2 : STARTED)) this.count();
  };
  /** The sound couldn’t be loaded, or not any further. */
  broke = () => { if (this.st.on && this.heard < heardEnough(this.long)) this.cutOff = true; };
  /** A part heard on its own is no play. */
  skip = (t: number) => { this.last = t; };
  over = () => { if (!this.st.on && this.heard > 0 && learnerMayPlay()) this.count(); this.heard = 0; this.cutOff = false; this.set({ on: false }); };
  private count() {
    if (this.left <= 0) return this.stop();
    this.set({ n: this.st.n + 1, on: true });
    const w = this.where;
    if (w) void setDoc(playsRef(w.classId, w.taskId, w.media, w.uid), { uid: w.uid, itemId: w.itemId, taskId: w.taskId, media: w.media, n: increment(1), at: serverTimestamp() }, { merge: true }).catch(() => {});
  }
  /** What is kept for them. It never goes down. */
  read = () => {
    const w = this.where;
    if (!w) return () => {};
    return onSnapshot(playsRef(w.classId, w.taskId, w.media, w.uid), (s) => {
      const k = s.data() as PlaysKept | undefined;
      if (!k) return;
      this.set({ n: Math.max(this.st.n, k.n ?? 0), more: k.more ?? 0 });
      if (this.st.on && this.left < 0) { this.set({ on: false }); this.stop(); }
    }, () => {});
  };
}

const kept = new Map<string, PlayCount>();
/** The plays of the recording a learner is at: 0 as the number means it can be played as often as they like. */
export function usePlays(e: Engine, allowed: number, itemId = '', taskId = '', classId = '', media = '') {
  const uid = useContext(KeepPlays), keep = allowed > 0 && !!uid && !!taskId && !!classId && !classId.includes(':');
  const c = useMemo(() => {
    if (!keep) return new PlayCount();
    const key = [classId, taskId, media, uid].join('/');
    if (!kept.has(key)) kept.set(key, new PlayCount({ classId, itemId, taskId, media, uid }));
    return kept.get(key)!;
  }, [keep, classId, itemId, taskId, media, uid]);
  useSyncExternalStore(c.subscribe, c.state);
  c.allowed = allowed; c.long = (e.to ?? (e.duration || e.m?.duration || 0)) - e.from; c.stop = e.pause;
  useEffect(() => (keep ? c.read() : undefined), [c, keep]);
  // A sound goes on while its player is out of sight, and is counted then too. A video is counted where it is.
  const { sound, on } = e, film = useRef(e.ends);
  useEffect(() => {
    if (!allowed) return;
    if (!sound) return on(c.hear);
    if (sound.memo.plays === c) return;
    (sound.memo.playsOff as (() => void) | undefined)?.();
    let ends = sound.st.ends, broken = sound.st.broken;
    const offs = [sound.on((t) => (sound.apart ? c.skip(t) : c.hear(t))), sound.subscribe(() => { if (sound.st.broken !== broken) { broken = sound.st.broken; if (broken) c.broke(); } if (sound.st.ends !== ends) { ends = sound.st.ends; c.over(); } })];
    Object.assign(sound.memo, { plays: c, playsOff: () => offs.forEach((f) => f()) });
  }, [c, sound, on, allowed]);
  useEffect(() => { if (!sound && e.ends !== film.current) c.over(); film.current = e.ends; }, [c, sound, e.ends]);
  useEffect(() => { if (!sound && e.broken) c.broke(); }, [c, sound, e.broken]);
  return c;
}

/** The teacher gives one learner one more play. */
export const givePlay = (classId: string, taskId: string, media: string, uid: string) => updateDoc(playsRef(classId, taskId, media, uid), { more: increment(1) });
