import { useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AiButton, AiMark } from '../components/AiMark';
import { AiSteps } from '../components/AiSteps';
import { AiLive } from '../ai/live/AiLive';
import { taskWork } from '../ai/live/words';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { ActionsPanel, placeActionsMenu, type ActionTile } from '../ai/ActionsPanel';
import { useAiPilot } from '../ai/pilot';
import { answerText, markedProposal } from '../ai/AnswerReview';
import { AiAsk, AiFact, AiTaskCard, AiTaskWindow, type AiPlace } from '../ai/TaskWindow';
import { Chevron } from '../components/Chevron';
import { TaskRenderer } from '../components/TaskRenderer';
import type { AnswerKey } from '../lib/questions';
import { NSelect } from '../components/Select';
import '../ai/review-windows.css';

type Mode = 'next' | 'edit' | 'differentiate' | 'answers';
type Draft = { title?: string; instructions?: string; content?: JSONContent; key?: AnswerKey; notes?: string; summary?: string; entries?: { taskId: string; questionId: string; key: unknown; reason: string }[]; issues?: string[] };
type Reply = { status?: string; error?: string; requestId?: string; result?: Draft; applied?: boolean; taskId?: string };
const call = liveCallable<Record<string, unknown>, Reply>('lessonAssistant', { timeout: 930000 });
const labels: Record<Mode, string> = { next: 'Make a task with AI', edit: 'Edit with AI', differentiate: 'Make another version', answers: 'Fill in the answer key' };
const tileWhat: Record<Mode, string> = { next: 'Describe a task and we’ll make a draft for you to check.', edit: 'Change the selected task’s wording, instructions or questions.', differentiate: 'Make a version with more support or more challenge.', answers: 'Add missing answers. Your own answers stay as they are.' };
const tileIcons: Record<Mode, string> = { next: 'plus', edit: 'edit', differentiate: 'groups', answers: 'answers' };

const EXAMPLES: Record<Mode, string[]> = {
  next: ['A pair task where learners use the language to make a decision', 'A short writing task that uses today’s words again', 'A quick game to revise the key language'],
  edit: ['Make the instructions clearer and shorter', 'Make the discussion questions more personal', 'Rewrite the text with a more interesting beginning'],
  differentiate: ['Add a word bank and one worked example', 'Remove the support and ask for full sentences', 'A shorter text with the same questions'],
  answers: ['Accept both British and American spelling', 'Keep model answers under 20 words'],
};
/** A new task being made while its window is closed: `open` shows the window again. */
export type AiDraft = { state: 'making' | 'ready' | 'failed'; open: () => void };
export const FILE_AI_NEXT = 'elt:file-lesson-ai-next';
// `onTiles`: the lesson's menus show the jobs (Tools), so there's no Actions button in the bar; the
// windows still open from here.
export function FileLessonAi({ fileId, selectedTaskId, selectedTask, beforeOpen, onApplied, onOwnAi, onTiles, onDraft }: { fileId: string; selectedTaskId?: string; selectedTask?: { title?: string; instructions?: string; content?: JSONContent | null }; beforeOpen: () => Promise<void>; onApplied: (taskId: string, mode: Mode) => void; onOwnAi?: () => void; onTiles?: (tiles: ActionTile[]) => void; /** A new task on its way, with its window closed. */ onDraft?: (draft: AiDraft | null) => void }) {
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
  const [seen, setSeen] = useState(false); // the teacher has looked at how it ended and closed the window
  const storageKey = `file-lesson-ai:${fileId}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (saved?.requestId && saved?.mode) { setMode(saved.mode); setRequestId(saved.requestId); setSeen(!!saved.seen); }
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
        else if (reply.status === 'failed') { setDraftFailed(true); setError(reply.error || 'We couldn’t finish this draft. Your lesson is as it was.'); }
        else setError('');
      } catch (cause) { if (!cancelled) setError((cause as Error).message); }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [busy, draftFailed, fileId, mode, requestId, result]);
  const close = () => {
    setDialogOpen(false);
    if (!mode || !requestId || !(ready || draftFailed)) return;
    setSeen(true);
    try { localStorage.setItem(storageKey, JSON.stringify({ requestId, mode, seen: true })); } catch { /* fine */ }
  };
  // The blank lesson's “Make a task with AI” card opens the same window.
  useEffect(() => {
    const f = () => open('next');
    window.addEventListener(FILE_AI_NEXT, f);
    return () => window.removeEventListener(FILE_AI_NEXT, f);
  });
  const open = (next: Mode) => {
    if (!enabled || busy) return;
    setMode(next); setDialogOpen(true); setDirection(''); setMinutes('0'); setResult(null); setError(''); setDraftFailed(false); setRequestId(''); setSeen(false);
    try { localStorage.removeItem(storageKey); } catch { /* fine */ }
  };
  const draft = async () => {
    if (!mode || busy) return;
    if (mode === 'edit' && !direction.trim()) { setError('Describe the changes you want above Generate draft.'); return; }
    setBusy(true); setError(''); setDraftFailed(false); setSeen(false);
    const id = crypto.randomUUID();
    try {
      await beforeOpen();
      setRequestId(id);
      localStorage.setItem(storageKey, JSON.stringify({ requestId: id, mode }));
      const reply = (await live.run(call, { action: 'fileTaskAiDraft', fileId, requestId: id, mode, taskId: mode === 'next' ? '' : selectedTaskId ?? '', direction, ...(minutes !== '0' ? { minutes: Number(minutes) } : {}), variantLabel })).data;
      if (reply.status === 'completed' && reply.result) setResult(reply.result);
      else if (reply.status === 'failed') { setDraftFailed(true); setError(reply.error || 'We couldn’t finish this draft. Your lesson is as it was.'); }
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
      if (!reply.applied) throw Error('We couldn’t add the draft.');
      localStorage.removeItem(storageKey);
      onApplied(reply.taskId ?? '', mode!); setMode(null); setDialogOpen(false); setResult(null); setRequestId('');
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  // The result waits until the last change has been shown, or the teacher asks for it.
  const ready = live.showing ? null : result;
  const own = (mode === 'edit' || mode === 'differentiate') ? selectedTask : undefined;
  const place: AiPlace = ready ? 'done' : requestId || busy || live.showing ? 'work' : 'ask';
  const stays = mode === 'edit' ? 'Your task stays as it is until you use the new version.' : 'Nothing changes until you use the new version.';
  const askAgain = () => { setResult(null); setRequestId(''); setError(''); setDraftFailed(false); localStorage.removeItem(storageKey); };
  const tiles: ActionTile[] = [
          ...(Object.keys(labels) as Mode[]).filter(key => key !== 'differentiate').map(key => ({ id: key, icon: tileIcons[key], name: labels[key] + '…', what: tileWhat[key], disabled: !enabled || busy || key !== 'next' && !selectedTaskId, why: !enabled ? 'AI isn’t switched on for your account yet.' : busy ? 'Your last draft isn’t ready yet. Wait for it to finish.' : key !== 'next' && !selectedTaskId ? 'Select a task first.' : undefined, onClick: () => open(key) })),
          ...(mode && requestId && !dialogOpen ? [{ id: 'resume', icon: 'history', name: 'Resume AI draft', what: 'Go back to your last draft.', onClick: () => setDialogOpen(true) }] : []),
          ...(onOwnAi ? [{ id: 'own-ai', icon: 'copyall', name: 'Use your own AI…', what: 'Copy this task into the AI chat you use, then paste the answer here.', onClick: onOwnAi }] : []),
        ];
  const drafting = mode === 'next' && requestId && !dialogOpen && !seen ? (draftFailed ? 'failed' : result ? 'ready' : 'making') : null;
  const tell = useRef(onDraft); tell.current = onDraft;
  useEffect(() => { tell.current?.(drafting && { state: drafting, open: () => setDialogOpen(true) }); }, [drafting]);
  const report = useRef(onTiles); report.current = onTiles;
  const latest = useRef(tiles); latest.current = tiles;
  useEffect(() => { report.current?.(latest.current.map(t => ({ ...t, onClick: () => latest.current.find(x => x.id === t.id)?.onClick() }))); }, [enabled, busy, selectedTaskId, mode, requestId, dialogOpen, !!onOwnAi]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {!onTiles && <details ref={menu} className="lesson-support-tools lf-ai-tools" onToggle={e => placeActionsMenu(e.currentTarget)}><summary aria-label="Actions" data-tip="Actions"><AiMark /> <span className="tbar-label">Actions</span></summary>
      <div className="lesson-support-actions">
        <ActionsPanel onChosen={() => menu.current?.removeAttribute('open')} tiles={tiles} footnote="To see how learners are doing, open the lesson in Classes." />
      </div>
    </details>}
    {mode && dialogOpen && <AiTaskWindow title={labels[mode]} sub={own ? `“${own.title || 'This task'}”` : undefined} place={place} onClose={close}
      note={place === 'ask' ? `AI will read ${own ? 'this task and the lesson' : 'this lesson'}. ${stays}` : place === 'done' ? stays : 'Your lesson stays as it is.'}
      nowStays={mode === 'edit'} asked={direction.trim() || (mode === 'answers' ? undefined : mode === 'differentiate' ? (variantLabel === 'Stretch' ? 'More challenge' : 'More support') : 'A task for this lesson')} onChange={busy || live.showing ? undefined : askAgain}
      now={own?.content ? <AiTaskCard title={own.title} instructions={own.instructions}><TaskRenderer content={own.content} responses={{}} disabled teacher classId={'user:' + fileId} /></AiTaskCard> : undefined}
      actions={<>
        {place === 'ask' && <AiButton type="button" credits={1} uses={mode === 'edit' ? 'taskEdit' : mode === 'answers' ? 'taskAnswers' : 'taskMake'} className="btn primary" disabled={busy || mode === 'edit' && !direction.trim()} onClick={() => void draft()}>{mode === 'edit' ? 'Change the task' : mode === 'answers' ? 'Find the answers' : mode === 'differentiate' ? 'Make the version' : 'Make the task'}</AiButton>}
        {ready && <button type="button" className="btn primary" disabled={busy || mode === 'answers' && !ready.entries?.length} onClick={() => void apply()}>{busy ? 'Adding…' : mode === 'answers' ? 'Add the answers' : mode === 'edit' ? 'Use the new version' : mode === 'differentiate' ? 'Add this version' : 'Add it to the lesson'}</button>}
      </>}
      ask={<AiAsk label={mode === 'answers' ? 'Anything else to tell the AI?' : 'What would you like?'} value={direction} onChange={setDirection} disabled={busy} examples={EXAMPLES[mode]} placeholder={mode === 'edit' ? 'Say what to change in the words, instructions or questions.' : mode === 'next' ? 'Describe the task in a sentence or two.' : mode === 'differentiate' ? 'Say what to make easier or harder (optional).' : 'Leave this empty if there is nothing to say.'}
        error={error && !draftFailed ? <p role="alert" className="lf-copy-error">{error}</p> : undefined}>
        {mode === 'next' || mode === 'differentiate' ? <>
          {mode === 'differentiate' && <AiFact label="Which learners?"><NSelect aria-label="Which learners?" value={variantLabel} onChange={(event) => setVariantLabel(event.target.value as 'Supported' | 'Stretch')}><option value="Supported">Learners who need more support</option><option value="Stretch">Learners who need a challenge</option></NSelect></AiFact>}
          <AiFact label="How long"><NSelect aria-label="How long" value={minutes} onChange={(event) => setMinutes(event.target.value)}><option value="0">You decide</option>{[5, 10, 15, 20, 30, 45, 60].map((value) => <option key={value} value={String(value)}>{value} minutes</option>)}</NSelect></AiFact>
        </> : undefined}
      </AiAsk>}
      work={<>
        {live.showing && <AiLive live={live} {...taskWork(mode)} detail="You can close this window and open it again later." classId={'user:' + fileId} />}
        {requestId && !result && !live.showing && <AiSteps title={draftFailed ? 'We couldn’t finish this draft' : mode === 'answers' ? 'Filling in the answers…' : mode === 'edit' ? 'Making your changes…' : 'Making your task…'} state={draftFailed ? 'error' : 'working'}
          error={error || 'We couldn’t finish this draft. Your lesson is as it was. Press Change to try again.'}
          detail={draftFailed ? undefined : error ? 'We couldn’t check the draft. We’ll try again in a moment. Your lesson is as it was.' : 'The draft can take a few minutes. You can close this window and open it again later.'}
          steps={mode === 'answers' ? ['Reading the lesson', 'Solving each question', 'Checking the answers'] : ['Reading the lesson', mode === 'edit' ? 'Rewriting the task' : 'Writing the task', 'Checking it and its answers']} step={1} />}
      </>}
      see={ready && <>
        {error && <p role="alert" className="lf-copy-error">{error}</p>}
        {own?.content && ready.content && <h3>The new version</h3>}
        {ready.content && <AiTaskCard title={own && ready.title !== own.title ? <mark>{ready.title}</mark> : ready.title} instructions={own && ready.instructions !== own.instructions ? <mark>{ready.instructions}</mark> : ready.instructions}><TaskRenderer content={mode === 'edit' && own?.content ? markedProposal(own.content, ready.content) : ready.content} responses={{}} disabled teacher reviewAllParts revealed={ready.key} classId={'user:' + fileId} /></AiTaskCard>}
        {ready.summary && <p className="hint">{ready.summary}</p>}
        {ready.entries && <ol>{ready.entries.map((entry, index) => <li key={index}><strong>{answerText(entry.key as unknown as Record<string, unknown>)}</strong>{entry.reason && ` · ${entry.reason}`}</li>)}</ol>}
        {ready.issues?.map((issue, index) => <p className="hint" key={index}>{issue}</p>)}
        {ready.notes && <details className="ai-task-notes"><summary><Chevron side />Notes for you</summary><p>{ready.notes}</p></details>}
      </>} />}
  </>;
}
