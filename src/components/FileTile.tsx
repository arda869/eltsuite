import { createPortal } from 'react-dom';
import { useEffect, useId, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { useBackCloses } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import { FileLink, type Click } from '../lib/openFile';
import { usePicks, type Picks } from '../lib/filePicks';
import { openMenu, openMenuAt, type MenuItem } from './ContextMenu';
import { FolderIcon } from './FileIcon';
import { RowSwipe } from './phone/RowSwipe';
import { UiIcon } from './UiIcon';
import './file-tile.css';

// A file or a folder as a tile, the same in My Files, its Start page, Shared with me, the organisation's
// library and each app's own files. How they are chosen and opened is usePicks (src/lib/filePicks.ts).

type Drag = { draggable?: boolean; onDragStart?: (e: DragEvent) => void; onDragOver?: (e: DragEvent) => void; onDragLeave?: () => void; onDrop?: (e: DragEvent) => void };
type Common = {
  id: string; name: string; picks: Picks;
  /** The name as something else: a box to rename it in. */ title?: ReactNode;
  menu?: () => MenuItem[]; drag?: Drag; cut?: boolean; className?: string;
};
const HOW = 'file-how';
/** Said once on the page; every tile points to it. */
export const PickHow = () => <span id={HOW} hidden>Press Enter to open, or Space to choose.</span>;

export const canHover = () => !window.matchMedia('(hover: none)').matches;
const MoreButton = ({ name, menu }: { name: string; menu: () => MenuItem[] }) => (
  <button type="button" className="ftile-more" aria-label={`More for ${name}`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, menu())}>
    <UiIcon name="more" size={18} />
  </button>
);
export function PickBox({ id, name, picks }: { id: string; name: string; picks: Picks }) {
  const on = picks.sel.has(id);
  return (
    <button type="button" role="checkbox" className="ma-pick" aria-checked={on} aria-label={`Choose ${name}`} onClick={(e) => (e.stopPropagation(), picks.select(id, { shiftKey: e.shiftKey, metaKey: true, ctrlKey: true }))}>
      {on && <UiIcon name="check" size={12} />}
    </button>
  );
}

function Main({ id, name, picks, title, to, label, about, children }: Pick<Common, 'id' | 'name' | 'picks' | 'title'> & { to?: string; label?: string; /** The words under it, read after its name. */ about?: string; children: ReactNode }) {
  // While it is renamed, the tile holds a text box, so it isn't a button.
  if (title) return <span className="ftile-main">{children}</span>;
  const own = { className: 'ftile-main', 'data-main': true, 'aria-describedby': about ? `${about} ${HOW}` : HOW, ...picks.press(id) };
  return to
    ? <FileLink to={to} label={label} draggable={false} {...own} aria-label={picks.sel.has(id) ? `${name}, chosen` : name}>{children}</FileLink>
    : <button type="button" {...own} aria-label={name} aria-pressed={picks.sel.has(id)}>{children}</button>;
}

export function FileTile({ id, name, picks, title, menu, drag, cut, className = '', icon, preview, lead, note, what, marks, to, label, acts }: Common & {
  icon: ReactNode; preview: ReactNode; /** Before the note: whose it is. */ lead?: ReactNode; /** Why it is here, or its kind and when it changed. */ note?: ReactNode;
  /** Small signs over the preview: shared, a length. */ marks?: ReactNode;
  /** What it is, when the note doesn't say it: its icon in words. */ what?: string;
  /** Its address, when it has one. */ to?: string; label?: string; /** More buttons before its ⋮. */ acts?: ReactNode;
}) {
  const about = useId();
  return (
    <article data-sel={id} data-cut={cut || undefined} className={`ma-card ftile-file ${picks.sel.has(id) ? 'chosen ' : ''}${className}`} onContextMenu={menu && picks.menu(id, (e) => openMenu(e, picks.several(id, menu())))} {...drag}>
      <Main id={id} name={name} picks={picks} title={title} to={to} label={label} about={what || note ? about : undefined}>
        <span className="ftile-h"><span className="ftile-ic" data-tip={what}>{icon}</span>{title ?? <b className="ftile-name" title={name}>{name}</b>}</span>
        <span className="ftile-prev">{preview}{marks}</span>
        {(note || lead || what) && <span className="ftile-f">{lead}<span className="ftile-note" id={about}>{what && <span className="sr-only">{what}. </span>}{note}</span></span>}
      </Main>
      {canHover() && <PickBox id={id} name={name} picks={picks} />}
      <span className="ftile-acts">{acts}{menu && <MoreButton name={name} menu={() => picks.several(id, menu())} />}</span>
    </article>
  );
}

export function FolderTile({ id, name, picks, title, menu, drag, cut, note, locked, over, className = '' }: Common & { note?: ReactNode; locked?: boolean; /** Something is being dragged over it. */ over?: boolean }) {
  return (
    <div data-sel={id} data-cut={cut || undefined} className={`ma-card ma-fcard ftile-folder ${picks.sel.has(id) ? 'chosen ' : ''}${over ? 'drop ' : ''}${className}`} onContextMenu={menu && picks.menu(id, (e) => openMenu(e, picks.several(id, menu())))} {...drag}>
      <Main id={id} name={name} picks={picks} title={title}>
        <FolderIcon size={26} open={over} locked={locked} />
        <span className="ftile-ft">{title ?? <b className="ftile-name" title={name}>{name}</b>}{note && <small className="ftile-note">{note}</small>}</span>
      </Main>
      {menu && <span className="ftile-acts"><MoreButton name={name} menu={() => picks.several(id, menu())} /></span>}
    </div>
  );
}

/** The bar for what is chosen. It lies over the tools or the heading (in .ma-toolwrap), so nothing below moves.
    On a phone it is at the foot, in place of the bar there, and every action has its name. `here`: it stays where it is. */
export function SelectionBar({ picks, children, here, label = 'Actions for the selected files' }: { picks: Pick<Picks, 'sel' | 'clear' | 'all'>; label?: string; children?: ReactNode; here?: boolean }) {
  const foot = usePhone() && !here, on = foot && picks.sel.size > 0;
  useBackCloses(on, picks.clear);
  useEffect(() => {
    if (!on) return;
    document.documentElement.setAttribute('data-phone-picks', '');
    return () => document.documentElement.removeAttribute('data-phone-picks');
  }, [on]);
  if (!picks.sel.size) return null;
  if (foot) return createPortal(
    <div className="pho-picks" role="toolbar" aria-label={label}>
      <div><button type="button" className="pho-x" aria-label="Clear" onClick={picks.clear}><UiIcon name="close" size={22} /></button><b role="status">{picks.sel.size} selected</b><button type="button" className="btn link" onClick={picks.all}>Select all</button></div>
      <div className="pho-picks-acts">{children}</div>
    </div>, document.body);
  return (
    <div className="ma-selbar" role="toolbar" aria-label={label}>
      <button type="button" className="ftile-more" aria-label="Clear" data-tip="Clear" onClick={picks.clear}><UiIcon name="close" size={16} /></button>
      <b role="status">{picks.sel.size} selected</b>
      {children}
      <span style={{ flex: 1 }} />
      <button type="button" className="btn link small" onClick={picks.all}>Select all</button>
    </div>
  );
}
export const BarButton = ({ icon, label, onClick, menu }: { icon: string; label: string; menu?: boolean; onClick: (e: MouseEvent<HTMLButtonElement>) => void }) => (
  <button type="button" className="btn small-btn" aria-label={label} aria-haspopup={menu ? 'menu' : undefined} onClick={onClick}
    /* In a narrow bar only the icon shows, so its name is a tip. */ onPointerEnter={(e) => (e.currentTarget.offsetWidth < 40 ? e.currentTarget.setAttribute('data-tip', label) : e.currentTarget.removeAttribute('data-tip'))}><UiIcon name={icon} size={14} /> {label}</button>
);

export type GridItem = { id: string; name: string; icon: ReactNode; preview: ReactNode; lead?: ReactNode; note?: ReactNode; what?: string; to?: string; open: (e?: Click) => void; menu?: () => MenuItem[] };
/** A page's grid of files under its heading, with everything a grid of files does. */
export function TileGrid({ items, heading, from, bar }: { items: GridItem[]; heading?: ReactNode; /** What the file's mark says it goes back to. */ from?: string; bar?: (chosen: Set<string>, picks: Picks) => ReactNode }) {
  const picks = usePicks(items.map((i) => i.id), (k, e) => items.find((i) => i.id === k)?.open(e));
  const one = picks.sel.size === 1 ? items.find((i) => picks.sel.has(i.id)) : undefined, phone = usePhone();
  return (
    <>
      <div className="ma-toolwrap ftile-heading">
        {heading}
        <SelectionBar picks={picks}>
          {one && <BarButton icon="fullscreen" label="Open" onClick={() => one.open(null)} />}
          {bar?.(picks.sel, picks)}
          {one?.menu && <BarButton icon="more" label="More" menu onClick={(e) => openMenuAt(e.currentTarget, one.menu!())} />}
        </SelectionBar>
      </div>
      <PickHow />
      {/* On a phone they are rows, as in My Files: the whole name, ••• and a swipe. */}
      <div className={'ftile-grid' + (phone ? ' is-rows' : '')}>
        {phone && <RowSwipe menu={(k) => items.find((i) => i.id === k)?.menu?.() ?? []} />}
        {items.map((i) => <FileTile key={i.id} id={i.id} name={i.name} picks={picks} icon={i.icon} preview={i.preview} lead={i.lead} note={i.note} what={i.what} to={i.to} label={from} menu={i.menu} />)}
      </div>
    </>
  );
}
