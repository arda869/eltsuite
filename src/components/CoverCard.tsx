import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ClassDoc, Item } from '../lib/classes';
import { roleIn } from '../lib/coteach';
import { coverNote, coverUntil } from '../lib/cover';
import { dayName } from '../lib/days';
import { serverNow } from '../lib/serverTime';
import { ItemTile } from './LessonModeSwitch';
import './last-time.css';

/** For a cover teacher, at the top of the class: until when, and what its teacher wants them to know. */
export function CoverCard({ c, uid }: { c: ClassDoc; uid: string }) {
  const on = roleIn(c, uid) === 'cover', [note, setNote] = useState('');
  const { first = '', last = '' } = c.coverTeachers?.[uid] ?? {};
  useEffect(() => {
    if (!on) return setNote('');
    let live = true;
    void coverNote(c.id, uid).then((n) => { if (live) setNote(n); }, () => {});
    return () => { live = false; };
  }, [on, c.id, uid, first, last]);
  if (!on) return null;
  return (
    <section className="cw-last cw-cover-card" aria-label="Your cover">
      <h2>{coverUntil(c, uid)}</h2>
      {note && <p><b>What you should know</b>{note}</p>}
    </section>
  );
}

/** For a cover teacher: the lessons before the last one, by their dates. */
export function TaughtBefore({ c, uid, items, last }: { c: ClassDoc; uid: string; items: Item[]; last?: string }) {
  if (roleIn(c, uid) !== 'cover') return null;
  const now = serverNow(), list = items.filter((i) => i.type === 'lesson' && i.id !== last && i.schedule?.at && i.schedule.at < now).sort((a, b) => b.schedule!.at! - a.schedule!.at!).slice(0, 3);
  if (!list.length) return null;
  return (
    <section className="cw-last" aria-label={last ? 'Lessons before that' : 'Last lessons'}>
      <h2 className="cw-last-when">{last ? 'Lessons before that' : 'Last lessons'}</h2>
      <ul>{list.map((i) => <li key={i.id}><Link to={`/class/${c.id}/lesson/${i.id}`}><ItemTile item={i} size="sm" /><span>{i.title} · {dayName(i.schedule!.at!)}</span></Link></li>)}</ul>
    </section>
  );
}
