import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { addRows, type Card, type FlashConfig } from '../lib/flash';
import { newSharedDoc } from '../lib/sharedDocs';
import { UiIcon } from '../components/UiIcon';
import { FlashCard } from './FlashSet';
import { StudyHub } from './Modes';
import { known, learning, sidesOf, type Progress } from './study';
import { deckDocId, mySets, takeDeck, useOf, WAYS, WHO, whoLabel, type Deck, type DeckUse, type SetChoice } from './deck';
import './modes.css';

// One setup and one player for a flashcard set brought into a lesson (an element) or into a class
// (a flashcard item beside lessons, homework and exams). The teacher chooses the set, the ways to
// study and who works together; learners get only those ways, and the teacher sees each learner.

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
    if (ways.length) onUse({ ...use, ways: WAYS.map((w) => w.k).filter((w) => ways.includes(w)) });
  };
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
            {WAYS.map((w) => (
              <label key={w.k} className={'deck-way' + (use.ways.includes(w.k) ? ' on' : '')}>
                <input type="checkbox" checked={use.ways.includes(w.k)} disabled={use.ways.length === 1 && use.ways.includes(w.k)} onChange={() => toggle(w.k)} />
                <span><strong>{w.label}</strong><span className="hint">{w.about}</span></span>
              </label>
            ))}
          </fieldset>
          <fieldset className="deck-who">
            <legend>Play with</legend>
            <span className="seg small-seg" role="radiogroup" aria-label="Play with">
              {WHO.map((w) => <button key={w.k} type="button" role="radio" aria-checked={use.who === w.k} className={use.who === w.k ? 'on' : ''} onClick={() => onUse({ ...use, who: w.k })}>{w.label}</button>)}
            </span>
            <span className="hint">{WHO.find((w) => w.k === use.who)?.about}</span>
          </fieldset>
          <label className="deck-ask">Learners answer with
            <span className="seg small-seg" role="radiogroup" aria-label="Learners answer with">
              <button type="button" role="radio" aria-checked={use.ask === 'back'} className={use.ask === 'back' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'back' })}>The back</button>
              <button type="button" role="radio" aria-checked={use.ask === 'front'} className={use.ask === 'front' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'front' })}>The front</button>
            </span>
          </label>
        </>
      )}
    </div>
  );
}

// Each learner's progress on a deck in a class, for the teacher.
export function DeckResults({ classId, deckKey, cfg, cards }: { classId: string; deckKey: string; cfg: FlashConfig; cards: Card[] }) {
  const [rows, setRows] = useState<{ id: string; name: string; cards: Progress; updatedAt: number }[] | null>(null);
  useEffect(() => onSnapshot(query(collection(db, 'classes', classId, 'deckProgress'), where('deckKey', '==', deckKey)),
    (s) => setRows(s.docs.map((d) => ({ id: d.id, name: String(d.data().name || 'Learner'), cards: (d.data().cards ?? {}) as Progress, updatedAt: Number(d.data().updatedAt ?? 0) })).sort((a, b) => a.name.localeCompare(b.name))),
    () => setRows([])), [classId, deckKey]);
  const hardest = useMemo(() => {
    const wrong = new Map<string, number>();
    for (const r of rows ?? []) for (const [id, p] of Object.entries(r.cards)) if (p.wrong) wrong.set(id, (wrong.get(id) ?? 0) + p.wrong);
    return [...wrong.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ card: cards.find((c) => c.id === id), n })).filter((x) => x.card);
  }, [rows, cards]);
  if (!rows) return <p className="hint">One moment…</p>;
  if (!rows.length) return <div className="ma-empty"><strong>No one has studied these cards yet</strong><span className="hint">Learners appear here as they start, with how many cards they know.</span></div>;
  const total = cards.length || 1;
  return (
    <div className="deck-results">
      <ul className="deck-rows">
        {rows.map((r) => {
          const ids = cards.map((c) => c.id);
          const k = ids.filter((id) => known(r.cards[id])).length, l = ids.filter((id) => learning(r.cards[id])).length;
          return (
            <li key={r.id}>
              <span className="deck-name">{r.name}</span>
              <span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${(k / total) * 100}%` }} /><i className="l" style={{ width: `${(l / total) * 100}%` }} /></span>
              <span className="deck-n">{k} known · {l} still learning</span>
              <span className="hint">{r.updatedAt ? fmt(r.updatedAt) : ''}</span>
            </li>
          );
        })}
      </ul>
      {hardest.length > 0 && (
        <div className="deck-hard">
          <strong>Hardest cards</strong>
          <ol>{hardest.map(({ card, n }) => <li key={card!.id}><span>{sidesOf(cfg, card!).front || 'A picture card'}</span><span className="hint">{n} wrong</span></li>)}</ol>
        </div>
      )}
    </div>
  );
}

// What learners see, and the teacher's view of it. Outside a class (a lesson file, the editor's
// preview) progress stays on the device.
export function DeckPlayer({ deck, use: useIn, deckKey, classId, teacher }: { deck: Deck | null; use: Partial<DeckUse> | null; deckKey: string; classId?: string; teacher?: boolean }) {
  const { user, profile } = useAuth();
  const use = useOf(useIn);
  const [tab, setTab] = useState<'progress' | 'learner'>('progress');
  if (!deck) return teacher ? <div className="ma-empty"><strong>No flashcard set yet</strong><span className="hint">Choose a set in the lesson editor to bring its cards in.</span></div> : null;
  if (!deck.cards.length) return <div className="ma-empty"><strong>No cards in this set yet</strong><span className="hint">{teacher ? 'Add cards to the set, then copy it again.' : 'Your teacher will add the cards.'}</span></div>;
  const uid = user?.uid;
  const learnerId = profile?.role === 'learner' ? profile.learnerId : '';
  const at = classId && uid && !teacher ? { path: ['classes', classId, 'deckProgress', deckDocId(deckKey, uid)], extra: { uid, learnerId, deckKey } } : null;
  const hub = (key: string) => <StudyHub key={key} set={`deck.${deckKey}`} cfg={deck.cfg} cards={deck.cards} owner={false} modes={use.ways} at={key === 'learner' ? at : null} ask={use.ask} title={deck.title} />;
  const badge = <span className="deck-badge"><UiIcon name="groups" size={13} /> {whoLabel(use.who)}</span>;

  if (use.who === 'class') {
    if (teacher) return <div className="deck-play">{badge}<p className="deck-note">Show this on the board. Ask the class, then turn the card over.</p>{hub('board')}</div>;
    return (
      <div className="deck-play">
        {badge}
        <p className="deck-note">Your teacher shows these cards to the class. Look at the board and answer together. You can turn the cards over here too.</p>
        <div className="deck-grid">{deck.cards.map((c) => <FlipOne key={c.id} cfg={deck.cfg} card={c} />)}</div>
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
        {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={deck.cards} /> : <>{note}{hub('preview')}</>}
      </div>
    );
  }
  return <div className="deck-play">{badge}{note}{hub('learner')}</div>;
}

function FlipOne({ cfg, card }: { cfg: FlashConfig; card: Card }) {
  const [flip, setFlip] = useState(false);
  return <FlashCard cfg={cfg} card={card} flipped={flip} onFlip={() => setFlip((f) => !f)} />;
}
