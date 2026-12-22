import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Chevron } from '../components/Chevron';
import { FileIcon, FolderIcon, kindColour, type FileKind } from '../components/FileIcon';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { formatBytes } from '../lib/archive';
import { useDismiss } from '../lib/useDismiss';
import type { Click } from '../lib/openFile';
import './files-home.css';

// My Files' Home (SOW-029, 14): the start page. Folders you use, then the files for this week, each with
// the reason it is there in teacher terms. The tools row (FileFilters) is the same control in Home and in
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
  const kindLabel = !kinds.length ? 'Type' : kinds.length === 1 ? kindOptions.find((k) => k.k === kinds[0])?.label ?? 'Type' : `${kinds.length} types`;
  const pick = (name: string, el: HTMLElement, items: MenuItem[]) => { setMenu(name); openMenuAt(el, items, () => setMenu('')); };
  const choice = (label: string, on: boolean, go: () => void): MenuItem => ({ label, icon: on ? 'check' : undefined, onClick: go });
  return (
    <span className="fh-filters" role="group" aria-label="Show">
      <button type="button" className={'ma-tool wide' + (everything ? ' on' : '')} aria-pressed={everything} onClick={() => (onKinds([]), onPerson(''), onChanged(''), onCls(''))}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
        </svg>
        Everything
      </button>
      <span className="ma-filter" ref={typeRef}>
        <button type="button" className={'ma-tool wide' + (kinds.length ? ' on' : '')} onClick={() => setTypeOpen((v) => !v)} aria-expanded={typeOpen} aria-haspopup="true">
          {kindLabel}
          <Chevron open={typeOpen} size={14} />
        </button>
        {typeOpen && (
          <span className="ma-filter-menu menu" role="group" aria-label="Types to show">
            <span className="ma-h">Show</span>
            {kindOptions.map((k) => (
              <label key={k.k} className="ma-filter-row">
                <input type="checkbox" checked={!kinds.length || kinds.includes(k.k)} onChange={(e) => {
                  const now = kinds.length ? kinds : kindOptions.map((x) => x.k);
                  const next = e.target.checked ? [...new Set([...now, k.k])] : now.filter((x) => x !== k.k);
                  onKinds(next.length === kindOptions.length ? [] : next);
                }} />
                <FileIcon kind={k.k as unknown as FileKind} size={16} label={false} />
                {k.label}
                <span className="hint">{k.count}</span>
              </label>
            ))}
            {kinds.length > 0 && (
              <button type="button" className="btn link small" onClick={() => onKinds([])}>
                Show every type
              </button>
            )}
          </span>
        )}
      </span>
      <button type="button" className={'ma-tool wide' + (person ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu === 'people'} onClick={(e) => pick('people', e.currentTarget, [
        choice('Anyone', !person, () => onPerson('')),
        ...(people.length ? ['sep' as const, ...people.map((p) => choice(p, person === p, () => onPerson(p)))] : [{ label: 'No one else has a file with you yet', disabled: true, onClick: () => {} } as MenuItem]),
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
    </span>
  );
}

// ---------------------------------------------------------------- when, in teacher terms
const DAY = 864e5;
const startOf = (t: number) => new Date(new Date(t).toDateString()).getTime();
// Past: Just now, 20 min ago, 3 hours ago, Yesterday, Monday, 12 Dec.
export function ago(t: number, now = Date.now()) {
  const d = now - t;
  if (d < 6e4) return 'Just now';
  if (d < 36e5) return `${Math.round(d / 6e4)} min ago`;
  if (t >= startOf(now)) return `${Math.round(d / 36e5)} ${Math.round(d / 36e5) === 1 ? 'hour' : 'hours'} ago`;
  if (t >= startOf(now) - DAY) return 'Yesterday';
  if (t >= startOf(now) - 6 * DAY) return new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
// Coming: today, tomorrow, on Thursday, on 12 Dec.
export function ahead(t: number, now = Date.now()) {
  if (t < startOf(now) + DAY) return 'today';
  if (t < startOf(now) + 2 * DAY) return 'tomorrow';
  if (t < startOf(now) + 7 * DAY) return 'on ' + new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });
  return 'on ' + new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ---------------------------------------------------------------- what Home shows
export type HomeFolder = { path: string; name: string; where: string; colour: string; locked: boolean; onOpen: () => void; onMenu: (el: HTMLElement) => void };
export type Preview = { kind: FileKind; sub?: string; title: string; colour: string; img?: string; caption?: string };
export type HomeFile = {
  key: string; name: string; kindLabel: string; kind: FileKind; sub?: string;
  reason: string; owner: string; ownerInitials: string; mine: boolean; location: string;
  preview: Preview; starred: boolean;
  onOpen: (e: Click) => void; onMenu: (el: HTMLElement) => void; onContext: (e: React.MouseEvent) => void;
};

export function HomeView({ head, make, tools, folders, files, view, ready, empty }: { head: ReactNode; make?: ReactNode; tools: ReactNode; folders: HomeFolder[]; files: HomeFile[]; view: 'grid' | 'list'; ready: boolean; empty: ReactNode }) {
  // A click anywhere on a file but its ⋮ opens it; a double click (a habit from folders) still opens it once.
  const last = useRef({ key: '', at: 0 });
  const open = (f: HomeFile, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.fh-more')) return;
    const t = Date.now();
    if (last.current.key === f.key && t - last.current.at < 800) return;
    last.current = { key: f.key, at: t };
    f.onOpen(e);
  };
  const opens = (f: HomeFile) => ({ onClick: (e: React.MouseEvent) => open(f, e), onAuxClick: (e: React.MouseEvent) => e.button === 1 && open(f, e) });
  return (
    <>
      {head}
      {make}
      {tools}
      {folders.length > 0 && (
        <section className="fh-sec" aria-labelledby="fh-folders">
          <h2 className="fh-kick" id="fh-folders">Folders you use</h2>
          <div className="fh-folders">
            {folders.map((f) => (
              <div key={f.path} className="fh-folder" style={{ ['--accent' as string]: f.colour }}>
                <button type="button" className="fh-folder-open" onClick={f.onOpen}>
                  <FolderIcon size={30} locked={false} />
                  <span className="fh-folder-t">
                    <b>{f.name}</b>
                    <small>{f.where}</small>
                  </span>
                </button>
                <button type="button" className="fh-more" aria-label={`More for ${f.name}`} aria-haspopup="menu" onClick={(e) => f.onMenu(e.currentTarget)}>
                  <UiIcon name="more" size={16} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="fh-sec" aria-labelledby="fh-week">
        <h2 className="fh-kick" id="fh-week">Files for this week</h2>
        {!files.length ? (
          ready ? empty : <p className="hint" role="status">One moment…</p>
        ) : view === 'list' ? (
          <div className="fh-table" role="table" aria-label="Files for this week">
            <div className="fh-tr fh-th" role="row">
              <span role="columnheader">Name</span>
              <span role="columnheader">Why it’s here</span>
              <span role="columnheader">Owner</span>
              <span role="columnheader">Location</span>
              <span role="columnheader" aria-label="More" />
            </div>
            {files.map((f) => (
              <div key={f.key} className="fh-tr" role="row" tabIndex={0} {...opens(f)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && f.onOpen(e.ctrlKey || e.metaKey ? { metaKey: true, ctrlKey: true, button: 0 } : null)} onContextMenu={f.onContext}>
                <span role="cell" className="fh-name">
                  <FileIcon kind={f.kind} size={24} label={false} sub={f.sub} />
                  <button type="button" className="fh-link">{f.name}</button>
                  {f.starred && <span className="ma-star" aria-label="Starred" role="img"><UiIcon name="star" size={13} /></span>}
                  <em>{f.kindLabel}</em>
                </span>
                <span role="cell" className="fh-why">{f.reason}</span>
                <span role="cell" className="fh-own">{f.mine ? 'me' : <><span className="fh-av" aria-hidden="true">{f.ownerInitials}</span>{f.owner}</>}</span>
                <span role="cell" className="fh-loc"><UiIcon name="folder" size={15} />{f.location}</span>
                <span role="cell" className="fh-mo">
                  <button type="button" className="fh-more" aria-label={`More for ${f.name}`} aria-haspopup="menu" onClick={(e) => f.onMenu(e.currentTarget)}>
                    <UiIcon name="more" size={18} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="fh-cards">
            {files.map((f) => (
              <article key={f.key} className="fh-card" onContextMenu={f.onContext} {...opens(f)}>
                <div className="fh-card-h">
                  <FileIcon kind={f.kind} size={20} label={false} sub={f.sub} />
                  <button type="button" className="fh-link" title={f.name}>{f.name}</button>
                  <button type="button" className="fh-more" aria-label={`More for ${f.name}`} aria-haspopup="menu" onClick={(e) => f.onMenu(e.currentTarget)}>
                    <UiIcon name="more" size={16} />
                  </button>
                </div>
                <button type="button" className="fh-prev-btn" tabIndex={-1} aria-hidden="true">
                  <FilePreview p={f.preview} />
                </button>
                <div className="fh-card-f">
                  <span className={'fh-av' + (f.mine ? ' me' : '')} aria-hidden="true">{f.ownerInitials}</span>
                  <span className="fh-card-why">{f.reason}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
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
          <span className="fh-cd c1"><b>{p.title}</b></span>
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
