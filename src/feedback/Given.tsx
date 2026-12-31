import { plural } from '../lib/count';
import type { ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import { sayMark, wholeMark, type TaskGuide } from '../../functions/ai/guides.js';
import type { TaskCheck } from '../../functions/ai/task-check.js';
import './feedback.css';

// What a learner gets back, the same for writing, conversations and pronunciation: what went well in the band at the top,
// their own words, and one thing to try next. The number is there only for a mark, and only when every criterion has one.

export function FeedbackBand({ areas = [], mark, children }: { areas?: string[]; /** “5.5” or “14 out of 20”. */ mark?: string; children: ReactNode }) {
  return <div className="gfb-band">{mark && <b>{mark}</b>}<div>{areas.length > 0 && <><small>You’re practising</small><strong>{areas.join(', ')}</strong></>}<p>{children}</p></div></div>;
}
/** What the task asks for and whether it is there, for the teacher. */
const DONE = { yes: 'There', partly: 'Partly there', no: 'Not there', look: 'Have a look' } as const;
export function TaskList({ task, talk }: { task: TaskCheck; talk?: boolean }) {
  const { words, min, state } = task.length;
  return <section className="gfb-task" aria-label="The task"><b>The task</b><ul>
    {(min > 0 || !talk) && <li className={state === 'ok' ? '' : 'is-lack'}><span>{talk ? `${plural(words, 'word')} said` : min ? `${words} of ${min} words` : plural(words, 'word')}</span><em>{state === 'ok' ? (min ? 'Long enough' : '') : state === 'short' ? 'Too short' : 'A little short'}</em></li>}
    {task.parts.map((p, i) => <li key={i} className={p.done === 'yes' ? '' : 'is-lack'}><span>{p.asks}{p.quote && <q>{p.quote}</q>}</span><em>{DONE[p.done]}</em></li>)}
  </ul></section>;
}
/** One plain sentence for the learner, and nothing when the task is done. */
export function TaskTip({ children }: { children: string }) { return children ? <p className="gfb-tip"><b>The task</b> {children}</p> : null; }
export function TryNext({ children, title = 'Try this next' }: { children: ReactNode; title?: string }) { return <div className="gfb-next"><b>{title}</b><p>{children}</p></div>; }

/** Their own words: what was good, and what to say in another way. */
export type Said = { quote: string } | { quote: string; better: string; why?: string };
export function SaidList({ said }: { said: Said[] }) {
  return !said.length ? null : <ul className="gfb-said">{said.map((s, i) => <li key={i} className={'better' in s ? 'is-try' : ''}><UiIcon name={'better' in s ? 'right' : 'check'} size={18} /><div>“{s.quote}”{'better' in s && <><b>{s.better}</b>{s.why && <small>{s.why}</small>}</>}</div></li>)}</ul>;
}
/** Each criterion and its mark. One that only a teacher can give says so until it is given. */
export function CriteriaList({ guide, crit }: { guide: TaskGuide; crit: Record<string, number | null> }) {
  return <dl className="gfb-crit">{guide.criteria.map((c) => <div key={c.name}><dt>{c.name}</dt><dd>{typeof crit[c.name] === 'number' ? (guide.scale === 'bands' ? String(crit[c.name]) : `${crit[c.name]} / ${c.max}`) : c.teacher ? 'Your teacher adds this' : 'Not marked yet'}</dd></div>)}</dl>;
}
/** The whole mark, short enough for the band; '' while a criterion is still to be marked. */
export function shortMark(guide: TaskGuide | null | undefined, crit: Record<string, number | null> | null | undefined): string {
  const m = guide ? wholeMark(guide, crit) : null;
  return m === null || !guide ? '' : guide.scale === 'bands' ? m.toFixed(1) : `${m} / ${sayMark(guide, m).split(' out of ')[1]}`;
}
