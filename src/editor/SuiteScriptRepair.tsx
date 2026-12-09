import { createContext, useContext, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { AIComparison } from '../components/WorkWindows';

export type SuiteScriptRepairDestination = { kind: 'class'; classId: string } | { kind: 'file'; fileId: string } | { kind: 'resourceHub' };
export const SuiteScriptRepairContext = createContext<SuiteScriptRepairDestination | null>(null);
export function useSuiteScriptRepairDestination() { return useContext(SuiteScriptRepairContext); }
const repairCall = httpsCallable<Record<string, unknown>, { status: string; suggestion: { source: string; summary: string } }>(getFunctions(app, 'us-central1'), 'lessonAssistant', { timeout: 210000 });
export function SuiteScriptRepair({ source, problems, scope, destination, validate, onApply, onClose }: { source: string; problems: string[]; scope: 'field' | 'task' | 'activity'; destination: SuiteScriptRepairDestination; validate: (source: string) => void | Promise<void>; onApply: (source: string) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<{ source: string; summary: string } | null>(null);
  const original = useRef(source);
  const start = async () => {
    setBusy(true); setError('');
    try {
      const reply = await repairCall({ action: 'suiteScriptRepair', requestId: crypto.randomUUID(), scope, source: original.current, problems: problems.slice(0, 20).map(problem => problem.slice(0, 800)), destination });
      const proposed = reply.data.suggestion;
      if (reply.data.status !== 'completed' || !proposed?.source) throw new Error('The repair did not return a complete script.');
      await validate(proposed.source);
      setSuggestion(proposed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The repair could not be prepared.'); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    if (!suggestion) return;
    if (source !== original.current) { setError('The source changed during review. Close this review and request a repair for the current source.'); return; }
    try { await validate(suggestion.source); onApply(suggestion.source); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The repair is not valid for this lesson.'); }
  };
  const beforeLines = original.current.split('\n'), afterLines = suggestion?.source.split('\n') ?? [];
  return <div className="ss-tools-overlay"><section className="ss-repair-review" role="dialog" aria-modal="true" aria-label="Review SuiteScript syntax repair"><h3>Review a syntax repair</h3><p>{suggestion ? suggestion.summary : 'AI will suggest corrections for the reported syntax problems. Review the changes before applying them. This uses the lesson activities AI allowance.'}</p>{error && <p className="ss-repair-error" role="alert">{error}</p>}{suggestion && <AIComparison beforeTitle="Your source" afterTitle="Proposed correction" before={<pre>{beforeLines.map((line, index) => <span key={index} className={afterLines[index] === line ? '' : 'ss-diff-removed'}>{line || ' '}<br /></span>)}</pre>} after={<pre>{afterLines.map((line, index) => <span key={index} className={beforeLines[index] === line ? '' : 'ss-diff-added'}>{line || ' '}<br /></span>)}</pre>} />}<footer><button type="button" disabled={busy} onClick={onClose}>{suggestion ? 'Keep my source' : 'Keep editing'}</button>{suggestion ? <button type="button" onClick={() => void apply()}>Apply reviewed correction</button> : <button type="button" disabled={busy || source.length > 30000} onClick={() => void start()}>{busy ? 'Preparing repair…' : 'Suggest a syntax repair'}</button>}</footer></section></div>;
}
