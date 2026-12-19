import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { AiButton, AiMark } from '../components/AiMark';
import { useAiPilot } from '../ai/pilot';
import { TaskRenderer } from '../components/TaskRenderer';
import type { AnswerKey } from '../lib/questions';
import { dockOpen } from '../components/ChatDock';
import { Select } from '../components/Select';
import { AssistWindow, creditNote } from '../components/Window';
import '../ai/review-windows.css';

type Mode = 'next' | 'edit' | 'differentiate' | 'answers';
type Draft = { title?: string; instructions?: string; content?: JSONContent; key?: AnswerKey; notes?: string; summary?: string; entries?: { taskId: string; questionId: string; key: unknown; reason: string }[]; issues?: string[] };
type Reply = { status?: string; error?: string; requestId?: string; result?: Draft; applied?: boolean; taskId?: string };
const call = httpsCallable<Record<string, unknown>, Reply>(getFunctions(undefined, 'us-central1'), 'lessonAssistant', { timeout: 930000 });
const labels: Record<Mode, string> = { next: 'Make a task with AI', edit: 'Edit task with AI', differentiate: 'Differentiate task', answers: 'Fill missing answers' };

export const FILE_AI_NEXT = 'elt:file-lesson-ai-next';
export function FileLessonAi({ fileId, selectedTaskId, beforeOpen, onApplied, onOwnAi }: { fileId: string; selectedTaskId?: string; beforeOpen: () => Promise<void>; onApplied: (taskId: string) => void; onOwnAi?: () => void }) {
  const enabled = useAiPilot();
  const [mode, setMode] = useState<Mode | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [direction, setDirection] = useState('');
  const [minutes, setMinutes] = useState('0');
  const [variantLabel, setVariantLabel] = useState<'Supported' | 'Stretch'>('Supported');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draftFailed, setDraftFailed] = useState(false);
  const [result, setResult] = useState<Draft | null>(null);
  const [requestId, setRequestId] = useState('');
  const storageKey = `file-lesson-ai:${fileId}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (saved?.requestId && saved?.mode) { setMode(saved.mode); setRequestId(saved.requestId); }
    } catch { /* An invalid local draft reference is ignored. */ }
  }, [storageKey]);
  useEffect(() => {
    if (!mode || !requestId || result || busy || draftFailed) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const reply = (await call({ action: 'fileTaskAiStatus', fileId, requestId })).data;
        if (cancelled) return;
        if (reply.status === 'completed' && reply.result) { setResult(reply.result); setError(''); }
        else if (reply.status === 'failed') { setDraftFailed(true); setError(reply.error || 'This draft did not finish. Your lesson is unchanged.'); }
        else setError('');
      } catch (cause) { if (!cancelled) setError((cause as Error).message); }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [busy, draftFailed, fileId, mode, requestId, result]);
  const close = () => setDialogOpen(false);
  // The blank lesson's “Make a task with AI” card opens the same window.
  useEffect(() => {
    const f = () => open('next');
    window.addEventListener(FILE_AI_NEXT, f);
    return () => window.removeEventListener(FILE_AI_NEXT, f);
  });
  const open = (next: Mode) => {
    if (!enabled || busy) return;
    setMode(next); setDialogOpen(true); setDirection(''); setMinutes('0'); setResult(null); setError(''); setDraftFailed(false); setRequestId('');
    try { localStorage.removeItem(storageKey); } catch { /* fine */ }
  };
  const draft = async () => {
    if (!mode || busy) return;
    if (mode === 'edit' && !direction.trim()) { setError('Describe the changes you want above Generate draft.'); return; }
    setBusy(true); setError(''); setDraftFailed(false);
    const id = crypto.randomUUID();
    try {
      await beforeOpen();
      setRequestId(id);
      localStorage.setItem(storageKey, JSON.stringify({ requestId: id, mode }));
      const reply = (await call({ action: 'fileTaskAiDraft', fileId, requestId: id, mode, taskId: mode === 'next' ? '' : selectedTaskId ?? '', direction, ...(minutes !== '0' ? { minutes: Number(minutes) } : {}), variantLabel })).data;
      if (reply.status === 'completed' && reply.result) setResult(reply.result);
      else if (reply.status === 'failed') { setDraftFailed(true); setError(reply.error || 'This draft did not finish. Your lesson is unchanged.'); }
      else if (reply.error) setError(reply.error);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    if (!requestId || busy) return;
    setBusy(true); setError('');
    try {
      const reply = (await call({ action: 'fileTaskAiApply', fileId, requestId })).data;
      if (!reply.applied) throw Error('The draft could not be applied.');
      localStorage.removeItem(storageKey);
      onApplied(reply.taskId ?? ''); setMode(null); setDialogOpen(false); setResult(null); setRequestId('');
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  return <>
    <details className="lesson-support-tools lf-ai-tools"><summary aria-label="AI tools" data-tip="AI tools"><AiMark /> <span className="tbar-label">AI tools</span></summary>
      <div className="lesson-support-actions" onClick={event => { if ((event.target as Element).closest('button')) event.currentTarget.closest('details')?.removeAttribute('open'); }}>
        {(Object.keys(labels) as Mode[]).map(key => <AiButton key={key} type="button" className="btn small-btn" disabled={!enabled || busy || key !== 'next' && !selectedTaskId} onClick={() => open(key)}>{labels[key]}</AiButton>)}
        {mode && requestId && !dialogOpen && <button type="button" className="btn small-btn" onClick={() => setDialogOpen(true)}>Resume AI draft</button>}
        <AiButton type="button" className="btn small-btn" onClick={() => dockOpen('teaching-coach')}>Discuss with Teacher’s Companion</AiButton>
        {!selectedTaskId && <span className="hint">Select a task to edit, differentiate or fill its answers.</span>}
        {!enabled && <span className="hint">AI tools need access enabled for your account.</span>}
        <span className="hint">Learner insights appear in Classes, where learner responses are available.</span>
        {onOwnAi && <><hr className="lesson-support-sep" /><button type="button" className="btn small-btn" onClick={onOwnAi}>Use your own AI…</button></>}
      </div>
    </details>
    {mode && dialogOpen && <AssistWindow kicker={<span className="ai-action-kicker"><AiMark size={14} />With AI</span>} title={labels[mode]} label={labels[mode]} onClose={close} outsideCloses={false}
      className="lesson-tool-dialog ai-action-window lf-ai-dialog"
      seeLabel={result ? 'Review before applying' : 'Preview'}
      note={busy ? (result ? 'Saving…' : 'Preparing…') : result ? 'Nothing changes until you apply.' : requestId ? 'Your draft is saved.' : mode === 'edit' && !direction.trim() ? 'Describe the changes you want to enable this.' : creditNote(1)}
      actions={<>
        {requestId && !result && !busy && <button type="button" className="btn" onClick={() => { setRequestId(''); setError(''); setDraftFailed(false); localStorage.removeItem(storageKey); }}>Start a new draft</button>}
        {result && <button type="button" className="btn" disabled={busy} onClick={() => { setResult(null); setRequestId(''); setError(''); setDraftFailed(false); localStorage.removeItem(storageKey); }}>Revise request or try again</button>}
        {!requestId && !result && <AiButton type="button" credits={1} className="btn primary" disabled={busy || mode === 'edit' && !direction.trim()} onClick={() => void draft()}>{busy ? 'Preparing…' : 'Generate draft'}</AiButton>}
        {result && <button type="button" className="btn primary" disabled={busy || mode === 'answers' && !result.entries?.length} onClick={() => void apply()}>{busy ? 'Saving…' : mode === 'answers' ? 'Apply answer key' : mode === 'edit' ? 'Apply changes' : 'Add task to lesson'}</button>}
      </>}
      ask={<>
        <label className="lf-ai-direction">What would you like? <span className="hint">{mode === 'edit' ? 'Required for editing' : 'Optional'}</span>
          <textarea value={direction} onChange={event => setDirection(event.target.value)} maxLength={2500} disabled={busy || !!requestId} placeholder={mode === 'edit' ? 'Make the instructions shorter and clearer.' : mode === 'next' ? 'A pair task using today’s vocabulary.' : mode === 'differentiate' ? 'Add a word bank and an example.' : 'Accept both British and American spelling.'} />
        </label>
        {(mode === 'next' || mode === 'differentiate') && <Select label="Duration" value={minutes} options={[{ v: '0', label: 'Follow my request' }, ...[5, 10, 15, 20, 30, 45, 60].map(value => ({ v: String(value), label: `${value} minutes` }))]} search={false} disabled={busy || !!requestId} onChange={setMinutes} />}
        {mode === 'next' && <p className="hint">Describe one activity or a sequence of parts. Include the level, learning aim and duration you want.</p>}
        {mode === 'differentiate' && <Select label="Version" value={variantLabel} options={[{v:'Supported',label:'Supported'},{v:'Stretch',label:'Stretch'}]} disabled={busy || !!requestId} onChange={value => setVariantLabel(value as 'Supported' | 'Stretch')} />}
        <p className="hint">You will review the draft before it changes your lesson.</p>
        {error && <p role="alert" className="lf-copy-error">{error}</p>}
      </>}
      see={<>
        {!requestId && !result && <p className="wn-see-empty">Your draft appears here. Nothing changes until you apply.</p>}
        {requestId && !result && <p role="status">{draftFailed ? 'This draft did not finish. Your lesson is unchanged. Start a new draft to revise your request or try again.' : error ? 'We could not confirm the draft status. Your lesson is unchanged. We will check again shortly.' : 'Your draft is being prepared. Full lessons with slower models can take up to 15 minutes. You can close this window and return to it.'}</p>}
        {result && <div className="lf-ai-review">
          {result.title && <h3>{result.title}</h3>}
          {result.instructions && <p className="lf-ai-review__instr">{result.instructions}</p>}
          {result.summary && <p>{result.summary}</p>}
          {result.content && <TaskRenderer content={result.content} responses={{}} disabled teacher reviewAllParts revealed={result.key} classId={'user:' + fileId} />}
          {result.entries && <ul>{result.entries.map((entry, index) => <li key={index}>Task {entry.taskId}, question {entry.questionId}: {JSON.stringify(entry.key)}{entry.reason && ` — ${entry.reason}`}</li>)}</ul>}
          {result.issues?.map((issue, index) => <p className="hint" key={index}>{issue}</p>)}
          {result.notes && <details><summary>Teacher notes</summary><p style={{ whiteSpace: 'pre-wrap' }}>{result.notes}</p></details>}
        </div>}
      </>} />}
  </>;
}
