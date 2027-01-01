import { useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { ask, tell } from '../lib/ask';
import { updateItem, type Item } from '../lib/classes';
import { examScope, loadRuns, settleExam, timeLeft } from '../lib/exam';
import { releaseQuestion, withExamMarks, type ExamMarks } from '../lib/examResults';
import { db } from '../lib/firebase';
import { itemNeeds } from '../lib/needs';
import { serverNow } from '../lib/serverTime';
import { setTaskFlags, type AnswerDoc, type Task } from '../lib/tasks';

/** Who is still taking a test and what isn't marked in it, as it is now. */
async function beforeRelease(classId: string, item: Item, scope: NonNullable<ReturnType<typeof examScope>>, task?: Task) {
  const load = () => Promise.all([
    loadRuns(classId, scope.id),
    getDocs(query(collection(db, 'classes', classId, 'answers'), where('itemId', '==', item.id))),
    getDocs(query(collection(db, 'classes', classId, 'examMarks'), where('scope', '==', scope.id))),
  ]);
  let [runs, answers, marks] = await load();
  // Handed in and not marked by the server yet, or the time is over: that comes first, so the question knows what is left.
  const over = (r: (typeof runs)[number]) => !r.waits && timeLeft(r, scope.minutes, serverNow()) === 0;
  if (runs.some((r) => (r.submittedMs ? !marks.docs.some((m) => m.data().learnerUid === r.uid) : over(r)))) { await settleExam(classId, scope.id, item.id); [runs, answers, marks] = await load(); }
  const all = withExamMarks(answers.docs.map((d) => d.data() as AnswerDoc), marks.docs.map((d) => d.data() as ExamMarks));
  return {
    handedIn: runs.filter((r) => r.submittedMs || over(r)).length,
    writing: runs.filter((r) => !r.submittedMs && !over(r)).map((r) => r.name ?? ''),
    unmarked: itemNeeds(task ? all.filter((a) => a.taskId === task.id) : all, item).mark,
  };
}

/** Releases the results of a test or an exam, or hides them again: in its settings and in Reports. `again`: how many were
 *  opened again after the release and handed in since. */
export function ReleaseResults({ classId, item, task, again = 0, main = true }: { classId: string; item: Item; task?: Task; again?: number; /** The coloured button while the results wait. */ main?: boolean }) {
  const [busy, setBusy] = useState(false), scope = examScope(item, task);
  if (!scope) return null;
  // Releasing marks the test once more, with the answer key as it is now, and puts the scores and the teachers' marks
  // on the learners' answers. Taking them back keeps those marks from the learners again.
  const set = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const now = await beforeRelease(classId, item, scope, scope.kind === 'task' ? task : undefined);
        if (!(await ask(releaseQuestion({ title: scope.title || 'Untitled', word: scope.word, ...now }), { ok: 'Release the results', stay: !now.handedIn || now.writing.length + now.unmarked > 0 }))) return;
      }
      await (scope.kind === 'item' ? updateItem(classId, item.id, { examReleased: on }) : setTaskFlags(classId, item.id, task!.id, { examReleased: on }));
      await settleExam(classId, scope.id, item.id, on).catch((error) => console.error('We couldn’t mark the test', error));
    } catch (e) {
      console.error(e);
      tell(`We couldn’t ${on ? 'release' : 'hide'} the results. Check your connection and try again. Nothing has changed.`);
    } finally { setBusy(false); }
  };
  return <>
    {scope.released && again > 0 && <button type="button" className="btn small-btn primary exam-release" disabled={busy} onClick={() => void set(true)}>
      Release {again === 1 ? '1 more result' : `${again} more results`}
    </button>}
    <button type="button" className={'btn small-btn exam-release' + (scope.released || !main ? '' : ' primary')} disabled={busy} onClick={() => void set(!scope.released)}>
      {scope.released ? 'Results released · hide again' : 'Release the results'}
    </button>
  </>;
}
