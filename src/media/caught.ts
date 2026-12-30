import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { collection, deleteDoc, deleteField, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { loadTeacherManifest } from '../lib/archive';
import { NEAR } from '../lib/caughtParts';
import { sentencesOf, type Sentence } from '../lib/sentenceTimes';
import { serverNow } from '../lib/serverTime';
import { KeepPlays } from './HearAlike';

// What a learner marked with “I didn’t catch that”, kept in the class (classes/{id}/caught): one record for a learner and
// a recording in a task, with the moment of each press and when it was. firestore.rules lets a learner read and change
// only their own; the class’s teachers read them. It is never a score, and an exam has none.

export const caughtRef = (classId: string, taskId: string, media: string, uid: string) => doc(db, 'classes', classId, 'caught', `${taskId}_${media}_${uid}`);
/** Tenths of a second in the recording → when it was pressed. */
export type Pressed = Record<string, number>;
export type CaughtDoc = { uid: string; taskId: string; media: string; m: Pressed };
export type Moment = { key: string; t: number; at: number };
const MOST = 40;

/** What was marked, in the order it is said. */
export const momentsOf = (m: Pressed | undefined): Moment[] => Object.entries(m ?? {}).map(([key, when]) => ({ key, t: Number(key) / 10, at: Number(when) })).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.at)).sort((x, y) => x.t - y.t);

type Where = { classId: string; itemId: string; taskId: string; media: string; uid: string };
export class Caught {
  list: Moment[] = [];
  private m: Pressed = {};
  private told = new Set<() => void>();
  constructor(private where?: Where) {}
  subscribe = (f: () => void) => { this.told.add(f); return () => void this.told.delete(f); };
  state = () => this.list;
  private set(m: Pressed) { this.m = m; this.list = momentsOf(m); this.told.forEach((f) => f()); }
  /** Pressed at this moment of the recording. */
  mark = (t: number) => {
    const now = serverNow(), near = this.list.find((x) => Math.abs(x.t - t) < NEAR);
    if ((near && now - near.at < 15_000) || (!near && this.list.length >= MOST)) return;
    const m = { ...this.m }, key = String(Math.round(Math.max(0, t) * 10));
    // The same words again, in another play: it is one moment, and it is new.
    if (near) delete m[near.key];
    this.set({ ...m, [key]: now });
    const w = this.where;
    if (w) void setDoc(this.ref!, { uid: w.uid, itemId: w.itemId, taskId: w.taskId, media: w.media, m: { ...(near && near.key !== key ? { [near.key]: deleteField() } : {}), [key]: now }, at: serverTimestamp() }, { merge: true }).catch(() => {});
  };
  /** “Got it”. */
  clear = (key: string) => {
    const { [key]: _gone, ...m } = this.m;
    this.set(m);
    if (this.where) void (Object.keys(m).length ? updateDoc(this.ref!, { [`m.${key}`]: deleteField(), at: serverTimestamp() }) : deleteDoc(this.ref!)).catch(() => {});
  };
  private get ref() { const w = this.where; return w && caughtRef(w.classId, w.taskId, w.media, w.uid); }
  read = () => (this.ref ? onSnapshot(this.ref, (s) => this.set((s.data() as CaughtDoc | undefined)?.m ?? {}), () => {}) : () => {});
}
const kept = new Map<string, Caught>(), none = new Caught();
/** A learner’s own marks for a recording in a task. */
export function useCaught(on: boolean, itemId = '', taskId = '', classId = '', media = '') {
  const uid = useContext(KeepPlays) ?? '', c = useMemo(() => {
    if (!on) return none;
    const key = [classId, taskId, media, uid].join('/');
    if (!kept.has(key)) kept.set(key, new Caught({ classId, itemId, taskId, media, uid }));
    return kept.get(key)!;
  }, [on, classId, itemId, taskId, media, uid]);
  useSyncExternalStore(c.subscribe, c.state);
  useEffect(() => c.read(), [c]);
  return c;
}

/** For the teacher: one learner’s marks. */
export function useCaughtBy(classId: string, taskId: string, media: string, uid: string) {
  const [m, setM] = useState<Pressed>();
  useEffect(() => { setM(undefined); return onSnapshot(caughtRef(classId, taskId, media, uid), (s) => setM((s.data() as CaughtDoc | undefined)?.m), () => {}); }, [classId, taskId, media, uid]);
  return useMemo(() => momentsOf(m), [m]);
}
/** For the teacher: every learner’s marks for one recording. */
export function useClassCaught(classId: string, taskId: string, media: string) {
  const [list, setList] = useState<CaughtDoc[]>([]);
  useEffect(() => { setList([]); return onSnapshot(query(collection(db, 'classes', classId, 'caught'), where('taskId', '==', taskId), where('media', '==', media)), (s) => setList(s.docs.map((d) => d.data() as CaughtDoc)), () => {}); }, [classId, taskId, media]);
  return list;
}
/** The sentences of a recording with their times, for its teacher, whatever learners may see. */
export function useSentences(classId: string, media: string) {
  const [x, set] = useState<{ sentences: Sentence[]; long: number; /** What its script is like. */ script?: 'none' | 'untimed' | 'timed'; /** Which recording it is: a replaced one has another. */ v?: number }>({ sentences: [], long: Infinity });
  useEffect(() => {
    let on = true;
    void loadTeacherManifest(classId, media).then((m) => { if (on && m) set({ sentences: m.script?.length ? sentencesOf(m.script, m.duration) : [], long: m.duration || Infinity, script: !m.script?.length ? 'none' : m.script.some((l) => l.t !== null) ? 'timed' : 'untimed', v: m.v ?? 0 }); }).catch(() => {});
    return () => { on = false; };
  }, [classId, media]);
  return x;
}

const TOLD = 'll.caughtTold';
/** Whether this learner knows that their teacher sees what they mark. */
export const wasTold = () => { try { return localStorage.getItem(TOLD) === '1'; } catch { return false; } };
export const nowTold = () => { try { localStorage.setItem(TOLD, '1'); } catch { /* said again the next time */ } };
