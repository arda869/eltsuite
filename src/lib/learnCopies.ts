import { standing } from './keptPlaces';
import { useEffect, useRef, useState } from 'react';
import { getDoc } from 'firebase/firestore';
import { answerKeyOf, changedAnswers, isLearnerCopy, learnerCopy, mergeAnswer, readAnswers } from './copies';
import { sharedAnswers, useBeHere, useCopy, useCopyAnswers, useMyPlace, type Me } from './copyStore';
import { assessCopy } from './assessment';
import type { ResponseSaveQueue } from './responseSaveQueue';
import { taughtNext, type Taught } from './teacherChanged';
import { answerRef, isAnswered, type AnswerDoc, type AnswerKey, type Response, type Responses, type Task } from './tasks';

// The learner's side of the copies. In a shared copy (the whole class, or their group) everything they
// write is in the copy. On their own, their answers are kept as always, and the copy only carries them to
// a teacher who opens it, and brings back what the teacher types there.

type Input = {
  classId: string; itemId: string; task: Task | undefined; me: Me | null; on: boolean;
  /** This learner's own answers, once they have loaded, and how one is changed. */
  ready: boolean; own: Responses; checked: boolean; change: (id: string, v: Response) => void;
};
export function useLearnCopies(o: Input) {
  const main = o.task ? o.task.family ?? o.task.id : '', version = o.task?.id ?? '', uid = o.me?.uid ?? '';
  const place = useMyPlace(o.classId, main, uid, o.on);
  const shared = o.on && !!place;
  const copyId = place ?? learnerCopy(uid);
  const live = o.on && place !== undefined && !!uid;
  const { ready, data, pointers } = useCopy(o.classId, main, copyId, live);
  const typing = useCopyAnswers({ classId: o.classId, taskId: main, copyId: live ? copyId : '', versionId: version, uid, saved: data?.r?.[version], ready });
  const { move, point } = useBeHere(o.classId, main, copyId, o.me, live);

  // On their own: what they write goes to the copy, and what the teacher writes there comes to them.
  // `agreed` is the last answer both sides had, so two changes at once are put together.
  const [taught, setTaught] = useState<Taught | null>(null);
  const agreed = useRef<{ of: string; r: Responses }>({ of: '', r: {} });
  const of = `${main}:${version}:${copyId}`;
  const change = useRef(o.change);
  change.current = o.change;
  useEffect(() => {
    if (!live || shared || !ready || !o.ready) return;
    const there = readAnswers(data?.r?.[version]);
    if (agreed.current.of !== of) agreed.current = { of, r: { ...there } }; // their own answers are the ones that count
    const a = agreed.current.r;
    let taken = false;
    if (typing.settled && !o.checked) for (const q of changedAnswers(there, a)) {
      const next = mergeAnswer(a[q], o.own[q], there[q]) as Response;
      a[q] = there[q];
      if (changedAnswers({ [q]: o.own[q] }, { [q]: next }).length) {
        taken = true; change.current(q, next);
        const by = data?.r?.[version]?.[answerKeyOf(q)]?.b;
        if (by && by !== uid) setTaught((t) => taughtNext(t, q, by, o.own, next));
      }
    }
    if (taken) return; // this runs again with the new answers
    for (const q of changedAnswers(a, o.own)) { a[q] = o.own[q]; typing.write(q, o.own[q] ?? null); }
  }, [live, shared, ready, o.ready, o.own, o.checked, data, version, of, typing.settled]); // eslint-disable-line react-hooks/exhaustive-deps

  // A group that has checked its copy: everyone in it gets the key.
  const done = shared && !!data?.done?.[version];
  const [key, setKey] = useState<{ of: string; key: AnswerKey } | null>(null), readFor = useRef('');
  // Read again when the teacher puts a right answer right.
  const changed = o.task?.updatedAt?.toMillis?.() ?? 0;
  useEffect(() => {
    if (!done) return;
    let on = true;
    const timer = window.setTimeout(() => { assessCopy(o.classId, o.itemId, version, 'read').then((r) => { if (on && r.key) setKey({ of, key: r.key }); }).catch(() => {}); }, readFor.current === of ? 600 : 0);
    readFor.current = of;
    return () => { on = false; window.clearTimeout(timer); };
  }, [done, of, changed, o.classId, o.itemId, version]);
  return {
    shared, place: shared ? place : null, group: shared && !!place && place.startsWith('g-'), ready: !o.on || (place !== undefined && (!shared || ready)),
    responses: typing.responses, write: typing.write, settled: typing.settled, done, key: done && key?.of === of ? key.key : null,
    /** What the teacher has just changed in this learner's own copy. */ taught: shared ? null : taught,
    people: data?.p ?? {}, boards: data?.board, finals: data?.final, move, point, pointers, visiting: !shared && isLearnerCopy(copyId) && Object.values(data?.p ?? {}).some((p) => p.teacher),
  };
}

/** Whether everybody of a group is in its copy, or has had a moment to get there. The screens of a group change one after
 *  another, so who is there first isn't yet who somebody is working with. `place`: the group's copy; '' without one. */
export function useGroupIn(place: string, missing: boolean) {
  const [waited, setWaited] = useState('');
  useEffect(() => {
    setWaited('');
    if (!place) return;
    const t = window.setTimeout(() => setWaited(place), 3000);
    return () => window.clearTimeout(t);
  }, [place]);
  return !missing || waited === place;
}

/** After the lesson, what a learner wrote with their group or class becomes theirs to go back to, unless
 *  they have answers of their own. */
export function useKeepShared(o: { classId: string; itemId: string; uid: string; learnerId: string; tasks: Task[]; on: boolean; saves: ResponseSaveQueue; /** They are the learner's own from now on: shown at once on an open task. */ kept: (taskId: string, answers: Responses) => void }) {
  const show = useRef(o.kept);
  show.current = o.kept;
  const contents = useRef(o.tasks);
  contents.current = o.tasks;
  const looked = useRef(new Set<string>());
  const { classId, itemId, uid, learnerId, saves } = o;
  const list = o.on ? o.tasks.filter((t) => !t.locked && t.kind !== 'section' && !t.exam).map((t) => `${t.id}|${t.family ?? t.id}`).join() : '';
  useEffect(() => {
    // A lesson is being taught (again): look once more when it is over.
    if (!list) return looked.current.clear();
    if (!classId || !uid) return;
    for (const entry of list.split(',')) {
      if (looked.current.has(entry)) continue;
      looked.current.add(entry);
      const [taskId, main] = entry.split('|');
      void (async () => {
        const saved = readAnswers(await sharedAnswers(classId, main, taskId, uid));
        // An answer to an option taken out since is no answer (keptPlaces.ts).
        const wrote = (r: Responses) => Object.values(standing(contents.current.find((t) => t.id === taskId)?.content, r)).some(isAnswered);
        if (!wrote(saved) || saves.hasUnsaved(taskId)) return;
        const mine = (await getDoc(answerRef(classId, taskId, uid))).data() as AnswerDoc | undefined;
        if (mine?.checked || wrote(mine?.responses ?? {})) return;
        saves.update({ learnerUid: uid, learnerId, itemId, taskId }, saved);
        show.current(taskId, saved);
      })().catch(() => {});
    }
  }, [list, classId, itemId, uid, learnerId, saves]);
}
