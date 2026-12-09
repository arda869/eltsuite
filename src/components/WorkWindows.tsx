import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from './UiIcon';
import './work-windows.css';

export type Destination = { id: string; label: string; detail?: string; icon?: string; disabled?: boolean };

/** Shared destination list. The owning flow still decides which destinations are allowed. */
export function DestinationPicker({ items, selected, onSelect, label = 'Choose a destination', loading = false, empty = 'No destinations available.', breadcrumbs, onBack, onNewFolder }: {
  items: Destination[]; selected: string; onSelect: (id: string) => void; label?: string; loading?: boolean; empty?: string;
  breadcrumbs?: ReactNode; onBack?: () => void; onNewFolder?: () => void;
}) {
  const [query, setQuery] = useState('');
  const id = useId();
  const shown = items.filter(item => `${item.label} ${item.detail ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="destination-picker" aria-label={label}>
    {(breadcrumbs || onBack || onNewFolder) && <div className="destination-path">{onBack && <button className="btn small-btn" type="button" onClick={onBack} aria-label="Back to destinations">←</button>}<span>{breadcrumbs}</span>{onNewFolder && <button type="button" className="btn small-btn" onClick={onNewFolder}><UiIcon name="plus" size={14} />New folder</button>}</div>}
    <label className="destination-search" htmlFor={id}><UiIcon name="search" size={16} /><input id={id} type="search" placeholder="Search destinations" aria-label={`Search ${label.toLocaleLowerCase()}`} value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="destination-list" role="group" aria-label={label} aria-busy={loading}>
      {loading ? <p className="hint" role="status">Loading destinations…</p> : shown.map(item => <button type="button" className={'destination-row' + (selected === item.id ? ' selected' : '')} key={item.id} aria-pressed={selected === item.id} disabled={item.disabled} onClick={() => onSelect(item.id)}><span className="destination-icon"><UiIcon name={item.icon ?? 'folder'} size={20} /></span><span><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</span><span className="destination-check" aria-hidden="true">{selected === item.id ? '✓' : '›'}</span></button>)}
      {!loading && !shown.length && <p className="hint">{query ? 'No matches. Try another name.' : empty}</p>}
    </div>
  </section>;
}

/** Stable three-step body: fields stay mounted so changing a step never loses a draft. */
export function FixedSteps({ steps, current, onStep, children, footer, label = 'Progress' }: { steps: string[]; current: number; onStep?: (step: number) => void; children: ReactNode; footer?: ReactNode; label?: string }) {
  return <div className="fixed-steps"><nav aria-label={label}><ol>{steps.map((step, index) => <li key={step} className={index === current ? 'current' : index < current ? 'complete' : ''}><button type="button" aria-current={index === current ? 'step' : undefined} disabled={!onStep} onClick={() => onStep?.(index)}><span aria-hidden="true">{index < current ? '✓' : index + 1}</span>{step}</button></li>)}</ol></nav><div className="fixed-steps-body">{children}</div>{footer && <footer className="fixed-steps-footer">{footer}</footer>}</div>;
}

export function AIComparison({ before, after, beforeTitle = 'Current activity', afterTitle = 'Proposed version' }: { before: ReactNode; after: ReactNode; beforeTitle?: string; afterTitle?: string }) {
  return <div className="ai-comparison"><section><h3>{beforeTitle}</h3>{before}</section><section className="ai-comparison-proposed"><h3>{afterTitle}</h3>{after}</section></div>;
}

export function CopyToast({ message = 'Copied', onDismiss }: { message?: string; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => { const timer = window.setTimeout(() => dismiss.current(), 2500); return () => window.clearTimeout(timer); }, [message]);
  return <div className="copy-success-toast" role="status"><span aria-hidden="true">✓</span>{message}</div>;
}
