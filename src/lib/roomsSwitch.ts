import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

// Which call screen online lessons use (publicSettings/rooms.lessonScreen). On, the usual setting, or
// when the setting has never been made or can't be read: the call sits inside the lesson, with groups.
// Off: the call window beside the lesson, as before December 2026. A super admin changes it in Super
// Admin → Apps (firestore.rules); open lessons change over at once and nobody leaves their call.
const ref = () => doc(db, 'publicSettings', 'rooms');

export function useLessonScreen(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => onSnapshot(ref(), (s) => setOn(s.data()?.lessonScreen !== false), () => setOn(true)), []);
  return on;
}
export const setLessonScreen = (lessonScreen: boolean) => setDoc(ref(), { lessonScreen, at: serverTimestamp() });
