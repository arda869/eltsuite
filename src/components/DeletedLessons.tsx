import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ask } from '../lib/ask';
import { DELETE_AFTER_DAYS, goesIn } from '../lib/deletion';
import { eraseTask, restoreTask, watchDeletedTasks, type DeletedTask } from '../lib/taskBin';
import { fileLessonOf } from '../lib/tasks';
import type { Item } from '../lib/classes';
import { eraseItem, restoreItem, type DeletedItem } from '../lib/deletedLessons';
import { kindLabel } from '../lib/itemKind';
import { rowsWillMove } from '../lib/rowMotion';
import { Window } from './Window';

/** What was deleted from a class's lessons, and tasks from inside them, for the teachers who can edit the class. `only`: one
 *  lesson's own tasks, from the lesson itself (a lesson of My Files too). The same window as deleted classes (TeacherHome). */
export function DeletedLessons({ classId, items = [], only, onClose }: { classId: string; items?: Pick<Item, 'id' | 'title'>[]; only?: string; onClose: () => void }) {
  const [rows, setRows] = useState<DeletedItem[] | null>(only ? [] : null), [tasks, setTasks] = useState<DeletedTask[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState<{ id: string; erase: boolean } | null>(null);
  const failed = () => setError('We couldn’t open Recently deleted. Check your connection and try again.');
  useEffect(() => watchDeletedTasks(classId, only, setTasks, failed), [classId, only]);
  useEffect(() => only ? undefined : onSnapshot(collection(db, 'classes', classId, 'deletedItems'),
    (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as DeletedItem).filter((d) => !d.restored).sort((a, b) => b.deletedAt - a.deletedAt)),
    failed), [classId, only]);
  const run = async (d: DeletedItem, erase: boolean) => {
    if (erase && !(await ask(`Delete “${d.title}” for good? Your learners’ answers and marks go too. You can’t undo this.`, { ok: 'Delete for good' }))) return;
    setError(''); setBusy({ id: d.id, erase });
    try { if (!erase) rowsWillMove('.cw-row'); await (erase ? eraseItem : restoreItem)(classId, d.id); }
    catch (e) {
      const { code, message } = e as { code?: string; message?: string };
      setError(code === 'functions/failed-precondition' && message ? message : `We couldn’t ${erase ? 'delete' : 'restore'} “${d.title}”. Check your connection and try again. ${erase ? 'Nothing has changed.' : 'Everything is still here.'}`);
    } finally { setBusy(null); }
  };
  const runTask = async (t: DeletedTask, erase: boolean) => {
    if (erase && !(await ask(`Delete “${t.title}” for good?${fileLessonOf(classId) ? '' : ' Your learners’ answers to the task go too.'} You can’t undo this.`, { ok: 'Delete for good' }))) return;
    setError(''); setBusy({ id: t.id, erase });
    try { await (erase ? eraseTask : restoreTask)(classId, t); }
    catch (e) { console.error(e); setError(`We couldn’t ${erase ? 'delete' : 'restore'} “${t.title}”. Check your connection and try again. ${erase ? 'Nothing has changed.' : 'Everything is still here.'}`); }
    finally { setBusy(null); }
  };
  const all = rows && tasks && [
    ...rows.map((d) => ({ id: d.id, title: d.title, sub: kindLabel(d.item), at: d.deletedAt, go: (erase: boolean) => run(d, erase) })),
    ...tasks.map((t) => { const from = items.find((i) => i.id === t.itemId)?.title; return { id: t.id, title: t.title, sub: from && !only ? `Task in “${from}”` : 'Task', at: t.deletedAt, go: (erase: boolean) => runTask(t, erase) }; }),
  ].sort((a, b) => b.at - a.at);
  return (
    <Window title="Recently deleted" sub={`${only ? 'Tasks you delete from this lesson' : 'Lessons, tasks and everything else you delete here'} stay for ${DELETE_AFTER_DAYS} days, then we delete them for good.`} onClose={onClose}>
      {error && <p className="error" role="alert">{error}</p>}
      {!all && !error && <p role="status">One moment…</p>}
      {all && !all.length && <p className="hint">{`Nothing here. If you delete a ${only ? 'task' : 'lesson or a task'}, you can restore it here${fileLessonOf(classId) ? '' : ' with your learners’ answers'}.`}</p>}
      <ul className="th-bin">
        {all?.map((d) => (
          <li key={d.id}>
            <span>
              <b>{d.title}</b>
              <span className="hint" role={busy?.id === d.id ? 'status' : undefined}>{busy?.id === d.id ? (busy.erase ? 'Deleting for good…' : 'Restoring…') : `${d.sub} · ${goesIn(d.at)}`}</span>
            </span>
            <button type="button" className="btn small-btn" aria-label={`Restore ${d.title}`} disabled={!!busy} onClick={() => void d.go(false)}>Restore</button>
            <button type="button" className="btn small-btn danger" aria-label={`Delete ${d.title} for good`} disabled={!!busy} onClick={() => void d.go(true)}>Delete for good</button>
          </li>
        ))}
      </ul>
    </Window>
  );
}
