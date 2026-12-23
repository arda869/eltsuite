import { getSchema, type JSONContent } from '@tiptap/core';
import { DOMParser as PMParser } from '@tiptap/pm/model';
import { set, update } from 'firebase/database';
import type * as Y from 'yjs';
import type { Layout } from '../documentLayout';
import { colorOf } from '../people';
import { collabRef } from '../provider';
import { isEmptyRun, type Running } from '../running';
import { replaceRunning } from '../runningStore';

// What a document made from another file starts with beside its text: its page, its headers and footers (as HTML)
// and its comments. It is kept with the starting text, at its end, as a comment in the HTML, so an older version of
// the app that opens the document still reads the text.

export type WordReply = { name: string; text: string; at: number };
export type WordComment = { id: string; from?: string; name: string; text: string; at: number; done: boolean; quote: string; replies: WordReply[] };
export type WordStart = { layout: Partial<Layout>; running: Record<string, string>; comments: WordComment[] };

const MARK = '<!--word-start ';
const toB64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const packStart = (html: string, start: WordStart) => `${html}${MARK}${toB64(JSON.stringify(start))}-->`;
export function unpackStart(text: string): { html: string; start: WordStart | null } {
  const at = text.lastIndexOf(MARK);
  if (at < 0 || !text.endsWith('-->')) return { html: text, start: null };
  try {
    const start = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(at + MARK.length, -3)), (c) => c.charCodeAt(0)))) as WordStart;
    return { html: text.slice(0, at), start: { layout: start.layout ?? {}, running: start.running ?? {}, comments: Array.isArray(start.comments) ? start.comments : [] } };
  } catch { return { html: text.slice(0, at), start: null }; }
}

/** Headers and footers written as HTML, as the text the document keeps. */
export async function runningFrom(html: Record<string, string>): Promise<Running> {
  if (!Object.keys(html).length) return {};
  const [{ DOC_NODES }, { FontStyle }, { DocTab, DocumentIndent, DocumentSection, PageBreak }, { RunField }] = await Promise.all([import('../docKit'), import('../fontStyle'), import('../DocumentStructure'), import('../RunField')]);
  const schema = getSchema([...DOC_NODES, FontStyle, PageBreak, DocumentSection, DocumentIndent, DocTab, RunField]), out: Running = {};
  // Shared text keeps formatting for words only, so a field carries its own (RunField.ts).
  const dress = (n: JSONContent): JSONContent => ({ ...n, ...(n.type === 'runField' && n.marks?.length ? { attrs: { ...n.attrs, fmt: JSON.stringify(n.marks) } } : {}), ...(n.content ? { content: n.content.map(dress) } : {}) });
  for (const [key, h] of Object.entries(html)) {
    const json = dress(PMParser.fromSchema(schema).parse(new DOMParser().parseFromString(h, 'text/html').body, { preserveWhitespace: 'full' }).toJSON() as JSONContent);
    if (!isEmptyRun(json)) out[key] = json;
  }
  return out;
}

/** Gives a new document the page, headers, footers and comments it starts with. Its text is already in. */
export async function applyStart(doc: Y.Doc, docKey: string, start: WordStart, uid: string) {
  doc.transact(() => { const m = doc.getMap('layout'); for (const [k, v] of Object.entries(start.layout)) if (v !== undefined && k !== 'running') m.set(k, v); });
  replaceRunning(doc, await runningFrom(start.running));
  await putComments(docKey, start.comments, uid);
}
/** Comments from another file, under the names of the people who wrote them. The person bringing them in keeps them
 * here, so `by` is theirs and `from` says where they came from. */
export async function putComments(docKey: string, comments: WordComment[], uid: string) {
  for (const c of comments) {
    const said = (r: { name: string; text: string; at: number }) => ({ by: uid, name: r.name, color: colorOf('word:' + r.name), text: r.text, at: r.at, from: 'word' });
    await set(collabRef(docKey, `c/${c.id}`), { ...said(c), quote: c.quote }).catch(() => {});
    await Promise.all(c.replies.map((r, i) => set(collabRef(docKey, `c/${c.id}/r/r${String(i).padStart(3, '0')}`), said(r)).catch(() => {})));
    if (c.done) await update(collabRef(docKey, `c/${c.id}`), { resolved: true, resolvedBy: uid, resolvedAt: c.at }).catch(() => {});
  }
}

/** Once a document has its own saved text, the copy it started from goes: it holds the comments and suggestions the
 * file came with, which the teacher may since have deleted. Quietly does nothing for someone who can't change it. */
export function forgetStart(provider: { watchSave: (f: (s: string) => void) => () => void }, docId: string) {
  let stop: (() => void) | undefined, done = false;
  const go = (status: string) => {
    if (done || status !== 'saved') return;
    done = true; window.setTimeout(() => stop?.());
    void (async () => {
      const [{ db }, { deleteDoc, doc, getDoc, updateDoc }] = await Promise.all([import('../../lib/firebase'), import('firebase/firestore')]);
      const file = doc(db, 'sharedDocs', docId), n = Number((await getDoc(file)).data()?.start ?? 0);
      if (!n) return;
      await updateDoc(file, { start: 0 });
      await Promise.all(Array.from({ length: n }, (_, k) => deleteDoc(doc(db, 'sharedDocs', docId, 'start', 'p' + k))));
    })().catch(() => {});
  };
  stop = provider.watchSave(go);
}
