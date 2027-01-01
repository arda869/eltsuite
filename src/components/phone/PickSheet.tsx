import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useHeldHeight } from '../heldHeight';
import { UiIcon } from '../UiIcon';
import { PhoneSheet } from './PhoneSheet';
import './pick-sheet.css';

export type Choice = { v: string; label: string; hint?: string; icon?: string; pic?: ReactNode; off?: boolean };

/** A choice on a phone: every drop-down (Select.tsx, MultiSelect.tsx) opens this sheet, never a list over the fields.
    `find` is a field above the choices, which waits to be pressed. `many`: several can be ticked, and it stays open. */
export function PickSheet({ title, options, chosen, onPick, onClose, find, many, clear, foot, listId, onOther, children }: {
  title: string; options: Choice[]; chosen: string[]; onPick: (v: string) => void; onClose: () => void; find?: boolean; many?: boolean;
  /** What was typed isn’t in the list: it can be added all the same. */ onOther?: (words: string) => void;
  /** The last row, which takes every tick away. */ clear?: { label: string; run: () => void }; foot?: ReactNode; listId?: string; children?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const words = q.trim().toLowerCase(), shown = words ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(words)) : options;
  useHeldHeight(list, find);
  // What is chosen now is in sight.
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-selected="true"]'), sheet = row?.closest<HTMLElement>('.pho-sheet');
    if (!row || !sheet) return;
    const r = row.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    if (r.bottom > s.bottom - 48) sheet.scrollTop += r.top - s.top - s.height / 2;
  }, []);
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, rows = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    if (!step || !rows.length) return;
    e.preventDefault();
    rows[(rows.indexOf(document.activeElement as HTMLElement) + step + rows.length) % rows.length].focus();
  };
  return (
    <PhoneSheet title={title} onClose={onClose} className="pick" overClass="pick-over">
      <div onKeyDown={key}>
        {find && <input className="pick-find" type="search" value={q} placeholder="Type to find…" aria-label={`Find in ${title}`} aria-controls={listId} autoComplete="off" enterKeyHint="done" onChange={(e) => setQ(e.target.value)} />}
        <div ref={list}>
          {onOther && words && !options.some((o) => o.label.toLowerCase() === words) && <button type="button" className="pho-row" onClick={() => { onOther(q.trim()); setQ(''); }}><UiIcon name="plus" size={22} /><span>Add “{q.trim()}”</span></button>}
          {!shown.length && !(onOther && words) && <p className="pick-none" role="status">Nothing matches.</p>}
          <div id={listId} role="listbox" aria-label={title} aria-multiselectable={many || undefined}>
            {shown.map((o) => {
              const on = chosen.includes(o.v);
              return (
                <button key={o.v} type="button" role="option" aria-selected={on} disabled={o.off} data-value={o.v} aria-label={o.pic ? o.label : undefined} aria-description={o.pic ? o.hint : undefined} className="pho-row" onClick={() => onPick(o.v)}>
                  {many && <i className={'pick-box' + (on ? ' on' : '')} aria-hidden="true">{on && <UiIcon name="check" size={16} />}</i>}
                  {o.pic ?? (o.icon ? <UiIcon name={o.icon} size={22} /> : null)}
                  <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
                  {!many && on && <UiIcon name="check" size={20} />}
                </button>
              );
            })}
            {clear && <button type="button" role="option" aria-selected="false" className="pho-row pick-clear" onClick={clear.run}><span>{clear.label}</span></button>}
          </div>
        </div>
        {children}
        {foot && <p className="pick-foot">{foot}</p>}
      </div>
    </PhoneSheet>
  );
}
