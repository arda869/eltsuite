import { useEffect, useMemo, useState } from 'react';
import * as Y from 'yjs';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import type { JSONContent } from '@tiptap/core';
import { LAYOUT_DEFAULT, type Layout } from './documentLayout';
import { anyRunning, footerDistance, headerDistance, legacyRunning, type Running } from './running';

// The shared text of headers and footers. Each is a text of its own in the document's Y.Doc
// ('hf-header', 'hf-k3f9:footer'…), so colleagues write in it together and access is the document's.
const FIELD = 'hf-';
export const runField = (key: string) => FIELD + key;
const keysOf = (doc: Y.Doc) => [...doc.share.keys()].filter((k) => k.startsWith(FIELD)).map((k) => k.slice(FIELD.length));

export function storedRunning(doc: Y.Doc): Running {
  const out: Running = {};
  for (const k of keysOf(doc).sort()) {
    const f = doc.getXmlFragment(runField(k));
    if (f.length) out[k] = yXmlFragmentToProsemirrorJSON(f) as JSONContent;
  }
  return out;
}
export const readRunning = (doc: Y.Doc, layout: Layout): Running => (layout.hfRich ? storedRunning(doc) : legacyRunning(layout));
// A document's layout with its headers and footers, for the downloads.
export function layoutOf(doc: Y.Doc): Layout {
  const layout = { ...LAYOUT_DEFAULT, ...(doc.getMap('layout').toJSON() as Partial<Layout>) };
  return { ...layout, running: readRunning(doc, layout) };
}

// Editor JSON as shared text, the way the editor itself keeps it: words that follow each other are one
// text with their marks as formatting, everything else is an element with its attributes.
function toY(nodes: JSONContent[] = []): (Y.XmlElement | Y.XmlText)[] {
  const out: (Y.XmlElement | Y.XmlText)[] = [];
  let run: JSONContent[] = [];
  const flush = () => {
    if (!run.length) return;
    const t = new Y.XmlText();
    t.applyDelta(run.map((n) => ({ insert: n.text ?? '', attributes: Object.fromEntries((n.marks ?? []).map((m) => [m.type, m.attrs ?? {}])) })));
    out.push(t);
    run = [];
  };
  for (const n of nodes) {
    if (n.type === 'text') { if (n.text) run.push(n); continue; }
    flush();
    const e = new Y.XmlElement(n.type!);
    for (const [k, v] of Object.entries(n.attrs ?? {})) if (v !== null && v !== undefined) e.setAttribute(k, v as string);
    e.insert(0, toY(n.content));
    out.push(e);
  }
  flush();
  return out;
}
export function writeRunning(doc: Y.Doc, key: string, json: JSONContent | undefined) {
  doc.transact(() => {
    const f = doc.getXmlFragment(runField(key));
    f.delete(0, f.length);
    if (json?.content?.length) f.insert(0, toY(json.content));
  });
}
export function replaceRunning(doc: Y.Doc, next: Running) {
  doc.transact(() => { for (const k of new Set([...keysOf(doc), ...Object.keys(next)])) writeRunning(doc, k, next[k]); });
}

const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0) || 1; };
// An older document's plain header and footer become shared text the first time someone changes them.
// Two people can do that at the same moment, so the change is made the same way on every device (the
// same author and order for the same words) and arrives as one change, not as the words twice.
// The old words stay in the settings, untouched.
export function ensureRich(doc: Y.Doc) {
  const m = doc.getMap('layout'), layout = { ...LAYOUT_DEFAULT, ...(m.toJSON() as Partial<Layout>) };
  if (layout.hfRich) return;
  const old = legacyRunning(layout);
  const had = anyRunning(old);
  if (had) {
    const made = new Y.Doc();
    made.clientID = hash(JSON.stringify(old));
    made.transact(() => { for (const k of Object.keys(old).sort()) made.getXmlFragment(runField(k)).insert(0, toY(old[k].content)); });
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(made));
    made.destroy();
  }
  doc.transact(() => {
    if (had) { m.set('headerDistance', headerDistance(layout)); m.set('footerDistance', footerDistance(layout)); }
    if (!layout.pageNumberStart) m.set('pageNumberStart', 1);
    m.set('hfRich', true);
  });
}

// The headers and footers as they are now, for everyone looking at the document.
export function useRunning(doc: Y.Doc, layout: Layout): Running {
  const [stored, setStored] = useState('{}');
  useEffect(() => {
    const read = () => setStored(JSON.stringify(storedRunning(doc)));
    read();
    doc.on('update', read);
    return () => doc.off('update', read);
  }, [doc]);
  const legacy = layout.hfRich ? '' : JSON.stringify(legacyRunning(layout));
  return useMemo(() => JSON.parse(legacy || stored) as Running, [legacy, stored]);
}
