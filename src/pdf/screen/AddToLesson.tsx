import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../../lib/firebase';
import { useTeacherClasses } from '../../lib/coteach';
import { addTask } from '../../lib/tasks';
import { NSelect } from '../../components/Select';
import { Window } from '../../components/Window';
import { saveClassPdf, type PageSize } from '../pdfData';

// Which class and lesson something from the PDF goes to. Asked the same way everywhere in the PDF app.
export function useLessonChoice(uid?: string) {
  const { classes } = useTeacherClasses(uid);
  const [classId, setClassId] = useState(''), [lessons, setLessons] = useState<{ id: string; title: string }[]>([]), [itemId, setItemId] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    setItemId(''); setLessons([]);
    if (!classId) return;
    let live = true;
    void getDocs(collection(db, 'classes', classId, 'items')).then((s) => live && setLessons(s.docs.filter((d) => d.data().kind !== 'topic' && !d.data().deletedAt).map((d) => ({ id: d.id, title: d.data().title || 'Lesson' })))).catch(() => live && setError('We couldn’t load the lessons. Try again.'));
    return () => { live = false; };
  }, [classId]);
  return { classes: classes ?? [], classId, setClassId, lessons, itemId, setItemId, error };
}
export function LessonChoice({ c }: { c: ReturnType<typeof useLessonChoice> }) {
  return (
    <>
      <label className="field"><span>Class</span><NSelect aria-label="Class" value={c.classId} onChange={(e) => c.setClassId(e.target.value)}><option value="">Choose a class</option>{c.classes.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</NSelect></label>
      <label className="field"><span>Lesson</span><NSelect aria-label="Lesson" value={c.itemId} disabled={!c.classId} onChange={(e) => c.setItemId(e.target.value)}><option value="">{c.classId ? (c.lessons.length ? 'Choose a lesson' : 'No lessons yet') : 'Choose a class first'}</option>{c.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</NSelect></label>
    </>
  );
}
export const nextOrder = async (classId: string, itemId: string) => (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs.reduce((m, t) => Math.max(m, Number(t.data().order) || 0), -1) + 1;

export function AddToLesson({ me, bytes, sizes, title, boxes, onClose }: { me: string; bytes: Uint8Array; sizes: PageSize[]; title: string; /** The boxes learners write in, on its gaps. */ boxes?: () => Promise<JSONContent[]>; onClose: () => void }) {
  const c = useLessonChoice(me), [name, setName] = useState(title), [busy, setBusy] = useState(false), [error, setError] = useState(''), [link, setLink] = useState('');
  const add = async () => {
    setBusy(true); setError('');
    try {
      const places = (await boxes?.()) ?? [];
      const media = await saveClassPdf(c.classId, bytes, sizes, name.trim() || title);
      const id = await addTask(c.classId, c.itemId, await nextOrder(c.classId, c.itemId), 'task', { title: name.trim() || 'Task', instructions: '', content: { type: 'doc', content: [{ type: 'pdfBlock', attrs: { src: `media:${media}`, pages: sizes, title: name.trim() || title, inLesson: true }, ...(places.length ? { content: places } : {}) }, { type: 'paragraph' }] } });
      setLink(`/class/${c.classId}/lesson/${c.itemId}?task=${id}`);
    } catch (e) { console.error(e); setError('We couldn’t add the PDF to the lesson just now. Check your connection and try again. Your PDF is unchanged.'); }
    finally { setBusy(false); }
  };
  return (
    <Window steady title={link ? 'The learner’s copy is in your lesson' : 'Add the learner’s copy to a lesson'} size="sm" onClose={onClose}
      actions={<><button type="button" className="btn" onClick={onClose}>{link ? 'Close' : 'Cancel'}</button>{link ? <a className="btn primary" href={link} target="_blank" rel="noopener noreferrer">Open the task</a> : <button type="button" className="btn primary" disabled={!c.itemId || busy} onClick={() => void add()}>{busy ? 'Adding…' : 'Add to the lesson'}</button>}</>}>
      {link ? <p>The PDF is at the end of the lesson, as a new task. The task stays the same when you change this PDF.</p> : <div className="rtt-form"><label className="field"><span>Task title</span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label><LessonChoice c={c} />{(error || c.error) && <p className="error" role="alert">{error || c.error}</p>}</div>}
    </Window>
  );
}
