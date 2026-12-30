import { Extension, type Editor } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { closeHistory } from '@tiptap/pm/history';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { yUndoPluginKey } from 'y-prosemirror';
import { ownEmoji } from '../../functions/emoji/teaching.js';
import { leave, look, PLACES, placeOf, typed, type Place } from './ask';
import { hasEmoji, isEmoji, piecesOf } from './parse';
import { ownClass, want } from './pictures';
import { ownIn } from './copy';
import './emoji.css';

// Emoji in every rich text editor. The text holds the real characters; this only draws ours over them, so it is the
// same for one writer or many. It also turns :) and :name: into emoji and opens the list after a colon (ask.ts).

const KEY = new PluginKey<DecorationSet>('emoji');
const OFF = new Set(['code', 'ipa', 'link', 'lessonLink', 'speechLink']);
type Found = { from: number; to: number; code: string; t: string };
const seen = new WeakMap<PmNode, Found[]>(), NONE: Found[] = [];
function inText(n: PmNode): Found[] {
  let got = seen.get(n);
  if (!got) {
    got = NONE;
    if (hasEmoji(n.text!) && !n.marks.some((m) => m.type.name === 'code')) {
      let at = 0;
      got = [];
      for (const p of piecesOf(n.text!)) { if (p.code) { want(p.code, p.t); got.push({ from: at, to: at + p.t.length, code: p.code, t: p.t }); } at += p.t.length; }
    }
    seen.set(n, got);
  }
  return got;
}
function draw(doc: PmNode) {
  const out: Decoration[] = [];
  doc.descendants((n, pos) => { if (n.isText) for (const e of inText(n)) out.push(Decoration.inline(pos + e.from, pos + e.to, { nodeName: 'e-moji', class: 'e-' + e.code + ownClass(e.t), ...(ownEmoji(e.t) ? { role: 'img', 'aria-label': ownEmoji(e.t)!.name } : {}) })); return !n.type.spec.code; });
  return out.length ? DecorationSet.create(doc, out) : DecorationSet.empty;
}

// Where Undo is kept: the text's own, or the shared text's (a note in the class notebook has its page's).
type Undo = { stopCapturing: () => void };
function placeIn(view: EditorView, editor: Editor): Place {
  const start = () => view.state.selection.$from.pos - (place.before() ?? '').length;
  const place: Place = {
    field: view.dom,
    before: () => {
      const { $from, empty } = view.state.selection;
      if (!empty || !view.editable || !$from.parent.isTextblock || $from.parent.type.spec.code || $from.marks().some((m) => OFF.has(m.type.name))) return null;
      return $from.parent.textBetween(0, $from.parentOffset, undefined, (n) => (n.type.name === 'hardBreak' ? '\n' : '\uFFFC'));
    },
    at: (n) => { try { return view.coordsAtPos(start() + n); } catch { const r = view.dom.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.top }; } },
    put: (a, b, text) => {
      const s = start(), { state } = view, undo = (yUndoPluginKey.getState(state)?.undoManager ?? editor.storage.noteSync?.undo) as Undo | undefined;
      undo?.stopCapturing();
      view.dispatch(closeHistory(state.tr.replaceWith(s + a, s + b, state.schema.text(text, state.doc.nodeAt(s + a)?.marks))).scrollIntoView());
      undo?.stopCapturing();
      view.dispatch(closeHistory(view.state.tr)); // what is typed next is a step of its own
    },
  };
  return place;
}

export const EmojiText = Extension.create({
  name: 'emojiText',
  priority: 1150, // before the corrections and the suggestions, which take the typing over
  addProseMirrorPlugins() {
    const { editor } = this;
    return [new Plugin<DecorationSet>({
      key: KEY,
      state: { init: (_, s) => draw(s.doc), apply: (tr, was) => (tr.docChanged ? draw(tr.doc) : was) },
      props: {
        decorations: (state) => KEY.getState(state),
        handleTextInput(view) { queueMicrotask(() => { const p = placeOf(view.dom); if (p && !view.isDestroyed && !view.composing) typed(p); }); return false; },
        // Chats and mail elsewhere show an emoji as a picture: what comes in is the emoji. Our own copies are left alone.
        transformPastedHTML: (pasted) => { const html = ownIn(pasted); return html.includes('data-pm-slice') ? html : html.replace(/<img\b[^>]*?\balt="([^"]{1,40})"[^>]*>/gi, (img, alt: string) => (isEmoji(alt) ? alt : img)); },
        handleDOMEvents: {
          blur: (view) => { leave(placeOf(view.dom)); return false; },
          // A phone keyboard, or a word typed with an input method: what it wrote counts once it has finished.
          compositionend: (view) => { window.setTimeout(() => { const p = placeOf(view.dom); if (p && !view.isDestroyed && !view.composing && view.hasFocus()) typed(p); }, 80); return false; },
        },
      },
      view: (view) => {
        const place = placeIn(view, editor);
        PLACES.set(view.dom, place);
        return {
          // Phone keyboards write a word as one piece that is still being made: the list opens then too.
          update: (v, was) => { if ((v.state.doc !== was.doc || !v.state.selection.eq(was.selection)) && v.hasFocus()) look(place, undefined, v.composing && v.state.doc !== was.doc); },
          destroy: () => leave(place),
        };
      },
    })];
  },
});

/** Puts an emoji at the cursor, in place of what is selected. `quiet`: a phone's keyboard stays away. */
export function insertEmoji(editor: Editor, emoji: string, quiet = false) {
  const { selection } = editor.state, words = selection.$from.parent.inlineContent;
  const chain = () => (quiet ? editor.chain() : editor.chain().focus());
  if (words) chain().command(({ tr }) => { tr.insertText(emoji); return true; }).run();
  else chain().insertContentAt(selection.to, { type: 'paragraph', content: [{ type: 'text', text: emoji }] }).run();
}
