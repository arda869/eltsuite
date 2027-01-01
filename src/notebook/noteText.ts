import { Extension, type AnyExtension } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { ySyncPlugin } from 'y-prosemirror';
import type * as Y from 'yjs';
import { DOC_NODES, docCommands } from '../collab/docKit';
import type { Cmd } from '../editor/TaskEditor';

// The words in a note: the same text, language and teaching elements as a shared document, from the same list,
// without questions. A question is part of a lesson's task, where its answers are kept.
const QUESTIONS = new Set(['gap', 'mcq', 'choice', 'dropGap', 'dropgap', 'wordbank', 'match', 'order', 'writing', 'pack', 'survey', 'randomPick', 'pickCard', 'reflect', 'studioForm', 'investigation', 'collab', 'storyboard', 'tt']);
export const NOTE_NODES: AnyExtension[] = DOC_NODES.filter((n) => !QUESTIONS.has((n as AnyExtension).name));

export type Tag = 'important' | 'question' | 'homework' | 'word';
export const TAGS: { k: Tag; label: string }[] = [
  { k: 'important', label: 'Important' }, { k: 'question', label: 'Question' }, { k: 'homework', label: 'Self-practice' }, { k: 'word', label: 'Flashcard' },
];
/** A tag stands beside a line: notebook.css draws it. */
export const NoteTags = Extension.create({
  name: 'noteTags',
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: { nbTag: { default: null, keepOnSplit: false, parseHTML: (el: HTMLElement) => el.getAttribute('data-cnb-tag'), renderHTML: (a: { nbTag?: string | null }) => (a.nbTag ? { 'data-cnb-tag': a.nbTag } : {}) } } }],
});
export const tagNow = (e: Editor): Tag | null => (e.getAttributes('paragraph').nbTag ?? e.getAttributes('heading').nbTag ?? null) as Tag | null;
export function setTag(e: Editor, tag: Tag) {
  const next = tagNow(e) === tag ? null : tag;
  e.chain().focus().updateAttributes('paragraph', { nbTag: next }).updateAttributes('heading', { nbTag: next }).run();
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
/** A video in a line is the teacher's to add: it is kept with the class. */
export const noteCommands = (teacher: boolean) => (teacher ? noteAll() : noteAll().filter((c) => c.key !== 'inline-video'));
