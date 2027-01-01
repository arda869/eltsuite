import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { addRows, type Card, type FlashConfig } from '../lib/flash';
import { newSharedDoc } from '../lib/sharedDocs';
import { MoreButton } from '../components/MoreButton';
import { UiIcon } from '../components/UiIcon';
import { FlashCard } from './FlashCard';
import { StudyHub } from './Modes';
import { answersToCheck } from './scoring';
import { useSchoolFiles } from '../lib/schoolFiles';
import { deckDocId, mySets, takeDeck, useOf, whoLabel, type Deck, type DeckUse, type SetChoice } from './deck';
import { DeckResults } from './ClassResults';
import { DeckUseSettings } from './DeckUseSettings';
import HowUsed from './HowUsed';
import { bothSides } from './sides';
import { PictureCredits } from './SetPage';
import './modes.css';

// One setup and one player for a flashcard set brought into a lesson (an element) or into a class
// (a flashcard item one kind of self-practice). The teacher chooses the set, the ways to
// study, who works together, what counts as done and a one-sentence goal; learners get only those
// ways, and the teacher sees each learner (ClassResults.tsx).

// Cards typed in as lines: "word<tab>meaning", "word - meaning" or "word, meaning".
export function splitCards(text: string): [string, string][] {
  return text.split('\n').map((line) => {
    const l = line.trim();
    if (!l) return null;
    const m = l.includes('\t') ? l.split('\t') : / [-–—] /.test(l) ? l.split(/ [-–—] /) : l.includes(',') ? [l.slice(0, l.indexOf(',')), l.slice(l.indexOf(',') + 1)] : l.split(/\s*=\s*/);
    const word = (m[0] ?? '').trim(), meaning = m.slice(1).join(' ').trim();
    return word ? [word, meaning] as [string, string] : null;
  }).filter((x): x is [string, string] => !!x);
}

const fmt = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** A new set being written in a window that has the name and the button: how many cards it has so far, and how to make it. */
export type DeckDraft = { n: number; make: (name: string) => Promise<Deck> };
/** `onDraft`: the window around it names and makes a new set, so neither is asked for here. */
export function DeckSetup({ deck, use: useIn, onDeck, onUse, onDraft }: { deck: Deck | null; use: Partial<DeckUse> | null; onDeck: (d: Deck) => void; onUse: (u: DeckUse) => void; onDraft?: (d: DeckDraft | null) => void }) {
  const use = useOf(useIn);
  const [sets, setSets] = useState<SetChoice[] | null>(null);
  const { user } = useAuth(), school = useSchoolFiles(['flash']);
  const [choosing, setChoosing] = useState(!deck);
  const [how, setHow] = useState<'pick' | 'make'>('pick');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (choosing && !sets) void mySets().then((l) => { setSets(l); if (!l.length) setHow('make'); }, () => setSets([])); }, [choosing, sets]);
  const rows = splitCards(text), ready = useRef<{ text: string; made: Deck } | null>(null);
  async function makeSet(title: string) {
    if (!user) throw new Error('Nobody is signed in');
    if (ready.current?.text === text) return ready.current.made;
    const id = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'flash', title.trim());
    await addRows(id, 0, rows.map(([word, meaning]) => ({ word, meaning })));
    const made = await takeDeck(id);
    // The window around it goes on to add it. If that fails, trying again adds this set and doesn't make a second one.
    if (onDraft) return (ready.current = { text, made }).made;
    setSets(null);
    setName('');
    setText('');
    setHow('pick');
    onDeck(made);
    setChoosing(false);
    return made;
  }
  const writing = choosing && how === 'make';
  useEffect(() => onDraft?.(writing ? { n: rows.length, make: makeSet } : null), [writing, text, user]); // eslint-disable-line react-hooks/exhaustive-deps
  async function make() {
    if (!user || !rows.length || busy) return;
    setBusy('new');
    setError('');
    try {
      await makeSet(name);
    } catch {
      setError('We couldn’t make the set. Check your connection and try again. Your cards are still here.');
    } finally {
      setBusy('');
    }
  }
  async function bring(id: string) {
    setBusy(id);
    setError('');
    try {
      onDeck(await takeDeck(id));
      setChoosing(false);
    } catch {
      setError('We couldn’t add that set. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }
  // The organisation's sets come after the teacher's own, under its name.
  const ofSchool = new Set(school?.files.map((d) => d.id)), mine = (sets ?? []).filter((s) => !ofSchool.has(s.id)), theirs = (sets ?? []).filter((s) => ofSchool.has(s.id));
  const choice = (s: SetChoice) => (
    <li key={s.id}>
      <button type="button" className="deck-pick-b" disabled={!!busy} onClick={() => void bring(s.id)}>
        <span className="deck-mini" aria-hidden="true"><i /><i /><i /></span>
        <span>{s.title}</span>
        <span className="hint">{busy === s.id ? 'Adding the set…' : 'Add'}</span>
      </button>
    </li>
  );
  return (
    <div className="deck-setup">
      {deck && !choosing && (
        <div className="deck-head">
          <span className="deck-mini" aria-hidden="true"><i /><i /><i /></span>
          <span className="deck-head-t">
            <strong>{deck.title}</strong>
            <span className="hint">{deck.cards.length} {deck.cards.length === 1 ? 'card' : 'cards'}{busy ? '. Copying…' : deck.setId && deck.copiedAt ? `, copied ${fmt(deck.copiedAt)}` : ''}</span>
          </span>
          <MoreButton label="More for this set" disabled={!!busy} items={() => [
            ...(deck.setId ? [{ label: 'Open the set', icon: 'open', onClick: () => void window.open(`/doc/${deck.setId}`, '_blank', 'noreferrer') }, { label: 'Copy the set again', icon: 'sync', onClick: () => void bring(deck.setId) }] : []),
            { label: 'Choose another set', icon: 'cards', onClick: () => setChoosing(true) },
          ]} />
        </div>
      )}
      {deck?.trimmed && !choosing && <p className="hint deck-warn">This set is large, so pictures and recordings saved in it were left out. The cards still have their words and any web links.</p>}
      {deck?.setId && !choosing && answersToCheck(deck.cfg, deck.cards).length > 0 && <p className="hint deck-warn">Some answers in this set have more than one part, and learners can still type just one. Open the set to check them, then copy it again.</p>}
      {choosing && (
        <div className="deck-pick">
          <span className="seg small-seg" role="radiogroup" aria-label="Flashcard set">
            <button type="button" role="radio" aria-checked={how === 'pick'} className={how === 'pick' ? 'on' : ''} onClick={() => setHow('pick')}>Choose a set</button>
            <button type="button" role="radio" aria-checked={how === 'make'} className={how === 'make' ? 'on' : ''} onClick={() => setHow('make')}>Make a new set</button>
          </span>
          {how === 'make' ? (
            <div className="deck-make">
              {!onDraft && <label>Name of the set
                <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="For example: Phrasal verbs, unit 4" maxLength={120} />
              </label>}
              <label>Cards
                <span className="hint">One card on each line: the word, then a tab, a dash or a comma, then its meaning.</span>
                <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'take off - leave the ground\nlook after - take care of'} onKeyDown={(e) => e.stopPropagation()} />
              </label>
              <span className="deck-make-row">
                <span className="hint">{rows.length ? `${rows.length} ${rows.length === 1 ? 'card' : 'cards'}. The set is saved in My Files, where you can add pictures and recordings.` : 'Your set is saved in My Files.'}</span>
                {!onDraft && <button type="button" className="btn primary small-btn" disabled={!rows.length || !!busy} onClick={() => void make()}>{busy === 'new' ? 'Making the set…' : 'Make and add the set'}</button>}
              </span>
              {onDraft && <HowUsed use={use} onUse={onUse} />}
            </div>
          ) : !sets ? <span className="hint">One moment…</span>
            : !sets.length ? <span className="hint">No flashcard sets yet. Make one here, and it’s saved in My Files too.</span>
            : (
              <ul className="deck-pick-l">
                {theirs.length > 0 && mine.length > 0 && <li className="deck-from">My Files</li>}
                {mine.map(choice)}
                {theirs.length > 0 && <li className="deck-from">{school!.name}</li>}
                {theirs.map(choice)}
              </ul>
            )}
          {deck && <button type="button" className="btn link small" onClick={() => setChoosing(false)}>Keep {deck.title}</button>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {deck && !choosing && <DeckUseSettings deck={deck} use={use} onUse={onUse} />}
    </div>
  );
}

// What learners see, and the teacher's view of it. Only a learner studying on their own in a class
// saves to their record there. Pairs and groups sharing one device keep their progress on that
// device, apart from anyone's record. A teacher's preview (the editor, As a learner, the board, a
// lesson file) is kept only while it is open.
// title is the name learners know the cards by in the class (the item's title; the set's name in a
// lesson). closed says why learners can't open the cards now (hidden or locked), so no reminder is sent.
/** In an archived class cards in a lesson can be practised, and nothing is saved. */
export const ClassOver = createContext(false);
export function DeckPlayer({ deck, use: useIn, deckKey, classId, itemId, teacher, preview, title, closed, view }: { deck: Deck | null; use: Partial<DeckUse> | null; deckKey: string; classId?: string; /** The lesson the set is in, unless it is an item of its own. */ itemId?: string; teacher?: boolean; preview?: boolean; title?: string; closed?: string; view?: 'progress' | 'learner' }) {
  const over = useContext(ClassOver);
  const { user, profile } = useAuth();
  const use = useOf(useIn);
  const [own, setTab] = useState<'progress' | 'learner'>('progress');
  // The class page has As a learner in its bar, so it says which one is shown.
  const tab = view ?? own;
  if (!deck) return teacher ? <div className="ma-empty"><strong>No flashcard set yet</strong><span className="hint">Choose a set in the lesson editor to add its cards.</span></div> : null;
  if (!deck.cards.length) return <div className="ma-empty"><strong>No cards in this set yet</strong><span className="hint">{teacher ? 'Add cards to the set, then copy it again.' : 'Your teacher will add the cards.'}</span></div>;
  // Only cards with something on both sides are studied, counted and reported: a large set copied
  // without its pictures can leave a card with an empty side.
  const cards = deck.cards.filter((c) => bothSides(deck.cfg, c));
  const away = deck.cards.length - cards.length;
  const gone = away > 0 && <p className="hint deck-warn" role="note">{teacher || preview
    ? `${away === 1 ? '1 card is' : `${away} cards are`} left out because one side is empty.${deck.trimmed ? ' The set is large, so its pictures and recordings weren’t copied.' : ''} Open the set to check, then copy it again.`
    : `${away === 1 ? '1 card has' : `${away} cards have`} nothing to show here, so ${away === 1 ? 'it’s' : 'they’re'} left out.`}</p>;
  if (!cards.length) return <div className="ma-empty"><strong>No cards to show here</strong>{gone}</div>;
  const uid = user?.uid;
  const learner = profile?.role === 'learner' && !teacher && !preview && !over;
  const learnerId = learner ? profile.learnerId : '';
  const at = classId && uid && learner && use.who === 'individual' ? { path: ['classes', classId, 'deckProgress', deckDocId(deckKey, uid)], extra: { uid, learnerId, deckKey, ...(itemId ? { itemId } : {}) } } : null;
  const scope = teacher || preview || over ? 'preview' : use.who === 'groups' ? 'group' : 'own';
  const hub = (key: string) => <StudyHub key={key} set={`deck.${deckKey}`} cfg={deck.cfg} cards={cards} owner={false} modes={use.ways} at={key === 'learner' ? at : null} scope={key === 'learner' ? scope : 'preview'} ask={use.ask} title={learner || over || view ? undefined : deck.title} name={title || deck.title} done={use.who === 'individual' ? use.done : undefined} />;
  const badge = <span className="deck-badge"><UiIcon name="groups" size={13} /> {whoLabel(use.who)}</span>;
  // The teacher's one sentence about what the set is for, above the cards.
  const goal = use.goal ? <p className="deck-goal">{use.goal}</p> : null;

  if (use.who === 'class') {
    const board = <>{gone}<p className="deck-note">{use.race ? 'To race with these cards, open Tools in Teach live, then Flashcards race. Until then, you can show them on the board.' : 'Show this on the board. Ask the class, then turn the card over.'}</p>{hub('board')}<PictureCredits cards={deck.cards} /></>;
    // Cards for a race: each learner's race answers are in their flashcard records, so the teacher
    // can see them here beside the board.
    if (teacher && use.race && classId) {
      return (
        <div className="deck-play">
          {!view && <div className="deck-tabs">
            {badge}
            <span className="seg small-seg" role="tablist" aria-label="Flashcards view">
              <button type="button" role="tab" aria-selected={tab === 'progress'} className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}>Learners’ progress</button>
              <button type="button" role="tab" aria-selected={tab === 'learner'} className={tab === 'learner' ? 'on' : ''} onClick={() => setTab('learner')}>On the board</button>
            </span>
          </div>}
          {goal}
          {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={cards} use={use} title={title || deck.title} closed={closed} /> : board}
        </div>
      );
    }
    if (teacher) return <div className="deck-play">{!view && badge}{goal}{board}</div>;
    return (
      <div className="deck-play">
        {goal}
        {gone}
        <p className="deck-note">{use.race ? 'Your teacher will start a race with these cards in class. You’ll answer on your phone. You can turn the cards over here to get ready.' : 'Your teacher shows these cards to the class. Look at the board and answer together. You can turn the cards over here too.'}</p>
        <div className="deck-grid">{cards.map((c) => <FlipOne key={c.id} cfg={deck.cfg} card={c} />)}</div>
        <PictureCredits cards={deck.cards} />
      </div>
    );
  }
  const note = use.who === 'groups' ? <p className="deck-note">Work with your partner or group on one device. Take turns: one of you reads the card, the others answer. Then turn it over and check.</p> : null;
  if (teacher && classId) {
    return (
      <div className="deck-play">
        {!view && <div className="deck-tabs">
          {badge}
          <span className="seg small-seg" role="tablist" aria-label="Flashcards view">
            <button type="button" role="tab" aria-selected={tab === 'progress'} className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}>Learners’ progress</button>
            <button type="button" role="tab" aria-selected={tab === 'learner'} className={tab === 'learner' ? 'on' : ''} onClick={() => setTab('learner')}>As a learner</button>
          </span>
        </div>}
        {gone}
        {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={cards} use={use} title={title || deck.title} closed={closed} /> : <>{goal}{note}{hub('preview')}<PictureCredits cards={deck.cards} /></>}
      </div>
    );
  }
  // “On their own” is the teacher’s setting: a learner sees only what is said to them.
  return <div className="deck-play">{goal}{gone}{note}{hub('learner')}<PictureCredits cards={deck.cards} /></div>;
}

function FlipOne({ cfg, card }: { cfg: FlashConfig; card: Card }) {
  const [flip, setFlip] = useState(false);
  return <FlashCard cfg={cfg} card={card} flipped={flip} onFlip={() => setFlip((f) => !f)} />;
}
