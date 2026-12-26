import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { openChat, sendMsg, type Chat, type Person } from '../lib/chat';
import { useGroupSets } from '../lib/groups';
import { useClassmates } from '../lib/learners';
import { notify } from '../lib/notices';
import { docLink, type SharedDoc } from '../lib/sharedDocs';
import { tell } from '../lib/ask';
import type { Who } from './model';

// Somebody named with @ in a comment hears of it the way they hear of everything else: in a class, the notice about
// being tagged; in a file, a message in their own chat with the writer, with the file and a link to the comment.

const short = (t: string) => (t.length > 120 ? t.slice(0, 118).trimEnd() + '…' : t);

/** In a class: learners, and the teacher as 'teacher'. */
export function tellClass(classId: string, from: { uid: string; name: string }, people: Who[], about: { what: string; text: string; itemId: string; taskId: string; comment?: string }) {
  for (const to of new Set(people.map((p) => p.to).filter((x): x is string => !!x))) void notify(classId, { to, fromUid: from.uid, fromName: from.name, what: about.what, text: short(about.text), itemId: about.itemId, taskId: about.taskId, ...(about.comment ? { comment: about.comment } : {}) }).catch(() => {});
}

/** Who can open a class's document, when it stands in a tab of its own: its key says whose it is. */
export function useClassPeople(classId: string, docKey: string, teacher: boolean, selfId?: string): Who[] {
  const [code, setCode] = useState<string | undefined>(), all = useClassmates(code), sets = useGroupSets(classId);
  useEffect(() => { if (classId) void getDoc(doc(db, 'classes', classId)).then((s) => setCode(s.data()?.classCode as string | undefined), () => {}); }, [classId]);
  const [, kind, id] = /~([gl])(.+)$/.exec(docKey) ?? [], ids = kind === 'l' ? [id] : kind === 'g' ? sets.flatMap((s) => s.groups).find((g) => g.id === id)?.members ?? [] : null;
  return [...(teacher || !classId ? [] : [{ id: 'teacher', name: 'Teacher', to: 'teacher' }]), ...all.filter((c) => c.id !== selfId && (!ids || ids.includes(c.id))).map((c) => ({ ...c, to: c.id, learner: true }))];
}

/** Everyone who has a file. */
export const peopleOf = (d: Pick<SharedDoc, 'owner' | 'ownerName' | 'members'>): Who[] => [{ id: d.owner, name: d.ownerName }, ...Object.entries(d.members ?? {}).map(([id, m]) => ({ id, name: m.name, learner: m.kind === 'learner' }))].filter((p) => p.name);

// A learner's chats go by their place in the class, not by their account.
const personOf = async (p: Who): Promise<Person | null> => {
  if (!p.learner) return { key: p.id, name: p.name, role: 'teacher' };
  const u = (await getDoc(doc(db, 'users', p.id))).data() as { learnerId?: string; classId?: string } | undefined;
  return u?.learnerId ? { key: u.learnerId, name: p.name, role: 'learner', classId: u.classId, authUid: p.id } : null;
};
export async function tellInChat(d: SharedDoc, me: Person, people: Who[], text: string, comment: string, tab?: string) {
  const link = `${docLink(d.id)}?${tab ? `tab=${encodeURIComponent(tab)}&` : ''}comment=${encodeURIComponent(comment)}`, missed: string[] = [];
  for (const p of people) {
    try {
      const them = await personOf(p); if (!them) { missed.push(p.name); continue; }
      const id = await openChat(me, [them]), c = { id, ...((await getDoc(doc(db, 'chats', id))).data() as Omit<Chat, 'id'>) } as Chat;
      await sendMsg(c, me, { text: `I mentioned you in a comment on ${d.title}: “${short(text)}” ${link}`, content: null, file: { id: d.id, title: d.title, kind: d.kind, ownerName: d.ownerName ?? me.name }, blocks: 0, mentions: [them.key] });
    } catch (e) { console.error(e); missed.push(p.name); }
  }
  if (missed.length) void tell(`Your comment is saved, but we couldn’t send ${missed.join(', ')} a message about it. Tell them yourself for now.`);
}
