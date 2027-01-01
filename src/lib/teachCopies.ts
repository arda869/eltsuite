import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { onSnapshot } from 'firebase/firestore';
import { CLASS_COPY, copiesOf, isLearnerCopy, placesLeft, placesOf, readAnswers, type Copies, type Copy, type CopyPerson, type Places } from './copies';
import { savePlaces, useBeHere, useCopies, useCopyAnswers, type Me } from './copyStore';
import { keepShared } from './assessment';
import { addGroupSet, autoGroups, familyOf, hereOr, pairsForNow, saveGroupSet, isVariant, type Dist, type GroupSet } from './groups';
import type { MyRoom } from './groupRooms';
import { communicativeIn, interactionPatch, type Interaction } from './interaction';
import type { InteractionNote } from './interactionChoice';
import { groupingPatch, isPairs } from './taskPane';
import { definedFields } from './definedFields';
import { aloneNow, givenBy, withCompany } from './liveGroups';
import { handsIn } from './lessonEnd';
import { questionIds } from './questions';
import { learnersCol, type Learner } from './learners';
import { answerRef, setTaskFlags, type AnswerDoc, type Task } from './tasks';
import { shortName } from './shortNames';
import { tr } from './terms';

// The teacher's side of the copies: every copy of the task being taught, the one the teacher is in, and
// what they type there.

/** The learner or group whose copy the teacher has open, for a group activity inside the task. */
export const VisitedRoom = createContext<string | null>(null);

export function useCopyPeople(classId: string, on: boolean): CopyPerson[] {
  const [list, setList] = useState<CopyPerson[]>([]);
  useEffect(() => {
    if (!on || !classId) return setList([]);
    return onSnapshot(learnersCol(classId), (s) => setList(s.docs.map((d) => { const l = d.data() as Learner; return { id: d.id, uid: l.authUid ?? '', name: l.displayName }; }).sort((a, b) => a.name.localeCompare(b.name))), () => {});
  }, [classId, on]);
  return list;
}

type Input = {
  classId: string; itemId: string; tasks: Task[]; task: Task | undefined; sets: GroupSet[]; liveSet?: string | null; rooms: Record<string, MyRoom>;
  /** The whole lesson is an exam. */ exam: boolean;
  /** This lesson is being taught now. */ on: boolean;
  /** This screen is the one teaching it: it says which copy each learner is in. */ mine: boolean;
  me: Me | null; onFail: () => void;
};
const holdsActivity = (n: JSONContent): boolean => n.type === 'communicativeActivity' || !!n.content?.some(holdsActivity);
export function useTeachCopies(o: Input) {
  const people = useCopyPeople(o.classId, o.on);
  const main = familyOf(o.tasks, o.task)[0];
  const copiesFor = useCallback((task: Task): Copies => {
    const fam = familyOf(o.tasks, task).map((t) => t.id);
    const groups: Record<string, { id: string; name: string; members: string[] }> = {};
    for (const [learnerId, r] of Object.entries(o.rooms)) if (fam.includes(r.taskId)) (groups[r.group] ??= { id: r.group, name: r.name, members: [] }).members.push(learnerId);
    const rooms = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return copiesOf({ tasks: o.tasks, task, sets: o.sets, liveSet: o.liveSet, rooms, roster: people, exam: o.exam || !!task.exam });
  }, [o.tasks, o.sets, o.liveSet, o.rooms, people, o.exam]);
  const copies = useMemo(() => (o.on && o.task && o.task.kind !== 'section' ? copiesFor(o.task) : null), [o.on, o.task, copiesFor]);

  // Which shared copy each learner is in, for every task: written when it changes.
  const places = useMemo(() => (o.on && o.mine && people.length
    ? JSON.stringify(Object.fromEntries(o.tasks.filter((t) => t.kind !== 'section' && !isVariant(t)).map((t) => [t.id, placesOf(copiesFor(t))]))) : ''), [o.on, o.mine, o.tasks, people.length, copiesFor]);
  const given = useRef<{ of: string; places: Places } | null>(null), wanted = useRef(''), turn = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    wanted.current = places;
    if (!places) { given.current = null; return; }
    const { classId, itemId } = o;
    const t = window.setTimeout(() => {
      turn.current = turn.current.then(async () => {
        if (wanted.current !== places) return;
        const next = JSON.parse(places) as Places, left = placesLeft(given.current?.of === `${classId}/${itemId}` ? given.current.places : null, next), tasks = Object.keys(left);
        // What they wrote together is each one's own before their screens change. A slow connection doesn't hold the lesson up.
        if (tasks.length) await Promise.race([keepShared(classId, itemId, tasks).catch(() => {}), new Promise((r) => window.setTimeout(r, 5000))]);
        await savePlaces(classId, next, left);
        given.current = { of: `${classId}/${itemId}`, places: next };
      }).catch(() => {});
    }, 200);
    return () => window.clearTimeout(t);
  }, [places, o.classId, o.itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, pointers: pointersOf } = useCopies(o.classId, main?.id ?? '', o.on && !!copies);
  const [visit, setVisit] = useState<{ task: string; copy: string } | null>(null);
  const visited = visit && visit.task === main?.id ? copies?.list.find((c) => c.id === visit.copy) : undefined;
  const active: Copy | undefined = copies?.way === 'class' ? copies.list[0] : visited;
  useEffect(() => { if (visit && copies && !visited) setVisit(null); }, [visit, visited, copies]);
  const own = !!active && isLearnerCopy(active.id);
  const learner = own ? active!.people[0] : undefined;
  const copy = active ? data[active.id] : undefined;
  const there = !!learner && !!copy?.p?.[learner.uid];

  // A learner's own answers are kept with the learner; the copy carries them while they are on the task.
  const [answers, setAnswers] = useState<{ of: string; doc: AnswerDoc | null } | null>(null);
  const version = o.task?.id ?? '', answersOf = learner ? `${version}:${learner.uid}` : '';
  useEffect(() => {
    if (!answersOf || !learner) return;
    return onSnapshot(answerRef(o.classId, version, learner.uid), (s) => setAnswers({ of: answersOf, doc: (s.data() as AnswerDoc | undefined) ?? null }), () => setAnswers({ of: answersOf, doc: null }));
  }, [answersOf, o.classId]); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = answers?.of === answersOf ? answers.doc : null;

  const saved = active && (!own || there) ? copy?.r?.[version] : undefined;
  const typing = useCopyAnswers({ classId: o.classId, taskId: main?.id ?? '', copyId: active?.id ?? '', versionId: version, uid: o.me?.uid ?? '', saved, onFail: o.onFail });
  const { move, point } = useBeHere(o.classId, main?.id ?? '', active?.id ?? '', o.me, o.on && !!active);
  const activeId = active?.id ?? '';
  const pointers = useMemo(() => pointersOf(activeId), [pointersOf, activeId]);
  const done = own ? !!kept?.checked : !!copy?.done?.[version];
  const exam = o.exam || !!o.task?.exam;
  const canType = !!active && !done && !exam && (!own || there);
  const name = learner ? shortName(learner.name, people.map((p) => p.name)) : active?.name ?? '';
  // A communicative activity gives each learner a screen of their own: with nothing else to answer, nobody types here together.
  const onlyActivity = !!o.task?.content && holdsActivity(o.task.content) && !questionIds(o.task.content).length;
  const says = !active ? '' : active.id === CLASS_COPY ? tr(onlyActivity ? 'The whole class is on this task.' : 'Everyone shares this copy. Learners see you typing.')
    : exam ? `This is a test, so you can see ${name}’s answers but not type.`
    : done && handsIn(o.task?.content, questionIds(o.task?.content ?? null)) ? `${name} ${own ? 'has' : 'have'} handed this in, so you can read it but not type.`
    : done ? `${name} ${own ? 'has' : 'have'} checked this task, so you can see the answers but not type.`
    : own && !there ? `${name} isn’t on this task now. You can still see their answers.`
    : `You’re in ${name}’s copy. ${own ? `${name} can` : 'They can'} see you here.`;
  return {
    copies, data, main, active, visited, own, done, canType, says, move, pointers,
    /** Not in an exam: nobody's pointing is sent there. */ point: exam ? null : point,
    here: copy?.p ?? {},
    responses: own && !there ? kept?.responses ?? {} : typing.responses,
    write: typing.write,
    open: (id: string | null) => setVisit(id && main ? { task: main.id, copy: id } : null),
    /** The room of a group activity that goes with the open copy. */
    room: !visited ? null : own ? `solo-${learner!.id}` : visited.id.slice(2),
  };
}
export type TeachCopies = ReturnType<typeof useTeachCopies>;

/** What a learner has written, as the teacher sees it now: the copy while they are in it, else as saved. */
export const answersNow = (data: TeachCopies['data'], person: CopyPerson, version: string, saved: AnswerDoc | undefined) => {
  const c = data[`l-${person.uid}`];
  return c?.p?.[person.uid] && c.r?.[version] && !saved?.checked ? readAnswers(c.r[version]) : saved?.responses ?? {};
};

/** The task is done in these groups from now on, in every version. Chosen by the teacher, who sees the task and its
 *  versions moves to the same groups (groupingPatch). What a group wrote before is kept as each one's own (above). */
export const setTaskGroups = (classId: string, itemId: string, fam: Task[], id: string, setIds: string[], byTeacher = true) => {
  const patch = groupingPatch({ audience: fam[0].audience, dist: fam[0].dist }, id, byTeacher, setIds);
  return Promise.all([
    ...fam.slice(1).map((f) => setTaskFlags(classId, itemId, f.id, { grouping: id })),
    setTaskFlags(classId, itemId, fam[0].id, definedFields({ grouping: id, audience: patch.audience ? definedFields(patch.audience) : undefined, dist: patch.dist ? definedFields(patch.dist) : undefined })),
  ]);
};

/** Changes how a task is done. Groups need pairs or groups to work in, so a class with none gets pairs,
 *  in a live lesson from the learners who are here. Partners get different versions unless the teacher has chosen otherwise. */
export async function setTaskWay(classId: string, itemId: string, fam: Task[], to: Interaction, o: { file: boolean; sets: GroupSet[]; learners: string[]; /** Taught now: who is here. */ here?: string[]; liveSet?: string | null; /** Chosen for the teacher (lib/chooseInteraction.ts), and why. */ chosen?: { by: 'auto'; note: InteractionNote } }) {
  const main = fam[0];
  const patch: Partial<Task> = { ...interactionPatch(main, fam.length, to), interactionBy: o.chosen?.by ?? 'teacher', interactionNote: o.chosen?.note ?? null };
  // The instruction says pairs, and the class has some: those, not its groups of four.
  const paired = to === 'groups' && o.chosen?.note.pairs && !main.grouping ? o.sets.find((s) => isPairs(s)) : undefined;
  if (paired) patch.grouping = paired.id;
  if (to === 'groups' && !o.file) {
    let set = o.sets.find((s) => s.id === main.grouping) ?? (main.dist?.mode === 'role' ? o.sets.find((s) => s.id === main.dist!.groupSetId) : undefined) ?? paired ?? o.sets.find((s) => s.id === o.liveSet) ?? o.sets[0];
    const who = hereOr(o.here, o.learners), live = who.length < o.learners.length || !!o.here?.length;
    if (set?.auto && live && (who.some((id) => !set!.groups.some((g) => g.members.includes(id))) || aloneNow(set.groups, who).length)) {
      const groups = pairsForNow(set.groups, who);
      await saveGroupSet(classId, set.id, { groups, auto: true });
      set = { ...set, groups };
    }
    // The teacher's own groups stay as they are: with somebody alone in them now, this lesson has its own.
    if (set && !set.auto && o.here?.length && aloneNow(set.groups, who).length && !communicativeIn(main.content).length) {
      const groups = withCompany(set.groups, who), name = `${set.name.replace(/ \(this lesson\)$/, '')} (this lesson)`;
      const made = await addGroupSet(classId, { name, groups, auto: true });
      set = { id: made.id, name, groups, auto: true };
      patch.grouping = set.id;
    }
    if (!set && who.length > 1) {
      const groups = autoGroups(who, 2, 'Pair');
      const made = await addGroupSet(classId, { name: 'Pairs', groups, ...(live ? { auto: true } : {}) });
      set = { id: made.id, name: 'Pairs', groups };
      patch.grouping = set.id;
    }
    const dist: Dist | null | undefined = patch.dist ?? main.dist;
    if (set && fam.length > 1 && (!dist || dist.mode === 'random' || (dist.mode === 'pick' && !Object.keys(dist.picks ?? {}).length))) patch.dist = { mode: 'role', groupSetId: set.id, roleMap: fam.map((t) => t.id) };
    // Partners get their versions by the groups they are in now.
    else if (set && fam.length > 1 && dist?.mode === 'role' && dist.groupSetId !== set.id) patch.dist = givenBy(dist, set.id);
  }
  await Promise.all([
    ...fam.slice(1).map((t) => setTaskFlags(classId, itemId, t.id, { interaction: to, ...(patch.grouping ? { grouping: patch.grouping } : {}) })),
    setTaskFlags(classId, itemId, main.id, patch),
  ]);
}
