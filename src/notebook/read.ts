import * as Y from 'yjs';
import type { JSONContent } from '@tiptap/core';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import { readState } from '../collab/provider';
import { pageKey } from './data';
import type { Item, Look } from './pageDoc';

// A page read once, without opening it: to print it, find words in it or look at how it was.
export type ReadPage = { items: Item[]; look: Look; notes: Record<string, JSONContent> };

export function pageOf(doc: Y.Doc): ReadPage {
  const notes: ReadPage['notes'] = {}, items: Item[] = [];
  doc.getMap<Y.Map<unknown>>('items').forEach((m, id) => {
    if (!(m instanceof Y.Map) || !m.get('k')) return;
    const text = m.get('text');
    if (text instanceof Y.XmlFragment) notes[id] = yXmlFragmentToProsemirrorJSON(text) as JSONContent;
    items.push({ ...Object.fromEntries([...m.entries()].filter(([k]) => k !== 'text')), id } as Item);
  });
  return { items: items.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)), look: doc.getMap('look').toJSON() as Look, notes };
}
export async function readPage(classId: string, pid: string): Promise<ReadPage> {
  const s = await readState(pageKey(classId, pid), true), doc = new Y.Doc();
  if (s) Y.applyUpdate(doc, s);
  const out = pageOf(doc);
  doc.destroy();
  return out;
}

const words = (n: JSONContent): string => (n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? ' ' : [n.attrs?.text ?? (n.type === 'media' ? n.attrs?.title : ''), ...(n.content ?? []).map(words)].filter((x) => typeof x === 'string' && x).join(n.content?.some((c) => c.type === 'text') ? '' : ' '));
export const wordsOf = (note: JSONContent | undefined) => (note ? words(note).replace(/\s+/g, ' ').trim() : '');
export const hasWords = (note: JSONContent | undefined) => !!wordsOf(note) || !!note?.content?.some((c) => !['paragraph', 'heading'].includes(c.type ?? ''));

/** The meaning typed in the Definition window (Definition.tsx) for a word at the start of the line, before `end`. */
function definedIn(line: JSONContent, end: number): string {
  let before = '', found = '';
  const look = (n: JSONContent) => {
    if (n.type === 'text') {
      const meaning = n.marks?.find((m) => m.type === 'definition')?.attrs?.data?.meaning;
      if (!found && typeof meaning === 'string' && before.replace(/\s+/g, ' ').trimStart().length < end) found = meaning.trim();
      before += n.text ?? '';
    } else if (n.type === 'hardBreak') before += ' ';
    else n.content?.forEach(look);
  };
  look(line);
  return found;
}
/** The lines tagged “New word” (noteText.ts). The meaning is the word's own definition, or what is written after the word. */
export type NewWord = { word: string; meaning: string; /** Who tagged it (tagBy.ts). Lines tagged before January 2027 don't say. */ by?: string };
export function newWordsOf(note: JSONContent | undefined): NewWord[] {
  const out: NewWord[] = [];
  const look = (n: JSONContent) => {
    if (n.attrs?.nbTag === 'word' && (n.type === 'paragraph' || n.type === 'heading')) {
      const [, word = wordsOf(n), meaning = ''] = /^(.+?)(?:\s+[-–—=]\s*|\s*[:–—=]\s+)(.+)$/.exec(wordsOf(n)) ?? [];
      if (word) out.push({ word: word.slice(0, 120), meaning: (definedIn(n, word.length) || meaning).slice(0, 400), ...(n.attrs.nbBy ? { by: String(n.attrs.nbBy) } : {}) });
    } else n.content?.forEach(look);
  };
  if (note) look(note);
  return out;
}
