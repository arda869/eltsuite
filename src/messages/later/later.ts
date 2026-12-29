import { useEffect, useState } from 'react';
import { collection, deleteDoc, deleteField, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../../lib/firebase';
import { onItsWay } from '../../lib/onItsWay';
import { serverNow } from '../../lib/serverTime';
import { blocksIn, chatTitle, mentionsOf, plainOf, sendMsg, type Chat, type Msg, type Person } from '../../lib/chat';
import { kindsIn } from '../../../functions/messaging/class-rules.js';

// Send later. A message that waits is kept apart from its chat (laterMessages), where only the person who wrote it can
// read it. Our server sends it when its time comes, also with this device off (functions/messaging/later.js). `at` is
// one moment in time, shown in the clock of whoever wrote it. `why` says why one couldn't be sent.
export type Later = {
  id: string; by: string; chat: string; title: string; name: string; role: 'teacher' | 'learner'; made: number;
  at: number; due?: number; text: string; content: JSONContent | null; mentions: string[]; replyTo: Msg['replyTo']; why?: string;
};
const col = collection(db, 'laterMessages');

/** What this person has waiting in all their chats. One listener, however many parts of the page look. */
const lists = new Map<string, { now: Later[]; hear: Set<(l: Later[]) => void>; off: () => void }>();
const NONE: Later[] = [];
export function useLater(me?: string): Later[] {
  const [now, setNow] = useState<Later[]>(() => (me && lists.get(me)?.now) || NONE);
  useEffect(() => {
    if (!me) return setNow(NONE);
    let l = lists.get(me);
    if (!l) {
      const made = { now: NONE, hear: new Set<(l: Later[]) => void>(), off: () => {} };
      lists.set(me, (l = made));
      made.off = onSnapshot(query(col, where('by', '==', me)), (s) => {
        made.now = s.empty ? NONE : s.docs.map((d) => ({ ...(d.data() as Omit<Later, 'id'>), id: d.id })).sort((a, b) => a.at - b.at);
        made.hear.forEach((f) => f(made.now));
      }, () => {});
    }
    const mine = l;
    mine.hear.add(setNow);
    setNow(mine.now);
    return () => { mine.hear.delete(setNow); if (!mine.hear.size) { mine.off(); lists.delete(me); } };
  }, [me]);
  return now;
}

/** Only words can wait: a picture or a file goes into the chat's own media as it is added, where everyone in it can look. */
export const onlyWords = (content: JSONContent): boolean => {
  const other = (n: JSONContent): boolean => n.type === 'picture' || !!n.content?.some(other);
  return !blocksIn(content) && !other(content);
};
export const ONLY_WORDS = 'Only words can be sent later for now. Take out the picture, file or question, or send your message now.';

const told = (me: Person, content: JSONContent) => ({
  text: plainOf(content).trim(), content: JSON.parse(JSON.stringify(content)) as JSONContent, mentions: [...new Set(mentionsOf(content))],
  ...(me.role === 'learner' ? { has: kindsIn({ text: plainOf(content), content }) } : {}),
});
/** Puts one by. Undo takes it away again. */
export async function keepForLater(c: Chat, me: Person, content: JSONContent, at: number, replyTo: Msg['replyTo'], late: (e: unknown) => void) {
  const ref = doc(col);
  await onItsWay(setDoc(ref, { by: me.key, chat: c.id, title: chatTitle(c, me.key), name: me.name, role: me.role, made: serverNow(), at, due: at, replyTo: replyTo ?? null, ...told(me, content) }), late);
  return ref.id;
}
export const changeLater = (me: Person, l: Later, content: JSONContent, at: number, late: (e: unknown) => void) =>
  onItsWay(updateDoc(doc(col, l.id), { at, due: at, why: deleteField(), ...told(me, content) }), late);
export const dropLater = (id: string) => onItsWay(deleteDoc(doc(col, id)));
/** Now, by hand. It leaves the ones that wait in the same write, so our server can't send it as well: if the server was
 *  first, there is nothing left to take away, and this write is refused. */
export async function sendLaterNow(c: Chat, me: Person, l: Later, late: (e: unknown) => void) {
  const gone = async () => !(await getDoc(doc(col, l.id)).then((s) => s.exists(), () => true));
  try {
    await sendMsg(c, me, { text: l.text, content: l.content, key: {}, blocks: 0, mentions: l.mentions, replyTo: l.replyTo ?? null }, (e) => void gone().then((is) => is || late(e)), (batch) => batch.delete(doc(col, l.id)));
  } catch (e) { if (!(await gone())) throw e; }
}
