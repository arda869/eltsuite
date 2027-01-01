import { makeThing } from '../lib/useMaking';
import { fetchLessonPage } from '../lib/fetchAhead';
import { DateTimeField } from './DateTimeField';
import { useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { addItem, addTopic, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { NEW_SELF_PRACTICE, SELF_PRACTICE } from '../lib/itemKind';
import { nextLessonAt, useClassSessionsState } from '../lib/sessions';
import { freeTimes } from './ItemDate';
import { GETS_COPY } from '../lib/giveWords';
import { SELF_STAYS_HIDDEN, STAYS_HIDDEN } from '../lib/lessonOpen';
import { MODE_ABOUT, MODE_LABEL, type LessonMode } from '../lib/lessonMode';
import type { DeckDraft } from '../flash/DeckPlayer';
import { NEW_USE, type Deck, type DeckUse } from '../flash/deck';
import { openMenuAt, openSecond, type MenuItem } from './ContextMenu';
import { KindTile, kindChoices } from './LessonModeSwitch';
import { Shape } from './AppGrid';
import { TOOL_COLOURS } from './suiteIcons';
import { TopicChoice } from './TopicChoice';
import { Window } from './Window';
import { later } from './later';
const DeckSetup = later(() => import('../flash/DeckPlayer').then((m) => m.DeckSetup), true);

const MinigameToClass = later(() => import('../tools/MinigameToClass').then((m) => m.MinigameToClass), true);
const beside = <K extends 'DocToClass' | 'PdfToClass' | 'LinkToClass' | 'MediaToClass' | 'FileOfMineToClass' | 'FolderToClass' | 'AskToClass' | 'SurveyToClass'>(k: K) => later(() => import('../beside/ToClass').then((m) => m[k]), true);
const BESIDE = { doc: beside('DocToClass'), pdf: beside('PdfToClass'), link: beside('LinkToClass'), media: beside('MediaToClass'), file: beside('FileOfMineToClass'), folder: beside('FolderToClass'), ask: beside('AskToClass'), survey: beside('SurveyToClass') };
const FeedbackToClass = later(() => import('../tools/FeedbackToClass').then((m) => m.FeedbackToClass), true);

export type Adding = { what: LessonMode | 'self' | 'flash' | 'minigame' | 'feedback' | 'topic' | 'note' | keyof typeof BESIDE; topicId: string | null; /** From the calendar: the day it is for. The calendar gives it its time. */ day?: string };

// + Add, in groups: the three lesson types and self-practice; activities, which learners do (Flashcards, Minigame, AI Language
// Feedback, Quick question, Survey); materials, which they read, watch or open; then a topic, a note between the rest, or a lesson from
// the Resource Hub. With a topic (from its own menu), what is added goes there. A new kind of material is one more row here.
// `on`: what an app that is off makes isn't offered.
// `none`: the class has no lesson yet, so the lesson types come first and the rest are under More.
export function openAddMenu(el: HTMLElement, c: ClassDoc, topicId: string | null, start: (a: Adding) => void, navigate: NavigateFunction, on: (app: string) => boolean, inTopic = false, none = false) {
  const kinds = kindChoices(null, (what) => start({ what, topicId }), true);
  const material = (what: keyof typeof BESIDE, label: string): Exclude<MenuItem, 'sep'> => ({ label, tone: what, drawn: <KindTile kind={what} size="sm" />, onClick: () => start({ what, topicId }) });
  const lessons = kinds.map((x, i): MenuItem => (i || x === 'sep' ? x : { ...x, group: 'Lessons' }));
  const rest: MenuItem[] = [
    ...(on('files') ? [{ group: 'Activities', label: 'Flashcards', tone: 'flash', drawn: <KindTile kind="flash" size="sm" />, onClick: () => start({ what: 'flash', topicId }) } as MenuItem] : []),
    ...(on('minigames') ? [{ label: 'Minigame', tone: 'minigame', drawn: <KindTile kind="minigame" size="sm" />, onClick: () => start({ what: 'minigame', topicId }) } as MenuItem] : []),
    ...(on('files') ? [{ label: 'AI Language Feedback', tone: 'write', drawn: <span className="kind-tile small" style={{ ['--app' as string]: TOOL_COLOURS.feedback }} aria-hidden="true"><Shape icon="languagefeedback" size={18} /></span>, onClick: () => start({ what: 'feedback', topicId }) } as MenuItem] : []),
    material('ask', 'Quick question'),
    ...(on('surveys') ? [material('survey', 'Survey')] : []),
    'sep',
    ...[...(on('collab') ? [material('doc', 'Collab document')] : []), ...(on('pdf') ? [material('pdf', 'PDF')] : []), material('link', 'Web link')].map((x, i): MenuItem => (i ? x : { ...x, group: 'Materials', column: true })),
    material('media', 'Recording or video'),
    material('file', 'File'),
    material('folder', 'Folder'),
    'sep',
    ...(inTopic ? [] : [{ label: 'Topic', icon: 'folder', onClick: () => start({ what: 'topic', topicId: null }) }]),
    { label: 'Note', icon: 'edit', onClick: () => start({ what: 'note', topicId }) },
    ...(on('resourcehub') ? [{ label: 'From the Resource Hub', icon: 'archive', onClick: () => navigate(`/resource-hub?classId=${encodeURIComponent(c.id)}${topicId ? `&topicId=${encodeURIComponent(topicId)}` : ''}`) } as MenuItem] : []),
  ];
  (inTopic ? openSecond : openMenuAt)(el, [...lessons, 'sep', ...(none ? [{ label: 'More…', icon: 'plus', onClick: () => openSecond(el, rest) }] : rest)]);
}

const nextOrder = (list: { order: number }[]) => (list.length ? Math.max(...list.map((x) => x.order)) + 1 : 0);

const FAILED = 'Something went wrong. Check your connection and try again. What you typed is still here.';

type AddProps = { c: ClassDoc; adding: Adding; topics: Topic[]; items: Item[]; onClose: () => void; onAdded: (id: string, topicId: string | null, opens: boolean) => void };
export function AddToClassWindow(p: AddProps) {
  const One = p.adding.what === 'feedback' ? FeedbackToClass : p.adding.what === 'minigame' ? MinigameToClass : p.adding.what in BESIDE ? BESIDE[p.adding.what as keyof typeof BESIDE] : null;
  return One ? <One c={p.c} topicId={p.adding.topicId} topics={p.topics} onClose={p.onClose} onAdded={p.onAdded} /> : <AddWindow {...p} />;
}

function AddWindow({ c, adding, topics, items, onClose, onAdded }: AddProps) {
  const { what } = adding;
  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState(adding.topicId ?? '');
  // A lesson is offered the class's next time that has none; self-practice the next lesson.
  const [at, setAt] = useState(''), times = useClassSessionsState(what === 'topic' ? undefined : c.id) ?? [], next = what === 'self' || what === 'flash' ? nextLessonAt(times) : freeTimes(times, items)[0] ?? nextLessonAt(times);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [draft, setDraft] = useState<DeckDraft | null>(null); // a new set being written here: it is made when it is added
  const [deckUse, setDeckUse] = useState<DeckUse>(NEW_USE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cards = what === 'flash', self = what === 'self' || cards, topic = what === 'topic';
  const ready = !!name.trim() && !(cards && !(draft ? draft.n : deck));
  async function add() {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    // It opens when it is made. Left before that, this window has nothing more to do.
    if (!topic && !cards) {
      const thing = self ? 'self-practice' : 'lesson';
      const made = await makeThing({ kind: 'lesson', sub: what, line: `Making your ${thing}…`, thing, where: c.name, opens: fetchLessonPage, failed: () => setError(FAILED) }, async () => `/class/${c.id}/lesson/${await make()}`, (to) => onAdded(to.split('/').pop()!, topicId || null, true));
      return made ? onClose() : setBusy(false);
    }
    let set = deck;
    if (cards && draft) try { set = await draft.make(name); } catch { setError('We couldn’t make the set. Check your connection and try again. Your cards are still here.'); return setBusy(false); }
    try {
      if (what === 'topic') return onAdded(await addTopic(c.id, name.trim(), nextOrder(topics)), null, false);
      onAdded(await make(set), topicId || null, false);
    } catch {
      setError(FAILED);
      setBusy(false);
    }
  }
  function make(set: Deck | null = null) {
    const title = name.trim(), when = at ? new Date(at).getTime() : null, into = topicId || null;
    const order = nextOrder(items.filter((i) => (i.topicId ?? null) === into));
    return self
        ? addItem(c.id, into, title, order, cards ? 'flashcards' : NEW_SELF_PRACTICE, when, cards && set ? { deck: set, deckUse } : {})
        : addItem(c.id, into, title, order, 'lesson', null, { mode: what as LessonMode, ...(when ? { schedule: { at: when } } : {}) });
  }
  return (
    <Window
      size={cards ? 'md' : 'sm'}
      steady={cards}
      kicker={`Add to ${c.name}${adding.day ? ` · ${adding.day}` : ''}`}
      title={topic ? 'New topic' : cards ? 'Flashcards' : self ? SELF_PRACTICE : MODE_LABEL[what as LessonMode]}
      sub={topic ? 'Use topics to group your lessons, like the units of a coursebook.' : cards ? GETS_COPY : self ? `Learners work in their own time and can try again. ${SELF_STAYS_HIDDEN}` : `${MODE_ABOUT[what as LessonMode]}. ${STAYS_HIDDEN}`}
      onClose={onClose}
      onSubmit={() => void add()}
      outsideCloses={!name.trim() && !deck && !draft?.n}
      className="add-to-class"
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy || !ready}>{busy ? (draft ? 'Making the set…' : 'Adding…') : topic ? 'Add topic' : draft ? 'Make and add the set' : cards ? 'Add flashcards' : self ? 'Add self-practice' : 'Add lesson'}</button>
      </>}
    >
      {cards && <DeckSetup deck={deck} use={deckUse} onDeck={(d) => (setDeck(d), !name.trim() && setName(d.title))} onUse={setDeckUse} onDraft={setDraft} />}
      <label className="field"><span>Name</span>
        <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={topic ? 'For example, Unit 4 · Present perfect' : self ? 'For example, Irregular verbs' : 'For example, Talking about experiences'} />
      </label>
      {!topic && (
        <div className="atc-two">
          <TopicChoice topics={topics} value={topicId} onChange={setTopicId} />
          {!adding.day && <DateTimeField label={self ? 'Due (optional)' : 'Date (optional)'} time={self ? '23:59' : undefined} value={at} onChange={setAt} next={next} />}
        </div>
      )}
    </Window>
  );
}
