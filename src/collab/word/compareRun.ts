import type { JSONContent } from '@tiptap/react';
import type { Schema } from '@tiptap/pm/model';
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import * as Y from 'yjs';
import { newSharedDoc } from '../../lib/sharedDocs';
import { doc as fileRef, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Layout } from '../documentLayout';
import { readState, writeState } from '../provider';
import type { Running } from '../running';
import { layoutOf, replaceRunning } from '../runningStore';
import { allTabsJSON } from '../tabs';
import { compareDocs, type Compared } from './compare';

// Comparing two documents: reads them, and writes what is different into a new one. Neither is ever written to.

export type Side = { name: string; doc: JSONContent; layout?: Layout };
export const sideOf = (doc: Y.Doc, name: string): Side => ({ name, doc: allTabsJSON(doc, (f) => yXmlFragmentToProsemirrorJSON(f)) as JSONContent, layout: layoutOf(doc) });

/** Another Collab document, as it is now; null when nothing has been written in it yet. */
export async function sideFrom(docKey: string, name: string): Promise<Side | null> {
  const state = await readState(docKey, true);
  if (!state) return null;
  const doc = new Y.Doc();
  try { Y.applyUpdate(doc, state); return sideOf(doc, name); } finally { doc.destroy(); }
}

export async function makeComparison(older: Side, newer: Side, me: { uid: string; name: string; color: string }, schema: Schema): Promise<(Compared & { id: string }) | null> {
  const found = compareDocs(older.doc, newer.doc, { by: me.uid, name: me.name, color: me.color });
  if (!found.added && !found.removed && !found.other) return null;
  schema.nodeFromJSON(found.doc).check();
  const doc = new Y.Doc();
  try {
    prosemirrorJSONToYXmlFragment(schema, found.doc, doc.getXmlFragment('default'));
    const { running, ...page } = (newer.layout ?? older.layout ?? {}) as Partial<Layout> & { running?: Running };
    const m = doc.getMap('layout');
    for (const [k, v] of Object.entries(page)) if (v !== undefined) m.set(k, v);
    if (running && page.hfRich) replaceRunning(doc, running);
    const id = await newSharedDoc(me, 'doc', `${newer.name} compared with ${older.name}`.slice(0, 180));
    const key = (await getDoc(fileRef(db, 'sharedDocs', id))).data()!.docKey as string;
    await writeState(key, Y.encodeStateAsUpdate(doc));
    return { ...found, id };
  } finally { doc.destroy(); }
}
