// Pairs and groups while a lesson is taught: nobody is left with nobody to work with. The app's own pairs are made and
// filled from who is here. The teacher's own groups stay as they made them: one line says who is alone, with one button.
// Group activities have their own places, given by the server (functions/communicative/service.js).
import { useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { addGroupSet, autoGroups, familyOf, saveGroupSet, sizedName, type Group, type GroupSet } from './groups';
import { groupsFor } from './copies';
import { communicativeIn, interactionOf } from './interaction';
import { isAnswered, type Response } from './questions';
import { setTaskFlags, type Task } from './tasks';

/** The learners who are here and have nobody here to work with: in no group, or in one whose others are away. */
export function aloneNow(groups: Group[], here: string[]): string[] {
  return here.length < 2 ? [] : here.filter((id) => { const g = groups.find((x) => x.members.includes(id)); return !g || !g.members.some((m) => m !== id && here.includes(m)); });
}
/** The groups with those learners put together, or with others who are here. Nobody else moves. */
export function withCompany(groups: Group[], here: string[], alone = aloneNow(groups, here)): Group[] {
  const rest = groups.map((g) => ({ ...g, members: g.members.filter((m) => !alone.includes(m)) }));
  if (alone.length > 1) return [...rest.filter((g) => g.members.length), ...autoGroups(alone, 2, 'Pair').map((g, i) => ({ ...g, name: sizedName(`Pair ${rest.length + i + 1}`, g.members.length) }))];
  const to = rest.filter((g) => g.members.some((m) => here.includes(m))).sort((a, b) => a.members.length - b.members.length)[0];
  return !alone.length || !to ? groups : rest.map((g) => (g.id === to.id ? { ...g, members: [...g.members, ...alone], name: sizedName(g.name, g.members.length + 1) } : g)).filter((g) => g.members.length);
}

/** Those who have been on the list all this time. Learners come in one after another, and a connection comes back. */
export const ALONE_MS = 15_000;
export function useSteady(ids: string[], ms = ALONE_MS): string[] {
  const since = useRef(new Map<string, number>()), [, again] = useState(0), key = [...ids].sort().join();
  const now = Date.now();
  for (const id of since.current.keys()) if (!ids.includes(id)) since.current.delete(id);
  for (const id of ids) if (!since.current.has(id)) since.current.set(id, now);
  useEffect(() => {
    const waits = [...since.current.values()].map((t) => t + ms - Date.now()).filter((left) => left > 0);
    if (!waits.length) return;
    const t = window.setTimeout(() => again((n) => n + 1), Math.min(...waits) + 20);
    return () => window.clearTimeout(t);
  }, [key, now, ms]);
  return ids.filter((id) => now - since.current.get(id)! >= ms);
}

/** What happens to what learners have done already if the Interaction changes now; '' when nobody has started. */
export async function startedLine(classId: string, family: Task[], copies: Record<string, { r?: Record<string, Record<string, { v: string }>> }>): Promise<string> {
  const main = family[0];
  for (const t of family) for (const a of activityIds(t)) {
    const run = doc(db, 'classes', classId, 'activities', `${t.id}_${a}`), meta = await getDoc(run).catch(() => null);
    if (!meta?.exists()) continue;
    const began = (meta.data().startSeqs ?? {}) as Record<string, number>, rooms = (await getDocs(collection(run, 'rooms'))).docs;
    if (rooms.some((r) => (r.data().state as { seq?: number } | undefined)?.seq !== began[r.id])) return 'Learners have started. This activity goes on as it is until you restart it, and then their answers so far are deleted.';
  }
  const written = (v: string) => { try { return isAnswered(JSON.parse(v) as Response); } catch { return false; } };
  const here = Object.values(copies).some((c) => Object.values(c.r ?? {}).some((r) => Object.values(r).some((x) => written(x.v))));
  const kept = here || (await getDocs(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', main.id)))).docs.some((d) => Object.values((d.data().responses ?? {}) as Record<string, Response>).some((v) => isAnswered(v)));
  return kept ? 'Learners have started. Their answers so far are kept, and are there again if you change back.' : '';
}
const activityIds = (t: Task): string[] => {
  const found: string[] = [], walk = (n: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }) => { if (n.type === 'communicativeActivity' && typeof n.attrs?.id === 'string') found.push(n.attrs.id); n.content?.forEach((k) => walk(k as never)); };
  if (t.content) walk(t.content);
  return found;
};

export function useLiveGroups(o: { classId: string; itemId: string; /** This screen teaches the lesson, and nobody is in the call's group rooms. */ on: boolean; tasks: Task[]; task: Task | undefined; sets: GroupSet[]; liveSet?: string | null; here?: string[] }) {
  const main = o.task ? familyOf(o.tasks, o.task)[0] ?? o.task : undefined, here = o.here ?? [], key = [...here].sort().join();
  const grouped = o.on && !!main && main.kind !== 'section' && !main.exam && !communicativeIn(o.task!.content ?? main.content).length && interactionOf(main) === 'groups' && main.interactionBy !== 'open';
  const set = grouped ? groupsFor({ task: main!, tasks: o.tasks, sets: o.sets, liveSet: o.liveSet }) : undefined;
  const [busy, setBusy] = useState(false), making = useRef('');
  const use = async (groups: Group[], fresh: boolean) => {
    if (!fresh && set?.auto) return saveGroupSet(o.classId, set.id, { groups, auto: true });
    const made = await addGroupSet(o.classId, { name: set ? `${set.name.replace(/ \(this lesson\)$/, '')} (this lesson)` : 'Pairs', groups, auto: true });
    await Promise.all(familyOf(o.tasks, main!).map((t) => setTaskFlags(o.classId, o.itemId, t.id, { grouping: made.id })));
  };
  // A moment first: learners come in one after another, and the choice of who works together may be on its way.
  const alone = set ? aloneNow(set.groups, here) : [], late = set?.auto ? here.filter((id) => !set.groups.some((g) => g.members.includes(id))) : [];
  const makes = grouped && here.length > 1 && (!set || late.length > 0) ? `${main!.id}:${set?.id ?? ''}:${key}` : '';
  useEffect(() => {
    if (!makes) return;
    const t = window.setTimeout(() => {
      if (making.current === makes) return;
      making.current = makes;
      void (async () => {
        // The class's groups may still be loading here: new pairs only when it really has none.
        if (!set && !(await getDocs(collection(db, 'classes', o.classId, 'groupSets'))).empty) return;
        await use(set ? withCompany(set.groups, here, late) : autoGroups(here, 2, 'Pair'), !set);
      })().catch(() => { making.current = ''; });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [makes]); // eslint-disable-line react-hooks/exhaustive-deps
  const told = useSteady(makes ? [] : alone);
  return { alone: told, busy, fix: async () => { if (!set) return; setBusy(true); try { await use(withCompany(set.groups, here, alone), !set.auto); } finally { setBusy(false); } } };
}
