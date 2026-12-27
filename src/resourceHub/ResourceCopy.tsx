import { DateTimeField } from '../components/DateTimeField';
import { useEffect, useMemo, useState } from 'react';
import { WinActions, Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { collection, getDocs } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import { tasksCol } from '../lib/tasks';
import { updateItem, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { allTaught, nextLesson, topicForNew } from '../lib/classList';
import { appendTasksFromImport, createLessonFromImport, visibleTaskCount, withOwnDocuments } from '../lib/transfer';
import { CopyLater } from '../things/CopyLater';
import { Select } from '../components/Select';
import { TopicChoice } from '../components/TopicChoice';
import { useSearchParams } from 'react-router-dom';
import type { HubActivity } from './catalog';
import { learnerParts, tasksFor } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';
import { recordAddedToClass } from './hub-state';

type ClassLesson = Pick<Item, 'id' | 'title' | 'type' | 'hidden' | 'taskCount'>;

const learnersOf = (c: ClassDoc) => (c.learnerCount === 1 ? '1 learner' : `${c.learnerCount ?? 0} learners`);

export function ResourceCopy({ activity, onClose, preferredClassId }: { activity: HubActivity; onClose: () => void; preferredClassId?: string }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [showClassPicker, setShowClassPicker] = useState(!preferredClassId);
  const [lessons, setLessons] = useState<ClassLesson[] | null>(null);
  const [destination, setDestination] = useState('new');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicId, setTopicId] = useState('');
  // The topic + Add was used from, when the teacher came here from the class.
  const [params] = useSearchParams(), cameFor = params.get('classId') === classId ? params.get('topicId') : null;
  const [newTitle, setNewTitle] = useState(activity.title);
  const availableParts = learnerParts(activity);
  const [parts, setParts] = useState<Set<string>>(() => new Set(availableParts.map(part => part.id)));
  const hasVersions = (activity.editorSections ?? []).some(s => s.audience === 'learner' && s.versionLabel && parts.has(s.id));
  const [when, setWhen] = useState('');
  const [showNow, setShowNow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ classId: string; itemId: string; title: string; at?: number; hidden: boolean } | null>(null);
  const selectedClass = classes?.find(c => c.id === classId);
  const compactClass = !!preferredClassId && !!selectedClass && !showClassPicker;

  useEffect(() => {
    if (!user) return;
    let active = true;
    allTeacherClasses(user.uid)
      .then(rows => { if (active) { const available = rows.filter(c => c.status === 'active' && canEdit(c, user.uid)); setClasses(available); if (preferredClassId && available.some(c => c.id === preferredClassId)) setClassId(current => current || preferredClassId); else setShowClassPicker(true); } })
      .catch(() => { if (active) { setClasses([]); setError('We couldn’t load your classes. Check your connection and try again.'); } });
    return () => { active = false; };
  }, [user, preferredClassId]);

  useEffect(() => {
    setTopics([]); setTopicId('');
    if (!classId) { setLessons([]); return; }
    let active = true;
    setLessons(null);
    Promise.all([getDocs(collection(db, 'classes', classId, 'items')), getDocs(collection(db, 'classes', classId, 'topics'))])
      .then(([snapshot, groups]) => {
        if (!active) return;
        const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Item));
        const list = groups.docs.map(d => ({ id: d.id, ...d.data() } as Topic)).sort((a, b) => a.order - b.order);
        setTopics(list);
        // The same topic as + Add in the class takes.
        setTopicId(list.find(t => t.id === cameFor)?.id ?? topicForNew(list, t => allTaught(items.filter(i => i.topicId === t.id)) > 0, nextLesson(items)?.topicId, t => !items.some(i => i.topicId === t.id)) ?? '');
        setLessons(items.filter(item => item.type === 'lesson'));
      })
      .catch(() => { if (active) { setLessons([]); setError('We couldn’t load this class’s lessons. Try again.'); } });
    return () => { active = false; };
  }, [classId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCount = parts.size;
  const destinationOptions = useMemo(() => [
    { v: 'new', label: 'A new lesson', hint: 'A lesson of its own in this class' },
    ...(lessons ?? []).map(lesson => ({ v: lesson.id, label: lesson.title, hint: lesson.hidden ? 'The tasks go at the end. Hidden from learners' : 'The tasks go at the end' })),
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
        itemId = await createLessonFromImport(selectedClass.id, topicId || null, title, chosen);
        const at = when ? new Date(when).getTime() : NaN;
        await updateItem(selectedClass.id, itemId, { hidden: !showNow, ...(Number.isFinite(at) ? { schedule: { at } } : {}) });
      } else {
        const existing = await getDocs(tasksCol(selectedClass.id, itemId));
        const order = existing.docs.reduce((max, task) => Math.max(max, Number(task.data().order) || 0), -1) + 1;
        await appendTasksFromImport(selectedClass.id, itemId, await withOwnDocuments(chosen), order);
        const existingVisible = existing.docs.filter(task => task.data().kind !== 'section' && !task.data().hidden).length;
        await updateItem(selectedClass.id, itemId, { taskCount: existingVisible + visibleTaskCount(chosen) });
      }
      setResult({ classId: selectedClass.id, itemId, title, at: destination === 'new' && when ? new Date(when).getTime() : undefined, hidden: destination === 'new' ? !showNow : !!lessons?.find(lesson => lesson.id === destination)?.hidden });
      recordResourceMetric(activity.id, 'copy');
      recordAddedToClass(user?.uid, activity.id);
    } catch (cause) {
      console.error('Resource Hub class copy failed', cause);
      setError('We couldn’t add all of it to the class. Look in the class first, then try again.');
    } finally { setBusy(false); }
  };

  // One name for the whole job: the button that opens this, its title and its own button.
  const into = !selectedClass ? 'a class' : selectedClass.name.length > 32 ? 'this class' : selectedClass.name;
  return (
    <Window steady className="rh-dialog rh-copy" size="lg" title={`Add to ${selectedClass?.name ?? 'a class'}`} sub="You get your own copy to change. The original stays as it is." onClose={onClose} closeDisabled={busy}>
        {result ? <div className="rh-copy-success">
          <div className="rh-success-mark" aria-hidden="true"><UiIcon name="check" size={26} /></div>
          <h3>It’s in {selectedClass?.name}</h3>
          <p><b>{result.hidden ? `“${result.title}” is hidden, so your learners can’t see it yet. Show it when you’re ready.` : 'Your learners can see it now.'}</b></p>
          <p>{selectedCount === 1 ? '1 task is' : `${selectedCount} tasks are`} in “{result.title}”{result.at ? `, for ${new Date(result.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}. The answers and your notes are in the lesson, where only teachers see them.{hasVersions && ' Choose who gets Learner A and Learner B under Versions, beside the task in the lesson.'}</p>
          <WinActions><button type="button" className="btn" onClick={onClose}>Done</button><a className="btn primary" href={`/class/${result.classId}/lesson/${result.itemId}`}>Open the lesson</a></WinActions>
        </div> : <>
          <div className="rh-copy-body">
            <div className="rh-copy-main">
              {compactClass ? <div className="rh-copy-class-summary"><span className="rh-class-avatar">{selectedClass.name.slice(0, 1).toUpperCase()}</span><span><b>{selectedClass.name}</b><small>{selectedClass.level || 'Class'} · {learnersOf(selectedClass)}</small></span><button type="button" className="rh-secondary" onClick={() => setShowClassPicker(true)}>Change</button></div> : <h3>1 · Which class?</h3>}
              {!compactClass && (classes === null ? <p className="rh-muted">Loading your classes…</p> : classes.length === 0 ? <p className="rh-empty">No classes yet. Make a class first, then come back to add this activity.</p> : <div className="rh-class-list" role="group" aria-label="Which class?">
                {classes.map(c => <button type="button" key={c.id} className={`rh-class-card ${classId === c.id ? 'selected' : ''}`} onClick={() => { setClassId(c.id); setDestination('new'); setError(''); setShowClassPicker(false); }} aria-pressed={classId === c.id}>
                  <span className="rh-class-avatar">{c.name.slice(0, 1).toUpperCase()}</span><span><b>{c.name}</b><small>{c.level || 'Class'} · {learnersOf(c)}</small></span><span className="rh-radio" aria-hidden="true" />
                </button>)}
              </div>)}
              <h3>{compactClass ? '1' : '2'} · Where should it go?</h3>
              <div className="rh-field"><span>Lesson</span>
                <Select value={destination} options={destinationOptions} onChange={setDestination} label="Lesson" disabled={!classId || lessons === null} />
              </div>
              {destination === 'new' && <div className="rh-field"><label htmlFor="rh-new-lesson-title">New lesson name</label><input id="rh-new-lesson-title" value={newTitle} onChange={event => setNewTitle(event.target.value)} maxLength={120} /></div>}
              {destination === 'new' && <TopicChoice className="rh-field" topics={topics} value={topicId} onChange={setTopicId} />}
              {destination === 'new' && <DateTimeField className="rh-field" label="When will you teach it? (if you know)" value={when} onChange={setWhen} />}
              {destination === 'new' && <label className="check-row"><input type="checkbox" checked={showNow} onChange={event => setShowNow(event.target.checked)} />Show it to learners now</label>}
              <p className="rh-muted">{destination !== 'new' ? 'The tasks go at the end of this lesson.' : showNow ? 'Your learners can open it as soon as you add it.' : 'Only you see it until you show it.'}</p>
            </div>
            <div className="rh-copy-parts">
              <h3>{compactClass ? '2' : '3'} · Which tasks?</h3>
              <p className="rh-muted">Your notes and the answers come too. Learners never see them.</p>
              {availableParts.map(part => <label key={part.id} className="rh-part-row"><input type="checkbox" checked={parts.has(part.id)} onChange={() => setParts(current => { const next = new Set(current); next.has(part.id) ? next.delete(part.id) : next.add(part.id); return next; })} /><span><b>{part.title}</b>{part.detail && <small>{part.detail}</small>}</span></label>)}
            </div>
          </div>
          <WinActions note={<CopyLater thing={{ kind: 'activity', name: activity.title, from: { at: 'hub', id: activity.id, ...(selectedCount < availableParts.length ? { parts: [...parts] } : {}) } }} disabled={busy || !selectedCount} onCopied={onClose} error={error || (!classId ? 'Choose a class to continue.' : !selectedCount ? 'Choose at least one task.' : '')} />}>
            <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="btn primary" disabled={!classId || !selectedCount || busy || lessons === null} onClick={() => void copy()}>{busy ? 'Adding…' : `Add to ${into}`}</button>
          </WinActions>
        </>}
    </Window>
  );
}
