import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { ClassDoc, Item } from '../../lib/classes';
import type { DialogueContext } from '../../lib/speech';
import { classProfile } from '../../../functions/messaging/class-rules.js';

// Who a listening or a song is for: one of the teacher's classes, whose level, learners and goals the words then fit,
// or nobody in particular, and then they say who (their level and age group).
export type Who = { classId: string; lessonId: string; level: string; courseType: string; ageGroup: string };
export const COURSE_TYPES = ['General English', 'Business English', 'Academic English (EAP)', 'Exam preparation', 'English for specific purposes'];
export const AGE_GROUPS = ['Adults', 'Young learners', 'Teenagers', 'Mixed ages'];
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const anyone: Who = { classId: '', lessonId: '', level: 'B1', courseType: 'General English', ageGroup: 'Adults' };

/** A class's level, course and age group. */
export function whoIn(c: ClassDoc, lessonId = ''): Who {
  const p = classProfile(c), course = p?.courseType === 'Academic English' ? 'Academic English (EAP)' : p?.courseType;
  return {
    classId: c.id, lessonId,
    level: ['Pre-A1', ...LEVELS].includes(c.level) ? c.level : 'B1',
    courseType: course && COURSE_TYPES.includes(course) ? course : 'General English',
    ageGroup: c.lessonStyle === 'young' ? 'Young learners' : p?.ageGroup && AGE_GROUPS.includes(p.ageGroup) ? p.ageGroup : 'Adults',
  };
}
export function contextOf(w: Who, c?: ClassDoc, lesson?: Item): DialogueContext {
  const p = c?.learningProfile;
  return {
    courseType: w.courseType, ageGroup: w.ageGroup,
    ...(c ? { className: c.name.slice(0, 160) } : {}),
    ...(lesson ? { lessonTitle: lesson.title.slice(0, 160) } : {}),
    ...(p?.goals ? { goals: p.goals.slice(0, 600) } : {}),
    ...(p?.needs ? { needs: p.needs.slice(0, 600) } : {}),
  };
}
/** The songs know three age groups. */
export const songAudience = (ageGroup: string) => (['Young learners', 'Teenagers'].includes(ageGroup) ? ageGroup : 'Adults');

export function useLessons(classId: string) {
  const [got, setGot] = useState<{ classId: string; lessons: Item[]; failed?: boolean } | null>(null);
  useEffect(() => {
    if (!classId) return;
    let gone = false;
    getDocs(collection(db, 'classes', classId, 'items')).then(
      (s) => { if (!gone) setGot({ classId, lessons: s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Item, 'id'>) })).filter((i) => i.type === 'lesson').sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) }); },
      () => { if (!gone) setGot({ classId, lessons: [], failed: true }); });
    return () => { gone = true; };
  }, [classId]);
  return useMemo(() => (got && got.classId === classId ? got : null), [got, classId]);
}
