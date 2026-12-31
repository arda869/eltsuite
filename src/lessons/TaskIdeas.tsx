import { AiButton, AiMark } from '../components/AiMark';
import { useSuggestions, type SuggestAsk } from '../lib/suggestTasks';
import { SUGGESTION_KINDS, type Suggestion } from '../../functions/ai/suggest-core.js';
import './taskLine.css';

/** Two or three things an empty task could be, from the tasks around it. Pressing one makes that task here. Its room is
 *  kept while they are being thought of; when none come, the row is simply not there. */
export function TaskIdeas({ ask, onPick }: { ask: SuggestAsk; onPick: (s: Suggestion) => void }) {
  const { list, waiting } = useSuggestions(ask);
  if (!waiting && !list.length) return null;
  return <section className="task-ideas" aria-label="Suggestions for this task" aria-busy={waiting || undefined}>
    <div className="lesson-start__head"><span className="lesson-start__kicker">This task could be</span></div>
    <div className="task-ideas__row" data-n={waiting ? 3 : list.length}>
      {waiting ? [0, 1, 2].map((i) => <div key={i} className="task-ideas__card is-waiting" aria-hidden="true"><i /><i /><i /></div>)
        : list.map((s) => <AiButton type="button" key={s.kind} className="task-ideas__card" credits={1} uses="taskMake" onClick={() => onPick(s)}><strong><AiMark size={16} />{SUGGESTION_KINDS[s.kind]}</strong><small>{s.line}</small></AiButton>)}
    </div>
  </section>;
}
