import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { updateItem } from './classes';
import { fileLessonOf } from './tasks';
import type { Density } from './worksheet';

// How tightly a lesson prints, one choice for the lesson: on the lesson item in a class, or on the
// lesson file. The Paper view and the Print screen read and change the same value.
export const densityOf = (x?: { density?: unknown } | null): Density => (x?.density === 'dense' ? 'dense' : 'cozy');
export function saveDensity(classId: string, itemId: string, density: Density) {
  const file = fileLessonOf(classId);
  return file ? updateDoc(doc(db, 'sharedDocs', file), { density }) : updateItem(classId, itemId, { density });
}
