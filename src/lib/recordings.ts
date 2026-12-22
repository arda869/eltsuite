import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { useAuth } from './auth';
import { useAccount, useMyOrg } from './admin';
import { RECORDING_DAYS } from '../../functions/learning/recording-days.js';

// Recordings of online lessons. The server does the work (functions/learning/recording-core.js):
// it starts and stops them on Daily, puts the notice up for everyone, opens them and deletes them.
// From here a teacher can only ask, and share one with the class.
export { RECORDING_DAYS };

export type Recording = {
  id: string;
  classId: string;
  itemId: string;
  title: string;
  by: string;
  byName: string;
  status: 'recording' | 'processing' | 'ready' | 'failed';
  startedAt: number;
  endedAt: number | null;
  seconds: number;
  shared: boolean;
  expiresAt: number; // deleted then, by the scheduled job
};
// Whether the class's main room is being recorded now: what puts the notice on everyone's screen.
export type RecordingNow = { on: boolean; id: string; at: number; by?: string; itemId?: string; room?: string };

type Ask = { action: 'start' | 'stop' | 'check' | 'link' | 'delete'; classId: string; id?: string };
export const askRecording = async <T,>(d: Ask) => (await httpsCallable<Ask, T>(getFunctions(app, 'us-central1'), 'lessonRecording')(d)).data;
export const recordingError = (e: unknown, otherwise: string) => {
  const m = String((e as Error)?.message ?? '');
  return /^[A-Z][^{}<>]{8,200}\.$/.test(m) ? m : otherwise;
};

export function useRecordingNow(classId?: string | null) {
  const [now, setNow] = useState<RecordingNow | null>(null);
  useEffect(() => {
    setNow(null);
    if (!classId) return;
    return onSnapshot(doc(db, 'classes', classId, 'live', 'recording'), (s) => setNow((s.data() as RecordingNow) ?? null), () => setNow(null));
  }, [classId]);
  return now?.on ? now : null;
}

// The super admin's switches: `on` for everyone, then `solo` for teachers with no organisation.
export type RecordingSwitches = { on?: boolean; solo?: boolean };
export const watchRecordingSwitches = (on: (s: RecordingSwitches) => void) => onSnapshot(doc(db, 'admin', 'recording'), (s) => on((s.data() as RecordingSwitches) ?? {}), () => on({}));
export const saveRecordingSwitches = (patch: RecordingSwitches) => setDoc(doc(db, 'admin', 'recording'), patch, { merge: true });

// Whether this teacher is offered recording. The server decides again on every start.
export function useMayRecord() {
  const { user } = useAuth();
  const acc = useAccount(user?.uid);
  const org = useMyOrg();
  const [s, setS] = useState<RecordingSwitches>({});
  useEffect(() => (user ? watchRecordingSwitches(setS) : undefined), [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s.on || !acc) return false;
  return acc.org ? org?.policy?.recordLessons === true : s.solo === true;
}

// A class's recordings, newest first. Learners are only given those shared with the class.
export function useRecordings(classId: string | undefined, learner = false) {
  const [list, setList] = useState<Recording[] | null>(null);
  useEffect(() => {
    setList(null);
    if (!classId) return;
    const col = collection(db, 'lessonRecordings');
    const q = learner ? query(col, where('classId', '==', classId), where('shared', '==', true)) : query(col, where('classId', '==', classId));
    return onSnapshot(
      q,
      (s) => setList(s.docs.map((d) => ({ ...(d.data() as Recording), id: d.id })).filter((r) => r.status !== 'failed' && r.expiresAt > Date.now() && (!learner || r.status === 'ready')).sort((a, b) => b.startedAt - a.startedAt)),
      () => setList([]),
    );
  }, [classId, learner]);
  return list;
}
export const shareRecording = (id: string, shared: boolean) => updateDoc(doc(db, 'lessonRecordings', id), { shared });
