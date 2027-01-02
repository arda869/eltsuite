import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAiPilot } from '../ai/pilot';
import { mistakeRows, type FeedbackCheck } from '../feedback/checks';
import { sentMistakes } from '../feedback/sent';
import { DEFAULT_CODES, type Annotation } from '../lib/annotations';
import type { ClassDoc, Item } from '../lib/classes';
import { db } from '../lib/firebase';
import { useTaskBodies } from '../lib/groups';
import { examWord, isSelfPractice } from '../lib/itemKind';
import type { Learner } from '../lib/learners';
import type { Mistake } from '../lib/mistakes';
import { isMarked } from '../lib/needs';
import { placeOf } from '../lib/openFile';
import { firstTicked, leftEmpty, MOST_POINTS, practiseAgain, toSend, type EmptyQuestion, type PracticePoint } from '../lib/practiseAgain';
import type { AnswerKey } from '../lib/questions';
import { AcceptAnswer } from './AcceptAnswer';
import { loadKey, tasksCol, textOf, type AnswerDoc, type Task } from '../lib/tasks';
import { notesNow } from '../lib/versions';
import { AiButton } from './AiMark';
import { showDone } from './UndoToast';
import './practise-again.css';

// “What to practise again”: in one lesson's results, the questions most learners got wrong, with one button to make practice
// from the ones the teacher ticks. Everything here is counted from saved answers (lib/practiseAgain.ts). AI is only used when
// the teacher presses the button, and gets no names (functions/ai/practice-points.js).
const LessonToolDialog = lazy(() => import('../ai/LessonTools').then((m) => ({ default: m.LessonToolDialog })));

const parts = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** The lesson's tasks with their keys, and the feedback already sent for its writing and conversations. */
function useLessonWork(classId: string, itemId: string) {
  const [raw, setRaw] = useState<Task[] | null>(null), [keys, setKeys] = useState<Record<string, AnswerKey> | null>(null), [failed, setFailed] = useState(false);
  const [checks, setChecks] = useState<FeedbackCheck[]>([]), [notes, setNotes] = useState<Annotation[]>([]);
  useEffect(() => onSnapshot(query(tasksCol(classId, itemId), orderBy('order')), (s) => setRaw(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))), () => setFailed(true)), [classId, itemId]);
  useEffect(() => onSnapshot(query(collection(db, 'classes', classId, 'feedbackChecks'), where('itemId', '==', itemId)), (s) => setChecks(s.docs.map((d) => ({ ...(d.data() as FeedbackCheck), id: d.id }))), () => {}), [classId, itemId]);
  const tasks = useTaskBodies(classId, itemId, raw ?? [], () => true);
  const ids = (raw ?? []).filter((t) => t.kind !== 'section').map((t) => t.id).join(' '), saved = (raw ?? []).map((t) => t.save ?? t.updatedAt?.toMillis?.() ?? '').join(' ');
  useEffect(() => {
    if (!raw) return;
    let on = true;
    setFailed(false);
    const list = ids.split(' ').filter(Boolean);
    void Promise.all(list.map((id) => loadKey(classId, itemId, id))).then((got) => { if (on) setKeys(Object.fromEntries(list.map((id, i) => [id, got[i]]))); }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [classId, itemId, ids, saved, !raw]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const by: Annotation[][] = [], list = ids.split(' ').filter(Boolean);
    const stops = parts(list, 10).map((some, i) => onSnapshot(query(collection(db, 'classes', classId, 'annotations'), where('taskId', 'in', some)), (s) => {
      by[i] = s.docs.map((d) => ({ ...(d.data() as Annotation), id: d.id })).map((a) => (a.heldFor ? { ...a, learnerUid: a.heldFor } : a));
      setNotes(by.flat());
    }, () => {}));
    return () => stops.forEach((f) => f());
  }, [classId, ids]);
  return { tasks: raw && keys ? tasks.map((t) => ({ ...t, key: keys[t.id] ?? {} })) : null, failed, checks, notes };
}

export function PractiseAgain({ c, item, learners, answers, early, ready }: { c: ClassDoc; item: Item; learners: Learner[]; answers: AnswerDoc[]; early: Mistake[]; /** Whether a learner's exam is all marked, as the results above say. */ ready: (uid: string) => boolean }) {
  const { tasks, failed, checks, notes } = useLessonWork(c.id, item.id), aiOn = useAiPilot();
  const [all, setAll] = useState(false), [ticks, setTicks] = useState<string[] | null>(null), [making, setMaking] = useState(false);
  const navigate = useNavigate(), here = placeOf(useLocation(), c.name);
  const uids = useMemo(() => learners.map((l) => l.authUid).filter(Boolean), [learners]);
  const { points, learners: read, empty } = useMemo(() => {
    if (!tasks) return { points: [], learners: 0, empty: [] };
    const codes = c.codes?.length ? c.codes : DEFAULT_CODES, texts = answers.filter((a) => a.itemId === item.id);
    // Writing that has been marked, with the codes the learner was shown, and conversations whose feedback has been sent.
    const written = texts.flatMap((a) => Object.keys(a.responses ?? {}).filter((qid) => isMarked(a.marks?.[qid])).map((qid) => {
      const drafts = checks.filter((x) => x.kind === 'write' && x.uid === a.learnerUid && x.taskKey.includes(a.taskId)).flatMap((x) => [...((x.edit as { marks?: { quote: string; fix?: string }[] } | null)?.marks ?? []), ...((x.draft as { marks?: { quote: string; fix?: string }[] } | null)?.marks ?? [])]);
      return { uid: a.learnerUid, name: '', mistakes: sentMistakes(textOf(a.responses[qid]), notesNow(notes.filter((n) => n.taskId === a.taskId && n.qid === qid && n.learnerUid === a.learnerUid), a, qid), codes, drafts) };
    }));
    const talked = mistakeRows(checks.filter((x) => x.kind === 'talk' && x.state === 'given'));
    return { ...practiseAgain({ item, tasks, answers, uids, early, feedback: [...written, ...talked], ready }), empty: leftEmpty({ item, tasks, answers, uids, ready }) };
  }, [tasks, answers, uids, early, checks, notes, c.codes, item, ready]);
  const ticked = (ticks ?? firstTicked(points)).filter((id) => points.some((p) => p.id === id)), chosen = points.filter((p) => ticked.includes(p.id));
  const shown = all ? points : points.slice(0, 6), full = ticked.length >= MOST_POINTS, self = isSelfPractice(item.type), exam = item.type === 'exam';
  const toggle = (id: string) => setTicks(ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]);
  if (item.type === 'flashcards' || item.type === 'material') return null;
  return (
    <section className="rp-again" aria-labelledby="rp-again">
      <h3 id="rp-again">What to practise again</h3>
      {failed ? <p className="cw-topic rp-empty" role="alert">We couldn’t read the lesson’s questions. Check your connection and open this lesson’s results again.</p>
        : !tasks ? <p className="cw-topic rp-empty" role="status">One moment…</p>
        : !points.length ? <p className="cw-topic rp-empty">{read
          ? empty.length ? `${uids.length > 2 ? 'No question was wrong for two or more learners' : 'No question was answered wrongly'}, but some were left empty.`
          : `No question was a problem for the class so far. A question appears here when ${uids.length > 2 ? 'two or more learners get' : 'a learner gets'} the answer wrong.`
          : exam ? `Nothing here yet. When the ${examWord(item)} is marked, the questions your learners got wrong most often appear here.`
          : 'Nothing here yet. When learners check their answers, the questions most of them got wrong appear here.'}</p>
        : <>
          <p className="hint">The questions your learners got wrong most often come first. {self ? 'An answer put right later still counts.' : exam ? '' : 'If a learner tried again, their newest answer counts.'} Only teachers see this list.</p>
          <div className="cw-topic rp-again-card">
            <ol>{shown.map((p) => <Point key={p.id} p={p} accept={(text) => <AcceptAnswer classId={c.id} itemId={item.id} places={p.gaps!} text={text} />} on={aiOn ? ticked.includes(p.id) : undefined} off={full && !ticked.includes(p.id)} onTick={() => toggle(p.id)} />)}</ol>
            {points.length > 6 && <button type="button" className="rp-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${points.length}`}</button>}
            {aiOn && <div className="rp-again-make">
              <p>{!chosen.length ? 'Tick what you’d like the class to practise.' : <>A short task with new sentences on {chosen.length === 1 ? 'the one you ticked' : `the ${chosen.length} you ticked`}{full ? ', the most for one task' : ''}. You check the task before you add it.</>}</p>
              <AiButton type="button" className="btn primary" credits={1} uses="taskMake" disabled={!chosen.length} onClick={() => setMaking(true)}>Make a practice task</AiButton>
            </div>}
          </div>
        </>}
      {tasks && !failed && empty.length > 0 && <LeftEmpty list={empty} />}
      {making && <Suspense fallback={null}><LessonToolDialog classId={c.id} itemId={item.id} mode="practice" points={chosen.map(toSend)} test={exam ? examWord(item) : undefined} onClose={() => setMaking(false)}
        onApplied={(_, made) => showDone(made ? `“${made.title}” is a new lesson now. Learners can’t see it until you show it.` : `Added to “${item.title}”.`, 'Open the lesson', () => navigate(`/class/${c.id}/lesson/${made?.id ?? item.id}`, { state: { from: here } }))} /></Suspense>}
    </section>
  );
}

/** The questions with no answer: they are not mistakes, so nothing is made from them, but the teacher should know. */
function LeftEmpty({ list }: { list: EmptyQuestion[] }) {
  const [all, setAll] = useState(false);
  return (
    <div className="cw-topic rp-again-card">
      <h4>Left empty</h4>
      <ol>{(all ? list : list.slice(0, 6)).map((q) => <li key={q.id}><div className="rp-again-row">
        <span className="rp-again-q"><b>{q.question}</b><small>{q.task}</small></span>
        <span className="rp-again-n">{q.n} of {q.of} {q.of === 1 ? 'learner' : 'learners'}</span>
      </div></li>)}</ol>
      {list.length > 6 && <button type="button" className="rp-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </div>
  );
}

function Point({ p, accept, on, off, onTick }: { p: PracticePoint; /** Undefined where nothing can be made from it. */ on?: boolean; off: boolean; onTick: () => void; /** “Accept this answer”, beside a wrong one. */ accept: (text: string) => ReactNode }) {
  const words = <>
    <span className="rp-again-q"><b>{p.question}</b><small>{p.from === 'feedback' ? 'From the feedback you sent' : p.task}</small></span>
    <span className="rp-again-n">{p.learners} of {p.of} {p.of === 1 ? 'learner' : 'learners'}</span>
  </>;
  return (
    <li>
      {on === undefined ? <div className="rp-again-row">{words}</div>
        : <label className="rp-again-row"><input type="checkbox" checked={on} disabled={off} onChange={onTick} />{words}</label>}
      {p.from === 'feedback' ? <ul>{p.examples.slice(0, 2).map((x) => <li key={x.quote}><q>{x.quote}</q>{x.fix && <> › <b>{x.fix}</b></>}</li>)}</ul>
        : <dl><div><dt>Right answer</dt><dd><b>{p.answer}</b></dd></div>{p.wrong.length > 0 && <div><dt>Wrong answers</dt>{p.gaps ? p.wrong.map((w) => <dd key={w.text} className="rp-wrong"><span>{w.text} ({w.n})</span>{accept(w.text)}</dd>) : <dd>{p.wrong.map((w) => `${w.text} (${w.n})`).join(', ')}</dd>}</div>}</dl>}
    </li>
  );
}
