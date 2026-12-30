import { afterDrawn } from '../typing/after';
import { easeWordsIn } from '../typing/marks';
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { ySyncPluginKey, yUndoPluginKey } from 'y-prosemirror';
import type { Brain } from './brain';
import type { Offer } from './engine';
import { announce, became, brainFor, elsewhereFor, showsKey, usedKey, wake, type Elsewhere, type Writer } from './live';
import { rest } from './cut';
import { edgeOf, fitTo, showIn } from './show';
import './predict.css';

// Predictive typing in an editor: the rest of the sentence in grey after the cursor, Tab to take it, Escape to put it
// away. It is drawn as a decoration of no width, so it is never in the document, in what others see, in a copy, in Undo
// or on paper, and no line moves for it.
//
// No key waits for it. On the key itself a suggestion that is typed along with only gets shorter. What to say next is
// worked out once the letter is on the screen, and the page is measured only for words that are new.

/** 'off' until something is typed. */
const KEY = new PluginKey<'off' | 'on'>('predict');
// Where sentences are written. In anything else (a gap, a question, a sound card) nothing is predicted.
const PLAIN = new Set(['doc', 'paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'table', 'tableRow', 'tableCell', 'tableHeader', 'textBox', 'textBoxPart', 'reveal', 'subTask', 'docSection']);
const SHUT = new Set(['code', 'ipa', 'stress', 'strike', 'suggestDel', 'suggestIns', 'link', 'lessonLink', 'definition', 'subst', 'speechSound', 'speechLink', 'sentenceStress', 'intonation']);
// The start of a “/” command, a person’s name or an emoji: its own list is open.
const MENU = /(?:^|\s)[/@:][^\s]*$|(?:^|\s)@[\p{L}' ]{0,24}$/u;

const words = (state: EditorState) => state.selection.$from.parent.textBetween(0, state.selection.$from.parentOffset, undefined, (n) => (n.type.name === 'hardBreak' ? '\n' : '\uFFFC'));
function place(state: EditorState): { before: string; pos: number } | null {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parentOffset !== $from.parent.content.size) return null;
  for (let d = 0; d <= $from.depth; d++) if (!PLAIN.has($from.node(d).type.name)) return null;
  if ((state.storedMarks ?? $from.marks()).some((m) => SHUT.has(m.type.name))) return null;
  const before = words(state);
  return MENU.test(before.slice(-40)) ? null : { before, pos: $from.pos };
}
function next(tr: Transaction, was: 'off' | 'on', old: EditorState): 'off' | 'on' {
  if (tr.getMeta(KEY)) return 'off';
  const y = tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean; isUndoRedoOperation?: boolean } | undefined;
  if (y?.isChangeOrigin) return y.isUndoRedoOperation ? 'off' : was;
  if (tr.getMeta('appendedTransaction')) return was;
  if (!tr.docChanged) return tr.selectionSet && !tr.selection.eq(old.selection) ? 'off' : was;
  if (tr.getMeta('history$') || tr.getMeta('paste') || tr.getMeta('preventUpdate') || ['paste', 'cut', 'drop'].includes(tr.getMeta('uiEvent') as string)) return 'off';
  return tr.selection.empty && tr.steps.some((s) => ((s as unknown as { slice?: { size: number } }).slice?.size ?? 0) > 0) ? 'on' : 'off';
}

type Options = { /** Asked at every key: null where or when nothing is predicted. */ writer: () => Writer | null; elsewhere?: Elsewhere };
type Live = { offer: Offer; before: string; text: string; brain: Brain };

class Ghost {
  private el = document.createElement('span');
  private live: Live | null = null;
  private seen: EditorState | null = null;
  private set: DecorationSet | null = null;
  private put = false;
  private fresh = false;
  /** A suggestion there wasn't room for all of. How much room there is, is looked at again with a new word or a pause. */
  private cut: { before: string; whole: string } | null = null;
  private pause = 0;
  private thinking: (() => void) | null = null;
  private took = false;
  private asking: AbortController | null = null;
  // What is being written, for learning from it when the cursor leaves its line.
  private line: { start: number; text: string; had: ReadonlySet<string>; typed: boolean; writer: Writer; prev: string } | null = null;
  private learnt: string[] = [];
  constructor(public view: EditorView, private options: Options) { this.el.className = 'pt-ghost'; this.el.setAttribute('aria-hidden', 'true'); }

  private writer() { return this.view.editable ? this.options.writer() : null; }
  private context(state: EditorState, w: Writer): Writer {
    const { $from } = state.selection, up = $from.depth > 0 ? state.doc.resolve($from.before()).nodeBefore : null;
    const prev = up?.isTextblock ? up.textContent.slice(-300) : w.ctx.prev;
    return { ...w, ctx: { ...w.ctx, kind: $from.parent.type.name === 'heading' ? 'heading' : w.ctx.kind, prev } };
  }

  /** What stands after the cursor for this state of the text. Called on every key: nothing here looks at the page. */
  draw(state: EditorState): DecorationSet | null {
    if (state === this.seen) return this.set;
    this.seen = state;
    const live = this.live, at = KEY.getState(state) === 'on' && !this.view.composing && this.view.hasFocus() ? place(state) : null;
    if (!at) { this.asking?.abort(); this.stopThinking(); this.live = null; return (this.set = null); }
    this.live = null;
    if (live && at.before.startsWith(live.before)) {
      const left = rest(live.text, live.before, at.before);
      if (left) this.live = { ...live, before: at.before, text: left };
      else became(live.brain, live.offer, left === '' ? 'typed' : 'not');
    }
    if (!this.live || live?.before !== at.before) this.thinking ??= afterDrawn(() => { this.thinking = null; this.think(); });
    if (this.live) showIn(this.el, this.live.text, showsKey(this.live.brain));
    else {
      this.asking?.abort();
      // Its place stays, empty, for the next one: taking it out and in again makes the browser look the whole page over.
      if (!this.set || !this.el.isConnected) return (this.set = null);
      this.el.dataset.none = '';
    }
    return (this.set = DecorationSet.create(state.doc, [Decoration.widget(at.pos, () => this.el, { side: 1, key: 'predict', marks: state.storedMarks ?? state.selection.$from.marks(), ignoreSelection: true })]));
  }
  private stopThinking() { this.thinking?.(); this.thinking = null; window.clearTimeout(this.pause); }
  /** What to say next, once the letter is there to see. */
  private think(paused = false) {
    const { view, cut } = this;
    window.clearTimeout(this.pause);
    if (view.isDestroyed || view.composing || !view.hasFocus()) return;
    const { state } = view, at = KEY.getState(state) === 'on' ? place(state) : null, w = at && this.writer(), brain = w && brainFor(w.uid), live = this.live;
    if (!at) return;
    if (!w || !brain) { if (live) { this.hide(); } return; }
    const here = this.context(state, w);
    if (w.names) brain.p.setNames(w.names);
    const offer = brain.p.offer(at.before, here.ctx);
    if (offer && cut && !paused && !/\s$/.test(at.before) && rest(cut.whole, cut.before, at.before) === offer.text) { this.pause = window.setTimeout(() => this.think(true), 300); return; }
    // Typing along with a suggestion only shortens it, unless there is now more to say.
    if (offer && (!live || (offer.text.length > live.text.length && offer.text.startsWith(live.text)))) return this.say({ offer, before: at.before, text: offer.text, brain });
    if (!live) this.ask(at.before, here);
  }
  private say(live: Live) {
    this.asking?.abort();
    this.live = live; this.fresh = true; this.seen = this.cut = null;
    this.view.updateState(this.view.state);
  }
  private ask(before: string, w: Writer) {
    this.asking?.abort();
    const elsewhere = this.options.elsewhere ?? elsewhereFor(w.uid);
    if (!elsewhere || !/\s$/.test(before)) return;
    const stop = (this.asking = new AbortController());
    void elsewhere(before, w, stop.signal).then((text) => { if (text && !stop.signal.aborted && !this.view.isDestroyed) this.late(before, text); }, () => {});
  }
  private late(before: string, text: string) {
    const at = place(this.view.state), w = this.writer(), brain = w && brainFor(w.uid);
    if (!at || at.before !== before || !brain || this.live || !this.view.hasFocus()) return;
    this.say({ offer: { text, sure: 1, key: '' }, before, text, brain });
  }

  /** After the page is drawn: cut to the room there is on the line, and say it. */
  update(prev?: EditorState) {
    const { state } = this.view, live = this.live;
    if (live && this.fresh && this.set && this.el.isConnected) {
      this.fresh = false;
      const block = this.view.nodeDOM(state.selection.$from.before()) as HTMLElement | null, text = block instanceof HTMLElement ? fitTo(this.el, live.text, edgeOf(block)) : '';
      if (text !== live.text) { this.cut = { before: live.before, whole: live.text }; if (text) this.live = { ...live, text }; else { this.live = null; this.el.dataset.none = ''; } }
    }
    if (this.live) announce(this.live); else if (!this.live && this.put) announce(null);
    this.put = !!this.live;
    if (prev && prev.doc === state.doc && prev.selection.eq(state.selection)) return;
    this.follow(state);
  }
  hide() { this.stopThinking(); this.live = null; this.el.dataset.none = ''; this.asking?.abort(); announce(null); this.put = false; }

  keydown(e: KeyboardEvent): boolean {
    this.took = false;
    // Tab straight after a letter: what it takes is worked out now.
    if (this.thinking && (e.key === 'Tab' || e.key === 'Escape') && !e.isComposing && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { this.stopThinking(); this.think(); }
    if (!this.live || e.isComposing || this.view.composing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
    const w = this.writer(), brain = w && brainFor(w.uid);
    if (!brain) return false;
    if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); this.took = true; const { offer, text } = this.live; this.take(text); became(brain, { ...offer, text }, 'took'); usedKey(brain); return true; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); became(brain, this.live.offer, 'escape'); this.hide(); return true; }
    return false;
  }
  // The field must not think Tab has just brought somebody here.
  keyup(e: KeyboardEvent): boolean { if (e.key !== 'Tab' || !this.took) return false; this.took = false; e.stopPropagation(); return true; }
  private take(text: string) {
    const { state } = this.view, at = state.selection.from, undo = yUndoPluginKey.getState(state)?.undoManager as { stopCapturing: () => void } | undefined;
    const marks = state.storedMarks ?? state.selection.$from.marks();
    this.hide();
    undo?.stopCapturing();
    // One step of its own for Undo, apart from what was typed before and after.
    this.view.dispatch(closeHistory(state.tr.replaceWith(at, at, state.schema.text(text, marks))).setMeta(KEY, 'off').scrollIntoView());
    this.view.dispatch(closeHistory(this.view.state.tr));
    undo?.stopCapturing();
    easeWordsIn(this.view, at, at + text.length);
  }

  // ------------------------------------------------------------------ learning
  private follow(state: EditorState) {
    const { $from } = state.selection, start = $from.parent.isTextblock ? $from.start() : -1, on = KEY.getState(state) === 'on', line = this.line;
    const text = start < 0 ? '' : $from.parent.textBetween(0, $from.parent.content.size, undefined, (n) => (n.type.name === 'hardBreak' ? '\n' : '\uFFFC'));
    if (line && (line.start === start || (text && line.text && (text.startsWith(line.text) || line.text.startsWith(text))))) { line.start = start; line.text = text; line.typed ||= on; return; }
    // Learnt when the new line is on the screen.
    this.finish(true);
    if (start < 0 || !this.view.hasFocus()) return;
    for (let d = 0; d <= $from.depth; d++) if (!PLAIN.has($from.node(d).type.name)) return;
    const w = this.writer(), brain = w && brainFor(w.uid);
    if (!w || !brain) return;
    const now = this.context(state, w);
    this.line = { start, text, had: brain.p.labels(on ? '' : text), typed: on, writer: now, prev: now.ctx.prev ?? '' };
  }
  /** The cursor leaves this line: what is new in it is learnt. */
  finish(soon = false) {
    const line = this.line; this.line = null;
    if (line?.typed && line.text.trim()) { if (soon) afterDrawn(() => this.learn(line)); else this.learn(line); }
  }
  private learn(line: NonNullable<Ghost['line']>) {
    const brain = brainFor(line.writer.uid);
    if (!brain) return;
    const { kind } = line.writer.ctx, here = brain.p.labels(line.text);
    // Half a sentence learnt before, and now the whole of it: the half goes.
    for (const was of this.learnt.splice(0)) {
      const [name] = brain.p.labels(was), start = name?.split(' ').slice(0, 2).join(' ');
      if (name && !here.has(name) && [...here].some((x) => !line.had.has(x) && x.startsWith(start))) brain.unlearn(was, kind); else this.learnt.push(was);
    }
    this.learnt.push(...brain.p.newIn(line.text, line.had));
    this.learnt.splice(0, this.learnt.length - 6);
    brain.learn(line.text, { ...line.writer.ctx, prev: line.prev }, line.had);
  }
  wake() { const w = this.writer(); if (w) wake(w.uid); }
  destroy() { this.finish(); this.hide(); }
}
export const Predict = Extension.create<Options>({
  name: 'predict',
  // Before the tables, lists and tab stops: with nothing showing, they have Tab as always.
  priority: 1200,
  addOptions: () => ({ writer: () => null }),
  addProseMirrorPlugins() {
    let ghost: Ghost | null = null;
    const { options } = this;
    return [new Plugin<'off' | 'on'>({
      key: KEY,
      state: { init: () => 'off', apply: next },
      view(view) {
        const g = (ghost = new Ghost(view, options));
        if (view.hasFocus()) g.wake();
        return { update: (_v, prev) => g.update(prev), destroy: () => { g.destroy(); if (ghost === g) ghost = null; } };
      },
      props: {
        decorations: (state) => ghost?.draw(state),
        handleDOMEvents: {
          focus: () => { ghost?.wake(); return false; },
          blur: () => { ghost?.finish(); ghost?.hide(); return false; },
          compositionstart: () => { ghost?.hide(); return false; },
          mousedown: () => { ghost?.hide(); return false; },
          keydown: (_v, e) => ghost?.keydown(e) ?? false,
          keyup: (_v, e) => ghost?.keyup(e) ?? false,
        },
      },
    })];
  },
});
