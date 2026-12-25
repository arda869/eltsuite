import { useState } from 'react';
import { updateItem, type Item } from '../lib/classes';
import { setTaskFlags, type Task } from '../lib/tasks';
import { ask } from '../lib/ask';
import { useRuns, examScope, settleExam } from '../lib/exam';
import { minutesFrom } from '../lib/examResults';
import { useExamsSettled } from '../lib/examMarks';

// Task settings for an exam made before exams went: its time limit, and releasing the results.
export function ExamSettings({ classId, item, task }: { classId: string; item: Item; task: Task }) {
  const whole = item.type === 'exam';
  const scope = examScope(item, task);
  const runs = useRuns(classId, scope?.id);
  const done = runs.filter((r) => r.submittedMs).length;
  const minutes = whole ? item.exam?.minutes ?? null : task.exam?.minutes ?? null;
  const setMinutes = (m: number | null) => (whole ? updateItem(classId, item.id, { exam: { minutes: m } }) : setTaskFlags(classId, item.id, task.id, { exam: { ...(task.exam ?? {}), minutes: m } }));
  // Kept when the teacher has finished typing: on the way from 60 to 90 it says 9, and an exam with nine minutes
  // would close for everyone who has written longer.
  const [typed, setTyped] = useState<string | null>(null);
  const keepMinutes = () => {
    if (typed === null) return;
    const next = minutesFrom(typed);
    setTyped(null);
    if (next !== undefined && next !== minutes) void setMinutes(next);
  };
  const released = !!scope?.released;
  useExamsSettled(classId, scope ? [{ scope: scope.id, itemId: item.id, minutes, released: scope.released }] : [], !!scope);
  // Releasing marks the exam once more, with the answer key as it is now, and puts the scores on the learners' answers.
  const release = async (v: boolean) => {
    await (whole ? updateItem(classId, item.id, { examReleased: v }) : setTaskFlags(classId, item.id, task.id, { examReleased: v }));
    if (v && scope) await settleExam(classId, scope.id, item.id, true).catch((error) => console.error('Could not mark the exam', error));
  };
  // A task keeps exam mode until the teacher takes it off. It can't be put on a task any more.
  const stop = async () => {
    if (await ask('Take exam mode off this task? Learners can then check their answers and see the right ones. You can’t undo this.', { ok: 'Take it off' })) await setTaskFlags(classId, item.id, task.id, { exam: null, examReleased: false });
  };
  return (
    <div className="exam-set">
      <h2>Exam</h2>
      {whole ? (
        <span className="hint">This whole lesson is an exam.</span>
      ) : (
        <label className="switch-row">
          <span>
            Exam mode for this task
            <span className="hint">A Start button and a timer. No checking, and answers lock once they’re handed in</span>
          </span>
          <input type="checkbox" checked={!!task.exam} onChange={() => void stop()} />
        </label>
      )}
      {scope && (
        <>
          <label className="check-row">
            Time limit
            <input inputMode="numeric" style={{ width: 52 }} value={typed ?? minutes ?? ''} placeholder="none" onChange={(e) => setTyped(e.target.value)} onBlur={keepMinutes} onKeyDown={(e) => { if (e.key === 'Enter') keepMinutes(); }} />
            minutes
          </label>
          <span className="hint">
            {runs.length} started · {done} handed in. Each learner has one go.
          </span>
          <button type="button" className={'btn small-btn' + (released ? '' : ' primary')} style={{ alignSelf: 'flex-start' }} onClick={() => void release(!released)}>
            {released ? 'Results released · take back' : 'Release the results'}
          </button>
        </>
      )}
    </div>
  );
}
