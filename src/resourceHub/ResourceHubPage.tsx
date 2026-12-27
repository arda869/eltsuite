import { Window } from '../components/Window';
import { markStep } from '../start/steps';
import { scrollPageTo } from '../lib/pageScroll';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { Select } from '../components/Select';
import { FindBox, ViewSwitch } from '../components/FilesBar';
import { PhoneSheet, usePhone } from '../components/phone';
import { openMenuAt } from '../components/ContextMenu';
import { useAuth } from '../lib/auth';
import { useSuper } from '../lib/admin';
import { allTeacherClasses } from '../lib/coteach';
import type { ClassDoc } from '../lib/classes';
import { collectionLevelColour } from '../lib/collectionHeader';
import { collectionArt, type HubActivity, type HubCollection } from './catalog';
import { HubFacts } from './HubFacts';
import { grouping, mediumOf } from './hubFacts';
import { ResourceCopy } from './ResourceCopy';
import { openMenu, type MenuItem } from '../components/ContextMenu';
import { HubPagePic } from './HubPagePic';
import { flushResourceMetrics, recordHubSearch, recordResourceMetric } from './usageMetrics';
import { useHubState } from './hub-state';
import { usePublishedHubResources } from './usePublishedHubResources';
import { shownCollections, usePublishedHubCollections } from './usePublishedHubCollections';
import { useHubPick, useHubUsage, rankUses, usesIn } from './hubHighlights';
import { useTeachLive } from './hubTeachLive';
import { HUB_LEVELS, levelTyped, suitsLevel } from './hubSearch';
import { classFacts, classFit } from './classFit';
import { LevelChip } from './LevelChip';
import '../pages/files-home.css';
import './hub.css';
import './hub-phone.css';
import { later } from '../components/later';
import { fetchNextPage, fetchHubPreview } from '../lib/fetchAhead';
const ResourceDetail = later(() => import('./ResourceDetail').then((m) => m.ResourceDetail));

// The Resource Hub for teachers: ready activities, chosen and written by the ELT Suite team. The same
// shell as My Files, in the Hub's plum: our own menu on the left (Home, Saved, In my classes, Recently
// opened, the collections and the levels), the page on the right with the class it is for, the filters,
// Pick of the week, what is picked for the class and what teachers use most. Every activity shows its own
// first printed page (HubPagePic). Preview opens over the page (ResourceDetail), so you stay where you
// were. Every view is in the address (?collection, ?activity, ?q, ?level, ?saved, ?mine, ?recent,
// ?list, ?lp, ?time, ?group, ?medium, ?sort, ?view).

const NEW_DAYS = 14;
const DAY = 86_400_000;
const PICKED = 3;
type ListKind = 'popular' | 'picked' | 'new';
type Sort = 'used' | 'new' | 'title' | 'order';
type Param = 'activity' | 'collection' | 'q' | 'level' | 'saved' | 'mine' | 'recent' | 'list' | 'add' | 'lp' | 'time' | 'group' | 'medium' | 'sort' | 'view';
const FILTERS: Param[] = ['level', 'lp', 'time', 'group', 'medium'];

/** Activities of a collection in teaching order: by their number, then by when they were published. */
const teachingOrder = (a: HubActivity, b: HubActivity) => (Number(a.number) || 9999) - (Number(b.number) || 9999) || (a.publishedAt ?? 0) - (b.publishedAt ?? 0) || a.title.localeCompare(b.title);
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const STOP = new Set(['the', 'and', 'for', 'with', 'activity', 'activities', 'lesson', 'about']);
const termsOf = (query: string) => plain(query.replace(/\b[ABCabc][12]\b/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter(term => term.length > 1 && !STOP.has(term));
// What its collection is for finds it too: “speaking” finds Uncontrolled Practice.
const haystack = (a: HubActivity, of?: { title: string; promise: string }) => plain([a.title, a.focus, a.aim ?? '', a.summary, a.description ?? '', a.interaction, ...a.tags, of?.title ?? '', of?.promise ?? ''].join(' '));
/** Every word must be there; “conditionals” finds “conditional” too. */
const matchesWords = (a: HubActivity, terms: string[], of?: { title: string; promise: string }) => { const words = haystack(a, of); return terms.every(term => words.includes(term) || (term.length > 3 && term.endsWith('s') && words.includes(term.slice(0, -1)))); };
const TIMES = [{ v: 'short', label: 'Up to 15 min', ok: (m: number) => m > 0 && m <= 15 }, { v: 'mid', label: '16 to 30 min', ok: (m: number) => m > 15 && m <= 30 }, { v: 'long', label: 'Over 30 min', ok: (m: number) => m > 30 }];
const MEDIUMS = [{ v: 'screen', label: 'On screen' }, { v: 'paper', label: 'On paper' }];
const ANY = '__any';
const VIEW_KEY = 'hub.view';
const PICKED_CLASS_KEY = 'hub.pickedClass';

function SaveMark({ saved, title, onSave }: { saved: boolean; title: string; onSave: () => void }) {
  return <button type="button" className={'hb-save-mark' + (saved ? ' saved' : '')} aria-pressed={saved} aria-label={saved ? `Saved: ${title}. Remove from Saved` : `Save ${title}`} data-tip={saved ? 'Remove from Saved' : 'Save'} onClick={onSave}><UiIcon name="bookmark" size={16} /></button>;
}

// An activity's right-click menu, the same on a card and a row: what its own buttons do.
const cardMenu = ({ saved, onOpen, onAdd, onSave }: { saved?: boolean; onOpen: () => void; onAdd: () => void; onSave?: () => void }): MenuItem[] => [
  { label: 'Open', icon: 'fullscreen', onClick: onOpen },
  ...(onSave ? [{ label: saved ? 'Remove from Saved' : 'Save', icon: 'bookmark', onClick: onSave }] : []),
  { label: 'Add to a class…', icon: 'classes', onClick: onAdd },
];

/** “B1 · 25 min · Pairs”, for a phone. */
const shortFacts = (a: HubActivity, how = false) => [a.level.replace(/\s/g, ''), a.minutes > 0 ? `${a.minutes} min` : '', how ? grouping(a.interaction) : ''].filter(Boolean).join(' · ');

/** An activity as a card: its first page from the first picture or board, the collection, the title, the language point, level and time. */
function ActivityCard({ activity, collection, saved, onOpen, onAdd, onSave }: { activity: HubActivity; collection?: HubCollection; saved: boolean; onOpen: () => void; onAdd: () => void; onSave: () => void }) {
  const phone = usePhone();
  return <article className="hb-card" data-hold onContextMenu={(e) => openMenu(e, cardMenu({ saved, onOpen, onAdd, onSave }))}>
    <div className="hb-card-art"><button type="button" className="hb-card-open" onClick={onOpen} tabIndex={-1} aria-hidden="true"><HubPagePic activity={activity} collection={collection} look="card" /></button></div>
    <div className="hb-card-body">
      {collection && <span className="hb-kicker">{collection.title}</span>}
      <h3><button type="button" onClick={onOpen}>{activity.title}</button></h3>
      {activity.focus && <p className="hb-card-do">{activity.focus}</p>}
      <p className="hb-meta">{phone ? shortFacts(activity) : <LevelChip level={activity.level} />}{!phone && activity.minutes > 0 && <span><UiIcon name="timer" size={14} />{activity.minutes} min</span>}</p>
    </div>
    <SaveMark saved={saved} title={activity.title} onSave={onSave} />
  </article>;
}

/** An activity as a row: a small page, the title, the collection and language point, the facts and Add. */
function ActivityRow({ activity, collection, rank, uses, saved, onOpen, onAdd, onSave }: { activity: HubActivity; collection?: HubCollection; rank?: number; uses?: number; saved?: boolean; onOpen: () => void; onAdd: () => void; onSave?: () => void }) {
  return <li className="hb-lrow" data-hold onContextMenu={(e) => openMenu(e, cardMenu({ saved, onOpen, onAdd, onSave }))}>
    {rank ? <span className="hb-rank" aria-hidden="true">{rank}</span> : null}
    <button type="button" className="hb-lrow-pic" onClick={onOpen} tabIndex={-1} aria-hidden="true"><HubPagePic activity={activity} collection={collection} look="thumb" /></button>
    <div className="hb-lrow-main"><button type="button" onClick={onOpen}>{rank ? <span className="hb-sr">{rank}. </span> : null}{activity.title}</button><small>{[uses != null ? (uses === 1 ? '1 use' : `${uses} uses`) : '', collection?.title, activity.focus].filter(Boolean).join(' · ')}</small></div>
    <LevelChip level={activity.level} />
    {uses == null && <span className="hb-lrow-facts">{activity.minutes > 0 && <span><UiIcon name="timer" size={14} />{activity.minutes} min</span>}{activity.interaction && <span><UiIcon name="groups" size={14} />{grouping(activity.interaction)}</span>}</span>}
    {rank ? <button type="button" className="hb-icon-btn sm" onClick={onAdd} aria-label={`Add ${activity.title} to a class`} data-tip="Add to a class"><UiIcon name="plus" size={16} /></button>
      : <button type="button" className="hb-btn sm" onClick={onAdd} aria-label={`Add ${activity.title} to a class`}><UiIcon name="plus" size={14} />Add</button>}
    {onSave && <SaveMark saved={!!saved} title={activity.title} onSave={onSave} />}
  </li>;
}

export function ResourceHubPage() {
  const { user } = useAuth();
  useEffect(() => markStep('hub'), []);
  useEffect(() => fetchNextPage(fetchHubPreview), []);
  useEffect(() => {
    void flushResourceMetrics();
    window.addEventListener('online', flushResourceMetrics);
    return () => window.removeEventListener('online', flushResourceMetrics);
  }, [user?.uid]);
  const isSuper = useSuper();
  const [params, setParams] = useSearchParams();
  const hub = useHubState(user?.uid);
  const published = usePublishedHubResources();
  const publishedCollections = usePublishedHubCollections();
  const pick = useHubPick();
  const usage = useHubUsage();
  const live = useTeachLive();
  const [adding, setAdding] = useState<HubActivity | null>(null);
  const phone = usePhone();
  const [sheet, setSheet] = useState(false), [browsing, setBrowsing] = useState(false);

  const collections = useMemo(() => shownCollections(publishedCollections.items), [publishedCollections.items]);
  const collectionOf = (activity: HubActivity) => collections.find(collection => collection.id === activity.collectionId);
  const activities = useMemo(() => (published.items ?? []).filter(item => item.status === 'ready' && collections.some(collection => collection.id === item.collectionId)), [published.items, collections]);
  // Each activity's place in its collection, for “Activity 03 of 12” and Previous and Next.
  const order = useMemo(() => {
    const out = new Map<string, { position: number; of: number; list: HubActivity[] }>();
    for (const collection of collections) {
      const list = activities.filter(item => item.collectionId === collection.id).sort(teachingOrder);
      list.forEach((item, index) => out.set(item.id, { position: index + 1, of: list.length, list }));
    }
    return out;
  }, [activities, collections]);

  // The teacher's language classes: the page is filled for the one chosen top right (“For B1 Evening”).
  const preferredClassId = params.get('classId') || '';
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  // The class chosen stays chosen on this device.
  const [pickedClassId, setPickedClass] = useState(() => preferredClassId || (() => { try { return localStorage.getItem(PICKED_CLASS_KEY) || ''; } catch { return ''; } })());
  const setPickedClassId = (value: string | ((current: string) => string)) => setPickedClass(current => {
    const next = typeof value === 'function' ? value(current) : value;
    try { if (next) localStorage.setItem(PICKED_CLASS_KEY, next); } catch { /* private mode */ }
    return next;
  });
  useEffect(() => {
    if (!user) return;
    let on = true;
    allTeacherClasses(user.uid).then(rows => {
      if (!on) return;
      const active = rows.filter(row => row.status === 'active' && row.kind !== 'training');
      setClasses(active);
      setPickedClassId(current => active.some(row => row.id === current) ? current : active.find(row => row.level)?.id || active[0]?.id || '');
    }, () => {});
    return () => { on = false; };
  }, [user]);
  const pickedClass = classes.find(row => row.id === pickedClassId);
  const preferredClass = classes.find(row => row.id === preferredClassId);

  const value = (key: Param) => params.get(key) || '';
  const route = {
    activity: value('activity'), collection: value('collection'), q: value('q'), level: value('level').toUpperCase(),
    saved: value('saved') === '1', mine: value('mine') === '1', recent: value('recent') === '1', list: (['popular', 'picked', 'new'].includes(value('list')) ? value('list') : '') as ListKind | '',
    lp: value('lp'), time: value('time'), group: value('group'), medium: value('medium'), sort: value('sort') as Sort | '',
  };
  const [view, setViewState] = useState<'grid' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; } });
  const setView = (next: 'grid' | 'list') => { setViewState(next); try { localStorage.setItem(VIEW_KEY, next); } catch { /* private mode */ } };
  /** A new place: only what's given, with the class (and the topic in it) it came for. */
  const go = (next: Partial<Record<Param, string>>, replace = false) => {
    const out = new URLSearchParams();
    if (preferredClassId) out.set('classId', preferredClassId);
    if (preferredClassId && params.get('topicId')) out.set('topicId', params.get('topicId')!);
    for (const [key, item] of Object.entries(next)) if (item) out.set(key, item);
    setParams(out, { replace });
    if (!replace) scrollPageTo(0);
  };
  /** The same place with something changed (a filter, the sort, the open activity). */
  const change = (next: Partial<Record<Param, string>>, replace = true) => setParams(current => {
    const out = new URLSearchParams(current);
    for (const [key, item] of Object.entries(next)) if (item) out.set(key, item); else out.delete(key);
    return out;
  }, { replace });
  // Typing in the search keeps the place and the filters; each key press replaces the address.
  const [query, setQuery] = useState(route.q);
  useEffect(() => setQuery(route.q), [route.q]);
  const search = (text: string) => { setQuery(text); change({ q: text }); };
  const openActivity = (id: string) => { hub.recordViewed(id); change({ activity: id }, false); };
  const closeActivity = () => change({ activity: '', add: '' }, false);
  const openCollection = (id: string) => go({ collection: id });
  const toggleSaved = (activity: HubActivity) => { if (!hub.savedIds.includes(activity.id)) recordResourceMetric(activity.id, 'save'); hub.toggleSaved(activity.id); };

  const selectedActivity = activities.find(item => item.id === route.activity);
  const selectedCollection = collections.find(item => item.id === route.collection);
  useEffect(() => { if (selectedActivity) hub.recordViewed(selectedActivity.id); }, [selectedActivity?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // How often each activity was used in the last 30 days, and the fair top of it (hubHighlights).
  const usesOf = useMemo(() => new Map(usage.map(row => [row.id, usesIn(row.days)])), [usage]);
  const ranked = useMemo(() => rankUses(usage, new Set(activities.map(item => item.id))), [usage, activities]);
  const popular = ranked.map(row => activities.find(item => item.id === row.activityId)).filter((item): item is HubActivity => !!item);
  const now = Date.now();
  const fresh = activities.filter(item => (item.publishedAt ?? 0) >= now - NEW_DAYS * DAY).sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  const fitRank = { yes: 0, near: 1, no: 2 } as const;
  const picked = pickedClass ? activities.map(item => ({ item, fit: classFit(item, pickedClass).fit })).filter(row => row.fit !== 'no').sort((a, b) => fitRank[a.fit] - fitRank[b.fit] || (b.item.publishedAt ?? 0) - (a.item.publishedAt ?? 0)).map(row => row.item) : [];
  const pickActivity = pick ? activities.find(item => item.id === pick.activityId) : undefined;
  const byIds = (ids: string[]) => ids.map(id => activities.find(item => item.id === id)).filter((item): item is HubActivity => !!item);
  const savedList = byIds(hub.savedIds), addedList = byIds(hub.addedIds), recentList = byIds(hub.recentIds);

  // Search and filters: the words first, then the level and the rest. Matches at the chosen level come
  // first, then the same words at other levels. A level typed in the box (“B1”) works as the level filter.
  const typedLevel = levelTyped(query);
  const level = route.level || typedLevel;
  const terms = termsOf(query);
  const listOf: Record<ListKind, HubActivity[]> = { popular, picked, new: fresh };
  const scope = route.list ? listOf[route.list] : route.saved ? savedList : route.mine ? addedList : route.recent ? recentList : selectedCollection ? activities.filter(item => item.collectionId === selectedCollection.id) : activities;
  const passes = (item: HubActivity) => (!route.lp || item.focus === route.lp)
    && (!route.time || !!TIMES.find(time => time.v === route.time)?.ok(item.minutes))
    && (!route.group || grouping(item.interaction) === route.group)
    && (!route.medium || mediumOf(item) === 'Screen and Paper' || (route.medium === 'screen' ? mediumOf(item) === 'Screen' : mediumOf(item) === 'Paper'));
  const wordMatches = scope.filter(item => passes(item) && (!terms.length || matchesWords(item, terms, collectionOf(item))));
  const atLevel = level ? wordMatches.filter(item => suitsLevel(item.level, level)) : wordMatches;
  const otherLevels = level && terms.length ? wordMatches.filter(item => !suitsLevel(item.level, level)) : [];
  const filtering = FILTERS.some(key => !!value(key)) || terms.length > 0 || !!typedLevel;
  useEffect(() => { if (query.trim()) recordHubSearch(query, atLevel.length + otherLevels.length); }, [query, atLevel.length, otherLevels.length]);
  const sort: Sort = route.sort || (selectedCollection && !filtering ? 'order' : route.list ? 'order' : 'used');
  const sorted = (items: HubActivity[]) => sort === 'order' ? (route.list ? items : [...items].sort(teachingOrder))
    : [...items].sort(sort === 'title' ? (a, b) => a.title.localeCompare(b.title) : sort === 'new' ? (a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0) : (a, b) => (usesOf.get(b.id) ?? 0) - (usesOf.get(a.id) ?? 0) || (b.publishedAt ?? 0) - (a.publishedAt ?? 0));

  const add = (activity: HubActivity) => setAdding(activity);
  const items = (list: HubActivity[]) => view === 'list'
    ? <ul className="hb-rows">{list.map(item => <ActivityRow key={item.id} activity={item} collection={collectionOf(item)} saved={hub.savedIds.includes(item.id)} onOpen={() => openActivity(item.id)} onAdd={() => add(item)} onSave={() => toggleSaved(item)} />)}</ul>
    : <div className="hb-grid">{list.map(item => <ActivityCard key={item.id} activity={item} collection={collectionOf(item)} saved={hub.savedIds.includes(item.id)} onOpen={() => openActivity(item.id)} onAdd={() => add(item)} onSave={() => toggleSaved(item)} />)}</div>;

  // The tools row: Everything, the five filters, the order and grid or list.
  const distinct = (pick: (item: HubActivity) => string) => [...new Set(activities.map(pick).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const filter = (key: Param, label: string, options: { v: string; label: string }[]) => <Select className={'ma-tool wide' + (value(key) ? ' on' : '')} label={label} placeholder={label} value={key === 'level' ? route.level : value(key)} options={[{ v: ANY, label: `Any ${label.toLowerCase()}` }, ...options]} onChange={next => change({ [key]: next === ANY ? '' : next })} listWidth={key === 'lp' ? 280 : undefined} />;
  const orders = [{ v: 'used' as Sort, label: 'Most used' }, { v: 'new' as Sort, label: 'Newest first' }, { v: 'title' as Sort, label: 'A to Z' }, ...(selectedCollection || route.list ? [{ v: 'order' as Sort, label: route.list ? 'As listed' : 'Collection order' }] : [])];
  const CHOICES: { key: Param; label: string; options: { v: string; label: string }[] }[] = [
    { key: 'level', label: 'Level', options: HUB_LEVELS.map(item => ({ v: item, label: item })) },
    { key: 'lp', label: 'Language point', options: distinct(item => item.focus).map(item => ({ v: item, label: item })) },
    { key: 'time', label: 'Time', options: TIMES.map(({ v, label }) => ({ v, label })) },
    { key: 'group', label: 'Grouping', options: distinct(item => grouping(item.interaction)).map(item => ({ v: item, label: item })) },
    { key: 'medium', label: 'Screen or Paper', options: MEDIUMS },
  ];
  const clear = () => change(Object.fromEntries([...FILTERS, 'q'].map(key => [key, ''])));
  const chosen = FILTERS.filter(key => !!value(key)).length;
  const find = <FindBox label={selectedCollection ? `Find in ${selectedCollection.title}` : 'Find an activity'} value={query} onChange={search} />;
  const tools = phone ? <div className="hb-tools ma-one fh-filters">
    {find}
    <button type="button" className={'ma-tool' + (chosen ? ' on' : '')} aria-label={chosen ? `Filters, ${chosen} on` : 'Filters'} aria-haspopup="dialog" onClick={() => setSheet(true)}><UiIcon name="filter" size={18} />{chosen > 0 && <i>{chosen}</i>}</button>
  </div> : <div className="hb-tools fh-filters" role="toolbar" aria-label="Find and filter">
    {find}
    {CHOICES.map(item => <span key={item.key} className="hb-choice">{filter(item.key, item.label, item.options)}</span>)}
    {chosen > 0 && <button type="button" className="ma-clear" onClick={clear}>Clear</button>}
    <span className="hb-grow" />
    <Select className="ma-tool wide" label="Order" value={sort} onChange={next => change({ sort: next })} options={orders} />
    <ViewSwitch views={['cards', 'list']} value={view === 'grid' ? 'cards' : 'list'} onPick={next => setView(next === 'cards' ? 'grid' : 'list')} />
  </div>;
  const classPicker = classes.length > 0 && pickedClass && <span className="fh-filters hb-for"><button type="button" className="ma-tool wide" aria-haspopup="menu" aria-label={`For ${pickedClass.name}. Change class`} onClick={event => openMenuAt(event.currentTarget, classes.map(row => ({ label: row.name, hint: row.level || undefined, icon: row.id === pickedClassId ? 'check' : undefined, onClick: () => setPickedClassId(row.id) })))}><UiIcon name="classes" size={15} />For {pickedClass.name}<svg className="sel-chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button></span>;

  // Results for a search, the filters, Saved, In my classes, Recently opened, a list or a collection.
  const results = (empty: ReactNode) => {
    const what = `${query.trim() ? ` for “${query.trim()}”` : ''}${level ? ` at ${level}` : ''}`;
    const count = atLevel.length;
    if (!count && !otherLevels.length) return filtering ? <div className="hb-empty" role="status">
      <h2>Nothing matches yet</h2>
      <p>We couldn’t find an activity{what || ' with these filters'}. Try a language point such as “past simple”, or clear the filters.</p>
      <button type="button" className="hb-btn" onClick={() => change(Object.fromEntries([...FILTERS, 'q'].map(key => [key, ''])))}>Clear the filters</button>
    </div> : empty;
    return <>
      {filtering && <p className="hb-found" role="status">{count === 1 ? '1 activity' : `${count} activities`}{what} · <button type="button" className="hb-link" onClick={() => change(Object.fromEntries([...FILTERS, 'q'].map(key => [key, ''])))}>Clear</button></p>}
      {count > 0 && items(sorted(atLevel))}
      {otherLevels.length > 0 && <section className="hb-also" aria-labelledby="hb-also"><h2 id="hb-also">Also about {query.trim() ? `“${query.trim()}”` : 'this'}, at other levels</h2>{items(sorted(otherLevels))}</section>}
    </>;
  };

  const few = phone ? 2 : PICKED;
  const place = route.list ? 'list' : route.saved ? 'saved' : route.mine ? 'mine' : route.recent ? 'recent' : selectedCollection ? 'collection' : filtering ? 'search' : 'home';
  // Search and filters show when there is something to look through, or a filter to clear.
  const hasTools = published.items === null || scope.length > 0 || filtering;
  const placeTitle = place === 'list' ? (route.list === 'popular' ? 'Most used this month' : route.list === 'picked' ? `Picked for ${pickedClass?.name ?? 'your class'}` : 'New in the Hub')
    : place === 'saved' ? 'Saved' : place === 'mine' ? 'In my classes' : place === 'recent' ? 'Recently opened' : place === 'collection' ? selectedCollection!.title : '';
  // On a phone the menu on the left is two rows to push along: the levels, then the class and the places.
  const chip = (label: string, on: boolean, onClick: () => void, count = 0) => <button type="button" className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={onClick}>{label}{count > 0 && <em>{count}</em>}</button>;
  const away = place !== 'home' && place !== 'search';
  const phoneNav = phone && <nav className="hb-phone" aria-label="Resource Hub">
    <div role="group" aria-label="Levels">{HUB_LEVELS.map(item => <button key={item} type="button" aria-pressed={route.level === item} onClick={() => change({ level: route.level === item ? '' : item })}>{item}</button>)}</div>
    <div className="is-places">{away && chip('Start', false, () => go({}))}{classPicker}<button type="button" className={place === 'collection' ? 'on' : ''} aria-haspopup="dialog" onClick={() => setBrowsing(true)}>Collections</button>{chip('Saved', place === 'saved', () => go({ saved: '1' }), savedList.length)}{chip('In my classes', place === 'mine', () => go({ mine: '1' }), addedList.length)}{chip('Recently opened', place === 'recent', () => go({ recent: '1' }))}</div>
  </nav>;
  let body: ReactNode;
  if (published.items === null) body = <p className="hb-loading" role="status">One moment…</p>;
  else if (place === 'home') {
    body = <>
      {pick && pickActivity && phone && <section className="hb-section" aria-labelledby="hb-pick-week">
        <h2 id="hb-pick-week" className="hb-phone-h">Pick of the week</h2>
        <div className="hb-pick is-phone">
          <button type="button" className="hb-pick-art" onClick={() => openActivity(pickActivity.id)} tabIndex={-1} aria-hidden="true"><HubPagePic activity={pickActivity} collection={collectionOf(pickActivity)} look="card" /></button>
          <div className="hb-pick-copy">
            {pickActivity.focus && <span className="hb-kicker">{pickActivity.focus}</span>}
            <h3><button type="button" onClick={() => openActivity(pickActivity.id)}>{pickActivity.title}</button></h3>
            {(pick.note || pickActivity.description || pickActivity.summary) && <p className="hb-pick-note">{pick.note || pickActivity.description || pickActivity.summary}</p>}
            <p className="hb-meta">{shortFacts(pickActivity, true)}</p>
          </div>
          <div className="hb-actions">
            <button type="button" className="hb-btn primary" onClick={() => add(pickActivity)}>Add to a class</button>
            <button type="button" className="hb-btn" disabled={!!live.busyId} onClick={() => void live.start(pickActivity)}>{live.busyId === pickActivity.id ? 'Copying…' : 'Teach live'}</button>
            <button type="button" className="hb-btn is-more" aria-label={`More for ${pickActivity.title}`} aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, [{ label: 'Preview', icon: 'eye', onClick: () => openActivity(pickActivity.id) }, { label: hub.savedIds.includes(pickActivity.id) ? 'Remove from Saved' : 'Save', icon: 'bookmark', onClick: () => toggleSaved(pickActivity) }])}><UiIcon name="more" size={20} /></button>
          </div>
          {live.error?.id === pickActivity.id && <p role="alert" className="rll-error">{live.error.text}</p>}
        </div>
      </section>}
      {pick && pickActivity && !phone && <section className="hb-section" aria-labelledby="hb-pick-title">
        <span className="hb-kicker hb-section-kicker">Pick of the week</span>
        <div className="hb-pick">
          <button type="button" className="hb-pick-art" onClick={() => openActivity(pickActivity.id)} tabIndex={-1} aria-hidden="true"><HubPagePic activity={pickActivity} collection={collectionOf(pickActivity)} look="fan" /></button>
          <div className="hb-pick-copy">
            <span className="hb-kicker">{[collectionOf(pickActivity)?.title, pickActivity.focus].filter(Boolean).join(' · ')}</span>
            <h2 id="hb-pick-title">{pickActivity.title}</h2>
            {(pick.note || pickActivity.description || pickActivity.summary) && <p className="hb-pick-note">{pick.note || pickActivity.description || pickActivity.summary}</p>}
            <HubFacts activity={pickActivity} />
            <div className="hb-actions">
              <button type="button" className="hb-btn primary" onClick={() => add(pickActivity)}><UiIcon name="plus" size={16} />Add to a class</button>
              <button type="button" className="hb-btn" disabled={!!live.busyId} onClick={() => void live.start(pickActivity)}><UiIcon name="sync" size={16} />{live.busyId === pickActivity.id ? 'Copying…' : 'Teach live'}</button>
              <button type="button" className="hb-btn" onClick={() => openActivity(pickActivity.id)}><UiIcon name="eye" size={16} />Preview</button>
              <SaveMark saved={hub.savedIds.includes(pickActivity.id)} title={pickActivity.title} onSave={() => toggleSaved(pickActivity)} />
            </div>
            {live.error?.id === pickActivity.id && <p role="alert" className="rll-error">{live.error.text}</p>}
          </div>
        </div>
      </section>}
      {(pickedClass || popular.length > 0) && <div className={'hb-two' + (pickedClass && popular.length ? '' : ' one')}>
        {pickedClass && <section className="hb-row" aria-labelledby="hb-row-picked">
          <div className="hb-row-head"><h2 id="hb-row-picked" className="hb-kicker">Picked for {pickedClass.name}</h2>{picked.length > few && <button type="button" className="hb-link" onClick={() => go({ list: 'picked' })}>See all</button>}</div>
          {classFacts(pickedClass) && <p className="hb-row-sub">{classFacts(pickedClass)}</p>}
          {picked.length ? <div className="hb-grid three">{picked.slice(0, few).map(item => <ActivityCard key={item.id} activity={item} collection={collectionOf(item)} saved={hub.savedIds.includes(item.id)} onOpen={() => openActivity(item.id)} onAdd={() => add(item)} onSave={() => toggleSaved(item)} />)}</div> : <p className="hb-muted">Nothing in the Hub fits {pickedClass.name} yet. Try another class, or look through the collections.</p>}
        </section>}
        {popular.length > 0 && <section className="hb-row" aria-labelledby="hb-row-popular">
          <div className="hb-row-head"><h2 id="hb-row-popular" className="hb-kicker">Most used this month</h2>{popular.length > 5 && <button type="button" className="hb-link" onClick={() => go({ list: 'popular' })}>See all</button>}</div>
          <ol className="hb-rows ranked">{popular.slice(0, 5).map((item, index) => <ActivityRow key={item.id} activity={item} collection={collectionOf(item)} rank={index + 1} uses={usesOf.get(item.id) ?? 0} onOpen={() => openActivity(item.id)} onAdd={() => add(item)} />)}</ol>
        </section>}
      </div>}
      <section className="hb-row" aria-labelledby="hb-row-all">
        <div className="hb-row-head"><h2 id="hb-row-all" className="hb-kicker">Everything in the Hub</h2></div>
        {activities.length ? items(sorted(activities)) : <div className="hb-empty"><h2>No activities yet</h2><p>The ELT Suite team is writing them. They’ll appear in the collections as they’re published.</p></div>}
      </section>
    </>;
  } else {
    const empty = place === 'saved' ? <div className="hb-empty"><h2>Nothing saved yet</h2><p>Press the bookmark on an activity to save it. Your saved activities appear here.</p></div>
      : place === 'mine' ? <div className="hb-empty"><h2>Nothing added yet</h2><p>Activities you add to one of your classes from here appear in this list, so you can find them again.</p></div>
      : place === 'recent' ? <div className="hb-empty"><h2>Nothing opened yet</h2><p>Activities you open appear here, newest first.</p></div>
      : place === 'list' ? <div className="hb-empty"><h2>Nothing here yet</h2><p>{route.list === 'popular' ? 'This fills in as teachers print, copy and teach activities.' : route.list === 'picked' ? 'Nothing in the Hub fits this class yet. Try another class, or look through the collections.' : `Activities published in the last ${NEW_DAYS} days appear here.`}</p></div>
      : place === 'collection' ? <div className="hb-empty"><h2>Coming soon</h2><p>We’re writing the first activities for this collection. They’ll appear here as they’re published.</p></div>
      : null;
    body = <section className="hb-row first" aria-labelledby="hb-place-title">
      {place === 'search' ? <div className="hb-row-head"><h2 id="hb-place-title" className="hb-place-title">Search</h2></div> : atLevel.length > 0 && <h2 className="hb-sr">Activities</h2>}
      {results(empty)}
    </section>;
  }

  // The left menu: places with counts, the collections with their artwork, the levels.
  const navItem = (key: string, label: string, icon: string, on: boolean, onClick: () => void, count?: number) => <li key={key}><button type="button" className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={onClick}><UiIcon name={icon} size={17} /><span>{label}</span>{count ? <em>{count}</em> : null}</button></li>;
  const side = <nav className="hb-side" aria-label="Resource Hub">
    <ul>
      {navItem('home', 'Start', 'home', place === 'home' || place === 'search', () => go({}))}
      {navItem('saved', 'Saved', 'bookmark', place === 'saved', () => go({ saved: '1' }), savedList.length)}
      {navItem('mine', 'In my classes', 'classes', place === 'mine', () => go({ mine: '1' }), addedList.length)}
      {navItem('recent', 'Recently opened', 'history', place === 'recent', () => go({ recent: '1' }), recentList.length)}
    </ul>
    <h2 className="hb-side-kick">Collections</h2>
    <ul>{collections.map(collection => { const count = activities.filter(item => item.collectionId === collection.id).length; return <li key={collection.id}><button type="button" className={'is-coll' + (route.collection === collection.id ? ' on' : '')} aria-current={route.collection === collection.id ? 'page' : undefined} onClick={() => openCollection(collection.id)}><img src={collectionArt(collection)} alt="" /><span>{collection.title}</span><em>{count || (published.items && !published.error ? 'Soon' : '')}</em></button></li>; })}</ul>
    <h2 className="hb-side-kick" id="hb-side-levels">Levels</h2>
    <div className="hb-side-levels" role="group" aria-labelledby="hb-side-levels">{HUB_LEVELS.map(item => <button key={item} type="button" aria-pressed={route.level === item} className={route.level === item ? 'on' : ''} style={{ '--lv': collectionLevelColour(item) } as CSSProperties} onClick={() => change({ level: route.level === item ? '' : item })}>{item}</button>)}</div>
    {isSuper === true && <Link className="hb-side-admin" to="/resource-hub/admin">Publishing</Link>}
  </nav>;

  const at = selectedActivity ? order.get(selectedActivity.id) : undefined;
  return <div className="shell rh-app-shell hb-shell"><TopBar />
    <main className="rh-main">
      <div className="rh-content">
        {published.error && <p className="hb-disclosure" role="status">We couldn’t load the activities just now. Check your connection and reload the page.</p>}
        <div className="hb-frame">
          {!phone && side}
          <div className="hb-panel">
            {phone && tools}{phoneNav}
            <header className={'hb-head' + (phone && !placeTitle ? ' hb-sr' : '')}>
              {place === 'collection' && selectedCollection ? <div className="hb-coll-head">
                <img src={collectionArt(selectedCollection)} alt="" />
                <div><span className="hb-kicker">A collection by ELT Suite</span><h1 id="hb-place-title">{selectedCollection.title}</h1><p>{selectedCollection.promise}</p></div>
              </div> : placeTitle ? <h1 id="hb-place-title">{placeTitle}</h1> : <div><h1>Ready activities for your classes</h1><p>Chosen and written by the ELT Suite team.</p></div>}
              {!phone && classPicker}
            </header>
            {!phone && hasTools && tools}
            {body}
          </div>
        </div>
      </div>
    </main>
    {route.activity && published.items !== null && (selectedActivity ? <ResourceDetail activity={selectedActivity} collection={collectionOf(selectedActivity)} position={at?.position} of={at?.of}
      previous={at && at.position > 1 ? at.list[at.position - 2] : undefined}
      next={at && at.position < at.of ? at.list[at.position] : undefined}
      openAdd={params.get('add') === '1'} onAddOpened={() => change({ add: '' })} onClose={closeActivity}
      onOpen={id => { hub.recordViewed(id); change({ activity: id }); }} preferredClassId={preferredClass?.id} addClassId={preferredClass?.id || pickedClassId || undefined} classes={classes} pickedClassId={preferredClass?.id || pickedClassId}
      saved={hub.savedIds.includes(selectedActivity.id)} onSaveChange={() => toggleSaved(selectedActivity)} />
      : <Window size="sm" title="We couldn’t find this activity" onClose={closeActivity} actions={<button type="button" className="btn primary" data-autofocus="" onClick={closeActivity}>Go to the Resource Hub</button>}><p>It may have moved or been taken out of the Resource Hub. The collections have everything that’s here now.</p></Window>)}
    {phone && browsing && <PhoneSheet title="Collections" className="hb-colls" onClose={() => setBrowsing(false)}>
      {collections.map(collection => { const count = activities.filter(item => item.collectionId === collection.id).length; return <button key={collection.id} type="button" className="pho-row" aria-current={route.collection === collection.id ? 'page' : undefined} onClick={() => { setBrowsing(false); openCollection(collection.id); }}><img src={collectionArt(collection)} alt="" /><span>{collection.title}</span><em>{count || 'Soon'}</em></button>; })}
    </PhoneSheet>}
    {phone && sheet && <Window title="Filters" size="sm" steady onClose={() => setSheet(false)} actions={<><button type="button" className="btn" disabled={!chosen} onClick={clear}>Clear</button><button type="button" className="btn primary" onClick={() => setSheet(false)}>{atLevel.length === 1 ? 'Show 1 activity' : `Show ${atLevel.length} activities`}</button></>}>
      <div className="ma-sheet">
        {CHOICES.map(item => item.key === 'lp' ? <section key={item.key}><h3>{item.label}</h3>{filter(item.key, item.label, item.options)}</section>
          : <section key={item.key}><h3>{item.label}</h3><div className="picks">{item.options.map(option => <button key={option.v} type="button" aria-pressed={value(item.key) === option.v} onClick={() => change({ [item.key]: value(item.key) === option.v ? '' : option.v })}>{option.label}</button>)}</div></section>)}
        <section><h3>Order</h3><Select label="Order" value={sort} search={false} onChange={next => change({ sort: next })} options={orders} /></section>
      </div>
    </Window>}
    {adding && <ResourceCopy activity={adding} preferredClassId={pickedClassId || undefined} onClose={() => setAdding(null)} />}
  </div>;
}

export default ResourceHubPage;
