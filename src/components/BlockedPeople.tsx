import { useBlocked, useMyKey } from '../lib/safety';
import { askToBlock } from './ReportWindow';

/** Settings, Messages: the people this person blocked. */
export function BlockedPeople() {
  const list = Object.entries(useBlocked(useMyKey())).sort((a, b) => a[1].name.localeCompare(b[1].name));
  return (
    <div className="set-row set-blocked">
      <span className="set-row-t">
        <b>Blocked people</b>
        <span className="hint">{list.length ? 'You and they can’t write to each other or call each other. They aren’t told' : 'No one. To block a person, open a chat with them, then More'}</span>
      </span>
      {!!list.length && (
        <ul aria-label="Blocked people">
          {list.map(([key, { name }]) => (
            <li key={key}><span>{name || 'Someone'}</span><button type="button" className="btn small-btn" aria-label={`Unblock ${name || 'this person'}`} onClick={() => void askToBlock({ key, name: name || 'this person' }, false)}>Unblock</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
