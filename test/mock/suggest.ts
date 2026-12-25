import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { get, push, ref, runTransaction, serverTimestamp, update } from 'firebase/database';
import { db, rtdb } from '../../src/lib/firebase';
// Where saveSuggestions (functions/collab/suggest.js) reads and writes, on the stand-in database. Who may suggest comes
// from the file itself, as functions/collab/access.js works it out.
const at = (key: string, part: string) => ref(rtdb, `collab/${key}/${part}`);
const val = async (key: string, part: string) => (await get(at(key, part))).val();
export const suggestStore = () => ({
  may: async (key: string, uid: string) => {
    const file = (await getDocs(collection(db, 'sharedDocs'))).docs.map((d) => d.data()).find((d) => d.docKey === key);
    return !file || (!file.deletedAt && (file.owner === uid || ['suggest', 'edit'].includes(file.members?.[uid]?.role)));
  },
  rows: (key: string) => val(key, 'u'),
  snap: (key: string) => val(key, 'snap'),
  owner: (key: string, id: number) => val(key, `ids/${id}`),
  here: (key: string, id: number) => val(key, `aw/${id}`),
  save: async (key: string, row: { by: string }, ids: number[]) => {
    const k = push(at(key, 'u')).key as string;
    await update(ref(rtdb, `collab/${key}`), { [`u/${k}`]: { ...row, at: serverTimestamp() }, ...Object.fromEntries(ids.map((id) => [`ids/${id}`, row.by])) });
    return k;
  },
  fold: async (key: string, whole: (was?: string) => string, keys: string[]) => {
    await runTransaction(at(key, 'snap'), (was) => ({ s: whole((was as { s?: string } | null)?.s), at: Date.now(), by: 'server' }));
    await update(at(key, 'u'), Object.fromEntries(keys.map((k) => [k, null])));
  },
  begin: async (key: string, classId: string) => {
    if (!classId || (await val(key, 'u')) || (await val(key, 'snap'))) return null;
    const lesson = (await getDoc(doc(db, 'classes', classId, 'collabs', key.replace(/~[glp][A-Za-z0-9_-]+$/, '')))).data();
    if (!lesson || (!lesson.start && !lesson.textSize)) return null;
    const claim = await runTransaction(at(key, 'init'), (was) => (was ? undefined : { at: Date.now() }));
    return claim.committed ? { content: lesson.start ? JSON.parse(lesson.start).content ?? [] : [], pt: Number(lesson.textSize) || 0 } : null;
  },
});
