import { markStep } from '../start/steps';
import { scrollPageTo } from '../lib/pageScroll';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { openMenuAt } from '../components/ContextMenu';
import { useAuth } from '../lib/auth';
import { useSuper } from '../lib/admin';
import { allTeacherClasses } from '../lib/coteach';
import type { ClassDoc } from '../lib/classes';
import { collectionLevel, collectionLevelColour } from '../lib/collectionHeader';
import { HUB_COLLECTIONS, collectionArt, type HubActivity, type HubCollection } from './catalog';
import { ResourceDetail } from './ResourceDetail';
import { flushResourceMetrics, recordHubSearch } from './usageMetrics';
import { useHubState } from './hub-state';
import { usePublishedHubResources } from './usePublishedHubResources';
import { usePublishedHubCollections } from './usePublishedHubCollections';
import { useHubPick, useHubUsage, rankUses } from './hubHighlights';
import { LEVELS, levelsCovered } from './hubSearch';
import { classFacts, classFit } from './classFit';
import { LevelChip } from './LevelChip';
import './hub.css';

// The Resource Hub for teachers: ready activities, chosen and written by the ELT Suite team, in two
// collections. Home: the collections, Pick of the week, what teachers use most, what fits a class and
// what is new. Every view is in the address (?collection, ?activity, ?q, ?level, ?saved, ?list).

const SHOWN_LEVELS = LEVELS.filter(level => level !== 'C2');
const NEW_DAYS = 14;
const DAY = 86_400_000;
const ROW = 4;
type ListKind = 'popular' | 'picked' | 'new';

/** Activities of a collection in teaching order: by their number, then by when they were published. */
const teachingOrder = (a: HubActivity, b: HubActivity) => (Number(a.number) || 9999) - (Number(b.number) || 9999) || (a.publishedAt ?? 0) - (b.publishedAt ?? 0) || a.title.localeCompare(b.title);
const two = (n: number) => String(n).padStart(2, '0');
const grouping = (interaction: string) => interaction.split(/\s*[,;·]\s*/)[0] || interaction;
const levelRange = (items: HubActivity[], fallback: string) => {
  const covered = new Set(items.flatMap(item => levelsCovered(item.level)));
  const found = SHOWN_LEVELS.filter(level => covered.has(level));
  return found.length ? found.length === 1 ? found[0] : `${found[0]}–${found[found.length - 1]}` : fallback;
};
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const STOP = new Set(['the', 'and', 'for', 'with', 'activity', 'activities', 'lesson', 'about']);
const termsOf = (query: string) => plain(query.replace(/\b[ABCabc][12]\b/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter(term => term.length > 1 && !STOP.has(term));
const haystack = (a: HubActivity) => plain([a.title, a.focus, a.aim ?? '', a.summary, a.description ?? '', a.interaction, ...a.tags].join(' '));
/** Every word must be there; “conditionals” finds “conditional” too. */
const matchesWords = (a: HubActivity, terms: string[]) => { const words = haystack(a); return terms.every(term => words.includes(term) || (term.length > 3 && term.endsWith('s') && words.includes(term.slice(0, -1)))); };

function Meta({ activity, collection, level = true }: { activity: HubActivity; collection?: HubCollection; level?: boolean }) {
  return <span className="hb-meta">
    {level && <LevelChip level={activity.level} />}
    {activity.minutes > 0 && <span><UiIcon name="timer" size={15} />{activity.minutes} min</span>}
    {activity.interaction && <span><UiIcon name="groups" size={15} />{grouping(activity.interaction)}</span>}
    {collection && <b>{collection.title}</b>}
  </span>;
}

/** A small drawing of the activity's first page: the collection's header band in the level's colour, its title and numbered lines. */
function PageThumb({ activity, collection, big = false }: { activity: HubActivity; collection?: HubCollection; big?: boolean }) {
  const colour = collectionLevelColour(activity.level);
  return <span className={'hb-thumb' + (big ? ' big' : '')} aria-hidden="true" style={{ '--lv': colour } as CSSProperties}>
    <span className="hb-thumb-page">
      <span className="hb-thumb-band">{collection && <img src={collectionArt(collection, collectionLevel(activity.level) || collection.artLevel)} alt="" />}<i /><b>{activity.title}</b></span>
      <span className="hb-thumb-lines">{[0, 1, 2, 3, 4].map(n => <span key={n}><em>{n + 1}</em><i style={{ width: `${[86, 66, 78, 58, 72][n]}%` }} /></span>)}</span>
    </span>
  </span>;
}

function SaveMark({ saved, title, onSave }: { saved: boolean; title: string; onSave: () => void }) {
  return <button type="button" className={'hb-save-mark' + (saved ? ' saved' : '')} aria-pressed={saved} aria-label={saved ? `Saved: ${title}. Remove from Saved` : `Save ${title}`} data-tip={saved ? 'Remove from Saved' : 'Save'} onClick={onSave}><UiIcon name="bookmark" size={16} /></button>;
}

function ActivityCard({ activity, collection, position, rank, showCollection, saved, onOpen, onSave }: { activity: HubActivity; collection?: HubCollection; position?: number; rank?: number; showCollection?: boolean; saved: boolean; onOpen: () => void; onSave: () => void }) {
  return <article className="hb-card">
    <div className="hb-card-art"><button type="button" className="hb-card-open" onClick={onOpen} tabIndex={-1} aria-hidden="true"><PageThumb activity={activity} collection={collection} /></button><SaveMark saved={saved} title={activity.title} onSave={onSave} /></div>
    <h3><button type="button" onClick={onOpen}>{rank ? <span className="hb-rank">{rank}</span> : position ? <span className="hb-num">{two(position)}</span> : null}<span>{activity.title}</span></button></h3>
    {activity.summary && <p className="hb-card-do">{activity.summary}</p>}
    {showCollection && collection && <p className="hb-card-coll">{collection.title}</p>}
    <Meta activity={activity} />
  </article>;
}

function CollectionCard({ collection, count, levels, onOpen }: { collection: HubCollection; count: number; levels: string; onOpen: () => void }) {
  return <article className="hb-coll">
    <img className="hb-coll-art" src={collectionArt(collection)} alt="" />
    <div className="hb-coll-body">
      <h2><button type="button" onClick={onOpen}>{collection.title}</button></h2>
      <p>{collection.promise}</p>
      <div className="hb-coll-foot"><b>{count === 1 ? '1 activity' : `${count} activities`}</b><span>{levels}</span><span className="hb-open" aria-hidden="true">Open <Chevron side size={12} /></span></div>
    </div>
  </article>;
}

function Row({ title, sub, onAll, children, label }: { title: string; sub?: ReactNode; onAll?: () => void; children: ReactNode; label: string }) {
  const id = 'hb-row-' + label;
  return <section className="hb-row" aria-labelledby={id}>
    <div className="hb-row-head"><h2 id={id}>{title}</h2>{sub && <span className="hb-row-sub">{sub}</span>}{onAll && <button type="button" className="hb-link" onClick={onAll}>See all</button>}</div>
    {children}
  </section>;
}

function SearchBox({ value, onChange, label = 'Find an activity' }: { value: string; onChange: (value: string) => void; label?: string }) {
  return <div className="hb-search" role="search">
    <UiIcon name="search" size={16} />
    <input type="search" value={value} onChange={event => onChange(event.target.value)} placeholder="Find an activity or a language point" aria-label={label} />
  </div>;
}

const PICKED_CLASS_KEY = 'hub.pickedClass';

export function ResourceHubPage() {
  const { user } = useAuth();
  useEffect(() => markStep('hub'), []);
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

  const collections = useMemo(() => HUB_COLLECTIONS.map(collection => {
    const over = publishedCollections.items?.find(item => item.id === collection.id);
    // The published identity can rename a collection and change its promise; the artwork stays the collection's own.
    return { ...collection, ...(over ? { title: over.title, promise: over.promise, accent: over.accent, paperAccent: over.paperAccent, headerImage: over.headerImage, visible: over.visible } : {}) };
  }).filter(collection => collection.visible !== false), [publishedCollections.items]);
  const collectionOf = (activity: HubActivity) => collections.find(collection => collection.id === activity.collectionId);
  const activities = useMemo(() => (published.items ?? []).filter(item => item.status === 'ready' && collections.some(collection => collection.id === item.collectionId)), [published.items, collections]);
  // Each activity's place in its collection, for “03” on the cards and “Activity 03 of 12”.
  const order = useMemo(() => {
    const out = new Map<string, { position: number; of: number; list: HubActivity[] }>();
    for (const collection of collections) {
      const list = activities.filter(item => item.collectionId === collection.id).sort(teachingOrder);
      list.forEach((item, index) => out.set(item.id, { position: index + 1, of: list.length, list }));
    }
    return out;
  }, [activities, collections]);

  // The teacher's language classes, for “Picked for …” and the fit line on an activity.
  const preferredClassId = params.get('classId') || '';
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  // The class chosen with Change class stays chosen on this device.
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

  const route = {
    activity: params.get('activity') || '',
    collection: params.get('collection') || '',
    q: params.get('q') || '',
    level: (params.get('level') || '').toUpperCase(),
    saved: params.get('saved') === '1',
    list: (params.get('list') || '') as ListKind | '',
  };
  const go = (next: Partial<Record<'activity' | 'collection' | 'q' | 'level' | 'saved' | 'list' | 'add', string>>, replace = false) => {
    const value = new URLSearchParams();
    if (preferredClassId) value.set('classId', preferredClassId);
    for (const [key, item] of Object.entries(next)) if (item) value.set(key, item);
    setParams(value, { replace });
    if (!replace) scrollPageTo(0);
  };
  // Typing in the search keeps the collection, level and Saved; each key press replaces the address.
  const [query, setQuery] = useState(route.q);
  useEffect(() => setQuery(route.q), [route.q]);
  const search = (text: string) => { setQuery(text); go({ collection: route.collection, level: route.level, saved: route.saved ? '1' : '', q: text }, true); };
  const setLevel = (level: string) => go({ collection: route.collection, q: route.q, saved: route.saved ? '1' : '', level }, true);
  const toggleSaved = () => go({ collection: route.collection, q: route.q, level: route.level, saved: route.saved ? '' : '1' }, true);
  const openActivity = (id: string) => { hub.recordViewed(id); go({ activity: id }); };
  const openCollection = (id: string) => go({ collection: id });

  // “/” goes to the search box, as on other sites.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const box = document.querySelector<HTMLElement>('.hb-search input');
      if (box) { event.preventDefault(); box.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const selectedActivity = activities.find(item => item.id === route.activity);
  const selectedCollection = collections.find(item => item.id === route.collection);
  useEffect(() => { if (selectedActivity) hub.recordViewed(selectedActivity.id); }, [selectedActivity?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Search: the words first, then the level. Matches at the chosen level come first, then the same
  // words at other levels. A level typed in the box (“B1”) works as the level chip.
  const typedLevel = (query.toUpperCase().match(/\b[ABC][12]\b/) ?? [])[0] ?? '';
  const level = route.level || typedLevel;
  const terms = termsOf(query);
  const scope = selectedCollection ? activities.filter(item => item.collectionId === selectedCollection.id) : activities;
  const inScope = route.saved ? scope.filter(item => hub.savedIds.includes(item.id)) : scope;
  const wordMatches = terms.length ? inScope.filter(item => matchesWords(item, terms)) : inScope;
  const atLevel = level ? wordMatches.filter(item => levelsCovered(item.level).includes(level)) : wordMatches;
  const otherLevels = level && terms.length ? wordMatches.filter(item => !levelsCovered(item.level).includes(level)) : [];
  const searching = terms.length > 0 || !!typedLevel;
  useEffect(() => { if (query.trim()) recordHubSearch(query, atLevel.length + otherLevels.length); }, [query, atLevel.length, otherLevels.length]);

  const now = Date.now();
  const ranked = useMemo(() => rankUses(usage, new Set(activities.map(item => item.id))), [usage, activities]);
  const popular = ranked.map(row => activities.find(item => item.id === row.activityId)).filter((item): item is HubActivity => !!item);
  const fresh = activities.filter(item => (item.publishedAt ?? 0) >= now - NEW_DAYS * DAY).sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  const fitRank = { yes: 0, near: 1, no: 2 } as const;
  const picked = pickedClass ? activities.map(item => ({ item, fit: classFit(item, pickedClass).fit })).filter(row => row.fit !== 'no').sort((a, b) => fitRank[a.fit] - fitRank[b.fit] || (b.item.publishedAt ?? 0) - (a.item.publishedAt ?? 0)).map(row => row.item) : [];
  const pickActivity = pick ? activities.find(item => item.id === pick.activityId) : undefined;

  const card = (activity: HubActivity, extra: { rank?: number; showCollection?: boolean } = {}) => <ActivityCard key={activity.id} activity={activity} collection={collectionOf(activity)} position={order.get(activity.id)?.position} saved={hub.savedIds.includes(activity.id)} onOpen={() => openActivity(activity.id)} onSave={() => hub.toggleSaved(activity.id)} {...extra} />;
  const grid = (items: HubActivity[], extra: (activity: HubActivity, index: number) => { rank?: number; showCollection?: boolean } = () => ({})) => <div className="hb-grid">{items.map((item, index) => card(item, extra(item, index)))}</div>;
  const changeClass = (button: HTMLElement) => openMenuAt(button, classes.map(row => ({ label: row.name, hint: row.level || undefined, icon: row.id === pickedClassId ? 'check' : undefined, onClick: () => setPickedClassId(row.id) })));
  const levelChips = <div className="hb-levels" role="radiogroup" aria-label="Level">
    {['', ...SHOWN_LEVELS].map(item => <button key={item || 'all'} type="button" role="radio" aria-checked={level === item} className={level === item ? 'on' : ''} onClick={() => setLevel(item)}>{item ? <><i style={{ background: collectionLevelColour(item) }} />{item}</> : 'All levels'}</button>)}
  </div>;
  const savedButton = <button type="button" className={'hb-btn hb-saved-btn' + (route.saved ? ' on' : '')} aria-pressed={route.saved} onClick={toggleSaved}><UiIcon name="bookmark" size={16} />Saved{hub.savedIds.length ? <span className="hb-count">{activities.filter(item => hub.savedIds.includes(item.id)).length}</span> : null}</button>;

  // Results for a search, a level or Saved, in a collection or across the Hub.
  const results = () => {
    const what = [query.trim() ? `“${query.trim()}”` : '', level ? `at ${level}` : ''].filter(Boolean).join(' ');
    const count = atLevel.length;
    const showCollection = !selectedCollection;
    if (!count && !otherLevels.length) return <div className="hb-empty" role="status">
      <h2>{route.saved && !hub.savedIds.length ? 'Nothing saved yet' : 'Nothing matches yet'}</h2>
      <p>{route.saved && !hub.savedIds.length ? 'Press the bookmark on an activity to save it. Your saved activities appear here.' : <>No activities {route.saved ? 'you saved ' : ''}match {what || 'this'}. Try a language point such as “past simple”, or choose All levels.</>}</p>
      {(query || level || route.saved) && <button type="button" className="hb-btn" onClick={() => go({ collection: route.collection })}>Clear search</button>}
    </div>;
    return <>
      <p className="hb-found" role="status">{count === 1 ? '1 activity' : `${count} activities`}{what ? ` for ${what}` : ''}{route.saved ? ' in Saved' : ''} · <button type="button" className="hb-link" onClick={() => go({ collection: route.collection })}>Clear</button></p>
      {count > 0 && grid(atLevel.sort(selectedCollection ? teachingOrder : (a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)), () => ({ showCollection }))}
      {otherLevels.length > 0 && <section className="hb-also" aria-labelledby="hb-also"><h2 id="hb-also">Also about {query.trim() ? `“${query.trim()}”` : 'this'}, at other levels</h2>{grid(otherLevels, () => ({ showCollection }))}</section>}
    </>;
  };

  let body: ReactNode;
  if (published.items === null) body = <p className="hb-loading" role="status">One moment…</p>;
  else if (route.activity) {
    body = selectedActivity ? <ResourceDetail activity={selectedActivity} collection={collectionOf(selectedActivity)} position={order.get(selectedActivity.id)?.position} of={order.get(selectedActivity.id)?.of}
      previous={(() => { const at = order.get(selectedActivity.id); return at && at.position > 1 ? at.list[at.position - 2] : undefined; })()}
      next={(() => { const at = order.get(selectedActivity.id); return at && at.position < at.of ? at.list[at.position] : undefined; })()}
      openAdd={params.get('add') === '1'} onAddOpened={() => go({ activity: selectedActivity.id }, true)}
      onOpen={openActivity} preferredClassId={preferredClass?.id} classes={classes} pickedClassId={preferredClass?.id || pickedClassId}
      saved={hub.savedIds.includes(selectedActivity.id)} onSaveChange={() => hub.toggleSaved(selectedActivity.id)} />
      : <div className="hb-empty"><h2>We couldn’t find this activity</h2><p>It may have moved or been taken out of the Resource Hub. The collections have everything that’s here now.</p><button type="button" className="hb-btn" onClick={() => go({})}>Go to the Resource Hub</button></div>;
  } else if (selectedCollection) {
    const list = activities.filter(item => item.collectionId === selectedCollection.id).sort(teachingOrder);
    body = <>
      <header className="hb-band">
        <img className="hb-band-art" src={collectionArt(selectedCollection)} alt="" />
        <div className="hb-wrap hb-band-copy">
          <span className="hb-kicker">A collection by ELT Suite</span>
          <h1>{selectedCollection.title}</h1>
          <p>{selectedCollection.promise}</p>
          <div className="hb-facts"><b>{list.length === 1 ? '1 activity' : `${list.length} activities`}</b><span>{levelRange(list, selectedCollection.level)}</span><span>Print or teach live</span></div>
        </div>
      </header>
      <div className="hb-wrap">
        <div className="hb-tools"><SearchBox value={query} onChange={search} label={`Find an activity in ${selectedCollection.title}`} />{levelChips}{savedButton}</div>
        {searching || level || route.saved ? results() : list.length ? grid(list) : <div className="hb-empty"><h2>No activities here yet</h2><p>The ELT Suite team is writing them. They’ll appear here as they’re published.</p></div>}
      </div>
    </>;
  } else if (route.list || route.saved || searching || route.level) {
    const title = route.list === 'popular' ? 'Most used this month' : route.list === 'picked' ? `Picked for ${pickedClass?.name ?? 'your class'}` : route.list === 'new' ? 'New in the Hub' : route.saved ? 'Saved' : 'Search';
    const items = route.list === 'popular' ? popular : route.list === 'picked' ? picked : route.list === 'new' ? fresh : [];
    body = <div className="hb-wrap hb-page">
      <div className="hb-list-head"><button type="button" className="hb-link hb-back" onClick={() => go({})}><Chevron side size={12} className="hb-back-chevron" />Resource Hub</button><h1>{title}</h1></div>
      {route.list ? (items.length ? grid(items, (_, index) => ({ rank: route.list === 'popular' ? index + 1 : undefined, showCollection: true })) : <div className="hb-empty"><h2>Nothing here yet</h2><p>{route.list === 'popular' ? 'This fills in as teachers print, copy and teach activities.' : route.list === 'picked' ? 'Nothing in the Hub fits this class yet. Try another class, or look through the collections.' : `Activities published in the last ${NEW_DAYS} days appear here.`}</p></div>)
        : <><div className="hb-tools"><SearchBox value={query} onChange={search} />{levelChips}{savedButton}</div>{results()}</>}
    </div>;
  } else {
    body = <div className="hb-wrap hb-page hb-home">
      <header className="hb-home-head">
        <div><h1>Ready activities for your classes</h1><p>Chosen and written by the ELT Suite team.</p></div>
        <div className="hb-home-tools"><SearchBox value={query} onChange={search} />{savedButton}{isSuper === true && <Link className="hb-btn" to="/resource-hub/admin">Publishing</Link>}</div>
      </header>
      <div className="hb-colls">{collections.map(collection => { const list = activities.filter(item => item.collectionId === collection.id); return <CollectionCard key={collection.id} collection={collection} count={list.length} levels={levelRange(list, collection.level)} onOpen={() => openCollection(collection.id)} />; })}</div>
      {pick && pickActivity && <section className="hb-pick" aria-labelledby="hb-pick-title">
        <div className="hb-pick-copy">
          <span className="hb-kicker">Pick of the week</span>
          <h2 id="hb-pick-title">{pickActivity.title}</h2>
          {pick.note && <p className="hb-pick-note">{pick.note}</p>}
          <p className="hb-pick-by">Chosen by the ELT Suite team</p>
          <Meta activity={pickActivity} collection={collectionOf(pickActivity)} />
          <div className="hb-actions"><button type="button" className="hb-btn primary" onClick={() => { hub.recordViewed(pickActivity.id); go({ activity: pickActivity.id, add: '1' }); }}><UiIcon name="plus" size={16} />Add to a class</button><button type="button" className="hb-btn" onClick={() => openActivity(pickActivity.id)}>Open activity</button></div>
        </div>
        <div className="hb-pick-art"><PageThumb activity={pickActivity} collection={collectionOf(pickActivity)} big /></div>
      </section>}
      {popular.length > 0 && <Row label="popular" title="Most used this month" sub="by teachers on ELT Suite" onAll={popular.length > ROW ? () => go({ list: 'popular' }) : undefined}>{grid(popular.slice(0, ROW), (_, index) => ({ rank: index + 1, showCollection: true }))}</Row>}
      {pickedClass && <Row label="picked" title={`Picked for ${pickedClass.name}`} sub={<>{classFacts(pickedClass)}{classFacts(pickedClass) ? ' · ' : ''}{classes.length > 1 && <button type="button" className="hb-link" onClick={event => changeClass(event.currentTarget)}>Change class</button>}</>} onAll={picked.length > ROW ? () => go({ list: 'picked' }) : undefined}>
        {picked.length ? grid(picked.slice(0, ROW), () => ({ showCollection: true })) : <p className="hb-muted">Nothing in the Hub fits {pickedClass.name} yet. Try another class, or look through the collections.</p>}
      </Row>}
      {fresh.length > 0 && <Row label="new" title="New in the Hub" sub="added in the last two weeks" onAll={fresh.length > ROW ? () => go({ list: 'new' }) : undefined}>{grid(fresh.slice(0, ROW), () => ({ showCollection: true }))}</Row>}
      {!activities.length && <div className="hb-empty"><h2>No activities yet</h2><p>The ELT Suite team is writing them. They’ll appear in the collections as they’re published.</p></div>}
    </div>;
  }

  return <div className="shell rh-app-shell"><TopBar />
    <main className="rh-main">
      <div className={'rh-content' + (route.activity ? ' rh-content-detail' : '')}>
        {published.error && <p className="hb-disclosure" role="status">We couldn’t load the activities just now. Check your connection and reload the page.</p>}
        {body}
      </div>
    </main>
  </div>;
}

export default ResourceHubPage;
