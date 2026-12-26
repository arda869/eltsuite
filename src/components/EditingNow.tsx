import { Avatar } from './avatars';
import { editingSaid, type Editing } from '../lib/editingNow';
import './editing-now.css';

/** Another teacher is changing the task that is open: beside the lesson's name, where “Not saved” stands too. */
export function EditingNow({ others }: { others: Editing[] }) {
  const said = editingSaid(others);
  return (
    <span className="editing-now" role="status" data-tip={said || undefined}>
      {others.slice(0, 3).map((o) => <span key={o.id} className="editing-face" aria-hidden="true"><Avatar k={o.avatar} name={o.name} size={20} /></span>)}
      {said && <span className="editing-words">{said}</span>}
    </span>
  );
}
