import { Extension, type Editor } from '@tiptap/core';
import { flowOf, leadsExercise, type PageFlow } from './pagination';

// Line and page breaks for each paragraph and heading (Format → Paragraph), as in Word: keep with
// next, keep lines together, widow and orphan control and page break before. They are part of
// the shared document, so everyone sees the same pages, and Print and the downloads follow them.
// Older documents have none of them set and keep the defaults (see flowOf).
const bool = (el: HTMLElement, name: string) => { const v = el.getAttribute(name); return v === 'true' ? true : v === 'false' ? false : null; };
export const ParagraphFlow = Extension.create({
  name: 'paragraphFlow',
  addGlobalAttributes: () => [{
    types: ['paragraph', 'heading'],
    attributes: {
      keepNext: { default: null, parseHTML: (el) => bool(el, 'data-keep-next'), renderHTML: (a) => (a.keepNext == null ? {} : { 'data-keep-next': String(a.keepNext) }) },
      keepLines: { default: null, parseHTML: (el) => bool(el, 'data-keep-lines'), renderHTML: (a) => (a.keepLines === false ? { 'data-keep-lines': 'false' } : {}) },
      widowControl: { default: null, parseHTML: (el) => bool(el, 'data-widow'), renderHTML: (a) => (a.widowControl === false ? { 'data-widow': 'false' } : {}) },
      breakBefore: { default: null, parseHTML: (el) => bool(el, 'data-break-before'), renderHTML: (a) => (a.breakBefore ? { 'data-break-before': 'true' } : {}) },
    },
  }],
});

// The data attributes for a paragraph's settings, for printing and downloads (export.ts).
export function flowAttrs(type: string, attrs?: Record<string, unknown> | null): string {
  const f = flowOf(type, attrs), heading = type === 'heading';
  return [
    attrs?.keepNext === false ? ' data-keep-next="false"' : f.keepNext && !heading ? ' data-keep-next="true"' : '',
    f.keepLines ? '' : ' data-keep-lines="false"',
    f.widowControl ? '' : ' data-widow="false"',
    f.breakBefore ? ' data-break-before="true"' : '',
  ].join('');
}

// The settings of the paragraph at the cursor.
// Short instructions just before an exercise keep with it unless the teacher turned that off.
export function currentFlow(editor: Editor): PageFlow {
  const $from = editor.state.selection.$from, n = $from.parent;
  const f = flowOf(n.type.name, n.attrs);
  if (!f.keepNext && $from.depth > 0) {
    const after = $from.node($from.depth - 1).maybeChild($from.index($from.depth - 1) + 1);
    if (leadsExercise(n.type.name, n.attrs, n.textContent, after?.type.name)) f.keepNext = true;
  }
  return f;
}

// Changes the settings of every paragraph and heading in the selection, as one step to undo.
// Values that match the default are stored as nothing, so documents stay as they were.
export function setFlow(editor: Editor, patch: Partial<PageFlow>) {
  const { from, to } = editor.state.selection;
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (n, pos) => {
    if (n.type.name !== 'paragraph' && n.type.name !== 'heading') return;
    const heading = n.type.name === 'heading', attrs = { ...n.attrs };
    // Off is kept as off for paragraphs too, so short instructions can be let go of (leadsExercise).
    if (patch.keepNext !== undefined) attrs.keepNext = patch.keepNext ? (heading ? null : true) : false;
    if (patch.keepLines !== undefined) attrs.keepLines = patch.keepLines ? null : false;
    if (patch.widowControl !== undefined) attrs.widowControl = patch.widowControl ? null : false;
    if (patch.breakBefore !== undefined) attrs.breakBefore = patch.breakBefore ? true : null;
    tr.setNodeMarkup(pos, undefined, attrs);
  });
  if (!tr.docChanged) return false;
  editor.view.dispatch(tr);
  return true;
}
