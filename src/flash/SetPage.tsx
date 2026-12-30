import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import type { Item } from '../lib/classes';
import type { Card } from '../lib/flash';
import type { SharedDoc } from '../lib/sharedDocs';
import type { UsedIn } from '../tools/model';

// The classes a flashcard set has been given to (Add to a class, src/tools/AddToLesson.tsx).

export type SharedIn = { classId: string; className: string; itemId: string; title: string; at: number; due: number | null };

// The classes this set has been given to: flashcard items in the teacher's classes that copied it.
export function useSharedIn(setId: string): SharedIn[] {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const [rows, setRows] = useState<Record<string, SharedIn[]>>({});
  const key = (classes ?? []).map((c) => c.id).join(',');
  // Kept up to date, so a class the set has just been given to is there at once.
  useEffect(() => {
    setRows({});
    const stops = (classes ?? []).map((c) => onSnapshot(query(collection(db, 'classes', c.id, 'items'), where('deck.setId', '==', setId)), (s) => {
      const list = s.docs.map((d) => { const x = d.data() as Item; return { classId: c.id, className: c.name, itemId: d.id, title: x.title, at: x.deck?.copiedAt ?? 0, due: x.due ?? null }; });
      setRows((r) => (list.length || r[c.id]?.length ? { ...r, [c.id]: list } : r));
    }, () => {}));
    return () => stops.forEach((stop) => stop());
  }, [setId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => Object.values(rows).flat(), [rows]);
}

/** The classes a set was given to are noted on its file, as the lessons it is added to are (toLesson.ts), so the
 *  Flashcards list says where it is used. Sets shared before this are noted when their owner opens them. */
export function useNoteShared(d: SharedDoc, shared: SharedIn[], owner: boolean) {
  const missing = owner ? shared.filter((s) => !d.used?.[s.itemId]) : [], key = missing.map((s) => s.itemId).join();
  useEffect(() => {
    if (!key) return;
    const note = (s: SharedIn): UsedIn => ({ classId: s.classId, className: s.className, itemId: s.itemId, lesson: s.title, taskId: s.itemId, nodeId: '', at: s.at });
    void updateDoc(doc(db, 'sharedDocs', d.id), Object.fromEntries(missing.map((s) => [`used.${s.itemId}`, note(s)]))).catch(() => {});
  }, [d.id, key]); // eslint-disable-line react-hooks/exhaustive-deps
}

// Who made the pictures that came from Wikimedia Commons, wherever the cards are listed.
export function PictureCredits({ cards }: { cards: Card[] }) {
  const credits = [...new Set(cards.map((c) => c.credit).filter((c): c is string => !!c))];
  if (!credits.length) return null;
  return <p className="fsx-credits"><strong>Picture credits.</strong> {credits.join(' · ')}</p>;
}
