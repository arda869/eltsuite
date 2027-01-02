import { copyName } from '../lib/copyName';
import { useEffect, useState } from 'react';
import * as Y from 'yjs';

// Document tabs. Each tab is its own shared text in the same Y.Doc, so everyone sees the same tabs
// and edits them live, and access is the document's (learners who can open the document see its
// tabs). The first tab is the text every document already has ('default'), so older documents open
// as one tab and nothing moves. The list of tabs lives in a Y.Array of { id, title }.

export type DocTab = { id: string; title: string; /** How many times it has been renamed: of two names given at once, the newer one shows. */ named?: number };
export const FIRST_TAB: DocTab = { id: 'default', title: 'Tab 1' };
/** A tab nobody has named yet: “Tab 2”. */
export const unnamedTab = (title: string) => /^Tab \d+$/.test(title.trim());
export const fieldOf = (id: string) => (id === 'default' ? 'default' : `tab-${id}`);
const listOf = (doc: Y.Doc) => doc.getArray<DocTab>('tabList');

export function readTabs(doc: Y.Doc): DocTab[] {
  // Two people changing the tabs at once can leave the same tab in the list twice. It is one tab, with one text, so
  // it shows once: in its first place, under the name it was given last, or the one somebody gave it when only one has one.
  const list = new Map<string, DocTab>();
  for (const t of listOf(doc).toArray()) {
    if (!t || typeof t.id !== 'string') continue;
    const was = list.get(t.id);
    if (!was || (t.named ?? 0) > (was.named ?? 0) || ((t.named ?? 0) === (was.named ?? 0) && unnamedTab(was.title) && !unnamedTab(t.title))) list.set(t.id, t);
  }
  return list.size ? [...list.values()] : [FIRST_TAB];
}

export function useDocTabs(doc: Y.Doc | undefined) {
  const [tabs, setTabs] = useState<DocTab[]>(() => (doc ? readTabs(doc) : [FIRST_TAB]));
  useEffect(() => {
    if (!doc) return;
    const a = listOf(doc);
    const read = () => setTabs(readTabs(doc));
    read();
    a.observe(read);
    return () => a.unobserve(read);
  }, [doc]);
  return tabs;
}

const newTabId = () => Math.random().toString(36).slice(2, 10);

// Only the tab that changes is written, so what someone else does to the others at the same moment stays. The one
// virtual first tab is written the first time the list changes.
function edit(doc: Y.Doc, f: (a: Y.Array<DocTab>, place: (id: string) => number) => void) {
  const a = listOf(doc);
  doc.transact(() => {
    if (!readTabs(doc).some((t) => a.toArray().some((x) => x?.id === t.id))) a.insert(0, [FIRST_TAB]);
    f(a, (id) => a.toArray().findIndex((t) => t?.id === id));
  });
}
const drop = (a: Y.Array<DocTab>, id: string) => { for (let i = a.length - 1; i >= 0; i--) if (a.get(i)?.id === id) a.delete(i, 1); };

export function nextTabTitle(tabs: DocTab[]) {
  let n = tabs.length + 1;
  while (tabs.some((t) => t.title === `Tab ${n}`)) n++;
  return `Tab ${n}`;
}

export function addTab(doc: Y.Doc, title?: string, after?: string): string {
  const id = newTabId();
  edit(doc, (a, place) => {
    const at = after ? place(after) + 1 : 0;
    a.insert(at > 0 ? at : a.length, [{ id, title: (title || nextTabTitle(readTabs(doc))).slice(0, 80) }]);
  });
  return id;
}

export function renameTab(doc: Y.Doc, id: string, title: string) {
  const t = title.trim().slice(0, 80);
  if (!t) return;
  edit(doc, (a, place) => {
    const i = place(id);
    if (i < 0) return;
    const was = a.get(i);
    drop(a, id);
    a.insert(i, [{ ...was, title: t, named: (readTabs(doc).find((x) => x.id === id)?.named ?? was.named ?? 0) + 1 }]);
  });
}

/** A tab goes before another one, or last (null). Only its place in the list changes, never its text. What comes back
 *  puts it where it was, whatever else has changed in the list since. Null: it is there already. */
export function placeTab(doc: Y.Doc, id: string, before: string | null): (() => void) | null {
  const tabs = readTabs(doc), i = tabs.findIndex((t) => t.id === id), next = tabs[i + 1]?.id ?? null;
  if (i < 0 || before === id || before === next || (before && !tabs.some((t) => t.id === before))) return null;
  const prev = tabs[i - 1]?.id;
  edit(doc, (a, place) => {
    drop(a, id);
    a.insert(before ? place(before) : a.length, [tabs[i]]);
  });
  return () => {
    const now = readTabs(doc), after = now.findIndex((t) => t.id === prev);
    if (!now.some((t) => t.id === id)) throw new Error('The tab has been deleted');
    // Beside the tab it stood before, or the one it came after when that has gone.
    placeTab(doc, id, next && now.some((t) => t.id === next) ? next : after >= 0 ? now.slice(after + 1).find((t) => t.id !== id)?.id ?? null : now.find((t) => t.id !== id)?.id ?? null);
  };
}
export function moveTab(doc: Y.Doc, id: string, by: number) {
  const tabs = readTabs(doc), i = tabs.findIndex((t) => t.id === id), j = i + by;
  return i < 0 || j < 0 || j >= tabs.length ? null : placeTab(doc, id, tabs[by > 0 ? j + 1 : j]?.id ?? null);
}

// A copy of a tab: its text, with every element cloned, under the original.
export function duplicateTab(doc: Y.Doc, id: string): string {
  const src = readTabs(doc).find((t) => t.id === id);
  const copy = addTab(doc, src ? copyName(src.title, readTabs(doc).map((t) => t.title)) : undefined, id);
  doc.transact(() => {
    const from = doc.getXmlFragment(fieldOf(id));
    const to = doc.getXmlFragment(fieldOf(copy));
    to.insert(0, from.toArray().map((n) => (n as Y.XmlElement | Y.XmlText).clone()));
  });
  return copy;
}

// Removing a tab removes its text too. The last tab can't be removed. What comes back brings the tab back where it was,
// with its text, for everyone; it says whether it could.
export function removeTab(doc: Y.Doc, id: string): () => boolean {
  const tabs = readTabs(doc);
  if (tabs.length < 2) return () => false;
  const f = doc.getXmlFragment(fieldOf(id)), mine = {};
  const undo = new Y.UndoManager([listOf(doc), f], { trackedOrigins: new Set([mine]) });
  doc.transact(() => {
    edit(doc, (a) => drop(a, id));
    f.delete(0, f.length);
  }, mine);
  return () => {
    undo.undo();
    return readTabs(doc).some((t) => t.id === id);
  };
}

// Every tab's fragment, in order: for exports, word counts and contributions.
export const tabFragments = (doc: Y.Doc) => readTabs(doc).map((t) => ({ tab: t, fragment: doc.getXmlFragment(fieldOf(t.id)) }));

// The whole document for downloads and printing: each tab in order, on a new page. When several tabs have been
// given names, each of those starts with its name as a heading. “Tab 1” is never on the page, and neither is the
// only name there is.
export function allTabsJSON(doc: Y.Doc, toJSON: (f: Y.XmlFragment) => { type?: string; content?: unknown[] }): { type: 'doc'; content: unknown[] } {
  const parts = tabFragments(doc);
  if (parts.length === 1) return { type: 'doc', content: toJSON(parts[0].fragment).content ?? [] };
  const content: unknown[] = [], named = parts.filter(({ tab }) => !unnamedTab(tab.title)).length > 1;
  parts.forEach(({ tab, fragment }, i) => {
    if (i > 0) content.push({ type: 'docPageBreak', attrs: { tabStart: true } });
    if (named && !unnamedTab(tab.title)) content.push({ type: 'heading', attrs: { level: 1, tabTitle: true }, content: [{ type: 'text', text: tab.title }] });
    content.push(...(toJSON(fragment).content ?? []));
  });
  return { type: 'doc', content };
}
