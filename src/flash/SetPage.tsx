import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import { addItem, type Item } from '../lib/classes';
import { plainOf, type Card, type FlashConfig } from '../lib/flash';
import { UiIcon } from '../components/UiIcon';
import { AiButton, AiMark, CreditCost } from '../components/AiMark';
import { onBackdrop } from '../lib/ask';
import { known, learning, listening, play, sidesOf, strengthOf, useProgress, useVoice } from './study';
import { Words } from './CardText';
import { MODES, studyOptions, type Mode } from './Modes';
import { reviewPlan } from './review';
import { takeDeck, WAYS, type DeckUse } from './deck';

// The top of a flashcard set (board 19 C): its name and where it is shared, the ways to study as
// tiles, then the words with a star, the picture, the sound and how well each is known.

export const TILE_MODES: Mode[] = ['flashcards', 'learn', 'write', 'spell', 'test', 'match'];
const TILE_ABOUT: Partial<Record<Mode, string>> = {
  flashcards: 'Flip and listen',
  learn: 'Until each card is right twice',
  write: 'Type the word',
  spell: 'Hear it, type it',
  test: 'A quickly marked test',
  match: 'Pairs against the clock',
};

export type SharedIn = { classId: string; className: string; itemId: string; due: number | null };

// The classes this set has been given to: flashcard items in the teacher's classes that copied it.
export function useSharedIn(setId: string): SharedIn[] {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const [rows, setRows] = useState<SharedIn[]>([]);
  const key = (classes ?? []).map((c) => c.id).join(',');
  useEffect(() => {
    if (!classes?.length) { setRows([]); return; }
    let stop = false;
    void Promise.all(classes.map((c) => getDocs(query(collection(db, 'classes', c.id, 'items'), where('deck.setId', '==', setId))).then(
      (s) => s.docs.map((d) => ({ classId: c.id, className: c.name, itemId: d.id, due: (d.data() as Item).due ?? null })),
      () => [] as SharedIn[],
    ))).then((l) => { if (!stop) setRows(l.flat()); });
    return () => { stop = true; };
  }, [setId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long' });

export function SetHead({ set, title, cards, canEdit, shared, onShare, onPrint, onImport, onAdd, onAsk, onFill, starred }: {
  set: string; title: string; cards: Card[]; canEdit: boolean; shared: SharedIn[]; starred: number;
  onShare: () => void; onPrint: React.ReactNode; onImport: () => void; onAdd: () => void;
  // Given where AI is offered to this teacher: drafts of new cards, and suggestions for these ones.
  onAsk?: () => void; onFill?: () => void;
}) {
  void set;
  return (
    <header className="fsx-head">
      <div className="fsx-title">
        <h2>{title || 'Untitled flashcards'}</h2>
        <div className="fsx-meta">
          <span className="fsx-pill">{cards.length} {cards.length === 1 ? 'card' : 'cards'}</span>
          {shared.map((s) => (
            <a key={s.itemId} className="fsx-pill on" href={`/class/${s.classId}/lesson/${s.itemId}`}>Shared with {s.className}{s.due ? ` · due ${day(s.due)}` : ''}</a>
          ))}
          {starred > 0 && <span className="fsx-pill"><UiIcon name="star" size={12} /> {starred} starred</span>}
        </div>
      </div>
      <div className="fsx-acts">
        {onPrint}
        {canEdit && <button type="button" className="btn" onClick={onImport}><UiIcon name="import" size={15} /> Import</button>}
        {canEdit && <button type="button" className="btn" onClick={onAdd}>+ Add a card</button>}
        {canEdit && onAsk && cards.length > 0 && <AiButton type="button" className="btn" onClick={onAsk}>Ask AI</AiButton>}
        {canEdit && onFill && cards.length > 0 && <AiButton type="button" className="btn" onClick={onFill}>Fill with AI</AiButton>}
        {canEdit && cards.length > 0 && <button type="button" className="btn primary" onClick={onShare}><UiIcon name="groups" size={15} /> Share with a class</button>}
      </div>
    </header>
  );
}

export function ModeTiles({ set, cfg, cards, onStudy }: { set: string; cfg: FlashConfig; cards: Card[]; onStudy: (m: Mode) => void }) {
  const { progress } = useProgress(set);
  // Listen and write: each card's recording, else a voice on this device; with neither it is off, and says why.
  const voice = useVoice();
  const heard = listening(cfg, cards, voice);
  let k = 0, l = 0;
  for (const c of cards) { const p = progress[c.id]; if (known(p)) k++; else if (learning(p)) l++; }
  // The same rule as the cards Review opens, starred cards only when the learner studies those.
  const d = reviewPlan(cards, progress, { starred: studyOptions().starred }).due.length;
  return (
    <nav className="fsx-modes" aria-label="Ways to study">
      <span className="fsx-modes-k">How to study{k + l ? ` · ${k} of ${cards.length} known` : ''}{d ? ` · ${d} due now` : ''}{d > 0 && <button type="button" className="fsx-due" onClick={() => onStudy('review')}>Review them</button>}</span>
      <div className="fsx-tiles">
        {TILE_MODES.map((m) => {
          const meta = MODES.find((x) => x.k === m)!;
          const off = (m === 'match' && cards.length < 2) || (m === 'spell' && !heard.on);
          return (
            <button key={m} type="button" className={'fsx-tile m-' + m} disabled={off} onClick={() => onStudy(m)}>
              <span className="fsx-tile-ic"><UiIcon name={meta.icon} size={16} /></span>
              <strong>{meta.label}</strong>
              <span>{m === 'spell' && !heard.on ? 'Off on this device' : TILE_ABOUT[m]}</span>
            </button>
          );
        })}
      </div>
      {!heard.on && heard.why && <p className="hint fsx-off" role="note">{MODES.find((x) => x.k === 'spell')!.label} is off. {heard.why} Add recordings to the cards, or open the set on a device with an English voice.</p>}
    </nav>
  );
}

// The words as rows. Stars are the reader's own; the bar shows how well they know each card.
// Who made the pictures that came from Wikimedia Commons, wherever the cards are listed.
export function PictureCredits({ cards }: { cards: Card[] }) {
  const credits = [...new Set(cards.map((c) => c.credit).filter((c): c is string => !!c))];
  if (!credits.length) return null;
  return <p className="fsx-credits"><strong>Picture credits.</strong> {credits.join(' · ')}</p>;
}

export function WordList({ set, cfg, cards, onOpen }: { set: string; cfg: FlashConfig; cards: Card[]; onOpen?: (id: string) => void }) {
  const { progress, star } = useProgress(set);
  const voice = useVoice();
  const audioField = cfg.fields.find((f) => f.type === 'audio');
  const picField = cfg.fields.find((f) => f.type === 'image');
  return (
    <div className="fsx-words" role="table" aria-label="The words">
      <div className="fsx-row fsx-row-h" role="row">
        <span role="columnheader"><span className="sr-only">Star</span></span>
        <span role="columnheader">Word</span>
        <span role="columnheader">Meaning</span>
        <span role="columnheader">Picture</span>
        <span role="columnheader">Sound</span>
        <span role="columnheader">Known</span>
      </div>
      {cards.map((c) => {
        const s = sidesOf(cfg, c);
        const p = progress[c.id];
        const strength = strengthOf(p);
        const pic = picField ? (typeof c.f[picField.id] === 'string' ? (c.f[picField.id] as string) : '') : s.frontPic || s.backPic || '';
        const rec = audioField ? (typeof c.f[audioField.id] === 'string' ? (c.f[audioField.id] as string) : '') : '';
        return (
          <div key={c.id} className="fsx-row" role="row">
            <span role="cell"><button type="button" className={'st-star' + (p?.star ? ' on' : '')} aria-pressed={!!p?.star} aria-label={p?.star ? `Starred: ${s.front}. Remove the star` : `Star ${s.front}`} onClick={() => star(c.id)}><UiIcon name="star" size={15} /></button></span>
            <span role="cell" className="fsx-w">{onOpen ? <button type="button" className="fsx-link" onClick={() => onOpen(c.id)}>{s.front ? <Words t={s.front} doc={s.frontDoc} /> : 'Untitled card'}</button> : <Words t={s.front} doc={s.frontDoc} />}</span>
            <span role="cell" className="fsx-m">{s.back ? <Words t={s.back} doc={s.backDoc} /> : plainOf(c.f.meaning ?? null)}</span>
            <span role="cell">{pic ? <img className="fsx-pic" src={pic} alt="" /> : <span className="fsx-none" aria-label="No picture">–</span>}</span>
            <span role="cell">
              {rec || (s.front && voice) ? (
                <button type="button" className="fsx-sound" onClick={() => play({ text: s.front, audio: rec || s.frontAudio }, 'en-GB')}>
                  <UiIcon name="beep" size={13} /> {rec ? 'Your recording' : 'Read aloud'}
                </button>
              ) : <span className="fsx-none">–</span>}
            </span>
            <span role="cell"><span className="fsx-known" role="img" aria-label={known(p) ? 'Known' : learning(p) ? 'Still learning' : 'Not started'}><i style={{ width: `${Math.round(strength * 100)}%` }} /></span></span>
          </div>
        );
      })}
      <PictureCredits cards={cards} />
    </div>
  );
}

// Ways to start a set (board 19 G).
export function StartSet({ onPaste, onQuizlet, onAsk }: { onPaste: () => void; onQuizlet: () => void; onAsk?: () => void }) {
  return (
    <section className="fsx-start" aria-labelledby="fsx-start-h">
      <h3 id="fsx-start-h">No cards yet. Add your first words.</h3>
      <div className="fsx-start-g">
        <button type="button" className="fsx-start-c" onClick={onPaste}>
          <span className="fsx-tile-ic"><UiIcon name="paste" size={16} /></span>
          <strong>Paste a list</strong>
          <span>From a document or a spreadsheet. Word, a tab or a dash, then the meaning, one card on each line.</span>
        </button>
        <button type="button" className="fsx-start-c" onClick={onQuizlet}>
          <span className="fsx-tile-ic"><UiIcon name="import" size={16} /></span>
          <strong>Bring a Quizlet set</strong>
          <span>Export the set from Quizlet, then paste the text here. The words and meanings come with it.</span>
        </button>
        {onAsk && (
          <button type="button" className="fsx-start-c" onClick={onAsk}>
            <span className="fsx-tile-ic"><AiMark size={18} /></span>
            <strong>Ask AI</strong>
            <span>“Travel phrases for a weekend away, with examples.” Shown for checking, then added. <CreditCost credits={1} /></span>
          </button>
        )}
      </div>
      <p className="hint">You can also add cards one by one with + Add a card, or paste rows into the table. To make cards from a lesson, open it and choose Make flashcards… in its More menu.</p>
    </section>
  );
}

// Share a set with one or more classes (board 19 D). Each class gets a flashcards item with a copy of
// the cards, under its lessons, so learners see it in To do while it's due.
export function ShareDialog({ set, title, onClose }: { set: string; title: string; onClose: () => void }) {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const live = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]);
  const [pick, setPick] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const [ways, setWays] = useState<DeckUse['ways']>(['flashcards', 'learn', 'match', 'write', 'spell']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string[] | null>(null);
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleWay = (k: Mode) => setWays((w) => (w.includes(k) ? (w.length > 1 ? w.filter((x) => x !== k) : w) : WAYS.map((x) => x.k).filter((x) => x === k || w.includes(x))));
  async function share() {
    if (!pick.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const deck = await takeDeck(set);
      const at = due ? new Date(due + 'T23:59').getTime() : null;
      for (const id of pick) {
        const items = await getDocs(collection(db, 'classes', id, 'items'));
        await addItem(id, null, title || 'Flashcards', items.size, 'flashcards', at, { deck, deckUse: { ways, who: 'individual', ask: 'back' } });
      }
      setDone(pick.map((id) => live.find((c) => c.id === id)?.name ?? 'the class'));
    } catch {
      setError('We couldn’t share the set just now. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog fsx-share" role="dialog" aria-modal="true" aria-labelledby="fsx-share-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="fsx-share-h">Share “{title || 'Flashcards'}” with a class</h2>
        {done ? (
          <>
            <p role="status">Shared with {done.join(' and ')}. Learners find it in their class under To do.</p>
            <div className="dialog-actions"><button type="button" className="btn primary" onClick={onClose}>Done</button></div>
          </>
        ) : (
          <>
            <fieldset className="fsx-share-f">
              <legend>Which classes?</legend>
              {!classes ? <span className="hint">One moment…</span> : !live.length ? <span className="hint">No classes yet. Make a class first, then share the set with it.</span> : (
                <div className="fsx-share-cls">
                  {live.map((c) => (
                    <label key={c.id} className={'fsx-cls' + (pick.includes(c.id) ? ' on' : '')}>
                      <input type="checkbox" checked={pick.includes(c.id)} onChange={() => toggle(c.id)} />
                      <span><strong>{c.name}</strong><span className="hint">{c.level}</span></span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <label className="fsx-share-f">Practise by (optional)
              <input type="date" className="fs-in" value={due} onChange={(e) => setDue(e.target.value)} />
              <span className="hint">Learners see it in To do until then.</span>
            </label>
            <fieldset className="fsx-share-f">
              <legend>Ways learners can use</legend>
              <div className="fsx-chips">
                {WAYS.map((w) => (
                  <button key={w.k} type="button" className={'fsx-chip' + (ways.includes(w.k) ? ' on' : '')} aria-pressed={ways.includes(w.k)} onClick={() => toggleWay(w.k)}>{MODES.find((m) => m.k === w.k)?.label ?? w.label}</button>
                ))}
              </div>
            </fieldset>
            <p className="hint">The set stays yours. Learners practise a copy of it, so they can’t change it. You see who has practised in the class.</p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={!pick.length || busy} onClick={() => void share()}>{busy ? 'Sharing…' : 'Share with the class'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
