import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteField, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { tell } from '../lib/ask';
import type { DocRole, SharedDoc } from '../lib/sharedDocs';
import { deleteComment, useDeleted } from './deleting';
import { commentLink, namedIn, paperOf, type Note, type Place, type Who } from './model';

// The comments of a file that is not a Collab document (sharedDocs/{id}/comments): a PDF, a lesson, flashcards, a
// minigame, a Reading Journal. A reply is a comment with a `parent`. Its owner and the people who can comment,
// suggest or edit read and write them (firestore.rules), and people who can edit mark one as done. Somebody who can only
// view has none: they aren’t asked for, and the page has no place for them.

export type Spot = { page: number; x: number; y: number; /** The chosen words, line by line, in parts of the page. */ lines?: { x: number; y: number; w: number; h: number }[] };
export type FileComment = {
  id: string; by: string; name: string; text: string; at: number; edited?: number; done?: boolean; parent?: string; quote?: string; re?: Record<string, string>;
  /** In a PDF: its place, on the pages as they were at `rev`. */ rev?: number; spot?: Spot;
  /** In a lesson: its task, and which of the same words there it is about. */ task?: { id: string; title: string }; nth?: number;
};
export const roomFor = (t: string) => t.slice(0, 2000);

/** `reads`: this person can read them (`mayIn`). If not, there are none. */
export function useFileComments(fileId: string, reads: boolean) {
  const [list, setList] = useState<FileComment[]>([]), gone = useDeleted();
  useEffect(() => {
    setList([]);
    if (!reads) return;
    return onSnapshot(query(collection(db, 'sharedDocs', fileId, 'comments'), orderBy('at', 'asc')), (s) => setList(s.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<FileComment, 'id'>) }))), () => setList([]));
  }, [fileId, reads]);
  return useMemo(() => (list.some((c) => gone.has(c.id)) ? list.filter((c) => !gone.has(c.id)) : list), [list, gone]);
}

export type FileTalk = { d: Pick<SharedDoc, 'id' | 'owner'>; list: FileComment[]; me: { uid: string; name: string }; canWrite: boolean; canResolve: boolean; known?: Who[]; onNamed?: (people: Who[], text: string, comment: string) => void };
export const mayIn = (d: Pick<SharedDoc, 'owner'>, role: DocRole, uid: string) => ({ canWrite: d.owner === uid || role !== 'view', canResolve: d.owner === uid || role === 'edit' });

/** Its comments, and what can be done with them, for the page and the list. `where` says where one without words is. */
export function fileTalk({ d, list, me, canWrite, canResolve, known = [], onNamed }: FileTalk, where: (c: FileComment) => string | undefined) {
  const col = collection(db, 'sharedDocs', d.id, 'comments'), at = (id: string) => doc(db, 'sharedDocs', d.id, 'comments', id), owner = d.owner === me.uid;
  const people = [...known, ...list.filter((c) => !known.some((k) => k.id === c.by)).map((c) => ({ id: c.by, name: c.name })), { id: me.uid, name: me.name }].filter((p, i, all) => p.name && all.findIndex((x) => x.id === p.id) === i);
  const ok = (job: Promise<unknown>) => job.then(() => true, () => { void tell('We couldn’t save your comment. Check your connection and try again. Your words are still here.'); return false; });
  const named = (text: string, id: string, was = '') => { const old = namedIn(was, people, me.uid).map((p) => p.id), now = namedIn(text, people, me.uid).filter((p) => !old.includes(p.id)); if (now.length) onNamed?.(now, text, id); };
  const said = (m: FileComment) => ({ key: m.id, id: m.by, name: m.name, text: m.text, at: m.at, edited: !!m.edited, mayEdit: canWrite && m.by === me.uid, mayDelete: m.by === me.uid || owner, re: m.re });
  const notes = list.filter((c) => !c.parent).map((c): Note => ({ id: c.id, colour: paperOf(c.by), quote: c.quote, done: !!c.done, where: where(c), said: [c, ...list.filter((r) => r.parent === c.id)].map(said) }));
  /** A new comment. False: it wasn't saved, and the words stay in the box. */
  const post = (text: string, more: Partial<FileComment> = {}) => { const t = roomFor(text); return ok(addDoc(col, { by: me.uid, name: me.name || 'Someone', text: t, at: Date.now(), ...more }).then((r) => named(t, more.parent ?? r.id))); };
  const acts: Pick<Place, 'reply' | 'react' | 'edit' | 'remove' | 'done' | 'reopen' | 'canReply' | 'link'> = {
    canReply: canWrite, link: (id) => commentLink(id), reply: (id, t) => post(t, { parent: id }),
    react: canWrite ? (_, key, e) => void ok(updateDoc(at(key), { [`re.${me.uid}`]: e ?? deleteField() })) : undefined,
    edit: (id, key, t) => ok(updateDoc(at(key), { text: roomFor(t), edited: Date.now() }).then(() => named(t, id, list.find((c) => c.id === key)?.text))),
    remove: (id, key) => deleteComment({ kind: 'file', id: d.id }, { id: key }, key === id ? 'comment' : 'reply'),
    done: canResolve ? (id) => void ok(updateDoc(at(id), { done: true })) : undefined, reopen: canResolve ? (id) => void ok(updateDoc(at(id), { done: false })) : undefined,
  };
  return { notes, people, post, acts };
}
