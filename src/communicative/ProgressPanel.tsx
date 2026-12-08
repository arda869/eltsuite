import { useState } from 'react';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';
import { hasActivityKey, type ActivityConfig } from './model';
import type { ActivityState } from './state';
import { activityResult, type ActivityResult } from './results';

const labels = { finished: 'Finished', playing: 'Playing', notStarted: 'Not started' };
export function ProgressPanel({ config: c, state: s, selected, onSelect }: { config: ActivityConfig; state: ActivityState; selected: string; onSelect: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | ActivityResult['status']>('all');
  const avatars = useClassAvatars();
  const people = s.people.map(p => ({ ...p, result: activityResult(c, s, p.id) }));
  const inspected = people.find(p => p.id === selected) ?? people[0];
  return <aside className="ca-progress" aria-label="Learner progress"><header><h3>Progress</h3><span>{people.filter(p => p.result.status === 'finished').length} of {people.length} finished</span></header>
    <div className="ca-progress-filters" role="group" aria-label="Filter learners">{(['all', 'finished', 'playing', 'notStarted'] as const).map(status => <button key={status} type="button" aria-pressed={filter === status} className={filter === status ? 'on' : ''} onClick={() => setFilter(status)}>{status === 'all' ? 'All' : labels[status]} <small>{status === 'all' ? people.length : people.filter(p => p.result.status === status).length}</small></button>)}</div>
    <div className="ca-progress-people">{people.filter(p => filter === 'all' || p.result.status === filter).map(p => <button type="button" key={p.id} className={p.id === inspected?.id ? 'selected' : ''} aria-pressed={p.id === inspected?.id} onClick={() => onSelect(p.id)}><Avatar k={avatars.byLearner[p.learnerId ?? p.id]} name={p.name} size={28} /><span><b>{p.name}</b><small>{labels[p.result.status]} · {p.result.done}/{p.result.total}</small></span><span className={`ca-progress-result ${p.result.correct === true ? 'correct' : p.result.correct === false ? 'wrong' : ''}`}>{p.result.correct === true ? '✓' : p.result.correct === false ? 'Review' : p.result.status === 'finished' ? 'Saved' : ''}</span></button>)}</div>
    {inspected && <section className="ca-progress-response"><h4>{inspected.name}’s response</h4>{!hasActivityKey(c) && <p className="hint">Open response · no right or wrong answer</p>}{inspected.result.details.length ? <dl>{inspected.result.details.map((d, n) => <div key={n} className={d.correct === true ? 'correct' : d.correct === false ? 'wrong' : ''}><dt>{d.label}</dt><dd>{d.value}{d.correct !== undefined && <span className="sr-only">{d.correct ? ' Correct' : ' Check this answer'}</span>}</dd></div>)}</dl> : <p className="hint">No response yet.</p>}</section>}
  </aside>;
}
