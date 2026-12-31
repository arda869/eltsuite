// Pairs and groups while a lesson is taught: nobody is left with nobody to work with. The app's own pairs are made and
// filled from who is here. The teacher's own groups stay as they made them: one line says who is alone, with one button.
// Group activities have their own places, given by the server (functions/communicative/service.js).
import { useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import { addGroupSet, autoGroups, familyOf, saveGroupSet, sizedName, type Dist, type Group, type GroupSet } from './groups';
import { versionName } from './taskPane';
import { groupCopy, groupsFor } from './copies';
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

/** Partners' versions, given out by these groups. A place somebody was given in the call's rooms counts for those rooms only. */
export const givenBy = (d: Dist, groupSetId: string): Dist => { const { sheets: _s, ...rest } = d; return { ...rest, groupSetId }; }; // eslint-disable-line @typescript-eslint/no-unused-vars
/** The version each member of a group has, as resolveAccess gives it. */
const versionIn = (d: Dist, g: Group, id: string) => { const roles = d.roleMap ?? []; return roles[d.sheets?.[id] ?? g.members.indexOf(id) % roles.length] ?? roles[0]; };
export type Short = { group: Group; /** Here now, all with versions that leave one out. */ people: string[]; /** Who can take the missing one, by their place in `roleMap`. */ give: Record<string, number> };
/** Groups whose people here don't have all the versions between them, though there are enough of them: the task can't be
 *  finished. The last to have one twice takes the one that is missing. */
export function shortOf(groups: Group[], here: string[], d: Dist | null | undefined): Short[] {
  const roles = d?.mode === 'role' ? d.roleMap ?? [] : [], all = [...new Set(roles)];
  if (all.length < 2) return [];
  return groups.flatMap((group) => {
    const people = group.members.filter((m) => here.includes(m)), has = new Map(people.map((p) => [p, versionIn(d!, group, p)])), give: Record<string, number> = {};
    if (people.length < 2) return [];
    for (const v of all) {
      if ([...has.values()].includes(v)) continue;
      const twice = [...people].reverse().find((p) => [...has.values()].filter((x) => x === has.get(p)).length > 1);
      if (!twice) break;
      has.set(twice, v); give[twice] = roles.indexOf(v);
    }
    return Object.keys(give).length ? [{ group, people, give }] : [];
  });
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

type Written = Record<string, { r?: Record<string, Record<string, { v: string }>> }>;
const written = (v: string) => { try { return isAnswered(JSON.parse(v) as Response); } catch { return false; } };
const begun = (c: Written[string] | undefined) => Object.values(c?.r ?? {}).some((r) => Object.values(r).some((x) => written(x.v)));
/** What happens to what learners have done already if the Interaction changes now; '' when nobody has started. */
export async function startedLine(classId: string, family: Task[], copies: Written): Promise<string> {
  const main = family[0];
  for (const t of family) for (const a of activityIds(t)) {
    const run = doc(db, 'classes', classId, 'activities', `${t.id}_${a}`), meta = await getDoc(run).catch(() => null);
    if (!meta?.exists()) continue;
    const began = (meta.data().startSeqs ?? {}) as Record<string, number>, rooms = (await getDocs(collection(run, 'rooms'))).docs;
    if (rooms.some((r) => (r.data().state as { seq?: number } | undefined)?.seq !== began[r.id])) return 'Learners have started. This activity goes on as it is until you restart it, and then their answers so far are deleted.';
  }
  const here = Object.values(copies).some(begun);
  const kept = here || (await getDocs(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', main.id)))).docs.some((d) => Object.values((d.data().responses ?? {}) as Record<string, Response>).some((v) => isAnswered(v)));
  return kept ? 'Learners have started. Their answers so far are kept, and are there again if you change back.' : '';
}
const activityIds = (t: Task): string[] => {
  const found: string[] = [], walk = (n: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }) => { if (n.type === 'communicativeActivity' && typeof n.attrs?.id === 'string') found.push(n.attrs.id); n.content?.forEach((k) => walk(k as never)); };
  if (t.content) walk(t.content);
  return found;
};

export function useLiveGroups(o: { classId: string; itemId: string; /** This screen teaches the lesson, and nobody is in the call's group rooms. */ on: boolean; tasks: Task[]; task: Task | undefined; sets: GroupSet[]; liveSet?: string | null; here?: string[]; /** What is written in the copies now. */ copies: Written; /** A learner's account. */ uidOf: (id: string) => string | undefined }) {
  const main = o.task ? familyOf(o.tasks, o.task)[0] ?? o.task : undefined, here = o.here ?? [], key = [...here].sort().join();
  const grouped = o.on && !!main && main.kind !== 'section' && !main.exam && !communicativeIn(o.task!.content ?? main.content).length && interactionOf(main) === 'groups' && main.interactionBy !== 'open';
  const set = grouped ? groupsFor({ task: main!, tasks: o.tasks, sets: o.sets, liveSet: o.liveSet }) : undefined;
  const [busy, setBusy] = useState(false), making = useRef('');
  const fam = main ? familyOf(o.tasks, main) : [], dist = main?.dist, roles = grouped && fam.length > 1 && dist?.mode === 'role';
  const setDist = (d: Dist) => setTaskFlags(o.classId, o.itemId, main!.id, { dist: d });
  const use = async (groups: Group[], fresh: boolean, moved: string[]) => {
    if (!fresh && set?.auto) {
      if (roles && moved.some((id) => dist!.sheets?.[id] !== undefined)) await setDist({ ...dist!, sheets: Object.fromEntries(Object.entries(dist!.sheets!).filter(([id]) => !moved.includes(id))) });
      return saveGroupSet(o.classId, set.id, { groups, auto: true });
    }
    const made = await addGroupSet(o.classId, { name: set ? `${set.name.replace(/ \(this lesson\)$/, '')} (this lesson)` : 'Pairs', groups, auto: true });
    await Promise.all(fam.map((t) => setTaskFlags(o.classId, o.itemId, t.id, { grouping: made.id, ...(t.id === main!.id && roles ? { dist: givenBy(dist!, made.id) } : {}) })));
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
        await use(set ? withCompany(set.groups, here, late) : autoGroups(here, 2, 'Pair'), !set, late);
      })().catch(() => { making.current = ''; });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [makes]); // eslint-disable-line react-hooks/exhaustive-deps
  const told = useSteady(makes ? [] : alone);

  // Versions for partners, whose groups were never chosen or are gone: given out by the groups in use.
  const lost = roles && set && !o.sets.some((s) => s.id === dist!.groupSetId) ? `${main!.id}:${set.id}` : '';
  useEffect(() => { if (lost) void setDist(givenBy(dist!, set!.id)).catch(() => {}); }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  // Enough people in a group, but one version is with nobody: put right by itself while they have written nothing, else the teacher is told.
  const short = roles && set && !lost && !makes ? shortOf(set.groups, here, dist) : [], still = useSteady(short.map((s) => `${main!.id}:${s.group.id}:${JSON.stringify(s.give)}`));
  const due = short.filter((s) => still.includes(`${main!.id}:${s.group.id}:${JSON.stringify(s.give)}`)), quiet = due.filter((s) => !begun(o.copies[groupCopy(s.group.id)]));
  const give = (list: Short[]) => setDist({ ...dist!, sheets: { ...(dist!.sheets ?? {}), ...Object.assign({}, ...list.map((s) => s.give)) } });
  const quietly = quiet.map((s) => s.group.id + JSON.stringify(s.give)).join();
  useEffect(() => { if (quietly) void give(quiet).catch(() => {}); }, [quietly]); // eslint-disable-line react-hooks/exhaustive-deps
  const told2 = told.length ? undefined : due.find((s) => !quiet.includes(s)), taker = told2 && Object.keys(told2.give)[0];
  const nameOf = (id: string) => versionName(fam.find((t) => t.id === id) ?? { id, variant: 'A' });

  // Only one learner is here, and the partner's part is with nobody: they can see every version, until somebody comes.
  const only = roles && here.length === 1 ? here[0] : '', single = useSteady(only ? [`${main!.id}:${only}`] : [])[0], [shown, setShown] = useState('');
  const theirs = only && dist ? (() => { const g = set?.groups.find((x) => x.members.includes(only)); return g ? versionIn(dist, g, only) : main!.id; })() : '';
  const compare = (op: string, extra = {}) => httpsCallable(getFunctions(app, 'us-central1'), 'communicativeActivity')({ classId: o.classId, itemId: o.itemId, taskId: shown.split(':')[0] || main!.id, activityId: 'version-comparison', op, ...extra });
  const company = here.length > 1 && !!shown;
  useEffect(() => { if (company) void compare('hideVersions').then(() => setShown(''), () => {}); }, [company]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (work: () => Promise<unknown>) => { setBusy(true); try { await work(); } finally { setBusy(false); } };
  /** Versions partners need: who is without one, and what the button does. */
  const versions: { people: string[]; only?: boolean; missing: string; taker?: string; all?: number; fix: () => Promise<void> } | null = told2 && taker
    ? { people: told2.people, missing: nameOf(dist!.roleMap![told2.give[taker]]), taker, fix: () => run(() => give([told2])) }
    : single && shown !== single && o.uidOf(only)
      ? { people: [only], only: true, missing: fam.filter((t) => t.id !== theirs).map((t) => nameOf(t.id)).join(' or '), all: fam.length, fix: () => run(async () => { await compare('compareVersions', { learnerUid: o.uidOf(only) }); setShown(single); }) } : null;
  return { alone: told, versions, busy, fix: async () => { if (set) await run(() => use(withCompany(set.groups, here, alone), !set.auto, alone)); } };
}
