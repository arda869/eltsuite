import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, Timestamp, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';

// “You were tagged” notifications, and replies in a discussion you started. `to` is a learnerId, or 'teacher'.
export type Notice = { id: string; to: string; fromName: string; fromUid: string; what: string; text: string; itemId: string; taskId: string; /** the comment it is in, opened with the task */ comment?: string; /** Not a tag: work of this kind waits, and this is where it is checked. */ link?: string; at?: Timestamp };

// In a discussion, whoever started it hears of every reply; only the people named with @ are tagged.
export const TAGGED_THERE = 'in a discussion';
export const repliedIn = (title: string) => `in “${title}”`;
/** What happened, before `what`: “Mia replied in “…””, “Mia tagged you in a discussion”. */
export const didWhat = (n: Pick<Notice, 'itemId' | 'what'>) => (n.itemId === 'disc' && n.what !== TAGGED_THERE ? 'replied' : 'tagged you');

export async function notify(classId: string, n: Omit<Notice, 'id' | 'at'>) {
  await addDoc(collection(db, 'classes', classId, 'notices'), { ...n, at: serverTimestamp() });
}

// Tags waiting for this person in these classes, oldest first: the ones they haven't opened or dismissed,
// whether they came with the page open or a few days ago. What they have seen is kept with their profile, so a
// tag seen on one device doesn't come back on another, and a co-teacher's tags stay theirs to see.
const DAYS_7 = 7 * 86400000;
const when = (n: Notice) => n.at?.toMillis?.() ?? Date.now();
export type Tag = Notice & { classId: string };
export function useTags(classIds: string[], to: string, uid?: string) {
  const [byClass, setByClass] = useState<Record<string, Tag[]>>({});
  const [seen, setSeen] = useState<Record<string, number> | null>(null);
  const since = useRef(Date.now() - DAYS_7);
  const ids = to && uid ? classIds.join(' ') : '';
  useEffect(() => {
    if (!uid || !to) return;
    return onSnapshot(doc(db, 'users', uid), (s) => setSeen((s.data()?.tagsSeen as Record<string, number> | undefined) ?? {}), () => setSeen({}));
  }, [uid, to]);
  useEffect(() => {
    setByClass({});
    const stops = ids.split(' ').filter(Boolean).map((classId) => {
      const all = collection(db, 'classes', classId, 'notices');
      return onSnapshot(
        // Learners may only read their own; a teacher asks for the last days only.
        to === 'teacher' ? query(all, where('at', '>', Timestamp.fromMillis(since.current))) : query(all, where('to', '==', to)),
        (s) => setByClass((x) => ({ ...x, [classId]: s.docs.map((d) => ({ id: d.id, classId, ...(d.data() as Omit<Notice, 'id'>) })).filter((n) => n.to === to && n.fromUid !== uid && when(n) > since.current) })),
        () => {},
      );
    });
    return () => stops.forEach((stop) => stop());
  }, [ids, to, uid]);
  const tags = useMemo(() => (seen ? Object.values(byClass).flat().filter((n) => !seen[n.id]).sort((a, b) => when(a) - when(b)) : []), [byClass, seen]);
  const markSeen = (list: Tag[]) => {
    if (!uid || !list.length) return;
    // Older ones are never shown again, so there is no need to remember them.
    const next = { ...Object.fromEntries(Object.entries(seen ?? {}).filter(([, at]) => at > since.current)), ...Object.fromEntries(list.map((n) => [n.id, when(n)])) };
    setSeen(next);
    updateDoc(doc(db, 'users', uid), { tagsSeen: next }).catch(() => {});
  };
  return { tags, markSeen };
}

// Names written as @First Last in a message, matched against the class list.
export type Person = { id: string; name: string };
export function findMentions(text: string, people: Person[]) {
  const lower = text.toLowerCase();
  return people.filter((p) => lower.includes('@' + p.name.toLowerCase()));
}
