import { MARKING_AGAIN, markingAgain } from '../lib/markingAgain';
import { rightSay } from '../lib/rightSay';
import { isGuestTab } from '../lib/proxy';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Item } from '../lib/classes';
import { isSelfPractice, kindNoun, toolOf } from '../lib/itemKind';
import { loadMyRun } from '../lib/exam';
import { endLabel, taskEnd, tidy, type TaskEnd } from '../lib/lessonEnd';
import { filesSent } from '../lib/uploads';
import { mayRecordAgain, unsentTries } from '../pronunciation/keptTries';
import type { SayAnswer } from '../pronunciation/model';
import { sendAtEnd } from '../lib/assessment';
import { sentAsItIs } from '../lib/versions';
import { lessonWork, stillDone, tasksDone, tasksSay, unitDone } from '../lib/lessonWork';
import { pointsOf, useMyAnswersState } from '../lib/reports';
import type { ResponseSaveQueue } from '../lib/responseSaveQueue';
import type { Task } from '../lib/tasks';
import { allSent, toCorrect } from '../lib/toCorrect';
import { tr } from '../lib/terms';
import { EndPage } from './EndPage';

// After the last task: what is done, what is still to do (the first of it is the main button), and the way back to the class. It says
// nothing is done until the learner's last answers are saved, and finishing locks nothing.
// `over`: the teacher has ended the live lesson.
export function LessonEnd({ classId, uid, learnerId, name, item, tasks, closed, saves, young, over = false, onBack }: {
  classId: string; uid: string; learnerId: string; name: string; item: Item;
  tasks: (Task & { needsLevel?: boolean })[]; closed: number; saves: ResponseSaveQueue; young: boolean; over?: boolean; onBack: () => void;
}) {
  const [saved, setSaved] = useState<'saving' | 'yes' | 'no'>('saving');
  const [runs, setRuns] = useState<Record<string, boolean> | null>(null);
  const [turn, setTurn] = useState(0);
  // Recordings made on this device and not sent (src/pronunciation/keptTries.ts).
  const [made, setMade] = useState<{ taskId: string; nodeId: string }[] | null>(null);
  const work = tasks.filter((t) => t.kind !== 'section' && !t.locked);
  const ids = work.map((t) => t.id).join(' ');

  useEffect(() => {
    let active = true;
    setSaved('saving');
    // Answers written on this device earlier and never saved count too, so send them first.
    for (const t of work) saves.draft(t.id, { learnerUid: uid, learnerId, itemId: item.id, taskId: t.id });
    // The lesson is over: what they answered goes to the teacher, with their last words in it. The server has done it
    // already for what was saved by then, so a call that fails or is slow holds nobody up.
    void unsentTries(uid, classId, item.id).then((l) => active && setMade(l));
    // A file on its way belongs to an answer that is written once it is there.
    void filesSent().then(() => saves.flushAll()).then(async (ok) => {
      if (ok && over && active) await Promise.race([sendAtEnd(classId, item.id).catch(() => {}), new Promise((go) => window.setTimeout(go, 5000))]);
      if (active) setSaved(ok ? 'yes' : 'no');
    });
    const exams = work.filter((t) => t.exam);
    void Promise.all(exams.map(async (t) => [t.id, !!(await loadMyRun(classId, 't_' + t.id, uid))?.submittedMs] as const))
      .then((list) => active && setRuns(Object.fromEntries(list)), () => active && setRuns({}));
    return () => { active = false; };
  }, [classId, uid, item.id, ids, saves, turn, over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const again = () => setTurn((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);

  const { list, loaded, error } = useMyAnswersState(saved === 'yes' ? classId : '', uid);
  // The tasks with something to do, counted as the learner's Home counts them (lib/lessonWork).
  const { count, todo, did, answered, sent, back, unsent, toHandIn } = useMemo(() => {
    // An exam's own task is done once its run is handed in, whatever its answers say yet.
    const mine: typeof list = [...stillDone(item, list.filter((a) => a.itemId === item.id)), ...work.filter((t) => runs?.[t.id]).map((t) => ({ learnerUid: uid, learnerId, itemId: item.id, taskId: t.id, responses: {}, checked: true }))];
    // Corrections still to send keep a task under To do.
    const finished = allSent(mine), back = new Map(mine.flatMap((a) => { const q = toCorrect(a)[0]; return q ? [[a.taskId, q] as const] : []; }));
    const units = lessonWork(item.id, 0, work.filter((t) => t.content))?.units ?? [], at = (t: Task) => units.find((u) => u.t.includes(t.id));
    const rows = work.flatMap((t) => { const u = at(t); return u ? [{ t, end: taskEnd(t, mine.find((a) => a.taskId === t.id), !!runs?.[t.id]), done: unitDone(u, finished) }] : []; });
    const sent = mine.filter((a) => !a.checked && a.takenIn && work.some((t) => t.id === a.taskId));
    // What a finished task got. A score the teacher keeps back isn't said, and an exam's waits for its results.
    const got = (t: Task, end: TaskEnd) => {
      const at = sent.find((x) => x.taskId === t.id);
      // Changed since the lesson sent it: there is something to hand in.
      if (at) return sentAsItIs(at) ? 'Sent to your teacher' : endLabel(end);
      const a = mine.find((x) => x.taskId === t.id && x.checked), p = a && t.showScore !== false && (!t.exam || t.examReleased) ? pointsOf([a]) : null;
      return p && p.total + p.blank > 0 && markingAgain(item, t.id) ? MARKING_AGAIN : p && p.total + p.blank > 0 ? (p.byHand ? `${tidy(p.score)} of ${tidy(p.total + p.blank)} points` : rightSay(p.score, Math.round((p.total + p.blank) * 10) / 10)) : end.handIn ? 'Handed in' : 'Done';
    };
    const unsent = new Set((made ?? []).filter((m) => { const a = mine.find((x) => x.taskId === m.taskId); return !a?.checked || mayRecordAgain(a.responses?.[m.nodeId] as unknown as SayAnswer | undefined, a.marks?.[m.nodeId], a.corrections?.[m.nodeId]); }).map((m) => m.taskId));
    const toHandIn = rows.some((r) => !r.done && r.end.state === 'check' && r.end.handIn && !sent.some((x) => x.taskId === r.t.id));
    const first = (r: { t: Task }) => (unsent.has(r.t.id) ? 0 : back.has(r.t.id) ? 1 : 2);
    return { back, unsent, toHandIn, count: tasksDone(units, finished, learnerId), todo: rows.filter((r) => !r.done || unsent.has(r.t.id)).sort((a, b) => first(a) - first(b)), did: rows.filter((r) => r.done && !unsent.has(r.t.id)).map((r) => ({ t: r.t, says: got(r.t, r.end) })), answered: rows.some((r) => r.end.answered > 0), sent: sent.length > 0 && sent.every(sentAsItIs) };
  }, [ids, tasks, list, runs, made, item.remarking]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = saved === 'yes' && loaded && !error && runs !== null && made !== null;
  const { done, of } = count;
  const all = !todo.length, corrections = todo.some((r) => back.has(r.t.id)), recordings = todo.filter((r) => unsent.has(r.t.id)).length;
  const first = name.trim().split(' ')[0];
  const alone = toolOf(item), noun = alone ? kindNoun(item) : isSelfPractice(item.type) ? 'self-practice' : 'lesson';
  // Someone who only spoke in a live lesson has nothing to count: they are thanked.
  const thanks = over && !answered && !done;
  const view = ready ? 'ready' : saved === 'no' || error ? 'stuck' : 'wait';
  const todoFirst = view === 'ready' && !over ? todo[0]?.t : undefined;
  const row = (t: Task, says: string) => ({ id: t.id, says, label: t.title.trim() || `Task ${tasks.filter((x) => x.kind !== 'section').indexOf(t) + 1}`, to: `/learn/${item.id}?task=${encodeURIComponent(t.id)}${back.has(t.id) ? `&see=${encodeURIComponent(back.get(t.id)!)}` : ''}` });
  return (
    <div className="frame-inner">
      <div className="frame-body">
        <EndPage young={young} now={view} cheer={all}
          ring={view !== 'ready' ? undefined : all ? 'tick' : thanks ? undefined : { done, of, says: `${done}/${of}` }}
          title={view === 'wait' ? 'One moment…' : view === 'stuck' ? (saved === 'no' ? 'Your last answers aren’t saved yet' : 'We couldn’t load your answers')
            : over ? `The lesson is over, ${first}` : all ? `Well done, ${first}` : recordings ? `You have ${recordings === 1 ? 'a recording' : 'recordings'} to send, ${first}` : corrections ? `You have corrections to send, ${first}` : `You’ve reached the end, ${first}`}
          say={<>
            {view === 'wait' ? <p>Saving your answers…</p>
              : view === 'stuck' ? <p>{saved === 'no' ? 'Your answers are saved on this device. Check your internet, then try again.' : 'Your work is safe. Check your internet, then try again.'}</p>
                : <p>
                    {all && !over ? `You’ve finished this ${noun}.` : ''}
                    {of > 0 && !alone && !thanks && !(recordings && done >= of) && ` ${tasksSay(count)}.`}
                    {answered && !sent && !recordings && (toHandIn && !over ? ' Your answers are saved, but some are not handed in yet.' : ' Your answers are saved.')}
                    {thanks && 'Thank you for coming.'}
                  </p>}
            {view === 'ready' && recordings > 0 && <p>{recordings === 1 ? 'You made a recording and didn’t send it. It is still on this device.' : 'You made recordings and didn’t send them. They are still on this device.'}</p>}
            {view === 'ready' && sent && <p>Your answers were sent to your teacher.</p>}
            {view === 'ready' && closed > 0 && <p className="hint">{tr(closed === 1 ? '1 task is still closed. Your teacher will open it later.' : `${closed} tasks are still closed. Your teacher will open them later.`)}</p>}
          </>}
          lists={view === 'ready' ? [
            { title: over ? 'You can still do' : 'Still to do', rows: todo.map(({ t, end }) => row(t, unsent.has(t.id) ? 'Recording not sent yet' : back.has(t.id) ? 'Corrections not sent yet' : endLabel(end))) },
            { title: 'Your answers', rows: did.map(({ t, says }) => row(t, says)) },
          ] : []}
          acts={<>
            {view === 'stuck' && <button type="button" className="btn primary" onClick={() => (error ? window.location.reload() : setTurn((n) => n + 1))}>Try again</button>}
            {todoFirst && <Link className="btn primary le-next" to={row(todoFirst, '').to}>Go to {todoFirst.title.trim() ? `“${todoFirst.title.trim()}”` : row(todoFirst, '').label}</Link>}
            {view !== 'wait' && !isGuestTab() && <Link className={'btn' + (view === 'ready' && !todoFirst ? ' primary' : '')} to="/">Back to my class</Link>}
            <button type="button" className={'btn' + (isGuestTab() && view === 'ready' && !todoFirst ? ' primary' : '')} onClick={onBack}>{alone ? `Look at the ${noun} again` : 'Look at the tasks again'}</button>
          </>} />
      </div>
    </div>
  );
}
