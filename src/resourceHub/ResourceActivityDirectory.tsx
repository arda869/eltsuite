import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HUB_COLLECTIONS } from './catalog';
import { deleteResource, type HubResourceDraft, type HubResourceEdition } from './hubEditorData';
import { openMenuAt } from '../components/ContextMenu';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import './resource-activity-directory.css';

type ActivityRow = { id: string; draft?: HubResourceDraft; edition?: HubResourceEdition };

const COLUMNS = [['activity', 'Activity'], ['status', 'Status'], ['collection', 'Collection'], ['focus', 'Language focus'], ['level', 'Level'], ['time', 'Time'], ['published', 'Published']] as const;
const isLesson = (row: ActivityRow) => (row.draft?.resourceType ?? row.edition?.resourceType) === 'lesson';
const kindOf = (row: ActivityRow) => isLesson(row) ? 'lesson' : 'activity';
const publishedAt = (row: ActivityRow) => row.edition?.publishedAt ?? row.draft?.publishedAt ?? 0;

/** Every lesson and activity in Publishing. Its details are changed in one place, its own page. */
export function ResourceActivityDirectory({ drafts, published }: { drafts: HubResourceDraft[] | null; published: HubResourceEdition[] | null }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [openColumn, setOpenColumn] = useState<string | null>(null);
  const [filterPosition, setFilterPosition] = useState({ left: 0, top: 0 });
  const [sort, setSort] = useState<{ key: string; descending: boolean } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const rows = useMemo(() => {
    const byId = new Map<string, ActivityRow>();
    for (const edition of published ?? []) byId.set(edition.id, { id: edition.id, edition });
    for (const draft of drafts ?? []) byId.set(draft.id, { ...byId.get(draft.id), id: draft.id, draft });
    return [...byId.values()].sort((a, b) => (b.draft?.updatedAt ?? b.edition?.publishedAt ?? 0) - (a.draft?.updatedAt ?? a.edition?.publishedAt ?? 0));
  }, [drafts, published]);
  const columnValue = (row: ActivityRow, key: string): string => {
    const item = row.draft ?? row.edition;
    if (!item) return '';
    switch (key) {
      case 'activity': return `${isLesson(row) ? 'Lesson' : item.number} ${item.title} ${item.summary}`;
      case 'status': return row.edition ? 'Published' : 'Draft';
      case 'collection': return HUB_COLLECTIONS.find(collection => collection.id === item.collectionId)?.title ?? item.collectionId;
      case 'focus': return item.focus;
      case 'level': return item.level;
      case 'time': return String(item.minutes);
      case 'published': return publishedAt(row) ? new Date(publishedAt(row)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      default: return '';
    }
  };
  const visible = rows.filter(row => {
    const item = row.draft ?? row.edition;
    if (!item) return false;
    return (filter === 'all' || filter === (row.edition ? 'published' : 'draft')) && `${item.title} ${item.number} ${item.focus} ${item.level} ${item.collectionId} ${kindOf(row)}`.toLowerCase().includes(query.trim().toLowerCase())
      && Object.entries(columnFilters).every(([key, value]) => columnValue(row, key).toLowerCase().includes(value.trim().toLowerCase()));
  }).sort((a, b) => sort ? (sort.key === 'published' ? publishedAt(a) - publishedAt(b) : columnValue(a, sort.key).localeCompare(columnValue(b, sort.key), undefined, { numeric: true, sensitivity: 'base' })) * (sort.descending ? -1 : 1) : 0);
  const nameOf = (key: string | null) => COLUMNS.find(([column]) => column === key)?.[1] ?? '';
  const columnHeader = ([key, label]: readonly [string, string]) => {
    const sorted = sort?.key === key;
    return <th key={key} scope="col" className={`rad-c-${key}${columnFilters[key] ? ' rad-filtered' : ''}`} aria-sort={sorted ? sort.descending ? 'descending' : 'ascending' : undefined}><div className="rad-column-head"><button type="button" className="rad-column-sort" onClick={() => setSort(sorted ? { key, descending: !sort.descending } : { key, descending: false })} aria-label={`Sort by ${label}${sorted ? sort.descending ? ', descending' : ', ascending' : ''}`}>{label}{sorted && <Chevron open={!sort.descending} size={12} />}</button><button type="button" className="rad-filter-button" aria-label={`Filter ${label}`} aria-expanded={openColumn === key} onClick={event => { const bounds = event.currentTarget.getBoundingClientRect(); setFilterPosition({ left: Math.min(bounds.left, window.innerWidth - 236), top: bounds.bottom + 5 }); setOpenColumn(current => current === key ? null : key); }}><UiIcon name="filter" size={14} /></button></div></th>;
  };
  const viewLink = (row: ActivityRow) => `/resource-hub?activity=${row.edition?.resourceType === 'lesson' ? `lesson-${row.id}` : row.edition ? `${row.edition.collectionId}-${row.edition.number.padStart(3, '0')}` : row.id}`;
  const remove = async (row: ActivityRow) => {
    const item = row.draft ?? row.edition;
    if (!item) return;
    const kind = kindOf(row), name = item.title || `this ${kind}`;
    const message = row.edition
      ? `Delete “${name}”? It goes from Resource Hub for every teacher, with its draft. Copies teachers already made in Classes stay. You can’t undo this.`
      : `Delete “${name}”? Its draft goes for good. You can’t undo this.`;
    if (!(await ask(message, { ok: `Delete ${kind}`, danger: true }))) return;
    setDeleting(row.id); setFailed(null);
    try { await deleteResource(row.id); }
    catch { setFailed({ id: row.id, message: `We couldn’t delete this ${kind} just now. Check your connection and try again.` }); }
    finally { setDeleting(null); }
  };
  const more = (row: ActivityRow, button: HTMLElement) => openMenuAt(button, [
    ...(row.edition ? [{ label: 'Open in Resource Hub', icon: 'link', onClick: () => void window.open(viewLink(row), '_blank', 'noopener') }, 'sep' as const] : []),
    { label: `Delete ${kindOf(row)}…`, icon: 'trash', danger: true, onClick: () => void remove(row) },
  ]);

  return <section className="rad-directory" aria-labelledby="rad-heading">
    <div className="rad-heading"><div><h2 id="rad-heading">All resources</h2><p>Open one to change its details or publish it. Teachers keep seeing the published copy until you publish again.</p></div><span className="rad-count">{rows.length} {rows.length === 1 ? 'resource' : 'resources'}</span></div>
    <div className="rad-toolbar"><label className="rad-search"><span className="sr-only">Search activities</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search title, number, focus or level" type="search" /></label><div className="rad-filters" role="group" aria-label="Filter activities">{[['all', 'All'], ['published', 'Published'], ['draft', 'Drafts']].map(([value, label]) => <button key={value} type="button" className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div></div>
    <div className="rad-table-scroll"><table><thead><tr>{COLUMNS.map(columnHeader)}<th scope="col" className="rad-actions-head"><span className="sr-only">Actions</span></th></tr></thead><tbody>{visible.map(row => {
      const item = row.draft ?? row.edition;
      if (!item) return null;
      const title = item.title || `Untitled ${kindOf(row)}`;
      return <tr key={row.id}>
        <th scope="row"><span className="rad-number">{isLesson(row) ? 'Lesson' : item.number || 'New'}</span>{row.draft ? <Link className="rad-title" to={`/resource-hub/admin/${row.id}`}>{title}</Link> : <strong>{title}</strong>}<small>{item.summary || 'No summary yet'}</small>{failed?.id === row.id && <small className="rad-cell-error" role="alert">{failed.message}</small>}</th>
        <td><span className={'rad-status ' + (row.edition ? 'is-published' : 'is-draft')}>{deleting === row.id ? 'Deleting…' : columnValue(row, 'status')}</span></td>
        <td>{columnValue(row, 'collection')}</td>
        <td className="rad-c-focus">{item.focus || '—'}</td>
        <td className="rad-one">{item.level || '—'}</td>
        <td className="rad-one">{item.minutes ? `${item.minutes} min` : '—'}</td>
        <td className="rad-date">{columnValue(row, 'published') || '—'}</td>
        <td className="rad-actions-cell"><div className="rad-actions">{row.draft && <Link className="rad-edit" aria-label={`Edit ${title}`} to={`/resource-hub/admin/${row.id}`}><UiIcon name="edit" size={14} />Edit</Link>}<button type="button" className="rad-more" aria-label={`More for ${title}`} data-tip="More" disabled={deleting === row.id} onClick={event => more(row, event.currentTarget)}><UiIcon name="more" size={16} /></button></div></td>
      </tr>;
    })}</tbody></table>{!visible.length && (rows.length ? <p className="rad-empty">Nothing matches this search. Try fewer words, or clear the column filters.</p> : drafts && published && <p className="rad-empty">Nothing here yet. Link a lesson or load a prepared one, and it appears here.</p>)}</div>
    {openColumn && createPortal(<div className="rad-column-filter rad-filter-popover" style={{ left: Math.max(8, filterPosition.left), top: filterPosition.top }} role="dialog" aria-label={`Filter ${nameOf(openColumn)}`}><label><span>Filter {nameOf(openColumn).toLowerCase()}</span><input autoFocus value={columnFilters[openColumn] ?? ''} onChange={event => setColumnFilters(current => ({ ...current, [openColumn]: event.target.value }))} placeholder={`Find ${nameOf(openColumn).toLowerCase()}…`} /></label><div><button type="button" onClick={() => setColumnFilters(current => { const next = { ...current }; delete next[openColumn]; return next; })}>Clear</button><button type="button" onClick={() => setOpenColumn(null)}>Done</button></div></div>, document.body)}
  </section>;
}
