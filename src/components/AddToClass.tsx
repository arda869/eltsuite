import { makeThing } from '../lib/useMaking';
import { fetchLessonPage } from '../lib/fetchAhead';
import { DateTimeField } from './DateTimeField';
import { useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { addItem, addTopic, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { NEW_SELF_PRACTICE, SELF_PRACTICE } from '../lib/itemKind';
import { useNextLesson } from '../lib/sessions';
import { lessonNeedsRoom, roomLast } from '../lib/lessonRoom';
import { MODE_ABOUT, MODE_LABEL, type LessonMode } from '../lib/lessonMode';
import { PHONE, usePhone } from '../lib/useMedia';
import { NEW_USE, type Deck, type DeckUse } from '../flash/deck';
import { openMenuAt, openSecond } from './ContextMenu';
import { kindChoices } from './LessonModeSwitch';
import { TopicChoice } from './TopicChoice';
import { Window } from './Window';
import { later } from './later';
const DeckSetup = later(() => import('../flash/DeckPlayer').then((m) => m.DeckSetup), true);

export type Adding = { what: LessonMode | 'self' | 'topic'; topicId: string | null };

// + Add: the three lesson types, self-practice, a topic, or a lesson from the Resource Hub. On a phone
// self-practice (a set of cards) comes first, and the lessons last. With a
// topic (from its own menu), what is added goes there.
export function openAddMenu(el: HTMLElement, c: ClassDoc, topicId: string | null, start: (a: Adding) => void, navigate: NavigateFunction, inTopic = false) {
  const kinds = kindChoices(null, (what) => { if (what === 'self' || !lessonNeedsRoom()) start({ what, topicId }); }, true), onPhone = window.matchMedia(PHONE).matches;
  (inTopic ? openSecond : openMenuAt)(el, roomLast(onPhone ? kinds.slice(0, -1) : kinds, [
    ...(onPhone ? kinds.slice(-1) : []),
    ...(inTopic ? [] : [{ label: 'Topic', icon: 'folder', onClick: () => start({ what: 'topic', topicId: null }) }]),
    { label: 'From the Resource Hub', icon: 'archive', onClick: () => navigate(`/resource-hub?classId=${encodeURIComponent(c.id)}${topicId ? `&topicId=${encodeURIComponent(topicId)}` : ''}`) },
  ]));
}

const nextOrder = (list: { order: number }[]) => (list.length ? Math.max(...list.map((x) => x.order)) + 1 : 0);

const FAILED = 'Something went wrong. Check your connection and try again. What you typed is still here.';

export function AddToClassWindow({ c, adding, topics, items, onClose, onAdded }: { c: ClassDoc; adding: Adding; topics: Topic[]; items: Item[]; onClose: () => void; onAdded: (id: string, topicId: string | null, opens: boolean) => void }) {
  const { what } = adding;
  const [name, setName] = useState('');
  const [topicId, setTopicId] = useState(adding.topicId ?? '');
  const [at, setAt] = useState(''), next = useNextLesson(adding.what === 'topic' ? undefined : c.id);
  const phone = usePhone(), [asCards, setCards] = useState(false), cards = asCards || (phone && what === 'self'); // tasks are written on a bigger screen
  const [deck, setDeck] = useState<Deck | null>(null);
  const [deckUse, setDeckUse] = useState<DeckUse>(NEW_USE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const self = what === 'self', topic = what === 'topic';
  const ready = !!name.trim() && !(self && cards && !deck);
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
    try {
      if (what === 'topic') return onAdded(await addTopic(c.id, name.trim(), nextOrder(topics)), null, false);
      onAdded(await make(), topicId || null, false);
    } catch {
      setError(FAILED);
      setBusy(false);
    }
  }
  function make() {
    const title = name.trim(), when = at ? new Date(at).getTime() : null, into = topicId || null;
    const order = nextOrder(items.filter((i) => (i.topicId ?? null) === into));
    return what === 'self'
        ? addItem(c.id, into, title, order, cards ? 'flashcards' : NEW_SELF_PRACTICE, when, cards && deck ? { deck, deckUse } : {})
        : addItem(c.id, into, title, order, 'lesson', null, { mode: what as LessonMode, ...(when ? { schedule: { at: when } } : {}) });
  }
  return (
    <Window
      size={self ? 'md' : 'sm'}
      steady={self}
      kicker={`Add to ${c.name}`}
      title={topic ? 'New topic' : self ? SELF_PRACTICE : MODE_LABEL[what]}
      sub={topic ? 'Use topics to group your lessons, like the units of a coursebook.' : self ? 'Learners work in their own time and can try again.' : `${MODE_ABOUT[what]}. You can change the type at any time, and your tasks stay the same.`}
      onClose={onClose}
      onSubmit={() => void add()}
      outsideCloses={!name.trim() && !deck}
      className="add-to-class"
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy || !ready}>{busy ? 'Adding…' : topic ? 'Add topic' : self ? 'Add self-practice' : 'Add lesson'}</button>
      </>}
    >
      {self && phone && <p className="hint" style={{ margin: 0 }}>You need a computer or a tablet to write tasks. On your phone you can add flashcards.</p>}
      {self && !phone && (
        <div className="seg atc-seg" role="radiogroup" aria-label="What learners do">
          {([['Tasks', false], ['Flashcards', true]] as const).map(([label, v]) => (
            <button key={label} type="button" role="radio" aria-checked={cards === v} className={cards === v ? 'on' : ''} onClick={() => setCards(v)}>{label}</button>
          ))}
        </div>
      )}
      {self && cards && <DeckSetup deck={deck} use={deckUse} onDeck={(d) => (setDeck(d), !name.trim() && setName(d.title))} onUse={setDeckUse} />}
      <label className="field"><span>Name</span>
        <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={topic ? 'For example, Unit 4 · Present perfect' : self ? 'For example, Irregular verbs' : 'For example, Talking about experiences'} />
      </label>
      {!topic && (
        <div className="atc-two">
          <TopicChoice topics={topics} value={topicId} onChange={setTopicId} />
          <DateTimeField label={self ? 'Due (optional)' : 'Date (optional)'} time={self ? '23:59' : undefined} value={at} onChange={setAt} next={next} />
        </div>
      )}
    </Window>
  );
}
