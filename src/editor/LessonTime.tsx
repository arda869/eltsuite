import { useMemo } from 'react';
import { lessonTime, minutesOf, stagesOf, timeSaid, type PlanTask } from '../lib/lessonPlan';
import { useLessonPlan } from '../lib/lessonPlanStore';
import '../components/lesson-time.css';

// How long the lesson takes, roughly. A task's minutes are its minutes in the lesson plan (lib/lessonPlan.ts), so what is
// typed there, or filled in by AI, is here too, and a copy of the lesson keeps them. Only teachers can read the plan.
export function useLessonTime(classId: string, itemId: string, tasks: PlanTask[], on: boolean) {
  const { plan, state, saving, change } = useLessonPlan(classId, itemId, on);
  const time = useMemo(() => lessonTime(plan, stagesOf(tasks)), [plan, tasks]);
  const ready = on && state === 'ready';
  return {
    /** Under the list of tasks: nothing until one task has its minutes. */
    line: ready && time.total > 0 ? <p className="lesson-time" role="status">{timeSaid(time).map((x, i) => <span key={i}>{x}</span>)}</p> : null,
    /** In the task's settings. A version of a task takes as long as the task. */
    setting: (id: string) => (ready ? <section className="lesson-setting" data-setting="time">
      <h3>Time</h3>
      <label className="task-minutes"><span>About</span><input key={id} inputMode="numeric" maxLength={3} aria-label="Minutes for this task" placeholder="–" value={plan.stages[id]?.minutes ?? ''} onChange={(e) => change({ stages: { [id]: { minutes: minutesOf(e.target.value.replace(/\D/g, '')) } } })} /><span>minutes</span></label>
      <p className="tp-note" role={saving === 'error' ? 'alert' : undefined}>{saving === 'error' ? 'We couldn’t save the minutes just now. Check your connection. The minutes will be saved with your next change.' : 'A rough guide for you. The lesson plan shows the same minutes. Learners never see them.'}</p>
    </section> : null),
  };
}
