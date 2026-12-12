import { useState } from 'react';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';
import { hasActivityKey, type ActivityConfig } from './model';
import type { ActivityState } from './state';
import { activityResult, type ActivityResult } from './results';
import '../components/joinProjector.css';

// Learner progress for a running activity. It shows only in the live teaching pane, and it is built
// from the same pieces as the pane's live answers: the three status tiles, the list, one response.
const labels = { finished: 'Finished', playing: 'Playing', notStarted: 'Not started' };
const tone = { finished: 's-answered', playing: 's-working', notStarted: 's-waiting' };
export function ProgressPanel({ config: c, state: s, selected, onSelect }: { config: ActivityConfig; state: ActivityState; selected: string; onSelect: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | ActivityResult['status']>('all');
  const avatars = useClassAvatars();
  const people = s.people.map(p => ({ ...p, result: activityResult(c, s, p.id) }));
  const inspected = people.find(p => p.id === selected) ?? people[0];
  const count = (k: ActivityResult['status']) => people.filter(p => p.result.status === k).length;
  const shown = people.filter(p => filter === 'all' || p.result.status === filter);
  return <section className="ca-progress ca-live-progress" aria-label="Learner progress">
    <div className="lp-status" role="group" aria-label="Show learners">
      {(['finished', 'playing', 'notStarted'] as const).map(k => <button key={k} type="button" className={'lp-stat ' + tone[k] + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? 'all' : k)}><b>{count(k)}</b><span><i aria-hidden="true" />{labels[k]}</span></button>)}
    </div>
    <span className="hint lp-status-note">{count('finished')} of {people.length} finished{filter !== 'all' && <> · <button type="button" className="btn link small" onClick={() => setFilter('all')}>Show everyone</button></>}</span>
    {people.length === 0 ? <p className="hint lp-none">No learners yet. They appear here as they join the activity.</p> :
    <div className="ca-progress-people">{shown.map(p => <button type="button" key={p.id} className={'st-' + p.result.status + (p.id === inspected?.id ? ' selected' : '')} aria-pressed={p.id === inspected?.id} onClick={() => onSelect(p.id)}><Avatar k={avatars.byLearner[p.learnerId ?? p.id]} name={p.name} size={20} /><b>{p.name}</b><small>{p.result.done}/{p.result.total}</small><span className={`ca-progress-result ${p.result.correct === true ? 'correct' : p.result.correct === false ? 'wrong' : ''}`}>{p.result.correct === true ? '✓' : p.result.correct === false ? 'Review' : p.result.status === 'finished' ? 'Saved' : ''}</span></button>)}</div>}
    {inspected && <section className="lp-response ca-progress-response" aria-label={`${inspected.name}’s response`}>
      <header><Avatar k={avatars.byLearner[inspected.learnerId ?? inspected.id]} name={inspected.name} size={28} /><span><b>{inspected.name}</b><small>{labels[inspected.result.status]}{hasActivityKey(c) ? '' : ' · no right or wrong answer'}</small></span></header>
      {inspected.result.details.length ? <dl>{inspected.result.details.map((d, n) => <div key={n} className={d.correct === true ? 'correct' : d.correct === false ? 'wrong' : ''}><dt>{d.label}</dt><dd>{d.value}{d.correct !== undefined && <span className="sr-only">{d.correct ? ' Correct' : ' Check this answer'}</span>}</dd></div>)}</dl> : <p className="hint">No response yet. It appears here as soon as they play.</p>}
    </section>}
  </section>;
}
