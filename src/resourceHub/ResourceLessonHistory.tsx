import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import { TopBar } from '../components/TopBar';
import { isQuestion } from '../lib/questions';
import { lessonLiveApi, type LessonLiveRun, type LessonResult } from './lessonLiveApi';
import { lessonSessionApi, type PastLesson } from '../lib/lessonSession';
import { LessonSessionResults } from './LessonSessionResults';
import './resourceLessonLive.css';

// A live lesson belongs to Lessons, or to the Resource Hub when it was taught straight from there.
const hubOrLessons = (file: boolean) => file ? { app: 'lessons', path: [{ label: 'Lessons', to: '/lessons' }] } : { app: 'resourcehub', path: [{ label: 'Resource Hub', to: '/resource-hub' }] };
const dateLabel = (at?: number | null) => at ? new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'In progress';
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
    <div className="rll-history-layout"><section className="rll-card"><h2>Lessons</h2>{taught?.map(one => <button type="button" key={one.classId} className={`rll-history-run ${open?.classId === one.classId ? 'active' : ''}`} onClick={() => { setSelected(null); setOpen(one); }}><strong>{one.title}</strong><span>{dateLabel(one.startedAt)} · {one.learners} {one.learners === 1 ? 'learner' : 'learners'}{one.open ? ' · on now' : ''}</span></button>)}{runs.map(run => <button type="button" key={run.runId} className={`rll-history-run ${selected?.run.runId === run.runId ? 'active' : ''}`} onClick={() => void show(run.runId)}><strong>{run.title}</strong><span>{dateLabel(run.startedAt)} · {run.participantCount} {run.participantCount === 1 ? 'learner' : 'learners'} · {run.status}</span></button>)}{taught === null ? <p role="status">One moment…</p> : !runs.length && !taught.length && <p className="rll-empty">Nothing here yet. Teach this lesson live and each time appears here, with learners’ answers.</p>}</section><section className="rll-card rll-history-detail">{busy && <p role="status">Loading results…</p>}{open ? <><div className="rll-card-heading"><div><span className="rll-kicker">{dateLabel(open.startedAt)}</span><h2>{open.title}</h2></div><span className="rll-count">{open.learners} joined</span></div><LessonSessionResults lesson={open} /></> : selected ? <><div className="rll-card-heading"><div><span className="rll-kicker">{dateLabel(selected.run.startedAt)}</span><h2>{selected.run.title}</h2></div><span className="rll-count">{selected.participants.length} joined</span></div><div className="rll-task-tabs" aria-label="Tasks">{selected.run.taskIds.map((id, index) => <button type="button" key={id} className={id === taskId ? 'active' : ''} onClick={() => void show(selected.run.runId, id)}>{index + 1}. {selected.run.taskTitles[id]}</button>)}</div>{!taskId && <p className="rll-hint">Choose a task to see every learner’s answer and question result.</p>}<div className="rll-answer-list">{selected.participants.map(person => { const summary = person.summaries?.[taskId]; const answer = selected.answers.find(item => item.pid === person.pid && item.taskId === taskId); const labels = questionLabels(selected.task?.content); return <article key={person.pid} className="rll-result-person"><div className="rll-person"><span className="rll-avatar">{person.name.charAt(0).toUpperCase()}</span><strong>{person.name}</strong></div>{taskId && <span className="rll-score">{summary ? scoreLabel(summary.got, summary.max, summary.answered) : 'No answer'}</span>}{answer?.grading && <div className="rll-result-questions">{Object.entries(answer.grading).map(([qid, grade], index) => <div key={qid}><span className={`rll-grade ${grade.status}`}>{grade.status}</span><small>{labels[qid] || `Question ${index + 1}`}</small><strong>{grade.max ? `${grade.got}/${grade.max}` : '—'}</strong></div>)}</div>}{answer?.responses && <details><summary>Submitted responses</summary><ul>{Object.entries(answer.responses).map(([qid, value], index) => <li key={qid}><strong>{labels[qid] || `Question ${index + 1}`}</strong> {typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value)}</li>)}</ul></details>}</article>; })}</div></> : <div className="rll-empty">Select a session to review its learners and results.</div>}</section></div>
  </main></div>;
}
