import { useEffect, useState, type ReactNode } from 'react';
import '../ai/live/live.css';
import { AiMark } from './AiMark';
import './ai-steps.css';

/** Where a job is: still going, finished, or stopped by a problem. */
export type AiStepsState = 'working' | 'done' | 'error';

/** Used when a job has no steps of its own to report: the request went, the work, the result to check. */
export const AI_DEFAULT_STEPS = ['Request sent', 'Working on it', 'Ready for you to check'];
const DEFAULT_ERROR = 'We couldn’t finish your request. Try again in a moment. Your work is still here.';

const Tick = () => <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3.5 8.4 3 3 6-6.6" /></svg>;
const Bang = () => <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M8 4v5" /><circle cx="8" cy="12" r=".6" fill="currentColor" /></svg>;

/**
 * The one progress card for every AI action in ELT Suite: the steps, the one happening now (moving),
 * the ones done (ticked), the time so far, a Stop where the job can stop, and the problem when it fails.
 * Features keep their own calls; they say which step they are on.
 */
export function AiSteps({ title, detail, steps = AI_DEFAULT_STEPS, step, state = 'working', error, onStop, stopLabel = 'Stop', onRetry, retryLabel = 'Try again', slowAfter = 90, slowNote = 'Your request is taking longer than usual, but we’re still working on it. You don’t need to start again.', notes, doneSteps, className = '', children }: {
  title: ReactNode;
  detail?: ReactNode;
  steps?: string[];
  /** The step happening now, counted from 0. Without one, the first step is shown as happening, or the middle default step. */
  step?: number;
  state?: AiStepsState;
  error?: ReactNode;
  onStop?: () => void;
  stopLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
  slowAfter?: number;
  slowNote?: ReactNode;
  /** Which steps are done, when they don’t simply go in order (a second check after changes). */
  doneSteps?: boolean[];
  /** Short lines about what the AI found or is doing, newest last. */
  notes?: { id: number; text: string; kind: string }[];
  className?: string;
  children?: ReactNode;
}) {
  const [seconds, setSeconds] = useState(0);
  const working = state === 'working';
  useEffect(() => {
    if (!working) return;
    setSeconds(0);
    const timer = window.setInterval(() => setSeconds(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [working, typeof title === 'string' ? title : '']);
  const list = steps.length ? steps : AI_DEFAULT_STEPS;
  const now = Math.max(0, Math.min(list.length - 1, step ?? (list === AI_DEFAULT_STEPS ? 1 : 0)));
  const stateOf = (index: number) => state === 'done' ? 'done' : index !== now && doneSteps?.[index] ? 'done' : index < now ? 'done' : index === now ? (state === 'error' ? 'failed' : 'now') : 'todo';
  const words = { done: 'Done', now: 'Happening now', failed: 'Stopped here', todo: 'Next' } as const;
  return <div className={'ai-steps ' + className} data-state={state} role={state === 'error' ? 'alert' : 'status'} aria-live={state === 'error' ? 'assertive' : 'polite'} aria-atomic="false">
    <div className="ai-steps-head">
      <span className="ai-steps-mark" aria-hidden="true">{state === 'done' ? <Tick /> : state === 'error' ? <Bang /> : <AiMark active size={24} />}</span>
      <div className="ai-steps-text">
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
      {working && <span className="ai-steps-time" aria-hidden="true">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
    </div>
    <ol className="ai-steps-list" aria-label="Steps">
      {list.map((label, index) => {
        const at = stateOf(index);
        return <li key={label + index} data-step={at} aria-current={at === 'now' ? 'step' : undefined}>
          <span className="ai-steps-dot" aria-hidden="true">{at === 'done' ? <Tick /> : at === 'failed' ? <Bang /> : null}</span>
          <span>{label}</span>
          <span className="ai-steps-sr">{words[at]}</span>
        </li>;
      })}
    </ol>
    {!!notes?.length && <ul className="ai-steps-notes" aria-label="Notes">{notes.map(note => <li key={note.id} data-kind={note.kind}>{note.text}</li>)}</ul>}
    {working && seconds >= slowAfter && <p className="ai-steps-slow">{slowNote}</p>}
    {state === 'error' && <p className="ai-steps-error">{error || DEFAULT_ERROR}</p>}
    {children}
    {((working && onStop) || (state === 'error' && onRetry)) && <div className="ai-steps-actions">
      {state === 'error' && onRetry && <button type="button" className="btn small-btn primary" onClick={onRetry}>{retryLabel}</button>}
      {working && onStop && <button type="button" className="btn small-btn" onClick={onStop}>{stopLabel}</button>}
    </div>}
  </div>;
}

// Inline working state: the shared step card, so a long wait never looks stuck.
export function AiProgress({ label, detail, steps, step, onStop, stopLabel }: { label: string; detail?: string; steps?: string[]; step?: number; onStop?: () => void; stopLabel?: string }) {
  return <AiSteps title={label} detail={detail} steps={steps} step={step} onStop={onStop} stopLabel={stopLabel} />;
}
