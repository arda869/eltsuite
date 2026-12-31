import { useState } from 'react';
import { updateItem, type Item } from '../lib/classes';
import { setTaskFlags, type Task } from '../lib/tasks';
import { ask, tell } from '../lib/ask';
import { isTest } from '../lib/itemKind';
import { makeTest, stopTest } from '../lib/testChoice';
import { tr } from '../lib/terms';
import { ExtraTimes } from './ExtraTime';
import { UiIcon } from './UiIcon';
import { loadRuns, useRuns, examScope, settleExam } from '../lib/exam';
import { cutBy, cutQuestion, minutesFrom } from '../lib/examResults';
import { serverNow, useServerOffset } from '../lib/serverTime';
import { useExamsSettled } from '../lib/examMarks';

// Test, under Checking in self-practice: the switch, then the time limit, extra time and releasing the results. An exam
// made before exams went has the same settings under Exam, without the switch.
export function ExamSettings({ classId, item, task, roster }: { classId: string; item: Item; task: Task; roster: { id: string; name: string }[] }) {
  const whole = item.type === 'exam', test = isTest(item), old = !test && (whole || !!task.exam);
  const [turning, setTurning] = useState(false);
  const turn = async () => {
    setTurning(true);
    await (test ? stopTest(classId, item) : makeTest(classId, item)).catch(() => tell('We couldn’t change this. Check your connection and try again.'));
    setTurning(false);
  };
  const scope = examScope(item, task);
  const runs = useRuns(classId, scope?.id);
  const done = runs.filter((r) => r.submittedMs).length;
  // Opened again after the release and handed in since: released once more, together.
  const again = runs.filter((r) => r.held && r.submittedMs).length;
  const minutes = whole ? item.exam?.minutes ?? null : task.exam?.minutes ?? null;
  const setMinutes = (m: number | null) => (whole ? updateItem(classId, item.id, { exam: { ...(item.exam ?? {}), minutes: m } }) : setTaskFlags(classId, item.id, task.id, { exam: { ...(task.exam ?? {}), minutes: m } }));
  // Kept when the teacher has finished typing: on the way from 60 to 90 it says 9, and an exam with nine minutes
  // would close for everyone who has written longer.
  const [typed, setTyped] = useState<string | null>(null);
  useServerOffset(); // who has had longer is told by the server's clock
  const keepMinutes = async () => {
    if (typed === null) return;
    const next = minutesFrom(typed);
    setTyped(null);
    if (next === undefined || next === minutes) return;
    const cut = next && scope ? cutBy(await loadRuns(classId, scope.id).catch(() => runs), minutes, next, serverNow()) : [];
    if (cut.length && !(await ask(cutQuestion(cut, next!), { ok: 'Change it and hand in', danger: true }))) return;
    await setMinutes(next);
  };
  const scripts = !!(whole ? item.exam : task.exam)?.scripts;
  const setScripts = (on: boolean) => { const exam = { ...((whole ? item.exam : task.exam) ?? {}), minutes, scripts: on }; void (whole ? updateItem(classId, item.id, { exam }) : setTaskFlags(classId, item.id, task.id, { exam })); };
  const released = !!scope?.released;
  useExamsSettled(classId, scope ? [{ scope: scope.id, itemId: item.id, minutes, released: scope.released }] : [], !!scope);
  // Releasing marks the exam once more, with the answer key as it is now, and puts the scores and the teachers' marks
  // on the learners' answers. Taking them back keeps those marks from the learners again.
  const release = async (v: boolean) => {
    await (whole ? updateItem(classId, item.id, { examReleased: v }) : setTaskFlags(classId, item.id, task.id, { examReleased: v }));
    if (scope) await settleExam(classId, scope.id, item.id, v).catch((error) => console.error('We couldn’t mark the test', error));
  };
  // A task keeps exam mode until the teacher takes it off. It can't be put on a task any more.
  const stop = async () => {
    if (!(await ask('Turn off exam mode for this task? Learners can then check their answers and see the right ones. You can’t undo this.', { ok: 'Turn off' }))) return;
    await setTaskFlags(classId, item.id, task.id, { exam: null, examReleased: false });
    // Marks kept for its results go to the learners now.
    if (scope) await settleExam(classId, scope.id, item.id, true).catch((error) => console.error('We couldn’t share the marks', error));
  };
  return (
    <div className="exam-set">
      {old && <h2>Exam</h2>}
      {!old ? (
        <label className="tp-row tp-switch">
          <span className="tp-tile" aria-hidden="true"><UiIcon name="timer" size={18} /></span>
          <span className="tp-main">
            <span className="tp-label">Test</span>
            <span className="tp-sub">{tr('For all the tasks in this self-practice. Learners have one try, and see no marks or answers until you release them.')}</span>
          </span>
          <input type="checkbox" className="switch" checked={test} disabled={turning} onChange={() => void turn()} />
        </label>
      ) : whole ? (
        <span className="hint">This whole lesson is an exam.</span>
      ) : (
        <label className="switch-row">
          <span>
            Exam mode for this task
            <span className="hint">Learners press Start and see a timer. They can’t check answers, or change their answers after they hand in</span>
          </span>
          <input type="checkbox" checked={!!task.exam} onChange={() => void stop()} />
        </label>
      )}
      {scope && (
        <>
          <label className="check-row">
            Time limit
            <input inputMode="numeric" style={{ width: 52 }} value={typed ?? minutes ?? ''} placeholder="none" onChange={(e) => setTyped(e.target.value)} onBlur={() => void keepMinutes()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); /* or the same Enter would answer the question it asks */ void keepMinutes(); } }} />
            minutes
          </label>
          <label className="switch-row">
            <span>
              Allow scripts as support
              <span className="hint">Learners who have “Script with sound and video” in their support can open it in this {scope.word}. Leave this off if the {scope.word} checks listening.</span>
            </span>
            <input type="checkbox" checked={scripts} onChange={(e) => setScripts(e.target.checked)} />
          </label>
          <span className="hint">
            {runs.length} started · {done} handed in. Each learner can take the {scope.word} once.
          </span>
          {minutes && <ExtraTimes classId={classId} scope={{ ...scope, minutes }} itemId={item.id} runs={runs} roster={roster} />}
          {released && again > 0 && <button type="button" className="btn small-btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void release(true)}>
            Release {again === 1 ? '1 more result' : `${again} more results`}
          </button>}
          <button type="button" className={'btn small-btn' + (released ? '' : ' primary')} style={{ alignSelf: 'flex-start' }} onClick={() => void release(!released)}>
            {released ? 'Results released · hide again' : 'Release the results'}
          </button>
        </>
      )}
    </div>
  );
}
