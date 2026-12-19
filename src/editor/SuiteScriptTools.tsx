import { useMemo, useState } from 'react';
import { AiButton } from '../components/AiMark';
import './suite-script-tools.css';

const paths: Record<string, string> = {
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  paste: 'M9 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 3h6v4H9z',
  copy: 'M9 9h11v12H9zM16 9V3H3v13h6',
  format: 'M4 6h16M8 10h12M8 14h12M4 18h16',
  wrap: 'M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M15 16l-2 2 2 2M4 18h5',
  smaller: 'M3 18 8 6l5 12M5 14h6M16 12h5',
  larger: 'M3 18 8 6l5 12M5 14h6M16 12h5M18.5 9.5v5',
  spell: 'M4 17 8 7l4 10M5.5 13.5h5M14 14.5l2.5 2.5L21 11',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20',
  close: 'M6 6l12 12M18 6 6 18',
  task: 'M4 4h16v16H4zM7 9h6M7 13h10M7 17h8',
  popout: 'M14 3h7v7M21 3l-9 9M10 5H4v15h15v-6',
  dock: 'M3 4h18v16H3zM15 4v16M11 9l-3 3 3 3M8 12h7',
  outline: 'M4 5h3M11 5h9M4 12h3M11 12h9M4 19h3M11 19h9',
  problems: 'M12 3 2 21h20L12 3zM12 9v5M12 18h.01',
  palette: 'M8 3v18M16 3v18M3 8h18M3 16h18',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  up: 'm6 15 6-6 6 6',
  minimap: 'M4 4h16v16H4zM15 4v16M17 7h1M17 10h1M17 13h1',
  compact: 'M3 10h18v5H3z',
  standard: 'M7 3h10v18H7z',
  wide: 'M2 5h20v14H2zM12 5v14',
  ownai: 'M4 5h11v8H8l-4 3zM20 9v8l-3-2h-5v-2',
  preview: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
};
export function SuiteScriptIcon({ name, size = 17 }: { name: string; size?: number }) {
  if (name === 'more') return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.task} /></svg>;
}
export type SuiteScriptAction = { id: string; label: string; shortcut?: string; run: () => void; disabled?: boolean };
export function SuiteScriptPalette({ actions, onClose }: { actions: SuiteScriptAction[]; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const items = useMemo(() => actions.filter(action => action.label.toLowerCase().includes(query.toLowerCase())), [actions, query]);
  const run = (action?: SuiteScriptAction) => { if (!action || action.disabled) return; onClose(); action.run(); };
  return <div className="ss-tools-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className="ss-command-palette" role="dialog" aria-modal="true" aria-label="SuiteScript command palette" onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setSelected(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length)); } else if (event.key === 'Enter') { event.preventDefault(); run(items[selected]); } }}><input autoFocus type="search" aria-label="Find a SuiteScript command" placeholder="Find a command…" value={query} onChange={event => { setQuery(event.target.value); setSelected(0); }} /><div role="listbox" aria-label="Commands">{items.map((action, index) => <button key={action.id} type="button" role="option" aria-selected={index === selected} disabled={action.disabled} onClick={() => run(action)}><span>{action.label}</span><kbd>{action.shortcut}</kbd></button>)}{!items.length && <p>No matching commands</p>}</div></section></div>;
}
/**
 * The problem window: what happened, where, and what to do. It reassures that the text is safe.
 * Fix with AI shows its credit before anything is sent.
 */
export function SuiteScriptRecovery({ problems, onContinue, onRestore, onClose, closing = false, onRepair, onGo }: { problems: string[]; onContinue: () => void; onRestore: () => void; onClose: () => void; closing?: boolean; onRepair?: () => void; onGo?: (line: number) => void }) {
  const rows = problems.map(problem => { const match = problem.match(/^Line (\d+):\s*(.*)$/s); return match ? { line: Number(match[1]), text: match[2] } : { line: 0, text: problem }; });
  const lines = new Set(rows.filter(row => row.line).map(row => row.line)).size;
  const first = rows.find(row => row.line)?.line;
  return <div className="ss-tools-overlay"><section className="ss-recovery" role="dialog" aria-modal="true" aria-label="SuiteScript needs a correction">
    <header><span className="ss-recovery__icon" aria-hidden="true">!</span><div><h3>{lines ? `We couldn’t read ${lines === 1 ? '1 line' : `${lines} lines`}` : 'We couldn’t update the lesson'}</h3><p>Everything else is saved to the lesson. Learners still see the last working version.</p></div></header>
    <ol className="ss-recovery__lines">{rows.slice(0, 6).map((row, index) => <li key={index}><span className="ss-recovery__line">{row.line ? `Line ${row.line}` : 'Script'}</span><span>{row.text}</span></li>)}</ol>
    <p className="ss-recovery__safe"><span aria-hidden="true">✓</span> Your text is still here. Nothing has been deleted.</p>
    <footer>
      {onRepair && <AiButton type="button" className="ss-recovery__fix" credits={1} onClick={onRepair}>Fix with AI</AiButton>}
      {first && onGo && <button type="button" onClick={() => onGo(first)}>Go to line {first}</button>}
      <button type="button" onClick={onRestore}>Restore last working version</button>
      <span className="ss-recovery__gap" />
      {closing && <button type="button" onClick={onClose}>Close SuiteScript</button>}
      <button type="button" onClick={onContinue}>Keep editing</button>
    </footer>
  </section></div>;
}
