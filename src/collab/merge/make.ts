import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import * as Y from 'yjs';
import { prosemirrorJSONToYXmlFragment } from 'y-prosemirror';
import type { JSONContent } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import { db } from '../../lib/firebase';
import { newSharedDoc, type SharedDoc } from '../../lib/sharedDocs';
import { writeState } from '../provider';
import { runField, storedRunning, writeRunning } from '../runningStore';

// The filled-in pages as a new Collab document in the teacher's My Files: the same page setup, styles, headers and
// footers, and its own copies of the pictures. Nobody else has it until the teacher shares it.
export function mergedDoc(from: Y.Doc, content: JSONContent, schema: Schema): Y.Doc {
  const to = new Y.Doc();
  to.transact(() => {
    const layout = to.getMap('layout');
    for (const [k, v] of Object.entries(from.getMap('layout').toJSON())) layout.set(k, v);
    for (const [k, json] of Object.entries(storedRunning(from))) { to.getXmlFragment(runField(k)); writeRunning(to, k, json); }
    prosemirrorJSONToYXmlFragment(schema, content, to.getXmlFragment('default'));
  });
  return to;
}
export async function makeMerged(o: { from: Y.Doc; fromId: string; content: JSONContent; schema: Schema; title: string; me: { uid: string; name: string } }): Promise<string> {
  const state = Y.encodeStateAsUpdate(mergedDoc(o.from, o.content, o.schema));
  const src = o.fromId ? ((await getDoc(doc(db, 'sharedDocs', o.fromId))).data() as (SharedDoc & { citeStyle?: string }) | undefined) : undefined;
  const id = await newSharedDoc(o.me, 'doc', o.title);
  const made = (await getDoc(doc(db, 'sharedDocs', id))).data() as SharedDoc;
  // Pictures first: the words come last, so a document is never there without them.
  if (o.fromId) for (const part of ['media', 'blob']) {
    const rows = await getDocs(collection(db, 'sharedDocs', o.fromId, part)).catch(() => null);
    await Promise.all((rows?.docs ?? []).map((r) => setDoc(doc(db, 'sharedDocs', id, part, r.id), r.data())));
  }
  if (src?.citeStyle) await updateDoc(doc(db, 'sharedDocs', id), { citeStyle: src.citeStyle });
  await writeState(made.docKey, state);
  return id;
}
