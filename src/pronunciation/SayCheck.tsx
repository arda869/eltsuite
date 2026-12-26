import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { Loader } from '../components/Loader';
import { TopBar } from '../components/TopBar';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { learnersCol, type Learner } from '../lib/learners';
import type { AnswerDoc, Task } from '../lib/tasks';
import { Window } from '../components/Window';
import { sayRows } from './summary';
import { inExam, sendBack, suggest, useSuggestions, useTaskChecks } from './checks';
import { markWords, nodeOf, sayOf, type SayAnswer } from './model';
import { backOf, OnlyForYou, SayReview, sureOf } from './SayReview';
import './pronunciation.css';

// Everyone's recordings for one pronunciation practice: the class on the left, one learner in the middle, and on the right
// what only the teacher sees.

type State = 'none' | 'listen' | 'check' | 'again' | 'sent';
const LINE: Record<State, string> = { none: 'Not recorded yet', listen: 'Please listen', check: 'To check', again: 'New recording', sent: 'Sent' };

export function SayCheck() {
  const { classId = '', itemId = '', taskId = '', nodeId = '' } = useParams(), [params, setParams] = useSearchParams(), navigate = useNavigate();
  const [c, setC] = useState<ClassDoc | null>(), [lesson, setLesson] = useState(''), [task, setTask] = useState<Task | null>(), [learners, setLearners] = useState<Learner[]>(), [answers, setAnswers] = useState<AnswerDoc[]>(), [failed, setFailed] = useState(false);
  useEffect(() => {
    const no = () => setFailed(true), stops = [
      onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), no),
      onSnapshot(doc(db, 'classes', classId, 'items', itemId), (s) => setLesson(String(s.data()?.title ?? '')), no),
      onSnapshot(doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId), (s) => setTask(s.exists() ? ({ id: s.id, ...s.data() } as Task) : null), no),
      onSnapshot(learnersCol(classId), (s) => setLearners(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Learner).filter((l) => l.authUid).sort((a, b) => a.displayName.localeCompare(b.displayName))), no),
      onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', taskId)), (s) => setAnswers(s.docs.map((d) => d.data() as AnswerDoc)), no),
    ];
    return () => stops.forEach((x) => x());
  }, [classId, itemId, taskId]);
  const checks = useTaskChecks(classId, taskId, nodeId), can = useSuggestions();
  const node = useMemo(() => nodeOf(task?.content, nodeId), [task, nodeId]);
  const a = useMemo(() => sayOf(node?.attrs), [node]);
  const rows = useMemo(() => (learners ?? []).map((l) => {
    const answer = answers?.find((a) => a.learnerUid === l.authUid), last = (answer?.responses?.[nodeId] as unknown as SayAnswer | undefined)?.files?.at(-1), says = answer?.marks?.[nodeId]?.say ?? [], s = last && checks[l.authUid!]?.[last.id];
    const state: State = !answer || !last ? 'none' : says.some((b) => b.file === last.id) ? 'sent' : s?.status === 'ready' && !sureOf(classId, a, s, last.id) ? 'listen' : says.length ? 'again' : 'check';
    return { l, answer, last, state, suggested: !!s && s.status !== 'failed', sure: s && !says.some((b) => b.file === last.id) ? sureOf(classId, a, s, last.id) : null, s };
  }), [learners, answers, checks, nodeId, a, classId]);
  const wanted = params.get('learner'), at = rows.find((r) => r.l.id === wanted) ?? rows.find((r) => r.state === 'listen') ?? rows.find((r) => r.state !== 'none' && r.state !== 'sent') ?? rows.find((r) => r.state !== 'none') ?? rows[0];
  // The learner on the page stays there while others send theirs.
  const pick = (id: string) => setParams((p) => { p.set('learner', id); return p; }, { replace: true });
  useEffect(() => { if (!wanted && at && answers) pick(at.l.id); }, [wanted, at?.l.id, !!answers]); // eslint-disable-line react-hooks/exhaustive-deps
  const [all, setAll] = useState<{ done: number; of: number; sending?: boolean } | null>(null), [note, setNote] = useState(''), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const waiting = rows.filter((r) => r.last && r.state !== 'sent' && !r.suggested);
  const everyone = async () => {
    setNote(''); let failedOnes = 0;
    const list = [...waiting];
    for (let i = 0; i < list.length && alive.current; i++) { setAll({ done: i, of: list.length }); try { await suggest({ classId, taskId, learnerUid: list[i].l.authUid!, nodeId }, list[i].last!.id); } catch (e) { failedOnes += 1; if ((e as { code?: string }).code === 'functions/resource-exhausted') { setNote((e as Error).message); break; } } }
    if (!alive.current) return;
    setAll(null); if (failedOnes) setNote((n) => n || `We couldn’t listen to ${failedOnes === 1 ? 'one recording' : `${failedOnes} recordings`}. Please listen yourself, or try again.`);
  };
  const sentAll = useMemo(() => sayRows(rows.map((r) => ({ uid: r.l.authUid!, name: r.l.displayName, say: r.answer?.marks?.[nodeId]?.say }))), [rows, nodeId]);
  const sures = rows.filter((r) => r.sure);
  const [reading, setReading] = useState(false), [left, setLeft] = useState<Set<string>>(new Set());
  const sendSure = async () => {
    const list = sures.filter((x) => !left.has(x.l.id)), n = list.length;
    setReading(false);
    setNote(''); let failedOnes = 0;
    const w = { classId, taskId, nodeId };
    for (let i = 0; i < n && alive.current; i++) {
      setAll({ done: i, of: n, sending: true });
      const r = list[i], at = { ...w, learnerUid: r.l.authUid! }, was = r.answer!.corrections?.[nodeId]?.status;
      try { await sendBack(at, itemId, r.answer!.marks?.[nodeId]?.say ?? [], backOf(r.sure!, a, r.s, r.last!.id, r.sure!.again && !(await inExam(at, itemId))), was === 'resubmitted' || was === 'open'); } catch (e) { console.error(e); failedOnes += 1; }
    }
    if (!alive.current) return;
    setAll(null); if (failedOnes) setNote(`We couldn’t send ${failedOnes === 1 ? 'one of them' : `${failedOnes} of them`} just now. Check your connection and try again.`);
  };
  const next = () => { const i = rows.findIndex((r) => r.l.id === at?.l.id), go = [...rows.slice(i + 1), ...rows.slice(0, i)].sort((x, y) => Number(y.state === 'listen') - Number(x.state === 'listen')).find((r) => r.state !== 'none' && r.state !== 'sent'); if (go) pick(go.l.id); };
  const gone = failed || c === null || task === null || (task && !node);
  const first = at?.l.displayName.split(' ')[0] ?? '';
  return (
    <div className="shell">
      <TopBar title="To check" file path={[{ label: c?.name ?? 'Class', to: `/class/${classId}` }, ...(lesson ? [{ label: lesson, to: `/class/${classId}/lesson/${itemId}` }] : [])]} />
      {gone ? <main className="page-frame is-panel"><h1>We can’t open this</h1><p>The practice may have been deleted, or it belongs to another class.</p><button type="button" className="btn" onClick={() => navigate(`/class/${classId}`)}>Go to the class</button></main>
        : !c || !task || !learners || !answers ? <Loader label="Opening the recordings" /> : (
        <main className="page-frame is-plain sy-page"><div className="sy-check">
          <nav aria-label="Learners"><h2>{c.name}</h2>
            {can?.ready && waiting.length > 0 && <p className="sy-off"><button type="button" className="btn small-btn" disabled={!!all} onClick={() => void everyone()}>{all && !all.sending ? `Listening, ${all.done + 1} of ${all.of}…` : `Suggest for ${waiting.length === 1 ? 'one learner' : `${waiting.length} learners`}`}</button></p>}
            {sures.length > 0 && <p className="sy-off">{sures.length === 1 ? 'One is ready and we were sure about it.' : `${sures.length} are ready and we were sure about them.`} <button type="button" className="btn small-btn" disabled={!!all} onClick={() => { setLeft(new Set()); setReading(true); }}>{all?.sending ? `Sending, ${all.done + 1} of ${all.of}…` : 'Read and send'}</button></p>}
            {note && <p className="sy-hint is-ask" role="alert">{note}</p>}
            {rows.length ? <ul>{rows.map((r) => <li key={r.l.id}><button type="button" className={r.l.id === at?.l.id ? 'on' : ''} aria-current={r.l.id === at?.l.id || undefined} onClick={() => pick(r.l.id)}><b>{r.l.displayName}</b><small className={r.state === 'listen' ? 'ask' : ''}>{LINE[r.state]}</small></button></li>)}</ul> : <p className="sy-hint">No learners yet. Share your class code and they’ll appear here as they join.</p>}</nav>
          <section aria-label={first}>{at?.answer && at.last ? <><SayReview key={at.l.id} {...{ classId, itemId, taskId, nodeId }} attrs={node!.attrs ?? {}} answer={at.answer} who={first} />{at.state === 'sent' && rows.some((r) => r.state !== 'none' && r.state !== 'sent') && <p className="sy-row"><button type="button" className="btn primary" onClick={next}>Next learner</button></p>}</>
            : at ? <><h2>{first}</h2><p>{first} hasn’t sent a recording yet. It shows here as soon as it is handed in.</p></> : null}</section>
          {at ? <OnlyForYou {...{ classId, taskId, nodeId }} learnerUid={at.l.authUid!} who={first} fileId={at.last?.id} words={markWords(a)} a={a} all={sentAll} onOpen={(uid) => { const r = rows.find((x) => x.l.authUid === uid); if (r) pick(r.l.id); }} /> : <aside />}
        </div></main>)}
      {/* Every word a learner will read is on this page before it can go. */}
      {reading && <Window title="Read and send" label="Read and send" size="lg" onClose={() => setReading(false)} actions={<><button type="button" className="btn" onClick={() => setReading(false)}>Not now</button><button type="button" className="btn primary" disabled={sures.every((r) => left.has(r.l.id))} onClick={() => void sendSure()}>Send to the ones you ticked</button></>}>
        <p>This is what each learner will read. Untick anyone you want to listen to first.</p>
        <ul className="sy-together">{sures.map((r) => { const b = backOf(r.sure!, a, r.s, r.last!.id, false); return <li key={r.l.id}><label><input type="checkbox" checked={!left.has(r.l.id)} onChange={() => setLeft((x) => { const n = new Set(x); if (!n.delete(r.l.id)) n.add(r.l.id); return n; })} /><b>{r.l.displayName}</b></label>
          {b.clear && <p>{b.clear}</p>}{b.work.map((x, i) => <p key={i}><b>Work on this:</b> {x.text}</p>)}{b.words && <p><b>{b.words.filter((x) => x.ok).length} of {b.words.length}:</b> {b.words.map((x) => `${x.word}, ${x.ok ? 'clear' : 'not yet'}`).join('; ')}</p>}</li>; })}</ul>
      </Window>}
    </div>
  );
}
