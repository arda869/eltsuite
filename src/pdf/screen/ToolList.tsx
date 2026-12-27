import { useState } from 'react';
import { openMenuAt } from '../../components/ContextMenu';
import { useRoving } from './roving';
import { Ic, type IconName } from './ui';

// Everything a teacher can do with the PDF, in words and in three groups. On a tablet the groups are
// three buttons that open the same lists.
export type Tool = { k: string; label: string; icon: IconName; run: () => void; disabled?: boolean };
export type Group = { k: string; label: string; icon: IconName; tools: Tool[]; /** Pressed, it does this, and opens no list (Edit on a phone). */ run?: () => void };
export function ToolList({ groups, on, small }: { groups: Group[]; on: string; small: boolean }) {
  const [shut, setShut] = useState(() => { try { return localStorage.getItem('pdf.tools') === 'shut'; } catch { return false; } });
  const rove = useRoving('button');
  const fold = (v: boolean) => { setShut(v); try { localStorage.setItem('pdf.tools', v ? 'shut' : 'open'); } catch { /* it still folds */ } };
  if (small)
    return (
      <nav {...rove} className="pds-rail" aria-label="PDF tools for teachers">
        {groups.map((g) => <button key={g.k} type="button" className={g.tools.some((t) => t.k === on) ? 'on' : ''} aria-haspopup={g.run ? undefined : 'menu'} onClick={(e) => g.run ? g.run() : openMenuAt(e.currentTarget, g.tools.map((t) => ({ label: t.label, drawn: <Ic n={t.icon} size={18} />, disabled: t.disabled, onClick: t.run })))}><Ic n={g.icon} size={20} /><span>{g.label}</span></button>)}
      </nav>
    );
  return (
    <nav {...rove} className={'pds-tools' + (shut ? ' shut' : '')} aria-label="PDF tools for teachers">
      {groups.map((g) => (
        <div key={g.k} role="group" aria-label={g.label}>
          <h3>{g.label}</h3>
          {g.tools.map((t) => <button key={t.k} type="button" className={'pds-tool' + (on === t.k ? ' on' : '')} aria-pressed={on === t.k} aria-label={t.label} data-tip={shut ? t.label : undefined} disabled={t.disabled} onClick={t.run}><Ic n={t.icon} /><span>{t.label}</span></button>)}
        </div>
      ))}
      <button type="button" className="pds-fold" aria-expanded={!shut} aria-label={shut ? 'Show the tools’ names' : 'Hide the tools’ names'} data-tip={shut ? 'Show the names' : 'Hide the names'} onClick={() => fold(!shut)}><Ic n={shut ? 'next' : 'prev'} size={14} /></button>
    </nav>
  );
}
