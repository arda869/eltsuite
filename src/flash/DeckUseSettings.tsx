import { useEffect, useState } from 'react';
import { Select } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { TEST_PCTS } from './classReport';
import { forWho, GOAL_MAX, WAYS, WHO, type Deck, type DeckUse, type DeckWho, type DoneRule } from './deck';
import { DeckPreview, ListenNote } from './DeckPreview';
import './deck-use.css';

// How a set is used, in one part for every place that asks: the window that shares a set, the class page of a set,
// self-practice in a class and the cards in a lesson. Every change is kept as it is made.

const DONE: { v: DoneRule['k']; label: string }[] = [{ v: 'known', label: 'Every card is right on two days' }, { v: 'test', label: 'A score in Test' }, { v: 'opened', label: 'They open the set' }];

/** The same settings in one line, for a fold that is closed. */
export const useInWords = (use: DeckUse) => {
  const done = use.done?.k ?? 'known';
  const ways = WAYS.filter((w) => use.ways.includes(w.k)).map((w) => w.label);
  return `${ways.length > 1 ? `${ways.slice(0, -1).join(', ')} and ${ways[ways.length - 1]}` : ways[0]}${use.who === 'individual' ? `. Done when ${done === 'known' ? 'every card is right on two days' : done === 'opened' ? 'they open the set' : `they get ${use.done?.k === 'test' ? use.done.pct : 80}% in Test`}` : ''}`;
};

export function DeckUseSettings({ deck, use, onUse }: { deck: Deck | null; use: DeckUse; onUse: (u: DeckUse) => void }) {
  const [preview, setPreview] = useState(false);
  // The goal is saved when the teacher leaves the box, so typing isn't a save for each letter.
  const [goal, setGoal] = useState(use.goal ?? '');
  useEffect(() => { setGoal(use.goal ?? ''); }, [use.goal]);
  const keepGoal = () => { const g = goal.trim().slice(0, GOAL_MAX); if (g !== (use.goal ?? '')) { const { goal: _was, ...rest } = use; onUse(g ? { ...rest, goal: g } : rest); } };
  const inOrder = (ways: DeckUse['ways']) => WAYS.map((w) => w.k).filter((w) => ways.includes(w));
  const toggle = (k: DeckUse['ways'][number]) => {
    const ways = use.ways.includes(k) ? use.ways.filter((w) => w !== k) : [...use.ways, k];
    // Without Test, a Test score can't be what counts as done: back to every card right on two days.
    if (ways.length) onUse({ ...use, ways: inOrder(ways), ...(use.done?.k === 'test' && !ways.includes('test') ? { done: { k: 'known' } as DoneRule } : {}) });
  };
  const rule: DoneRule = use.done ?? { k: 'known' };
  // Choosing a Test score turns Test on, so learners can reach it.
  const setRule = (r: DoneRule) => onUse({ ...use, done: r, ...(r.k === 'test' && !use.ways.includes('test') ? { ways: inOrder([...use.ways, 'test']) } : {}) });
  const answering = use.ways.some((w) => ['learn', 'write', 'spell', 'test'].includes(w));
  return (
    <div className="du">
      <label className="du-f"><span>Goal for learners</span>
        <textarea rows={2} className="fs-in" value={goal} maxLength={GOAL_MAX} placeholder="Learn these before Friday’s lesson" onChange={(e) => setGoal(e.target.value)} onBlur={keepGoal} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); keepGoal(); } }} />
      </label>
      <fieldset className="du-f">
        <legend>Ways to practise</legend>
        <div className="du-ways">
          {WAYS.filter((w) => forWho(w.k, use.who)).map((w) => {
            const on = use.ways.includes(w.k);
            return <button key={w.k} type="button" className={'du-way' + (on ? ' on' : '')} aria-pressed={on} data-tip={w.about} onClick={() => toggle(w.k)}>{on && <UiIcon name="check" size={14} />}{w.label}</button>;
          })}
        </div>
        {deck && use.ways.includes('spell') && <span className="hint du-listen"><ListenNote deck={deck} /></span>}
      </fieldset>
      <div className="du-f"><span>Interaction</span>
        <Select value={use.who} label="Interaction" options={[...WHO].reverse().map((w) => ({ v: w.k, label: w.label }))} onChange={(who: DeckWho) => onUse({ ...use, who })} />
        {use.who === 'groups' && <span className="hint">One device for each pair or group, so their practice isn’t added to any learner’s progress.</span>}
      </div>
      {use.who === 'individual' && (
        <div className="du-f"><span>A learner has finished when</span>
          <span className="du-two">
            <Select value={rule.k} label="A learner has finished when" options={DONE} onChange={(k: DoneRule['k']) => setRule(k === 'test' ? { k, pct: 80 } : { k })} />
            {rule.k === 'test' && <Select value={String(rule.pct)} label="Score to reach" className="du-pct" options={[...new Set([...TEST_PCTS, rule.pct])].sort((a, b) => a - b).map((p) => ({ v: String(p), label: `${p}%` }))} onChange={(p) => setRule({ k: 'test', pct: Number(p) })} />}
          </span>
          {rule.k === 'known' && !answering && <span className="hint" role="status">Learners can’t finish, because none of these activities ask for an answer. Add Learn, Write, Spell or Test.</span>}
        </div>
      )}
      <div className="du-f"><span>How learners answer</span>
        <span className="seg" role="radiogroup" aria-label="How learners answer">
          <button type="button" role="radio" aria-checked={use.ask === 'back'} className={use.ask === 'back' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'back' })}>The back</button>
          <button type="button" role="radio" aria-checked={use.ask === 'front'} className={use.ask === 'front' ? 'on' : ''} onClick={() => onUse({ ...use, ask: 'front' })}>The front</button>
        </span>
      </div>
      {deck && <button type="button" className="du-look" onClick={() => setPreview(true)}><UiIcon name="videoEye" size={16} /> See each question</button>}
      {preview && deck && <DeckPreview deck={deck} use={use} onClose={() => setPreview(false)} />}
    </div>
  );
}
