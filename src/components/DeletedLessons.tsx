import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ask } from '../lib/ask';
import { DELETE_AFTER_DAYS, goesIn } from '../lib/deletion';
import { eraseItem, restoreItem, type DeletedItem } from '../lib/deletedLessons';
import { kindLabel } from '../lib/itemKind';
import { rowsWillMove } from '../lib/rowMotion';
import { Window } from './Window';

/** What was deleted from a class's lessons, for the teachers who can edit the class. The same window as deleted classes (TeacherHome). */
export function DeletedLessons({ classId, onClose }: { classId: string; onClose: () => void }) {
  const [rows, setRows] = useState<DeletedItem[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState<{ id: string; erase: boolean } | null>(null);
  useEffect(() => onSnapshot(collection(db, 'classes', classId, 'deletedItems'),
    (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as DeletedItem).filter((d) => !d.restored).sort((a, b) => b.deletedAt - a.deletedAt)),
    () => setError('We couldn’t open Recently deleted. Check your connection and try again.')), [classId]);
  const run = async (d: DeletedItem, erase: boolean) => {
    if (erase && !(await ask(`Delete “${d.title}” for good? Your learners’ answers and marks go too. You can’t undo this.`, { ok: 'Delete for good' }))) return;
    setError(''); setBusy({ id: d.id, erase });
    try { if (!erase) rowsWillMove('.cw-row'); await (erase ? eraseItem : restoreItem)(classId, d.id); }
    catch (e) {
      const { code, message } = e as { code?: string; message?: string };
      setError(code === 'functions/failed-precondition' && message ? message : `We couldn’t ${erase ? 'delete' : 'restore'} “${d.title}”. Check your connection and try again. ${erase ? 'Nothing has changed.' : 'Everything is still here.'}`);
    } finally { setBusy(null); }
  };
  return (
    <Window title="Recently deleted" sub={`Lessons and everything else you delete here stay for ${DELETE_AFTER_DAYS} days, then we delete them for good.`} onClose={onClose}>
      {error && <p className="error" role="alert">{error}</p>}
      {!rows && !error && <p role="status">One moment…</p>}
      {rows && !rows.length && <p className="hint">Nothing here. If you delete a lesson, you can restore it here with your learners’ answers.</p>}
      <ul className="th-bin">
        {rows?.map((d) => (
          <li key={d.id}>
            <span>
              <b>{d.title}</b>
              <span className="hint" role={busy?.id === d.id ? 'status' : undefined}>{busy?.id === d.id ? (busy.erase ? 'Deleting for good…' : 'Restoring…') : `${kindLabel(d.item)} · ${goesIn(d.deletedAt)}`}</span>
            </span>
            <button type="button" className="btn small-btn" aria-label={`Restore ${d.title}`} disabled={!!busy} onClick={() => void run(d, false)}>Restore</button>
            <button type="button" className="btn small-btn danger" aria-label={`Delete ${d.title} for good`} disabled={!!busy} onClick={() => void run(d, true)}>Delete for good</button>
          </li>
        ))}
      </ul>
    </Window>
  );
}
