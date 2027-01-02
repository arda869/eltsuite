import { useEffect, useRef } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { touchDoc } from './sharedDocs';
import { fileLessonOf } from './tasks';

// When a lesson was last worked on, for Carry on with, Recent and the order of files: the time of a change to one of its
// tasks or its notes. Opening it, or leaving it open, isn't one. A file has it as `updatedAt`, a class's lesson as
// `worked`, with who it was. Said at the first change, then once in five minutes at most, and as they leave.
const EVERY = 5 * 60_000;
export type Worked = { at: number; by: string };

/** Something the teacher did is kept: says so. */
export function useWorkedAt(classId: string, itemId: string, uid = ''): () => void {
  const note = useRef(() => {});
  useEffect(() => {
    if (!classId || !itemId || !uid) return;
    // What the page puts right by itself as it opens isn't their change: that starts with a key, a press or a paste.
    let acted = false, at = 0, last = 0, timer = 0;
    const say = () => {
      window.clearTimeout(timer); timer = 0;
      if (!at) return;
      const file = fileLessonOf(classId), worked: Worked = { at, by: uid };
      at = 0; last = Date.now();
      void (file ? touchDoc(file) : updateDoc(doc(db, 'classes', classId, 'items', itemId), { worked }).catch(() => {}));
    };
    const act = () => { acted = true; }, signs = ['keydown', 'pointerdown', 'beforeinput', 'paste', 'drop'] as const;
    note.current = () => { if (!acted) return; at = Date.now(); timer ||= window.setTimeout(say, Math.max(1500, last + EVERY - Date.now())); };
    signs.forEach((n) => window.addEventListener(n, act, true));
    window.addEventListener('pagehide', say);
    return () => { signs.forEach((n) => window.removeEventListener(n, act, true)); window.removeEventListener('pagehide', say); say(); note.current = () => { at = Date.now(); say(); }; }; // what was still being saved as they left counts too
  }, [classId, itemId, uid]);
  return useRef(() => note.current()).current;
}
