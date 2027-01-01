import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { dayName } from '../lib/days';
import { db } from '../lib/firebase';
import { notesFrom, type LastTime as Last, type QuickNote } from '../lib/lastTime';
import { tasksCol } from '../lib/tasks';
import { UiIcon } from './UiIcon';
import './last-time.css';

const SHOWN = 3;

/** The last lesson taught in this class, for its teacher: where it stopped, the notes they wrote for themselves, and what
 *  still waits to be marked (`children`). Learners never have this page. */
export function LastTime({ classId, uid, last, onRecap, children }: { classId: string; uid: string; last: Last; /** Opens the lesson’s recap, where it has one. */ onRecap?: () => void; children?: ReactNode }) {
  const id = last.item.id, { taskId, at } = last;
  // Read once: the lesson is over. A teacher without notes, or who can't read them, sees nothing about notes.
  const [more, setMore] = useState<{ task: string; notes: { id: string; text: string }[] } | null>(null);
  useEffect(() => {
    let on = true;
    setMore(null);
    void Promise.all([
      taskId ? getDoc(doc(tasksCol(classId, id), taskId)).then((s) => (s.exists() ? String(s.data()?.title ?? '').trim() || 'a task without a name' : ''), () => '') : '',
      getDocs(query(collection(db, 'classes', classId, 'privateNotes'), where('uid', '==', uid))).then((s) => notesFrom(s.docs.map((d) => ({ ...d.data(), id: d.id }) as QuickNote), { item: { id } as Last['item'], at }), () => []),
    ]).then(([task, notes]) => { if (on) setMore({ task, notes }); });
    return () => { on = false; };
  }, [classId, uid, id, taskId, at]);
  const to = `/class/${classId}/lesson/${id}`;
  if (!more) return <>{children}</>;
  return (
    <section className="cw-last" aria-label="Last time">
      <h2><span className="cw-last-when">Last time · {dayName(at)}{last.by && ` · taught by ${last.by}`}</span><Link to={to}>{last.item.title}</Link></h2>
      {(more.task || more.notes.length > 0 || onRecap) && <ul>
        {more.task && <li><Link to={`${to}?task=${encodeURIComponent(taskId)}`}><UiIcon name="flag" size={16} /><span>{last.by || 'You'} stopped at “{more.task}”</span></Link></li>}
        {more.notes.slice(0, SHOWN).map((n) => <li key={n.id}><Link to={to}><UiIcon name="pen" size={16} /><span className="cw-last-note">{n.text}</span></Link></li>)}
        {more.notes.length > SHOWN && <li><Link to={to}><span>{more.notes.length - SHOWN === 1 ? 'One more note' : `${more.notes.length - SHOWN} more notes`} in the lesson</span></Link></li>}
        {onRecap && <li><button type="button" aria-haspopup="dialog" onClick={onRecap}><UiIcon name="notebook" size={16} /><span>Lesson recap…</span></button></li>}
      </ul>}
      {children}
    </section>
  );
}
