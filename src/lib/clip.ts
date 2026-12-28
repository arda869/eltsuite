import { ownOut } from '../emoji/copy';
import { inWords } from '../../functions/emoji/teaching.js';
import type { JSONContent } from '@tiptap/react';
import { newId } from './tasks';

// Copying task elements between messages and lessons. The clipboard carries the elements as
// JSON (with their answers) and where their pictures and sounds live, so a paste anywhere in
// ELT Suite brings everything along.

// `open`: how far its first and last lines are open, so that words go into the sentence they are pasted in.
export type Clip = { v: 1; space: string; content: JSONContent[]; open?: [number, number] };
const ATTR = 'data-lessonlit';
const enc = (s: string) => btoa(unescape(encodeURIComponent(s)));
const dec = (s: string) => decodeURIComponent(escape(atob(s)));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function clipHtml(clip: Clip, html = '', text = '') {
  return `<div ${ATTR}="${enc(JSON.stringify(clip))}"></div>${html || `<p>${esc(text)}</p>`}`;
}
export function readClip(html?: string | null): Clip | null {
  const m = html?.match(new RegExp(`${ATTR}="([^"]+)"`));
  if (!m) return null;
  try {
    const c = JSON.parse(dec(m[1])) as Clip;
    return c?.v === 1 && Array.isArray(c.content) ? c : null;
  } catch {
    return null;
  }
}
// A pasted question is a new question: new ids.
export function freshIds(n: JSONContent): JSONContent {
  const attrs: Record<string, any> | undefined = n.attrs ? { ...n.attrs, ...(n.attrs.id?{id:newId()}:{}),...(n.attrs.activityItemId?{activityItemId:newId()}:{}) } : undefined;
  const content = n.content?.map(freshIds);
  // A maze key refers to its cells. Copying the cells must copy those references too.
  if (attrs?.kind === 'languageMaze' && attrs.settings && n.type === 'communicativeActivity') {
    const ids = new Map(n.content?.map((cell, index) => [cell.attrs?.activityItemId, content?.[index]?.attrs?.activityItemId]));
    const remap = (id: string) => ids.get(id) ?? id;
    attrs.settings = { ...attrs.settings,
      ...(Array.isArray(attrs.settings.mazePath) ? { mazePath: attrs.settings.mazePath.map(remap) } : {}),
      ...(attrs.settings.mazeStart ? { mazeStart: remap(attrs.settings.mazeStart) } : {}),
      ...(attrs.settings.mazeFinish ? { mazeFinish: remap(attrs.settings.mazeFinish) } : {}),
      ...(attrs.settings.maze && Array.isArray(attrs.settings.maze.cells) ? { maze: { ...attrs.settings.maze, cells: attrs.settings.maze.cells.map((id: string | null) => id === null ? null : remap(id)) } } : {}),
    };
  }
  // The boxes of a mind map or tree say which box they hang from.
  if (n.type === 'diagram' && content) {
    const ids = new Map(n.content!.map((cell, i) => [cell.attrs?.id, content[i].attrs?.id]));
    for (const cell of content) if (cell.attrs?.parent) cell.attrs = { ...cell.attrs, parent: ids.get(cell.attrs.parent) ?? cell.attrs.parent };
  }
  return { ...n, ...(attrs ? { attrs } : {}), ...(content ? { content } : {}) };
}
// Answers are kept with their task, except for these: a survey's answers, progress on flashcards and AI
// conversations are kept in the class by the element's own id. In a copied task or lesson they need new ids,
// or the copy would show, and change, what learners did in the first one.
const KEPT_IN_CLASS = new Set(['survey', 'flashDeck', 'speakingPractice']);
/** The parts of a copied task (its content, key, activities), the same new ids in each of them. */
export function ownClassIds<T>(parts: T): T {
  const ids = new Map<string, string>();
  const find = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(find);
    if (!v || typeof v !== 'object') return;
    const n = v as JSONContent, id = n.attrs?.id;
    if (n.type && KEPT_IN_CLASS.has(n.type) && typeof id === 'string' && id) ids.set(id, ids.get(id) ?? newId());
    Object.values(v).forEach(find);
  };
  find(parts);
  const put = (v: unknown): unknown => typeof v === 'string' ? ids.get(v) ?? v
    : Array.isArray(v) ? v.map(put)
    : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [ids.get(k) ?? k, put(x)])) : v;
  return ids.size ? put(parts) as T : parts;
}
// Copy outside an editor (a message): on the copy event, or from a button.
export function setClip(e: ClipboardEvent | React.ClipboardEvent, clip: Clip, text: string) {
  e.clipboardData?.setData('text/html', clipHtml(clip, '', text));
  e.clipboardData?.setData('text/plain', text);
  e.preventDefault();
}
export const writeClip = (clip: Clip, text: string) => writeClipboard(clipHtml(clip, '', text), text);
/** Puts something on the clipboard from a button. False: the browser wouldn't. */
export async function writeClipboard(html: string, text: string) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([ownOut(html)], { type: 'text/html' }), 'text/plain': new Blob([inWords(text)], { type: 'text/plain' }) })]);
    return true;
  } catch {
    // Older browsers: a copy event of our own.
    const on = (e: ClipboardEvent) => { e.clipboardData?.setData('text/html', html); e.clipboardData?.setData('text/plain', text); e.preventDefault(); };
    document.addEventListener('copy', on, { once: true });
    const ok = document.execCommand('copy');
    document.removeEventListener('copy', on);
    return ok;
  }
}
