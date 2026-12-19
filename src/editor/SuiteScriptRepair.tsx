import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { AiButton } from '../components/AiMark';
import { AiProgress } from '../components/AiSteps';

export type SuiteScriptRepairDestination = { kind: 'class'; classId: string } | { kind: 'file'; fileId: string } | { kind: 'resourceHub' };
export const SuiteScriptRepairContext = createContext<SuiteScriptRepairDestination | null>(null);
export function useSuiteScriptRepairDestination() { return useContext(SuiteScriptRepairContext); }
type Change = { id: string; from: number; before: string[]; after: string[] };
type Suggestion = { source: string; summary: string; lines?: number; changes?: Change[] };
const repairCall = httpsCallable<Record<string, unknown>, { status: string; suggestion: Suggestion }>(getFunctions(app, 'us-central1'), 'lessonAssistant', { timeout: 210000 });

type Row = { left?: { line: number; text: string }; right?: { line: number; text: string }; changed: boolean };
/** Lines as they are and as the fix leaves them, side by side, with unchanged lines lined up. */
export function sideBySide(before: string[], after: string[], firstLine = 1): Row[] {
  const n = before.length, m = after.length;
  const common = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) common[i][j] = before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  const rows: Row[] = [];
  let i = 0, j = 0, removed: Row['left'][] = [], added: Row['right'][] = [];
  const flush = () => { for (let k = 0; k < Math.max(removed.length, added.length); k++) rows.push({ left: removed[k], right: added[k], changed: true }); removed = []; added = []; };
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) { flush(); rows.push({ left: { line: firstLine + i, text: before[i] }, right: { line: firstLine + j, text: after[j] }, changed: false }); i++; j++; }
    else if (j < m && (i >= n || common[i][j + 1] >= common[i + 1][j])) { added.push({ line: firstLine + j, text: after[j] }); j++; }
    else { removed.push({ line: firstLine + i, text: before[i] }); i++; }
  }
  flush();
  return rows;
}

type Shown = Row | { gap: number };
/** Long runs of unchanged lines fold away, keeping two lines on each side of a change. */
export function foldUnchanged(rows: Row[], keep = 2): Shown[] {
  const near = rows.map((_, index) => rows.slice(Math.max(0, index - keep), index + keep + 1).some(row => row.changed));
  const out: Shown[] = [];
  for (let index = 0; index < rows.length;) {
    if (near[index]) { out.push(rows[index]); index++; continue; }
    let end = index; while (end < rows.length && !near[end]) end++;
    if (end - index > 1) out.push({ gap: end - index }); else out.push(rows[index]);
    index = end;
  }
  return out;
}

/** Lines now and as they would be, side by side. One table for Fix with AI and for an answer from the teacher’s own AI. */
export function SuiteScriptDiff({ before, after, from = 1, label }: { before: string[]; after: string[]; from?: number; label: string }) {
  return <table className="ss-diff" aria-label={`Lines from ${from}`}>
    <colgroup><col className="ss-diff__ncol" /><col /><col className="ss-diff__ncol" /><col /></colgroup>
    <thead><tr><th colSpan={2}>Now</th><th colSpan={2}>{label}</th></tr></thead>
    <tbody>{foldUnchanged(sideBySide(before, after, from)).map((row, index) => 'gap' in row
      ? <tr key={index} className="ss-diff__gap"><td colSpan={4}>{row.gap} unchanged lines</td></tr>
      : <tr key={index} className={row.changed ? 'is-changed' : ''}>
        <td className="ss-diff__n">{row.left?.line ?? ''}</td><td className={row.changed && row.left ? 'ss-diff-removed' : row.changed ? 'ss-diff-empty' : ''}>{row.left ? row.left.text || ' ' : ''}</td>
        <td className="ss-diff__n">{row.right?.line ?? ''}</td><td className={row.changed && row.right ? 'ss-diff-added' : row.changed ? 'ss-diff-empty' : ''}>{row.right ? row.right.text || ' ' : ''}</td>
      </tr>)}</tbody>
  </table>;
}

/**
 * An answer pasted back from the teacher’s own AI, compared with what is there now. Nothing changes until
 * the teacher chooses “Use the answer”; then it goes into the editor like any other edit.
 */
export function SuiteScriptAnswerReview({ before, after, onUse, onClose }: { before: string; after: string; onUse: () => void; onClose: () => void }) {
  const rows = sideBySide(before.split('\n'), after.split('\n'));
  const changed = rows.filter(row => row.changed).length;
  return <div className="ss-tools-overlay"><section className="ss-repair-review" role="dialog" aria-modal="true" aria-label="Review your AI’s answer">
    <header><h3>Your AI’s answer</h3><span className="ss-repair-review__scope">Check it against what’s there now.</span></header>
    {changed ? <div className="ss-repair-review__changes"><SuiteScriptDiff before={before.split('\n')} after={after.split('\n')} label="Your AI’s answer" /></div> : <p className="ss-repair-review__summary">The answer is the same as what’s there now.</p>}
    <footer>
      <span className="ss-repair-review__count"><strong>{changed === 1 ? '1 line changes.' : `${changed} lines change.`}</strong> Nothing changes until you choose “Use the answer”.</span>
      <button type="button" onClick={onClose}>Dismiss</button>
      <button type="button" className="ss-repair-review__use" disabled={!changed} onClick={() => { onUse(); onClose(); }}>Use the answer</button>
    </footer>
  </section></div>;
}

/**
 * Fix with AI. The click that opened this showed the credit, so the request starts at once. Only the
 * lines with problems go (the server cuts them out). Nothing changes until the teacher chooses “Use the fix”.
 */
export function SuiteScriptRepair({ source, problems, scope, destination, validate, onApply, onClose }: { source: string; problems: string[]; scope: 'field' | 'task' | 'activity'; destination: SuiteScriptRepairDestination; validate: (source: string) => void | Promise<void>; onApply: (source: string) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const original = useRef(source);
  const started = useRef(false);
  const start = async () => {
    setBusy(true); setError(''); setSuggestion(null);
    try {
      const reply = await repairCall({ action: 'suiteScriptRepair', requestId: crypto.randomUUID(), scope, source: original.current, problems: problems.slice(0, 20).map(problem => problem.slice(0, 800)), destination });
      const proposed = reply.data.suggestion;
      if (reply.data.status !== 'completed' || !proposed?.source) throw new Error('The fix didn’t come back complete. Try again, or correct the lines by hand.');
      await validate(proposed.source);
      setSuggestion(proposed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'We couldn’t make a fix just now. Your text is still here.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (started.current) return; started.current = true; void start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = async () => {
    if (!suggestion) return;
    if (source !== original.current) { setError('The script changed while the fix was being made. Dismiss this and ask for a new fix.'); return; }
    try { await validate(suggestion.source); onApply(suggestion.source); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This fix doesn’t work for this lesson. Your text is unchanged.'); }
  };
  // An older server returns the whole script only: compare all of it.
  const changes: Change[] = suggestion ? suggestion.changes ?? [{ id: 'all', from: 1, before: original.current.split('\n'), after: suggestion.source.split('\n') }] : [];
  const changedLines = changes.reduce((sum, change) => sum + sideBySide(change.before, change.after, change.from).filter(row => row.changed).length, 0);
  return <div className="ss-tools-overlay"><section className="ss-repair-review" role="dialog" aria-modal="true" aria-label="Review the suggested fix">
    <header><h3>{suggestion ? 'Suggested fix' : 'Fix with AI'}</h3>{suggestion && <span className="ss-repair-review__scope">{suggestion.lines ? `Only the ${suggestion.lines} lines around the problems were sent.` : 'Only the lines with problems change.'}</span>}</header>
    {busy && <AiProgress label="Making a fix…" detail="Only the lines with problems, and a little around them, are sent." />}
    {error && <p className="ss-repair-error" role="alert">{error}</p>}
    {suggestion && <>
      <p className="ss-repair-review__summary">{suggestion.summary}</p>
      <div className="ss-repair-review__changes">{changes.map(change => <SuiteScriptDiff key={change.id} before={change.before} after={change.after} from={change.from} label="With the fix" />)}</div>
    </>}
    <footer>
      {suggestion && <span className="ss-repair-review__count"><strong>{changedLines === 1 ? '1 line changes.' : `${changedLines} lines change.`}</strong> Nothing changes until you choose “Use the fix”.</span>}
      {!busy && (suggestion || error) && <AiButton type="button" credits={1} onClick={() => void start()}>Try again</AiButton>}
      <button type="button" onClick={onClose}>{suggestion ? 'Dismiss' : 'Keep editing'}</button>
      {suggestion && <button type="button" className="ss-repair-review__use" onClick={() => void apply()}>Use the fix</button>}
    </footer>
  </section></div>;
}
