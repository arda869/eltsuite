import { Extension, type AnyExtension } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { ySyncPlugin } from 'y-prosemirror';
import type * as Y from 'yjs';
import { DOC_NODES, docCommands } from '../collab/docKit';
import type { Cmd } from '../editor/TaskEditor';
import { showToast } from '../components/Window';
import { TEACHER, pressWord, tagged } from './tagBy';

// The words in a note: the same text, language and teaching elements as a shared document, from the same list,
// without questions. A question is part of a lesson's task, where its answers are kept.
const QUESTIONS = new Set(['gap', 'mcq', 'choice', 'dropGap', 'dropgap', 'wordbank', 'match', 'order', 'writing', 'pack', 'survey', 'randomPick', 'pickCard', 'reflect', 'studioForm', 'investigation', 'collab', 'storyboard', 'tt']);
export const NOTE_NODES: AnyExtension[] = DOC_NODES.filter((n) => !QUESTIONS.has((n as AnyExtension).name));

export type Tag = 'important' | 'question' | 'homework' | 'word';
export const TAGS: { k: Tag; label: string }[] = [
  { k: 'important', label: 'Important' }, { k: 'question', label: 'Question' }, { k: 'homework', label: 'Self-practice' }, { k: 'word', label: 'Practise this word' },
];
/** A tag stands beside a line: notebook.css draws it. */
export const NoteTags = Extension.create<{ /** Who writes here: their id, or TEACHER. */ by: string }>({
  name: 'noteTags',
  addOptions: () => ({ by: '' }),
  addGlobalAttributes() {
    return [{ types: ['paragraph', 'heading'], attributes: { nbTag: { default: null, keepOnSplit: false, parseHTML: (el: HTMLElement) => el.getAttribute('data-cnb-tag'), renderHTML: (a: { nbTag?: string | null }) => (a.nbTag ? { 'data-cnb-tag': a.nbTag } : {}) },
      // Whose word it is to practise (words.ts). Never read from what is pasted: a word is for whoever puts it there.
      nbBy: { default: null, keepOnSplit: false, parseHTML: (el: HTMLElement) => (el.getAttribute('data-cnb-tag') === 'word' ? this.options.by : null), renderHTML: () => ({}) } } }];
  },
  addStorage() { return { by: this.options.by }; },
});
const lineOf = (e: Editor) => { const p = e.getAttributes('paragraph'), h = e.getAttributes('heading'), a = p.nbTag ? p : h; return { tag: (a.nbTag ?? null) as Tag | null, by: a.nbBy as string | null | undefined }; };
const meIn = (e: Editor) => (e.storage as { noteTags?: { by?: string } }).noteTags?.by ?? '';
/** The line's tag. A word is on for those who practise it. */
export const tagNow = (e: Editor): Tag | null => { const { tag, by } = lineOf(e); return tag === 'word' && !tagged(by).includes(meIn(e)) ? null : tag; };
let said = false;
export function setTag(e: Editor, tag: Tag) {
  const { tag: was, by } = lineOf(e), me = meIn(e);
  let set: { nbTag: Tag | null; nbBy: string | null } = { nbTag: was === tag ? null : tag, nbBy: null };
  if (tag === 'word') {
    const now = pressWord(was === 'word' ? by : null, me);
    set = { nbTag: now.by ? 'word' : null, nbBy: now.by };
    if (now.on && !said) { said = true; showToast(me === TEACHER ? 'Your learners practise this word in My words on their Home.' : 'This word is in My words on your Home.'); }
  }
  e.chain().focus().updateAttributes('paragraph', set).updateAttributes('heading', set).run();
}

/** The note's words are the shared text in the page's Y.Doc, and undo is the page's: one step back, wherever it was. */
export const noteSync = (text: Y.XmlFragment, undo: Y.UndoManager) => Extension.create({
  name: 'noteSync',
  priority: 1000,
  addStorage: () => ({ undo }),
  addCommands: () => ({
    undo: () => ({ tr, dispatch }: { tr: { setMeta: (k: string, v: unknown) => void }; dispatch?: unknown }) => { tr.setMeta('preventDispatch', true); if (dispatch) undo.undo(); return undo.canUndo() || !!dispatch; },
    redo: () => ({ tr, dispatch }: { tr: { setMeta: (k: string, v: unknown) => void }; dispatch?: unknown }) => { tr.setMeta('preventDispatch', true); if (dispatch) undo.redo(); return undo.canRedo() || !!dispatch; },
  }) as never,
  addProseMirrorPlugins: () => [ySyncPlugin(text)],
});

// The "/" menu in a note. A picture goes on the page itself (PageCanvas.tsx), where it can be moved and drawn on.
let cached: Cmd[] | null = null;
const noteAll = () => (cached ??= docCommands().filter((c) => ['Basic', 'Media', 'Language'].includes(c.group) && !c.key.startsWith('studio-') && !['image', 'chart', 'map', 'calendar'].includes(c.key)));
/** The lines under the names tell a teacher what learners do; a learner reads what the thing is. */
const FOR_LEARNERS: Record<string, string> = { info: 'A box for a rule or a tip.', 'panels-bubbles': 'Pictures with a speech bubble each.' };
/** A video in a line is the teacher's to add: it is kept with the class. */
export const noteCommands = (teacher: boolean) => (teacher ? noteAll() : noteAll().filter((c) => c.key !== 'inline-video').map((c) => ({ ...c, own: c.key.startsWith('read-') ? 'A text to read.' : FOR_LEARNERS[c.key] ?? c.hint })));

