import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { finishReservedRoom, takeRoom } from './calls';
import { applyAccess, type Dist, type GroupSet } from './groups';
import { setLive } from './live';
import { taskRef, type Task } from './tasks';
import { asGroups, firstName, isThird, startable, type People, type Plan, type PlanGroup, type Voice } from './roomPlan';

// Groups in a live online lesson. The plan is the teacher's own until they start.
//
// classes/{id}/groupRooms/{learnerId}: where one learner is, written by the teacher. Only that learner
// and the class's teachers can read it, so nobody can see another group's room, sheets or whether the
// teacher is listening there.
// classes/{id}/ready/{uid}: a learner's microphone and connection, as facts, for their teachers only.
// classes/{id}/groupSets/live: the groups of the last breakout, so they can be used again.
// The sheet each learner has is dist.sheets on the task; who may open a sheet follows from it.

export const LIVE_SET = 'live';
export type Mate = { id: string; name: string; sheet: number | null };
export type MyRoom = { group: string; name: string; url: string; itemId: string; taskId: string; sheet: number | null; third: boolean; mates: Mate[]; listening: { name: string; mode: 'listen' | 'join' } | null; at: number };
export type LiveSet = GroupSet & { itemId?: string; taskId?: string; at?: number };

const roomsCol = (classId: string) => collection(db, 'classes', classId, 'groupRooms');
const roomDoc = (classId: string, learnerId: string) => doc(roomsCol(classId), learnerId);

export function useMyRoom(classId: string, learnerId: string, on: boolean) {
  const [room, setRoom] = useState<MyRoom | null>(null);
  useEffect(() => {
    setRoom(null);
    if (!classId || !learnerId || !on) return;
    return onSnapshot(roomDoc(classId, learnerId), (s) => setRoom(s.exists() ? (s.data() as MyRoom) : null), () => setRoom(null));
  }, [classId, learnerId, on]);
  return room;
}
export function useRooms(classId: string, on: boolean) {
  const [rooms, setRooms] = useState<Record<string, MyRoom>>({});
  useEffect(() => {
    if (!classId || !on) return setRooms({});
    return onSnapshot(roomsCol(classId), (s) => setRooms(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as MyRoom]))), () => setRooms({}));
  }, [classId, on]);
  return rooms;
}

// The groups as they are now, put together from the learners' own records: a teacher who reloads the
// page finds them again. The set keeps the order of the groups and of the learners in them.
export function groupsNow(rooms: Record<string, MyRoom>, set?: GroupSet): PlanGroup[] {
  const ids = Object.keys(rooms);
  const order = set?.groups.map((g) => g.id) ?? [];
  const keys = [...new Set([...order, ...ids.map((id) => rooms[id].group)])];
  return keys
    .map((g) => {
      const seat = set?.groups.find((x) => x.id === g)?.members ?? [];
      const at = (id: string) => (seat.includes(id) ? seat.indexOf(id) : 99);
      return { id: g, seats: ids.filter((id) => rooms[id].group === g).sort((a, b) => at(a) - at(b)).map((id) => ({ id, sheet: rooms[id].sheet })) };
    })
    .filter((g) => g.seats.length);
}

export const sheetsOf = (groups: PlanGroup[]) => Object.fromEntries(groups.flatMap((g) => g.seats.filter((s) => s.sheet !== null).map((s) => [s.id, s.sheet as number])));

type Lesson = { classId: string; itemId: string; fam: Task[]; tasks: Task[]; sets: GroupSet[]; roster: string[]; people: People };

// Gives everyone their sheet: first who may open what, then the note on the task that says why.
async function giveSheets(l: Lesson, groups: PlanGroup[], from?: string) {
  if (l.fam.length < 2) return;
  const main = l.fam[0];
  const old = main.dist;
  const dist: Dist = { mode: 'role', roleMap: l.fam.map((t) => t.id), sheets: { ...(old?.mode === 'role' ? old.sheets : {}), ...sheetsOf(groups) } };
  const set = (old?.mode === 'role' ? old.groupSetId : undefined) ?? (from && l.sets.some((s) => s.id === from) ? from : undefined);
  if (set) dist.groupSetId = set;
  await applyAccess(l.classId, l.itemId, l.tasks.map((t) => (t.id === main.id ? { ...t, dist } : t)), l.sets, l.roster);
  const b = writeBatch(db);
  b.update(taskRef(l.classId, l.itemId, main.id), { dist });
  await b.commit();
}

// Writes where everyone is: only the records that change, and nothing for learners with no group.
async function writeRooms(l: Lesson, groups: PlanGroup[], urls: Record<string, string>, now: Record<string, MyRoom>) {
  const sheets = l.fam.length;
  const b = writeBatch(db);
  const named = asGroups(groups);
  const keep = new Set<string>();
  groups.forEach((g, i) => {
    for (const s of g.seats) {
      keep.add(s.id);
      const old = now[s.id];
      const next: MyRoom = {
        group: g.id, name: named[i].name, url: urls[g.id], itemId: l.itemId, taskId: l.fam[0].id, sheet: s.sheet, third: isThird(g, s.id, sheets),
        mates: g.seats.filter((x) => x.id !== s.id).map((x) => ({ id: x.id, name: firstName(l.people[x.id]?.name ?? ''), sheet: x.sheet })),
        listening: old?.group === g.id ? old.listening ?? null : null,
        at: old?.group === g.id ? old.at : Date.now(),
      };
      if (JSON.stringify(next) !== JSON.stringify(old ? { ...next, ...old } : null) || !old) b.set(roomDoc(l.classId, s.id), next);
    }
  });
  Object.keys(now).filter((id) => !keep.has(id)).forEach((id) => b.delete(roomDoc(l.classId, id)));
  b.set(doc(db, 'classes', l.classId, 'groupSets', LIVE_SET), { name: 'Groups from the last lesson', groups: named, itemId: l.itemId, taskId: l.fam[0].id, at: Date.now(), createdAt: serverTimestamp() });
  await b.commit();
}

// Start groups: a room for each, everyone's own sheet, then everyone goes at once. If a room can't be
// had, the ones already taken are given back and nobody has moved.
export async function startGroups(l: Lesson, plan: Plan, progress: (n: number, of: number) => void) {
  const groups = startable(plan.groups, l.people);
  const urls: Record<string, string> = {};
  try {
    for (const [i, g] of groups.entries()) {
      progress(i + 1, groups.length);
      urls[g.id] = (await takeRoom(`breakout:${l.classId}:${g.id}`)).url;
    }
    await giveSheets(l, groups, plan.from);
    await writeRooms(l, groups, urls, {});
  } catch (e) {
    Object.values(urls).forEach(finishReservedRoom);
    throw e;
  }
  const secs = plan.minutes * 60;
  await setLive(l.classId, { groupSetId: LIVE_SET, groupsOn: { at: Date.now(), taskId: l.fam[0].id }, sync: false, syncRoom: null, roomTask: null, compare: null, timer: secs ? { endsAt: Date.now() + secs * 1000, total: secs } : null });
}
// While groups work: someone joins one, or moves to another.
export async function changeGroups(l: Lesson, groups: PlanGroup[], now: Record<string, MyRoom>) {
  const urls = Object.fromEntries(Object.values(now).map((r) => [r.group, r.url]));
  if (groups.some((g) => !urls[g.id])) return;
  await giveSheets(l, groups);
  await writeRooms(l, groups, urls, now);
}
export async function endGroups(classId: string, now: Record<string, MyRoom>) {
  const b = writeBatch(db);
  Object.keys(now).forEach((id) => b.delete(roomDoc(classId, id)));
  await b.commit();
  await setLive(classId, { groupsOn: null, timer: null });
  [...new Set(Object.values(now).map((r) => r.url))].forEach(finishReservedRoom);
}
// The group sees that the teacher is there, and only that group.
export async function tellGroup(classId: string, now: Record<string, MyRoom>, group: string | null, who: MyRoom['listening']) {
  const b = writeBatch(db);
  let n = 0;
  for (const [id, r] of Object.entries(now)) {
    const next = r.group === group ? who : null;
    if (JSON.stringify(next) === JSON.stringify(r.listening ?? null)) continue;
    b.update(roomDoc(classId, id), { listening: next });
    n++;
  }
  if (n) await b.commit();
}

// Readiness ------------------------------------------------------------------
export type Ready = { learnerId: string; voice: Voice; mic: boolean; net: 'good' | 'weak' | 'lost'; inCall: boolean; away: string[]; at?: { toMillis?: () => number } };
const readyRef = (classId: string, uid: string) => doc(db, 'classes', classId, 'ready', uid);
export function useSayReady(classId: string, uid: string | undefined, r: Omit<Ready, 'at'> | null) {
  const sig = r ? JSON.stringify(r) : '';
  useEffect(() => {
    if (!classId || !uid || !sig) return;
    const t = window.setTimeout(() => void setDoc(readyRef(classId, uid), { ...JSON.parse(sig), at: serverTimestamp() }).catch(() => {}), 500);
    return () => window.clearTimeout(t);
  }, [classId, uid, sig]);
  // Nothing is kept once they leave the lesson.
  const on = !!sig;
  useEffect(() => {
    if (!classId || !uid || !on) return;
    const clear = () => void deleteDoc(readyRef(classId, uid)).catch(() => {});
    window.addEventListener('pagehide', clear);
    return () => (window.removeEventListener('pagehide', clear), clear());
  }, [classId, uid, on]);
}
// The lesson has ended: anything a closed tab or a lost connection left behind goes too.
export async function clearReady(classId: string) {
  const all = await getDocs(collection(db, 'classes', classId, 'ready'));
  if (all.empty) return;
  const b = writeBatch(db);
  all.docs.forEach((d) => b.delete(d.ref));
  await b.commit();
}
export function useReady(classId: string, on: boolean) {
  const [list, setList] = useState<Ready[]>([]);
  useEffect(() => {
    if (!classId || !on) return setList([]);
    return onSnapshot(collection(db, 'classes', classId, 'ready'), (s) => setList(s.docs.map((d) => d.data() as Ready)), () => setList([]));
  }, [classId, on]);
  return useMemo(() => Object.fromEntries(list.map((r) => [r.learnerId, r])), [list]);
}
