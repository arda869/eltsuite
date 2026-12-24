import { tr } from '../lib/terms';
import type { OfflineNoteAttrs } from './gaps';

/** Something that needs the internet, in its place in a downloaded lesson. */
export function OfflineNote({ name, title, lines, say, url }: OfflineNoteAttrs) {
  return (
    <aside className="offline-gap" aria-label={name}>
      <span className="offline-gap-k">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 18.5h9.8a4.2 4.2 0 0 0 .7-8.3 6 6 0 0 0-11.3-1.4A4.9 4.9 0 0 0 7.5 18.5z" /></svg>
        {name}
      </span>
      {title && <strong className="offline-gap-t">{title}</strong>}
      {!!lines?.length && <ul className="offline-gap-l">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      <p className="offline-gap-s">{tr(say)}{url && <> <a href={url} target="_blank" rel="noopener noreferrer">Open it in your browser</a></>}</p>
    </aside>
  );
}
