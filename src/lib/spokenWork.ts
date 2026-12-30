// Speaking activities and AI conversations a learner has done are work, though nothing of them is with their answers and
// there is no score. Reports reads here who has taken part, so a lesson that was all speaking isn't “not started”.
import type { JSONContent } from '@tiptap/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import type { AnswerDoc, Task } from './tasks';
import type { Item } from './classes';
import type { ActivityConfig } from '../communicative/model';
import type { ActivityState } from '../communicative/state';
import { activityResult } from '../communicative/results';

export type Spoken = { uid: string; learnerId?: string; itemId: string; taskId: string; done: boolean };
type Run = { id: string; itemId: string; taskId: string; roomIds?: string[]; at: number };
type Room = { config: ActivityConfig; state: ActivityState };

/** Who has taken part in a running or finished activity. Everybody on the class list has a place in it, there or not, so
 *  only what somebody did counts, or having been in the lesson (`here`) when the teacher ended it. */
export function spokenIn({ itemId, taskId }: { itemId: string; taskId: string }, { config, state }: Room, here: (uid: string) => boolean): Spoken[] {
  return (state?.people ?? []).flatMap((p) => {
    if (p.letter) return []; // a whole team, played by the teacher on the board: no learner did it
    if (p.teacher) return []; // a teacher who plays with the learner
    const { status } = activityResult(config, state, p.id), ended = state.phase === 'ended' && here(p.id);
    return status === 'notStarted' && !ended ? [] : [{ uid: p.id, ...(p.learnerId ? { learnerId: p.learnerId } : {}), itemId, taskId, done: status === 'finished' || ended }];
  });
}

/** The answers, with the speaking that has none. A task with answers of its own is left to them. */
export function withSpokenWork(answers: AnswerDoc[], spoken: Spoken[]): AnswerDoc[] {
  const add = new Map<string, AnswerDoc>(), has = new Set(answers.map((a) => a.taskId + ' ' + a.learnerUid));
  for (const s of spoken) {
    const at = s.taskId + ' ' + s.uid;
    if (has.has(at)) continue;
    const checked = s.done || !!add.get(at)?.checked;
    add.set(at, { learnerUid: s.uid, learnerId: s.learnerId ?? '', itemId: s.itemId, taskId: s.taskId, responses: {}, checked, ...(checked ? { score: 0, total: 0 } : {}), spoken: true });
  }
  return add.size ? [...answers, ...add.values()] : answers;
}

const talksIn = (n: JSONContent | null | undefined, ids: Set<string>): string[] => (!n ? [] : [...(n.type === 'speakingPractice' && ids.has(String(n.attrs?.id)) ? [String(n.attrs!.id)] : []), ...(n.content ?? []).flatMap((c) => talksIn(c, ids))]);

/** The AI conversations held in a class. Only their tasks say which lesson they are in, so lessons are read, the newest
 *  first, until each has been found. */
async function talksHeld(classId: string, items: string[]): Promise<Spoken[]> {
  const left = new Set((await getDocs(collection(db, 'classes', classId, 'speakingActivities'))).docs.map((d) => d.id)), out: Spoken[] = [];
  for (const itemId of items) {
    if (!left.size) break;
    for (const t of (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs)
      for (const id of talksIn((t.data() as Task).content, left)) {
        left.delete(id);
        const held = (await getDocs(collection(db, 'classes', classId, 'speakingActivities', id, 'sessions'))).docs.map((d) => d.data()).filter((s) => !s.preview && s.feedbackState !== 'silent');
        out.push(...held.map((s) => ({ uid: String(s.uid), itemId, taskId: t.id, done: true })));
      }
  }
  return out;
}

/** For teachers: the speaking done in these lessons. `attended`: who was in which lesson while it was live. */
export function useSpokenWork(classId: string, items: Item[], attended: { itemId: string; uid: string }[]): Spoken[] {
  const [runs, setRuns] = useState<Run[]>([]), [rooms, setRooms] = useState<{ run: Run; room: Room }[]>([]), [talks, setTalks] = useState<Spoken[]>([]);
  useEffect(() => {
    setRuns([]);
    return onSnapshot(collection(db, 'classes', classId, 'activities'), (s) => setRuns(s.docs.map((d) => ({ ...(d.data() as Omit<Run, 'id' | 'at'>), id: d.id, at: (d.data().updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0 }))), () => {});
  }, [classId]);
  const key = runs.map((r) => `${r.id}:${r.at}:${(r.roomIds ?? []).length}`).join();
  // Each run is read again only when it has changed: one may be going on in class while Reports is open.
  const read = useRef(new Map<string, { at: string; rooms: Promise<{ run: Run; room: Room }[]> }>());
  const roomsOf = (run: Run) => {
    const at = `${classId}:${run.at}:${(run.roomIds ?? []).length}`, had = read.current.get(run.id);
    if (had?.at === at) return had.rooms;
    const rooms = getDocs(collection(db, 'classes', classId, 'activities', run.id, 'rooms')).then((s) => s.docs.map((d) => ({ run, room: d.data() as Room })), () => []);
    read.current.set(run.id, { at, rooms });
    return rooms;
  };
  useEffect(() => {
    let on = true;
    void Promise.all(runs.filter((r) => r.roomIds?.length).map(roomsOf)).then((all) => on && setRooms(all.flat()));
    return () => { on = false; };
  }, [classId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const newest = [...items].sort((a, b) => b.order - a.order).map((i) => i.id).join();
  useEffect(() => {
    let on = true;
    if (newest) void talksHeld(classId, newest.split(',')).then((x) => on && setTalks(x), () => {});
    return () => { on = false; };
  }, [classId, newest]);
  return useMemo(() => {
    const here = new Set(attended.map((a) => a.itemId + ' ' + a.uid));
    return [...rooms.flatMap(({ run, room }) => (room.config ? spokenIn(run, room, (uid) => here.has(run.itemId + ' ' + uid)) : [])), ...talks];
  }, [rooms, talks, attended]);
}
