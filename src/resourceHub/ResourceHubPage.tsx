import { markStep } from '../start/steps';
import { scrollPageTo } from '../lib/pageScroll';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { Select } from '../components/Select';
import { useAuth } from '../lib/auth';
import { useSuper } from '../lib/admin';
import { allTeacherClasses } from '../lib/coteach';
import type { ClassDoc, Item } from '../lib/classes';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { HUB_ACTIVITIES, HUB_COLLECTIONS, type HubActivity, type HubCollection, type HubCollectionId } from './catalog';
import { ResourceDetail } from './ResourceDetail';
import { flushResourceMetrics, recordHubSearch } from './usageMetrics';
import { HubShelves } from './HubShelves';
import { PrintDesk } from './PrintDesk';
import { useHubState } from './hub-state';
import { usePublishedHubResources } from './usePublishedHubResources';
import { usePublishedHubCollections } from './usePublishedHubCollections';
import { subscribeStaticKitOverride, type HubStaticOverride } from './hubStaticOverride';
import { levelsCovered, understand, withoutPart } from './hubSearch';
import { classFacts, classFit, fitLine, type FitLine } from './classFit';
import { FitMark } from './ClassFitPanel';
import './hub.css';

type Tab = 'discover' | 'collections' | 'shelves';
type Filters = { level: string; aim: string; mode: string; interaction: string; time: string; prep: string };
const DEFAULT_FILTERS: Filters = { level: 'All levels', aim: 'Any language aim', mode: 'Any teaching mode', interaction: 'Any interaction', time: 'Any length', prep: 'Any prep' };
const FILTER_CHOICES: Record<keyof Filters, string[]> = {
  level: ['All levels', 'A1', 'A2', 'A2/B1', 'B1', 'B2', 'C1'],
  aim: ['Any language aim', 'Speaking', 'Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Pronunciation'],
  mode: ['Any teaching mode', 'Face-to-face', 'Online'],
  interaction: ['Any interaction', 'Pairs', 'Small groups', 'Whole class', 'Teams'],
  time: ['Any length', '10 minutes or less', '20 minutes or less', '30 minutes or less', '45 minutes or less', '60 minutes or less'],
  prep: ['Any prep', 'No prep', 'Print', 'Print and cut'],
};
const TAB_LABELS: Record<Tab, string> = { discover: 'Discover', collections: 'Collections', shelves: 'My shelves' };
const VISIBLE_TABS: Tab[] = ['discover', 'collections', 'shelves'];
const ICONS: Record<string, string> = {
  search: 'M21 21l-4.3-4.3m1.8-5.7a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  chevron: 'm7 10 5 5 5-5',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  bookmark: 'M6 3h12v18l-6-4-6 4V3Z',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M6 15h12v6H6v-6Z',
  books: 'M3 4h4v16H3V4Zm5 3h4v13H8V7Zm5-2 4-1 4 15-4 1-4-15Z',
  close: 'M5 5l14 14M19 5 5 19',
};
function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

function FilterMenu({ name, value, options, onChange }: { name: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <div className="rh-filter"><Select value={value} options={options.map(option => ({ v: option, label: option }))} onChange={onChange} label={name} className={value !== options[0] ? 'rh-select-filter active' : 'rh-select-filter'} search={false} /></div>;
}

function ActivityCard({ activity, saved, onOpen, onSave, fit }: { activity: HubActivity; saved: boolean; onOpen: () => void; onSave: () => void; fit?: FitLine | null }) {
  const ready = activity.status === 'ready';
  return <article className="rh-activity-card">
    <button type="button" className="rh-activity-main" onClick={onOpen} aria-label={`View ${activity.title}`}>
      <span className={`rh-activity-art art-${activity.kind}`}>{ready && activity.pages.length ? <img src={activity.pages.find(page => page.audience === 'learner')?.image} alt="" /> : <><span>{activity.number}</span><strong>{activity.kind === 'lesson' ? 'L' : activity.kind === 'information-gap' ? 'A ↔ B' : activity.kind === 'table' ? '✓' : activity.kind === 'board' ? '◈' : activity.kind === 'cards' ? '▤' : activity.kind === 'strips' ? '≡' : '✦'}</strong></>}</span>
      <span className="rh-activity-copy"><span className="rh-activity-eyebrow">{activity.kind === 'lesson' ? 'LESSON' : `OFF THE PAGE · ${activity.number}`}</span><strong>{activity.title}</strong><span className="rh-activity-summary">{activity.summary}</span><span className="rh-activity-meta"><span>{activity.level}</span><span>{activity.minutes} min</span><span>{activity.interaction}</span></span></span>
      {/* Shown when the card is a wide feature: every page in the activity, so the width shows something useful. */}
      {ready && activity.pages.length > 1 && <span className="rh-activity-pages" aria-hidden="true">{activity.pages.map(page => <span key={page.id}><img src={page.image} alt="" /><small>{page.audience === 'teacher' ? 'Teacher' : 'Learner'}</small></span>)}</span>}
    </button>
    {/* Which of the teacher's classes it fits (tracker 3.06): the class picked in “For your classes” first. */}
    {ready && fit && <p className={`rh-card-fit ${fit.tone}`}><FitMark tone={fit.tone} /><span>{fit.text}{fit.unchecked && <small> · Suitability not checked yet</small>}</span></p>}
    <div className="rh-card-footer"><span className={ready ? 'rh-ready' : 'rh-outline'}>{ready ? activity.kind === 'lesson' ? 'Editable lesson' : 'Printable activity' : 'Coming soon'}</span>{activity.publishedAt && <time className="rh-published-date" dateTime={new Date(activity.publishedAt).toISOString()}>Published {new Date(activity.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time>}<button type="button" className={saved ? 'rh-icon-button selected' : 'rh-icon-button'} onClick={onSave} aria-label={saved ? `Remove ${activity.title} from shelf` : `Save ${activity.title} to shelf`} title={saved ? 'Remove from shelf' : 'Save to shelf'}><Icon name="bookmark" size={17} /></button></div>
  </article>;
}

function CollectionCard({ collection, onClick, followed, onFollow, readyCount }: { collection: HubCollection; onClick: () => void; followed: boolean; onFollow: () => void; readyCount: number }) {
  return <article className="rh-collection-card" style={{ '--rh-collection-accent': collection.accent } as CSSProperties}><button type="button" className="rh-collection-open" onClick={onClick}><span className="rh-cover"><img src={collection.cover} alt="" /></span><span className="rh-collection-copy"><strong>{collection.title}</strong><span>{collection.promise}</span><small>{readyCount ? 'Open collection' : 'Coming soon'} <Icon name="arrow" size={13} /></small></span></button><button type="button" className="rh-collection-follow" aria-pressed={followed} onClick={onFollow}>{followed ? '✓ Following' : '+ Follow collection'}</button></article>;
}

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
  const preferredClassId = params.get('classId') || undefined;
  const [preferredClass, setPreferredClass] = useState<ClassDoc | null>(null);
  useEffect(() => {
    if (!preferredClassId || !user) { setPreferredClass(null); return; }
    let active = true;
    allTeacherClasses(user.uid).then(rows => { if (active) setPreferredClass(rows.find(row => row.id === preferredClassId && row.status === 'active') ?? null); }, () => { if (active) setPreferredClass(null); });
    return () => { active = false; };
  }, [preferredClassId, user]);
  const published = usePublishedHubResources();
  const publishedCollections = usePublishedHubCollections();
  const [staticKitOverride, setStaticKitOverride] = useState<HubStaticOverride | null>(null);
  useEffect(() => subscribeStaticKitOverride(setStaticKitOverride, () => setStaticKitOverride(null)), []);
  const collections = useMemo(() => HUB_COLLECTIONS.map(collection => ({ ...collection, ...publishedCollections.items?.find(item => item.id === collection.id) })).filter(collection => collection.visible !== false), [publishedCollections.items]);
  const activities = useMemo(() => {
    const additions = (published.items ?? []).filter(item => !(item.collectionId === 'otp' && item.number === '002'));
    const replacements = new Map(additions.map(item => [item.id, item]));
    const examples = HUB_ACTIVITIES.filter(item => item.id === 'otp-002');
    const builtIn = examples.map(item => item.id === staticKitOverride?.id ? { ...item, ...staticKitOverride, publishedAt: staticKitOverride.updatedAt || item.publishedAt, pages: staticKitOverride.pages } : replacements.get(item.id) ?? item);
    const builtInIds = new Set(examples.map(item => item.id));
    const visibleCollectionIds = new Set(collections.map(collection => collection.id));
    return [...builtIn, ...additions.filter(item => !builtInIds.has(item.id))].filter(item => visibleCollectionIds.has(item.collectionId));
  }, [published.items, staticKitOverride, collections]);
  const requestedTab = params.get('tab');
  const tab: Tab = requestedTab && requestedTab in TAB_LABELS ? requestedTab as Tab : 'discover';
  const selectedActivity = activities.find(a => a.id === params.get('activity'));
  const selectedCollection = collections.find(c => c.id === params.get('collection'));
  // Opened from a link, too: it goes into “Pick up where you left off”.
  const selId = selectedActivity?.id;
  useEffect(() => { if (selId) hub.recordViewed(selId); }, [selId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState('');
  const [describing, setDescribing] = useState(false);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const hub = useHubState(user?.uid);
  const [kind, setKind] = useState<'all' | 'lesson' | 'activity'>('all');
  const [sort, setSort] = useState<'new' | 'short' | 'level'>('new');
  // The levels of the teacher's classes, for “For your classes”.
  const [levels, setLevels] = useState<string[]>([]);
  const [teacherClasses, setTeacherClasses] = useState<ClassDoc[]>([]);
  const [pickedClassId, setPickedClassId] = useState(preferredClassId || '');
  const [nextLesson, setNextLesson] = useState<Item | null>(null);
  const pickedClass = teacherClasses.find(row => row.id === pickedClassId);
  useEffect(() => {
    if (!user) return;
    let on = true;
    allTeacherClasses(user.uid).then(rows => { if (on) { const active = rows.filter(r => r.status === 'active'); setTeacherClasses(active); setPickedClassId(current => active.some(row => row.id === current) ? current : active[0]?.id || ''); setLevels([...new Set(active.map(r => (r.level || '').toUpperCase().match(/[ABC][12]/)?.[0] || '').filter(Boolean))]); } }, () => {});
    return () => { on = false; };
  }, [user]);
  useEffect(() => {
    setNextLesson(null);
    if (!pickedClassId) return;
    let active = true;
    getDocs(collection(db, 'classes', pickedClassId, 'items')).then(snapshot => {
      const upcoming = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Item)).filter(item => item.type === 'lesson' && !!item.schedule?.at && item.schedule.at >= Date.now()).sort((a, b) => a.schedule!.at - b.schedule!.at);
      if (active) setNextLesson(upcoming[0] ?? null);
    }).catch(() => { if (active) setNextLesson(null); });
    return () => { active = false; };
  }, [pickedClassId]);
  // “/” goes to the search box, as on other sites.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      const box = document.querySelector<HTMLElement>('.rh-search input, .rh-search textarea');
      if (box) { e.preventDefault(); box.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const [showPrintDesk, setShowPrintDesk] = useState(false);
  const setRoute = (next: { tab?: Tab; collection?: HubCollectionId; activity?: string }) => {
    setShowPrintDesk(false);
    const value = new URLSearchParams();
    if (preferredClassId) value.set('classId', preferredClassId);
    if (next.tab && next.tab !== 'discover') value.set('tab', next.tab);
    if (next.collection) value.set('collection', next.collection);
    if (next.activity) value.set('activity', next.activity);
    setParams(value);
    scrollPageTo(0);
  };
  // Every condition on the search, each with its chip and a way to take it off. Filters always win:
  // a word in the search can only narrow what they allow (a 35-minute activity never appears for “10 minutes”).
  type Cond = { id: string; label: string; test: (a: HubActivity) => boolean; drop: () => void };
  const conds = useMemo<Cond[]>(() => {
    const out: Cond[] = [];
    const { parts, rest } = understand(query);
    const words = (a: HubActivity) => `${a.title} ${a.focus} ${a.summary} ${a.tags.join(' ')} ${a.level} ${a.interaction}`.toLowerCase();
    const terms = rest.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(term => term.length > 2 && !['the', 'for', 'and', 'with', 'want', 'need', 'that', 'some', 'have', 'class', 'lesson'].includes(term));
    if (terms.length) out.push({ id: 'words', label: rest, test: a => describing ? terms.some(t => words(a).includes(t)) : terms.every(t => words(a).includes(t)), drop: () => setQuery(parts.map(p => (query.match(p.text) ?? []).join(' ')).join(' ')) });
    for (const p of parts) out.push({ id: 'q-' + p.key, label: p.label, drop: () => setQuery(withoutPart(query, p)),
      test: a => p.key === 'level' ? p.levels!.some(l => levelsCovered(a.level).includes(l)) : p.key === 'time' ? a.minutes <= p.minutes! : p.key === 'online' ? a.mode !== 'Face-to-face only' : a.interaction.toLowerCase().includes(p.grouping!) });
    const f = filters;
    if (f.level !== DEFAULT_FILTERS.level) out.push({ id: 'level', label: f.level, test: a => a.level.includes(f.level) || levelsCovered(a.level).includes(f.level), drop: () => setFilters(c => ({ ...c, level: DEFAULT_FILTERS.level })) });
    if (f.aim !== DEFAULT_FILTERS.aim) out.push({ id: 'aim', label: f.aim, test: a => words(a).includes(f.aim.toLowerCase()), drop: () => setFilters(c => ({ ...c, aim: DEFAULT_FILTERS.aim })) });
    if (f.mode !== DEFAULT_FILTERS.mode) out.push({ id: 'mode', label: f.mode, test: a => a.mode.toLowerCase().includes(f.mode.toLowerCase()), drop: () => setFilters(c => ({ ...c, mode: DEFAULT_FILTERS.mode })) });
    if (f.interaction !== DEFAULT_FILTERS.interaction) out.push({ id: 'interaction', label: f.interaction, test: a => a.interaction.toLowerCase().includes(f.interaction.toLowerCase()), drop: () => setFilters(c => ({ ...c, interaction: DEFAULT_FILTERS.interaction })) });
    if (f.time !== DEFAULT_FILTERS.time) out.push({ id: 'time', label: f.time, test: a => a.minutes <= Number.parseInt(f.time, 10), drop: () => setFilters(c => ({ ...c, time: DEFAULT_FILTERS.time })) });
    if (f.prep !== DEFAULT_FILTERS.prep) out.push({ id: 'prep', label: f.prep, test: a => a.prep === f.prep, drop: () => setFilters(c => ({ ...c, prep: DEFAULT_FILTERS.prep })) });
    if (onlineOnly && !parts.some(p => p.key === 'online')) out.push({ id: 'online', label: 'Works online', test: a => a.mode !== 'Face-to-face only', drop: () => setOnlineOnly(false) });
    if (kind !== 'all') out.push({ id: 'kind', label: kind === 'lesson' ? 'Lessons' : 'Activities', test: a => (kind === 'lesson') === (a.kind === 'lesson'), drop: () => setKind('all') });
    return out;
  }, [query, filters, onlineOnly, kind, describing]);
  const matches = useMemo(() => activities.filter(a => conds.every(c => c.test(a))).sort((a, b) => sort === 'short' ? a.minutes - b.minutes : sort === 'level' ? a.level.localeCompare(b.level) : (b.publishedAt ?? 0) - (a.publishedAt ?? 0)), [activities, conds, sort]);
  // When nothing fits: what each condition costs, so one can be taken off.
  const relax = useMemo(() => (matches.length || conds.length < 2 ? [] : conds.map(c => ({ c, n: activities.filter(a => conds.every(o => o === c || o.test(a))).length }))), [matches.length, conds, activities]);
  const searching = !!query || onlineOnly || kind !== 'all' || Object.values(filters).some((value, i) => value !== Object.values(DEFAULT_FILTERS)[i]);
  useEffect(() => { if (query.trim()) recordHubSearch(query, matches.length); }, [query, matches.length]);
  const openActivity = (id: string) => { hub.recordViewed(id); setRoute({ tab, collection: selectedCollection?.id, activity: id }); };
  const activityCards = (items: HubActivity[]) => <div className="rh-activity-grid">{items.map(a => <ActivityCard key={a.id} activity={a} saved={hub.savedIds.includes(a.id)} onOpen={() => openActivity(a.id)} onSave={() => hub.toggleSaved(a.id)} fit={fitLine(a, teacherClasses, pickedClassId)} />)}</div>;
  const collectionCards = (collections: HubCollection[]) => <div className="rh-collection-grid">{collections.map(c => <CollectionCard key={c.id} collection={c} readyCount={activities.filter(a => a.collectionId === c.id && a.status === 'ready').length} onClick={() => setRoute({ tab: 'collections', collection: c.id })} followed={hub.followedIds.includes(c.id)} onFollow={() => hub.toggleFollowed(c.id)} />)}</div>;
  const clearDetail = () => setRoute({ tab, collection: selectedCollection?.id });
  return <div className="shell rh-app-shell"><TopBar><nav className="rh-top-links" aria-label="Resource Hub"><Link to="/my-files">My files</Link></nav></TopBar>
    <main className="rh-main">
      {/* One bar: Discover and My shelves on the home pages, the Hub's actions on every page. */}
      {/* Only when it has something in it: no empty bar on an activity page. */}
      {(!(selectedActivity && !showPrintDesk) || isSuper === true || preferredClass) && <div className="rh-bar">{tab !== 'collections' && !selectedCollection && !selectedActivity && !showPrintDesk && <div className="rh-tabs" role="tablist" aria-label="Resource Hub sections">{VISIBLE_TABS.map(k => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setRoute({ tab: k })}>{TAB_LABELS[k]}</button>)}</div>}<div className="rh-heading-actions">{preferredClass && <span className="rh-class-context" title={`Finding for ${preferredClass.name}`}>Finding for {preferredClass.name}</span>}{isSuper === true && <Link className="rh-print-desk-link" to="/resource-hub/admin">Publishing</Link>}{/* An activity page has its own print action. */}{!selectedActivity && <button type="button" className="rh-print-desk-link" aria-pressed={showPrintDesk} onClick={() => setShowPrintDesk(true)}><Icon name="print" size={16} /> Print Desk</button>}</div></div>}
      <div className={selectedActivity && !showPrintDesk ? 'rh-content rh-content-detail' : 'rh-content'} key={`${tab}-${selectedCollection?.id || ''}-${selectedActivity?.id || ''}-${showPrintDesk}`}>
        {published.error && <p className="rh-disclosure" role="status">Recently published activities could not be loaded. The built-in collection is still available.</p>}
        {publishedCollections.error && <p className="rh-disclosure" role="status">Collection updates could not be loaded. The built-in covers are still available.</p>}
        {showPrintDesk ? <PrintDesk activities={activities} collections={collections} preferredClassId={preferredClass?.id} basketIds={[]} onBack={() => setShowPrintDesk(false)} /> : selectedActivity ? <ResourceDetail activity={selectedActivity} collection={collections.find(item => item.id === selectedActivity.collectionId)} preferredClassId={preferredClass?.id} classes={teacherClasses} pickedClassId={preferredClass?.id || pickedClassId} onBack={clearDetail} saved={hub.savedIds.includes(selectedActivity.id)} onSaveChange={() => hub.toggleSaved(selectedActivity.id)} /> : selectedCollection ? <>
          <button type="button" className="rh-back" onClick={() => setRoute({ tab: 'collections' })}>← All collections</button>
          <section className="rh-collection-hero" style={{ '--rh-collection-accent': selectedCollection.accent } as CSSProperties}><img src={selectedCollection.cover} alt="" /><div><span className="rh-kicker">COLLECTION · BY ELT SUITE</span><h1>{selectedCollection.title}</h1><p>{selectedCollection.promise}</p><div className="rh-hero-facts"><span>{selectedCollection.level}</span><span>{activities.filter(a => a.collectionId === selectedCollection.id && a.status === 'ready').length ? `${activities.filter(a => a.collectionId === selectedCollection.id && a.status === 'ready').length} printable ${activities.filter(a => a.collectionId === selectedCollection.id && a.status === 'ready').length === 1 ? 'activity' : 'activities'}` : 'Coming soon'}</span></div><button type="button" className="rh-collection-hero-follow" aria-pressed={hub.followedIds.includes(selectedCollection.id)} onClick={() => hub.toggleFollowed(selectedCollection.id)}>{hub.followedIds.includes(selectedCollection.id) ? '✓ Following collection' : '+ Follow collection'}</button></div></section>
          {activities.some(a => a.collectionId === selectedCollection.id && a.status === 'ready') ? <><div className="rh-section-heading"><div><span className="rh-kicker">ACTIVITIES</span><h2>Explore {selectedCollection.title}</h2></div></div>{activityCards(activities.filter(a => a.collectionId === selectedCollection.id))}</> : <section className="rh-empty"><h2>In the making</h2><p>This collection is being prepared. Explore Off the Page while we add the complete activities.</p><button type="button" className="rh-primary" onClick={() => setRoute({ tab: 'collections', collection: 'otp' })}>Explore Off the Page <Icon name="arrow" /></button></section>}
        </> : tab === 'discover' ? <>
          <section className="rh-discover-hero">{!searching && <h1 className="rh-discover-title">What do your learners need next?</h1>}<div className="rh-search" role="search"><Icon name="search" size={20} />{describing ? <textarea value={query} onChange={e => setQuery(e.target.value)} rows={2} placeholder="Tell us your topic, level or language goal…" aria-label="Describe the activity you need" /> : <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try “present perfect”, “speaking B1” or “a 10-minute warmer”  (press /)" aria-label="Search activities" />}{query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><Icon name="close" size={16} /></button>}<button type="button" className="rh-describe" aria-pressed={describing} onClick={() => { setDescribing(!describing); setQuery(''); }}>{describing ? 'Simple search' : 'Describe what you need'}</button></div>{describing && <p className="rh-search-hint">We match words in activity titles and descriptions. Complete activities are marked “Printable activity”.</p>}<div className="rh-filter-row"><div className="rh-kinds" role="radiogroup" aria-label="What to show">{([['all', 'Everything'], ['lesson', 'Lessons'], ['activity', 'Activities']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}</div>{(Object.keys(FILTER_CHOICES) as (keyof Filters)[]).map(k => <FilterMenu key={k} name={({ level: 'Level', aim: 'Language aim', mode: 'Teaching mode', interaction: 'Grouping', time: 'Time', prep: 'Preparation' })[k]} value={filters[k]} options={FILTER_CHOICES[k]} onChange={value => setFilters(prev => ({ ...prev, [k]: value }))} />)}<button type="button" className={onlineOnly ? 'rh-quick-chip on' : 'rh-quick-chip'} aria-pressed={onlineOnly} onClick={() => setOnlineOnly(value => !value)}>Works online</button></div>{conds.length > 0 && <div className="rh-understood" aria-label="What the Hub is looking for"><span>Looking for</span>{conds.map(c => <button key={c.id} type="button" className="rh-understood-chip" onClick={c.drop} aria-label={`Remove ${c.label}`}>{c.label}<Icon name="close" size={12} /></button>)}<b>{matches.filter(a => a.status === 'ready').length === 1 ? '1 ready activity' : `${matches.filter(a => a.status === 'ready').length} ready activities`}</b></div>}</section>
          {searching ? <section className="rh-section"><div className="rh-section-heading"><div><span className="rh-kicker">SEARCH RESULTS</span><h2>{matches.length === 1 ? '1 match' : `${matches.length} matches`}</h2></div><span className="rh-sort"><Select value={sort} options={[{ v: 'new', label: 'Newest first' }, { v: 'short', label: 'Shortest first' }, { v: 'level', label: 'By level' }]} onChange={v => setSort(v as 'new' | 'short' | 'level')} label="Sort" search={false} /></span><button type="button" className="rh-text-button" onClick={() => { setQuery(''); setFilters(DEFAULT_FILTERS); setOnlineOnly(false); setKind('all'); }}>Clear filters</button></div>{matches.length ? activityCards(matches) : <div className="rh-empty"><h2>{conds.length > 1 ? `No activities match all ${conds.length === 2 ? 'two' : conds.length === 3 ? 'three' : conds.length}` : 'Nothing matched this search'}</h2>{relax.length ? <><p>Remove one and keep the others:</p><ul className="rh-relax">{relax.map(({ c, n }) => <li key={c.id}>{n ? <button type="button" onClick={c.drop}>Without <span className="rh-understood-chip soft">{c.label}</span><b>{n === 1 ? '1 activity' : `${n} activities`}</b><Icon name="arrow" size={14} /></button> : <span>Without <span className="rh-understood-chip soft">{c.label}</span><b>0</b></span>}</li>)}</ul></> : <p>Try a language point such as “past simple” or choose fewer filters.</p>}</div>}</section> : <>
            <div className="rh-discover-home">
            {(() => { const recent = hub.recentIds.map(id => activities.find(a => a.id === id)).filter((a): a is HubActivity => !!a && a.status === 'ready').slice(0, 6); return recent.length ? <section className="rh-section rh-recent" aria-labelledby="rh-recent-title"><h2 id="rh-recent-title">Pick up where you left off</h2><div className="rh-recent-strip">{recent.map(a => { const page = a.pages.find(item => item.audience === 'learner') ?? a.pages[0]; return <button key={a.id} type="button" className="rh-recent-item" onClick={() => openActivity(a.id)}><span className="rh-recent-art" aria-hidden="true">{page ? <img src={page.image} alt="" /> : <b>{a.number}</b>}</span><span className="rh-recent-t"><strong>{a.title}</strong><small>{[a.level, `${a.minutes} min`, a.interaction].filter(Boolean).join(' · ')}</small></span></button>; })}</div></section> : null; })()}
            {(() => {
              const ready = [...activities].filter(a => a.status === 'ready').sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
              const selectedLevels = pickedClass?.level?.toUpperCase().match(/[ABC][12]/g) ?? levels;
              const lessonWords = (nextLesson?.title || '').toLowerCase().split(/\W+/).filter(word => word.length > 3);
              // What fits the class picked: its level and, where an editor checked them, its learners, size and course.
              // Activities a level off come after, since Adapt for my class can close that gap.
              const byLesson = (a: HubActivity, b: HubActivity) => lessonWords.filter(word => `${b.title} ${b.focus} ${b.tags.join(' ')}`.toLowerCase().includes(word)).length - lessonWords.filter(word => `${a.title} ${a.focus} ${a.tags.join(' ')}`.toLowerCase().includes(word)).length;
              const rank = { yes: 0, near: 1, no: 2 } as const;
              const fit = pickedClass && pickedClass.kind !== 'training' ? ready.map(a => ({ a, f: classFit(a, pickedClass).fit })).filter(({ f }) => f !== 'no').sort((x, y) => rank[x.f] - rank[y.f] || byLesson(x.a, y.a)).map(({ a }) => a).slice(0, 4)
                : selectedLevels.length ? ready.filter(a => selectedLevels.some(l => a.level.toUpperCase().includes(l))).sort(byLesson).slice(0, 4) : [];
              const shown = new Set(fit.map(a => a.id));
              const fresh = ready.filter(a => !shown.has(a.id)).slice(0, 4);
              return <>
                {teacherClasses.length > 0 && <section className="rh-section rh-picked"><div className="rh-section-heading"><div><h2>For your classes</h2><p>{pickedClass?.level ? classFacts(pickedClass) : 'Choose a class with a level set'}{nextLesson ? ` · Next lesson: ${nextLesson.title}` : ''}</p></div><div className="rh-class-chips" role="radiogroup" aria-label="Class for recommendations">{teacherClasses.map(row => <button key={row.id} type="button" role="radio" aria-checked={row.id === pickedClassId} className={row.id === pickedClassId ? 'on' : ''} onClick={() => setPickedClassId(row.id)}>{row.name}{row.level ? ` · ${row.level}` : ''}</button>)}</div></div>{fit.length ? activityCards(fit) : <p className="rh-muted">No published activities fit this class yet. Search all resources above.</p>}</section>}
                <section className="rh-section"><div className="rh-section-heading"><div><h2>Quick finds</h2><p>These search every collection</p></div></div><div className="rh-quick-finds">{([['Under 10 minutes', 'Warmers, fillers and coolers', (a: HubActivity) => a.minutes <= 10, () => setFilters(c => ({ ...c, time: '10 minutes or less' }))], ['No prep', 'Nothing to print or cut', (a: HubActivity) => a.prep === 'No prep', () => setFilters(c => ({ ...c, prep: 'No prep' }))], ['Speaking', 'Get them talking', (a: HubActivity) => /speaking/i.test(`${a.focus} ${a.tags.join(' ')} ${a.summary}`), () => setFilters(c => ({ ...c, aim: 'Speaking' }))], ['Works online', 'Face-to-face and online', (a: HubActivity) => a.mode !== 'Face-to-face only', () => setOnlineOnly(true)]] as const).map(([title, sub, test, go]) => { const n = ready.filter(test).length; return <button key={title} type="button" onClick={go} disabled={!n}><strong>{title}</strong><span>{sub} · {n}</span></button>; })}</div></section>
                {fresh.length > 0 && <section className="rh-section"><div className="rh-section-heading"><div><h2>New in the Hub</h2></div><button type="button" className="rh-text-button" onClick={() => setRoute({ tab: 'collections', collection: 'otp' })}>See Off the Page <Icon name="arrow" size={15} /></button></div>{activityCards(fresh)}</section>}
              </>;
            })()}
            <section className="rh-section"><div className="rh-section-heading"><div><h2>Collections</h2><p>Photocopiable books by ELT Suite</p></div><button type="button" className="rh-text-button" onClick={() => setRoute({ tab: 'collections' })}>All collections <Icon name="arrow" size={15} /></button></div>{collectionCards(collections)}</section>
            </div>
          </>}
        </> : tab === 'collections' ? <section className="rh-section"><button type="button" className="rh-back" onClick={() => setRoute({ tab: 'discover' })}>← Discover</button><div className="rh-section-heading"><div><h1>Collections</h1><p>Photocopiable books by ELT Suite</p></div></div>{collectionCards(collections)}</section> : <HubShelves activities={activities} collections={collections} syncStatus={hub.syncStatus} savedIds={hub.savedIds} followedIds={hub.followedIds} recentIds={hub.recentIds} namedShelves={hub.namedShelves} onCreateShelf={hub.createShelf} onRemoveShelf={hub.removeShelf} onToggleShelfActivity={hub.toggleShelfActivity} onOpen={openActivity} onRemove={hub.toggleSaved} onFollow={hub.toggleFollowed} onCollection={id => setRoute({ tab: 'collections', collection: id as HubCollectionId })} onDiscover={() => setRoute({ tab: 'discover' })} />}
      </div>
    </main>
  </div>;
}

export default ResourceHubPage;
