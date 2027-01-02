import { markingAgain } from '../lib/markingAgain';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { assessTask } from '../lib/assessment';
import type { Item } from '../lib/classes';
import { examWord } from '../lib/itemKind';
import { examSays, partLabel, partResult, tidy } from '../lib/lessonEnd';
import { pointsOf, useMyAnswersState } from '../lib/reports';
import type { Task } from '../lib/tasks';
import { tr } from '../lib/terms';
import { toCorrect } from '../lib/toCorrect';
import { EndPage } from './EndPage';

/** A test or an exam once it is handed in, and once its results are shared. */
export function ExamEnd({ classId, uid, name, item, tasks, shared, young, late, onBack }: {
  classId: string; uid: string; name: string; item: Item; tasks: Task[]; /** The teacher has shared the results. */ shared: boolean; young: boolean;
  /** The time ran out: 'over', or 'cut' when the last words came too late to be saved. */ late: '' | 'over' | 'cut'; onBack: () => void;
}) {
  const word = examWord(item);
  const { list, loaded, error } = useMyAnswersState(shared ? classId : '', uid);
  const work = useMemo(() => tasks.filter((t) => t.kind !== 'section'), [tasks]);
  const mine = (id: string) => list.find((a) => a.itemId === item.id && a.taskId === id);
  // Sharing the results marks every part. One that isn't marked a moment later is asked for from here.
  const missing = shared && loaded && !error ? work.filter((t) => t.content && mine(t.id) && !mine(t.id)!.checked).map((t) => t.id).join(' ') : '';
  const [asked, setAsked] = useState('');
  useEffect(() => {
    if (!missing || asked === missing) return;
    let on = true;
    const t = window.setTimeout(() => void Promise.allSettled(missing.split(' ').map((id) => assessTask(classId, item.id, id))).then(() => on && setAsked(missing)), 1500);
    return () => { on = false; window.clearTimeout(t); };
  }, [missing, asked, classId, item.id]);
  const parts = work.flatMap((t, i) => { const r = shared && loaded ? partResult(t, mine(t.id), pointsOf) : null; return r ? [{ t, i, r }] : []; });
  const { score, total, text } = examSays(parts.map((p) => p.r));
  const first = name.trim().split(' ')[0], view = !shared ? 'in' : error ? 'stuck' : !loaded || markingAgain(item) || (missing && asked !== missing) ? 'wait' : 'ready';
  const back = <Link className={'btn' + (view === 'stuck' ? '' : ' primary')} to="/">Back to my class</Link>;
  return (
    <div className="frame-inner"><div className="frame-body">
      <EndPage young={young} now={view} cheer
        ring={view === 'in' || (view === 'ready' && !total) ? 'tick' : view === 'ready' ? { done: score, of: total, says: `${tidy(score)}/${tidy(total)}` } : undefined}
        title={view === 'in' ? `Your ${word} is handed in, ${first}` : view === 'wait' ? 'One moment…' : view === 'stuck' ? 'We couldn’t load your results' : `Your results, ${first}`}
        say={view === 'in' ? <>
          {late && <p>Your time is up, so we handed in your {word}.</p>}
          {late === 'cut' && <p>{tr('The last words you wrote here came too late to be saved. Tell your teacher.')}</p>}
          <p>{tr(`Your teacher has your ${word}. When your teacher shares the results, you will see them here.`)}</p>
        </> : <p>{view === 'wait' ? 'Getting your results…' : view === 'stuck' ? 'Your work is safe. Check your internet, then try again.' : tr(text)}</p>}
        lists={view === 'ready' ? [{ title: 'Each part', rows: parts.map(({ t, i, r }) => ({ id: t.id, label: t.title.trim() || `Part ${i + 1}`, says: toCorrect(mine(t.id)).length ? 'Corrections not sent yet' : partLabel(r), to: `/learn/${item.id}?task=${encodeURIComponent(t.id)}` })) }] : []}
        acts={<>
          {view === 'stuck' && <button type="button" className="btn primary" onClick={() => window.location.reload()}>Try again</button>}
          {view !== 'wait' && back}
          {view !== 'ready' && <button type="button" className="btn" onClick={onBack}>Look at the tasks again</button>}
        </>} />
    </div></div>
  );
}
