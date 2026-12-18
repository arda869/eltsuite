import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { addRows, type Card, type FlashConfig } from '../lib/flash';
import { newSharedDoc } from '../lib/sharedDocs';
import { downloadCsv } from '../lib/survey';
import { UiIcon } from '../components/UiIcon';
import { FlashCard } from './FlashSet';
import { MODES, StudyHub } from './Modes';
import { known, learning, sidesOf, summarise, type Progress } from './study';
import { answersToCheck } from './scoring';
import { deckDocId, forWho, mySets, takeDeck, useOf, WAYS, WHO, whoLabel, type Deck, type DeckUse, type DeckWho, type SetChoice } from './deck';
import { DeckPreview, ListenNote } from './DeckPreview';
import { PictureCredits } from './SetPage';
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
  const [preview, setPreview] = useState(false);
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

// Each learner's progress on a deck in a class, for the teacher: who has opened it and when, how many
// cards they know, how they answered (what they said they know, right with help, right on their own:
// three separate numbers of cards), the ways they used, the words that are hardest for them and for
// the class, and who hasn't started. Progress saved before answers were kept this way is labelled as
// earlier progress. Only the class's teachers read deckProgress (firestore.rules).
type DeckRow = { id: string; uid: string; learnerId: string; name: string; cards: Progress; updatedAt: number; firstAt: number; lastAt: number; modes: Record<string, number> };
export function DeckResults({ classId, deckKey, cfg, cards, who }: { classId: string; deckKey: string; cfg: FlashConfig; cards: Card[]; who?: DeckWho }) {
  const [rows, setRows] = useState<DeckRow[] | null>(null);
  const [roster, setRoster] = useState<{ id: string; uid: string; name: string }[] | null>(null);
  useEffect(() => onSnapshot(query(collection(db, 'classes', classId, 'deckProgress'), where('deckKey', '==', deckKey)),
    (s) => setRows(s.docs.map((d) => {
      const x = d.data();
      return { id: d.id, uid: String(x.uid ?? ''), learnerId: String(x.learnerId ?? ''), name: String(x.name || 'Learner'), cards: (x.cards ?? {}) as Progress, updatedAt: Number(x.updatedAt ?? 0), firstAt: Number(x.firstAt ?? 0), lastAt: Number(x.lastAt ?? x.updatedAt ?? 0), modes: (x.modes ?? {}) as Record<string, number> };
    }).sort((a, b) => a.name.localeCompare(b.name))),
    () => setRows([])), [classId, deckKey]);
  useEffect(() => onSnapshot(collection(db, 'classes', classId, 'learners'),
    (s) => setRoster(s.docs.map((d) => ({ id: d.id, uid: String(d.data().authUid ?? ''), name: String(d.data().displayName || 'A learner') })).filter((l) => !l.id.startsWith('preview'))),
    () => setRoster([])), [classId]);
  const ids = useMemo(() => cards.map((c) => c.id), [cards]);
  const front = (id: string) => { const c = cards.find((x) => x.id === id); return c ? sidesOf(cfg, c).front || 'A picture card' : ''; };
  // The class's hardest words: the share of answers that were wrong, for cards answered at least twice.
  const hardest = useMemo(() => {
    const tally = new Map<string, { wrong: number; all: number }>();
    for (const r of rows ?? []) for (const [id, p] of Object.entries(r.cards)) {
      if (!ids.includes(id)) continue;
      const t = tally.get(id) ?? { wrong: 0, all: 0 };
      t.wrong += p.wrong ?? 0; t.all += (p.wrong ?? 0) + (p.right ?? 0);
      tally.set(id, t);
    }
    return [...tally.entries()].filter(([, t]) => t.wrong > 0 && t.all >= 2).map(([id, t]) => ({ id, pct: Math.round((t.wrong / t.all) * 100) })).sort((a, b) => b.pct - a.pct).slice(0, 5);
  }, [rows, ids]);
  if (!rows || !roster) return <p className="hint">One moment…</p>;
  // The class list has the learner's name as their teacher knows it; the saved name is a fallback.
  const named = rows.map((r) => ({ ...r, name: roster.find((l) => (r.learnerId && l.id === r.learnerId) || (r.uid && l.uid === r.uid))?.name ?? r.name })).sort((a, b) => a.name.localeCompare(b.name));
  const total = cards.length || 1;
  const knownOf = (r: DeckRow) => ids.filter((id) => known(r.cards[id])).length;
  const sumOf = (r: DeckRow) => summarise(r.cards, ids);
  const hardFor = (r: DeckRow) => Object.entries(r.cards).filter(([id, p]) => ids.includes(id) && (p.wrong ?? 0) > 0).sort((a, b) => (b[1].wrong ?? 0) - (a[1].wrong ?? 0)).slice(0, 2).map(([id]) => front(id));
  const modesOf = (r: DeckRow) => MODES.filter((m) => r.modes[m.k]).map((m) => m.label);
  const started = new Set(rows.flatMap((r) => [r.uid, r.learnerId]).filter(Boolean));
  const notStarted = roster.filter((l) => !started.has(l.id) && !started.has(l.uid));
  const classSize = Math.max(roster.length, rows.length);
  const done = rows.filter((r) => knownOf(r) === cards.length).length;
  const csv = () => {
    const cell = (v: string | number) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    const lines = [['Learner', 'First opened', 'Last opened', 'Cards known', 'Said they know', 'Right with help', 'Right on their own', 'Earlier progress', 'Marked right themselves', 'Nearly right', 'Not answered', 'Cards', 'Ways used', 'Hardest for them'],
      ...named.map((r) => { const m = sumOf(r); return [r.name, r.firstAt ? new Date(r.firstAt).toISOString().slice(0, 10) : '', r.lastAt ? new Date(r.lastAt).toISOString().slice(0, 10) : '', m.known, m.confidence, m.assisted, m.unaided, m.earlier, m.override, m.near, m.skipped, cards.length, modesOf(r).join('; '), hardFor(r).join('; ')]; }),
      ...notStarted.map((l) => [l.name, '', '', 0, 0, 0, 0, 0, 0, 0, 0, cards.length, '', ''])];
    downloadCsv('Flashcard progress', lines.map((l) => l.map(cell).join(',')).join('\n'));
  };
  const groups = who === 'groups' && <p className="deck-note">Pairs and groups share one device, so their practice isn’t saved to any learner. To see each learner here, set the cards for individual learners.</p>;
  if (!rows.length) {
    return (
      <div className="ma-empty">
        {who === 'groups' ? <>
          <strong>Pairs and groups aren’t shown here</strong>
          <span className="hint">They share one device, so their practice isn’t saved to any learner. To see each learner here, set the cards for individual learners.</span>
        </> : <>
          <strong>No one has studied these cards yet</strong>
          <span className="hint">{roster.length ? `${roster.length === 1 ? 'Your learner appears' : `All ${roster.length} learners appear`} here as they start, with how many cards they know.` : 'Learners appear here as they start, with how many cards they know.'}</span>
        </>}
      </div>
    );
  }
  return (
    <div className="deck-results">
      <div className="deck-sum">
        <ul aria-label="This set in the class">
          <li><b>{rows.length} of {classSize}</b> have opened it</li>
          <li><b>{done} of {classSize}</b> know every card</li>
          <li><b>{cards.length}</b> {cards.length === 1 ? 'card' : 'cards'}</li>
        </ul>
        <button type="button" className="btn small-btn" onClick={csv}>Download as CSV</button>
      </div>
      {groups}
      <div className="deck-main">
        <div className="deck-tablewrap" role="region" aria-label="Each learner’s progress" tabIndex={0}>
        <table className="deck-table">
          <thead><tr><th scope="col">Learner</th><th scope="col">Last opened</th><th scope="col">Cards known</th><th scope="col" className="deck-num">Said they know</th><th scope="col" className="deck-num">Right with help</th><th scope="col" className="deck-num">Right on their own</th><th scope="col">Ways used</th><th scope="col">Hardest for them</th></tr></thead>
          <tbody>
            {named.map((r) => {
              const m = sumOf(r), k = m.known, l = ids.filter((id) => learning(r.cards[id])).length;
              return (
                <tr key={r.id}>
                  <th scope="row" className="deck-name">{r.name}</th>
                  <td className="hint">{r.lastAt ? fmt(r.lastAt) : ''}</td>
                  <td>
                    <span className="deck-known">
                      <span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${(k / total) * 100}%` }} /><i className="l" style={{ width: `${(l / total) * 100}%` }} /></span>
                      <span className="deck-n">{k} of {cards.length}</span>
                    </span>
                    {m.earlier > 0 && <span className="deck-earlier">Earlier progress: {m.earlier} {m.earlier === 1 ? 'card' : 'cards'}</span>}
                  </td>
                  <td className="deck-num" data-k="Said they know">{m.confidence}</td>
                  <td className="deck-num" data-k="Right with help">{m.assisted}</td>
                  <td className="deck-num" data-k="Right on their own">{m.unaided}</td>
                  <td className="deck-ways">{modesOf(r).join(', ') || <span className="hint">None yet</span>}</td>
                  <td className="deck-hardfor">{hardFor(r).join(', ') || <span className="hint">None</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="deck-foot">
          <p className="hint">A card is known when it has been answered right twice in a row in Learn, Write, Spell or Test. “I know it” in Flashcards and the ratings in Review count as Said they know. Right with help means choices were on screen or the answer had been shown. The numbers are cards.</p>
          {named.some((r) => sumOf(r).earlier > 0) && <p className="hint">Earlier progress was saved before ELT Suite kept how each card was answered. It counts in Cards known as it was saved, but we can’t say whether it was with help or on their own.</p>}
        </div>
        </div>
        <aside className="deck-side">
          {hardest.length > 0 && (
            <div className="deck-hard">
              <strong>Hardest in this class</strong>
              <ol>{hardest.map((h) => <li key={h.id}><span>{front(h.id)}</span><span className="hint">{h.pct}% wrong</span></li>)}</ol>
            </div>
          )}
          {notStarted.length > 0 && (
            <div className="deck-hard deck-not">
              <strong>Not started</strong>
              <p className="hint">{listNames(notStarted.map((l) => l.name))} {notStarted.length === 1 ? 'hasn’t' : 'haven’t'} opened the set yet.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
const listNames = (n: string[]) => (n.length <= 1 ? n.join('') : n.length <= 4 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : `${n.slice(0, 3).join(', ')} and ${n.length - 3} more`);

// What learners see, and the teacher's view of it. Only a learner studying on their own in a class
// saves to their record there. Pairs and groups sharing one device keep their progress on that
// device, apart from anyone's record. A teacher's preview (the editor, As a learner, the board, a
// lesson file) is kept only while it is open.
export function DeckPlayer({ deck, use: useIn, deckKey, classId, teacher, preview }: { deck: Deck | null; use: Partial<DeckUse> | null; deckKey: string; classId?: string; teacher?: boolean; preview?: boolean }) {
  const { user, profile } = useAuth();
  const use = useOf(useIn);
  const [tab, setTab] = useState<'progress' | 'learner'>('progress');
  if (!deck) return teacher ? <div className="ma-empty"><strong>No flashcard set yet</strong><span className="hint">Choose a set in the lesson editor to bring its cards in.</span></div> : null;
  if (!deck.cards.length) return <div className="ma-empty"><strong>No cards in this set yet</strong><span className="hint">{teacher ? 'Add cards to the set, then copy it again.' : 'Your teacher will add the cards.'}</span></div>;
  const uid = user?.uid;
  const learner = profile?.role === 'learner' && !teacher && !preview;
  const learnerId = learner ? profile.learnerId : '';
  const at = classId && uid && learner && use.who === 'individual' ? { path: ['classes', classId, 'deckProgress', deckDocId(deckKey, uid)], extra: { uid, learnerId, deckKey } } : null;
  const scope = teacher || preview ? 'preview' : use.who === 'groups' ? 'group' : 'own';
  const hub = (key: string) => <StudyHub key={key} set={`deck.${deckKey}`} cfg={deck.cfg} cards={deck.cards} owner={false} modes={use.ways} at={key === 'learner' ? at : null} scope={key === 'learner' ? scope : 'preview'} ask={use.ask} title={deck.title} />;
  const badge = <span className="deck-badge"><UiIcon name="groups" size={13} /> {whoLabel(use.who)}</span>;

  if (use.who === 'class') {
    if (teacher) return <div className="deck-play">{badge}<p className="deck-note">Show this on the board. Ask the class, then turn the card over.</p>{hub('board')}<PictureCredits cards={deck.cards} /></div>;
    return (
      <div className="deck-play">
        {badge}
        <p className="deck-note">Your teacher shows these cards to the class. Look at the board and answer together. You can turn the cards over here too.</p>
        <div className="deck-grid">{deck.cards.map((c) => <FlipOne key={c.id} cfg={deck.cfg} card={c} />)}</div>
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
        {tab === 'progress' ? <DeckResults classId={classId} deckKey={deckKey} cfg={deck.cfg} cards={deck.cards} who={use.who} /> : <>{note}{hub('preview')}<PictureCredits cards={deck.cards} /></>}
      </div>
    );
  }
  return <div className="deck-play">{badge}{note}{hub('learner')}<PictureCredits cards={deck.cards} /></div>;
}

function FlipOne({ cfg, card }: { cfg: FlashConfig; card: Card }) {
  const [flip, setFlip] = useState(false);
  return <FlashCard cfg={cfg} card={card} flipped={flip} onFlip={() => setFlip((f) => !f)} />;
}
