import { useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useAuth } from './auth';
import type { ClassDoc } from './classes';
import { db } from './firebase';

/** Learners see their teacher's name on their pages and in Messages: each class of the teacher's own keeps it, as it is now. */
export function useMyNameOnClasses(classes: ClassDoc[] | null | undefined) {
  const { user, profile } = useAuth(), name = user?.displayName || (profile?.role === 'teacher' ? profile.displayName : '') || '', uid = user?.uid;
  const key = JSON.stringify((classes ?? []).map((c) => c.id));
  useEffect(() => {
    if (!name) return;
    for (const c of classes ?? []) if (c.teacherId === uid && (c as ClassDoc & { teacherName?: string }).teacherName !== name) updateDoc(doc(db, 'classes', c.id), { teacherName: name }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, name, uid]);
}
