import { useMemo, useState } from 'react';
import { AddWindow } from '../components/AddWindow';
import { UiIcon } from '../components/UiIcon';
import type { ImportedTask } from '../lib/textformat';
import { HUB_ACTIVITIES, type HubActivity } from './catalog';
import { usePublishedHubResources } from './usePublishedHubResources';
import { learnerParts, tasksFor } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';
import '../components/work-windows.css';

// Bring a Resource Hub activity into the lesson you are in, in one step: choose it, tick the parts, add.
// The tasks come with their answers, teaching notes and A/B versions, as Copy to a class does.

const levelMatches = (activityLevel: string, classLevel: string) => {
  const want = classLevel.match(/[ABC][12]/i)?.[0]?.toUpperCase();
  if (!want) return true;
  const codes = activityLevel.toUpperCase().match(/[ABC][12]/g) ?? [];
  if (!codes.length) return true;
  const order = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const lo = order.indexOf(codes[0] ?? ''), hi = order.indexOf(codes[codes.length - 1] ?? ''), at = order.indexOf(want);
  return at >= lo && at <= hi;
};

export function HubPicker({ classLevel = '', onClose, onAdd }: { classLevel?: string; onClose: () => void; onAdd: (tasks: ImportedTask[], activity: HubActivity) => Promise<void> }) {
  const published = usePublishedHubResources();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState(classLevel.match(/[ABC][12]/i)?.[0]?.toUpperCase() ?? '');
  const [picked, setPicked] = useState<HubActivity | null>(null);
  const [parts, setParts] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activities = useMemo(() => {
    const items = published.items ?? [];
    const builtIn = HUB_ACTIVITIES.filter(item => item.id === 'otp-002' && !items.some(p => p.id === item.id));
    return [...builtIn, ...items].filter(item => item.status === 'ready');
  }, [published.items]);
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = activities.filter(a => (!level || levelMatches(a.level, level)) && words.every(w => [a.title, a.focus, a.level, a.interaction, ...a.tags].join(' ').toLocaleLowerCase().includes(w)));
  const choose = (a: HubActivity) => { setPicked(a); setParts(new Set(learnerParts(a).map(p => p.id))); setError(''); };
  const add = async () => {
    if (!picked || !parts.size || busy) return;
    setBusy(true); setError('');
    try { await onAdd(tasksFor(picked, parts), picked); recordResourceMetric(picked.id, 'copy'); }
    catch { setError('We couldn’t add the activity just now. Check your connection and try again. Your lesson hasn’t changed.'); setBusy(false); }
  };
  const count = parts.size;
  return (
    <AddWindow title="Add a task" sources={[{ k: 'hub', label: 'Resource Hub', icon: 'bank', about: 'Ready-made activities. Teaching notes and answers stay private.' }]} source="hub" onSource={() => {}} onClose={() => { if (!busy) onClose(); }}
      status={picked ? `${count} part${count === 1 ? '' : 's'} chosen` : published.items === null ? 'One moment…' : `${shown.length} ${shown.length === 1 ? 'activity' : 'activities'}`}
      options={<div className="library-options">
        {error && <span className="hint" role="alert">{error}</span>}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        {picked && <button type="button" className="btn primary" disabled={!count || busy} onClick={() => void add()}>{busy ? 'Adding…' : 'Add to this lesson'}</button>}
      </div>}>
      {picked ? (
        <div className="hub-pick">
          <button type="button" className="btn link small hub-pick__back" onClick={() => setPicked(null)}><UiIcon name="back" size={14} /> All activities</button>
          <h4 className="hub-pick__title">{picked.title}</h4>
          <p className="hint">{[picked.level, picked.focus, picked.minutes ? `${picked.minutes} min` : '', picked.interaction].filter(Boolean).join(' · ')}</p>
          <div className="library-task-list" role="group" aria-label="Parts to add">
            {learnerParts(picked).map(part => <label key={part.id} className="library-task-row hub-pick__part">
              <input type="checkbox" checked={parts.has(part.id)} onChange={() => setParts(cur => { const next = new Set(cur); if (next.has(part.id)) next.delete(part.id); else next.add(part.id); return next; })} />
              <span><strong>{part.title}</strong><small>{part.detail}</small></span>
            </label>)}
          </div>
        </div>
      ) : (
        <div className="hub-pick">
          <div className="hub-pick__filters">
            <input className="input" type="search" placeholder="Search activities" aria-label="Search activities" value={query} onChange={e => setQuery(e.target.value)} autoFocus />
            {level && <button type="button" className="hub-pick__chip" onClick={() => setLevel('')} aria-label={`Remove the level filter ${level}`}>{level} <span aria-hidden="true">×</span></button>}
          </div>
          {published.items === null ? <p className="hint">One moment…</p> : shown.length ? <div className="library-task-list">
            {shown.map(a => <button type="button" key={a.id} className="library-task-row" onClick={() => choose(a)}>
              <UiIcon name="bank" size={22} />
              <span><strong>{a.title}</strong><small>{[a.level, a.focus, a.minutes ? `${a.minutes} min` : '', a.interaction].filter(Boolean).join(' · ')}</small></span>
              <span aria-hidden="true">›</span>
            </button>)}
          </div> : <p className="hint">No activities match. {level ? 'Remove the level filter to see more.' : 'Try other words.'}</p>}
        </div>
      )}
    </AddWindow>
  );
}
