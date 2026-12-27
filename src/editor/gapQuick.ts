import { notice } from '../schwa/store';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { newId } from '../lib/tasks';
import { WORD_BOX } from './readingLooks';
import { boxForLesson, newTextBox } from './TextBox';

// What a gap's small bar offers (and its tab): another gap, and a word box for the task's gaps.

/** Another gap just after this one, chosen, ready to type its answer. */
export function addGapAfter(editor: Editor, pos: number, node: PMNode) {
  const at = pos + node.nodeSize;
  const gap = editor.schema.nodeFromJSON({ type: 'gap', attrs: { id: newId(), answers: [] } });
  const tr = editor.state.tr.insert(at, [editor.schema.text(' '), gap]);
  tr.setSelection(NodeSelection.create(tr.doc, at + 1));
  editor.view.dispatch(tr.scrollIntoView());
}

/** A whole sentence typed as a gap's answer goes into the text instead, selected, ready to hide one word of it. */
export const looksLikeSentence = (answer: string) => answer.trim().split(/\s+/).length > 5;
export function gapToText(editor: Editor, pos: number, node: PMNode) {
  const text = String((node.attrs.answers as string[] | undefined)?.[0] ?? '').trim();
  if (!text) return;
  editor.view.dispatch(editor.state.tr.replaceWith(pos, pos + node.nodeSize, editor.schema.text(text)).scrollIntoView());
  editor.commands.focus(pos + text.length);
}

/** The task's word box: the one that is there is chosen; with none, one is made above the first gap,
 * holding each gap's first answer in alphabetical order. */
export function wordBoxForGaps(editor: Editor) {
  notice(['gap-words']);
  const doc = editor.state.doc;
  let box = -1, first = -1;
  const words: string[] = [];
  doc.descendants((n, pos) => {
    if (box < 0 && n.type.name === 'textBox' && n.attrs.label === WORD_BOX) box = pos;
    if (n.type.name !== 'gap') return;
    if (first < 0) first = doc.resolve(pos).before(1);
    const word = String((n.attrs.answers as string[] | undefined)?.[0] ?? '').trim();
    if (word && !n.attrs.example && !words.includes(word)) words.push(word);
  });
  if (box < 0) {
    box = Math.max(0, first);
    words.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    const made = { ...boxForLesson(editor, newTextBox('box', 'grey', WORD_BOX, '')), content: [{ type: 'paragraph', ...(words.length ? { content: [{ type: 'text', text: words.join('  ·  ') }] } : {}) }] };
    editor.view.dispatch(editor.state.tr.insert(box, editor.schema.nodeFromJSON(made)));
  }
  editor.chain().setNodeSelection(box).scrollIntoView().run();
}
