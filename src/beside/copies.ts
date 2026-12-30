import type { JSONContent } from '@tiptap/react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, type DocumentData } from 'firebase/firestore';
import type { CollabAttrs } from '../collab/CollabTask';
import type { CollabCopy } from '../lib/copy';
import { auth, db } from '../lib/firebase';
import { noteClass, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import { NotCopied } from '../lib/atOnce';
import { copyGiven, fileWords } from './files';

// What goes with a copy of something beside the lessons (lib/copy.ts): who may open the document, the file or the folder in the
// class the copy is in. Only the person whose file it is can let another class open it.

// A copy that can’t be made says why, in words a teacher can read, wherever copies are made.
const cant = (words: string) => { const e = new NotCopied('', null); e.message = words; return e; };
const NOT_YOURS = 'Only the teacher whose file this is can put it in another class. Ask them, or make your own copy of the file.';
const inTask = (n?: JSONContent | null): CollabAttrs | null => {
  if (n?.type === 'collab' && n.attrs?.docKey) return n.attrs as CollabAttrs;
  for (const c of n?.content ?? []) { const a = inTask(c); if (a) return a; }
  return null;
};
const fileOf = async (id: string) => { const s = await getDoc(doc(db, 'sharedDocs', id)).catch(() => null); return s?.exists() ? ({ id: s.id, ...s.data() } as SharedDoc) : null; };

/** Asked before anything is copied, so a copy that can't work is never made. */
export async function mayCopy(item: DocumentData, fromClass: string, toClass: string, collab: CollabCopy): Promise<void> {
  if (item.tool !== 'doc' || fromClass === toClass || collab !== 'same' || !item.docKey) return;
  const kept = (await getDoc(doc(db, 'classes', fromClass, 'collabs', item.docKey))).data();
  if (kept?.fileDoc && (await fileOf(kept.fileDoc))?.owner !== auth.currentUser?.uid) throw cant(NOT_YOURS);
}
/** The document the copy has: a new one when its words were copied too. */
export const copiedDoc = (item: DocumentData, content?: JSONContent | null) => { const a = item.tool === 'doc' ? inTask(content) : null; return a ? { docKey: a.docKey } : {}; };

export async function copiedToo(item: DocumentData, [fromClass, fromItem]: [string, string], [toClass, toItem]: [string, string], content?: JSONContent | null): Promise<void> {
  const undo = async (e: unknown) => { await deleteDoc(doc(db, 'classes', toClass, 'items', toItem)).catch(() => {}); throw e; };
  if (item.tool === 'file' || item.tool === 'folder') {
    const { copied } = await copyGiven(fromClass, fromItem, toClass, toItem).catch((e) => undo(fileWords(e) ? cant(fileWords(e)) : e)) as { copied: boolean };
    if (!copied) await undo(cant(NOT_YOURS));
  }
  const a = item.tool === 'doc' ? inTask(content) : null;
  if (!a) return;
  const at = doc(db, 'classes', toClass, 'collabs', a.docKey), there = await getDoc(at);
  if (there.exists()) return;
  const own = a.docKey === item.docKey, file = own && a.fileDoc ? await fileOf(a.fileDoc) : null, was = file?.classes?.[toClass]?.role ?? null;
  const role: DocRole = a.modes.includes('edit') ? 'edit' : a.modes.includes('suggest') ? 'suggest' : a.modes.includes('comment') ? 'comment' : 'view';
  try {
    await setDoc(at, { title: a.title, kind: 'doc', scope: a.scope, groupSet: '', modes: a.modes, fileDoc: file?.id ?? '', start: a.start ? JSON.stringify(a.start) : '', textSize: a.textSize ?? null, ...(file ? { before: was } : {}), updatedAt: serverTimestamp() });
    if (file && a.scope === 'class') await noteClass(file, toClass, String((await getDoc(doc(db, 'classes', toClass))).data()?.name ?? 'A class'), role);
  } catch (e) { await deleteDoc(at).catch(() => {}); await undo(e); }
}
