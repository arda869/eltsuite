import '../components/lesson-seen.css';
import { Link } from 'react-router-dom';
import { lessonAddress, type MadeLesson } from '../lib/madeFrom';
import type { ReactNode } from 'react';
import { Avatar } from '../components/avatars';
import type { MenuItem } from '../components/ContextMenu';
import { MoreButton } from '../components/MoreButton';
import { UiIcon } from '../components/UiIcon';
import './shared-place.css';

// Details of what is chosen in My Files: what it is, where it is, when it changed and who has it. The same
// for every kind of file. Everything else to do with it is in the ⋯, the same menu as on its tile.
const full = (at: number) => new Date(at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' });

export function FileFacts({ icon, title, kind, where, onWhere, changed, made, size, people, owner, note, classes, onOpen, openLabel = 'Open', onShare, menu, onClose }: {
  icon: ReactNode; title: string; kind: string; where: string; onWhere?: () => void; changed?: number; made?: number; size?: string;
  people?: { id: string; name: string; can?: string }[]; owner?: { id: string; name: string }; note?: ReactNode; /** A lesson file: the class lessons made from it. */ classes?: MadeLesson[];
  onOpen: () => void; openLabel?: string; onShare?: () => void; menu?: () => MenuItem[]; onClose: () => void;
}) {
  return (
    <aside className="ma-detail ff" aria-label={`Details of ${title}`}>
      <div className="ma-detail-head">
        <span>Details</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><UiIcon name="close" size={18} /></button>
      </div>
      <div className="ff-top">{icon}<h2>{title}</h2></div>
      <div className="ff-acts">
        <button type="button" className="btn primary" onClick={onOpen}>{openLabel}</button>
        {onShare && <button type="button" className="btn" onClick={onShare}>Share</button>}
        {menu && <MoreButton label={`More for ${title}`} items={menu} />}
      </div>
      <dl>
        <div><dt>Type</dt><dd>{kind}</dd></div>
        <div><dt>Where it is</dt><dd>{onWhere ? <button type="button" className="btn link" onClick={onWhere}>{where}</button> : where}</dd></div>
        {changed ? <div><dt>Changed</dt><dd>{full(changed)}</dd></div> : null}
        {made ? <div><dt>Made</dt><dd>{full(made)}</dd></div> : null}
        {classes && <div><dt>In classes</dt><dd>{classes.length ? <span className="ff-classes">{classes.map((l) => <Link key={l.classId + l.itemId} className="btn link" to={lessonAddress(l)} aria-label={`Open the lesson in ${l.className}`}>{l.className}</Link>)}</span> : 'No class yet'}</dd></div>}
        {size && <div><dt>Size</dt><dd>{size}</dd></div>}
        {people && (
          <div><dt>Who has it</dt><dd>
            {people.length ? (
              <span className="ff-people">
                {owner && <span><Avatar k={owner.id} name={owner.name} size={28} />{owner.name}<small>Owner</small></span>}
                {people.map((x) => <span key={x.id}><Avatar k={x.id} name={x.name} size={28} />{x.name}{x.can && <small>{x.can}</small>}</span>)}
              </span>
            ) : 'Only you'}
          </dd></div>
        )}
      </dl>
      {note && <p className="hint">{note}</p>}
    </aside>
  );
}
