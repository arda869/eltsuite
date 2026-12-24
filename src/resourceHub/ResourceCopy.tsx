import { DateTimeField } from '../components/DateTimeField';
import { useEffect, useMemo, useState } from 'react';
import { WinActions, Window } from '../components/Window';
import { collection, getDocs } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import { allTeacherClasses } from '../lib/coteach';
import { tasksCol } from '../lib/tasks';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { appendTasksFromImport, createLessonFromImport, visibleTaskCount } from '../lib/transfer';
import { Select } from '../components/Select';
import type { HubActivity } from './catalog';
import { learnerParts, tasksFor } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';
import { recordAddedToClass } from './hub-state';

type ClassLesson = Pick<Item, 'id' | 'title' | 'type' | 'hidden' | 'taskCount'>;

export function ResourceCopy({ activity, onClose, preferredClassId }: { activity: HubActivity; onClose: () => void; preferredClassId?: string }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [showClassPicker, setShowClassPicker] = useState(!preferredClassId);
  const [lessons, setLessons] = useState<ClassLesson[] | null>(null);
  const [destination, setDestination] = useState('new');
  const [newTitle, setNewTitle] = useState(activity.title);
  const availableParts = learnerParts(activity);
  const [parts, setParts] = useState<Set<string>>(() => new Set(availableParts.map(part => part.id)));
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ classId: string; itemId: string; title: string; at?: number } | null>(null);
  const selectedClass = classes?.find(c => c.id === classId);
  const compactClass = !!preferredClassId && !!selectedClass && !showClassPicker;

  useEffect(() => {
    if (!user) return;
    let active = true;
    allTeacherClasses(user.uid)
      .then(rows => { if (active) { const available = rows.filter(c => c.status === 'active'); setClasses(available); if (preferredClassId && available.some(c => c.id === preferredClassId)) setClassId(current => current || preferredClassId); else setShowClassPicker(true); } })
      .catch(() => { if (active) { setClasses([]); setError('We couldn’t load your classes. Check your connection and try again.'); } });
    return () => { active = false; };
  }, [user, preferredClassId]);

  useEffect(() => {
    if (!classId) { setLessons([]); return; }
    let active = true;
    setLessons(null);
    getDocs(collection(db, 'classes', classId, 'items'))
      .then(snapshot => { if (active) setLessons(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ClassLesson)).filter(item => item.type === 'lesson')); })
      .catch(() => { if (active) { setLessons([]); setError('We couldn’t load this class’s lessons. Try again.'); } });
    return () => { active = false; };
  }, [classId]);


  const selectedCount = parts.size;
  const destinationOptions = useMemo(() => [
    { v: 'new', label: 'Make a new lesson', hint: 'A separate editable copy in this class' },
    ...(lessons ?? []).map(lesson => ({ v: lesson.id, label: lesson.title, hint: 'Add tasks to this existing lesson' })),
  ], [lessons]);

  const copy = async () => {
    if (!selectedClass || !selectedCount || busy) return;
    if (destination === 'new' && !newTitle.trim()) { setError('Enter a name for the new lesson.'); return; }
    setBusy(true); setError('');
    try {
      const chosen = tasksFor(activity, parts);
      let itemId = destination;
      let title = lessons?.find(lesson => lesson.id === destination)?.title ?? newTitle.trim();
      if (destination === 'new') {
        itemId = await createLessonFromImport(selectedClass.id, null, title, chosen);
        const at = when ? new Date(when).getTime() : NaN;
        await updateItem(selectedClass.id, itemId, { hidden: false, ...(Number.isFinite(at) ? { schedule: { at } } : {}) });
      } else {
        const existing = await getDocs(tasksCol(selectedClass.id, itemId));
        const order = existing.docs.reduce((max, task) => Math.max(max, Number(task.data().order) || 0), -1) + 1;
        await appendTasksFromImport(selectedClass.id, itemId, chosen, order);
        const existingVisible = existing.docs.filter(task => task.data().kind !== 'section' && !task.data().hidden).length;
        await updateItem(selectedClass.id, itemId, { taskCount: existingVisible + visibleTaskCount(chosen) });
      }
      setResult({ classId: selectedClass.id, itemId, title, at: destination === 'new' && when ? new Date(when).getTime() : undefined });
      recordResourceMetric(activity.id, 'copy');
      recordAddedToClass(user?.uid, activity.id);
    } catch (cause) {
      console.error('Resource Hub class copy failed', cause);
      setError('We couldn’t finish copying the activity. Please check the class before trying again.');
    } finally { setBusy(false); }
  };

  return (
    <Window steady className="rh-dialog rh-copy" size="lg" title={compactClass ? `Copy to ${selectedClass.name}` : 'Copy to a class'} sub="You get your own copy to change. The original stays as it is." onClose={onClose} closeDisabled={busy}>
        {result ? <div className="rh-copy-success">
          <div className="rh-success-mark" aria-hidden="true">✓</div>
          <h3>Ready to edit in {selectedClass?.name}</h3>
          <p>{selectedCount} task{selectedCount === 1 ? '' : 's'} copied to “{result.title}”{result.at ? `, for ${new Date(result.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}. The answers and your notes are in the lesson, where only teachers see them. For A/B versions, choose how to give them to learners under Versions, beside the task in the Class lesson.</p>
          <WinActions><button type="button" className="btn" onClick={onClose}>Done</button><a className="btn primary" href={`/class/${result.classId}/lesson/${result.itemId}`}>Open the lesson</a></WinActions>
        </div> : <>
          <div className="rh-copy-body">
            <div className="rh-copy-main">
              {compactClass ? <div className="rh-copy-class-summary"><span className="rh-class-avatar">{selectedClass.name.slice(0, 1).toUpperCase()}</span><span><b>{selectedClass.name}</b><small>{selectedClass.level || 'Class'} · {selectedClass.learnerCount ?? 0} learners</small></span><button type="button" className="rh-secondary" onClick={() => setShowClassPicker(true)}>Change</button></div> : <h3>1. Choose a Class</h3>}
              {!compactClass && (classes === null ? <p className="rh-muted">Loading your classes…</p> : classes.length === 0 ? <p className="rh-empty">No active classes found. Make a Class first, then return to copy this activity.</p> : <div className="rh-class-list" role="group" aria-label="Choose a Class">
                {classes.map(c => <button type="button" key={c.id} className={`rh-class-card ${classId === c.id ? 'selected' : ''}`} onClick={() => { setClassId(c.id); setDestination('new'); setError(''); setShowClassPicker(false); }} aria-pressed={classId === c.id}>
                  <span className="rh-class-avatar">{c.name.slice(0, 1).toUpperCase()}</span><span><b>{c.name}</b><small>{c.level || 'Class'} · {c.learnerCount ?? 0} learners</small></span><span className="rh-radio" aria-hidden="true" />
                </button>)}
              </div>)}
              <h3>{compactClass ? '1.' : '2.'} Choose a lesson</h3>
              <div className="rh-field"><span>Lesson</span>
                <Select value={destination} options={destinationOptions} onChange={setDestination} label="Lesson" disabled={!classId || lessons === null} />
              </div>
              {destination === 'new' && <div className="rh-field"><label htmlFor="rh-new-lesson-title">New lesson name</label><input id="rh-new-lesson-title" value={newTitle} onChange={event => setNewTitle(event.target.value)} maxLength={120} /></div>}
              {destination === 'new' && <DateTimeField className="rh-field" label="When will you teach it? (if you know)" value={when} onChange={setWhen} />}
              <p className="rh-muted">Choose a lesson you already have and the tasks go at the end of it.</p>
            </div>
            <div className="rh-copy-parts">
              <h3>{compactClass ? '2.' : '3.'} Choose the tasks</h3>
              <p className="rh-muted">Your notes and the answers come too. Learners never see them.</p>
              {availableParts.map(part => <label key={part.id} className="rh-part-row"><input type="checkbox" checked={parts.has(part.id)} onChange={() => setParts(current => { const next = new Set(current); next.has(part.id) ? next.delete(part.id) : next.add(part.id); return next; })} /><span className="rh-part-tick" aria-hidden="true">✓</span><span><b>{part.title}</b><small>{part.detail}</small></span></label>)}
            </div>
          </div>
          <WinActions note={<span className="rh-form-error" role="alert">{error || (!classId ? 'Choose a class to continue.' : !selectedCount ? 'Choose at least one task.' : '')}</span>}>
            <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="btn primary" disabled={!classId || !selectedCount || busy || lessons === null} onClick={() => void copy()}>{busy ? 'Copying…' : `Copy ${selectedCount} task${selectedCount === 1 ? '' : 's'}`}</button>
          </WinActions>
        </>}
    </Window>
  );
}
