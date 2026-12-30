import { ClassSelect } from '../../components/ClassPick';
import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useTeacherClasses } from '../../lib/coteach';
import { NSelect } from '../../components/Select';

// Which class and lesson something from the PDF goes to. Asked the same way everywhere in the PDF app.
export function useLessonChoice(uid?: string) {
  const { classes } = useTeacherClasses(uid);
  const [classId, setClassId] = useState(''), [lessons, setLessons] = useState<{ id: string; title: string }[]>([]), [itemId, setItemId] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    setItemId(''); setLessons([]);
    if (!classId) return;
    let live = true;
    void getDocs(collection(db, 'classes', classId, 'items')).then((s) => live && setLessons(s.docs.filter((d) => d.data().kind !== 'topic' && d.data().type !== 'material' && !d.data().deletedAt).map((d) => ({ id: d.id, title: d.data().title || 'Lesson' })))).catch(() => live && setError('We couldn’t load the lessons. Try again.'));
    return () => { live = false; };
  }, [classId]);
  return { classes: classes ?? [], classId, setClassId, lessons, itemId, setItemId, error };
}
export function LessonChoice({ c }: { c: ReturnType<typeof useLessonChoice> }) {
  return (
    <>
      <label className="field"><span>Class</span><ClassSelect value={c.classId} classes={c.classes} onChange={c.setClassId} /></label>
      <label className="field"><span>Lesson</span><NSelect aria-label="Lesson" value={c.itemId} disabled={!c.classId} onChange={(e) => c.setItemId(e.target.value)}><option value="">{c.classId ? (c.lessons.length ? 'Choose a lesson' : 'No lessons yet') : 'Choose a class first'}</option>{c.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</NSelect></label>
    </>
  );
}
export const nextOrder = async (classId: string, itemId: string) => (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs.reduce((m, t) => Math.max(m, Number(t.data().order) || 0), -1) + 1;
