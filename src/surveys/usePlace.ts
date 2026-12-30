import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, type DocumentSnapshot } from 'firebase/firestore';
import { placeNow, type PlaceNow } from '../../functions/surveys/place.js';
import { db } from '../lib/firebase';

// For the teacher's page: whether learners can answer a survey where it stands in the class. The server decides the same way
// when somebody answers (functions/surveys/core.js); this only says so. undefined while it is read, or when it can't be.
export function usePlace(survey: string, anonymous: boolean, classId?: string, itemId?: string): PlaceNow | undefined {
  const [got, setGot] = useState<{ item?: { topicId?: string | null; tool?: string } | null; tasks?: object[]; live?: object | null }>({}), [topic, setTopic] = useState<{ id: string; is: object | null }>();
  const read = (s: DocumentSnapshot) => (s.exists() ? { ...(s.data() as { topicId?: string | null; tool?: string }), id: s.id } : null), beside = got.item?.tool === 'survey', topicId = got.item?.topicId ?? '';
  useEffect(() => {
    setGot({});
    if (!classId || !itemId) return;
    const item = doc(db, 'classes', classId, 'items', itemId), set = (x: typeof got) => setGot((g) => ({ ...g, ...x }));
    const offs = [onSnapshot(item, (s) => set({ item: read(s) }), () => {}), onSnapshot(doc(db, 'classes', classId, 'live', 'state'), (s) => set({ live: read(s) }), () => {})];
    return () => offs.forEach((off) => off());
  }, [classId, itemId]);
  useEffect(() => (classId && itemId && got.item && !beside ? onSnapshot(collection(db, 'classes', classId, 'items', itemId, 'tasks'), (s) => setGot((g) => ({ ...g, tasks: s.docs.map((d) => d.data()) })), () => {}) : undefined), [classId, itemId, !!got.item, beside]);
  useEffect(() => (classId && topicId ? onSnapshot(doc(db, 'classes', classId, 'topics', topicId), (s) => setTopic({ id: topicId, is: read(s) }), () => {}) : undefined), [classId, topicId]);
  if (got.item === undefined || (got.item && !beside && !got.tasks) || (topicId && topic?.id !== topicId)) return undefined;
  return placeNow({ ...got, topic: topicId ? topic?.is : null, survey, anonymous, fewest: 5, now: Date.now() });
}
