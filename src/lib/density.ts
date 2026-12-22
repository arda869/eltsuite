import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { updateItem } from './classes';
import { fileLessonOf } from './tasks';
import type { Density } from './worksheet';

// How tightly a lesson sits, one choice for the lesson, on screen and on paper: on the lesson item in a
// class, or on the lesson file. The Paper view and the Print screen read and change the same value; the
// lesson on screen (the editor, As a learner, Teach live, learners' pages) reads it as data-density.
export const densityOf = (x?: { density?: unknown } | null): Density => (x?.density === 'dense' ? 'dense' : 'cozy');
export function saveDensity(classId: string, itemId: string, density: Density) {
  const file = fileLessonOf(classId);
  return file ? updateDoc(doc(db, 'sharedDocs', file), { density }) : updateItem(classId, itemId, { density });
}
