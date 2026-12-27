import { openMenuAt } from '../../components/ContextMenu';
import { useRoving } from './roving';
import { Ic, type IconName } from './ui';

// Everything a teacher can do with the PDF, in words and in three groups, in the pane on the right.
// On a tablet the groups are three buttons beside the pages that open the same lists.
export type Tool = { k: string; label: string; icon: IconName; run: () => void; disabled?: boolean };
export type Group = { k: string; label: string; icon: IconName; tools: Tool[]; /** Pressed, it does this, and opens no list (Edit on a phone). */ run?: () => void };
export function ToolList({ groups, on, small }: { groups: Group[]; on: string; small: boolean }) {
  const rove = useRoving('button');
  if (small)
    return (
      <nav {...rove} className="pds-rail" aria-label="PDF tools for teachers">
        {groups.map((g) => <button key={g.k} type="button" className={g.tools.some((t) => t.k === on) ? 'on' : ''} aria-haspopup={g.run ? undefined : 'menu'} onClick={(e) => g.run ? g.run() : openMenuAt(e.currentTarget, g.tools.map((t) => ({ label: t.label, drawn: <Ic n={t.icon} size={18} />, disabled: t.disabled, onClick: t.run })))}><Ic n={g.icon} size={20} /><span>{g.label}</span></button>)}
      </nav>
    );
  return (
    <nav {...rove} className="pds-tools" aria-label="PDF tools for teachers">
      {groups.map((g) => (
        <div key={g.k} role="group" aria-label={g.label}>
          <h3>{g.label}</h3>
          {g.tools.map((t) => <button key={t.k} type="button" className={'pds-tool' + (on === t.k ? ' on' : '')} aria-pressed={on === t.k} aria-label={t.label} disabled={t.disabled} onClick={t.run}><Ic n={t.icon} /><span>{t.label}</span></button>)}
        </div>
      ))}
    </nav>
  );
}
