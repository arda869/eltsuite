import { DestinationPicker } from './WorkWindows';
import { Window } from './Window';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import { copyLesson, copyTask, hasCollab, type CollabCopy } from '../lib/copy';
import { tasksCol } from '../lib/tasks';
import { CollabChoice } from './CollabChoice';

type Opt = { id: string; detail?: string; name: string };

// "Copy to…": a lesson to a class, or a task to a lesson in any of the teacher's classes.
export function CopyDialog({ kind, fromClass, itemId, taskId, title, onClose, onDone }: { kind: 'lesson' | 'task'; fromClass: string; itemId: string; taskId?: string; title: string; onClose: () => void; onDone?: (msg: string) => void }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<Opt[]>([]);
  // A lesson goes to another class: this one isn't offered, and nothing is chosen for the teacher.
  const [toClass, setToClass] = useState(kind === 'lesson' ? '' : fromClass);
  const [stage,setStage] = useState<'class'|'lesson'>('class');
  const [lessons, setLessons] = useState<Opt[]>([]);
  const [toItem, setToItem] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [collab, setCollab] = useState<CollabCopy>('copy');
  const [hasDocs, setHasDocs] = useState(false);
  // Does it have shared documents or slides? Then ask what the copy should open.
  useEffect(() => {
    if (kind === 'task' && taskId) getDoc(doc(tasksCol(fromClass, itemId), taskId)).then((s) => setHasDocs(hasCollab(s.data()?.content)), () => {});
    else getDocs(tasksCol(fromClass, itemId)).then((s) => setHasDocs(s.docs.some((d) => hasCollab(d.data().content))), () => {});
  }, [kind, fromClass, itemId, taskId]);

  useEffect(() => {
    if (!user) return;
    allTeacherClasses(user.uid).then((all) => setClasses(all.filter((c) => c.status !== 'deleted' && canEdit(c, user.uid) && (kind === 'task' || c.id !== fromClass)).map((c) => ({ id: c.id, name: c.name, detail: [c.level, c.learnerCount ? `${c.learnerCount} ${c.learnerCount === 1 ? 'learner' : 'learners'}` : ''].filter(Boolean).join(' · ') }))));
  }, [user, kind, fromClass]);
  useEffect(() => {
    if (kind !== 'task' || !toClass) return;
    getDocs(collection(db, 'classes', toClass, 'items')).then((s) => {
      const list = s.docs.map((d) => ({ id: d.id, name: d.data().title as string, order: d.data().order as number })).sort((a, b) => a.order - b.order);
      setLessons(list);
      setToItem((cur) => (list.some((l) => l.id === cur) ? cur : list[0]?.id ?? ''));
    });
  }, [kind, toClass]);

  async function go() {
    setBusy(true);
    setErr('');
    try {
      if (kind === 'lesson') {
        await copyLesson(fromClass, itemId, toClass, { title: toClass === fromClass ? `${title} (copy)` : title, collab: hasDocs ? collab : 'same' });
        onDone?.(`Copied to ${classes.find((c) => c.id === toClass)?.name ?? 'the class'}. The copy is hidden until you show it.`);
      } else if (taskId && toItem) {
        await copyTask(fromClass, itemId, taskId, toClass, toItem, toClass === fromClass && toItem === itemId ? ' (copy)' : '', hasDocs ? collab : 'same');
        onDone?.(`Copied to “${lessons.find((l) => l.id === toItem)?.name ?? 'the lesson'}”.`);
      }
      onClose();
    } catch (e) {
      console.error(e);
      setErr('We couldn’t copy that just now. Check your connection and try again. Nothing has changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Window title={<>Copy “{title}”</>} label="Copy to" onClose={onClose} closeDisabled={busy} size="md" steady className="wn-dest"
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !toClass || (kind === 'task' && !toItem)} onClick={go}>{busy ? 'Copying…' : 'Copy'}</button>
      </>}>
        <DestinationPicker label={stage === 'class' ? 'Classes' : 'Lessons'} items={stage === 'class' ? classes.map(c => ({id:c.id,label:c.name,detail:c.id === fromClass ? 'This class' : c.detail,icon:'groups'})) : lessons.map(lesson => ({id:lesson.id,label:lesson.name,detail:lesson.id === itemId && toClass === fromClass ? 'This lesson' : classes.find(c => c.id === toClass)?.name,icon:'lesson'}))} selected={stage === 'class' ? toClass : toItem} onSelect={id => {if(stage === 'class'){setToClass(id);if(kind === 'task')setStage('lesson');}else setToItem(id);}} breadcrumbs={stage === 'class' ? 'Your classes' : <>Your classes / {classes.find(c => c.id === toClass)?.name}</>} onBack={stage === 'lesson' ? () => setStage('class') : undefined} empty={stage === 'class' ? kind === 'lesson' ? 'You have no other class yet. Make a class and it will appear here.' : 'You have no class yet. Make a class and it will appear here.' : 'This class has no lessons yet.'}/>
        <div className="destination-summary"><strong>{toClass ? `Copy to ${classes.find(c => c.id === toClass)?.name || 'a class'}` : 'Choose a class'}{kind === 'task' && toItem ? ` / ${lessons.find(lesson => lesson.id === toItem)?.name || 'lesson'}` : ''}</strong><br/>{kind === 'lesson' ? 'The copied lesson starts hidden from learners until you show it.' : 'The task is added at the end of the lesson.'}</div>
        {hasDocs && <CollabChoice value={collab} onChange={setCollab} />}
        {err && <span className="error" role="alert">{err}</span>}
    </Window>
  );
}
