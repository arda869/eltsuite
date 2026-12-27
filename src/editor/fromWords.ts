import type { Editor, JSONContent } from '@tiptap/react';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { makePattern } from '../components/LetterGap';
import { newId } from '../lib/tasks';
import { leaveSelectedNode, writeInNew } from './insertAfter';
import { newChoice, newGap } from './nodes';
import { newDropGap, newWordBank } from './blocks';
import { newStress } from './Stress';
import { heldAfter, slashToClear, type Held } from './heldSlash';

// Words the teacher selected, then something to add: every way of adding (right-click → Make it a
// question, the Questions menu, the Add window, Insert and “/”) comes through here. A question made
// from words takes them as its answer, in their place. Anything else goes in after them. Selected
// words are never deleted without being used.

const choiceOf = (display: 'radio' | 'dropdown') => (t: string) => { const c = newChoice(display, [t, '', '']); return { ...c, attrs: { ...c.attrs, correct: 0 } }; };
const gapOf = (more: (t: string) => Record<string, unknown> = () => ({})) => (t: string) => { const g = newGap(); return { ...g, attrs: { ...g.attrs, answers: [t], ...more(t) } }; };

/** What each kind makes of the words. */
const FROM_WORDS: Record<string, (t: string) => JSONContent> = {
  gap: gapOf(),
  lettergap: gapOf((t) => ({ letters: true, pattern: makePattern(t, false) })),
  wordform: gapOf(() => ({ stem: null })),
  drop: (t) => { const d = newDropGap(); return { ...d, attrs: { ...d.attrs, id: newId(), answer: t } }; },
  dropdown: choiceOf('dropdown'),
  radio: choiceOf('radio'),
  stress: (t) => { const s = newStress('box'); return { ...s, attrs: { ...s.attrs, syllables: [t] } }; },
};
// These change the paragraph the words are in, so they need the selection as it is.
const ON_THE_WORDS = new Set(['heading', 'h1', 'h2', 'h3', 'text', 'list', 'numbered', 'checklist', 'quote']);
// These sit in the sentence; anything else is a block, and goes after the whole paragraph.
const IN_LINE = new Set(['truefalse', 'notgiven', 'ipa', 'subst', 'phoncard', 'phonhow', 'inline-video', 'ref', 'cite', 'image', 'picture']);
const SPACED = new Set(['truefalse', 'notgiven', 'ipa', 'subst', 'phoncard', 'phonhow', 'ref']);

/** The selected words, when they can be an answer: in one paragraph, words only. Spaces round them stay outside. */
export function selectedWords(e: Editor): { from: number; to: number; text: string } | null {
  const sel = e.state.selection;
  if (sel.empty || !(sel instanceof TextSelection) || !sel.$from.sameParent(sel.$to)) return null;
  const { from, to } = sel;
  let words = true;
  e.state.doc.nodesBetween(from, to, (n, pos) => { if (n.isInline && !n.isText && pos >= from) words = false; });
  if (!words) return null;
  const raw = e.state.doc.textBetween(from, to), text = raw.trim();
  return text ? { from: from + raw.length - raw.trimStart().length, to: to - (raw.length - raw.trimEnd().length), text } : null;
}

const IN_WORD = /[\p{L}\p{M}\p{N}'’-]/u;
/** The word the cursor stands in or beside, with nothing selected. */
function wordAtCursor(e: Editor): { from: number; to: number } | null {
  const { $from, empty } = e.state.selection;
  if (!empty || !$from.parent.isTextblock) return null;
  const before = [...($from.nodeBefore?.text ?? '')], after = [...($from.nodeAfter?.text ?? '')];
  let from = $from.pos, to = $from.pos;
  while (before.length && IN_WORD.test(before[before.length - 1])) from -= before.pop()!.length;
  for (const ch of after) { if (!IN_WORD.test(ch)) break; to += ch.length; }
  return to > from ? { from, to } : null;
}
/** Said when Definition has no word to go on. */
export const NO_WORD = 'Select a word first, then add its definition.';
/** Whether a definition has a word to go on: words selected, one already defined, or the word the cursor is in. */
export const canDefine = (e: Editor) => !e.state.selection.empty || e.isActive('definition') || !!wordAtCursor(e);
/** Selects the word the cursor is in when nothing is selected. False when there is no word. */
export function takeWord(e: Editor): boolean {
  if (!e.state.selection.empty || e.isActive('definition')) return true;
  const word = wordAtCursor(e);
  return !!word && e.commands.setTextSelection(word);
}

export const canUseWords = (key: string) => key in FROM_WORDS;

/** Makes the question from the selected words, in their place. False when there is nothing to use. */
export function questionFromWords(e: Editor, key: string): boolean {
  const make = FROM_WORDS[key], words = selectedWords(e);
  if (!make || !words || (key === 'stress' && /\s/.test(words.text))) return false;
  let hasBank = key !== 'drop';
  if (!hasBank) e.state.doc.descendants((n) => { if (n.type.name === 'wordbank') hasBank = true; });
  return e.chain().focus().insertContentAt({ from: words.from, to: words.to }, make(words.text)).command(({ tr, state }) => {
    // Its words need a word bank: one above the paragraph, if the task has none yet.
    if (!hasBank) tr.insert(tr.selection.$from.before(1), state.schema.nodeFromJSON(newWordBank()));
    return true;
  }).run();
}

/** Puts the caret where something new goes when words or a whole part are selected: after them. */
export function leaveSelection(e: Editor, key = '') {
  const sel = e.state.selection;
  if (sel instanceof NodeSelection) return leaveSelectedNode(e);
  if (sel.empty || ON_THE_WORDS.has(key)) return;
  const at = !(sel instanceof TextSelection) || IN_LINE.has(key) || canUseWords(key) ? sel.to : sel.$to.end();
  const tr = e.state.tr;
  // “goes /ɡəʊz/”: beside a word, not joined to it.
  if (SPACED.has(key)) tr.insertText(' ', at);
  e.view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(SPACED.has(key) ? at + 1 : at), -1)));
}

/** Runs an Add command: with the selected words when it can use them, else after them. */
export function runAdd(e: Editor, key: string, run: (e: Editor) => void) {
  if (questionFromWords(e, key)) return;
  leaveSelection(e, key);
  const before = e.state.doc;
  run(e);
  writeInNew(e, before);
}

// “/” typed over selected words opens the menu beside them and keeps them, still marked, until a
// choice is made. Closing the menu takes the “/” away again and selects the words.
const HELD = new PluginKey<Held>('slashWords');
export function holdWordsForSlash(e: Editor): () => void {
  // On a slow device this can be asked of an editor that has just closed. The one that takes its place asks again.
  if (e.isDestroyed) return () => {};
  e.registerPlugin(new Plugin<Held>({
    key: HELD,
    state: {
      init: () => null,
      apply: (tr, held) => {
        const said = tr.getMeta(HELD) as Held | undefined;
        if (said !== undefined) return said;
        // Only while the caret stays after the “/”, beside the words, and the “/” is still being typed.
        return heldAfter(tr, held);
      },
    },
    props: {
      decorations: (state) => { const held = HELD.getState(state); return held ? DecorationSet.create(state.doc, [Decoration.inline(held.from, held.to, { class: 'pm-held-sel' })]) : null; },
      // Backspace on the “/” is changing your mind.
      handleKeyDown: (view, event) => {
        const held = HELD.getState(view.state);
        if (!held || event.key !== 'Backspace' || view.state.selection.from !== held.to + 2) return false;
        clearSlash(e, held.to, held.to + 2);
        return true;
      },
      handleTextInput: (view, _from, _to, text) => {
        const words = text === '/' && !view.composing ? selectedWords(e) : null;
        if (!words) return false;
        const tr = view.state.tr.insertText(' /', words.to);
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, words.to + 2)).setMeta(HELD, { from: words.from, to: words.to }));
        return true;
      },
    },
  }));
  return () => { if (!e.isDestroyed) e.unregisterPlugin(HELD); };
}

/** Takes the typed “/…” away. With words held for it, the space before it goes too and the words are selected again. */
export function clearSlash(e: Editor, from: number, to: number) {
  const gone = slashToClear(HELD.getState(e.state) ?? null, from, to);
  const tr = e.state.tr.delete(gone.from, gone.to).setMeta(HELD, null);
  if (gone.select) tr.setSelection(TextSelection.create(tr.doc, gone.select.from, gone.select.to));
  e.view.dispatch(tr);
  e.view.focus();
}
export const wordsHeld = (e: Editor) => !!HELD.getState(e.state);
