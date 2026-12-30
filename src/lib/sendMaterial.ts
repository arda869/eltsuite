import type { JSONContent } from '@tiptap/react';
import { doc, getDoc } from 'firebase/firestore';
import { atOnce } from './atOnce';
import { db } from './firebase';
import { openChat, sendMsg, type Chat, type Person } from './chat';

// Something shared arrives as a card in the chat with each person: from every Share window, from a chat’s own
// “Share a file” and from the folders. Each person has their own chat with you, never a new group.

type Message = Parameters<typeof sendMsg>[2];
/** What happened to each person's message. notAllowed: the rules on who may write to whom don't let it go. */
export type Told = { sent: Person[]; notAllowed: Person[]; failed: Person[] };

const words = (note: string): JSONContent | null => (note.trim() ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: note.trim() }] }] } : null);

/** A file in My Files. `text` is what the list of chats and a notification say; the note stands over the card. */
export const fileCard = (d: { id: string; title: string; kind: string; ownerName?: string }, me: Person, text: string, note = '', copy = false): Message =>
  ({ text, content: words(note), file: { id: d.id, title: d.title, kind: d.kind, ownerName: d.ownerName || me.name, ...(copy ? { copy } : {}) }, blocks: 0 });
/** A read-only copy (a class lesson, a task, a picture or a sound), opened from the chat. */
export const shareCard = (s: { id: string; title: string; kind: string }, me: Person, note = ''): Message =>
  ({ text: note.trim(), content: words(note), share: { id: s.id, title: s.title, kind: s.kind, ownerName: me.name }, blocks: 0 });
/** A folder, a class lesson to work on together, or a survey to answer: a place in ELT Suite. */
export const placeCard = (p: { kind: 'folder' | 'lesson' | 'survey'; title: string; to: string }, me: Person, text: string, note = ''): Message =>
  ({ text, content: words(note), place: { ...p, ownerName: me.name }, blocks: 0 });

/** One message to each person, in their own chat with you. One that doesn't go never stops the others. */
export async function sendEach(me: Person, people: Person[], message: (p: Person, chatId: string) => Message | Promise<Message>): Promise<Told> {
  const told: Told = { sent: [], notAllowed: [], failed: [] };
  // Several at once; what became of each is told in the order they were chosen in.
  const how = await atOnce(people, async (p): Promise<keyof Told> => {
    if (p.quiet) return 'notAllowed';
    try {
      const id = await openChat(me, [p]);
      const chat = { id, ...((await getDoc(doc(db, 'chats', id))).data() as Omit<Chat, 'id'>) } as Chat;
      await sendMsg(chat, me, { ...(await message(p, id)), mentions: [p.key] });
      return 'sent';
    } catch (e) {
      console.error('Something was shared, but its message did not go', e);
      return (e as { details?: { reason?: string } })?.details?.reason === 'not-yours' ? 'notAllowed' : 'failed';
    }
  }, 5);
  people.forEach((p, i) => told[how[i]].push(p));
  return told;
}
