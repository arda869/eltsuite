import type { JSONContent } from '@tiptap/react';
import { getDoc, doc } from 'firebase/firestore';
import { freshIds } from '../../lib/clip';
import { carryMedia, remap } from '../../lib/fullcopy';
import { ownDocuments } from '../../lib/ownDocuments';
import { isGame, mergeKey, questionIds } from '../../lib/questions';
import { loadKey, tasksCol } from '../../lib/tasks';

/** A task a message can hold: with a question in it, and no live activity or game. */
export function fitsMessage(content: unknown): boolean {
  const live = (n: JSONContent): boolean => n.type === 'communicativeActivity' || !!n.content?.some(live);
  const c = content as JSONContent | null | undefined, qs = c ? questionIds(c) : [];
  return !!c && qs.length > 0 && !qs.some(isGame) && !live(c);
}

/** Tasks from a lesson with their answers, each as a question of a message. Their pictures and sounds are copied to the chat. */
export async function tasksAsQuestions(classId: string, itemId: string, ids: string[], space: string): Promise<JSONContent[]> {
  const got = await Promise.all(ids.map(async (id) => {
    const [t, key] = await Promise.all([getDoc(doc(tasksCol(classId, itemId), id)), loadKey(classId, itemId, id)]);
    if (!t.exists()) throw new Error('missing');
    return mergeKey(t.data().content as JSONContent, key);
  }));
  const own = await ownDocuments(got), map = await carryMedia(classId, space, own);
  // New questions: the same task can be asked twice, in one message too.
  return own.map((c) => freshIds(remap(c, map) as JSONContent));
}
