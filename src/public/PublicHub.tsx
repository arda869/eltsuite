import { Pages, TeacherPages } from '../resourceHub/HubPrintedPages';
import { teacherPagesOf } from '../resourceHub/ResourceLessonPdf';
import { activityOfCard } from '../resourceHub/publicPages';
import { HubPagePreview, cardMeta } from './HubPagePreview';
import { collectionFor } from '../resourceHub/catalog';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Select } from '../components/Select';
import { AFTER_SIGN_IN } from '../lib/afterSignIn';
import { LearnerTaskCards } from '../resourceHub/ResourceLivePreview';
import type { HubEditorSection } from '../resourceHub/hubEditorData';
import { getPublicCard, subscribePublicShelf, type PublicHubCard } from '../resourceHub/hubPublicShelf';
import { LOOK_LEVELS, levelsIn, levelsWith, matchesHub, type HubFilterValues } from '../resourceHub/hubSearch';
import { MainButton, PublicLayout } from './PublicSite';
import { UiIcon } from '../components/UiIcon';
import { PhoneHead, PhoneSheet, usePhone } from '../components/phone';
import { ShareOut } from '../components/ShareOut';
import { useBackCloses } from '../lib/touch';
import { useSignUpOpen } from '../lib/signup';
import '../resourceHub/hub.css';
import './home-top.css';
import './home-rest.css';
import './public-hub.css';

// ------------------------------------------------------------------ shared bits

const sample = (title: string, lines: string[]): HubEditorSection => ({ id: title, title, audience: 'learner', kind: 'task', instructions: 'Read the task and answer.', content: { type: 'doc', content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) } });
// Shown only in development, until real activities are ticked (spec F: marked placeholders).
export const PLACEHOLDER_CARDS: PublicHubCard[] = [1, 2, 3, 4].map((n) => ({
  id: 'placeholder-' + n, resourceType: 'activity', collectionId: 'upr', number: String(n), title: 'Activity title', summary: 'A one-sentence summary of the activity.', focus: 'Language aim',
  level: ['A2', 'B1', 'B1', 'B2'][n - 1], minutes: [20, 30, 25, 40][n - 1], interaction: 'Pairs', prep: 'Print', mode: 'Face-to-face and online', publishedAt: 0,
  open: n < 3, homeAt: Date.UTC(2026, 11, 3), preview: sample('Learner task', ['First line of the learner page.', 'Second line of the learner page.', 'Third line.']),
}));

/** The signed-in Hub's own id for a published resource, to return to it after sign-in. */
const hubId = (c: PublicHubCard) => c.resourceType === 'lesson' ? `lesson-${c.id}` : `${c.collectionId}-${c.number.padStart(3, '0')}`;
const rememberActivity = (c: PublicHubCard) => { try { sessionStorage.setItem(AFTER_SIGN_IN, `/resource-hub?activity=${hubId(c)}`); } catch { /* Sign-in still works without storage. */ } };

function useShelf() {
  const [cards, setCards] = useState<PublicHubCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => subscribePublicShelf((c) => { setCards(c); setFailed(false); }, () => { setCards([]); setFailed(true); }), []);
  const placeholder = cards !== null && !cards.length && !failed && import.meta.env.DEV;
  return { cards: placeholder ? PLACEHOLDER_CARDS : cards, placeholder, failed };
}

// ------------------------------------------------------------------ 2.12 search and filters

type Key = keyof HubFilterValues;
const ANY: HubFilterValues = { level: '', aim: '', time: '', online: false, interaction: '', prep: '', kind: '' };
const CHOICES: Record<Exclude<Key, 'online'>, { label: string; any: string; options: string[] }> = {
  level: { label: 'Level', any: 'All levels', options: LOOK_LEVELS },
  aim: { label: 'Language focus or skill', any: 'Any focus or skill', options: ['Speaking', 'Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Pronunciation'] },
  time: { label: 'Time', any: 'Any length', options: ['10 minutes or less', '20 minutes or less', '30 minutes or less', '45 minutes or less', '60 minutes or less'] },
  interaction: { label: 'Interaction', any: 'Any interaction', options: ['Pairs', 'Small groups', 'Whole class', 'Teams'] },
  prep: { label: 'Preparation', any: 'Any preparation', options: ['No prep', 'Print', 'Print and cut'] },
  kind: { label: 'Activity or lesson', any: 'Activities and lessons', options: ['Activities', 'Lessons'] },
};
const chipText = (k: Key, v: string | boolean) => k === 'online' ? 'Works online' : k === 'kind' ? String(v) : `${CHOICES[k].label}: ${v}`;

/** `cards`: what there is, so the levels are those that find something. */
function FilterSelect({ k, value, set, cards }: { k: Exclude<Key, 'online'>; value: string; set: (k: Key, v: string) => void; cards: PublicHubCard[] }) {
  const c = CHOICES[k], options = k === 'level' ? levelsWith(cards, value) : c.options;
  return <div className="rh-filter"><Select value={value || '*'} options={[{ v: '*', label: c.any }, ...options.map((o) => ({ v: o, label: o }))]} onChange={(v) => set(k, v === '*' ? '' : v)} label={c.label} className={value ? 'rh-select-filter active' : 'rh-select-filter'} search={false} /></div>;
}

function ResultCard({ card, placeholder }: { card: PublicHubCard; placeholder: boolean }) {
  return (
    <li>
      <Link className={'pubhub-card' + (card.open ? ' open' : '')} to={placeholder ? '/resources' : `/resources/${card.id}`}>
        {placeholder && <span className="nh-placeholder">Placeholder</span>}
        <HubPagePreview card={card} />
        <span className="pubhub-card-copy">
          <strong>{card.title}</strong>
          <span className="nh-meta">{[...cardMeta(card), card.prep].join(' · ')}</span>
          {(card.mode === 'Face-to-face and online' || card.mode === 'Online only') && <span className="pubhub-online">Works online</span>}
          <span className={'pubhub-access' + (card.open ? ' open' : '')}>{card.open ? 'Open to preview' : 'With an account'}</span>
        </span>
      </Link>
    </li>
  );
}

/** The filters on a phone: one button, and a sheet with every filter and how many activities are left. */
function PhoneFilters({ f, set, applied, found, cards }: { cards: PublicHubCard[]; f: HubFilterValues; set: (k: Key, v: string | boolean) => void; applied: Key[]; found: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="rh-quick-chip" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><UiIcon name="filter" size={18} />Filters{applied.length > 0 && <b>{applied.length}</b>}</button>
    {open && <PhoneSheet title="Filters" sub={found} className="pubhub-sheet" onClose={() => setOpen(false)}>
      {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map((k) => <div className="pubhub-choice" key={k}><span>{CHOICES[k].label}</span><FilterSelect k={k} value={f[k]} set={set} cards={cards} /></div>)}
      <button type="button" className="pho-row" role="switch" aria-checked={f.online} onClick={() => set('online', !f.online)}><span>Works online</span><i className="pho-switch" aria-hidden="true" /></button>
      <button type="button" className="pub-button" onClick={() => setOpen(false)}>Show {found}</button>
    </PhoneSheet>}
  </>;
}

export function PublicResourcesPage() {
  const { cards, placeholder, failed } = useShelf();
  const open = useSignUpOpen(), phone = usePhone();
  // The search and filters live in the address, so Back from an activity, a reload or a shared link brings them back.
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const applied = [...new Set(params.keys())].filter((k): k is Key => k === 'online' ? params.get(k) === '1' : k in CHOICES && CHOICES[k as keyof typeof CHOICES].options.includes(params.get(k)!));
  const f: HubFilterValues = { ...ANY, ...Object.fromEntries(applied.map((k) => [k, k === 'online' || params.get(k)!])) };
  const put = (k: string, v: string) => setParams((now) => { const next = new URLSearchParams(now); next.delete(k); if (v) next.append(k, v); return next; }, { replace: true });
  const setQuery = (v: string) => put('q', v);
  const set = (k: Key, v: string | boolean) => put(k, v === true ? '1' : v || '');
  const [more, setMore] = useState(() => applied.some((k) => k === 'interaction' || k === 'prep' || k === 'kind'));
  const typedLevels = levelsIn(query);
  const results = useMemo(() => (cards ?? []).filter((c) => matchesHub(c, query, f)).sort((a, b) => Number(b.open) - Number(a.open) || b.publishedAt - a.publishedAt), [cards, params]);
  const last = applied[applied.length - 1], found = results.length === 1 ? '1 activity' : `${results.length} activities`;
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pubhub">
        <header className="pubhub-intro">
          <h1>Resource Hub</h1>
          <p className="ht-lede">Ready-made activities for English teachers, easy to adapt. Look through some of them here. {open ? 'Make a free account to use and keep up to 10 activities.' : 'Teachers with an account can use many more. Accounts are by invitation for now.'}</p>
        </header>
        <section className="pubhub-find" aria-label="Search and filters">
          <div className="rh-search" role="search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M21 21l-4.3-4.3m1.8-5.7a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" /></svg>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={phone ? 'Find an activity' : 'Find an activity, for example “present perfect for experience”'} enterKeyHint="search" aria-label="Search activities" />
          </div>
          {phone ? <PhoneFilters cards={cards ?? []} f={f} set={set} applied={applied} found={found} /> : <div className="rh-filter-row">
            <FilterSelect k="level" value={f.level} set={set} cards={cards ?? []} />
            <FilterSelect k="aim" value={f.aim} set={set} cards={cards ?? []} />
            <FilterSelect k="time" value={f.time} set={set} cards={cards ?? []} />
            <button type="button" className={f.online ? 'rh-quick-chip on' : 'rh-quick-chip'} aria-pressed={f.online} onClick={() => set('online', !f.online)}>Works online</button>
            <button type="button" className="rh-quick-chip pubhub-more" aria-expanded={more} aria-controls="pubhub-more" onClick={() => setMore(!more)}>
              More filters
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ws-chev"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          </div>}
          {more && !phone && <div className="rh-filter-row" id="pubhub-more"><FilterSelect k="interaction" value={f.interaction} set={set} cards={cards ?? []} /><FilterSelect k="prep" value={f.prep} set={set} cards={cards ?? []} /><FilterSelect k="kind" value={f.kind} set={set} cards={cards ?? []} /></div>}
          <div className="pubhub-status">
            <span role="status">{cards === null ? 'One moment…' : found}{typedLevels.length > 0 && cards !== null ? ` at ${typedLevels.join(' or ')}` : ''}</span>
            {applied.length > 0 && <ul className="pubhub-chips" aria-label="Filters">
              {applied.map((k) => <li key={k}><button type="button" className="pubhub-chip" onClick={() => set(k, k === 'online' ? false : '')} aria-label={`Remove ${chipText(k, f[k])}`}>{chipText(k, f[k])}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></li>)}
            </ul>}
          </div>
        </section>
        {failed && <p className="pubhub-note" role="status">We couldn’t load the activities. Check your connection and try again.</p>}
        {cards !== null && (results.length ? <ul className="pubhub-results">{results.map((c) => <ResultCard key={c.id} card={c} placeholder={placeholder} />)}</ul> : cards.length ? (
          <div className="pubhub-empty">
            {last ? <p>No activities match all your filters. Try removing one.</p> : <p>We couldn’t find “{query.trim()}”. Try fewer or simpler words.</p>}
            {!last && <button type="button" className="pub-secondary" onClick={() => setQuery('')}>Clear the search</button>}
            {last && <button type="button" className="pub-secondary" onClick={() => set(last, last === 'online' ? false : '')}>Remove “{chipText(last, f[last])}”</button>}
          </div>
        ) : !failed && <div className="pubhub-empty"><p>No activities here yet. We’re still adding them.</p></div>)}
      </main>
    </PublicLayout>
  );
}

// ------------------------------------------------------------------ 2.13 and 2.14 an activity's page

function AccountPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const open = useSignUpOpen();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node) && !(e.target as Element).closest?.('.pa-ask')) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  return (
    <div className="pa-panel" id={id} ref={box} tabIndex={-1} role="region" aria-label={open ? 'Make a free account' : 'For teachers with an account'}>
      <p>{open ? 'Make a free account to print, adapt and use this activity in your classes.' : 'Teachers with an account can print, adapt and teach this. Accounts are by invitation for now.'}</p>
      <MainButton />
    </div>
  );
}

function LearnerPreview({ card, onClose }: { card: PublicHubCard; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null), phone = usePhone();
  useBackCloses(true, onClose);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [onClose]);
  const sections = (card.sections ?? []).filter((s) => s.audience === 'learner');
  return (
    <div className="pa-preview" role="dialog" aria-modal="true" aria-labelledby={phone ? undefined : 'pa-preview-title'} aria-label={phone ? card.title : undefined}>
      {phone ? <div className="pa-preview-top"><PhoneHead back={{ label: 'the activity', onClick: onClose }} small="As a learner" title={card.title} /><p>This is a preview. Your answers won’t be saved.</p></div> : <header>
        <div><span className="ht-label">As a learner</span><h2 id="pa-preview-title">{card.title}</h2></div>
        <p className="pa-preview-note">This is a preview. Your answers won’t be saved.</p>
        <button ref={close} type="button" className="pub-secondary" onClick={onClose}>Close the preview</button>
      </header>}
      <div className="pa-preview-body"><div className="rhe-class-preview"><LearnerTaskCards title={card.title} sections={sections} /></div></div>
    </div>
  );
}

const TABS = [['learner', 'Learner pages'], ['notes', 'Teacher’s notes'], ['answers', 'Answers']] as const;

export function PublicActivityPage() {
  const { id = '' } = useParams();
  const open = useSignUpOpen(), phone = usePhone();
  const [card, setCard] = useState<PublicHubCard | null | undefined>(undefined);
  const [tab, setTab] = useState<typeof TABS[number][0]>('learner');
  const [ask, setAsk] = useState('');
  const [trying, setTrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => { let live = true; setCard(undefined); setFailed(false); setTab('learner'); getPublicCard(id).then((c) => { if (live) setCard(c); }, () => { if (live) setFailed(true); }); return () => { live = false; }; }, [id, again]);
  // Signing in from here comes back to this activity in the Resource Hub.
  useEffect(() => {
    if (!card) return;
    const keep = (e: MouseEvent) => { const a = (e.target as Element).closest?.('a'); if (a && (a.getAttribute('href') === '/signin' || a.classList.contains('pub-main-button'))) rememberActivity(card); };
    document.addEventListener('click', keep, true);
    return () => document.removeEventListener('click', keep, true);
  }, [card]);
  const activity = useMemo(() => card?.open ? activityOfCard(card) : null, [card]);
  if (failed) return (
    <PublicLayout title="Resource Hub"><main id="public-main" className="pub-page pa"><div className="pubhub-empty"><h1>We couldn’t load this activity.</h1><p>Check your connection and try again.</p><div className="pub-actions"><button type="button" className="pub-button" onClick={() => setAgain((n) => n + 1)}>Try again</button><Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link></div></div></main></PublicLayout>
  );
  if (card === undefined) return <PublicLayout title="Resource Hub"><main id="public-main" className="pub-page pa"><p role="status">One moment…</p></main></PublicLayout>;
  if (!card) return (
    <PublicLayout><main id="public-main" className="pub-page pa"><div className="pubhub-empty"><h1>We couldn’t find that activity.</h1><p>It may have moved. Look for it in the Resource Hub.</p><Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link></div></main></PublicLayout>
  );
  const has = activity ? { learner: true, ...teacherPagesOf(activity) } : { learner: false, notes: false, answers: false };
  const tabs = TABS.filter(([k]) => k === 'learner' || has[k]);
  const asker = (name: string, label: ReactNode) => (
    <span className="pa-ask-wrap">
      <button type="button" className="pub-secondary pa-ask" aria-expanded={ask === name} aria-controls={'pa-' + name} onClick={() => setAsk(ask === name ? '' : name)}>{label}</button>
      {ask === name && <AccountPanel id={'pa-' + name} onClose={() => setAsk('')} />}
    </span>
  );
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } };
  return (
    <PublicLayout title={card.title} about={card.summary || undefined} found>
      <main id="public-main" className="pub-page pa">
        <Link className="pa-back" to="/resources"><UiIcon name="back" size={16} />Resource Hub</Link>
        <header className="pa-head">
          <h1>{card.title}</h1>
          <p className="nh-meta">{cardMeta(card).join(' · ')}</p>
          <p className="ht-lede">{card.summary}</p>
          {card.open && (
            <div className="pa-actions">
              <button type="button" className="pub-button" onClick={() => setTrying(true)}>Try it as a learner</button>
              {phone ? <button type="button" className="pub-secondary" aria-haspopup="dialog" onClick={() => setAsk('all')}>Print, teach or adapt</button> : <>
                {asker('print', 'Print')}
                {asker('class', 'Use in a class')}
                {asker('adapt', 'Adapt')}
              </>}
              <button type="button" className="pub-secondary" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
              <ShareOut link={window.location.href} title={card.title} className="pub-secondary" />
              <span className="sr-only" role="status">{copied ? 'Link copied' : ''}</span>
            </div>
          )}
        </header>
        {card.open ? (
          <>
            <div className="pa-tabs" role="tablist" aria-label="Pages">
              {tabs.map(([k, label]) => <button key={k} type="button" role="tab" id={'pa-tab-' + k} aria-controls="pa-panel" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}
                onKeyDown={(e) => { const i = tabs.findIndex(([x]) => x === tab), step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (step) { const n = tabs[(i + step + tabs.length) % tabs.length][0]; setTab(n); document.getElementById('pa-tab-' + n)?.focus(); } }}>{label}</button>)}
            </div>
            <div className="pa-pages" role="tabpanel" id="pa-panel" aria-labelledby={'pa-tab-' + tab} tabIndex={0}>
              {activity && (tab === 'learner' ? <Pages activity={activity} collection={collectionFor(card.collectionId)} /> : <TeacherPages activity={activity} collection={collectionFor(card.collectionId)} only={tab} />)}
            </div>
            {ask === 'all' && <PhoneSheet title="Print, teach or adapt" className="pa-sheet" onClose={() => setAsk('')}><p>{open ? 'Make a free account to print, adapt and use this activity in your classes.' : 'Teachers with an account can print, adapt and teach this. Accounts are by invitation for now.'}</p><MainButton /></PhoneSheet>}
            {trying && <LearnerPreview card={card} onClose={() => setTrying(false)} />}
          </>
        ) : (
          <div className="pa-locked">
            <HubPagePreview card={card} big />
            <div className="pa-locked-copy">
              <p>This activity is part of the full Resource Hub. {open ? 'Make a free account to use and keep up to 10 activities.' : 'Teachers with an account can print, adapt and teach it. Accounts are by invitation for now.'}</p>
              <MainButton />
            </div>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
