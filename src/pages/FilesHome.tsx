import { dayDiff } from '../lib/days';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { NSelect } from '../components/Select';
import { Window } from '../components/Window';
import { Chevron } from '../components/Chevron';
import { FileTile, FolderTile, PickHow } from '../components/FileTile';
import { LessonPage } from '../components/LessonPage';
import type { CardLesson } from '../lib/lessonPages';
import { FileIcon, kindColour, type FileKind } from '../components/FileIcon';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { formatBytes } from '../lib/archive';
import { useDismiss } from '../lib/useDismiss';
import type { Picks } from '../lib/filePicks';
import './files-home.css';
import '../components/files-bar.css';

// My Files' Home (SOW-029, 14): the start page. Folders you use, then suggested files (this week's lessons first,
// then the latest), each with the reason it is there in teacher terms, then things to make. The tools row (FileFilters) is the same control in Home and in
// the My Files folders, so the files list filters the same way in both.

// ---------------------------------------------------------------- filters
export type Changed = '' | 'today' | 'week' | 'month' | 'year';
export const CHANGED: { k: Changed; label: string }[] = [
  { k: '', label: 'Any time' },
  { k: 'today', label: 'Today' },
  { k: 'week', label: 'In the last 7 days' },
  { k: 'month', label: 'In the last 30 days' },
  { k: 'year', label: 'This year' },
];
export const changedSince = (c: Changed, now = Date.now()) => {
  if (!c) return 0;
  if (c === 'today') return new Date(new Date(now).toDateString()).getTime();
  if (c === 'week') return now - 7 * 864e5;
  if (c === 'month') return now - 30 * 864e5;
  return new Date(new Date(now).getFullYear(), 0, 1).getTime();
};

export type KindOption<K extends string> = { k: K; label: string; count: number };

export function FileFilters<K extends string>({ kinds, kindOptions, onKinds, person, people, onPerson, changed, onChanged, cls, classes, onCls }: {
  kinds: K[]; kindOptions: KindOption<K>[]; onKinds: (k: K[]) => void;
  person: string; people: string[]; onPerson: (p: string) => void;
  changed: Changed; onChanged: (c: Changed) => void;
  cls: string; classes: string[]; onCls: (c: string) => void;
}) {
  const [typeOpen, setTypeOpen] = useState(false);
  const typeRef = useDismiss<HTMLSpanElement>(typeOpen, () => setTypeOpen(false));
  const [menu, setMenu] = useState('');
  const everything = !kinds.length && !person && !changed && !cls;
  // One click shows only that type, and each one after it is added. Only the types there are files of are offered.
  const here = kindOptions.filter((k) => k.count > 0 || kinds.includes(k.k));
  const kindLabel = !kinds.length ? 'Type' : kinds.length === 1 ? kindOptions.find((k) => k.k === kinds[0])?.label ?? 'Type' : `${kinds.length} types`;
  const pick = (name: string, el: HTMLElement, items: MenuItem[]) => { setMenu(name); openMenuAt(el, items, () => setMenu('')); };
  const choice = (label: string, on: boolean, go: () => void): MenuItem => ({ label, icon: on ? 'check' : undefined, onClick: go });
  return (
    <span className="fh-filters" role="group" aria-label="Show">
      <span className="ma-filter" ref={typeRef}>
        <button type="button" className={'ma-tool wide' + (kinds.length ? ' on' : '')} onClick={() => setTypeOpen((v) => !v)} aria-expanded={typeOpen} aria-haspopup="true">
          {kindLabel}
          <Chevron open={typeOpen} size={14} />
        </button>
        {typeOpen && (
          <span className="ma-filter-menu menu" role="group" aria-label="Types to show">
            <label className="ma-filter-row">
              <input type="checkbox" checked={!kinds.length} onChange={() => onKinds([])} />
              Any type
            </label>
            {here.map((k) => (
              <label key={k.k} className="ma-filter-row">
                <input type="checkbox" checked={kinds.includes(k.k)} onChange={(e) => onKinds(e.target.checked ? [...kinds, k.k] : kinds.filter((x) => x !== k.k))} />
                <FileIcon kind={k.k as unknown as FileKind} size={16} />
                {k.label}
                <span className="hint">{k.count}</span>
              </label>
            ))}
          </span>
        )}
      </span>
      <button type="button" className={'ma-tool wide' + (person ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu === 'people'} onClick={(e) => pick('people', e.currentTarget, [
        choice('Anyone', !person, () => onPerson('')),
        ...(people.length ? ['sep' as const, ...people.map((p) => choice(p, person === p, () => onPerson(p)))] : [{ label: 'Nobody has shared a file with you yet', disabled: true, onClick: () => {} } as MenuItem]),
      ])}>
        {person || 'People'}
        <Chevron open={menu === 'people'} size={14} />
      </button>
      <button type="button" className={'ma-tool wide' + (changed ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu === 'changed'} onClick={(e) => pick('changed', e.currentTarget, CHANGED.map((c) => choice(c.label, changed === c.k, () => onChanged(c.k))))}>
        {changed ? CHANGED.find((c) => c.k === changed)?.label : 'Changed'}
        <Chevron open={menu === 'changed'} size={14} />
      </button>
      <button type="button" className={'ma-tool wide' + (cls ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu === 'class'} onClick={(e) => pick('class', e.currentTarget, [
        choice('Any class', !cls, () => onCls('')),
        ...(classes.length ? ['sep' as const, ...classes.map((c) => choice(c, cls === c, () => onCls(c)))] : [{ label: 'No classes yet', disabled: true, onClick: () => {} } as MenuItem]),
      ])}>
        {cls || 'Class'}
        <Chevron open={menu === 'class'} size={14} />
      </button>
      {!everything && <button type="button" className="ma-clear" onClick={() => (onKinds([]), onPerson(''), onChanged(''), onCls(''))}>Clear</button>}
    </span>
  );
}

// The same choices on a phone, in a sheet that opens from one button.
type Choices<K extends string> = Parameters<typeof FileFilters<K>>[0];
export function FilterSheet<K extends string>({ count, order, onOrder, onClose, ...f }: Choices<K> & { count: number; order: string; onOrder: (k: string) => void; onClose: () => void }) {
  const here = f.kindOptions.filter((k) => k.count > 0 || f.kinds.includes(k.k)), any = f.kinds.length > 0 || !!f.person || !!f.changed || !!f.cls;
  return (
    <Window title="Filter" size="sm" onClose={onClose} bodyClassName="ma-sheet" actions={<>
      <button type="button" className="btn ghost" disabled={!any} onClick={() => (f.onKinds([]), f.onPerson(''), f.onChanged(''), f.onCls(''))}>Clear</button>
      <button type="button" className="btn primary" onClick={onClose}>{count === 1 ? 'Show 1 file' : `Show ${count} files`}</button>
    </>}>
      <section><h3>Type</h3><span className="picks">{here.map((k) => <button key={k.k} type="button" aria-pressed={f.kinds.includes(k.k)} onClick={() => f.onKinds(f.kinds.includes(k.k) ? f.kinds.filter((x) => x !== k.k) : [...f.kinds, k.k])}><FileIcon kind={k.k as unknown as FileKind} size={18} />{k.label}<small>{k.count}</small></button>)}</span></section>
      <section><h3>Changed</h3><span className="picks">{CHANGED.map((c) => <button key={c.k} type="button" aria-pressed={f.changed === c.k} onClick={() => f.onChanged(c.k)}>{c.label}</button>)}</span></section>
      {f.people.length > 0 && <section><h3>People</h3><NSelect value={f.person} onChange={(e) => f.onPerson(e.target.value)} aria-label="People"><option value="">Anyone</option>{f.people.map((p) => <option key={p} value={p}>{p}</option>)}</NSelect></section>}
      {f.classes.length > 0 && <section><h3>Class</h3><NSelect value={f.cls} onChange={(e) => f.onCls(e.target.value)} aria-label="Class"><option value="">Any class</option>{f.classes.map((p) => <option key={p} value={p}>{p}</option>)}</NSelect></section>}
      <section><h3>Order</h3><span className="picks">{ORDERS.map(([k, label]) => <button key={k} type="button" aria-pressed={order === k} onClick={() => onOrder(k)}>{label}</button>)}</span></section>
    </Window>
  );
}
export const ORDERS = [['new', 'Newest first'], ['name', 'By name'], ['type', 'By kind'], ['size', 'Largest first']] as const;

// ---------------------------------------------------------------- when, in teacher terms
const startOf = (t: number) => new Date(new Date(t).toDateString()).getTime();
// Past: Just now, 20 min ago, 3 hours ago, Yesterday, Monday, 12 Dec.
export function ago(t: number, now = Date.now()) {
  const d = now - t;
  if (d < 6e4) return 'Just now';
  if (d < 36e5) return `${Math.round(d / 6e4)} min ago`;
  if (t >= startOf(now)) return `${Math.round(d / 36e5)} ${Math.round(d / 36e5) === 1 ? 'hour' : 'hours'} ago`;
  if (dayDiff(t, now) === 1) return 'Yesterday';
  if (dayDiff(t, now) < 7) return new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
// Coming: today, tomorrow, on Thursday, on 12 Dec.
export function ahead(t: number, now = Date.now()) {
  const days = dayDiff(now, t);
  if (days < 1) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return 'on ' + new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });
  return 'on ' + new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ---------------------------------------------------------------- what Home shows
type Drag = React.ComponentProps<typeof FileTile>['drag'];
export type HomeFolder = { path: string; name: string; where: string; locked: boolean; over: boolean; menu: () => MenuItem[]; drag: Drag };
export type Preview = { kind: FileKind; sub?: string; title: string; colour: string; img?: string; caption?: string; /** A set of cards: its first word. */ word?: string; /** A lesson: its own first page. */ page?: CardLesson };
export type HomeFile = {
  key: string; name: string; /** The box it is renamed in. */ title?: ReactNode; kindLabel: string; kind: FileKind; sub?: string;
  reason: string; owner: string; ownerInitials: string; mine: boolean; location: string;
  preview: Preview; marks?: ReactNode; starred: boolean; menu: () => MenuItem[]; drag: Drag;
};

export function HomeView({ head, make, tools, picks, folders, files, view, ready, empty, all }: { head: ReactNode; make?: ReactNode; tools: ReactNode; picks: Picks; folders: HomeFolder[]; files: HomeFile[]; view: 'grid' | 'list'; ready: boolean; empty: ReactNode; /** The way to every file. */ all: ReactNode }) {
  const avatar = (f: HomeFile) => <span className={'fh-av' + (f.mine ? ' me' : '')} aria-hidden="true">{f.ownerInitials}</span>;
  return (
    <>
      {head}
      {tools}
      <PickHow />
      {folders.length > 0 && (
        <section className="fh-sec" aria-labelledby="fh-folders">
          <h2 className="fh-kick" id="fh-folders">Folders you use</h2>
          <div className="ftile-folders">
            {folders.map((f) => <FolderTile key={f.path} id={'f:' + f.path} name={f.name} picks={picks} note={f.where} locked={f.locked} over={f.over} menu={f.menu} drag={f.drag} />)}
          </div>
        </section>
      )}
      <section className="fh-sec" aria-labelledby="fh-files">
        <div className="fh-sec-h"><h2 className="fh-kick" id="fh-files">Suggested files</h2>{files.length > 0 && all}</div>
        {!files.length ? (
          ready ? empty : <p className="hint" role="status">One moment…</p>
        ) : view === 'list' ? (
          <div className="fh-table" role="grid" aria-multiselectable="true" aria-labelledby="fh-files">
            <div className="fh-tr fh-th" role="row">
              <span role="columnheader">Name</span>
              <span role="columnheader">Why it’s here</span>
              <span role="columnheader">Owner</span>
              <span role="columnheader">Location</span>
              <span role="columnheader"><span className="sr-only">More</span></span>
            </div>
            {files.map((f) => (
              <div key={f.key} className={'fh-tr' + (picks.sel.has(f.key) ? ' chosen' : '')} role="row" tabIndex={0} data-sel={f.key} aria-selected={picks.sel.has(f.key)} aria-label={f.name} {...(f.title ? {} : picks.press(f.key))} onContextMenu={picks.menu(f.key, (e) => openMenu(e, f.menu()))} {...f.drag}>
                <span role="gridcell" className="fh-name">
                  <FileIcon kind={f.kind} size={24} sub={f.sub} />
                  {f.title ?? <b className="ftile-name" title={f.name}>{f.name}</b>}
                  {f.starred && <span className="ma-star" aria-label="Starred" role="img"><UiIcon name="star" size={13} /></span>}
                  <em>{f.kindLabel}</em>
                </span>
                <span role="gridcell" className="fh-why">{f.reason}</span>
                <span role="gridcell" className="fh-own">{f.mine ? 'me' : <>{avatar(f)}{f.owner}</>}</span>
                <span role="gridcell" className="fh-loc"><UiIcon name="folder" size={15} />{f.location}</span>
                <span role="gridcell" className="fh-mo">
                  <button type="button" className="ftile-more" aria-label={`More for ${f.name}`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, f.menu())}>
                    <UiIcon name="more" size={18} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="ftile-grid">
            {files.map((f) => <FileTile key={f.key} id={f.key} name={f.name} title={f.title} picks={picks} menu={f.menu} drag={f.drag} icon={<FileIcon kind={f.kind} size={20} sub={f.sub} />} preview={<FilePreview p={f.preview} />} marks={f.marks} lead={avatar(f)} note={f.reason} what={f.kindLabel} />)}
          </div>
        )}
      </section>
      {make && <div className="fh-sec fh-make">{make}</div>}
    </>
  );
}

// A small preview of what the file is: its own picture when it has one (pictures, YouTube videos), otherwise a
// sketch of the kind of file with its real title (and a recording's first line of script), in the kind's colour.
// A video, drawn: its screen with a play mark, and the clips under it (as on the Blank video card).
const VideoFrame = () => (
  <svg className="fh-video" viewBox="0 0 146 104" aria-hidden="true">
    <rect x="1" y="1" width="144" height="81" rx="8" fill="var(--paper)" stroke="var(--k)" strokeOpacity=".4" />
    <path d="M65 29v24l20-12z" fill="var(--k)" /><path d="M41 71h64" stroke="var(--hair-strong)" strokeWidth="3" strokeLinecap="round" />
    <rect x="1" y="90" width="58" height="12" rx="4" fill="var(--k)" /><rect x="63" y="90" width="36" height="12" rx="4" fill="var(--k)" opacity=".45" />
  </svg>
);
export function FilePreview({ p }: { p: Preview }) {
  if (p.page) return <span style={{ display: 'contents', ['--k' as string]: p.colour || kindColour(p.kind) }}><LessonPage of={p.page} instead={<Sketch p={p} />} /></span>;
  return <Sketch p={p} />;
}
function Sketch({ p }: { p: Preview }) {
  const c = p.colour || kindColour(p.kind);
  const lines = (ws: number[]) => ws.map((w, i) => (w ? <i key={i} style={{ width: w + '%' }} /> : <i key={i} className="gap" />));
  if (p.img) return <span className="fh-prev img"><img src={p.img} alt="" draggable={false} /></span>;
  switch (p.kind) {
    case 'lesson':
    case 'task':
    case 'game':
      return (
        <span className="fh-prev lesson" style={{ ['--k' as string]: c }}>
          <span className="fh-prev-bar" />
          <b className="fh-prev-t">{p.title}</b>
          {lines([70, 55])}
          <span className="fh-opt"><b />{lines([40])}</span>
          <span className="fh-opt"><b className="on" />{lines([46])}</span>
          <span className="fh-opt"><b />{lines([36])}</span>
        </span>
      );
    case 'pdf':
    case 'file':
      return (
        <span className="fh-prev pdf">
          <span className="fh-page">
            <b className="fh-prev-t">{p.title}</b>
            {lines([95, 90, 93, 88, 70])}
            {p.kind === 'pdf' && <span className="fh-hl" />}
            {lines([92, 60])}
          </span>
        </span>
      );
    case 'image':
    case 'storyboard':
      return (
        <span className="fh-prev des" style={{ ['--k' as string]: c }}>
          <span className="fh-sun" />
          <span className="fh-tbl" />
          {[[14, 18], [62, 44], [30, 66]].map(([l, t], i) => <span key={i} className="fh-lbl" style={{ left: l + '%', top: t + '%' }}>{i + 1}</span>)}
        </span>
      );
    case 'audio':
    case 'video':
      return (
        <span className="fh-prev rec" style={{ ['--k' as string]: c }}>
{p.kind === 'video' ? <VideoFrame /> : <span className="fh-wave">{[8, 14, 22, 30, 18, 26, 12, 34, 20, 28, 10, 24, 30, 16, 22, 8, 18, 26, 12, 6].map((h, i) => <i key={i} style={{ height: h }} />)}</span>}
          <span className="fh-cap">{p.caption ? `“${p.caption}”` : p.title}</span>
        </span>
      );
    case 'flash':
      return (
        <span className="fh-prev cards">
          <span className="fh-cd c3" />
          <span className="fh-cd c2" />
          <span className="fh-cd c1"><b>{p.word || p.title}</b></span>
        </span>
      );
    default:
      return (
        <span className="fh-prev doc">
          <b className="fh-prev-t big">{p.title}</b>
          {lines([92, 86, 90, 60, 0, 88, 80, 40])}
        </span>
      );
  }
}

// ---------------------------------------------------------------- space
// The short summary under the places: used of the plan, a bar and “See what uses space”, which opens the full
// breakdown in Settings (StorageCard).
export function SpaceBox({ ready, total, gb, bytes, parts }: { ready: boolean; total: number; gb: number; bytes: number; parts: { label: string; bytes: number; colour: string }[] }) {
  if (!ready) return <div className="ma-space fh-store" role="status">One moment…</div>;
  const limit = bytes || 1;
  const shown = parts.filter((p) => p.bytes > 0);
  return (
    <div className="ma-space fh-store">
      <span className="fh-store-n"><b>{formatBytes(total)}</b> used of {gb} GB</span>
      <span className="fh-store-bar" aria-hidden="true">
        {shown.map((p) => <i key={p.label} style={{ width: `${Math.max(0.8, (p.bytes / limit) * 100)}%`, background: p.colour }} />)}
      </span>
      {shown.length > 0 && <span className="fh-store-key">{shown.map((p) => <span key={p.label} style={{ ['--d' as string]: p.colour }}>{p.label}</span>)}</span>}
      <Link to="/settings#set-pictures-and-storage" className="fh-store-link">See what uses space</Link>
    </div>
  );
}
