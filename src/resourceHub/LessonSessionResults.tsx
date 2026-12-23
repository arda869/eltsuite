import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { Reports } from '../components/Reports';
import type { ClassDoc, Item } from '../lib/classes';
import { db } from '../lib/firebase';
import type { Learner } from '../lib/learners';
import { sessionLessonPath, type PastLesson } from '../lib/lessonSession';

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** One lesson taught with a code: the same reports as in a class, over the learners who joined. */
export function LessonSessionResults({ lesson }: { lesson: PastLesson }) {
  const [c, setC] = useState<ClassDoc | null | undefined>(undefined);
  const [items, setItems] = useState<Item[] | null>(null);
  const [learners, setLearners] = useState<Learner[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const path = `classes/${lesson.classId}`, fail = () => setError(true);
    setC(undefined); setItems(null); setLearners(null); setError(false);
    const stops = [
      onSnapshot(doc(db, path), (s) => setC(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), fail),
      onSnapshot(collection(db, path, 'items'), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item)), fail),
      onSnapshot(collection(db, path, 'learners'), (s) => setLearners(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Learner)), fail),
    ];
    return () => stops.forEach((stop) => stop());
  }, [lesson.classId]);
  if (error || c === null) return <p role="alert" className="rll-error">We couldn’t load these answers just now. Check your connection and try again.</p>;
  if (!c || !items || !learners) return <p role="status">One moment…</p>;
  return (
    <>
      <p className="hint">
        {lesson.open ? <>This lesson is on now. <Link to={`${sessionLessonPath(lesson)}?teach=1`}>Go to the lesson</Link></> : `Names and answers are deleted on ${day(lesson.deleteAt)}.`}
      </p>
      <Reports key={lesson.classId} c={{ ...c, name: lesson.title }} items={items} learners={learners} initialItem={items[0]} />
    </>
  );
}
