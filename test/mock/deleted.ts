import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { get, ref, runTransaction } from 'firebase/database';
import { db, rtdb } from '../../src/lib/firebase';
import type { CommentStore } from '../../functions/collab/deleted-core.js';
// Where deletedComment (functions/collab/deleted.js) reads and writes, on the stand-in database. Who may write in a
// Collab document comes from the file itself, as functions/collab/access.js works it out.
const read = async (path: string) => { const s = await getDoc(doc(db, path)); return s.exists() ? s.data() : null; };
const live = async (path: string) => {
  const [, key, grant, uid] = path.match(/^collabAccess\/(.+)\/(comment|peer)\/(.+)$/) ?? [];
  if (!key) return (await get(ref(rtdb, path))).val();
  const file = (await getDocs(collection(db, 'sharedDocs'))).docs.map((d) => d.data()).find((d) => d.docKey === key);
  return grant === 'comment' && (!file || file.owner === uid || (file.members?.[uid]?.role ?? 'view') !== 'view' || Object.keys(file.classes ?? {}).length > 0);
};
export const commentStore = (): CommentStore => ({
  read, live,
  take: async (col, id, answers, about) => {
    const was = await read(`${col}/${id}`);
    if (!was) return { status: 'gone' };
    const more = answers ? (await getDocs(query(collection(db, col), where('parent', '==', id)))).docs.map((d) => ({ id: d.id, was: d.data() })) : [];
    const kept = await addDoc(collection(db, 'deletedComments'), { ...about, was, answers: more }), b = writeBatch(db);
    for (const x of [id, ...more.map((m) => m.id)]) b.delete(doc(db, col, x));
    await b.commit();
    return { status: 'ok', kept: kept.id };
  },
  put: async (kept, col, parent) => {
    const k = await read(`deletedComments/${kept}`);
    if (!k || (await read(`${col}/${k.id}`)) || (parent && !(await read(`${col}/${parent}`)))) return { status: 'gone' };
    for (const a of [{ id: k.id, was: k.was }, ...k.answers]) await setDoc(doc(db, col, a.id), a.was);
    await deleteDoc(doc(db, 'deletedComments', kept));
    return { status: 'ok' };
  },
  takeLive: async (path, about, may) => {
    const first = await live(path);
    if (!first) return { status: 'gone' };
    if (!may(first)) return { status: 'refused' };
    const kept = await addDoc(collection(db, 'deletedComments'), { ...about, was: first });
    let seen: unknown = first;
    await runTransaction(ref(rtdb, path), (c) => { seen = c; return null; });
    await updateDoc(kept, { was: seen });
    return { status: 'ok', kept: kept.id };
  },
  putLive: async (kept, path, reply) => {
    const k = await read(`deletedComments/${kept}`);
    if (!k || (reply && !(await live(path)))) return { status: 'gone' };
    const done = await runTransaction(ref(rtdb, reply ? `${path}/r/${reply}` : path), (c) => (c ? undefined : k.was));
    if (!done.committed) return { status: 'gone' };
    await deleteDoc(doc(db, 'deletedComments', kept));
    return { status: 'ok' };
  },
});
