import { isGuestTab } from '../lib/proxy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import type { Item } from '../lib/classes';
import { isSelfPractice } from '../lib/itemKind';
import { loadMyRun } from '../lib/exam';
import { endLabel, taskEnd } from '../lib/lessonEnd';
import { lessonWork, tasksDone, tasksSay, unitDone } from '../lib/lessonWork';
import { useMyAnswersState } from '../lib/reports';
import type { ResponseSaveQueue } from '../lib/responseSaveQueue';
import type { Task } from '../lib/tasks';
import { tr } from '../lib/terms';
import { YoungBuddy } from './young';
import './lessonEnd.css';

// After the last task: what is done, what is still to do, and the way back to the class. It says
// nothing is done until the learner's last answers are saved, and finishing locks nothing.
export function LessonEnd({ classId, uid, learnerId, name, item, tasks, closed, saves, young, onBack }: {
  classId: string; uid: string; learnerId: string; name: string; item: Item;
  tasks: (Task & { needsLevel?: boolean })[]; closed: number; saves: ResponseSaveQueue; young: boolean; onBack: () => void;
}) {
  const [saved, setSaved] = useState<'saving' | 'yes' | 'no'>('saving');
  const [runs, setRuns] = useState<Record<string, boolean> | null>(null);
  const [turn, setTurn] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const work = tasks.filter((t) => t.kind !== 'section' && !t.locked);
  const ids = work.map((t) => t.id).join(' ');

  useEffect(() => {
    let active = true;
    setSaved('saving');
    // Answers written on this device earlier and never saved count too, so send them first.
    for (const t of work) saves.draft(t.id, { learnerUid: uid, learnerId, itemId: item.id, taskId: t.id });
    void saves.flushAll().then((ok) => active && setSaved(ok ? 'yes' : 'no'));
    const exams = work.filter((t) => t.exam);
    void Promise.all(exams.map(async (t) => [t.id, !!(await loadMyRun(classId, 't_' + t.id, uid))?.submittedMs] as const))
      .then((list) => active && setRuns(Object.fromEntries(list)), () => active && setRuns({}));
    return () => { active = false; };
  }, [classId, uid, item.id, ids, saves, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const again = () => setTurn((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);

  const { list, loaded, error } = useMyAnswersState(saved === 'yes' ? classId : '', uid);
  // The tasks with something to do, counted as the learner's Home counts them (lib/lessonWork).
  const { count, todo, answered } = useMemo(() => {
    // An exam's own task is done once its run is handed in, whatever its answers say yet.
    const mine = [...list.filter((a) => a.itemId === item.id), ...work.filter((t) => runs?.[t.id]).map((t) => ({ learnerUid: uid, learnerId, itemId: item.id, taskId: t.id, responses: {}, checked: true }))];
    const units = lessonWork(item.id, 0, work.filter((t) => t.content))?.units ?? [], at = (t: Task) => units.find((u) => u.t.includes(t.id));
    const rows = work.flatMap((t) => { const u = at(t); return u ? [{ t, end: taskEnd(t, mine.find((a) => a.taskId === t.id), !!runs?.[t.id]), done: unitDone(u, mine) }] : []; });
    return { count: tasksDone(units, mine, learnerId), todo: rows.filter((r) => !r.done), answered: rows.some((r) => r.end.answered > 0) };
  }, [ids, tasks, list, runs]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = saved === 'yes' && loaded && !error && runs !== null;
  const { done, of } = count;
  const all = !todo.length;
  const first = name.trim().split(' ')[0];
  const noun = isSelfPractice(item.type) ? 'self-practice' : 'lesson';
  const view = ready ? 'ready' : saved === 'no' || error ? 'stuck' : 'wait';
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.closest('.le')?.scrollIntoView({ block: 'nearest' }); }, [view]);

  const r = 44, c = 2 * Math.PI * r;
  return (
    <div className="frame-inner">
      <div className="frame-body">
        <section className="le" aria-labelledby="le-h">
          {view === 'ready' && (young ? <YoungBuddy mood={all ? 'cheer' : 'happy'} size={96} /> : (
            <span className={'le-ring' + (all ? ' all' : '')} aria-hidden="true">
              <svg width="104" height="104" viewBox="0 0 104 104">
                <circle cx="52" cy="52" r={r} className="le-ring-bg" />
                <circle cx="52" cy="52" r={r} className="le-ring-fg" strokeDasharray={c} strokeDashoffset={of ? c * (1 - done / of) : 0} />
              </svg>
              {all ? <UiIcon name="check" size={40} /> : <b>{done}/{of}</b>}
            </span>
          ))}
          <h1 id="le-h" ref={heading} tabIndex={-1}>
            {view === 'wait' ? 'One moment…' : view === 'stuck' ? (saved === 'no' ? 'Your last answers aren’t saved yet' : 'We couldn’t load your answers') : all ? `Well done, ${first}` : `You’ve reached the end, ${first}`}
          </h1>
          <div className="le-say" role="status">
            {view === 'wait' ? <p>Saving your answers…</p>
              : view === 'stuck' ? <p>{saved === 'no' ? 'They are safe on this device. Check your internet, then try again.' : 'Your work is safe. Check your internet, then try again.'}</p>
                : <p>
                    {all ? `You’ve finished this ${noun}.` : ''}
                    {of > 0 && ` ${tasksSay(count)}.`}
                    {answered && ' Your answers are saved.'}
                  </p>}
            {view === 'ready' && closed > 0 && <p className="hint">{tr(closed === 1 ? '1 task is still closed. Your teacher will open it later.' : `${closed} tasks are still closed. Your teacher will open them later.`)}</p>}
          </div>
          {view === 'ready' && todo.length > 0 && (
            <div className="le-todo">
              <h2>Still to do</h2>
              <ul>
                {todo.map(({ t, end }) => (
                  <li key={t.id}>
                    <Link to={`/learn/${item.id}?task=${encodeURIComponent(t.id)}`}>
                      <span className="le-t">{t.title.trim() || `Task ${tasks.filter((x) => x.kind !== 'section').indexOf(t) + 1}`}</span>
                      <span className="hint">{endLabel(end)}</span>
                      <Chevron side />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="le-acts">
            {view === 'stuck' && <button type="button" className="btn primary" onClick={() => (error ? window.location.reload() : setTurn((n) => n + 1))}>Try again</button>}
            {view !== 'wait' && !isGuestTab() && <Link className={'btn' + (view === 'ready' ? ' primary' : '')} to="/">Back to my class</Link>}
            <button type="button" className={'btn' + (isGuestTab() && view === 'ready' ? ' primary' : '')} onClick={onBack}>Look at the tasks again</button>
          </div>
        </section>
      </div>
    </div>
  );
}
