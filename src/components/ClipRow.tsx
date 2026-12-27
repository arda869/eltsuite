import { useState } from 'react';
import { clipIconsOnly, clipUsed } from '../lib/clipUses';
import { CommandIcon } from './CommandIcons';
import './clip-row.css';

export type ClipCell = { label: string; hint?: string; disabled?: boolean; run: () => void };
const ICON: Record<string, string> = { Cut: 'cut', Copy: 'copy' };

// Cut, Copy and Paste: one row of equal cells at the very top of every right-click menu (splitClip in lib/clipCount.ts
// takes them out of its list). Icons with their words at first; only the icons once this person knows them
// (lib/clipUses.ts), from the next time a menu opens. ← and → move along it (menuKeys.ts).
export function ClipRow({ cells }: { cells: ClipCell[] }) {
  const [icons] = useState(clipIconsOnly);
  return (
    <div className={'clip-row' + (icons ? ' is-icons' : '')} role="group" aria-label={cells.map((c) => c.label).join(', ')}>
      {cells.map((c) => (
        <button key={c.label} type="button" role="menuitem" className="ctx-item clip-cell" disabled={c.disabled} aria-label={c.label} aria-keyshortcuts={c.hint?.replace(/Ctrl/g, 'Control').replace(/⌘/g, 'Meta+')}
          data-tip={c.hint ? `${c.label}\u2002${c.hint}` : c.label} onMouseDown={(e) => e.preventDefault()} onClick={() => { clipUsed(); c.run(); }}>
          <span className="ctx-ic"><CommandIcon label={c.label} icon={ICON[c.label] ?? 'paste'} /></span>
          <span className="ctx-l">{c.label}</span>
        </button>
      ))}
    </div>
  );
}
