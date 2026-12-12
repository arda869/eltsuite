import { HubSheet } from '../resourceHub/HubSheet';
import { collectionFor } from '../resourceHub/catalog';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import { Select } from '../components/Select';
import { TaskRenderer } from '../components/TaskRenderer';
import { InstrView } from '../editor/InstrEditor';
import { AFTER_SIGN_IN } from '../lib/afterSignIn';
import { HUB_COLLECTIONS } from '../resourceHub/catalog';
import { RichContent } from '../resourceHub/RichContent';
import { ResourceLivePreview } from '../resourceHub/ResourceLivePreview';
import type { HubEditorSection, HubResourceDraft } from '../resourceHub/hubEditorData';
import { getPublicCard, subscribePublicShelf, type PublicHubCard } from '../resourceHub/hubPublicShelf';
import { LEVELS, levelsIn, matchesHub, type HubFilterValues } from '../resourceHub/hubSearch';
import { MainButton, PublicLayout } from './PublicSite';
import '../resourceHub/hub.css';
import './home-top.css';
import './home-rest.css';
import './public-hub.css';

// ------------------------------------------------------------------ shared bits

export const cardMeta = (c: PublicHubCard) => [c.level, c.aim || c.focus, `${c.minutes} minutes`, c.interaction].filter(Boolean);

// Gaps show as the line a learner writes on; the rest is the page's own text.
const lined = (node: JSONContent): JSONContent => node.type === 'gap' ? { type: 'text', text: '__________' } : node.content ? { ...node, content: node.content.map(lined) } : node;

/** A small, readable picture of the first learner page: its title, instruction and text. */
export function HubPagePreview({ card, big = false }: { card: PublicHubCard; big?: boolean }) {
  const page = card.preview;
  return (
    <span className={'ph-page' + (big ? ' big' : '')} aria-hidden={big ? undefined : true}>
      <span className="ph-sheet">
        <span className="ph-sheet-head">{card.title}</span>
        {page && <>
          <strong className="ph-sheet-title">{page.title}</strong>
          {page.instructions && <em className="ph-sheet-instr">{page.instructions}</em>}
          <RichContent content={lined(page.content as JSONContent)} />
        </>}
      </span>
    </span>
  );
}

const sample = (title: string, lines: string[]): HubEditorSection => ({ id: title, title, audience: 'learner', kind: 'task', instructions: 'Read the task and answer.', content: { type: 'doc', content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) } });
// Shown only in development, until real activities are ticked (spec F: marked placeholders).
export const PLACEHOLDER_CARDS: PublicHubCard[] = [1, 2, 3, 4].map((n) => ({
  id: 'placeholder-' + n, resourceType: 'activity', collectionId: 'otp', number: String(n), title: 'Activity title', summary: 'A one-sentence summary of the activity.', focus: 'Language aim',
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
  level: { label: 'Level', any: 'All levels', options: [...LEVELS] },
  aim: { label: 'Language focus or skill', any: 'Any focus or skill', options: ['Speaking', 'Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Pronunciation'] },
  time: { label: 'Time', any: 'Any length', options: ['10 minutes or less', '20 minutes or less', '30 minutes or less', '45 minutes or less', '60 minutes or less'] },
  interaction: { label: 'Interaction', any: 'Any interaction', options: ['Pairs', 'Small groups', 'Whole class', 'Teams'] },
  prep: { label: 'Preparation', any: 'Any preparation', options: ['No prep', 'Print', 'Print and cut'] },
  kind: { label: 'Activity or lesson', any: 'Activities and lessons', options: ['Activities', 'Lessons'] },
};
const chipText = (k: Key, v: string | boolean) => k === 'online' ? 'Works online' : k === 'kind' ? String(v) : `${CHOICES[k].label}: ${v}`;

function FilterSelect({ k, value, set }: { k: Exclude<Key, 'online'>; value: string; set: (k: Key, v: string) => void }) {
  const c = CHOICES[k];
  return <div className="rh-filter"><Select value={value || '*'} options={[{ v: '*', label: c.any }, ...c.options.map((o) => ({ v: o, label: o }))]} onChange={(v) => set(k, v === '*' ? '' : v)} label={c.label} className={value ? 'rh-select-filter active' : 'rh-select-filter'} search={false} /></div>;
}

function ResultCard({ card, placeholder }: { card: PublicHubCard; placeholder: boolean }) {
  return (
    <li>
      <Link className={'ph-card' + (card.open ? ' open' : '')} to={placeholder ? '/resources' : `/resources/${card.id}`}>
        {placeholder && <span className="nh-placeholder">Placeholder</span>}
        <HubPagePreview card={card} />
        <span className="ph-card-copy">
          <strong>{card.title}</strong>
          <span className="nh-meta">{[...cardMeta(card), card.prep].join(' · ')}</span>
          {(card.mode === 'Face-to-face and online' || card.mode === 'Online only') && <span className="ph-online">Works online</span>}
          <span className={'ph-access' + (card.open ? ' open' : '')}>{card.open ? 'Open to preview' : 'With an account'}</span>
        </span>
      </Link>
    </li>
  );
}

export function PublicResourcesPage() {
  const { cards, placeholder, failed } = useShelf();
  const [query, setQuery] = useState('');
  const [f, setF] = useState<HubFilterValues>(ANY);
  const [order, setOrder] = useState<Key[]>([]);
  const [more, setMore] = useState(false);
  const set = (k: Key, v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setOrder((o) => [...o.filter((x) => x !== k), ...(v ? [k] : [])]); };
  const applied = order.filter((k) => f[k]);
  const typedLevels = levelsIn(query);
  const results = useMemo(() => (cards ?? []).filter((c) => matchesHub(c, query, f)).sort((a, b) => Number(b.open) - Number(a.open) || b.publishedAt - a.publishedAt), [cards, query, f]);
  const last = applied[applied.length - 1];
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page ph">
        <header className="ph-intro">
          <h1>Resource Hub</h1>
          <p className="ht-lede">Ready activities for English teachers, written to be adapted. Look through some of them now. Make an account to use the full collection.</p>
        </header>
        <section className="ph-find" aria-label="Search and filters">
          <div className="rh-search" role="search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M21 21l-4.3-4.3m1.8-5.7a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" /></svg>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an activity, for example “present perfect for experience”" aria-label="Search activities" />
          </div>
          <div className="rh-filter-row">
            <FilterSelect k="level" value={f.level} set={set} />
            <FilterSelect k="aim" value={f.aim} set={set} />
            <FilterSelect k="time" value={f.time} set={set} />
            <button type="button" className={f.online ? 'rh-quick-chip on' : 'rh-quick-chip'} aria-pressed={f.online} onClick={() => set('online', !f.online)}>Works online</button>
            <button type="button" className="rh-quick-chip ph-more" aria-expanded={more} aria-controls="ph-more" onClick={() => setMore(!more)}>
              More filters
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ws-chev"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          </div>
          {more && <div className="rh-filter-row" id="ph-more"><FilterSelect k="interaction" value={f.interaction} set={set} /><FilterSelect k="prep" value={f.prep} set={set} /><FilterSelect k="kind" value={f.kind} set={set} /></div>}
          <div className="ph-status">
            <span role="status">{cards === null ? 'One moment…' : results.length === 1 ? '1 activity' : `${results.length} activities`}{typedLevels.length > 0 && cards !== null ? ` at ${typedLevels.join(' or ')}` : ''}</span>
            {applied.length > 0 && <ul className="ph-chips" aria-label="Filters">
              {applied.map((k) => <li key={k}><button type="button" className="ph-chip" onClick={() => set(k, k === 'online' ? false : '')} aria-label={`Remove ${chipText(k, f[k])}`}>{chipText(k, f[k])}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></li>)}
            </ul>}
          </div>
        </section>
        {failed && <p className="ph-note" role="status">We couldn’t load the activities just now. Check your connection and try again.</p>}
        {cards !== null && (results.length ? <ul className="ph-results">{results.map((c) => <ResultCard key={c.id} card={c} placeholder={placeholder} />)}</ul> : cards.length ? (
          <div className="ph-empty">
            <p>No activities match all your filters. Try removing one.</p>
            {last && <button type="button" className="pub-secondary" onClick={() => set(last, last === 'online' ? false : '')}>Remove “{chipText(last, f[last])}”</button>}
          </div>
        ) : !failed && <div className="ph-empty"><p>No activities here yet. They’ll appear here as we add them.</p></div>)}
      </main>
    </PublicLayout>
  );
}

// ------------------------------------------------------------------ 2.13 and 2.14 an activity's page

function AccountPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node) && !(e.target as Element).closest?.('.pa-ask')) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  return (
    <div className="pa-panel" id={id} ref={box} tabIndex={-1} role="region" aria-label="Make a free account">
      <p>Make a free account to print, adapt and use this activity in your classes.</p>
      <MainButton />
    </div>
  );
}

function LearnerPreview({ card, onClose }: { card: PublicHubCard; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [onClose]);
  const sections = card.sections ?? [];
  const draft = { ...card, sections, energy: 2, state: 'draft', revision: 0, publishedRevision: null, authorUid: '', updatedAt: 0 } as unknown as HubResourceDraft;
  const first = sections.find((s) => s.audience === 'learner');
  return (
    <div className="pa-preview" role="dialog" aria-modal="true" aria-labelledby="pa-preview-title">
      <header>
        <div><span className="ht-label">As a learner</span><h2 id="pa-preview-title">{card.title}</h2></div>
        <p className="pa-preview-note">This is a preview. Nothing is saved. No answers are stored.</p>
        <button ref={close} type="button" className="pub-secondary" onClick={onClose}>Close the preview</button>
      </header>
      <div className="pa-preview-body"><ResourceLivePreview draft={draft} activeSectionId={first?.id ?? ''} collection={HUB_COLLECTIONS.find((c) => c.id === card.collectionId)} classLayout fixedView="learner" /></div>
    </div>
  );
}

function Section({ s, answers }: { s: HubEditorSection; answers?: boolean }) {
  return (
    <article className="pa-section">
      <h3>{s.title}{s.versionLabel ? ` · ${s.versionLabel}` : ''}</h3>
      {(s.instrDoc || s.instructions) && <InstrView doc={s.instrDoc ?? null} text={s.instructions} />}
      {s.audience === 'learner' ? <TaskRenderer content={s.content as JSONContent} responses={{}} onChange={() => {}} disabled hideAnswers={!answers} /> : <RichContent content={s.content as JSONContent} />}
    </article>
  );
}

const TABS = [['learner', 'Learner pages'], ['notes', 'Teacher notes'], ['key', 'Answer key']] as const;

export function PublicActivityPage() {
  const { id = '' } = useParams();
  const [card, setCard] = useState<PublicHubCard | null | undefined>(undefined);
  const [tab, setTab] = useState<typeof TABS[number][0]>('learner');
  const [ask, setAsk] = useState('');
  const [trying, setTrying] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { let live = true; setCard(undefined); getPublicCard(id).then((c) => { if (live) setCard(c); }, () => { if (live) setCard(null); }); return () => { live = false; }; }, [id]);
  // Signing in from here comes back to this activity in the Resource Hub.
  useEffect(() => {
    if (!card) return;
    const keep = (e: MouseEvent) => { const a = (e.target as Element).closest?.('a'); if (a && (a.getAttribute('href') === '/signin' || a.classList.contains('pub-main-button'))) rememberActivity(card); };
    document.addEventListener('click', keep, true);
    return () => document.removeEventListener('click', keep, true);
  }, [card]);
  if (card === undefined) return <PublicLayout><main id="public-main" className="pub-page pa"><p role="status">One moment…</p></main></PublicLayout>;
  if (!card) return (
    <PublicLayout><main id="public-main" className="pub-page pa"><div className="ph-empty"><h1>We couldn’t find that activity.</h1><p>It may have moved. Look for it in the Resource Hub.</p><Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link></div></main></PublicLayout>
  );
  const sections = card.sections ?? [];
  const shown: Record<typeof TABS[number][0], HubEditorSection[]> = {
    learner: sections.filter((s) => s.audience === 'learner'),
    notes: sections.filter((s) => s.audience === 'teacher' && s.kind !== 'answer-key'),
    key: sections.filter((s) => s.kind === 'answer-key'),
  };
  const asker = (name: string, label: ReactNode) => (
    <span className="pa-ask-wrap">
      <button type="button" className="pub-secondary pa-ask" aria-expanded={ask === name} aria-controls={'pa-' + name} onClick={() => setAsk(ask === name ? '' : name)}>{label}</button>
      {ask === name && <AccountPanel id={'pa-' + name} onClose={() => setAsk('')} />}
    </span>
  );
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } };
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pa">
        <Link className="pa-back" to="/resources">Resource Hub</Link>
        <header className="pa-head">
          <h1>{card.title}</h1>
          <p className="nh-meta">{cardMeta(card).join(' · ')}</p>
          <p className="ht-lede">{card.summary}</p>
          {card.open && (
            <div className="pa-actions">
              <button type="button" className="pub-button" onClick={() => setTrying(true)}>Try it as a learner</button>
              {asker('print', 'Print')}
              {asker('class', 'Use in a class')}
              {asker('adapt', 'Adapt')}
              <button type="button" className="pub-secondary" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
              <span className="sr-only" role="status">{copied ? 'Link copied' : ''}</span>
            </div>
          )}
        </header>
        {card.open ? (
          <>
            <div className="pa-tabs" role="tablist" aria-label="Pages">
              {TABS.map(([k, label]) => <button key={k} type="button" role="tab" id={'pa-tab-' + k} aria-controls="pa-panel" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}
                onKeyDown={(e) => { const i = TABS.findIndex(([x]) => x === tab), step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (step) { const n = TABS[(i + step + TABS.length) % TABS.length][0]; setTab(n); document.getElementById('pa-tab-' + n)?.focus(); } }}>{label}</button>)}
            </div>
            <div className="pa-pages" role="tabpanel" id="pa-panel" aria-labelledby={'pa-tab-' + tab} tabIndex={0}>
              {tab === 'learner' && shown.learner.length ? <HubSheet title={card.title} level={card.level} lessonStyle={card.lessonStyle} sections={shown.learner} collection={collectionFor(card.collectionId)} zoom="width" /> : shown[tab].length ? shown[tab].map((s) => <Section key={s.id} s={s} answers={tab === 'key'} />) : <p className="ph-note">{tab === 'key' ? 'There’s no answer key for this activity.' : tab === 'notes' ? 'There are no teacher notes for this activity.' : 'There are no learner pages in this activity.'}</p>}
            </div>
            {trying && <LearnerPreview card={card} onClose={() => setTrying(false)} />}
          </>
        ) : (
          <div className="pa-locked">
            <HubPagePreview card={card} big />
            <div className="pa-locked-copy">
              <p>This activity is part of the full Resource Hub. Make a free account to use up to 10 activities, and keep them.</p>
              <MainButton />
            </div>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
