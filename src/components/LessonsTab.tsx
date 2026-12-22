import { HOW_LEARNERS_JOIN } from '../lib/joining';
import { UiIcon } from './UiIcon';
import { modeOfItem } from '../lib/lessonMode';
import { switchLessonMode } from '../lib/lessonModeSwitch';
import { LessonModeIcon, LessonModeSwitch } from './LessonModeSwitch';
import { NSelect } from './Select';
import { DeckSetup } from '../flash/DeckPlayer';
import { DEFAULT_USE, type Deck, type DeckUse } from '../flash/deck';
import { ask, tell } from '../lib/ask';
import { ShareDialog } from './ShareDialog';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CopyDialog } from './CopyDialog';
import { RecapDialog } from './Recap';
import { copyLesson } from '../lib/copy';
import { addItem, addTopic, deleteItem, deleteTopic, renameTopic, updateItem, updateTopic, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { Chevron } from './Chevron';
import type { Learner } from '../lib/learners';
import { tr } from '../lib/terms';
import { useAuth } from '../lib/auth';
import { itemProgress, useClassAnswers } from '../lib/reports';
import { isOnline, usePresence, type Presence } from '../lib/presence';
import { classNeeds, itemNeeds } from '../lib/needs';
import { useWaitingInStep } from '../lib/waitingSync';
import type { AnswerDoc } from '../lib/tasks';

// The kind of each item, shown as an icon tile and named in the line under its title.
const KIND_LABEL: Record<Item['type'], string> = { lesson: 'Lesson', homework: 'Homework', exam: 'Exam', practice: 'Practice', flashcards: 'Flashcards' };
const KIND_ICON: Record<Item['type'], string> = { lesson: 'board', homework: 'notebook', exam: 'check', practice: 'task', flashcards: 'bank' };
const ITEM_KINDS = ['lesson', 'homework', 'exam', 'practice'] as const;
type RowData = { answers: AnswerDoc[]; byLearner: Map<string, AnswerDoc[]>; learnerIds: string[]; online: Presence[] };

const EYE = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EYE_OFF = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M17.9 17.9A10.5 10.5 0 0 1 12 19C5 19 1 12 1 12a19 19 0 0 1 5.1-5.9M9.9 5.2A9.7 9.7 0 0 1 12 5c7 0 11 7 11 7a19 19 0 0 1-2.2 3.2M1 1l22 22" />
  </svg>
);

const ic = (d: React.ReactNode) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const LOCK = ic(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>);
const UNLOCK = ic(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>);

function InlineAdd({ placeholder, label, onAdd }: { placeholder: string; label: string; onAdd: (v: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !v.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onAdd(v.trim());
      setV('');
      setOpen(false);
    } catch {
      setError('We couldn’t add the topic. Check your connection and try again. Your title is still here.');
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <button type="button" className="btn link small add-link" onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  return (
    <form className="inline-add" onSubmit={submit}>
      <input aria-label={placeholder}
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        onKeyDown={(e) => e.key === 'Escape' && !busy && setOpen(false)}
      />
      <button className="btn primary small-btn" disabled={busy || !v.trim()}>
        Add
      </button>
      <button type="button" className="btn small-btn" disabled={busy} onClick={() => setOpen(false)}>
        Cancel
      </button>
      {error && <span className="error" role="alert">{error}</span>}
    </form>
  );
}

const KINDS: { type: Item['type']; label: string; about: string }[] = [
  { type: 'lesson', label: 'Lesson', about: 'Taught live; learners follow you' },
  { type: 'homework', label: 'Homework', about: 'Self-paced, with a due date' },
  { type: 'exam', label: 'Exam', about: 'Start button, timer, results you release' },
  { type: 'practice', label: 'Practice', about: 'Always open, try again as often as they like' },
  { type: 'flashcards', label: 'Flashcards', about: 'One of your sets, studied the ways you choose' },
];

// "+ Add": choose what to add, give it a title (and a due date for homework and exams).
type AddExtra = Partial<Pick<Item, 'deck' | 'deckUse'>>;
function AddItem({ onAdd, first }: { /** The class has nothing in it yet: the main button on the page. */ first?: boolean; onAdd: (title: string, type: Item['type'], due: number | null, extra?: AddExtra) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Item['type']>('lesson');
  const [title, setTitle] = useState('');
  const [deck, setDeck] = useState<Deck | null>(null);
  const [deckUse, setDeckUse] = useState<DeckUse>(DEFAULT_USE);
  const dated = type === 'homework' || type === 'exam' || type === 'flashcards';
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = KINDS.find((k) => k.type === type)!.label;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !title.trim() || (type === 'flashcards' && !deck)) return;
    setBusy(true);
    setError('');
    try {
      await onAdd(title.trim(), type, due && dated ? new Date(due).getTime() : null, type === 'flashcards' && deck ? { deck, deckUse } : {});
      setTitle('');
      setDue('');
      setDeck(null);
      setDeckUse(DEFAULT_USE);
      setOpen(false);
    } catch {
      setError('We couldn’t add this item. Check your connection and try again. Your details are still here.');
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      first ? <button type="button" className="btn primary" onClick={() => setOpen(true)}>Make a lesson</button> :
      <button type="button" className="btn link small add-link" onClick={() => setOpen(true)}>
        + Add lesson, homework, exam, practice or flashcards
      </button>
    );
  return (
    <form className="add-item" onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && !busy && setOpen(false)}>
      <div className="add-kinds" role="radiogroup" aria-label="What to add">
        {KINDS.map((k) => (
          <button key={k.type} type="button" role="radio" aria-checked={type === k.type} className={'add-kind' + (type === k.type ? ' on' : '')} onClick={() => setType(k.type)}>
            <span className="add-kind-name">{k.label}</span>
            <span className="hint">{k.about}</span>
          </button>
        ))}
      </div>
      {type === 'flashcards' && <DeckSetup deck={deck} use={deckUse} onDeck={(d) => (setDeck(d), !title.trim() && setTitle(d.title))} onUse={setDeckUse} />}
      <span className="add-row">
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${label} title`} maxLength={120} aria-label="Title" />
        {dated && (
          <label className="item-due">
            <span className="hint">Due</span>
            <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        )}
        <button className="btn primary small-btn" disabled={busy || !title.trim() || (type === 'flashcards' && !deck)}>
          Add {label.toLowerCase()}
        </button>
        <button type="button" className="btn small-btn" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </span>
      {error && <span className="error" role="alert">{error}</span>}
    </form>
  );
}

function TopicTitle({ c, t }: { c: ClassDoc; t: Topic }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(t.name);
  if (!editing)
    return (
      <button type="button" className="topic-name" onClick={() => setEditing(true)} title="Rename topic">
        {t.name}
      </button>
    );
  const save = async () => {
    setEditing(false);
    if (v.trim() && v.trim() !== t.name) await renameTopic(c.id, t.id, v.trim());
    else setV(t.name);
  };
  return (
    <input
      className="topic-input"
      autoFocus
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') save();
        if (e.key === 'Escape') {
          setV(t.name);
          setEditing(false);
        }
      }}
      aria-label="Topic name"
    />
  );
}

const MORE = ic(<><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></>);
const CAL = ic(<><rect x="4" y="5.5" width="16" height="14" rx="2" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /></>);

// When a lesson happens, or when homework or an exam is due: a small chip, or a calendar icon when not set.
function WhenChip({ item, open, onToggle }: { item: Item; open: boolean; onToggle: () => void }) {
  if (item.type === 'practice') return null;
  const at = item.type === 'lesson' ? item.schedule?.at : item.due;
  const label = item.type === 'lesson' ? 'When' : 'Due';
  if (!at)
    return (
      <button type="button" className={'icon-btn' + (open ? ' on' : '')} aria-label={item.type === 'lesson' ? 'Set when it happens' : 'Set a due date'} data-tip={item.type === 'lesson' ? 'Set when it happens' : 'Set a due date'} onClick={onToggle}>
        {CAL}
      </button>
    );
  const d = new Date(at);
  const late = item.type !== 'lesson' && at < Date.now();
  return (
    <button type="button" className={'when-chip' + (open ? ' on' : '') + (late ? ' past' : '')} onClick={onToggle} data-tip="Change the date">
      {CAL}
      <span>
        {label} {d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
      </span>
    </button>
  );
}

function ItemRow({ c, item, list, topics, onResults, data }: { c: ClassDoc; item: Item; list: Item[]; topics: Topic[]; onResults?: (item: Item) => void; data: RowData }) {
  const [copying, setCopying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [recap, setRecap] = useState(false);
  const i = list.findIndex((x) => x.id === item.id);
  // Move up or down within its topic by swapping order with the neighbour.
  const move = async (d: number) => {
    const other = list[i + d];
    if (!other) return;
    await Promise.all([updateItem(c.id, item.id, { order: other.order }), updateItem(c.id, other.id, { order: item.order === other.order ? item.order + d : item.order })]);
  };
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('mousedown', close), document.removeEventListener('keydown', esc));
  }, [menu]);
  const copyAs = async (type: Exclude<Item['type'], 'flashcards'> | undefined, title: string, done: string) => {
    setBusy(true);
    try {
      await copyLesson(c.id, item.id, c.id, { title, type });
      setMsg(`${done}. The copy is hidden until you show it.`);
    } catch {
      setMsg('The copy could not be completed. Your original lesson is unchanged. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  // What the learners have done, what waits for marking and who has it open now.
  const need = itemNeeds(data.answers, item);
  const progress = item.type === 'flashcards' ? null : itemProgress(item, data.byLearner, data.learnerIds);
  const here = data.online.filter((p) => p.itemId === item.id);
  const open = `/class/${c.id}/lesson/${item.id}`;
  const showProgress = !!progress && progress.of > 0 && (progress.done + progress.started > 0 || (!item.hidden && item.type !== 'lesson'));
  return (
    <li id={'item-' + item.id} className={'item' + (item.hidden ? ' is-hidden' : '')} data-type={item.type}>
      {sharing && <ShareDialog what={{ kind: 'lesson', title: item.title, src: { classId: c.id, itemId: item.id }, item: Object.fromEntries(Object.entries(item).filter(([k, v]) => v !== undefined && !['id', 'createdAt', 'updatedAt', 'teachingAt'].includes(k))) }} onClose={() => setSharing(false)} />}
      {copying && <CopyDialog kind="lesson" fromClass={c.id} itemId={item.id} title={item.title} onClose={() => setCopying(false)} onDone={setMsg} />}
      <span className="kind-tile" data-type={item.type} aria-hidden="true"><UiIcon name={KIND_ICON[item.type]} size={16} /></span>
      <span className="item-main">
        <Link to={open} className="title">
          {modeOfItem(item) && <LessonModeIcon mode={modeOfItem(item)!} />}
          {item.title}
        </Link>
        <span className="item-sub">
          <span className="item-kind">{KIND_LABEL[item.type]}</span>
          {item.type === 'flashcards' ? ` · ${item.deck?.cards.length ?? 0} ${item.deck?.cards.length === 1 ? 'card' : 'cards'}`
            : (item.taskCount ?? 0) > 0 ? ` · ${item.taskCount} ${item.taskCount === 1 ? 'task' : 'tasks'}` : ' · no tasks yet'}
        </span>
      </span>
      <span className="item-move">
        <button type="button" className="icon-btn" aria-label="Move up" title="Move up" disabled={i <= 0} onClick={() => move(-1)}>
          ↑
        </button>
        <button type="button" className="icon-btn" aria-label="Move down" title="Move down" disabled={i < 0 || i >= list.length - 1} onClick={() => move(1)}>
          ↓
        </button>
        <NSelect className="move-topic" value={item.topicId ?? ''} aria-label="Move to topic" title="Move to topic" onChange={(e) => updateItem(c.id, item.id, { topicId: e.target.value || null, order: Date.now() % 100000 })}>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="">Not in a topic</option>
        </NSelect>
      </span>
      {/* After the move buttons (which only show on hover and vary in width), so the state sits
          next to the row's own buttons on every row, whatever its topic. */}
      <span className="item-state">
        {need.mark > 0 && <Link className="state-chip wait" data-need="mark" to={open + (need.taskId ? `?task=${encodeURIComponent(need.taskId)}` : '')}>{need.mark} to mark</Link>}
        {need.corrections > 0 && <Link className="state-chip wait" data-need="corrections" to={open + (need.taskId ? `?task=${encodeURIComponent(need.taskId)}` : '')}>{need.corrections} {need.corrections === 1 ? 'correction' : 'corrections'}</Link>}
        {here.length > 0 && (
          <span className="item-here" data-tip={here.map((p) => p.name).join(', ')}>
            <span className="online-dot" aria-hidden="true" />{here.length} here now
            <span className="sr-only">: {here.map((p) => p.name).join(', ')}</span>
          </span>
        )}
        {showProgress && progress && (
          <span className="item-progress" role="img" aria-label={`Done by ${progress.done} of ${progress.of} ${progress.of === 1 ? 'learner' : 'learners'}`}>
            <span className="item-bar" aria-hidden="true"><i style={{ width: `${Math.round((progress.done / progress.of) * 100)}%` }} /></span>
            <span aria-hidden="true">Done {progress.done} of {progress.of}</span>
          </span>
        )}
      </span>
      <span className="status">{msg || [item.hidden ? 'Hidden from learners' : '', item.locked ? 'Locked' : ''].filter(Boolean).join(' · ')}</span>
      <WhenChip item={item} open={scheduling} onToggle={() => setScheduling((v) => !v)} />
      <button
        type="button"
        className={'icon-btn' + (item.locked ? ' on' : '')}
        aria-label={item.locked ? 'Unlock' : 'Lock'}
        data-tip={item.locked ? 'Unlock' : 'Lock · learners see it but can’t open it'}
        onClick={() => updateItem(c.id, item.id, { locked: !item.locked })}
      >
        {item.locked ? LOCK : UNLOCK}
      </button>
      <button
        type="button"
        className={'icon-btn' + (item.hidden ? ' on' : '')}
        aria-label={item.hidden ? 'Show to learners' : 'Hide from learners'}
        data-tip={item.hidden ? 'Show to learners' : 'Hide from learners'}
        onClick={() => updateItem(c.id, item.id, { hidden: !item.hidden })}
      >
        {item.hidden ? EYE_OFF : EYE}
      </button>
      <span className="menu-anchor" ref={menuRef}>
        <button type="button" className={'icon-btn' + (menu ? ' on' : '')} aria-label="More" data-tip="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          {MORE}
        </button>
        {menu && (
          <div className="menu item-menu" role="menu">
            {item.type !== 'flashcards' && (
              <>
                <span className="menu-label" role="presentation">Kind</span>
                {ITEM_KINDS.map((t) => (
                  <button key={t} role="menuitemradio" aria-checked={item.type === t} className={'kind-choice' + (item.type === t ? ' on' : '')} onClick={() => (setMenu(false), item.type !== t && void updateItem(c.id, item.id, { type: t }))}>
                    <span className="kind-tile small" data-type={t} aria-hidden="true"><UiIcon name={KIND_ICON[t]} size={14} /></span>
                    {KIND_LABEL[t]}
                  </button>
                ))}
                <span className="menu-sep" aria-hidden="true" />
              </>
            )}
            {item.type === 'flashcards' ? null : item.type === 'lesson' ? (
              <button role="menuitem" onClick={() => (setMenu(false), setRecap(true))}>
                Lesson recap…
              </button>
            ) : (
              <button role="menuitem" onClick={() => (setMenu(false), onResults?.(item))}>
                Results
              </button>
            )}
            {item.type !== 'flashcards' && <span className="menu-sep" aria-hidden="true" />}
            <button role="menuitem" disabled={busy} onClick={() => (setMenu(false), copyAs(item.type === 'flashcards' ? undefined : item.type, `${item.title} (copy)`, 'Duplicated'))}>
              Duplicate
            </button>
            {(['lesson', 'homework', 'exam', 'practice'] as const)
              .filter((t) => t !== item.type && item.type !== 'flashcards')
              .map((t) => (
                <button key={t} role="menuitem" disabled={busy} onClick={() => (setMenu(false), copyAs(t, item.title, `Copied as ${t}`))}>
                  Copy as {t}
                </button>
              ))}
            <button role="menuitem" onClick={() => (setMenu(false), setCopying(true))}>
              Copy to another class…
            </button>
            <button role="menuitem" onClick={() => (setMenu(false), setSharing(true))}>
              Share with colleagues…
            </button>
            <span className="menu-sep" aria-hidden="true" />
            <button role="menuitem" className="danger-item" onClick={() => (setMenu(false), void ask(`Delete “${item.title}”? Its tasks and your learners’ answers to it go too. You can’t undo this.`, { ok: 'Delete lesson' }).then((ok) => { if (ok) deleteItem(c.id, item.id); }))}>
              Delete
            </button>
          </div>
        )}
      </span>
      {scheduling && item.type !== 'practice' && (
        <span className="item-extra">
          <label className="item-due">
            <span className="hint">{item.type === 'lesson' ? 'When' : 'Due'}</span>
            <input
              type="datetime-local"
              autoFocus
              value={item.type === 'lesson' ? (item.schedule?.at ? toLocal(item.schedule.at) : '') : item.due ? toLocal(item.due) : ''}
              onChange={(e) => {
                const at = e.target.value ? new Date(e.target.value).getTime() : null;
                if (item.type === 'lesson') updateItem(c.id, item.id, { schedule: at ? { at, ...(item.schedule?.url ? { url: item.schedule.url } : {}) } : null });
                else updateItem(c.id, item.id, { due: at });
              }}
            />
          </label>
          {item.type === 'lesson' && (
            <span className="item-mode">
              <LessonModeSwitch mode={modeOfItem(item)!} onSwitch={(to) => void switchLessonMode({ classId: c.id, itemId: item.id }, modeOfItem(item)!, to).catch(() => tell('We couldn’t switch the lesson just now. Check your connection and try again. Nothing in it has changed.'))} />
            </span>
          )}
          {item.type === 'lesson' && item.schedule?.at && (
            <input
              className="item-link"
              type="url"
              placeholder={c.meeting?.url ? 'Video link (uses the class link if empty)' : 'Video link, for example Zoom or Meet'}
              aria-label="Video link for this lesson"
              defaultValue={item.schedule.url ?? ''}
              onBlur={(e) => {
                const url = e.target.value.trim();
                if (url && !/^https:\/\//i.test(url)) return;
                if ((item.schedule?.url ?? '') !== url) updateItem(c.id, item.id, { schedule: { at: item.schedule!.at, ...(url ? { url } : {}) } });
              }}
            />
          )}
          <button type="button" className="btn small" onClick={() => setScheduling(false)}>
            Done
          </button>
        </span>
      )}
      {recap && <RecapDialog c={c} item={item} items={list} onClose={() => setRecap(false)} />}
    </li>
  );
}

const toLocal = (ms: number) => { const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

export function LessonsTab({ c, topics, items, learners, onTab, onResults }: { c: ClassDoc; topics: Topic[]; items: Item[]; learners?: Learner[]; onTab?: (tab: 'learners' | 'reports' | 'discussion', add?: boolean) => void; onResults?: (item: Item) => void }) {
  const sortedTopics = [...topics].sort((a, b) => a.order - b.order);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('ll.folded.' + c.id) ?? '[]'));
    } catch {
      return new Set();
    }
  });
  const toggleFold = (id: string) =>
    setCollapsed((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      try {
        localStorage.setItem('ll.folded.' + c.id, JSON.stringify([...n]));
      } catch {
        /* ignore */
      }
      return n;
    });
  const moveTopic = async (t: Topic, d: number) => {
    const j = sortedTopics.findIndex((x) => x.id === t.id) + d;
    const other = sortedTopics[j];
    if (!other) return;
    await Promise.all([updateTopic(c.id, t.id, { order: other.order }), updateTopic(c.id, other.id, { order: t.order === other.order ? t.order + d : t.order })]);
  };
  const byTopic = (id: string | null) => items.filter((i) => (i.topicId ?? null) === id).sort((a, b) => a.order - b.order);
  const unsorted = items.filter((i) => !i.topicId || !topics.some((t) => t.id === i.topicId)).sort((a, b) => a.order - b.order);
  const nextOrder = (list: { order: number }[]) => (list.length ? Math.max(...list.map((x) => x.order)) + 1 : 0);
  // A new lesson opens straight away, ready to write; the rest stay in the list, where their settings are.
  const navigate = useNavigate();
  const add = (topicId: string | null, list: Item[]) => async (title: string, type: Item['type'], due: number | null, extra?: AddExtra) => {
    const id = await addItem(c.id, topicId, title, nextOrder(list), type, due, extra);
    if (type === 'lesson') navigate(`/class/${c.id}/lesson/${id}`);
  };
  // Learners' answers and who is here now, for each row and the side panel.
  const { user } = useAuth();
  const answers = useClassAnswers(c.id);
  const presence = usePresence(c.id);
  const teaches = !!user && (c.teacherId === user.uid || c.coTeachers?.[user.uid]?.role === 'co');
  useWaitingInStep(c.id, answers, items, teaches);
  const work = useMemo(() => {
    const byLearner = new Map<string, AnswerDoc[]>();
    for (const a of answers) byLearner.set(a.learnerId, [...(byLearner.get(a.learnerId) ?? []), a]);
    return { answers, byLearner, learnerIds: (learners ?? []).map((l) => l.id) };
  }, [answers, learners]);
  // Who is online is worked out on every render: usePresence redraws every 20 seconds, so a
  // learner who has gone (no heartbeat, no new snapshot) drops off without a reload.
  const online = presence.filter(isOnline);
  const onlineKey = online.map((p) => `${p.id}:${p.itemId}`).join(',');
  const data = useMemo<RowData>(() => ({ ...work, online }), [work, onlineKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="lessons-layout">
    <div className="lessons">
      <UpNext c={c} items={items} />
      {/* Lessons move between teachers by sharing in the app, so there is no text import or export. */}
      {sortedTopics.length === 0 && unsorted.length === 0 && (
        <div className="empty">
          <h2>No lessons yet</h2>
          <p>Make your first lesson and it opens, ready to write in. You can group lessons into topics now or later, for example “Unit 4 · Present perfect”.</p>
          <AddItem first onAdd={add(null, unsorted)} />
        </div>
      )}

      {sortedTopics.map((t) => {
        const list = byTopic(t.id);
        return (
          <section key={t.id} className={'topic' + (collapsed.has(t.id) ? ' collapsed' : '')} aria-label={t.name}>
            <div className="topic-head">
              <button type="button" className="icon-btn topic-fold" aria-expanded={!collapsed.has(t.id)} aria-label={collapsed.has(t.id) ? 'Expand topic' : 'Collapse topic'} onClick={() => toggleFold(t.id)}>
                <Chevron side open={!collapsed.has(t.id)} />
              </button>
              <TopicTitle c={c} t={t} />
              <span className="hint">
                {list.length} {list.length === 1 ? 'item' : 'items'}
                {t.hidden ? ' · hidden from learners' : ''}
                {t.locked ? ' · locked' : ''}
              </span>
              <span className="topic-acts">
                <button type="button" className="icon-btn" aria-label="Move topic up" title="Move topic up" onClick={() => moveTopic(t, -1)}>
                  ↑
                </button>
                <button type="button" className="icon-btn" aria-label="Move topic down" title="Move topic down" onClick={() => moveTopic(t, 1)}>
                  ↓
                </button>
                <button type="button" className={'icon-btn' + (t.hidden ? ' on' : '')} title={t.hidden ? 'Show this topic to learners' : 'Hide this whole topic from learners'} aria-label={t.hidden ? 'Show topic' : 'Hide topic'} onClick={() => updateTopic(c.id, t.id, { hidden: !t.hidden })}>
                  {t.hidden ? EYE_OFF : EYE}
                </button>
                <button type="button" className={'icon-btn' + (t.locked ? ' on' : '')} title={t.locked ? 'Unlock this topic' : 'Lock everything in this topic'} aria-label={t.locked ? 'Unlock topic' : 'Lock topic'} onClick={() => updateTopic(c.id, t.id, { locked: !t.locked })}>
                  {t.locked ? LOCK : UNLOCK}
                </button>
              </span>
              {list.length === 0 && (
                <button
                  type="button"
                  className="btn link small"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => void ask(`Delete the topic “${t.name}”? Its lessons stay in the class, outside any topic. You can’t undo this.`, { ok: 'Delete topic' }).then((ok) => { if (ok) deleteTopic(c.id, t.id); })}
                >
                  Delete topic
                </button>
              )}
            </div>
            <ul className="items">
              {list.map((i) => (
                <ItemRow key={i.id} c={c} item={i} list={list} topics={sortedTopics} onResults={onResults} data={data} />
              ))}
            </ul>
            <div className="indent">
              <AddItem onAdd={add(t.id, list)} />
            </div>
          </section>
        );
      })}

      {unsorted.length > 0 && (
        <section className="topic" aria-label="Not in a topic">
          <div className="topic-head">
            <span className="topic-name static">Not in a topic</span>
          </div>
          <ul className="items">
            {unsorted.map((i) => (
              <ItemRow key={i.id} c={c} item={i} list={unsorted} topics={sortedTopics} onResults={onResults} data={data} />
            ))}
          </ul>
          <div className="indent">
            <AddItem onAdd={add(null, unsorted)} />
          </div>
        </section>
      )}

      <div className="lessons-add-row">
        <InlineAdd label="+ New topic" placeholder="For example: Unit 4 · Present perfect" onAdd={async (name) => void (await addTopic(c.id, name, nextOrder(topics)))} />
        <span className="hint">or <Link to={`/resource-hub?classId=${encodeURIComponent(c.id)}`}>bring one from the Resource Hub</Link></span>
      </div>
    </div>
    <ClassRail items={items} learners={learners ?? []} onTab={onTab} data={data} />
    </div>
  );
}

const dayTime = (at: number) => new Date(at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const tasksLine = (i: Item) => [(i.taskCount ?? 0) > 0 ? `${i.taskCount} ${i.taskCount === 1 ? 'task' : 'tasks'}` : 'no tasks yet', i.hidden ? 'hidden from learners' : 'shown to learners'].join(' · ');

// The next lesson by date (or the one being taught), with Continue editing and Teach live.
function UpNext({ c, items }: { c: ClassDoc; items: Item[] }) {
  const now = Date.now();
  const next = items
    .filter((i) => i.type === 'lesson' && i.schedule?.at && i.schedule.at > now - 2 * 3600000)
    .sort((a, b) => a.schedule!.at - b.schedule!.at)[0];
  if (!next) return null;
  return (
    <section className="upnext" aria-label="Up next">
      <span className="upnext-text">
        <span className="eyebrow">Up next · {dayTime(next.schedule!.at)}</span>
        <Link className="upnext-title" to={`/class/${c.id}/lesson/${next.id}`}>{modeOfItem(next) && <LessonModeIcon mode={modeOfItem(next)!} size={16} />}{next.title}</Link>
        <span className="hint">{tasksLine(next)}</span>
      </span>
      <span className="upnext-actions">
        <Link className="btn" to={`/class/${c.id}/lesson/${next.id}`}>Continue editing</Link>
        <Link className="btn primary" to={`/class/${c.id}/lesson/${next.id}?teach=1`}>Teach live</Link>
      </span>
    </section>
  );
}

// The side panel: what needs you, the learners and this month in numbers. Each opens its page.
function ClassRail({ items, learners, onTab, data }: { items: Item[]; learners: Learner[]; onTab?: (tab: 'learners' | 'reports' | 'discussion', add?: boolean) => void; data: RowData }) {
  const now = Date.now();
  const empty = items.filter((i) => i.type !== 'flashcards' && !i.taskCount);
  const unplanned = items.filter((i) => i.type === 'lesson' && !i.schedule?.at && !i.hidden);
  const dueSoon = items.filter((i) => (i.type === 'homework' || i.type === 'exam') && i.due && i.due > now && i.due < now + 7 * 86400000);
  const needs: { n: number; text: string; go: () => void }[] = [];
  const waits = classNeeds(data.answers, items);
  const firstWaiting = (kind: 'mark' | 'corrections') => items.find((i) => itemNeeds(data.answers, i)[kind] > 0);
  const scrollTo = (i?: Item) => i && document.getElementById('item-' + i.id)?.scrollIntoView({ block: 'center' });
  if (waits.mark) needs.push({ n: waits.mark, text: waits.mark === 1 ? `answer to mark in “${firstWaiting('mark')?.title ?? ''}”` : 'answers to mark', go: () => scrollTo(firstWaiting('mark')) });
  if (waits.corrections) needs.push({ n: waits.corrections, text: waits.corrections === 1 ? 'correction waiting' : 'corrections waiting', go: () => scrollTo(firstWaiting('corrections')) });
  if (!learners.length) needs.push({ n: 0, text: tr('No learners yet. Add their names first.'), go: () => onTab?.('learners', true) });
  if (empty.length) needs.push({ n: empty.length, text: empty.length === 1 ? `“${empty[0].title}” has no tasks yet` : 'items with no tasks yet', go: () => document.getElementById('item-' + empty[0].id)?.scrollIntoView({ block: 'center' }) });
  if (dueSoon.length) needs.push({ n: dueSoon.length, text: dueSoon.length === 1 ? `“${dueSoon[0].title}” is due this week` : 'pieces of work due this week', go: () => onTab?.('reports') });
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const taught = items.filter((i) => i.type === 'lesson' && i.schedule?.at && i.schedule.at >= month.getTime() && i.schedule.at <= now).length;
  const set = items.filter((i) => (i.type === 'homework' || i.type === 'exam') && i.due && i.due >= month.getTime()).length;
  return (
    <aside className="class-rail" aria-label="About this class">
      <section className="rail-panel">
        <h2>Needs you</h2>
        {needs.length ? (
          <ul className="rail-needs">
            {needs.map((x) => (
              <li key={x.text}>
                <button type="button" onClick={x.go}>
                  {x.n > 0 && <span className="rail-n">{x.n}</span>}
                  <span>{x.text}</span>
                  <Chevron side />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Nothing needs you in this class.</p>
        )}
        {unplanned.length > 0 && <p className="hint">{unplanned.length} {unplanned.length === 1 ? 'lesson has' : 'lessons have'} no date. Set one with the calendar on its row.</p>}
      </section>
      <section className="rail-panel">
        <h2>
          {tr('Learners')}
          {learners.length > 0 && <button type="button" className="btn link small" onClick={() => onTab?.('learners')}>See all</button>}
        </h2>
        {learners.length ? (
          <ul className="rail-learners">
            {[...learners].sort((a, b) => Number(data.online.some((p) => p.learnerId === b.id)) - Number(data.online.some((p) => p.learnerId === a.id))).slice(0, 8).map((l) => {
              const on = data.online.some((p) => p.learnerId === l.id);
              return (
                <li key={l.id} className={on ? 'is-online' : undefined}>
                  <span className="rail-face" aria-hidden="true">{l.displayName.trim().charAt(0).toUpperCase()}{on && <span className="online-dot" />}</span>
                  {l.displayName}
                  {on && <span className="sr-only"> (online now)</span>}
                </li>
              );
            })}
            {learners.length > 8 && <li className="hint">and {learners.length - 8} more</li>}
          </ul>
        ) : (
          <>
            <p className="hint">{tr(HOW_LEARNERS_JOIN)}</p>
            {onTab && <button type="button" className="btn" onClick={() => onTab('learners', true)}>{tr('Add learners')}</button>}
          </>
        )}
      </section>
      <section className="rail-panel">
        <h2>This month</h2>
        <div className="rail-stats">
          <button type="button" onClick={() => onTab?.('reports')}><b>{taught}</b><span>{taught === 1 ? 'lesson taught' : 'lessons taught'}</span></button>
          <button type="button" onClick={() => onTab?.('reports')}><b>{set}</b><span>homework and exams set</span></button>
          <button type="button" onClick={() => onTab?.('learners')}><b>{learners.length}</b><span>{learners.length === 1 ? 'learner' : 'learners'}</span></button>
          <button type="button" onClick={() => onTab?.('reports')}><b>{items.filter((i) => i.type !== 'flashcards').length}</b><span>lessons and work</span></button>
        </div>
      </section>
    </aside>
  );
}
