import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import type { MenuItem } from '../components/ContextMenu';
import { auth, db } from './firebase';
import { useTeacherClasses } from './coteach';

// The classes that have a lesson made from a lesson file: each lesson says which file it came from (addToClass in lessonFiles.ts).

export type MadeLesson = { classId: string; className: string; itemId: string };
export const lessonAddress = (l: Pick<MadeLesson, 'classId' | 'itemId'>) => `/class/${l.classId}/lesson/${l.itemId}`;
/** “In B1 Evening”, or “In 3 classes”. */
export const inClassesText = (l: MadeLesson[]) => { const n = new Set(l.map((x) => x.classId)).size; return !n ? '' : n === 1 ? `In ${l[0].className}` : `In ${n} classes`; };
/** A way to each of them, in the file's menu. */
export const madeRows = (l: MadeLesson[], open: (to: string) => void): MenuItem[] => l.map((x) => ({ label: `Open in ${x.className}`, icon: 'classes', onClick: () => open(lessonAddress(x)) }));

export function useMadeFrom(fileId?: string): MadeLesson[] {
  const { classes } = useTeacherClasses(fileId ? auth.currentUser?.uid : undefined), active = (classes ?? []).filter((c) => c.status === 'active');
  const [rows, setRows] = useState<Record<string, MadeLesson[]>>({}), key = active.map((c) => `${c.id} ${c.name}`).join('\n');
  useEffect(() => {
    setRows({});
    if (!fileId) return;
    const stops = active.map((c) => onSnapshot(query(collection(db, 'classes', c.id, 'items'), where('fromFile', '==', fileId)),
      (s) => setRows((r) => (s.size || r[c.id]?.length ? { ...r, [c.id]: s.docs.map((d) => ({ classId: c.id, className: c.name, itemId: d.id })) } : r)), () => {}));
    return () => stops.forEach((stop) => stop());
  }, [fileId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => Object.values(rows).flat(), [rows]);
}
