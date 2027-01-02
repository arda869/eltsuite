import { usePhone } from '../lib/useMedia';
import { searchOpened, useSchwaSearch } from '../schwa/hooks';
import { openSchwa, schwa } from '../schwa/store';
import { useBackCloses } from '../lib/touch';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { newTab, placeOf, type Click } from '../lib/openFile';
import { pathApp } from '../components/routeApp';
import { openPictures } from '../lib/pictures';
import { UiIcon } from '../components/UiIcon';
import { WinCloseIcon } from '../components/Window';
import { AppLogo } from '../components/AppGrid';
import { FileIcon } from '../components/FileIcon';
import { useAuth } from '../lib/auth';
import { indexed, search, tokens, type Group, type Hit } from './engine';
import { commandsHere } from './here';
import { useSearchIndex } from './sources';
import './search.css';

// Search ELT Suite: one box for files, messages, chats, classes, lessons, learners, the Resource
// Hub and apps. Ctrl+K (⌘K on a Mac) opens it anywhere.

/** Schwa has a place on this screen to open from. */
const schwaHere = () => !!(schwa().on && schwa().spot?.isConnected);
const HELP = indexed({ key: 'help', group: 'Help', title: 'Help: ask about ELT Suite', sub: 'Schwa answers questions about how things work', icon: 'help', to: '', keys: 'how do I, question, support, stuck, guide, manual, Schwa', run: () => openSchwa() });
const ORDER: Group[] = ['This lesson', 'Help', 'Apps', 'Files', 'Lessons', 'Class notebooks', 'Classes', 'Learners', 'Colleagues', 'Chats', 'Messages', 'Discussions', 'Resource Hub', 'Settings', 'Admin'];
const FILTERS: { k: Group | 'all'; label: string }[] = [{ k: 'all', label: 'Everything' }, { k: 'Files', label: 'Files' }, { k: 'Messages', label: 'Messages' }, { k: 'Lessons', label: 'Lessons' }, { k: 'Class notebooks', label: 'Class notebooks' }, { k: 'Classes', label: 'Classes' }, { k: 'Learners', label: 'Learners' }, { k: 'Colleagues', label: 'Colleagues' }, { k: 'Resource Hub', label: 'Resource Hub' }, { k: 'Settings', label: 'Settings' }, { k: 'Admin', label: 'Admin' }];
// Learners look in what they have.
const LEARNER_FILTERS: typeof FILTERS = [{ k: 'all', label: 'Everything' }, { k: 'Lessons', label: 'Lessons' }, { k: 'Messages', label: 'Messages' }, { k: 'Class notebooks', label: 'Notebook' }];
// A lesson's icon says how it is taught; screen readers hear it too.
const MODE_SAID: Record<string, string> = { lessonOnline: ', online lesson', lessonDevices: ', face-to-face lesson with devices', lessonF2f: ', face-to-face lesson with printouts', selfPractice: ', self-practice' };
const ICON: Record<string, string> = { collab: 'edit', slides: 'present', cards: 'board', reading: 'notebook', pdf: 'annotate', games: 'quiz', minigames: 'minigames', surveys: 'surveys', recordings: 'mic', lesson: 'task', lessonOnline: 'lessonOnline', lessonDevices: 'lessonDevices', lessonF2f: 'lessonF2f', selfPractice: 'selfPractice', person: 'person', folder: 'folder', settings: 'settings', lock: 'lock', groups: 'groups', message: 'message', discussion: 'message', classes: 'classes', archive: 'archive' };
const APP_KEYS = new Set(['games', 'home', 'classes', 'files', 'lessons', 'resourcehub', 'collab', 'pdf', 'media', 'minigames', 'surveys', 'messages', 'people', 'superadmin', 'orgadmin', 'timetable', 'feedback', 'flashcards']);
const PER_GROUP = 5;
const RECENT: Group[] = ['Files', 'Lessons', 'Chats', 'Class notebooks', 'Discussions'];
// What belongs to the app you are in, so its own things are listed first.
const ICONS_OF: Record<string, string[]> = { collab: ['collab'], pdf: ['pdf'], media: ['recordings', 'video'], minigames: ['minigames'], surveys: ['surveys'], feedback: ['feedback'] };
const GROUPS_OF: Record<string, Group[]> = { lessons: ['Lessons'], classes: ['Classes', 'Lessons', 'Class notebooks', 'Learners'], files: ['Files'], people: ['Chats', 'Messages', 'Colleagues', 'Learners'], messages: ['Chats', 'Messages'], resourcehub: ['Resource Hub'], settings: ['Settings'], superadmin: ['Admin'], orgadmin: ['Admin'] };
const inApp = (k: string | undefined, h: Hit) => !!k && ((h.e.group === 'Files' && !!ICONS_OF[k]?.includes(h.e.icon)) || !!GROUPS_OF[k]?.includes(h.e.group));
// A lesson file is a lesson too, wherever it is kept.
const inFilter = (e: Hit['e'], k: Group | 'all') => e.group === k || (k === 'Messages' && (e.group === 'Chats' || e.group === 'Discussions')) || (k === 'Lessons' && e.file?.kind === 'lesson');
const when = (t?: number) => {
  if (!t) return '';
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
};

function Mark({ text, q }: { text: string; q: string[] }) {
  if (!q.length || !text) return <>{text}</>;
  const re = new RegExp(`(${q.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return <>{text.split(re).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

export function SearchPalette({ onClose, initial = '' }: { onClose: () => void; initial?: string }) {
  const navigate = useNavigate();
  const at = useLocation();
  const app = pathApp(at.pathname);
  const [q, setQ] = useState(initial);
  const [filter, setFilter] = useState<Group | 'all'>('all');
  const [more, setMore] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  const { entries: found, status } = useSearchIndex(true);
  // What the open page can do, as in its menus.
  const [here] = useState(() => commandsHere().map((c, i) => indexed({ key: 'here:' + i, group: 'This lesson', title: c.title, sub: c.sub, keys: c.keys, icon: c.icon, to: '', run: c.run })));
  const entries = useMemo(() => (here.length || schwaHere() ? [...here, ...(schwaHere() ? [HELP] : []), ...found] : found), [here, found]);
  // What Schwa knows: “help” opens it, and words it is sure about (“bigger letters”) lead to its answer, under everything found.
  const dq = useDeferredValue(q), [sure, setSure] = useState('');
  useEffect(() => {
    const words = dq.trim(); let gone = false;
    setSure('');
    if (words.length < 5 || !schwaHere()) return;
    void import('../schwa/match').then(({ match }) => { const m = match(words); if (!gone && m.kind === 'answer' && m.answer) setSure(m.answer.q); }).catch(() => {});
    return () => { gone = true; };
  }, [dq]);
  const { profile } = useAuth(), phone = usePhone();
  const teacher = profile?.role === 'teacher';
  // Admin is there for those who have something in it.
  const admin = useMemo(() => entries.some((e) => e.group === 'Admin'), [entries]);
  const filters = teacher ? FILTERS.filter((f) => f.k !== 'Admin' || admin) : LEARNER_FILTERS;
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  useBackCloses(true, onClose);
  useEffect(() => { setSel(0); setMore(null); }, [dq, filter]);

  const hits = useMemo(() => search(filter === 'all' ? entries : entries.filter((e) => inFilter(e, filter)), dq), [entries, dq, filter]);
  // Before anything is typed: what changed last, of the files, lessons and chats, to go back to.
  const recent = useMemo<Hit[]>(() => (dq.trim() ? [] : entries
    .filter((e) => e.at && RECENT.includes(e.group) && (filter === 'all' || inFilter(e, filter)))
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 8).map((e) => ({ e, score: 0 }))), [entries, dq, filter]);
  const groups = useMemo(() => {
    if (recent.length) return [{ g: 'Recent' as string, all: recent, shown: recent }];
    const by = new Map<Group, Hit[]>();
    // What this app holds comes first, under its name.
    const here = filter === 'all' ? hits.filter((h) => inApp(app.k, h)) : [], mine = new Set(here);
    const first = here.length ? [{ g: `In ${app.name}`, all: here, shown: more === `In ${app.name}` ? here.slice(0, 60) : here.slice(0, PER_GROUP) }] : [];
    const all = sure && filter === 'all' ? [...hits, { e: indexed({ key: 'schwa', group: 'Help', title: sure, sub: 'Schwa has the answer', icon: 'help', to: '', run: () => openSchwa(sure) }), score: -1 }] : hits;
    for (const h of all) { if (mine.has(h)) continue; const g = by.get(h.e.group) ?? []; g.push(h); by.set(h.e.group, g); }
    // The group with the best match goes first; then the usual order.
    return first.concat(ORDER.filter((g) => by.has(g)).map((g) => ({ g, all: by.get(g)! })).sort((a, b) => b.all[0].score - a.all[0].score || ORDER.indexOf(a.g) - ORDER.indexOf(b.g)).map(({ g, all }) => ({ g, all, shown: filter !== 'all' || more === g ? all.slice(0, 60) : all.slice(0, PER_GROUP) })));
  }, [hits, recent, filter, more, sure, app.k, app.name]);
  const flat = groups.flatMap((x) => x.shown);
  const words = tokens(dq);

  useSchwaSearch(dq.trim().length, hits.length, !status);
  const go = (h: Hit, e?: Click) => {
    searchOpened();
    if (h.e.run) { onClose(); return void window.setTimeout(h.e.run, 0); }
    if (h.e.external) { onClose(); return void window.open(h.e.to, '_blank', 'noopener'); }
    const to = h.task ? `${h.e.to}?task=${encodeURIComponent(h.task)}` : h.e.to; // a lesson opens at the task the words are in
    if (newTab(e)) return void window.open(to, '_blank');
    onClose();
    // A picture opens over the page, with the other pictures found either side.
    if (h.e.picture) return void openPictures(flat.flatMap((x) => x.e.picture ?? []), h.e.picture.key);
    // Coming back, with the mark on the file or the browser's Back, finds the search as it was.
    const here = placeOf(at), state = { ...(at.state as object | null), search: q };
    navigate(here.to, { replace: true, state });
    navigate(to, { state: { from: { label: 'Search', to: here.to, state } } });
  };
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(flat.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter' && flat[sel]) { e.preventDefault(); go(flat[sel], { ctrlKey: e.ctrlKey, metaKey: e.metaKey, button: 0 }); }
  };

  let n = -1;
  return createPortal(
    <div className="sp-back" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sp" role="dialog" aria-modal="true" aria-label="Search ELT Suite">
        <div className="sp-top">
          <UiIcon name="search" size={20} />
          <input
            ref={input}
            className="sp-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={key}
            placeholder={teacher ? 'Search files, messages, lessons, learners…' : 'Search lessons and messages…'}
            aria-label="Search ELT Suite"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls="sp-results"
            aria-activedescendant={!phone && flat[sel] ? `sp-${sel}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="sp-esc">Esc</kbd>
          {phone && q && <button type="button" className="icon-btn sp-x" aria-label="Clear the search" onClick={() => { setQ(''); input.current?.focus(); }}><WinCloseIcon /></button>}
          <button type="button" className="sp-cancel" onClick={onClose}>Cancel</button>
        </div>
        <div className="sp-filters" role="group" aria-label="Look in">
          {filters.map((f) => <button key={f.k} type="button" aria-pressed={filter === f.k} onClick={() => { setFilter(f.k); input.current?.focus(); }}>{f.label}</button>)}
        </div>
        <div className="sp-results" id="sp-results" role="region" aria-label="Results" ref={list}>
          {!dq.trim() && !recent.length ? (
            <div className="sp-hint"><p>{status || (filter === 'all' ? 'Type a word or two.' : `Type a word or two to look in ${filters.find((f) => f.k === filter)?.label}.`)}</p></div>
          ) : !flat.length ? (
            <div className="sp-hint"><p>{status ? 'One moment… Nothing yet for “' + dq.trim() + '”.' : `Nothing found for “${dq.trim()}”. Check the spelling, or try fewer words.`}</p></div>
          ) : groups.map(({ g, all, shown }) => (
            <section key={g} className="sp-group" aria-label={g}>
              <h3>{g}{g !== 'Recent' && <span>{all.length > 999 ? '999+' : all.length}</span>}</h3>
              <div role="listbox" aria-label={g}>{shown.map((h) => {
                n += 1;
                const i = n;
                return (
                  <div key={h.e.key} id={`sp-${i}`} role="option" aria-selected={!phone && sel === i} className="sp-row" onMouseMove={() => !phone && sel !== i && setSel(i)} onClick={(e) => go(h, e)} onAuxClick={(e) => e.button === 1 && go(h, e)}>
                    <span className={'sp-ico' + (h.e.file ? ' is-file' : '')} aria-hidden="true" data-icon={h.e.icon}>{h.e.file ? <FileIcon kind={h.e.file.kind} sub={h.e.file.sub} size={24} /> : APP_KEYS.has(h.e.icon) && (h.e.group === 'Apps' || h.e.group === 'Resource Hub') ? <AppLogo k={h.e.icon} size={26} /> : <UiIcon name={h.e.run ? h.e.icon : ICON[h.e.icon] ?? 'archive'} size={16} />}</span>
                    <span className="sp-main">
                      <span className="sp-title"><Mark text={h.e.title} q={words} />{MODE_SAID[h.e.icon] && <span className="sr-only">{MODE_SAID[h.e.icon]}</span>}</span>
                      {h.snippet ? <span className="sp-snip">{h.snippet.before}<mark>{h.snippet.match}</mark>{h.snippet.after}</span> : h.e.sub ? <span className="sp-sub">{h.e.sub}</span> : null}
                      {h.snippet && h.e.sub && <span className="sp-sub">{h.e.sub}</span>}
                    </span>
                    {h.e.at ? <span className="sp-when">{when(h.e.at)}</span> : null}
                  </div>
                );
              })}</div>
              {!!dq.trim() && filter === 'all' && all.length > PER_GROUP && more !== g && <button type="button" className="sp-more" onClick={() => setMore(g)}>Show all {all.length > 60 ? 'the first 60' : all.length} in {g}</button>}
            </section>
          ))}
        </div>
        <div className="sp-foot"><span aria-live="polite">{status || (dq.trim() ? `${hits.length} found` : '')}</span><span className="sp-tips"><kbd>↑</kbd><kbd>↓</kbd> to move <kbd>Enter</kbd> to open</span></div>
      </div>
    </div>,
    document.body,
  );
}
