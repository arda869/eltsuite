import type { HubAdaptSection } from '../../functions/ai/hub-adapt.js';
import type { AdaptReviewValue } from './hubAdapt';
import './hubAdapt.css';

/** Before and after, one change a row, grouped by task. Each change has its own tick: the teacher keeps
 *  what they want, and only those go into the lesson (tracker 3.07). Used in Adapt for my class and in
 *  Ideas from the Resource Hub. */
export function HubAdaptReview({ sections, review, kept, onToggle, disabled }: { sections: HubAdaptSection[]; review: AdaptReviewValue; kept: Set<string>; onToggle: (path: string) => void; disabled?: boolean }) {
  const groups = sections.map((section, index) => ({ section, index, changes: review.changes.filter(change => change.section === index) })).filter(group => group.changes.length);
  return <div className="hub-adapt-review">
    <p className="hub-adapt-count" role="status">{kept.size === review.changes.length ? `${review.changes.length === 1 ? '1 change' : `${review.changes.length} changes`}, all kept` : `${kept.size} of ${review.changes.length} changes kept`}</p>
    {groups.map(group => <section key={group.index} className="hub-adapt-group" aria-label={group.section.title || `Part ${group.index + 1}`}>
      {groups.length > 1 || group.section.title ? <h5>{group.section.title || `Part ${group.index + 1}`}{group.section.audience === 'teacher' ? ' · for you' : ''}</h5> : null}
      <ul>{group.changes.map(change => <li key={change.path} className={kept.has(change.path) ? '' : 'off'}>
        <label><input type="checkbox" checked={kept.has(change.path)} disabled={disabled} onChange={() => onToggle(change.path)} aria-label={`Keep the change to “${change.before.slice(0, 60)}”`} /><span className="hub-adapt-label">{change.label}</span></label>
        <span className="hub-adapt-diff"><del>{change.before}</del><span><span aria-hidden="true">→ </span><ins>{change.after}</ins></span></span>
      </li>)}</ul>
    </section>)}
  </div>;
}
