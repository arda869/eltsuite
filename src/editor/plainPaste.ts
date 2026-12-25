import { Fragment, Slice, type Node as PMNode, type Schema } from '@tiptap/pm/model';
import { Selection, type Transaction } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import type { Editor, JSONContent } from '@tiptap/react';
import { showPasteNotes } from '../components/PasteNotes';
import { holdFocus } from './justPasted';
import { freshIds } from '../lib/clip';
import { withFormatting } from '../lib/plain/html';
import { codesIn, findKept, remember, remembered } from '../lib/plain/kept';
import { readBlocks } from '../lib/plain/read';
import type { Node, Note } from '../lib/plain/types';
import { writeBlocks } from '../lib/plain/write';
import { WORDS } from '../lib/plain/words';
import { readTasks, type PlainTask } from '../lib/plain/task';
import { isOldScript, oldScriptTasks, readOldScript, readOldTasks } from '../lib/oldScript';
import type { SuiteScriptTypes } from '../lib/suiteScript';

// Pasting and copying the plain form in an editor: what is in curly brackets becomes the real elements, in one step
// that one Undo takes back.

/** Opens the task an editor is in, when it shows its answers instead (LessonTaskSurface). */
export const EDIT_TASK = 'll:edit-task';

/** The rest of the lesson an editor is in, for elements its text can’t carry. The lesson editor sets it. */
export const lessonContent: { current: null | (() => Promise<Node[]>) } = { current: null };

/** The elements behind the “kept” codes in a text: here, in the rest of the lesson, or copied a moment ago. */
export async function keptIn(text: string, here: Node[], space: string): Promise<Map<string, Node>> {
  const found = new Map<string, Node>(), missing: string[] = [];
  for (const code of codesIn(text)) { const node = findKept(here, code); if (node) found.set(code, node); else missing.push(code); }
  if (missing.length && lessonContent.current) {
    const rest = await lessonContent.current().catch(() => []);
    for (const code of missing) { const node = findKept(rest, code); if (node) found.set(code, node); }
  }
  for (const code of missing.filter((c) => !found.has(c))) {
    const was = remembered(code);
    if (!was) continue;
    let node = was.node;
    if (was.space !== space && space && was.space) {
      const { carryMedia, remap } = await import('../lib/fullcopy');
      node = remap(node, await carryMedia(was.space, space, [node])) as Node;
    }
    found.set(code, node);
  }
  return found;
}

/** A quick look, before the browser pastes: could there be an element in this text? */
export const mayHaveElements = (text: string) => text.length < 400_000 && /[{[]\s*[^\s{}[\]]/.test(text);

/** shared: learners may open it, so answers are left out. step: called before and after, where Undo is not the editor’s own. */
type Where = { shared?: boolean; step?: () => void };

/** Pastes text that has elements in it. False when it has none, so it pastes as it always did. */
export function pastePlain(editor: Editor, text: string, html: string, { space, message = false, field = false, shared = false, step }: { space: string; /** A chat message takes no activities or games. */ message?: boolean; /** One paragraph, such as an instruction. */ field?: boolean } & Where): boolean {
  if (!mayHaveElements(text)) return false;
  const given = withFormatting(text.replace(/\r\n?/g, '\n'), html), first = readBlocks(given, { kept: () => null });
  if (!first.made) {
    // Only names we don’t know: the text pastes as it is, and the note says what to write.
    if (first.near) { const { notes } = first; window.setTimeout(() => showPasteNotes(notes.filter((n) => n.typed), finder(editor))); }
    return false;
  }
  const put = (kept: Map<string, Node>) => {
    if (editor.isDestroyed) return;
    const read = kept.size ? readBlocks(given, { kept: (code) => kept.get(code) }) : readBlocks(given);
    const open = shared ? withoutAnswers(read.content) : { content: read.content, notes: [] }, { nodes, notes: more } = fitting(editor.schema, spaced(editor, open.content, given).map(freshIds), { message, field });
    step?.();
    putIn(editor, nodes, field);
    step?.();
    showPasteNotes([...read.notes, ...open.notes, ...more], finder(editor));
  };
  if (codesIn(given).length) void keptIn(given, editor.getJSON().content ?? [], space).then(put, () => put(new Map())); else put(new Map());
  return true;
}

/** A piece copied from inside a sentence keeps the space before and after it, and one that starts with a new line starts there. */
function spaced(editor: Editor, content: Node[], text: string): Node[] {
  const { $from, $to } = editor.state.selection, space = { type: 'text', text: ' ' }, last = content.length - 1;
  if ($from.parentOffset && /^[ \t]*\n/.test(text)) return [{ type: 'paragraph' }, ...content];
  return content.map((n, i) => (n.type !== 'paragraph' || !n.content?.length ? n : { ...n, content: [
    ...(!i && $from.parentOffset && /^[ \t]+\S/.test(text) ? [space] : []), ...n.content, ...(i === last && $to.parentOffset < $to.parent.content.size && /\S[ \t]+$/.test(text) ? [space] : [])] }));
}

/** Content for a document learners can open: its questions, without what is right. */
export function withoutAnswers(content: JSONContent[]): { content: JSONContent[]; notes: Note[] } {
  let left = false;
  const blank = (v: unknown) => (Array.isArray(v) ? [] : typeof v === 'number' ? -1 : typeof v === 'string' ? '' : typeof v === 'boolean' ? false : v && typeof v === 'object' ? {} : v);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => {
      if (!/^(correct|answers?|teacherOnly|answerKey|solution|private|generatedBrief|brief)$/i.test(k)) return [k, walk(x)];
      const none = blank(x);
      if (JSON.stringify(none) !== JSON.stringify(x)) left = true;
      return [k, none];
    }));
  };
  const out = walk(content) as JSONContent[];
  return { content: out, notes: left ? [{ line: 0, text: 'Learners may be able to open this document, so the right answers were left out. Paste the questions into a lesson to keep them.' }] : [] };
}

/** The elements this editor takes. Any other stays as its text, with a note. */
function fitting(schema: Schema, content: JSONContent[], { message, field }: { message: boolean; field: boolean }): { nodes: PMNode[]; notes: Note[] } {
  const notes: Note[] = [], nodes: PMNode[] = [];
  const asText = (n: JSONContent) => {
    const text = writeBlocks([n]), name = /^\{([^:;}\n]+)/.exec(text)?.[1] ?? 'This';
    notes.push({ line: 0, text: message ? `{${name}} doesn’t go in a message, so it stayed as text. Use it in a lesson.` : `{${name}} doesn’t go here, so it stayed as text.`, typed: text.split('\n')[0] });
    return text.split('\n').map((line) => schema.nodeFromJSON({ type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}) }));
  };
  for (const n of content) {
    const no = message && ['communicativeActivity', 'miniGame'].includes(n.type ?? '');
    const flat = field && n.type === 'heading' ? { type: 'paragraph', content: n.content } : n;
    if (no || (field && flat.type !== 'paragraph')) { nodes.push(...asText(n)); continue; }
    try { const made = schema.nodeFromJSON(flat); made.check(); nodes.push(made); } catch { nodes.push(...asText(n)); }
  }
  return { nodes, notes };
}

/** The same for content that goes straight into a lesson. */
export function fitContent(schema: Schema, content: JSONContent[]): { content: JSONContent[]; notes: Note[] } {
  const { nodes, notes } = fitting(schema, content, { message: false, field: false });
  return { content: nodes.map((n) => n.toJSON() as JSONContent), notes };
}

const elementsIn = (node: PMNode | Fragment) => { let n = 0; node.descendants((x) => { if (!WORDS.has(x.type.name)) n++; }); return n; };

function putIn(editor: Editor, nodes: PMNode[], field: boolean, replace = false) {
  const { state, view } = editor, { doc, schema, selection } = state;
  let tr: Transaction = closeHistory(state.tr);
  if (field) {
    // One paragraph: a new line is a line break.
    const parts = nodes.filter((n) => n.content.size).flatMap((n, i) => [...(i && schema.nodes.hardBreak ? [schema.nodes.hardBreak.create()] : []), ...n.content.content]);
    tr = tr.replaceSelection(new Slice(Fragment.from(parts), 0, 0));
  } else if (replace || doc.childCount === 1 && doc.firstChild!.type.name === 'paragraph' && !doc.firstChild!.content.size) {
    tr = tr.replaceWith(0, doc.content.size, nodes);
    tr.setSelection(Selection.atEnd(tr.doc));
  } else {
    const words = (n: PMNode | undefined) => (n?.type.name === 'paragraph' ? 1 : 0), slice = new Slice(Fragment.from(nodes), words(nodes[0]), words(nodes[nodes.length - 1]));
    const { $from, from, to } = selection, before = elementsIn(doc) - (from === to ? 0 : elementsIn(doc.slice(from, to).content)), all = elementsIn(slice.content);
    tr = tr.replaceRange(from, to, slice);
    if (elementsIn(tr.doc) < before + all) {
      // An activity can’t go inside a table or a box: it goes after it, whole.
      const after = $from.depth ? $from.after(1) : from;
      tr = closeHistory(state.tr).insert(after, nodes);
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(after + Fragment.from(nodes).size, tr.doc.content.size)), -1));
    } else tr.setSelection(Selection.near(tr.doc.resolve(Math.min(tr.mapping.map(to), tr.doc.content.size)), -1));
  }
  holdFocus();
  view.dispatch(tr.setMeta('paste', true).setMeta('uiEvent', 'paste').scrollIntoView());
  // What is typed next is a step of its own.
  view.dispatch(closeHistory(view.state.tr));
  view.focus();
}

/** Puts an AI chat’s answer in an editor that has no tasks (a note, a journal): titles become headings. */
export async function pasteAnswer(editor: Editor, text: string, { space, types, replace = false, shared = false, step }: { space: string; types: SuiteScriptTypes; /** In place of everything in the editor. */ replace?: boolean } & Where) {
  let content: JSONContent[], notes: Note[] = [];
  if (isOldScript(text)) content = oldScriptTasks(text) ? (await readOldTasks(text, types, space)).flatMap(flat) : await readOldScript(text, types, space);
  else { const kept = await keptIn(text, editor.getJSON().content ?? [], space), read = readTasks(text, { kept: (code) => kept.get(code) }); content = read.tasks.flatMap(flat); notes = read.notes; }
  const open = shared ? withoutAnswers(content) : { content, notes: [] }, fit = fitting(editor.schema, open.content.map(freshIds), { message: false, field: false });
  if (!fit.nodes.length) throw new Error('There is nothing in this answer to add.');
  step?.();
  putIn(editor, fit.nodes, false, replace);
  step?.();
  showPasteNotes([...notes, ...open.notes, ...fit.notes], finder(editor));
}
const flat = (t: PlainTask): Node[] => [...(t.title ? [{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t.title }] }] : []), ...t.instructions, ...t.content, ...t.notes];

/** Finds what stayed as it was typed and selects it, so the teacher can correct it. */
export const finder = (editor: Editor) => (typed: string) => {
  if (editor.isDestroyed) return;
  const want = typed.split('\n')[0].trim();
  let at: { from: number; to: number } | null = null;
  editor.state.doc.descendants((n, pos) => {
    if (at || !n.isTextblock) return !at;
    const i = n.textBetween(0, n.content.size, '\n', '\ufffc').indexOf(want);
    if (i >= 0) at = { from: pos + 1 + i, to: pos + 1 + i + want.length };
    return false;
  });
  if (!at) return;
  editor.view.dom.dispatchEvent(new CustomEvent(EDIT_TASK, { bubbles: true }));
  requestAnimationFrame(() => { if (!editor.isDestroyed) editor.chain().focus().setTextSelection(at!).scrollIntoView().run(); });
};

/** Whether there is an element in some content, or only words, lists and tables. */
export const hasElement = (nodes: JSONContent[] | undefined): boolean => !!nodes?.some((n) => !WORDS.has(n.type ?? '') || hasElement(n.content));
/** Content as text, ready to paste back here or to give to an AI chat. */
export function asText(content: JSONContent[], space: string): string {
  const text = writeBlocks(content).replace(/\n+$/, '');
  remember(space, content, text);
  return text;
}
