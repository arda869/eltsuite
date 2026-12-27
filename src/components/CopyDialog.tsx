import { DestinationPicker } from './WorkWindows';
import { Window } from './Window';
import { CopyLater } from '../things/CopyLater';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import { copyLesson, copyTask, hasCollab, type CollabCopy } from '../lib/copy';
import { tasksCol } from '../lib/tasks';
import { CollabChoice } from './CollabChoice';
import { copying, NOT_COPIED, setJob } from '../lib/fileJobs';
import { notice } from '../schwa/store';

type Opt = { id: string; detail?: string; name: string };

// "Copy to…": a lesson to a class, or a task to a lesson in any of the teacher's classes.
export function CopyDialog({ kind, fromClass, itemId, taskId, title, tasks = 0, onClose, onDone }: { tasks?: number; kind: 'lesson' | 'task'; fromClass: string; itemId: string; taskId?: string; title: string; onClose: () => void; onDone?: (msg: string) => void }) {
  const { user } = useAuth(), navigate = useNavigate();
  const [classes, setClasses] = useState<Opt[]>([]);
  const [toClass, setToClass] = useState(kind === 'task' ? fromClass : ''); // a lesson usually goes to another class: the teacher says which
  const [stage,setStage] = useState<'class'|'lesson'>('class');
  const [lessons, setLessons] = useState<Opt[]>([]);
  const [toItem, setToItem] = useState('');
  const [collab, setCollab] = useState<CollabCopy>('copy');
  const [hasDocs, setHasDocs] = useState(false);
  // Does it have shared documents or slides? Then ask what the copy should open.
  useEffect(() => {
    if (kind === 'task' && taskId) getDoc(doc(tasksCol(fromClass, itemId), taskId)).then((s) => setHasDocs(hasCollab(s.data()?.content)), () => {});
    else getDocs(tasksCol(fromClass, itemId)).then((s) => setHasDocs(s.docs.some((d) => hasCollab(d.data().content))), () => {});
  }, [kind, fromClass, itemId, taskId]);

  useEffect(() => {
    if (!user) return;
    allTeacherClasses(user.uid).then((all) => {
      const list = all.filter((c) => c.status !== 'deleted' && canEdit(c, user.uid) && (kind === 'task' || c.id !== fromClass)).map((c) => ({ id: c.id, name: c.name, detail: [c.level, c.learnerCount ? `${c.learnerCount} ${c.learnerCount === 1 ? 'learner' : 'learners'}` : ''].filter(Boolean).join(' · ') }));
      setClasses(list);
      if (kind === 'lesson' && list.length === 1) setToClass((cur) => cur || list[0].id); // only one place it can go
    });
  }, [user, kind, fromClass]);
  useEffect(() => {
    if (kind !== 'task' || !toClass) return;
    getDocs(collection(db, 'classes', toClass, 'items')).then((s) => {
      const list = s.docs.map((d) => ({ id: d.id, name: d.data().title as string, order: d.data().order as number })).sort((a, b) => a.order - b.order);
      setLessons(list);
      setToItem((cur) => (list.some((l) => l.id === cur) ? cur : list[0]?.id ?? ''));
    });
  }, [kind, toClass]);

  // The window closes at once. The copy goes on in the panel at the bottom right, wherever the teacher goes, and
  // is there only when all of it is (lib/copy.ts).
  function go() {
    const how = hasDocs ? collab : 'same', same = toClass === fromClass, place = classes.find((c) => c.id === toClass)?.name ?? 'the class', lesson = lessons.find((l) => l.id === toItem)?.name ?? 'the lesson';
    if (kind === 'lesson') void copying(title, (at) => copyLesson(fromClass, itemId, toClass, { title: same ? `${title} (copy)` : title, collab: how, at }), (id, job) => {
      notice(['lesson-copied']);
      setJob(job, { says: `In ${place}, hidden from learners until you show it`, open: () => navigate(`/class/${toClass}/lesson/${id}`) });
      onDone?.(`Copied to ${place}. The copy is hidden until you show it.`);
    }, NOT_COPIED);
    else if (taskId && toItem) void copying(title, (at) => copyTask(fromClass, itemId, taskId, toClass, toItem, same && toItem === itemId ? ' (copy)' : '', how, at), (id, job) => {
      if (!same) notice(['task-copied', { from: itemId, to: toClass, tasks }]);
      setJob(job, { says: `In “${lesson}”`, open: () => navigate(`/class/${toClass}/lesson/${toItem}?task=${id}`) });
      onDone?.(`Copied to “${lesson}”.`);
    }, NOT_COPIED);
    onClose();
  }

  return (
    <Window title={<>Copy “{title}”</>} label="Copy to" onClose={onClose} size="md" steady className="wn-dest"
      note={kind === 'task' && taskId ? <CopyLater thing={{ kind: 'task', name: title, from: { at: 'task', classId: fromClass, itemId, taskId } }} onCopied={onClose} /> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={!toClass || (kind === 'task' && !toItem)} onClick={go}>Copy</button>
      </>}>
        <DestinationPicker opens={stage === 'class' && kind === 'task'} label={stage === 'class' ? 'Classes' : 'Lessons'} items={stage === 'class' ? classes.map(c => ({id:c.id,label:c.name,detail:c.id === fromClass ? 'This class' : undefined,icon:'groups'})) : lessons.map(lesson => ({id:lesson.id,label:lesson.name,detail:lesson.id === itemId && toClass === fromClass ? 'This lesson' : classes.find(c => c.id === toClass)?.name,icon:'lessonDevices'}))} selected={stage === 'class' ? toClass : toItem} onSelect={id => {if(stage === 'class'){setToClass(id);if(kind === 'task')setStage('lesson');}else setToItem(id);}} breadcrumbs={stage === 'class' ? 'Your classes' : <>Your classes / {classes.find(c => c.id === toClass)?.name}</>} onBack={stage === 'lesson' ? () => setStage('class') : undefined} empty={stage === 'class' ? 'You have no other classes to copy to yet.' : 'This class has no lessons yet.'}/>
        <div className="destination-summary"><strong>{toClass ? `Copy to ${classes.find(c => c.id === toClass)?.name || 'a class'}` : 'Choose a class'}{kind === 'task' && toItem ? ` / ${lessons.find(lesson => lesson.id === toItem)?.name || 'lesson'}` : ''}</strong><br/>{kind === 'lesson' ? 'The copied lesson starts hidden from learners until you show it.' : 'The task is added at the end of the lesson.'}</div>
        {hasDocs && <CollabChoice value={collab} onChange={setCollab} />}
    </Window>
  );
}
