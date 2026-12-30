import { useId, useState, type ReactNode } from 'react';
import { Chevron } from './Chevron';
import { ClassRow, type PickClass } from './ClassPick';
import { onPhone } from '../lib/useMedia';
import { UiIcon } from './UiIcon';
import './work-windows.css';

export type Destination = { id: string; label: string; detail?: string; icon?: string; disabled?: boolean; /** A class, shown as classes are everywhere (ClassPick.tsx). */ cls?: PickClass };

/** Shared destination list. The owning flow still decides which destinations are allowed. */
export function DestinationPicker({ items, selected, onSelect, label = 'Choose a destination', loading = false, empty = 'No destinations available.', breadcrumbs, onBack, onNewFolder, opens = false }: {
  items: Destination[]; selected: string; onSelect: (id: string) => void; label?: string; loading?: boolean; empty?: string;
  breadcrumbs?: ReactNode; onBack?: () => void; onNewFolder?: () => void; /** Choosing one opens the next list (a class, then its lessons). */ opens?: boolean;
}) {
  const [query, setQuery] = useState('');
  const id = useId();
  const name = `Search ${label.startsWith('Choose') ? 'the list' : /^your /i.test(label) ? label.toLocaleLowerCase() : `your ${label.toLocaleLowerCase()}`}`;
  const shown = items.filter(item => `${item.label} ${item.detail ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="destination-picker" aria-label={label}>
    {(breadcrumbs || onBack || onNewFolder) && <div className="destination-path">{onBack && <button className="btn small-btn" type="button" onClick={onBack} aria-label="Previous list"><UiIcon name="back" size={16} /></button>}<span>{breadcrumbs}</span>{onNewFolder && <button type="button" className="btn small-btn" onClick={onNewFolder}><UiIcon name="plus" size={14} />New folder</button>}</div>}
    {!(onPhone() && items.length < 8) && <label className="destination-search" htmlFor={id}><UiIcon name="search" size={16} /><input id={id} type="search" placeholder={name} aria-label={name} value={query} onChange={event => setQuery(event.target.value)} /></label>}
    <div className="destination-list" role="group" aria-label={label} aria-busy={loading}>
      {loading ? <p className="hint" role="status">One moment…</p> : shown.map(item => item.cls ? <ClassRow key={item.id} c={item.cls} line={item.detail} on={selected === item.id} end={opens && <Chevron side size={14} />} className={'destination-row' + (selected === item.id ? ' selected' : '')} aria-pressed={selected === item.id} disabled={item.disabled} onClick={() => onSelect(item.id)} /> : <button type="button" className={'destination-row' + (selected === item.id ? ' selected' : '')} key={item.id} aria-pressed={selected === item.id} disabled={item.disabled} onClick={() => onSelect(item.id)}><span className="destination-icon"><UiIcon name={item.icon ?? 'folder'} size={20} /></span><span><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</span><span className="destination-check" aria-hidden="true">{selected === item.id ? <UiIcon name="check" size={16} /> : opens && <Chevron side size={14} />}</span></button>)}
      {!loading && !shown.length && <p className="hint">{query ? 'No matches. Try another name.' : empty}</p>}
    </div>
  </section>;
}

/** Stable three-step body: fields stay mounted so changing a step never loses a draft. */
export function FixedSteps({ steps, current, onStep, children, footer, label = 'Progress' }: { steps: string[]; current: number; onStep?: (step: number) => void; children: ReactNode; footer?: ReactNode; label?: string }) {
  return <div className="fixed-steps"><nav aria-label={label}><ol>{steps.map((step, index) => <li key={step} className={index === current ? 'current' : index < current ? 'complete' : ''}><button type="button" aria-current={index === current ? 'step' : undefined} disabled={!onStep} onClick={() => onStep?.(index)}><span aria-hidden="true">{index < current ? '✓' : index + 1}</span>{step}</button></li>)}</ol></nav><div className="fixed-steps-body">{children}</div>{footer && <footer className="fixed-steps-footer">{footer}</footer>}</div>;
}

