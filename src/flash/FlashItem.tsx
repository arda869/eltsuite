import { useState } from 'react';
import { LearnerBar } from '../components/LearnerBar';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { FILE_LOOK } from '../components/suiteIcons';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { DeckPlayer, DeckSetup } from './DeckPlayer';
import { useOf } from './deck';
import './modes.css';
import './deck-use.css';
import './deck-class.css';

// A flashcard item in Classes, one kind of self-practice. The teacher sees each learner's progress, with the set and
// how it is used in the pane at the right; learners study the cards the ways the teacher chose.

const day = (ms: number) => new Date(ms).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ');
// Flashcards keep their own colour wherever they are opened.
const colour = { ['--accent' as string]: FILE_LOOK.flash.colour };

export function FlashItemTeacher({ c, item }: { c: ClassDoc | null; item: Item }) {
  const use = useOf(item.deckUse);
  const panels = usePanels('ll.deckPane', 1100);
  const [learner, setLearner] = useState(false);
  const [error, setError] = useState('');
  const save = (patch: Partial<Item>) => updateItem(c?.id ?? '', item.id, patch).catch(() => setError('We couldn’t save that just now. Check your connection and try again.'));
  const note = [item.due ? `Practise by ${day(item.due)}` : '', item.hidden ? 'Hidden from learners' : item.locked ? 'Locked' : ''].filter(Boolean).join('. ');
  return (
    <div className="shell deck-shell deck-file side-pane-shell" style={colour}>
      <TopBar file look={FILE_LOOK.flash} title={item.title} path={[{ label: 'Classes', to: '/classes' }, { label: c?.name ?? 'Class', to: `/class/${c?.id ?? ''}` }]}>
        {item.deck && <button type="button" aria-label="As a learner" className={'btn deck-eye' + (learner ? ' on' : '')} aria-pressed={learner} onClick={() => setLearner((v) => !v)}><UiIcon name="eye" size={16} /> <span>As a learner</span></button>}
        {panels.compact && <button type="button" className="icon-btn deck-how" aria-label="How it’s used" aria-expanded={panels.right} onClick={panels.toggleRight}><UiIcon name="settings" size={18} /></button>}
      </TopBar>
      <SidePaneLayout panels={panels} label="How it’s used" tabs={[['use', 'How it’s used']]} tab="use" pane={
        <DeckSetup deck={item.deck ?? null} use={item.deckUse ?? null} onDeck={(d) => void save({ deck: d, ...(item.deckUse ? {} : { deckUse: use }) })} onUse={(u) => void save({ deckUse: u })} />
      }>
        <main className="deck-page">
          {error && <p className="error" role="alert">{error}</p>}
          {note && !learner && <p className="deck-when">{note}</p>}
          {!item.deck ? <div className="ma-empty"><strong>No flashcard set yet</strong><span className="hint">Choose a set at the right to bring its cards in.</span></div>
            : c && <DeckPlayer deck={item.deck} use={use} deckKey={'i_' + item.id} classId={c.id} teacher title={item.title} view={learner ? 'learner' : 'progress'} closed={item.hidden ? 'These cards are hidden from learners. Show them first, then send a reminder.' : item.locked ? 'These cards are locked. Unlock them first, then send a reminder.' : ''} />}
        </main>
      </SidePaneLayout>
    </div>
  );
}

export function FlashItemLearner({ c, item }: { c: ClassDoc | null; item: Item }) {
  return (
    <div className="shell lesson-shell deck-shell is-learner" style={colour}>
      <LearnerBar classId={c?.id ?? ''} c={c} title={item.title} inside back={{ label: 'Home', to: '/' }} />
      <main className="deck-page">
        <h1 className="sr-only">{item.title}</h1>
        {item.locked
          ? <div className="ma-empty"><strong>These cards are closed for now</strong><span className="hint">You can go on when your teacher opens them again. What you practised is kept.</span></div>
          : <>
            {item.due && <p className="deck-when">Practise by {day(item.due)}</p>}
            <DeckPlayer deck={item.deck ?? null} use={item.deckUse ?? null} deckKey={'i_' + item.id} classId={c?.id} />
          </>}
      </main>
    </div>
  );
}
