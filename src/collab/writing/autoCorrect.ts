import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { yUndoPluginKey } from 'y-prosemirror';
import { correctionsNow } from './settings';
import { fixFor, type Kind } from './rules';
import './writing.css';

// Automatic corrections in a document (rules.ts says what they are). What was typed goes in first, then the
// correction as a step of its own: Undo, or Backspace straight after, takes back the correction and nothing else.

type Last = { from: number; to: number; was: string; kind: Kind; cursor: number };
const KEY = new PluginKey<{ last: Last | null; marks: DecorationSet }>('autoCorrect');
// Where sentences are written. In anything else (a gap, a question, a sound card) nothing is corrected.
const PLAIN = new Set(['doc', 'paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'table', 'tableRow', 'tableCell', 'tableHeader', 'textBox', 'revealBox', 'docSection']);
const OFF = ['code', 'ipa', 'stress', 'strike', 'suggestDel', 'link', 'sentenceStress', 'intonation', 'speechSound', 'speechLink', 'lessonLink', 'subst'];
const shut = (marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[]) => marks.some((m) => OFF.includes(m.type.name) || (m.type.name === 'fontStyle' && !!m.attrs.asWritten));
/** The words in this paragraph up to the cursor, or null where nothing is corrected. */
function wordsBefore(state: EditorState): { text: string; start: number; opens: boolean } | null {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock) return null;
  for (let d = 0; d <= $from.depth; d++) if (!PLAIN.has($from.node(d).type.name)) return null;
  if (shut($from.marks())) return null;
  const text = $from.parent.textBetween(0, $from.parentOffset, undefined, (n) => (n.type.name === 'hardBreak' ? '\n' : '\uFFFC'));
  if (text.length !== $from.parentOffset) return null; // something wider than one place stands in the line
  const at = $from.node(-1)?.type.name;
  return { text, start: $from.start(), opens: $from.parent.type.name === 'paragraph' && (at === 'doc' || at === 'docSection' || at === 'blockquote') };
}
const alone = (view: EditorView) => yUndoPluginKey.getState(view.state)?.undoManager as { stopCapturing: () => void } | undefined;

function correct(view: EditorView, suggesting: () => string | null) {
  const { state } = view, w = !view.composing && wordsBefore(state);
  if (!w) return;
  // Several can follow from one key: teh. at the end of a sentence with a quote.
  const line = w.text.lastIndexOf('\n') + 1, f = fixFor(w.text.slice(line), correctionsNow.now, { opens: w.opens && !line });
  if (!f) return;
  const from = w.start + line + f.from, to = w.start + line + f.to, was = w.text.slice(line + f.from, line + f.to);
  let ok = true;
  const mine = suggesting();
  state.doc.nodesBetween(from, to, (n) => { if (n.isInline && (!n.isText || shut(n.marks) || (mine !== null && !n.marks.some((m) => m.type.name === 'suggestIns' && m.attrs.by === mine)))) ok = false; });
  if (!ok) return;
  const marks = state.doc.nodeAt(from)?.marks ?? [], tr = state.tr.replaceWith(from, to, state.schema.text(f.text, marks));
  const undo = alone(view);
  undo?.stopCapturing();
  view.dispatch(tr.setMeta(KEY, { from, to: from + f.text.length, was, kind: f.kind, cursor: tr.selection.from } satisfies Last));
  undo?.stopCapturing();
}
function takeBack(view: EditorView): boolean {
  const last = KEY.getState(view.state)?.last;
  if (!last || !view.state.selection.empty || view.state.selection.from !== last.cursor) return false;
  const marks = view.state.doc.nodeAt(last.from)?.marks ?? [], undo = alone(view);
  undo?.stopCapturing();
  view.dispatch(view.state.tr.replaceWith(last.from, last.to, view.state.schema.text(last.was, marks)).setMeta(KEY, 'back'));
  undo?.stopCapturing();
  return true;
}

export const AutoCorrect = Extension.create<{ suggesting: () => string | null }>({
  name: 'autoCorrect',
  priority: 1100, // before the suggestions, which take the typing over
  addOptions: () => ({ suggesting: () => null }),
  addProseMirrorPlugins() {
    const { suggesting } = this.options;
    return [new Plugin<{ last: Last | null; marks: DecorationSet }>({
      key: KEY,
      state: {
        init: () => ({ last: null, marks: DecorationSet.empty }),
        apply(tr, was, _old, state) {
          const set = tr.getMeta(KEY) as Last | 'back' | undefined;
          if (set === 'back') return { last: null, marks: DecorationSet.empty };
          if (set) return { last: set, marks: set.kind === 'own' || set.kind === 'capitals' ? DecorationSet.create(state.doc, [Decoration.inline(set.from, set.to, { class: 'ac-fixed' })]) : DecorationSet.empty };
          if (tr.docChanged) return { last: null, marks: was.marks.map(tr.mapping, tr.doc) };
          return tr.selectionSet && was.last ? { last: null, marks: was.marks } : was;
        },
      },
      props: {
        decorations: (state) => KEY.getState(state)?.marks,
        handleTextInput(view) { queueMicrotask(() => { if (!view.isDestroyed && view.editable) correct(view, suggesting); }); return false; },
        handleKeyDown(view, e) {
          if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && takeBack(view)) { e.preventDefault(); return true; }
          return false;
        },
      },
    })];
  },
});

// ------------------------------------------------------------------ kept as written
export const isAsWritten = (editor: Editor) => !!editor.getAttributes('fontStyle').asWritten;
/** Marks the selected words as written on purpose (a learner's mistake to work on), or lets them be corrected again. */
export function toggleAsWritten(editor: Editor) {
  const { from, to } = editor.state.selection, type = editor.schema.marks.fontStyle, on = !isAsWritten(editor), tr = editor.state.tr;
  if (from === to || !type) return;
  editor.state.doc.nodesBetween(from, to, (n, pos) => {
    if (!n.isInline) return;
    const a = Math.max(from, pos), b = Math.min(to, pos + n.nodeSize), had = n.marks.find((m) => m.type === type)?.attrs ?? {}, next = { ...had, asWritten: on || null };
    if (!next.asWritten && !had.family && !had.pt && Object.keys(had).every((k) => k === 'asWritten' || had[k] == null)) tr.removeMark(a, b, type); else tr.addMark(a, b, type.create(next));
  });
  editor.view.dispatch(tr);
  editor.view.focus();
}
