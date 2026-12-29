import type { KeyboardEvent, ReactNode } from 'react';
import { openMenu, type MenuItem } from '../../components/ContextMenu';
import { RowSwipe } from '../../components/phone';
import { byTouch } from '../../lib/touch';
import { Marked } from './parts';
import { Chevron } from '../../components/Chevron';
import { UiIcon } from '../../components/UiIcon';

// The list at the left: sections of chats and people, one kind of row for all of them. Up and down
// move between rows; a right-click, or a long press on a phone, opens a chat's menu.

export type Row = {
  key: string;
  name: string;
  sub?: string;
  tag?: string; // before the line under the name: @you, or what matched
  time?: string;
  face: ReactNode;
  pinned?: boolean; // kept at the top by this person
  fresh?: number | true; // new messages: how many, or that there are some
  on?: boolean;
  busy?: boolean;
  open: () => void;
  menu?: () => MenuItem[];
};
export type Section = { id: string; label: string; rows: Row[] };

/** One row at the end of the list that opens and closes a section: the chats of past classes. */
export type Folded = { label: string; rows: Row[]; open: boolean; toggle: () => void };

export function PeopleList({ sections, q, label, id = 'pp', empty, folded }: { sections: Section[]; q: string; label: string; id?: string; empty?: ReactNode; folded?: Folded }) {
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.pp-row, .pp-fold')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    if (all[to]) (e.preventDefault(), all[to].focus());
  };
  return (
    <div className="pp-swipes">
    {byTouch() && <RowSwipe menu={(k) => [...sections.flatMap((s) => s.rows), ...(folded?.rows ?? [])].find((r) => r.key === k)?.menu?.() ?? []} />}
    <div className="pp-list" onKeyDown={keys}>
      {!sections.length && empty}
      {!!sections.length && <div role="listbox" aria-label={label}>{sections.map((s) => (
        <div key={s.id} role="group" aria-labelledby={`${id}-s-${s.id}`}>
          <span className="pp-k" id={`${id}-s-${s.id}`} role="presentation">{s.label}</span>
          {s.rows.map((r) => (
            <PeopleRow key={r.key} r={r} q={q} />
          ))}
        </div>
      ))}</div>}
      {folded && <>
        <button type="button" className="pp-fold" aria-expanded={folded.open} onClick={folded.toggle}>
          <Chevron side open={folded.open} /><b>{folded.label}</b><span>{folded.rows.length}</span>
        </button>
        {folded.open && <div role="listbox" aria-label={folded.label}>{folded.rows.map((r) => <PeopleRow key={r.key} r={r} q={q} />)}</div>}
      </>}
    </div>
    </div>
  );
}

function PeopleRow({ r, q }: { r: Row; q: string }) {
  return (
    <button type="button" role="option" aria-selected={!!r.on} disabled={r.busy} className={'pp-row' + (r.on ? ' on' : '') + (r.fresh ? ' new' : '')} onClick={r.open} onContextMenu={r.menu ? (e) => openMenu(e, r.menu!()) : undefined} data-hold={r.menu ? '' : undefined} data-row={r.menu ? r.key : undefined} data-called={r.name}>
      {r.face}
      <span className="pp-row-t">
        <b><Marked text={r.name} q={q} /></b>
        {r.sub && <span>{r.tag && <i className="pp-tag">{r.tag}</i>}<Marked text={r.sub} q={q} /></span>}
      </span>
      {(r.time || r.fresh || r.pinned) && (
        <span className="pp-row-m">
          {(r.time || r.pinned) && <span className="pp-row-w">{r.pinned && <i className="pp-pin" role="img" aria-label="Pinned"><UiIcon name="pin" size={12} /></i>}{r.time && <time>{r.time}</time>}</span>}
          {r.fresh && <i className={'pp-new' + (r.fresh === true ? ' is-dot' : '')} role="img" aria-label={r.fresh === true ? 'New messages' : `${r.fresh > 9 ? 'More than 9' : r.fresh} new`}>{r.fresh === true ? '' : r.fresh > 9 ? '9+' : r.fresh}</i>}
        </span>
      )}
    </button>
  );
}
