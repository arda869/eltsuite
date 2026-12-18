import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { Wordmark } from '../components/Wordmark';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { lessonStyleOf } from '../lib/lessonStyle';
import { theme } from '../lib/themes';
import { DeckPlayer, DeckSetup } from './DeckPlayer';
import { useOf, wayLabel } from './deck';
import { doneLabel } from './classReport';
import './modes.css';

// A flashcard item in Classes, beside lessons, homework and exams. The teacher sets it up and sees
// each learner's progress; learners study the cards the ways the teacher chose.

const due = (ms?: number | null) => (ms ? new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

export function FlashItemTeacher({ c, item }: { c: ClassDoc | null; item: Item }) {
  const th = theme(c?.themeColor);
  const use = useOf(item.deckUse);
  const [setup, setSetup] = useState(!item.deck);
  const [error, setError] = useState('');
  const save = (patch: Partial<Item>) => updateItem(c?.id ?? '', item.id, patch).catch(() => setError('We couldn’t save that just now. Check your connection and try again.'));
  return (
    <div className="shell classes-shell deck-shell" data-lesson-style={lessonStyleOf(c)} style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }}>
      <TopBar>
        <nav aria-label="Breadcrumb" className="crumbs">
          <Link to={`/class/${c?.id ?? ''}`}>{c?.name ?? 'Class'}</Link>
          <span aria-hidden="true">/</span>
          <span className="here">{item.title}</span>
        </nav>
      </TopBar>
      <main className="deck-page">
        <header className="deck-page-h">
          <span className="kicker">Flashcards{item.due ? ` · due ${due(item.due)}` : ''}</span>
          <h1>{item.title}</h1>
          <p className="hint">{use.ways.map(wayLabel).join(' · ')}{item.hidden ? ' · hidden from learners' : ''}</p>
          {use.who === 'individual' && <p className="hint deck-page-done">Done means {doneLabel(use.done ?? { k: 'known' })}.</p>}
          <button type="button" className={'btn small-btn' + (setup ? ' on' : '')} aria-expanded={setup} onClick={() => setSetup((v) => !v)}>{setup ? 'Done' : 'Change the set or how it’s used'}</button>
        </header>
        {error && <p className="error" role="alert">{error}</p>}
        {setup && (
          <section className="deck-page-setup" aria-label="Set up">
            <DeckSetup deck={item.deck ?? null} use={item.deckUse ?? null} onDeck={(d) => void save({ deck: d, ...(item.deckUse ? {} : { deckUse: use }) })} onUse={(u) => void save({ deckUse: u })} />
          </section>
        )}
        {c && <DeckPlayer deck={item.deck ?? null} use={use} deckKey={'i_' + item.id} classId={c.id} teacher title={item.title} closed={item.hidden ? 'These cards are hidden from learners. Show them first, then send a reminder.' : item.locked ? 'These cards are locked. Unlock them first, then send a reminder.' : ''} />}
      </main>
    </div>
  );
}

export function FlashItemLearner({ c, item }: { c: ClassDoc | null; item: Item }) {
  const th = theme(c?.themeColor);
  return (
    <div className="shell lesson-shell deck-shell" data-lesson-style={lessonStyleOf(c)} style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }}>
      <header className="topbar">
        <Link to="/" style={{ textDecoration: 'none' }}><Wordmark /></Link>
        <nav aria-label="Breadcrumb" className="crumbs">
          <Link to="/">{c?.name ?? 'Home'}</Link>
          <span aria-hidden="true">/</span>
          <span className="here">{item.title}</span>
        </nav>
      </header>
      <main className="deck-page">
        <header className="deck-page-h">
          <span className="kicker">Flashcards{item.due ? ` · by ${due(item.due)}` : ''}</span>
          <h1>{item.title}</h1>
        </header>
        {item.locked
          ? <div className="ma-empty"><strong>These cards are locked</strong><span className="hint">You can open them when your teacher unlocks them.</span></div>
          : <DeckPlayer deck={item.deck ?? null} use={item.deckUse ?? null} deckKey={'i_' + item.id} classId={c?.id} />}
      </main>
    </div>
  );
}
