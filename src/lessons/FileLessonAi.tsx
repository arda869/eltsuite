import { useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AiButton, AiMark } from '../components/AiMark';
import { AiSteps } from '../components/AiSteps';
import { AiLive } from '../ai/live/AiLive';
import { taskWork } from '../ai/live/words';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { ActionsPanel, placeActionsMenu, type ActionTile } from '../ai/ActionsPanel';
import { useAiPilot } from '../ai/pilot';
import { answerText } from '../ai/AnswerReview';
import { TaskRenderer } from '../components/TaskRenderer';
import type { AnswerKey } from '../lib/questions';
import { Select } from '../components/Select';
import { AssistWindow, creditNote } from '../components/Window';
import '../ai/review-windows.css';

type Mode = 'next' | 'edit' | 'differentiate' | 'answers';
type Draft = { title?: string; instructions?: string; content?: JSONContent; key?: AnswerKey; notes?: string; summary?: string; entries?: { taskId: string; questionId: string; key: unknown; reason: string }[]; issues?: string[] };
type Reply = { status?: string; error?: string; requestId?: string; result?: Draft; applied?: boolean; taskId?: string };
const call = liveCallable<Record<string, unknown>, Reply>('lessonAssistant', { timeout: 930000 });
const labels: Record<Mode, string> = { next: 'Make a task with AI', edit: 'Edit with AI', differentiate: 'Make another version', answers: 'Fill in the answer key' };
const tileWhat: Record<Mode, string> = { next: 'Describe a task and we’ll make it for you to check.', edit: 'Change the selected task’s wording, instructions or questions.', differentiate: 'Make a version with more support or more challenge.', answers: 'Add missing answers. The answers you wrote stay.' };
const tileIcons: Record<Mode, string> = { next: 'plus', edit: 'edit', differentiate: 'groups', answers: 'answers' };

export const FILE_AI_NEXT = 'elt:file-lesson-ai-next';
// `onTiles`: the lesson's menus show the jobs (Tools), so there's no Actions button in the bar; the
// windows still open from here.
export function FileLessonAi({ fileId, selectedTaskId, beforeOpen, onApplied, onOwnAi, onTiles }: { fileId: string; selectedTaskId?: string; beforeOpen: () => Promise<void>; onApplied: (taskId: string) => void; onOwnAi?: () => void; onTiles?: (tiles: ActionTile[]) => void }) {
  const enabled = useAiPilot();
  const live = useLiveAi();
  const menu = useRef<HTMLDetailsElement>(null);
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
      const reply = (await live.run(call, { action: 'fileTaskAiDraft', fileId, requestId: id, mode, taskId: mode === 'next' ? '' : selectedTaskId ?? '', direction, ...(minutes !== '0' ? { minutes: Number(minutes) } : {}), variantLabel })).data;
      if (reply.status === 'completed' && reply.result) setResult(reply.result);
      else if (reply.status === 'failed') { setDraftFailed(true); setError(reply.error || 'This draft did not finish. Your lesson is unchanged.'); }
      else if (reply.error) setError(reply.error);
    } catch (cause) {
      // Stopped by the teacher: back to the request, as they left it.
      if (wasStopped(cause)) { setRequestId(''); localStorage.removeItem(storageKey); } else setError((cause as Error).message);
    }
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
  // The result waits until the last change has been shown, or the teacher asks for it.
  const ready = live.showing ? null : result;
  const tiles: ActionTile[] = [
          ...(Object.keys(labels) as Mode[]).filter(key => key !== 'differentiate').map(key => ({ id: key, icon: tileIcons[key], name: labels[key] + '…', what: tileWhat[key], disabled: !enabled || busy || key !== 'next' && !selectedTaskId, why: !enabled ? 'AI needs to be switched on for your account.' : busy ? 'Wait for the draft you started to finish.' : key !== 'next' && !selectedTaskId ? 'Select a task first.' : undefined, onClick: () => open(key) })),
          ...(mode && requestId && !dialogOpen ? [{ id: 'resume', icon: 'history', name: 'Resume AI draft', what: 'Go back to the draft you started.', onClick: () => setDialogOpen(true) }] : []),
          ...(onOwnAi ? [{ id: 'own-ai', icon: 'copyall', name: 'Use your own AI…', what: 'Copy this task for the AI chat you use, then bring its answer back.', onClick: onOwnAi }] : []),
        ];
  const report = useRef(onTiles); report.current = onTiles;
  const latest = useRef(tiles); latest.current = tiles;
  useEffect(() => { report.current?.(latest.current.map(t => ({ ...t, onClick: () => latest.current.find(x => x.id === t.id)?.onClick() }))); }, [enabled, busy, selectedTaskId, mode, requestId, dialogOpen, !!onOwnAi]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {!onTiles && <details ref={menu} className="lesson-support-tools lf-ai-tools" onToggle={e => placeActionsMenu(e.currentTarget)}><summary aria-label="Actions" data-tip="Actions"><AiMark /> <span className="tbar-label">Actions</span></summary>
      <div className="lesson-support-actions">
        <ActionsPanel onChosen={() => menu.current?.removeAttribute('open')} tiles={tiles} footnote="How learners are doing is in Classes, where learners’ answers are." />
      </div>
    </details>}
    {mode && dialogOpen && <AssistWindow kicker={<span className="ai-action-kicker"><AiMark size={14} />With AI</span>} title={labels[mode]} label={labels[mode]} onClose={close} outsideCloses={false}
      className="lesson-tool-dialog ai-action-window lf-ai-dialog"
      seeLabel={ready ? 'Review before applying' : 'Preview'}
      note={live.showing ? 'Nothing changes until you apply.' : busy ? (result ? 'Adding it to your lesson…' : 'Preparing…') : result ? 'Nothing changes until you apply.' : requestId ? 'Your draft is kept.' : mode === 'edit' && !direction.trim() ? 'Describe the changes you want to enable this.' : creditNote(1)}
      actions={<>
        {/* The one Start a new draft, for a failed draft or one the teacher no longer wants. */}
        {requestId && !result && !busy && !live.showing && <button type="button" className="btn" onClick={() => { setRequestId(''); setError(''); setDraftFailed(false); localStorage.removeItem(storageKey); }}>Start a new draft</button>}
        {ready && <button type="button" className="btn" disabled={busy} onClick={() => { setResult(null); setRequestId(''); setError(''); setDraftFailed(false); localStorage.removeItem(storageKey); }}>Change what you asked for</button>}
        {!requestId && !result && <AiButton type="button" credits={1} className="btn primary" disabled={busy || mode === 'edit' && !direction.trim()} onClick={() => void draft()}>{busy ? 'Preparing…' : 'Generate draft'}</AiButton>}
        {ready && <button type="button" className="btn primary" disabled={busy || mode === 'answers' && !ready.entries?.length} onClick={() => void apply()}>{busy ? 'Adding…' : mode === 'answers' ? 'Apply answer key' : mode === 'edit' ? 'Apply changes' : 'Add task to lesson'}</button>}
      </>}
      ask={<>
        <label className="lf-ai-direction">What would you like? <span className="hint">{mode === 'edit' ? 'Required for editing' : 'Optional'}</span>
          <textarea value={direction} onChange={event => setDirection(event.target.value)} maxLength={2500} disabled={busy || !!requestId} placeholder={mode === 'edit' ? 'Make the instructions shorter and clearer.' : mode === 'next' ? 'A pair task using today’s vocabulary.' : mode === 'differentiate' ? 'Add a word bank and an example.' : 'Accept both British and American spelling.'} />
        </label>
        {(mode === 'next' || mode === 'differentiate') && <Select label="Duration" value={minutes} options={[{ v: '0', label: 'Follow my request' }, ...[5, 10, 15, 20, 30, 45, 60].map(value => ({ v: String(value), label: `${value} minutes` }))]} search={false} disabled={busy || !!requestId} onChange={setMinutes} />}
        {mode === 'next' && <p className="hint">Describe one task or a sequence of parts. Include the level, learning aim and duration you want.</p>}
        {mode === 'differentiate' && <Select label="Version" value={variantLabel} options={[{v:'Supported',label:'Supported'},{v:'Stretch',label:'Stretch'}]} disabled={busy || !!requestId} onChange={value => setVariantLabel(value as 'Supported' | 'Stretch')} />}
        <p className="hint">You will review the draft before it changes your lesson.</p>
        {/* A failed draft shows its problem once, in the progress card beside this. */}
        {error && !draftFailed && <p role="alert" className="lf-copy-error">{error}</p>}
      </>}
      see={<>
        {!requestId && !result && <p className="wn-see-empty">Your draft appears here. Nothing changes until you apply.</p>}
        {live.showing && <AiLive live={live} {...taskWork(mode)} detail="You can close this window and come back to it." classId={'user:' + fileId} />}
        {requestId && !result && !live.showing && <AiSteps title={draftFailed ? 'This draft didn’t finish' : mode === 'answers' ? 'Filling in the answers…' : mode === 'edit' ? 'Making your changes…' : 'Making your task…'} state={draftFailed ? 'error' : 'working'}
          error={error || 'This draft didn’t finish. Your lesson is unchanged. Start a new draft to try again.'}
          detail={draftFailed ? undefined : error ? 'We couldn’t check on the draft just now. We’ll try again shortly. Your lesson is unchanged.' : 'It can take a few minutes. You can close this window and come back to it.'}
          steps={mode === 'answers' ? ['Reading the lesson', 'Solving each question', 'Checking the answers'] : ['Reading the lesson', mode === 'edit' ? 'Rewriting the task' : 'Writing the task', 'Checking it and its answers']} step={1} />}
        {ready && result && <div className="lf-ai-review ai-reveal">
          {result.title && <h3>{result.title}</h3>}
          {result.instructions && <p className="lf-ai-review__instr">{result.instructions}</p>}
          {result.summary && <p>{result.summary}</p>}
          {result.content && <TaskRenderer content={result.content} responses={{}} disabled teacher reviewAllParts revealed={result.key} classId={'user:' + fileId} />}
          {result.entries && <ol>{result.entries.map((entry, index) => <li key={index}><strong>{answerText(entry.key as unknown as Record<string, unknown>)}</strong>{entry.reason && ` · ${entry.reason}`}</li>)}</ol>}
          {result.issues?.map((issue, index) => <p className="hint" key={index}>{issue}</p>)}
          {result.notes && <details><summary>Teacher notes</summary><p style={{ whiteSpace: 'pre-wrap' }}>{result.notes}</p></details>}
        </div>}
      </>} />}
  </>;
}
