import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { PersonFace } from '../../components/avatars';
import { Loader } from '../../components/Loader';
import { NSelect } from '../../components/Select';
import { TaskRenderer } from '../../components/TaskRenderer';
import { showToast } from '../../components/Window';
import { tell } from '../../lib/ask';
import { db } from '../../lib/firebase';
import { useDirectory } from '../../lib/directory';
import { useLearners } from '../../lib/learners';
import { copyBackAt } from '../../lib/needs';
import { pointsOf } from '../../lib/reports';
import { answeredOf } from '../../lib/questionNames';
import { placeCard, sendEach } from '../../lib/sendMaterial';
import { taskRef, type AnswerDoc, type Task } from '../../lib/tasks';
import type { AnswerKey } from '../../lib/questions';
import { INK_COLORS } from '../colours';
import { Swatches } from '../Swatches';
import { Ic, Panel, Seg } from '../screen/ui';
import { giveBack, keepMarks, penOf, useGivenAnswers, usePenMarks, type Given, type Line } from './given';
import { OnPdf } from './onPdf';
import { PhonePages } from './PhonePages';
import { PenLayer, type PenHand } from './Pen';
import { firstName, shortDay, shownPlural } from './words';
import './given.css';

// Who has done a PDF that was given to a class, each learner's copy over the pages, and the red pen.

export type Copy = { id: string; name: string; uid: string; answer: AnswerDoc | null };
export function useGivenClass(list: Given[] | null) {
  const [at, setAt] = useState(''), given = list?.find((g) => g.id === at) ?? list?.[0] ?? null;
  const learners = useLearners(given?.classId ?? ''), answers = useGivenAnswers(given);
  const [task, setTask] = useState<{ id: string; task: Task | null; key: AnswerKey } | null>(null), [item, setItem] = useState<{ id: string; due?: number | null; gone?: boolean } | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const cls = useDirectory()?.groups.find((g) => g.id === given?.classId)?.label ?? 'Your class';
  useEffect(() => {
    if (!given) return;
    const { id, classId, itemId, taskId } = given;
    const a = onSnapshot(taskRef(classId, itemId, taskId), (s) => setTask((t) => ({ id, key: t?.id === id ? t.key : {}, task: s.exists() ? ({ id: s.id, ...s.data() } as Task) : null })), () => setTask({ id, key: {}, task: null }));
    const b = onSnapshot(doc(taskRef(classId, itemId, taskId), 'private', 'key'), (s) => setTask((t) => ({ id, task: t?.id === id ? t.task : null, key: (s.data() ?? {}) as AnswerKey })), () => {});
    const c = onSnapshot(doc(db, 'classes', classId, 'items', itemId), (s) => setItem({ id, due: s.data()?.due as number | undefined, gone: !s.exists() }), () => {});
    return () => { a(); b(); c(); };
  }, [given?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = task && task.id === given?.id ? task : null;
  const copies = useMemo<Copy[] | null>(() => (learners && answers ? [...learners].sort((a, b) => a.displayName.localeCompare(b.displayName)).map((l) => { const answer = answers.find((x) => x.learnerId === l.id) ?? null; return { id: l.id, name: l.displayName, uid: answer?.learnerUid ?? l.authUid ?? '', answer }; }) : null), [learners, answers]);
  const open = who ? copies?.find((c) => c.id === who) ?? null : null;
  return { list: list ?? [], given, setAt: (id: string) => { setAt(id); setWho(null); }, cls, copies, task: now?.task ?? null, key: now?.key ?? {}, due: item && item.id === given?.id ? item.due ?? null : given?.due ?? null, gone: !!item?.gone && item.id === given?.id, open, setWho };
}
export type GivenClass = ReturnType<typeof useGivenClass>;
const begun = (a: AnswerDoc | null) => Object.keys(a?.responses ?? {}).length > 0;

function saysOf(c: Copy, task: Task | null) {
  const a = c.answer;
  if (!a) return 'Not opened yet';
  if (a.checked) { const p = pointsOf([a]), wait = a.toMark?.filter((q) => a.marks?.[q]?.score == null && !a.marks?.[q]?.given).length ?? 0; return [copyBackAt(a) ? 'Given back' : 'Handed in', p.total ? `${p.score} of ${p.total} right` : '', wait ? `${wait} to read` : ''].filter(Boolean).join(' · '); }
  const { answered, of } = answeredOf(task?.content, a.responses);
  return begun(a) ? `Started · ${answered} of ${of} answered` : 'Opened, not started';
}

export function LearnersTab({ g, onOpen, onMark }: { g: GivenClass; onOpen: (id: string) => void; onMark: () => void }) {
  const dir = useDirectory(), [busy, setBusy] = useState(false), { given, copies } = g;
  if (!given) return null;
  const inCount = copies?.filter((c) => c.answer?.checked).length ?? 0, waiting = copies?.filter((c) => !c.answer?.checked && !begun(c.answer)) ?? [];
  const people = (dir?.groups.find((x) => x.id === given.classId)?.people ?? []).filter((p) => waiting.some((c) => c.id === p.key));
  const remind = async () => {
    if (!dir) return;
    setBusy(true);
    const told = await sendEach(dir.me, people, () => placeCard({ kind: 'lesson', title: given.title, to: `/class/${given.classId}/lesson/${given.itemId}` }, dir.me, `Please start your PDF${g.due ? `. Hand in your work by ${shortDay(g.due)}` : ''}: ${given.title}.`)).catch(() => null);
    setBusy(false);
    if (!told?.sent.length) void tell('We couldn’t send the reminder. Messages may be off in this class, or the connection was lost.');
    else showToast(`Reminder sent to ${shownPlural(told.sent.length, 'learner')}.`);
  };
  return (
    <div className="gv-learners">
      {g.list.length > 1 && <label className="field"><span>Given</span><NSelect aria-label="Given" value={given.id} onChange={(e) => g.setAt(e.target.value)}>{g.list.map((x) => <option key={x.id} value={x.id}>{x.title} · {shortDay(x.at)}</option>)}</NSelect></label>}
      <div><h3 className="gv-cls">{g.cls}</h3>
        <p className="hint" role="status">{g.gone ? 'This PDF was deleted from the class.' : copies ? `${inCount} of ${copies.length} handed in.${g.due ? ` Hand in by ${shortDay(g.due)}.` : ''}` : 'One moment…'}</p></div>
      {copies?.length === 0 && <p className="hint">No learners yet. Share your class code to add them.</p>}
      {!g.gone && <ul className="gv-list">{copies?.map((c) => (
        <li key={c.id}><button type="button" aria-pressed={g.open?.id === c.id} className={g.open?.id === c.id ? 'on' : ''} disabled={!c.answer} onClick={() => onOpen(c.id)}>
          <PersonFace id={c.id} name={c.name} size={32} /><span><b>{c.name}</b><small className={c.answer?.checked ? 'in' : ''}>{saysOf(c, g.task)}</small></span>
        </button></li>))}</ul>}
      {g.open?.answer?.checked && <button type="button" className="btn primary pds-big" onClick={onMark}><Ic n="draw" size={16} /> Mark {firstName(g.open.name)}’s copy</button>}
      {!g.gone && people.length > 0 && <button type="button" className="btn pds-big" disabled={busy} onClick={() => void remind()}>{busy ? 'Sending…' : 'Remind learners who haven’t started'}</button>}
      {g.open && <button type="button" className="btn link small" onClick={() => g.setWho(null)}>Back to my PDF</button>}
    </div>
  );
}

/** The lines on one learner's copy: kept a moment after each one, and given to the learner only when asked. */
export function useMarking(g: { open: Copy | null; given: Pick<Given, 'id' | 'classId' | 'itemId' | 'taskId'> | null }, me: string) {
  const c = g.open, given = g.given, on = !!(c?.uid && c.answer?.checked && given);
  const kept = usePenMarks('penMarks', on ? given!.classId : '', given?.taskId ?? '', c?.uid ?? ''), sent = usePenMarks('penGiven', on ? given!.classId : '', given?.taskId ?? '', c?.uid ?? '');
  const [mine, setMine] = useState<{ who: string; lines: Line[] } | null>(null), [busy, setBusy] = useState(false), [state, setState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [hand, setHand] = useState<PenHand>({ tool: 'pen', colour: 'red', thick: 1 }), back = useRef<Line[][]>([]);
  const [out, setOut] = useState('');
  const who = `${given?.id}:${c?.id ?? ''}`, whose = on ? { classId: given!.classId, itemId: given!.itemId, taskId: given!.taskId, learnerUid: c!.uid, learnerId: c!.id } : null;
  const lines = mine?.who === who ? mine.lines : kept?.lines ?? [], next = useRef<{ t: number; run: () => void } | null>(null);
  const flush = useCallback(() => { const n = next.current; next.current = null; if (n) { window.clearTimeout(n.t); n.run(); } }, []);
  useEffect(() => { back.current = []; return flush; }, [who, flush]);
  const set = (l: Line[], undoing = false) => {
    if (!whose || !kept) return;
    if (!undoing) back.current = [...back.current, lines].slice(-50);
    setMine({ who, lines: l }); setState('saving');
    if (next.current) window.clearTimeout(next.current.t);
    const run = () => void keepMarks(whose, l, me).then(() => setState('saved'), (e) => { console.error('red pen', e); setState('error'); });
    next.current = { run, t: window.setTimeout(() => { next.current = null; run(); }, 700) };
  };
  const give = async (quiet = false) => {
    if (!whose) return;
    if (next.current) { window.clearTimeout(next.current.t); next.current = null; }
    setBusy(true);
    try { await giveBack(whose, lines, me); setState('saved'); if (!quiet) showToast(`Given back to ${firstName(c!.name)}.`); }
    catch (e) { console.error(e); void tell(`We couldn’t give the copy back to ${firstName(c!.name)}. Your marks are still here. Check your connection and try again.`); }
    finally { setBusy(false); }
  };
  // On a small screen a finger moves the copy until Mark is pressed.
  return { on, out: out === who, take: (v: boolean) => setOut(v ? who : ''), ready: !!kept && !!sent, lines, set, hand, setHand, busy, state, retry: () => set(lines, true), give, undo: () => { const w = back.current.pop(); if (w) set(w, true); }, canUndo: back.current.length > 0, given: !!sent?.there, same: !!sent?.there && !!copyBackAt(c?.answer) && JSON.stringify(sent.lines) === JSON.stringify(lines) };
}
export type Marking = ReturnType<typeof useMarking>;

/** The red pen and the rest, for the pane beside the PDF and for the marking window. */
export function MarkTools({ m, row }: { m: Marking; /** One row, over the pages. */ row?: boolean }) {
  const tool = (k: PenHand['tool']) => m.setHand((h) => ({ ...h, tool: h.tool === k && k !== 'pen' ? 'pen' : k })), big = row ? '' : ' pds-big';
  const colour = <Swatches label="Colour" of={[...INK_COLORS].sort((a, b) => Number(b.k === 'red') - Number(a.k === 'red'))} on={m.hand.colour} set={(c) => m.setHand((h) => ({ ...h, colour: c, tool: h.tool === 'erase' ? 'pen' : h.tool }))} />;
  const thick = <Seg label="Thickness" value={String(m.hand.thick)} set={(v) => m.setHand((h) => ({ ...h, thick: Number(v) }))} options={[{ k: '0.6', label: 'Thin' }, { k: '1', label: 'Medium' }, { k: '2', label: 'Thick' }]} />;
  const stamps = <span className="pds-two">{([['tick', 'Tick', 'tick'], ['cross', 'Cross', 'close']] as const).map(([k, label, icon]) => <button key={k} type="button" className={'btn gv-stamp' + (m.hand.tool === k ? ' on' : '')} aria-pressed={m.hand.tool === k} onClick={() => tool(k)}><Ic n={icon} size={16} /> {label}</button>)}</span>;
  return (
    <>
      {row ? colour : <><h3>Colour</h3>{colour}</>}
      {row ? thick : <><h3>Thickness</h3>{thick}</>}
      {row ? stamps : <><h3>Stamps</h3>{stamps}</>}
      <button type="button" className={'btn' + big + (m.hand.tool === 'erase' ? ' on' : '')} aria-pressed={m.hand.tool === 'erase'} disabled={!m.lines.length && m.hand.tool !== 'erase'} onClick={() => tool('erase')}><Ic n="erase" size={16} /> Eraser</button>
      <button type="button" className={row ? 'btn' : 'btn link small'} disabled={!m.canUndo} onClick={m.undo}>Undo</button>
      {m.state === 'error' && <p className="error" role="alert">We couldn’t save your marks. They’re still on the page. <button type="button" className="btn small-btn" onClick={m.retry}>Try again</button></p>}
    </>
  );
}

/** The pages of one learner's copy with everything drawn on them: theirs, and the teacher's pen. The one view for the PDF's
 *  Learners tab and for the marking window of the class (AnswerWindow in LivePanel.tsx). */
export function CopyPages({ c, m, drawing, children }: { c: Copy; m: Marking; drawing: boolean; children: ReactNode }) {
  const own = useMemo(() => penOf(c.answer?.responses), [c.answer]);
  return (
    <OnPdf.Provider value={(pages) => <PenLayer pages={pages} sets={[...(own.length ? [{ label: `${c.name}’s highlights and drawings`, lines: own }] : []), { label: 'Your marks', lines: m.lines }]} hand={drawing ? m.hand : { tool: null, colour: 'red', thick: 1 }} onLines={drawing && m.ready ? (l) => m.set(l) : undefined} />}>{children}</OnPdf.Provider>
  );
}

export function MarkingPanel({ g, m, onClose }: { g: GivenClass; m: Marking; onClose: () => void }) {
  const c = g.open!, name = firstName(c.name);
  return (
    <Panel icon="draw" title="Mark" onClose={onClose} foot={m.on && <button type="button" className="btn primary pds-big" disabled={m.busy || !m.ready || m.same} onClick={() => void m.give()}>{m.busy ? 'Giving the copy back…' : m.same ? `Given back to ${name}` : m.given ? `Give the copy back to ${name} again` : `Give the copy back to ${name}`}</button>}>
      <p className="gv-whose">{m.on ? 'Marking' : 'Reading'} {c.name}’s copy</p>
      {!m.on ? <p className="pds-lead">{name} hasn’t handed in this copy yet. You can mark the copy once {name} hands it in.</p> : <>
        <p className="pds-lead">{m.same ? `${name} can see your marks. ${name} sees new marks when you give the copy back again.` : `${name} sees your marks when you give the copy back.`}</p>
        <MarkTools m={m} />
      </>}
    </Panel>
  );
}

/** One learner's copy, over the pages of the teacher's own PDF. */
export function LearnerCopy({ g, m, pens }: { g: GivenClass; m: Marking; /** No room for the pens beside the copy (a phone, a tablet): opens them over it. */ pens?: () => void }) {
  const c = g.open!, done = !!c.answer?.checked;
  const all = g.copies?.filter((x) => x.answer) ?? [], next = all[(all.findIndex((x) => x.id === c.id) + 1) % Math.max(1, all.length)];
  const drawing = m.on && (!pens || m.out);
  return (
    <section className="gv-over" aria-label={`${c.name}’s copy`}>
      <PhonePages drawing={drawing} label="Pages">
        {!g.task ? <Loader label="Opening the copy" /> : <CopyPages c={c} m={m} drawing={drawing}>
          <TaskRenderer key={c.id} content={g.task.content} responses={c.answer?.responses ?? {}} results={done ? g.key : null} teacherMarks={c.answer?.marks} disabled teacher work classId={g.given!.classId} itemId={g.given!.itemId} taskId={g.given!.taskId} />
        </CopyPages>}
      </PhonePages>
      <div className="gv-pill"><span>{c.name}’s copy</span>{pens && m.on && <button type="button" onClick={() => { m.take(true); pens(); }}>{drawing ? 'Pens' : 'Mark'}</button>}
        {pens && drawing ? <button type="button" onClick={() => m.take(false)}>Done</button> : <>{next && next.id !== c.id && <button type="button" onClick={() => g.setWho(next.id)}>Next learner</button>}<button type="button" onClick={() => g.setWho(null)}>My PDF</button></>}</div>
    </section>
  );
}
