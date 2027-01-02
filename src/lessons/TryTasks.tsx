import './themeLayers.css';
import { useEffect, useState } from 'react';
import { PictureCredits } from '../components/PictureCredits';
import { TaskRenderer, questionCount } from '../components/TaskRenderer';
import { InstrView } from '../editor/InstrEditor';
import { afterCheck, buzz } from '../lib/buzz';
import type { LessonStyle } from '../lib/lessonStyle';
import { keyWithSame } from '../lib/keptPlaces';
import { creditedIn } from '../lib/pictureCredits';
import { questionIds, scoreTask, type AnswerKey, type Responses } from '../lib/questions';
import { rightSay } from '../lib/rightSay';
import type { SharedTask } from '../lib/sharing';
import { ExamPartLine } from './examStyle';
import { YoungInstr } from './young';

// Tasks to try without a class, as learners have them: a lesson a colleague shared (SharedPage.tsx) and one a teacher
// shared with a learner in a chat (LearnerLessonFile.tsx). Nothing is saved.

/** The list of tasks, with its section headings. `cur` counts the tasks only. */
export function TaskPicks({ tasks, cur, setCur }: { tasks: SharedTask[]; cur: number; setCur: (i: number) => void }) {
  const shown = tasks.filter((t) => t.data.kind !== 'section');
  return (
    <nav className="task-list" aria-label="Tasks">
      {tasks.map((x) => {
        if (x.data.kind === 'section') return <span key={x.id} className="section-label">{String(x.data.title || '')}</span>;
        const i = shown.indexOf(x);
        return (
          <div key={x.id} className={'task-row' + (i === cur ? ' on' : '')}>
            <button type="button" className="task-pick" aria-current={i === cur ? 'step' : undefined} onClick={() => setCur(i)}>
              <span className="n">{i + 1}</span>
              <span>{String(x.data.title || 'Untitled task')}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}

// One task to try: answer it like a learner, check, try again. Nothing is saved.
// all: on the last task, every task shared, for the credits of their pictures.
/** What was answered in a task, kept while the page is open. */
export type Tried = { responses: Responses; checked: AnswerKey | null };
export function PlayTask({ t, space, all, look, kept, ask }: { /** The answers, for somebody whose browser doesn’t have them: asked for with theirs. */ ask?: (taskId: string, responses: Responses) => Promise<AnswerKey>; /** What was tried in each task, for coming back to one. */ kept?: Map<string, Tried>;  t: SharedTask; space: string; all?: SharedTask[]; /** The lesson’s style (Young learner, Exam Prep) and the task’s number in it. */ look?: { style: LessonStyle; n: number } }) {
  const [responses, setResponses] = useState<Responses>(kept?.get(t.id)?.responses ?? {});
  const [checked, setChecked] = useState<AnswerKey | null>(kept?.get(t.id)?.checked ?? null);
  const qs = questionIds(t.data.content ?? null);
  const key = keyWithSame(t.data.content, checked ?? ((t.key ?? {}) as AnswerKey)), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const check = async () => {
    setBusy(true); setFailed(false);
    try { const right = ask ? keyWithSame(t.data.content, await ask(t.id, responses)) : key; buzz(afterCheck(scoreTask(qs, right, responses))!); setChecked(right); }
    catch { setFailed(true); }
    setBusy(false);
  };
  useEffect(() => void kept?.set(t.id, { responses, checked }), [kept, t.id, responses, checked]);
  const score = checked ? scoreTask(qs, key, responses) : null;
  const said = <InstrView classId={space} doc={t.data.instrDoc} text={String(t.data.instructions ?? '')} />;
  return (
    <div className="frame-inner">
      <div className="frame-head">
        {look?.style === 'exam' && <ExamPartLine n={look.n} count={questionCount(t.data.content)} />}
        <h1 className="task-title">{look?.style === 'young' && <span className="yl-activity-number" aria-hidden="true">{look.n}</span>}{String(t.data.title || 'Untitled task')}</h1>
        {look?.style === 'young' && (t.data.instrDoc || t.data.instructions) ? <YoungInstr content={t.data.content} icon={t.data.ylIcon} instructions={t.data.instructions}>{said}</YoungInstr> : said}
      </div>
      <div className="frame-body">
        <div className="doc">
          <TaskRenderer content={t.data.content ?? null} responses={responses} onChange={(id, r) => !checked && !busy && setResponses((x) => ({ ...x, [id]: r }))} results={checked} classId={space} layout={t.data.layout ?? 'single'} colScroll={t.data.colScroll ?? 'separate'} gaps={t.data.print?.gap} />
        </div>
        {all && <PictureCredits contents={creditedIn(all.map((x) => x.data))} />}
      </div>
      {qs.length > 0 && (
        <div className="shv-foot">
          {checked ? (
            <>
              <strong>{score!.total ? rightSay(score!.score, score!.total) : 'Done'}</strong>
              <button type="button" className="btn" onClick={() => (setChecked(null), setResponses({}))}>Try again</button>
            </>
          ) : (
            <>
              <span role={failed ? 'alert' : undefined}>{failed ? 'We couldn’t check your answers just now. Check your connection and try again. Your answers are still here.' : kept || Object.keys(responses).length ? 'Only you see your answers.' : 'Answer as a learner. Only you see your answers.'}</span>
              <button type="button" className="btn" disabled={!Object.keys(responses).length || busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check answers'}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
