import { createContext, useContext, useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { Profile, TextSize } from './teacherProfile';

// Support for one learner in one class: classes/{c}/support/{learnerId}. The class's teachers set it, and only they and
// the learner can read it (firestore.rules). It says what helps and never why: the rules take no words at all.
//   font, size   where the learner's own reading settings start. What they choose themselves comes first
//   script       the script is there with every sound and video that has one (functions/media/script-access.js)
//   simple       minigames in the simple look, on this learner's own screen
//   extra        so many percent more time in tests they start (functions/learning/extra-time.js) and in games they play alone

export type Support = { font?: 'clear'; size?: Extract<TextSize, 'L' | 'XL'>; script?: true; simple?: true; extra?: 25 | 50 | 100 };

const at = (classId: string, learnerId: string) => doc(db, 'classes', classId, 'support', learnerId);

/** What a teacher set for a learner. `is` is null while it is being read, or when it can't be. */
export function useSupport(classId?: string, learnerId?: string): { is: Support | null; failed: boolean } {
  const [got, setGot] = useState<{ key: string; is: Support | null } | null>(null), key = classId && learnerId ? `${classId}/${learnerId}` : '';
  useEffect(() => {
    if (!classId || !learnerId) return;
    return onSnapshot(at(classId, learnerId), (s) => setGot({ key, is: (s.data() as Support | undefined) ?? {} }), () => setGot({ key, is: null }));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const is = key && got?.key === key ? got.is : null;
  return { is, failed: !!key && got?.key === key && !is };
}

/** Everyone's extra time in a class, by learner. For the teachers who can edit the class. */
export function useAlwaysExtra(classId: string): Record<string, { percent: number }> {
  const [all, setAll] = useState<Record<string, { percent: number }>>({});
  useEffect(() => {
    setAll({});
    if (!classId) return;
    return onSnapshot(collection(db, 'classes', classId, 'support'), (s) => setAll(Object.fromEntries(s.docs.filter((d) => d.get('extra')).map((d) => [d.id, { percent: d.get('extra') as number }]))), () => {});
  }, [classId]);
  return all;
}

/** Save all of it. With nothing on, nothing is kept. */
export function saveSupport(classId: string, learnerId: string, next: Support): Promise<void> {
  const kept = Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Support;
  return Object.keys(kept).length ? setDoc(at(classId, learnerId), kept) : deleteDoc(at(classId, learnerId));
}

/** A learner's profile with what their teacher set where they have chosen nothing themselves. */
export function withSupport(p: Profile | null, s: Support | null): Profile | null {
  if (!p || !s || !(s.font || s.size)) return p;
  return { ...p, textSize: p.textSize ?? s.size, reading: { ...(s.font ? { font: s.font } : {}), ...(p.reading ?? {}) } };
}

/** What is on, in words a learner reads. */
export function supportWords(s: Support | null): string[] {
  if (!s) return [];
  return [s.font && 'Clearer font', s.size && (s.size === 'XL' ? 'Extra large text' : 'Large text'), s.script && 'The script, with sound and video', s.simple && 'Minigames with a simple look', s.extra && `${s.extra}% more time in tests and in games you play alone`].filter((x): x is string => !!x);
}

/** This learner's own, on every page they open. Nobody else's is ever read. */
export const MySupport = createContext<Support | null>(null);
export const useMySupport = () => useContext(MySupport);
