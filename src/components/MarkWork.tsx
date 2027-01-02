// Marking away from a live lesson: the writing and files learners have handed in, one piece after another, in the
// same window a teacher has while teaching (AnswerWindow in LivePanel.tsx). It opens from what waits on
// the class page and from Reports → To mark.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import type { ClassDoc } from '../lib/classes';
import { inOrder, namesOf, pieceId, pieceName, type Piece } from '../lib/markWork';
import { loadKey, openCopy, taskRef, tasksCol, type AnswerDoc, type AnswerKey, type Task } from '../lib/tasks';
import { bodyRef } from '../lib/privateBodyRef';
import { DEFAULT_CODES, useAnnotations } from '../lib/annotations';
import { AnswerWindow } from './LivePanel';
import { EXAM_MARKER, onlySay, sayPage } from '../lib/needs';
import { isMarkedByHand, questionIds } from '../lib/questions';
import { seesWhat } from '../lib/formMarks';
import { trainerForms } from '../training/whoFills';
import { examScope } from '../lib/exam';
import { ReopenExam } from './ReopenExam';
import { Loader } from './Loader';
import { Window } from './Window';
import { usePhone } from './phone';
import { onPhone } from '../lib/useMedia';

type Opened = { pdf: boolean; id: string; title: string; asks: string; content: JSONContent; key: AnswerKey; exam: Pick<Task, 'exam' | 'examReleased'> };
async function readPiece(classId: string, piece: Piece): Promise<Opened> {
  const [task, key] = await Promise.all([getDoc(taskRef(classId, piece.item.id, piece.taskId)), loadKey(classId, piece.item.id, piece.taskId)]);
  const data = task.data() as { title?: string; instructions?: string; content?: JSONContent; restricted?: boolean; exam?: Task['exam']; examReleased?: boolean; givenPdf?: boolean } | undefined;
  const content = (data?.restricted ? ((await getDoc(bodyRef(classId, piece.item.id, piece.taskId))).data()?.content as JSONContent | undefined) : undefined) ?? data?.content;
  if (!content) throw new Error('This task has been deleted');
  // Anything still in the task's own words comes out here too, so the page shows it as learners see it.
  const split = openCopy(content, key, true);
  return { pdf: !!data?.givenPdf, id: piece.taskId, title: data?.title ?? '', asks: data?.instructions ?? '', content: split.content, key: split.key, exam: { exam: data?.exam, examReleased: data?.examReleased } };
}

/** `start`: the piece to open first. `reading`: opened from a result to read the answers, not from what waits to be marked. The list is kept as it was when the window opened, so marking one never moves the others. */
export function MarkWork({ c, pieces, answers, start, reading, onClose }: { c: ClassDoc; pieces: Piece[]; answers: AnswerDoc[]; start?: Piece; reading?: boolean; onClose: () => void }) {
  // A recording has a page of its own, where the teacher listens, writes and sends. The rest goes one after another here.
  const alone = reading ? null : start && onlySay(start.answer), to = alone ? sayPage(c.id, start!.answer, alone) : '', navigate = useNavigate();
  useEffect(() => { if (to) navigate(to); }, [to]); // eslint-disable-line react-hooks/exhaustive-deps
  const [list, setList] = useState(() => (reading ? pieces : pieces.filter((p) => !onlySay(p.answer))));
  const [at, setAt] = useState(() => Math.max(0, start && !alone ? list.findIndex((p) => pieceId(p) === pieceId(start)) : 0));
  // Opened while the class's work was still coming in: what arrives later joins the end.
  useEffect(() => { if (!reading) setList((l) => { const more = pieces.filter((p) => !onlySay(p.answer) && !l.some((x) => pieceId(x) === pieceId(p))); return more.length ? [...l, ...more] : l; }); }, [pieces, reading]);
  // One learner's answers in a lesson are read in the lesson's order, first task first.
  const [sorting, setSorting] = useState(!!reading && list.length > 1);
  useEffect(() => {
    if (!sorting) return;
    let on = true;
    void getDocs(query(tasksCol(c.id, list[0].item.id), orderBy('order'))).then((s) => { if (on) setList((l) => inOrder(l, s.docs.map((d) => d.id))); }).catch((e) => console.error(e)).finally(() => { if (on) setSorting(false); });
    return () => { on = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const piece = to ? undefined : list[at];
  const [loaded, setLoaded] = useState<Opened | null>(null);
  // Each task is read once while the window is open, and the next piece's while this one is marked: Next opens it at once.
  const read = useRef(new Map<string, Promise<Opened>>());
  const open = (p: Piece) => {
    const k = `${p.item.id}/${p.taskId}`, had = read.current.get(k);
    if (had) return had;
    const got = readPiece(c.id, p);
    read.current.set(k, got); got.catch(() => read.current.delete(k));
    return got;
  };
  const [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
  const notes = useAnnotations(c.id, piece?.taskId ?? '', { teacher: true });
  useEffect(() => {
    if (!piece || sorting) return;
    let on = true;
    setError(false);
    void open(piece).then((got) => {
      if (!on) return;
      setLoaded(got);
      const after = list.slice(at + 1).find((p) => p.taskId !== piece.taskId);
      if (after) void open(after).catch(() => {}); // opening it says what is wrong
    }).catch((e) => { console.error(e); if (on) setError(true); });
    return () => { on = false; };
  }, [c.id, piece?.item.id, piece?.taskId, attempt, sorting]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = useMemo(() => piece && (answers.find((a) => a.taskId === piece.taskId && a.learnerUid === piece.learner.authUid) ?? piece.answer), [answers, piece]);
  const phone = usePhone(), changed = useRef(0), started = useRef(at), skips = (unmarked: boolean) => phone && unmarked && !reading && at + 1 < list.length;
  const first = useRef(true); if (at !== started.current) first.current = false; // the one it opens on: nothing was pressed before it
  useLayoutEffect(() => { if (!first.current) changed.current = performance.now(); }, [at, loaded?.id]);
  if (!piece || !answer) return null;
  // A handed-in exam can be opened again from here (the whole lesson, or this task when the task is the exam).
  const scope = loaded?.id === piece.taskId ? examScope(piece.item, { ...loaded.exam, id: piece.taskId, title: loaded.title } as Task) : null;
  const handedIn = scope?.kind === 'item' ? answers.some((a) => a.taskId === EXAM_MARKER && a.itemId === piece.item.id && a.learnerUid === piece.learner.authUid && a.examSubmittedMs) : answer.checked;
  const reopen = scope && handedIn && piece.learner.authUid ? <ReopenExam classId={c.id} scope={scope} itemId={piece.item.id} uid={piece.learner.authUid} name={piece.learner.displayName.split(' ')[0]} onOpened={onClose} /> : null;
  // On a phone a second press straight after the learner changes was meant for the one before: it does nothing.
  const press = (go: () => void) => () => { if (!phone || performance.now() - changed.current > 500) go(); };
  const move = (send: () => void, unmarked = false) => (list.length > 1 ? <>
    {reopen}
    <button type="button" className="btn" disabled={at === 0} onClick={press(() => setAt(at - 1))}>Back</button>
    <button type="button" className={skips(unmarked) && onPhone() ? 'btn' : 'btn primary'} onClick={press(() => { send(); if (at + 1 < list.length) setAt(at + 1); else onClose(); })}>{at + 1 === list.length ? 'Done' : skips(unmarked) ? 'Skip' : 'Next'}</button>
  </> : <>{reopen}<button type="button" className="btn primary" onClick={() => { send(); onClose(); }}>Done</button></>);
  const next = list.length > 1 && at + 1 < list.length ? 'Next' : 'Done';
  const here = loaded?.id === piece.taskId ? loaded.content : null, what = seesWhat(!!here && questionIds(here).some(isMarkedByHand), c.kind === 'training' && trainerForms(here).length > 0);
  const sees = `${piece.group ? `${namesOf(piece.group)} all see` : `${piece.learner.displayName.split(' ')[0]} sees`} ${what} when you ${piece.item.type === 'exam' && (!piece.item.examReleased || answer.examHeld) ? 'release the results' : `press ${next}`}.`;
  const where = (unmarked: boolean, open = false) => (reading ? (list.length > 1 ? `Task ${at + 1} of ${list.length}` : '') : `${list.length > 1 ? `${at + 1} of ${list.length} · ` : ''}${skips(unmarked) ? 'No mark yet. This work stays in To mark if you skip it.' : sees}${open && !skips(unmarked) ? ' Work with no mark stays in To mark.' : ''}`);
  if (error || loaded?.id !== piece.taskId) return (
    <Window steady title={pieceName(piece)} label={pieceName(piece)} size="lg" className="detail-dialog" onClose={onClose} contained note={where(false)} actions={move(() => {})}>
      {error ? <p role="alert">We couldn’t open this piece of work. The learner’s work is safe. <button type="button" className="btn link" onClick={() => setAttempt((n) => n + 1)}>Try again</button></p> : <Loader label="Opening the work" />}
    </Window>
  );
  return <AnswerWindow key={pieceId(piece)} classId={c.id} taskId={piece.taskId} learner={piece.learner} group={piece.group} answer={answer} pdf={loaded.pdf} content={loaded.content} answerKey={loaded.key} codes={c.codes ?? DEFAULT_CODES} annotations={notes} about={[...new Set([loaded.title, piece.item.title].filter(Boolean))].join(' · ')} task={loaded.asks} note={where} actions={move} onClose={onClose}
    // What is written stays with this learner's work, and only Next sends it.
    pages={list.length > 1 ? { can: (to) => !!list[at + to], go: (to) => setAt(at + to) } : undefined} />;
}
