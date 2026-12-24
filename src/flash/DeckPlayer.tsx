import { useEffect, useState } from 'react';
import { NSelect } from '../components/Select';
import { useAuth } from '../lib/auth';
import { addRows, type Card, type FlashConfig } from '../lib/flash';
import { newSharedDoc } from '../lib/sharedDocs';
import { UiIcon } from '../components/UiIcon';
import { FlashCard } from './FlashCard';
import { StudyHub } from './Modes';
import { answersToCheck } from './scoring';
import { deckDocId, forWho, GOAL_MAX, mySets, takeDeck, useOf, WAYS, WHO, whoLabel, type Deck, type DeckUse, type DoneRule, type SetChoice } from './deck';
import { TEST_PCTS } from './classReport';
import { DeckResults } from './ClassResults';
import { DeckPreview, ListenNote } from './DeckPreview';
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

export function DeckSetup({ deck, use: useIn, onDeck, onUse }: { deck: Deck | null; use: Partial<DeckUse> | null; onDeck: (d: Deck) => void; onUse: (u: DeckUse) => void }) {
  const use = useOf(useIn);
  const [sets, setSets] = useState<SetChoice[] | null>(null);
  const { user } = useAuth();
  const [choosing, setChoosing] = useState(!deck);
  const [how, setHow] = useState<'pick' | 'make'>('pick');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  // The goal is saved when the teacher leaves the box, so typing isn't a save for each letter.
  const [goal, setGoal] = useState(use.goal ?? '');
  useEffect(() => { setGoal(use.goal ?? ''); }, [use.goal]);
  const keepGoal = () => { const g = goal.trim().slice(0, GOAL_MAX); if (g !== (use.goal ?? '')) { const { goal: _was, ...rest } = use; onUse(g ? { ...rest, goal: g } : rest); } };
  useEffect(() => { if (choosing && !sets) void mySets().then((l) => { setSets(l); if (!l.length) setHow('make'); }, () => setSets([])); }, [choosing, sets]);
  const rows = splitCards(text);
  async function make() {
    if (!user || !rows.length || busy) return;
    setBusy('new');
    setError('');
    try {
      const id = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'flash', name.trim());
      await addRows(id, 0, rows.map(([word, meaning]) => ({ word, meaning })));
      setSets(null);
      setName('');
      setText('');
      setHow('pick');
      onDeck(await takeDeck(id));
      setChoosing(false);
    } catch {
      setError('We couldn’t make the set just now. Check your connection and try again. Your cards are still here.');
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
      setError('We couldn’t bring in that set just now. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }
  const toggle = (k: DeckUse['ways'][number]) => {
    const ways = use.ways.includes(k) ? use.ways.filter((w) => w !== k) : [...use.ways, k];
    // Without Test, a Test score can't be what counts as done: back to every card right twice.
    if (ways.length) onUse({ ...use, ways: WAYS.map((w) => w.k).filter((w) => ways.includes(w)), ...(use.done?.k === 'test' && !ways.includes('test') ? { done: { k: 'known' } as DoneRule } : {}) });
  };
  const rule: DoneRule = use.done ?? { k: 'known' };
  // Choosing a Test score turns Test on, so learners can reach it.
  const setRule = (r: DoneRule) => onUse({ ...use, done: r, ...(r.k === 'test' && !use.ways.includes('test') ? { ways: WAYS.map((w) => w.k).filter((w) => w === 'test' || use.ways.includes(w)) } : {}) });
  const answering = use.ways.some((w) => ['learn', 'write', 'spell', 'test'].includes(w));
  return (
    <div className="deck-setup">
      {deck && !choosing && (
        <div className="deck-head">
          <span className="deck-mini" aria-hidden="true"><i /><i /><i /></span>
          <span className="deck-head-t">
            <strong>{deck.title}</strong>
            <span className="hint">{deck.cards.length} {deck.cards.length === 1 ? 'card' : 'cards'}{deck.setId && deck.copiedAt ? ` · copied ${fmt(deck.copiedAt)}` : ''}</span>
          </span>
          {deck.setId && <a className="btn small-btn" href={`/doc/${deck.setId}`} target="_blank" rel="noreferrer">Open the set</a>}
          {deck.setId && <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void bring(deck.setId)}>{busy ? 'Copying…' : 'Copy the set again'}</button>}
          <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => setChoosing(true)}>Choose another set</button>
        </div>
      )}
      {deck?.trimmed && !choosing && <p className="hint deck-warn">This set is large, so pictures and recordings saved in it were left out. Cards keep their words and any web addresses.</p>}
      {deck?.setId && !choosing && answersToCheck(deck.cfg, deck.cards).length > 0 && <p className="hint deck-warn">Some answers in this set have more than one part, so learners can still type just one part. Open the set to check them, then copy it again.</p>}
      {choosing && (
        <div className="deck-pick">
          <span className="seg small-seg" role="radiogroup" aria-label="Flashcard set">
            <button type="button" role="radio" aria-checked={how === 'pick'} className={how === 'pick' ? 'on' : ''} onClick={() => setHow('pick')}>Choose a set</button>
            <button type="button" role="radio" aria-checked={how === 'make'} className={how === 'make' ? 'on' : ''} onClick={() => setHow('make')}>Make a new set</button>
          </span>
          {how === 'make' ? (
            <div className="deck-make">
              <label>Name of the set
                <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="For example: Phrasal verbs, unit 4" maxLength={120} />
              </label>
              <label>Cards
                <span className="hint">One card on each line: the word, then a tab, a dash or a comma, then its meaning.</span>
                <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'take off - leave the ground\nlook after - take care of'} onKeyDown={(e) => e.stopPropagation()} />
              </label>
              <span className="deck-make-row">
                <span className="hint">{rows.length ? `${rows.length} ${rows.length === 1 ? 'card' : 'cards'}. The set is saved in your Files, where you can add pictures and recordings.` : 'Your set is saved in your Files.'}</span>
                <button type="button" className="btn primary small-btn" disabled={!rows.length || !!busy} onClick={() => void make()}>{busy === 'new' ? 'Making the set…' : 'Make the set and bring it in'}</button>
              </span>
            </div>
          ) : !sets ? <span className="hint">One moment…</span>
            : !sets.length ? <span className="hint">No flashcard sets yet. Make a new set here, and it will appear in your Files too.</span>
            : (
              <ul className="deck-pick-l">
                {sets.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="deck-pick-b" disabled={!!busy} onClick={() => void bring(s.id)}>
                      <span className="deck-mini" aria-hidden="true"><i /><i /><i /></span>
                      <span>{s.title}</span>
                      <span className="hint">{busy === s.id ? 'Bringing it in…' : 'Bring in'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          {deck && <button type="button" className="btn link small" onClick={() => setChoosing(false)}>Keep {deck.title}</button>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {deck && !choosing && (
        <>
          <fieldset className="deck-ways">
            <legend>How learners use the cards</legend>
            {WAYS.map((w) => {
              const can = forWho(w.k, use.who);
              return (
                <label key={w.k} className={'deck-way' + (use.ways.includes(w.k) ? ' on' : '') + (can ? '' : ' off')}>
                  <input type="checkbox" checked={use.ways.includes(w.k)} disabled={!can || (use.ways.length === 1 && use.ways.includes(w.k))} onChange={() => toggle(w.k)} />
                  <span><strong>{w.label}</strong><span className="hint">{can ? w.about : 'For individual learners only: each learner’s cards come back on their own days.'}{can && w.k === 'spell' && <> <ListenNote deck={deck} /></>}</span></span>
                </label>
              );
            })}
          </fieldset>
          <fieldset className="deck-who">
            <legend>Play with</legend>
            <span className="seg small-seg" role="radiogroup" aria-label="Play with">
              {WHO.map((w) => <button key={w.k} type="button" role="radio" aria-checked={use.who === w.k} className={use.who === w.k ? 'on' : ''} onClick={() => onUse({ ...use, who: w.k })}>{w.label}</button>)}
            </span>
            <span className="hint">{WHO.find((w) => w.k === use.who)?.about}</span>
          </fieldset>
          {use.who === 'individual' && (
            <fieldset className="deck-who deck-done">
              <legend>Done means</legend>
              <span className="deck-done-row">
                <span className="seg small-seg" role="radiogroup" aria-label="Done means">
                  <button type="button" role="radio" aria-checked={rule.k === 'opened'} className={rule.k === 'opened' ? 'on' : ''} onClick={() => setRule({ k: 'opened' })}>Opened it</button>
                  <button type="button" role="radio" aria-checked={rule.k === 'known'} className={rule.k === 'known' ? 'on' : ''} onClick={() => setRule({ k: 'known' })}>Every card right twice</button>
                  <button type="button" role="radio" aria-checked={rule.k === 'test'} className={rule.k === 'test' ? 'on' : ''} onClick={() => setRule({ k: 'test', pct: rule.k === 'test' ? rule.pct : 80 })}>A Test score</button>
                </span>
                {rule.k === 'test' && (
                  <label className="deck-done-pct">Score to reach
                    <NSelect value={rule.pct} onChange={(e) => setRule({ k: 'test', pct: Number(e.target.value) })}>{[...new Set([...TEST_PCTS, rule.pct])].sort((a, b) => a - b).map((p) => <option key={p} value={p}>{p}%</option>)}</NSelect>
                  </label>
                )}
              </span>
              <span className="hint">{rule.k === 'opened' ? 'A learner is done when they have opened the set.'
                : rule.k === 'test' ? `A learner is done when they get ${rule.pct}% or more in Test. The test has to ask about every card, or ten of them in a larger set.`
                : 'A learner is done when they have answered every card right twice in a row.'}</span>
              {rule.k === 'known' && !answering && <span className="hint deck-warn" role="status">With the ways you chose, learners turn cards over and match them but never answer, so no one can finish. Add a way with answers, such as Learn, or choose “Opened it”.</span>}
            </fieldset>
          )}
          <label className="deck-goal-in">Goal for learners
            <span className="hint">One sentence that says what the set is for. Learners see it above the cards. You can leave it empty.</span>
            <input value={goal} maxLength={GOAL_MAX} placeholder="For example: Learn these phrases before Friday’s speaking lesson." onChange={(e) => setGoal(e.target.value)} onBlur={keepGoal} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); keepGoal(); } }} />
          </label>
          <label className="deck-ask">Learners answer with
            <span className="seg small-seg" role="radiogroup" aria-label="Learners answer with">
              <button type="button" role="radio" aria-checked={use.ask === 'back'} className={use.ask === 'back' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'back' })}>The back</button>
              <button type="button" role="radio" aria-checked={use.ask === 'front'} className={use.ask === 'front' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'front' })}>The front</button>
            </span>
          </label>
          <span className="deck-preview-row">
            <button type="button" className="btn small-btn" onClick={() => setPreview(true)}><UiIcon name="videoEye" size={14} /> Preview what learners get</button>
            <span className="hint">The prompt, the sound and the answer of each card, in each way you chose.</span>
          </span>
          {preview && <DeckPreview deck={deck} use={use} onClose={() => setPreview(false)} />}
        </>
      )}
    </div>
  );
}

// What learners see, and the teacher's view of it. Only a learner studying on their own in a class
// saves to their record there. Pairs and groups sharing one device keep their progress on that
// device, apart from anyone's record. A teacher's preview (the editor, As a learner, the board, a
// lesson file) is kept only while it is open.
// title is the name learners know the cards by in the class (the item's title; the set's name in a
// lesson). closed says why learners can't open the cards now (hidden or locked), so no reminder is sent.
export function DeckPlayer({ deck, use: useIn, deckKey, classId, teacher, preview, title, closed }: { deck: Deck | null; use: Partial<DeckUse> | null; deckKey: string; classId?: string; teacher?: boolean; preview?: boolean; title?: string; closed?: string }) {
  const { user, profile } = useAuth();
  const use = useOf(useIn);
  const [tab, setTab] = useState<'progress' | 'learner'>('progress');
  if (!deck) return teacher ? <div className="ma-empty"><strong>No flashcard set yet</strong><span className="hint">Choose a set in the lesson editor to bring its cards in.</span></div> : null;
  if (!deck.cards.length) return <div className="ma-empty"><strong>No cards in this set yet</strong><span className="hint">{teacher ? 'Add cards to the set, then copy it again.' : 'Your teacher will add the cards.'}</span></div>;
  // Only cards with something on both sides are studied, counted and reported: a large set copied
  // without its pictures can leave a card with an empty side.
  const cards = deck.cards.filter((c) => bothSides(deck.cfg, c));
  const away = deck.cards.length - cards.length;
  const gone = away > 0 && <p className="hint deck-warn" role="note">{teacher || preview
    ? `${away === 1 ? '1 card is' : `${away} cards are`} left out because one side has nothing to show.${deck.trimmed ? ' The set is large, so its pictures and recordings weren’t copied.' : ''} Open the set to check, then copy it again.`
    : `${away === 1 ? '1 card has' : `${away} cards have`} nothing to show here, so ${away === 1 ? 'it’s' : 'they’re'} left out.`}</p>;
  if (!cards.length) return <div className="ma-empty"><strong>No cards to show here</strong>{gone}</div>;
  const uid = user?.uid;
  const learner = profile?.role === 'learner' && !teacher && !preview;
  const learnerId = learner ? profile.learnerId : '';
  const at = classId && uid && learner && use.who === 'individual' ? { path: ['classes', classId, 'deckProgress', deckDocId(deckKey, uid)], extra: { uid, learnerId, deckKey } } : null;
  const scope = teacher || preview ? 'preview' : use.who === 'groups' ? 'group' : 'own';
  const hub = (key: string) => <StudyHub key={key} set={`deck.${deckKey}`} cfg={deck.cfg} cards={cards} owner={false} modes={use.ways} at={key === 'learner' ? at : null} scope={key === 'learner' ? scope : 'preview'} ask={use.ask} title={deck.title} done={use.who === 'individual' ? use.done : undefined} />;
  const badge = <span className="deck-badge"><UiIcon name="groups" size={13} /> {whoLabel(use.who)}</span>;
  // The teacher's one sentence about what the set is for, above the cards.
  const goal = use.goal ? <p className="deck-goal"><span className="st-k">Goal</span> {use.goal}</p> : null;

  if (use.who === 'class') {
    const board = <>{gone}<p className="deck-note">{use.race ? 'To race with these cards, choose Activities, then Flashcards race while you teach live. Until then, show them on the board.' : 'Show this on the board. Ask the class, then turn the card over.'}</p>{hub('board')}<PictureCredits cards={deck.cards} /></>;
    // Cards for a race: each learner's race answers are in their flashcard records, so the teacher
    // can see them here beside the board.
    if (teacher && use.race && classId) {
      return (
        <div className="deck-play">
          <div className="deck-tabs">
            {badge}
            <span className="seg small-seg" role="tablist" aria-label="Flashcards view">
              <button type="button" role="tab" aria-selected={tab === 'progress'} className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}>Learners’ progress</button>
              <button type="button" role="tab" aria-selected={tab === 'learner'} className={tab === 'learner' ? 'on' : ''} onClick={() => setTab('learner')}>On the board</button>
            </span>
          </div>
          {goal}
          {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={cards} use={use} title={title || deck.title} closed={closed} /> : board}
        </div>
      );
    }
    if (teacher) return <div className="deck-play">{badge}{goal}{board}</div>;
    return (
      <div className="deck-play">
        {goal}
        {gone}
        <p className="deck-note">{use.race ? 'Your teacher runs a race with these cards in class. When it starts, the questions come to your phone. You can turn the cards over here to get ready.' : 'Your teacher shows these cards to the class. Look at the board and answer together. You can turn the cards over here too.'}</p>
        <div className="deck-grid">{cards.map((c) => <FlipOne key={c.id} cfg={deck.cfg} card={c} />)}</div>
        <PictureCredits cards={deck.cards} />
      </div>
    );
  }
  const note = use.who === 'groups' ? <p className="deck-note">Work with your partner or group on one device. Take turns: one of you reads the card, the others answer. Then turn it over and check.</p> : null;
  if (teacher && classId) {
    return (
      <div className="deck-play">
        <div className="deck-tabs">
          {badge}
          <span className="seg small-seg" role="tablist" aria-label="Flashcards view">
            <button type="button" role="tab" aria-selected={tab === 'progress'} className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}>Learners’ progress</button>
            <button type="button" role="tab" aria-selected={tab === 'learner'} className={tab === 'learner' ? 'on' : ''} onClick={() => setTab('learner')}>As a learner</button>
          </span>
        </div>
        {gone}
        {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={cards} use={use} title={title || deck.title} closed={closed} /> : <>{goal}{note}{hub('preview')}<PictureCredits cards={deck.cards} /></>}
      </div>
    );
  }
  // “Individual learners” is the teacher’s setting: a learner sees only what is said to them.
  return <div className="deck-play">{goal}{gone}{note}{hub('learner')}<PictureCredits cards={deck.cards} /></div>;
}

function FlipOne({ cfg, card }: { cfg: FlashConfig; card: Card }) {
  const [flip, setFlip] = useState(false);
  return <FlashCard cfg={cfg} card={card} flipped={flip} onFlip={() => setFlip((f) => !f)} />;
}
