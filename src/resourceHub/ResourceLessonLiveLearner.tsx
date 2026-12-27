import { PictureCredits } from '../components/PictureCredits';
import { creditedIn } from '../lib/pictureCredits';
import { IdentityMark } from '../components/Identity';
import { lessonStyleOf } from '../lib/lessonStyle';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { TaskRenderer } from '../components/TaskRenderer';
import { InstrView } from '../editor/InstrEditor';
import { LocalActivityMode, LocalLearnerPreviewMode } from '../communicative/LocalActivity';
import { splitKey, type Responses } from '../lib/questions';
import { Avatar } from '../components/avatars';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { IconBtn } from '../components/UiIcon';
import { Icon } from '../editor/Icons';
import { LiveDock, REACTIONS } from '../components/LiveExtras';
import { joinLessonSession } from '../lib/lessonSession';
import { lessonLiveApi, loadLessonSeat, saveLessonSeat, type LessonLearnerState, type LessonSeat } from './lessonLiveApi';
import { CodeStep, JoinFrame, NameStep, codeKind, codeWords } from '../pages/JoinParts';
import './resourceLessonLive.css';
import './learner-live-bar.css';
import { Chevron } from '../components/Chevron';

export function ResourceLessonLiveLearner() {
  const { code: routeCode = '' } = useParams();
  const [code, setCode] = useState(routeCode.replace(/\D/g, '').slice(0, 6));
  const [name, setName] = useState('');
  const [asked, setAsked] = useState(code.length === 6);
  const [seat, setSeat] = useState<LessonSeat | null>(() => { const saved = loadLessonSeat(); return routeCode && saved?.code !== routeCode ? null : saved; });
  const [state, setState] = useState<LessonLearnerState | null>(null);
  const [responses, setResponses] = useState<Responses>({});
  const [submittedTask, setSubmittedTask] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [taskListOpen, setTaskListOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const panels = usePanels('rll.learnerPanels');
  const refresh = useCallback(async () => {
    if (!seat) return;
    try { const result = await lessonLiveApi<LessonLearnerState>('learnerState', { runId: seat.runId, pid: seat.pid, token: seat.token }); setState(result); setError(''); }
    catch (cause) { setError((cause as Error).message); }
  }, [seat]);
  useEffect(() => { if (!seat) return; void refresh(); const timer = window.setInterval(() => void refresh(), 3000); return () => window.clearInterval(timer); }, [seat, refresh]);
  const task = state?.currentTask;
  useEffect(() => { setResponses(state?.responses || {}); setSubmittedTask(state?.responses && Object.keys(state.responses).length ? task?.id || '' : ''); }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const join = async () => {
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit code shown by your teacher.'); return; }
    if (!name.trim()) { setError('Add your name to join.'); return; }
    setBusy(true); setError('');
    try {
      // The lesson opens in the class lesson screen. Only a lesson started before this version stays here.
      if (await joinLessonSession(code, name.trim())) return;
      const result = await lessonLiveApi<LessonSeat>('join', { code, name: name.trim() });
      const next = { runId: result.runId, pid: result.pid, token: result.token, name: result.name, code };
      saveLessonSeat(next); setSeat(next);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const submit = async () => {
    if (!seat || !task || busy) return;
    setBusy(true); setError('');
    try { await lessonLiveApi('submit', { runId: seat.runId, pid: seat.pid, token: seat.token, taskId: task.id, responses }); setSubmittedTask(task.id); await refresh(); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const leave = () => { saveLessonSeat(null); setSeat(null); setState(null); setSubmittedTask(''); setResponses({}); };
  const signal = async (kind: 'hand' | 'stuck' | 'reaction', value: boolean | string) => {
    if (!seat) return;
    try {
      const result = await lessonLiveApi<{ signal: LessonLearnerState['signal'] }>('signal', { runId: seat.runId, pid: seat.pid, token: seat.token, kind, value });
      setState(previous => previous ? { ...previous, signal: result.signal } : previous);
      setError('');
    } catch (cause) { setError((cause as Error).message); }
  };
  if (!seat) return <JoinFrame teacher={false}>{asked ? <NameStep raw={code} onChangeCode={() => { setAsked(false); setCode(''); setError(''); }} name={name} onName={setName} onJoin={() => void join()} busy={busy} error={error} /> : <CodeStep value={code} onChange={v => { setCode(v); setError(''); }} error={error} onNext={raw => { if (codeKind(raw) === 'number') { setError(''); setAsked(true); } else if (codeKind(raw) === 'class') window.location.assign(`/join?code=${codeWords(raw)}`); else setError('A code looks like ABC-123 or 123 456. Check it and try again.'); }} />}</JoinFrame>;
  const finished = state?.run.status === 'ended' || state?.run.expired;
  return <div className="shell wide lesson-shell rll-session">
    <header className="rll-compact-live-bar"><span className={'rll-live-state' + (finished ? ' ended' : '')}><i aria-hidden="true"/>{finished ? 'Ended' : 'Live'}</span><strong>{state?.run.title || 'Your lesson'}</strong>{!finished && <span className="rll-task-count">{task ? `Task ${(state?.tasks.findIndex(item => item.id === task.id) ?? -1) + 1} of ${state?.tasks.length || 0}` : 'Waiting for your teacher'}</span>}<span className="rll-session-user"><Avatar name={seat.name} size={26}/><span>{seat.name}</span><button type="button" className="btn small-btn" onClick={leave}>Leave lesson</button></span></header>
    <div className={'lesson-layout learner rll-session-layout' + panels.cls}>
      <button type="button" className="mobile-task-toggle" aria-expanded={taskListOpen} aria-controls="rll-task-list" onClick={() => setTaskListOpen(open => !open)}><span><strong>Tasks</strong><span>{task?.title || 'Waiting for your teacher'}</span></span><Chevron open={taskListOpen} /></button>
      <nav id="rll-task-list" className={'task-list' + (taskListOpen ? ' mobile-open' : '')} aria-label="Tasks"><span className="eyebrow rll-session-list-title">Tasks</span>{state?.tasks.map(item => <div key={item.id} className={'task-row' + (item.id === task?.id ? ' on' : '')}><button type="button" className="task-pick" disabled={item.id !== task?.id || finished} title={item.id !== task?.id ? 'Your teacher will open this task' : undefined}><span>{item.title}</span>{item.id === task?.id && <span className="teacher-here"><span className="live-dot" aria-hidden="true" />Live now</span>}</button></div>)}</nav>
      <div className="center-col">{error && <p role="alert" className="rll-error">{error}</p>}
        <div className="panel-toggles"><PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" /></div>
        <main className="task-frame" data-lesson-style={lessonStyleOf(state?.run)} data-activity-number={task ? (state?.tasks.findIndex(item => item.id === task.id) ?? -1) + 1 : undefined}>
          {!state ? <div className="frame-inner" role="status"><h1 className="task-title">Loading your lesson…</h1></div> : finished ? <div className="frame-inner rll-session-message"><h1 className="task-title">The lesson is over</h1><p>Thanks, {seat.name}. You can close this page.</p></div> : !task ? <div className="frame-inner rll-session-message" role="status"><h1 className="task-title">You’re in.</h1><p>Waiting for your teacher to start the next task.</p></div> : <div className="frame-inner"><div className="frame-head">{task.identity && <div className="aid-row"><IdentityMark identity={task.identity} /></div>}<h1 className="task-title">{task.title}</h1><InstrView doc={task.instrDoc} text={task.instructions} /></div><div className="frame-body"><LocalLearnerPreviewMode.Provider value={0}><LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(task.content, true).content} responses={responses} onChange={(id, value) => { setResponses(old => ({ ...old, [id]: value })); setSubmittedTask(''); }} disabled={busy} hideAnswers layout={task.layout ?? 'single'} colScroll={task.colScroll ?? 'separate'} /></LocalActivityMode.Provider></LocalLearnerPreviewMode.Provider><PictureCredits contents={creditedIn([task])} /></div><div className="frame-foot"><span className="hint foot-status">{submittedTask === task.id ? 'Answer sent. You can edit and send it again.' : 'Your teacher will see your answer when you send it.'}</span><span className="foot-acts"><button type="button" className="btn primary" onClick={() => void submit()} disabled={busy}>{busy ? 'Sending…' : submittedTask === task.id ? 'Send updated answer' : 'Send answer'}</button></span></div></div>}
        </main>
        {!finished && <LiveDock className="rll-live-float"><div className="signal-bar" role="group" aria-label="Tell your teacher">
          <IconBtn icon="hand" label={state?.signal?.hand ? 'Lower your hand' : 'Raise your hand'} active={!!state?.signal?.hand} onClick={() => void signal('hand', !state?.signal?.hand)} />
          <IconBtn icon="stuck" label={state?.signal?.stuck ? 'I am OK now' : 'I’m stuck: tell your teacher'} active={!!state?.signal?.stuck} onClick={() => void signal('stuck', !state?.signal?.stuck)} />
          <span className="sig-react"><IconBtn icon="react" label="Send a reaction" active={reactionsOpen} aria-expanded={reactionsOpen} onClick={() => setReactionsOpen(open => !open)} />
            {reactionsOpen && <span className="sig-pop">{REACTIONS.map(reaction => <button key={reaction.key} type="button" aria-label={reaction.label} title={reaction.label} onClick={() => { void signal('reaction', reaction.key); setReactionsOpen(false); }}><Icon name={reaction.icon} size="22" /></button>)}</span>}
          </span>
        </div></LiveDock>}
      </div>
    </div>
  </div>;
}
