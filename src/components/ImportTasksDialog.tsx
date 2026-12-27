import { WinActions, Window } from './Window';
import { GROUP_ONE, groupOf } from '../lib/itemKind';
import { NSelect } from './Select';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { allTeacherClasses } from '../lib/coteach';
import { copyTasks, hasCollab, type CollabCopy } from '../lib/copy';
import { tasksCol } from '../lib/tasks';
import { theme } from '../lib/themes';
import type { ClassDoc } from '../lib/classes';
import { CollabChoice } from './CollabChoice';
import { copying, NOT_COPIED, setJob } from '../lib/fileJobs';

type T = { id: string; title: string; instructions: string; kind?: string; content?: unknown; hidden?: boolean };

// "+ From another lesson": copy tasks in from any lesson in any of your classes. The window closes at once and the copying goes
// on in the panel. `onStart` keeps the place the tasks are for, and gives what puts them there.
export function ImportTasksDialog({ classId, itemId, title, onClose, onStart }: { classId: string; itemId: string; /** The lesson they go into. */ title: string; onClose: () => void; onStart: () => (ids: string[]) => Promise<void> }) {
  const { user } = useAuth(), navigate = useNavigate();
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  const [fromClass, setFromClass] = useState(classId);
  const [lessons, setLessons] = useState<{ id: string; title: string; type: string }[]>([]);
  const [fromItem, setFromItem] = useState('');
  const [tasks, setTasks] = useState<T[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [collab, setCollab] = useState<CollabCopy>('copy');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!user) return;
    allTeacherClasses(user.uid).then((all) => setClasses(all.filter((c) => c.status !== 'deleted').sort((a, b) => (a.id === classId ? -1 : b.id === classId ? 1 : a.name.localeCompare(b.name)))));
  }, [user, classId]);
  useEffect(() => {
    setLessons([]);
    setFromItem('');
    getDocs(collection(db, 'classes', fromClass, 'items'))
      .then((s) => {
        const list = s.docs.map((d) => ({ id: d.id, title: String(d.data().title ?? 'Untitled'), type: String(d.data().type ?? 'lesson'), order: Number(d.data().order ?? 0) })).sort((a, b) => a.order - b.order);
        setLessons(list);
        setFromItem(list.find((l) => l.id !== itemId)?.id ?? list[0]?.id ?? '');
      })
      .catch(() => setErr('We couldn’t open the lessons in that class.'));
  }, [fromClass, itemId]);
  useEffect(() => {
    setTasks(null);
    setPicked([]);
    if (!fromItem) return;
    getDocs(query(tasksCol(fromClass, fromItem), orderBy('order')))
      .then((s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) })).filter((t) => t.kind !== 'section')))
      .catch(() => setTasks([]));
  }, [fromClass, fromItem]);

  const chosen = useMemo(() => (tasks ?? []).filter((t) => picked.includes(t.id)), [tasks, picked]);
  const withCollab = chosen.some((t) => hasCollab(t.content));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  function go() {
    const put = onStart(), from = lessons.find((l) => l.id === fromItem)?.title ?? 'another lesson';
    let made: string[] = [];
    void copying(chosen.length === 1 ? chosen[0].title || 'Untitled task' : `${chosen.length} tasks from “${from}”`, async (at) => {
      made = await copyTasks(fromClass, fromItem, chosen.map((t) => t.id), classId, itemId, fromClass === classId && fromItem === itemId ? ' (copy)' : '', collab, at);
      await put(made);
      return made[0];
    }, (id, job) => setJob(job, { says: `In “${title}”`, open: () => navigate(`/class/${classId}/lesson/${itemId}?task=${id}`) }), NOT_COPIED);
    onClose();
  }

  return (
    <Window steady title="From another lesson" label="From another lesson" size="md" className="it-dialog" onClose={onClose} contained>
      <span className="hint">From any lesson or self-practice in your classes. Pictures, sounds and answer keys come with them.</span>
        <div className="it-pick">
          <label className="field">
            Class
            <NSelect value={fromClass} onChange={(e) => setFromClass(e.target.value)}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.id === classId ? ' (this class)' : ''}
                </option>
              ))}
            </NSelect>
          </label>
          <label className="field">
            Lesson
            <NSelect value={fromItem} onChange={(e) => setFromItem(e.target.value)} disabled={!lessons.length}>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {GROUP_ONE[groupOf(l.type)]} · {l.title}
                  {l.id === itemId && fromClass === classId ? ' (this lesson)' : ''}
                </option>
              ))}
            </NSelect>
          </label>
        </div>
        <div className="it-list" style={{ ['--accent' as string]: theme(classes.find((c) => c.id === fromClass)?.themeColor).accent }}>
          {tasks === null ? (
            <span className="hint">{lessons.length || !fromItem ? 'Reading the tasks…' : 'No lessons in this class.'}</span>
          ) : tasks.length === 0 ? (
            <span className="hint">This lesson has no tasks yet.</span>
          ) : (
            <>
              <label className="it-row it-all">
                <input type="checkbox" checked={picked.length === tasks.length} onChange={(e) => setPicked(e.target.checked ? tasks.map((t) => t.id) : [])} />
                <span>All tasks</span>
              </label>
              {tasks.map((t, i) => (
                <label key={t.id} className={'it-row' + (picked.includes(t.id) ? ' on' : '')}>
                  <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} />
                  <span className="it-n">{i + 1}</span>
                  <span className="it-t">
                    <b>{t.title || 'Untitled task'}</b>
                    {t.instructions && <span className="hint">{t.instructions}</span>}
                  </span>
                  {hasCollab(t.content) && <span className="ld-tag">Shared document</span>}
                  {t.hidden && <span className="ld-tag">Hidden</span>}
                </label>
              ))}
            </>
          )}
        </div>
        {withCollab && <CollabChoice value={collab} onChange={setCollab} />}
        {err && <span className="error">{err}</span>}
        <WinActions>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!chosen.length} onClick={go}>
            {chosen.length > 1 ? `Copy ${chosen.length} tasks in` : 'Copy in'}
          </button>
        </WinActions>
    </Window>
  );
}
