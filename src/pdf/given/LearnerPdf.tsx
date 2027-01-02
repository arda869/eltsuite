import type { JSONContent } from '@tiptap/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { BarIcon } from '../../components/barIcons';
import { Chevron } from '../../components/Chevron';
import { LearnerBar } from '../../components/LearnerBar';
import { Loader } from '../../components/Loader';
import { TaskRenderer } from '../../components/TaskRenderer';
import { ask, tell } from '../../lib/ask';
import { assessTask } from '../../lib/assessment';
import { useAuth } from '../../lib/auth';
import { serverNow } from '../../lib/serverTime';
import { CLASS_OVER, classIsOver, type ClassDoc, type Item } from '../../lib/classes';
import { strongAccent } from '../../lib/lessonStyle';
import { isProxyTab } from '../../lib/proxy';
import { answeredOf, questionNames } from '../../lib/questionNames';
import { textOf, type AnswerKey, type Responses } from '../../lib/questions';
import { ResponseSaveQueue } from '../../lib/responseSaveQueue';
import { answerRef, saveChanged, taskRef, type AnswerDoc, type Task } from '../../lib/tasks';
import { theme } from '../../lib/themes';
import { useCloseGuard } from '../../components/SaveState';
import { MARK_COLORS, INK_COLORS } from '../colours';
import { Swatches } from '../Swatches';
import { Ic, Seg } from '../screen/ui';
import { OnPdf } from './onPdf';
import { PEN, penOf, usePenMarks, type Line } from './given';
import { PenLayer, type PenHand } from './Pen';
import { PhonePages } from './PhonePages';
import { usePhone } from '../../components/phone';
import { buzz } from '../../lib/buzz';
import './given.css';
import '../screen/screen.css';

// A PDF their teacher gave the class, as a learner has it: their own copy to write on, highlight and draw on, and Hand in.
// The answers are never here. After handing in, the server says which of theirs are right (functions/learning/assessment.js),
// unless the teacher chose No checking, and the teacher's pen shows when the teacher has given the copy back.

const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
type Right = Record<string, boolean | boolean[]>;
/** Right and wrong for the page to draw, without the right answers: none of them is known here. What is wrong gets an
 *  answer nobody can give, and `hideAnswers` never shows it. */
const NONE = '\u0000', NO = 9999;
function asKey(right: Right, responses: Responses, content: JSONContent | null): AnswerKey {
  const key: AnswerKey = {};
  const go = (n: JSONContent) => {
    const id = n.attrs?.id as string | undefined, ok = id ? right[id] : undefined, r = id ? responses[id] : undefined;
    if (id && ok !== undefined) {
      const said = ok === true ? textOf(r) : NONE, rows = Array.isArray(r) ? (r as number[]) : [];
      key[id] = n.type === 'match' ? { kind: 'match', map: (Array.isArray(ok) ? ok : (n.attrs?.pairs as unknown[] | undefined ?? rows).map(() => ok)).map((x, i) => (x ? rows[i] ?? NO : NO)) } as AnswerKey[string]
        : n.type === 'order' ? { kind: 'order', answer: said } : n.type === 'dropgap' ? { kind: 'drop', answer: said }
        : n.type === 'mcq' || n.type === 'choice' ? (Array.isArray(r) ? { kind: 'multi', correct: ok === true ? rows : [NO] } : { kind: 'mcq', correct: ok === true ? Number(r) : NO })
        : { kind: 'gap', answers: [said] };
    }
    n.content?.forEach(go);
  };
  if (content) go(content);
  return key;
}

export function GivenPdfLearner({ c, item }: { c: ClassDoc | null; item: Item }) {
  const { user, profile } = useAuth(), classId = profile?.role === 'learner' ? profile.classId : c?.id ?? '', learnerId = profile?.role === 'learner' ? profile.learnerId : '';
  const taskId = item.givenPdf!.task, uid = user?.uid ?? '';
  const [task, setTask] = useState<Task | null | undefined>(undefined), [work, setWork] = useState<AnswerDoc | null | undefined>(undefined);
  const [responses, setResponses] = useState<Responses>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [right, setRight] = useState<Right | null>(null), [, tick] = useState(0);
  const [hand, setHand] = useState<PenHand>({ tool: null, colour: 'yellow', thick: 1 }), back = useRef<Line[][]>([]);
  const base = useMemo(() => ({ learnerUid: uid, learnerId, itemId: item.id, taskId }), [uid, learnerId, item.id, taskId]);
  const saves = useMemo(() => new ResponseSaveQueue(`${classId}:${item.id}:${uid}`, (b, value, change) => saveChanged(classId, b, value, change), () => tick((n) => n + 1), localStorage, serverNow,
    () => void tell('You also changed some answers on another device. We kept the answers from the other device.')), [classId, item.id, uid]);
  useEffect(() => {
    saves.activate();
    const on = () => { tick((n) => n + 1); saves.reconnect(); }, off = () => tick((n) => n + 1);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); void saves.flushAll(); saves.dispose(); };
  }, [saves]);
  useEffect(() => onSnapshot(taskRef(classId, item.id, taskId), (s) => setTask(s.exists() ? ({ id: s.id, ...s.data() } as Task) : null), () => setTask(null)), [classId, item.id, taskId]);
  useEffect(() => {
    if (!uid) return;
    const mine = saves.draft(taskId, base);
    if (mine) setResponses(mine);
    return onSnapshot(answerRef(classId, taskId, uid), { includeMetadataChanges: true }, (s) => {
      const d = s.data() as AnswerDoc | undefined;
      setWork(d ?? null);
      if (s.metadata.hasPendingWrites) return;
      const shown = saves.seen(taskId, d?.responses ?? {});
      setResponses(saves.hasUnsaved(taskId) ? shown : d?.responses ?? {});
    }, () => setError('We couldn’t load your saved answers. Open this page again.'));
  }, [classId, taskId, uid, saves, base]);
  const loaded = !!task && work !== undefined, done = !!work?.checked, quiet = !!item.givenPdf!.quiet;
  // Opened, and nothing written yet: the teacher sees that too.
  const said = useRef(false), phone = usePhone(), [open, setOpen] = useState(false);
  useEffect(() => { if (loaded && work === null && !said.current && !isProxyTab() && !item.locked && c && !classIsOver(c)) { said.current = true; void saveChanged(classId, base, {}, { edits: {}, held: false }).catch(() => {}); } }, [loaded, work, classId, base, item.locked, c]);
  useEffect(() => { if (done && !isProxyTab()) void assessTask(classId, item.id, taskId).then((r) => setRight(r.right ?? null)).catch(() => setRight(null)); }, [done, work?.score, quiet, classId, item.id, taskId]);
  const given = usePenMarks('penGiven', done ? classId : '', taskId, uid);
  useCloseGuard(saves.hasUnsaved(taskId));

  const change = useCallback((id: string, v: Responses[string]) => setResponses((was) => { const next = { ...(saves.hasUnsaved(taskId) ? saves.latest(taskId) ?? was : was), [id]: v }; saves.update(base, next, [id]); return next; }), [saves, base, taskId]);
  const mine = useMemo(() => penOf(responses), [responses]);
  const draw = (lines: Line[]) => { back.current = [...back.current, mine].slice(-50); change(PEN, { pen: JSON.stringify(lines) } as never); };
  const undo = () => { const was = back.current.pop(); if (was) change(PEN, { pen: JSON.stringify(was) } as never); };
  const { answered, of } = useMemo(() => answeredOf(task?.content, responses), [task, responses]);
  const status = saves.status(taskId), stuck = status === 'error' || status === 'waiting';
  const handIn = async () => {
    if (busy) return;
    if (answered < of && !(await ask(`${of - answered} not answered. Hand in your work now? You can’t change your answers after you hand it in.`, { ok: 'Hand in', cancel: 'Keep working', danger: false }))) return;
    if (answered >= of && !(await ask('Hand in your work now? You can’t change your answers after you hand it in.', { ok: 'Hand in', cancel: 'Keep working', danger: false }))) return;
    setBusy(true); setError(''); setHand((h) => ({ ...h, tool: null }));
    try {
      if (!(await saves.flush(taskId))) return setError('Your answers are still on this device. Check your connection, then choose Hand in again.');
      setRight((await assessTask(classId, item.id, taskId)).right ?? null);
      buzz('done');
    } catch (e) {
      console.error(e);
      setError((e as { code?: string }).code?.endsWith('failed-precondition') ? 'There is nothing to hand in yet. Write an answer first.' : 'We couldn’t hand in your work. Your answers are saved. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  // The mark and the comment for what they wrote: the page itself has only the pen.
  const wrote = useMemo(() => { const names = questionNames(task?.content ?? null); return Object.entries(work?.marks ?? {}).flatMap(([id, m]) => (id !== PEN && m && (m.score != null || m.comment?.trim()) ? [{ id, m, name: names[id]?.long ?? 'Your writing' }] : [])); }, [task, work]);
  const th = theme(c?.themeColor), shut = item.locked || task?.locked, classOver = classIsOver(c), closed = shut || classOver;
  const pick = (k: 'write' | 'mark' | 'pen') => setHand((h) => (k === 'write' ? { ...h, tool: null } : { tool: k, colour: k === 'mark' ? 'yellow' : 'blue', thick: 1 }));
  const at = hand.tool === null ? 'write' : hand.tool === 'erase' ? 'erase' : hand.tool;
  const over = useCallback((pages: Parameters<typeof PenLayer>[0]['pages']) => <PenLayer pages={pages} sets={[...(done && given?.lines.length ? [{ label: 'Your teacher’s marks', lines: given.lines }] : []), { label: 'Your highlights and drawings', lines: mine }]} hand={done || closed ? { tool: null, colour: 'blue', thick: 1 } : hand} onLines={done || closed ? undefined : draw} />, [done, given, mine, hand, closed]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone the tools and Hand in are at the bottom, where the thumb is, and what to do is one line that opens.
  const tools = !done && !closed && loaded && <div className="gv-tools" role="toolbar" aria-label="Tools">
            {([['write', 'textBox', 'Write'], ['mark', 'highlight', 'Highlight'], ['pen', 'draw', 'Pen']] as const).map(([k, icon, label]) => <button key={k} type="button" aria-pressed={at === k} className={at === k ? 'on' : ''} onClick={() => pick(k)}><BarIcon icon={icon} size={18} /><span>{label}</span></button>)}
            <button type="button" aria-label="Rub out" data-tip="Rub out a highlight or a line" aria-pressed={at === 'erase'} className={'one' + (at === 'erase' ? ' on' : '')} disabled={!mine.length && at !== 'erase'} onClick={() => setHand((h) => ({ ...h, tool: 'erase' }))}><Ic n="erase" /></button>
            <button type="button" aria-label="Undo" data-tip="Undo your last highlight or line" className="one" disabled={!back.current.length} onClick={undo}><Ic n="undo" /></button>
          </div>;
  const more = !done && (hand.tool === 'mark' || hand.tool === 'pen') && <div className="gv-more">
          <Swatches label="Colour" ink={hand.tool === 'pen'} of={hand.tool === 'mark' ? MARK_COLORS.map((m) => ({ k: m.k, label: m.label, c: m.bg })) : INK_COLORS.filter((x) => x.k !== 'red')} on={hand.colour} set={(colour) => setHand((h) => ({ ...h, colour }))} />
          {hand.tool === 'pen' && <Seg label="Thickness" value={String(hand.thick)} set={(v) => setHand((h) => ({ ...h, thick: Number(v) }))} options={[{ k: '0.6', label: 'Thin' }, { k: '1', label: 'Medium' }, { k: '2', label: 'Thick' }]} />}
          <span className="hint">{phone ? 'To move the page, use two fingers.' : 'To move the page, choose Write.'}</span>
        </div>;
  const count = done ? <strong className="gv-score" role="status">{work?.total && !quiet ? `Handed in · ${work.score ?? 0} of ${work.total} right` : 'Handed in'}</strong>
    : loaded && !closed && of > 0 && <span className="gv-count" role="status">{answered} of {of} answered</span>;
  const send = !done && loaded && !closed && (of > 0 || mine.length > 0) && <button type="button" className="btn primary gv-in" disabled={busy || isProxyTab()} onClick={() => void handIn()}>{busy ? 'One moment…' : 'Hand in'}</button>;
  // Page Down, Space and End move the page at once, without a click on it first.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => { if (loaded && !phone && document.activeElement === document.body) page.current?.focus({ preventScroll: true }); }, [loaded, phone]);
  const say = classOver && !done ? `${CLASS_OVER}. You can read the PDF, but you can’t hand it in any more.` : item.givenPdf!.say || (done ? (phone ? 'You’ve handed this in.' : '') : of ? 'Write your answers on the page.' : 'Read the PDF. You can highlight words and draw on the pages.'), by = item.due && !done && !classOver ? `Hand in by ${day(item.due)}` : '', late = !!item.due && item.due < serverNow();
  return (
    <div ref={page} tabIndex={-1} className="shell wide lesson-shell gv-learner" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
      <LearnerBar classId={classId} c={c} title={item.title} inside back={{ label: 'Home', to: '/' }} />
      <main className="gv-card">
        <h1 className="sr-only">{item.title}</h1>
        <header className="gv-head">
          {phone ? <button type="button" className="gv-what gv-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
            <strong>{say}</strong>{open && by && <span className={late ? 'late' : ''}>{by}</span>}<Chevron open={open} />
          </button> : <div className="gv-what"><strong>{say}</strong>{by && <span className={late ? 'late' : ''}>{by}</span>}</div>}
          {!phone && tools}
          <span className="gv-end">{count}{!phone && send}</span>
        </header>
        {!phone && more}
        {(error || stuck) && <p className="gv-say" role="alert">{error || (status === 'waiting' ? 'You’re offline. Your answers are kept on this device.' : 'We couldn’t save your answers. They’re still here.')} {stuck && <button type="button" className="btn small-btn" onClick={() => void saves.retry(taskId)}>Try again</button>}</p>}
        {done && given?.there && <p className="gv-say ok" role="status">Your teacher has given back your PDF{given.lines.length ? ', with marks on the page' : ''}.</p>}
        {done && wrote.length > 0 && <section className="gv-back" aria-label="From your teacher"><h2>From your teacher</h2>{wrote.map(({ id, m, name }) => <p key={id}><b>{name}{m.score != null ? ` · ${m.score} out of ${m.max ?? 5}` : ''}</b>{m.comment.trim() ? `\n${m.comment.trim()}` : ''}</p>)}</section>}
        {shut ? <div className="ma-empty"><strong>This PDF is closed for now</strong><span className="hint">You can go on when your teacher opens the PDF again. Your answers are saved.</span></div>
          : task === null ? <div className="ma-empty"><strong>We couldn’t open this PDF</strong><span className="hint">Go back to Home and open the PDF again.</span></div>
          : !loaded ? <Loader label="Opening your PDF" />
          : <PhonePages drawing={!!hand.tool && !done} name={`${learnerId}:${item.id}`}><OnPdf.Provider value={over}>
            <TaskRenderer content={task!.content} responses={responses} onChange={change} results={done && right && !quiet ? asKey(right, responses, task!.content) : null} hideAnswers disabled={done || busy || classOver || isProxyTab()} classId={classId} itemId={item.id} taskId={taskId} selfId={learnerId} />
          </OnPdf.Provider></PhonePages>}
        {phone && !done && !closed && loaded && <div className="gv-dock">{more}<div className="gv-dock-row">{tools}{send}</div></div>}
      </main>
    </div>
  );
}
