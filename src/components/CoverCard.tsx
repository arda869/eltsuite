import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ClassDoc, Item } from '../lib/classes';
import { roleIn } from '../lib/coteach';
import { useMyOrg } from '../lib/admin';
import { coverNote, coverUntil, dayWords } from '../lib/cover';
import { dayName } from '../lib/days';
import { serverNow } from '../lib/serverTime';
import { ItemTile } from './LessonModeSwitch';
import './last-time.css';

function useCoverNote(c: ClassDoc, uid: string) {
  const on = roleIn(c, uid) === 'cover', [note, setNote] = useState('');
  const { first = '', last = '' } = c.coverTeachers?.[uid] ?? {};
  useEffect(() => {
    if (!on) return setNote('');
    let live = true;
    void coverNote(c.id, uid).then((n) => { if (live) setNote(n); }, () => {});
    return () => { live = false; };
  }, [on, c.id, uid, first, last]);
  return note;
}
/** For a cover teacher, at the top of the class: until when, and what its teacher wants them to know. */
export function CoverCard({ c, uid }: { c: ClassDoc; uid: string }) {
  const on = roleIn(c, uid) === 'cover', note = useCoverNote(c, uid);
  if (!on) return null;
  return (
    <section className="cw-last cw-cover-card" aria-label="Your cover">
      <h2>{coverUntil(c, uid)}</h2>
      {note && <p><b>What you should know</b>{note}</p>}
    </section>
  );
}

/** On a cover teacher's Home: whose class it is, until when, and what its teacher wants them to know. */
export function CoversOnHome({ classes, uid }: { classes: ClassDoc[]; uid: string }) {
  const org = useMyOrg(), on = classes.filter((c) => roleIn(c, uid) === 'cover');
  if (!on.length) return null;
  return <section className="cvh" aria-label="Classes you cover">{on.map((c) => <CoverOnHome key={c.id} c={c} uid={uid} of={org?.teachers[c.teacherId]?.name || (c as { teacherName?: string }).teacherName || ''} />)}</section>;
}
function CoverOnHome({ c, uid, of }: { c: ClassDoc; uid: string; of: string }) {
  const note = useCoverNote(c, uid);
  return (
    <div className="cw-last cw-cover-card">
      <h2><Link to={`/class/${c.id}`}>You’re covering {c.name}{of ? ` for ${of}` : ''} until {dayWords(c.coverTeachers![uid].last)}</Link></h2>
      {note && <p><b>What you should know</b>{note}</p>}
    </div>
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
