import { IdentityMark } from '../components/Identity';
import { useHideMessages } from '../components/messagesList';
import { EndLesson, LiveChip } from '../components/LiveBar';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import QRCode from 'qrcode';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { InstrView } from '../editor/InstrEditor';
import { TaskRenderer } from '../components/TaskRenderer';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { isQuestion, splitKey } from '../lib/questions';
import { lessonLiveApi, type LessonLiveAnswer, type LessonLiveParticipant, type LessonLiveRun, type LessonResult, type LessonTeacherState } from './lessonLiveApi';
import { lessonSessionApi, type PastLesson } from '../lib/lessonSession';
import { LessonSessionResults } from './LessonSessionResults';
import { sessionJoinLink as lessonJoinLink } from '../lib/site';
import './resourceLessonLive.css';

const sourceLink = (run: LessonLiveRun) => run.sourceKind === 'file' && run.fileId ? `/doc/${encodeURIComponent(run.fileId)}` : `/resource-hub?activity=lesson-${encodeURIComponent(run.resourceId || '')}`;
// A live lesson belongs to Lessons, or to the Resource Hub when it was taught straight from there.
const hubOrLessons = (file: boolean) => file ? { app: 'lessons', path: [{ label: 'Lessons', to: '/lessons' }] } : { app: 'resourcehub', path: [{ label: 'Resource Hub', to: '/resource-hub' }] };
const historyLink = (run: LessonLiveRun) => run.sourceKind === 'file' && run.fileId ? `/lesson-file/${encodeURIComponent(run.fileId)}/history` : `/resource-hub/lesson/${encodeURIComponent(run.resourceId || '')}/history`;
const dateLabel = (at?: number | null) => at ? new Date(at).toLocaleString() : 'In progress';
const scoreLabel = (got: number, max: number, answered: number) => !answered ? 'No answer' : !max ? 'Needs review' : `${got} / ${max}`;
const nodeText = (node: JSONContent): string => [node.text || '', ...(node.content || []).map(nodeText)].join(' ').replace(/\s+/g, ' ').trim();
function questionLabels(content?: JSONContent | null): Record<string, string> {
  if (!content) return {};
  const labels: Record<string, string> = {};
  let number = 0;
  const walk = (node: JSONContent, parent?: JSONContent) => {
    if (isQuestion(node)) {
      number += 1;
      const id = String(node.attrs?.id);
      const hint = String(node.attrs?.prompt || node.attrs?.label || nodeText(node) || (parent ? nodeText(parent) : '') || '').trim().slice(0, 95);
      labels[id] = hint ? `Question ${number} · ${hint}` : `Question ${number}`;
    }
    node.content?.forEach(child => walk(child, node));
  };
  walk(content);
  return labels;
}

function AnswerRows({ answers, participants }: { answers: LessonLiveAnswer[]; participants: LessonLiveParticipant[] }) {
  return <div className="rll-answer-list">{participants.map(person => {
    const answer = answers.find(item => item.pid === person.pid);
    return <article key={person.pid} className="rll-answer-row"><div className="rll-person"><span className="rll-avatar">{person.name.charAt(0).toUpperCase()}</span><strong>{person.name}</strong>{person.signal?.hand && <span className="rll-signal"><UiIcon name="hand" size={14} /> Hand raised</span>}{person.signal?.stuck && <span className="rll-signal">? Needs help</span>}{person.signal?.reaction && <span className="rll-signal">{person.signal.reaction === 'thumbsup' ? '👍' : person.signal.reaction === 'heart' ? '♥' : person.signal.reaction === 'laugh' ? '☺' : person.signal.reaction === 'wow' ? '!' : '👏'} {person.signal.reaction === 'thumbsup' ? 'Got it' : person.signal.reaction === 'heart' ? 'Love it' : person.signal.reaction === 'laugh' ? 'Funny' : person.signal.reaction === 'wow' ? 'Wow' : 'Well done'}</span>}</div><span className={`rll-score ${answer?.answered && !answer.max ? 'rll-review' : ''}`}>{answer ? scoreLabel(answer.got, answer.max, answer.answered) : 'Working'}</span>{answer?.grading && <div className="rll-question-status">{Object.entries(answer.grading).map(([qid, grade]) => <span key={qid} className={`rll-grade ${grade.status}`} title={`Question ${qid}: ${grade.status}`}>{grade.status === 'correct' ? '✓' : grade.status === 'incorrect' ? '×' : grade.status === 'partial' ? '◐' : '–'} <small>{qid.slice(0, 6)}</small></span>)}</div>}</article>;
  })}{!participants.length && <p className="rll-empty">Names appear here as learners join.</p>}</div>;
}

export function ResourceLessonLiveTeacher() {
  useHideMessages();
  const { runId = '' } = useParams();
  const [params] = useSearchParams();
  const project = params.get('project') === '1';
  const [state, setState] = useState<LessonTeacherState | null>(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const refresh = useCallback(async () => {
    try { setState(await lessonLiveApi<LessonTeacherState>('teacherState', { runId })); setError(''); }
    catch (cause) { setError((cause as Error).message); }
  }, [runId]);
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 3000); return () => window.clearInterval(timer); }, [refresh]);
  const code = state?.code || '';
  useEffect(() => {
    if (!code) { setQr(''); return; }
    void QRCode.toDataURL(lessonJoinLink(code), { width: 600, margin: 1, color: { dark: '#243c34', light: '#ffffff' } }).then(setQr).catch(() => setQr(''));
  }, [code]);
  const change = async (action: 'advance' | 'end', taskId?: string) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await lessonLiveApi(action, { runId, ...(taskId ? { taskId } : {}) }); await refresh(); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const run = state?.run;
  const finished = !!run && (run.status === 'ended' || run.expired);
  const task = state?.currentTask;
  const current = run?.currentTaskId ? run.taskIds.indexOf(run.currentTaskId) : -1;
  const nextId = run?.taskIds[current + 1];
  const activityLink = run ? sourceLink(run) : '/resource-hub';
  if (project && (!run || run.sourceKind === 'file')) return <div className="rll-projector">
    <header className="rll-projector-head"><div className="rll-projector-brand"><span className="rll-projector-brand-mark" aria-hidden="true">E</span>ELT Suite</div><div className="rll-projector-meta"><span>{run?.title || 'Live lesson'} · {run?.sourceKind === 'file' ? 'Standalone lesson' : 'Live lesson'}</span></div></header>
    <main className="rll-projector-body"><div><span className="rll-projector-kicker">LET’S BEGIN</span><h1>{code ? 'Join the lesson.' : !run && !error ? 'Preparing your lesson…' : finished ? 'The lesson has ended.' : 'Join code unavailable.'}</h1><p>{code ? 'Scan the code with your phone, then enter your name.' : !run && !error ? 'Your join code is on its way.' : finished ? 'Your teacher has finished this live lesson.' : 'Ask your teacher for a new lesson code.'}</p>{code && <><span className="rll-projector-code-label">OR TYPE THE LESSON CODE</span><strong className="rll-projector-code">{code}</strong><span className="rll-projector-url">{location.host}/lesson-join</span></>}</div>
      <div className="rll-projector-qr">{code && qr ? <img src={qr} alt={`QR code to join lesson ${code}`} /> : <span role="status">{!run && !error || code ? 'Preparing QR code…' : 'No active code'}</span>}</div></main>
    <footer className="rll-projector-foot"><span>Scan → Name → You’re in</span><span>Lesson code is filled in when you scan</span><button type="button" onClick={() => { window.close(); window.setTimeout(() => { if (!window.closed) window.location.assign(`/resource-hub/lesson/live/${encodeURIComponent(runId)}`); }, 120); }}>Close ×</button></footer>
  </div>;
  const people = state?.participants || [];
  const running = !finished && run?.status === 'running'; // the Live chip and End the lesson are in the bar
  const phase = finished ? run?.expired ? 'Expired' : 'Ended' : run?.status === 'running' ? 'Live' : run ? 'Lobby' : 'One moment…';
  const where = finished ? run?.expired ? 'This live lesson has expired. Results are saved in teaching history.' : 'This lesson has ended. Results are saved in teaching history.' : run?.status === 'running' ? `Task ${current + 1} of ${run.taskIds.length} · ${run.taskTitles[run.currentTaskId || ''] || 'Live now'}` : code ? 'Invite learners with the code or QR. Start when they are ready.' : run ? 'The join code has expired. Start a new live lesson to invite learners.' : '';
  // A slim live bar instead of a large header (board 08, row 44): where the lesson is, the code, who
  // has joined, the code shown large, teaching history and Leave. The lesson gets the rest.
  return <div className="shell rll-shell"><TopBar file noApps {...hubOrLessons(run?.sourceKind === 'file')} title={run?.title ?? 'Live lesson'} end={running ? <EndLesson disabled={busy} onEnd={() => setConfirmEnd(true)} /> : undefined}>{running && <LiveChip here={people.length} />}</TopBar><main className="rll-wrap rll-wrap-bar">
    <header className={`rll-livebar ${finished ? 'ended' : run?.status || 'loading'}`} aria-label="Live lesson">
      {!running && <span className="rll-livebar-state"><i aria-hidden="true" />{phase}</span>}
      <span className="rll-livebar-what"><h1>{run?.title || 'Live lesson'}</h1><small>{where}</small></span>
      {code && !finished && run?.status === 'running' && <span className="rll-livebar-code" aria-label={`Lesson code ${code}`}>{code}</span>}
      <span className="rll-livebar-people">{people.length > 0 && <span className="rll-livebar-faces" aria-hidden="true">{people.slice(0, 5).map(person => <span key={person.pid}>{person.name.charAt(0).toUpperCase()}</span>)}</span>}{people.length} joined</span>
      <span className="rll-livebar-gap" />
      {code && !finished && run?.status === 'running' && <button type="button" className="rll-livebar-btn" onClick={() => void navigator.clipboard.writeText(lessonJoinLink(code))}>Copy link</button>}
      {code && !finished && <a className="rll-livebar-btn" href={`/resource-hub/lesson/live/${encodeURIComponent(runId)}?project=1`} target="_blank" rel="noopener noreferrer">Show code large</a>}
      {run && <Link className="rll-livebar-btn" to={historyLink(run)}>Teaching history</Link>}
      <Link className="rll-livebar-btn" to={activityLink} title="Back to the lesson. The live lesson goes on until you end it.">Leave</Link>
    </header>
    {error && <p role="alert" className="rll-error">{error}</p>}
    {!run ? <div role="status" className="rll-card">Loading live lesson…</div> : <div className="rll-teacher-grid"><section className="rll-card rll-teacher-main">
      {!finished && run.status === 'lobby' && <><div className="rll-card-heading"><div><span className="rll-kicker">LET THEM IN</span><h2>Join this lesson</h2></div><span className="rll-count">{state?.participants.length || 0} joined</span></div>{code ? <div className="rll-lobby"><div className="rll-code"><small>Lesson code</small><strong>{code}</strong><button type="button" className="rll-secondary" onClick={() => void navigator.clipboard.writeText(lessonJoinLink(code))}>Copy join link</button></div>{qr && <img src={qr} alt={`QR code to join lesson ${code}`} />}</div> : <p className="rll-error">This join code has expired. Start a new live lesson from the resource page.</p>}<div className="rll-actions"><button type="button" className="rll-primary" disabled={busy || !run.taskIds.length || !code} onClick={() => void change('advance', run.taskIds[0])}>Start first task →</button>{!run.taskIds.length && <p className="rll-hint">Publish a learner task before starting.</p>}</div></>}
      {!finished && run.status === 'running' && <><div className="rll-card-heading"><div><span className="rll-kicker">TASK {current + 1} OF {run.taskIds.length}</span>{task?.identity && <div className="aid-row"><IdentityMark identity={task.identity} /></div>}<h2>{task?.title || run.taskTitles[run.currentTaskId || '']}</h2></div><span className="rll-count">{state?.answers.length || 0} submitted</span></div>{task && <div className="rll-task-display"><InstrView doc={task.instrDoc} text={task.instructions} /><LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(task.content, true).content} responses={{}} disabled layout={task.layout ?? 'single'} colScroll={task.colScroll ?? 'separate'} /></LocalActivityMode.Provider></div>}<div className="rll-actions">{nextId && <button type="button" className="rll-primary" disabled={busy} onClick={() => void change('advance', nextId)}>Next task →</button>}</div></>}
      {finished && <div className="rll-ended"><span aria-hidden="true">✓</span><h2>{run.expired ? 'Session expired' : 'Lesson finished'}</h2><p>Joined learners and their submitted answers are saved.</p><Link className="rll-primary" to={`${historyLink(run)}?run=${encodeURIComponent(run.runId)}`}>View results</Link></div>}
    </section><aside className="rll-card rll-people"><div className="rll-card-heading"><div><span className="rll-kicker">IN THE ROOM</span><h2>Learners & answers</h2></div><span className="rll-count">{state?.participants.length || 0}</span></div><AnswerRows participants={state?.participants || []} answers={state?.answers || []} /></aside></div>}
    {confirmEnd && <div className="rll-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmEnd(false); }}><section role="dialog" aria-modal="true" aria-labelledby="rll-end-title" className="rll-dialog"><h2 id="rll-end-title">End the lesson?</h2><p>Learners will leave the live task. Their names and submitted answers will stay in Teaching history.</p><div className="rll-actions"><button type="button" className="rll-secondary" onClick={() => setConfirmEnd(false)}>Keep teaching</button><button type="button" className="rll-primary" disabled={busy} onClick={() => { setConfirmEnd(false); void change('end'); }}>End the lesson</button></div></section></div>}
  </main></div>;
}

export function ResourceLessonHistory() {
  const { resourceId = '' } = useParams();
  const { fileId = '' } = useParams();
  const [params] = useSearchParams();
  const [runs, setRuns] = useState<LessonLiveRun[]>([]);
  const [selected, setSelected] = useState<LessonResult | null>(null);
  const [taskId, setTaskId] = useState<string>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void lessonLiveApi<{ runs: LessonLiveRun[] }>('history', fileId ? { fileId } : { resourceId }).then(result => setRuns(result.runs), cause => setError((cause as Error).message)); }, [resourceId, fileId]);
  // Lessons taught in the class screens have the class reports; lessons from before keep their own results.
  const [taught, setTaught] = useState<PastLesson[] | null>(null);
  const [open, setOpen] = useState<PastLesson | null>(null);
  useEffect(() => {
    if (!fileId) return setTaught([]);
    void lessonSessionApi<{ sessions: PastLesson[] }>('history', { fileId }).then(result => {
      setTaught(result.sessions);
      setOpen(result.sessions.find(one => one.classId === params.get('lesson')) ?? null);
    }, cause => { setTaught([]); setError((cause as Error).message); });
  }, [fileId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const requested = params.get('run'); if (requested && runs.some(run => run.runId === requested) && selected?.run.runId !== requested) void show(requested); }, [runs, params]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = async (runId: string, nextTaskId = '') => {
    setOpen(null);
    setBusy(true); setError('');
    try { setSelected(await lessonLiveApi<LessonResult>('result', { runId, ...(nextTaskId ? { taskId: nextTaskId } : {}) })); setTaskId(nextTaskId); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const place = hubOrLessons(!!fileId);
  return <div className="shell rll-shell"><TopBar {...place} title="Teaching history" path={[...place.path, ...((taught?.[0] ?? runs[0])?.title ? [{ label: (taught?.[0] ?? runs[0]).title, to: fileId ? `/doc/${encodeURIComponent(fileId)}` : `/resource-hub?activity=lesson-${encodeURIComponent(resourceId)}` }] : [])]} /><main className="rll-wrap"><header className="rll-head"><div><span className="rll-kicker">LIVE LESSON · TEACHING HISTORY</span><h1>Previous live lessons</h1><p>See who joined and how they answered each task.</p></div></header>{error && <p role="alert" className="rll-error">{error}</p>}
    <div className="rll-history-layout"><section className="rll-card"><h2>Lessons</h2>{taught?.map(one => <button type="button" key={one.classId} className={`rll-history-run ${open?.classId === one.classId ? 'active' : ''}`} onClick={() => { setSelected(null); setOpen(one); }}><strong>{one.title}</strong><span>{dateLabel(one.startedAt)} · {one.learners} {one.learners === 1 ? 'learner' : 'learners'}{one.open ? ' · on now' : ''}</span></button>)}{runs.map(run => <button type="button" key={run.runId} className={`rll-history-run ${selected?.run.runId === run.runId ? 'active' : ''}`} onClick={() => void show(run.runId)}><strong>{run.title}</strong><span>{dateLabel(run.startedAt)} · {run.participantCount} learners · {run.status}</span></button>)}{taught === null ? <p role="status">One moment…</p> : !runs.length && !taught.length && <p className="rll-empty">Nothing here yet. Teach this lesson live and each time appears here, with learners’ answers.</p>}</section><section className="rll-card rll-history-detail">{busy && <p role="status">Loading results…</p>}{open ? <><div className="rll-card-heading"><div><span className="rll-kicker">{dateLabel(open.startedAt)}</span><h2>{open.title}</h2></div><span className="rll-count">{open.learners} joined</span></div><LessonSessionResults lesson={open} /></> : selected ? <><div className="rll-card-heading"><div><span className="rll-kicker">{dateLabel(selected.run.startedAt)}</span><h2>{selected.run.title}</h2></div><span className="rll-count">{selected.participants.length} joined</span></div><div className="rll-task-tabs" aria-label="Tasks">{selected.run.taskIds.map((id, index) => <button type="button" key={id} className={id === taskId ? 'active' : ''} onClick={() => void show(selected.run.runId, id)}>{index + 1}. {selected.run.taskTitles[id]}</button>)}</div>{!taskId && <p className="rll-hint">Choose a task to see every learner’s answer and question result.</p>}<div className="rll-answer-list">{selected.participants.map(person => { const summary = person.summaries?.[taskId]; const answer = selected.answers.find(item => item.pid === person.pid && item.taskId === taskId); const labels = questionLabels(selected.task?.content); return <article key={person.pid} className="rll-result-person"><div className="rll-person"><span className="rll-avatar">{person.name.charAt(0).toUpperCase()}</span><strong>{person.name}</strong></div>{taskId && <span className="rll-score">{summary ? scoreLabel(summary.got, summary.max, summary.answered) : 'No answer'}</span>}{answer?.grading && <div className="rll-result-questions">{Object.entries(answer.grading).map(([qid, grade], index) => <div key={qid}><span className={`rll-grade ${grade.status}`}>{grade.status}</span><small>{labels[qid] || `Question ${index + 1}`}</small><strong>{grade.max ? `${grade.got}/${grade.max}` : '—'}</strong></div>)}</div>}{answer?.responses && <details><summary>Submitted responses</summary><ul>{Object.entries(answer.responses).map(([qid, value], index) => <li key={qid}><strong>{labels[qid] || `Question ${index + 1}`}</strong> {typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value)}</li>)}</ul></details>}</article>; })}</div></> : <div className="rll-empty">Select a session to review its learners and results.</div>}</section></div>
  </main></div>;
}
