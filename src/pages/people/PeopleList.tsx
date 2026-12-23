import type { KeyboardEvent, ReactNode, TouchEvent } from 'react';
import { useRef } from 'react';
import { openMenu, type MenuItem } from '../../components/ContextMenu';
import { Marked } from './parts';

// The list at the left: sections of chats and people, one kind of row for all of them. Up and down
// move between rows; a right-click, or a long press on a phone, opens a chat's menu.

export type Row = {
  key: string;
  name: string;
  sub?: string;
  tag?: string; // before the line under the name: @you, or what matched
  time?: string;
  face: ReactNode;
  fresh?: number | true; // new messages: how many, or that there are some
  on?: boolean;
  busy?: boolean;
  open: () => void;
  menu?: () => MenuItem[];
};
export type Section = { id: string; label: string; rows: Row[] };

export function PeopleList({ sections, q, label, id = 'pp' }: { sections: Section[]; q: string; label: string; id?: string }) {
  const held = useRef(false);
  const timer = useRef(0);
  const hold = (r: Row) => ({
    onTouchStart: (e: TouchEvent) => {
      if (!r.menu) return;
      const { clientX, clientY } = e.touches[0];
      held.current = false;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        held.current = true;
        navigator.vibrate?.(12);
        openMenu(new MouseEvent('contextmenu', { clientX, clientY }), r.menu!());
      }, 520);
    },
    onTouchMove: () => window.clearTimeout(timer.current),
    onTouchEnd: () => window.clearTimeout(timer.current),
  });
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.pp-row')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    if (all[to]) (e.preventDefault(), all[to].focus());
  };
  return (
    <div className="pp-list" role="listbox" aria-label={label} onKeyDown={keys}>
      {sections.map((s) => (
        <div key={s.id} role="group" aria-labelledby={`${id}-s-${s.id}`}>
          <span className="pp-k" id={`${id}-s-${s.id}`} role="presentation">{s.label}</span>
          {s.rows.map((r) => (
            <button key={r.key} type="button" role="option" aria-selected={!!r.on} disabled={r.busy} className={'pp-row' + (r.on ? ' on' : '') + (r.fresh ? ' new' : '')} onClick={() => (held.current ? (held.current = false) : r.open())} onContextMenu={r.menu ? (e) => openMenu(e, r.menu!()) : undefined} {...hold(r)}>
              {r.face}
              <span className="pp-row-t">
                <b><Marked text={r.name} q={q} /></b>
                {r.sub && <span>{r.tag && <i className="pp-tag">{r.tag}</i>}<Marked text={r.sub} q={q} /></span>}
              </span>
              {(r.time || r.fresh) && (
                <span className="pp-row-m">
                  {r.time && <time>{r.time}</time>}
                  {r.fresh && <i className={'pp-new' + (r.fresh === true ? ' is-dot' : '')} role="img" aria-label={r.fresh === true ? 'New messages' : `${r.fresh > 9 ? 'More than 9' : r.fresh} new`}>{r.fresh === true ? '' : r.fresh > 9 ? '9+' : r.fresh}</i>}
                </span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
