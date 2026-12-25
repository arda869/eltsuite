import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import type { Schema } from '@tiptap/pm/model';
import { getText, getTextSerializersFromSchema, type JSONContent } from '@tiptap/core';
import * as Y from 'yjs';
import { b64, unb64 } from './provider';
import { fieldOf, tabFragments } from './tabs';

// What an earlier version keeps: the text of one tab. A long text is kept packed small, since a version has room for
// 500,000 characters (database.rules.json). Versions from before this are plain JSON, and are still read.
export const VERSION_MAX = 500_000;
const PACKED = 'gz:', LONG = 100_000;

/** The text as a version keeps it, or null when there is no room for it even packed. */
export function packVersion(json: string): string | null {
  if (json.length <= LONG) return json;
  const small = PACKED + b64(gzipSync(strToU8(json), { mtime: 0 }));
  return small.length <= VERSION_MAX ? small : null;
}
export const readVersion = (kept: string): JSONContent => JSON.parse(kept.startsWith(PACKED) ? strFromU8(gunzipSync(unb64(kept.slice(PACKED.length)))) : kept) as JSONContent;

export const tabText = (doc: Y.Doc, tab: string) => yXmlFragmentToProsemirrorJSON(doc.getXmlFragment(fieldOf(tab))) as JSONContent;
/** The words alone, of every tab, each after its name when there is more than one. */
export function wholeText(doc: Y.Doc, schema: Schema): string {
  const tabs = tabFragments(doc), of = (id: string) => { const json = tabText(doc, id); return json.content?.length ? getText(schema.nodeFromJSON(json), { blockSeparator: '\n\n', textSerializers: getTextSerializersFromSchema(schema) }) : ''; };
  return tabs.map(({ tab }) => (tabs.length > 1 ? `${tab.title}\n\n` : '') + of(tab.id)).join('\n\n\n');
}
/** Puts a text in a tab that isn’t open. */
export function putTabText(doc: Y.Doc, tab: string, schema: Schema, json: JSONContent) {
  schema.nodeFromJSON(json).check();
  doc.transact(() => { const f = doc.getXmlFragment(fieldOf(tab)); f.delete(0, f.length); prosemirrorJSONToYXmlFragment(schema, json, f); });
}
