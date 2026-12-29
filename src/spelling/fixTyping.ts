import type { Editor } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';
import { closeHistory } from '@tiptap/pm/history';
import { correctionsNow } from '../collab/writing/settings';
import { sureFix, type FixAsk, type FixFound } from './fixEngine';
import { ENDS, wordBefore, type WordAt } from './fixText';
import { isKept, isName, keepWord, plainWord } from './keptWords';

// Puts a typo right as the word is finished. The search is done in a worker while the word is being typed (fixWorker.ts),
// so when Space comes the answer is there and nothing waits. What was typed goes in first and the fix is a step of its
// own: Backspace straight after, or undo, puts back exactly what was typed. Loaded when somebody goes to write.

export type FixHost = {
  /** The English to use in this field, or null where nothing is fixed. */
  english: (el: HTMLElement) => string | null;
};
type Field = HTMLInputElement | HTMLTextAreaElement;
/** The writing round the cursor, the same way for a box and for a document. */
type Spot = {
  el: HTMLElement;
  /** The line or paragraph up to the cursor. */
  text: string;
  /** Puts words in place of those from..to of `text`; the cursor stays where it was among the words. */
  put: (from: number, to: number, words: string) => boolean;
  /** Where the words are on the screen. */
  range: (from: number, to: number) => Range | null;
  leaveI: boolean;
  own: boolean;
};
type Done = { el: HTMLElement; /** Back from the cursor to the start of the fixed words, and what is there. */ back: number; tail: string; was: string; now: string; box?: HTMLElement; range?: Range; at: number; fresh: boolean; timer: number };

const plain = (el: HTMLElement): el is Field => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
const MARKS = new Set(['code', 'ipa', 'stress', 'strike', 'suggestDel', 'link', 'sentenceStress', 'sstress', 'intonation', 'inton', 'speechSound', 'speechLink', 'plink', 'lessonLink', 'subst', 'phonemes']);
const SHOWN = 6000, LATE = 350, LATE_SAME = 700;
const viewOf = (el: HTMLElement): EditorView | null => { const ed = (el as HTMLElement & { editor?: Editor }).editor; return ed && !ed.isDestroyed && ed.isEditable ? ed.view : null; };
/** The shared document's own undo, where there is one. */
const sharedUndo = (view: EditorView) => (view.state.plugins.find((p) => (p as unknown as { key: string }).key.startsWith('y-undo'))?.getState(view.state) as { undoManager?: { stopCapturing: () => void } } | undefined)?.undoManager;
const plugged = (view: EditorView, key: string) => view.state.plugins.some((p) => (p as unknown as { key: string }).key.startsWith(key + '$'));

function docSpot(el: HTMLElement, view: EditorView): Spot | null {
  const { $from, empty } = view.state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const line = $from.parent.textBetween(0, $from.parentOffset, undefined, (n) => (n.type.name === 'hardBreak' ? '\n' : '\uFFFC'));
  if (line.length !== $from.parentOffset) return null; // something wider than one place stands in the line
  const start = $from.start(), shared = plugged(view, 'autoCorrect');
  return {
    el, text: line, leaveI: shared, own: shared,
    put(from, to, words) {
      const { state } = view, a = start + from, b = start + to, marks = state.doc.nodeAt(a)?.marks ?? [];
      let same = true;
      // A word with two looks, or a learner's mistake kept as written, or half of it a colleague's suggestion: left alone.
      state.doc.nodesBetween(a, b, (n) => { if (n.isInline && (!n.isText || n.marks.length !== marks.length || !n.marks.every((m, i) => m.eq(marks[i])))) same = false; });
      if (!same || marks.some((m) => MARKS.has(m.type.name) || !!m.attrs.asWritten)) return false;
      const undo = sharedUndo(view);
      undo?.stopCapturing();
      const tr = state.tr;
      if (words) tr.replaceWith(a, b, state.schema.text(words, marks)); else tr.delete(a, b);
      view.dispatch(closeHistory(tr));
      // What is typed next is a step of its own too. That can wait until the key is done with.
      if (!undo) window.setTimeout(() => { if (!view.isDestroyed && !view.composing) view.dispatch(closeHistory(view.state.tr)); }, 0);
      undo?.stopCapturing();
      return true;
    },
    range(from, to) {
      try {
        const r = document.createRange(), a = view.domAtPos(start + from, 1), b = view.domAtPos(start + to, -1);
        r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset);
        return r;
      } catch { return null; }
    },
  };
}
function boxSpot(el: Field): Spot | null {
  const at = el.selectionStart;
  if (at === null || at !== el.selectionEnd) return null;
  const start = Math.max(0, at - 600);
  return {
    el, text: el.value.slice(start, at), leaveI: false, own: false,
    put(from, to, words) {
      const a = start + from, b = start + to, caret = el.selectionStart ?? at, much = words.length - (b - a);
      if (el.maxLength > 0 && el.value.length + much > el.maxLength) return false;
      const want = el.value.slice(0, a) + words + el.value.slice(b);
      el.setSelectionRange(a, b);
      if (!document.execCommand(words ? 'insertText' : 'delete', false, words) || el.value !== want) {
        el.setRangeText(words, a, a + el.value.length - (want.length - words.length), 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
      }
      const c = caret >= b ? caret + much : caret;
      el.setSelectionRange(c, c);
      return el.value === want;
    },
    range: () => null,
  };
}
const spotOf = (el: HTMLElement): Spot | null => { if (plain(el)) return boxSpot(el); const v = viewOf(el); return v ? docSpot(el, v) : null; };
const wholeText = (el: HTMLElement) => (plain(el) ? el.value : viewOf(el)?.state.doc.textContent ?? '');

/** Where words in a box are on the screen: the box is copied, out of sight, with the words in a mark. */
function boxRect(el: Field, from: number, to: number): DOMRect | null {
  const css = getComputedStyle(el), copy = document.createElement('div'), mark = document.createElement('span'), box = el.getBoundingClientRect();
  for (const p of ['boxSizing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontStretch', 'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent', 'textAlign', 'lineHeight', 'tabSize', 'direction'] as const) copy.style[p] = css[p];
  const one = el instanceof HTMLInputElement;
  Object.assign(copy.style, { position: 'fixed', left: '0', top: '0', visibility: 'hidden', overflow: 'hidden', whiteSpace: one ? 'pre' : 'pre-wrap', overflowWrap: one ? 'normal' : 'break-word', width: one ? 'max-content' : `${el.clientWidth + parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth)}px` });
  mark.textContent = el.value.slice(from, to);
  copy.append(el.value.slice(0, from), mark, el.value.slice(to) || ' ');
  document.body.append(copy);
  const m = mark.getBoundingClientRect(), whole = copy.getBoundingClientRect();
  copy.remove();
  const spare = one ? (box.height - whole.height) / 2 : 0;
  const r = new DOMRect(box.left + m.left - el.scrollLeft, box.top + m.top + spare - el.scrollTop, m.width, m.height);
  return r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1 ? null : r;
}

export function startFixing(host: FixHost): () => void {
  let worker: Worker | null = null, broken = false, busy = false, english = '';
  const answers = new Map<string, FixFound | null>(), asked = new Set<string>();
  /** The word as the keys made it, letter by letter. A word the phone changed by itself is not the same any more. */
  let typed: { el: HTMLElement; word: string } | null = null;
  let waiting: { key: string; el: HTMLElement; at: number; end: string; tail: string; keys: number } | null = null, keys = 0;
  let dotted: { el: HTMLElement; was: string; now: string } | null = null;
  let last: Done | null = null, offer: HTMLElement | null = null, voice: HTMLElement | null = null, saying = 0;

  const keyOf = (v: string, a: FixAsk) => `${v}|${a.leaveI ? 1 : 0}|${a.before.join(' ')}|${a.word}`;
  function wake(v: string) {
    if (broken) return null;
    if (!worker) {
      try {
        worker = new Worker(new URL('./fixWorker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<{ found: { key: string; fix: FixFound | null }[] }>) => {
          if (answers.size > 600) { answers.clear(); }
          for (const { key, fix } of e.data.found) { asked.delete(key); answers.set(key, fix); if (waiting?.key === key) late(fix); }
        };
        worker.onerror = () => { worker?.terminate(); worker = null; broken = true; };
      } catch { broken = true; return null; }
    }
    if (english !== v) { english = v; worker.postMessage({ variant: v, asks: [] }); }
    return worker;
  }
  function look(v: string, ask: FixAsk) {
    const all = [ask];
    // The start of a sentence may get its capital from something else before this.
    if (!ask.before.length && ask.leaveI && /^[a-z]/.test(ask.word)) all.push({ ...ask, word: ask.word[0].toUpperCase() + ask.word.slice(1) });
    const asks = all.map((a) => ({ key: keyOf(v, a), ask: { ...a, end: ' ' } })).filter(({ key }) => !answers.has(key) && !asked.has(key));
    if (!asks.length) return;
    asks.forEach(({ key }) => asked.add(key));
    wake(v)?.postMessage({ variant: v, asks });
  }
  /** Whether what was found may be put in: not a word they keep, a name, or one of their own short forms. */
  function may(spot: Spot, w: WordAt, fix: FixFound, end: string): boolean {
    const was = spot.text.slice(fix.join ? w.joinFrom : w.from, w.to);
    if (was === fix.text || isKept(was) || isKept(w.ask.word) || isName(w.ask.word)) return false;
    if (fix.text === 'I' && end !== ' ' && end !== ',') return false;
    if (spot.own && correctionsNow.now.own.some((o) => plainWord(o.from).split(' ').includes(plainWord(w.ask.word)))) return false;
    // A name somewhere else in what they are writing: Zeynep there, zeynep here.
    if (/^[a-z]/.test(w.ask.word)) { const cap = w.ask.word[0].toUpperCase() + w.ask.word.slice(1), all = wholeText(spot.el); if (all.includes(cap) && new RegExp(`[\\p{Ll},;] ${cap}(?![\\p{L}])`, 'u').test(all)) return false; }
    return true;
  }
  /** Puts the fix in. `tail` is what stands between the word and the cursor. */
  function put(spot: Spot, w: WordAt, fix: FixFound, tail: string, undoable: boolean) {
    const from = fix.join ? w.joinFrom : w.from, was = spot.text.slice(from, w.to);
    // As the word looks now: a capital it was given, and the apostrophes used round it.
    busy = true;
    let ok = false;
    try { ok = spot.put(from, w.to, fix.text); } finally { busy = false; }
    if (!ok) return;
    hide();
    dotted = tail === '.' ? { el: spot.el, was, now: fix.text } : null;
    last = { el: spot.el, back: fix.text.length + tail.length, tail, was, now: fix.text, at: performance.now(), fresh: undoable, timer: window.setTimeout(hide, SHOWN) };
    const mine = last, r = spot.range(from, from + fix.text.length);
    requestAnimationFrame(() => { if (last === mine) show(mine, r, spot); });
    window.clearTimeout(saying);
    saying = window.setTimeout(() => say(`Changed ${was} to ${fix.text}. Press Backspace to put it back.`), 900);
  }
  function finish(el: HTMLElement, spot: Spot, end: string, w: WordAt, v: string) {
    const ask = { ...w.ask, leaveI: spot.leaveI }, key = keyOf(v, ask), fix = answers.get(key);
    if (fix === undefined) {
      const sure = sureFix(ask);
      if (sure) { if (may(spot, w, sure, end)) put(spot, w, sure, end, true); return; }
      look(v, ask); waiting = { key, el, at: performance.now(), end, tail: end, keys }; return; }
    if (fix && may(spot, w, fix, end)) put(spot, w, fix, end, true);
  }
  /** The answer came after the key. Put in only if nothing has been typed since, or if nothing on the line would move. */
  function late(fix: FixFound | null) {
    const x = waiting; waiting = null;
    if (!fix || !x || !x.el.isConnected || document.activeElement !== x.el && !x.el.contains(document.activeElement)) return;
    const gone = performance.now() - x.at, spot = spotOf(x.el);
    if (!spot || gone > LATE_SAME) return;
    const still = keys === x.keys, cut = still ? spot.text.length - x.tail.length : lastPlace(spot.text, x);
    if (cut < 0 || spot.text.slice(cut, cut + x.tail.length) !== x.tail) return;
    const w = wordBefore(spot.text.slice(0, cut));
    if (!w || !x.key.endsWith('|' + w.ask.word) || !may(spot, w, fix, x.end)) return;
    const was = spot.text.slice(fix.join ? w.joinFrom : w.from, w.to);
    if (still ? gone <= LATE : was.length === fix.text.length && !fix.join) put(spot, w, fix, spot.text.slice(cut), still);
  }
  const lastPlace = (text: string, x: { key: string; tail: string }) => { const word = x.key.slice(x.key.lastIndexOf('|') + 1), at = text.lastIndexOf(word + x.tail); return at < 0 ? -1 : at + word.length; };

  // ---------------------------------------------------------------- shown, said, taken back
  function hide() {
    if (last) { window.clearTimeout(last.timer); last.box?.remove(); }
    last = null; offer?.remove(); offer = null;
    (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights?.delete('elt-fixed');
  }
  function show(d: Done, r: Range | null, spot: Spot) {
    const reg = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights, H = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (r) { d.range = r; if (reg && H) { reg.set('elt-fixed', new H(r)); return; } }
    const rect = r ? r.getBoundingClientRect() : rectOf(d);
    if (!rect || !rect.width) return;
    const box = document.createElement('div');
    box.className = 'typo-mark'; box.dataset.spellingUi = 'true'; box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    (spot.el.closest('dialog') ?? document.body).append(box);
    d.box = box;
  }
  function rectOf(d: Done): DOMRect | null {
    if (d.range) return d.range.getBoundingClientRect();
    if (!plain(d.el)) return null;
    const at = d.el.value.lastIndexOf(d.now + d.tail);
    return at < 0 ? null : boxRect(d.el, at, at + d.now.length);
  }
  function say(text: string) {
    if (!voice?.isConnected) { voice = document.createElement('div'); voice.className = 'sr-only'; voice.setAttribute('role', 'status'); voice.dataset.typos = 'said'; document.body.append(voice); }
    voice.textContent = text;
  }
  /** Puts back what was typed, and keeps the word as it is from now on. */
  function takeBack(d: Done): boolean {
    const spot = spotOf(d.el);
    if (!spot) return false;
    const end = spot.text.length, from = d.fresh ? end - d.back : spot.text.lastIndexOf(d.now);
    if (from < 0 || spot.text.slice(from, from + d.now.length) !== d.now) return false;
    busy = true;
    let ok = false;
    try { ok = spot.put(from, from + d.now.length, d.was); } finally { busy = false; }
    if (ok) { keepWord(d.was); hide(); window.clearTimeout(saying); say(`Put back ${d.was}.`); typed = null; }
    return ok;
  }
  const straightAfter = (d: Done) => { const s = d.fresh ? spotOf(d.el) : null; return !!s && s.text.endsWith(d.now + d.tail); };

  // ---------------------------------------------------------------- the keys
  const fieldOf = (t: EventTarget | null): HTMLElement | null => {
    if (!(t instanceof HTMLElement) || t.closest('[data-spelling-ui]')) return null;
    if (plain(t)) return t.readOnly || t.disabled ? null : t;
    return t.closest<HTMLElement>('[contenteditable="true"]');
  };
  const input = (ev: Event) => {
    if (busy) return;
    keys++;
    const e = ev as InputEvent, el = fieldOf(e.target);
    if (last) { if (last.el !== el || !last.box) last.fresh = false; else { last.fresh = false; last.box.remove(); last.box = undefined; } offer?.remove(); offer = null; }
    const v = el && host.english(el);
    if (!el || !v) { typed = null; return; }
    if (plain(el)) return step(el, e, v);
    // The document takes the letter in first, then its own corrections (quotes, a capital), then this.
    queueMicrotask(() => queueMicrotask(() => { if (el.isConnected) step(el, e, v); }));
  };
  function step(el: HTMLElement, e: InputEvent, v: string) {
    const spot = spotOf(el);
    if (!spot) { typed = null; return; }
    const kind = e.inputType, c = spot.text[spot.text.length - 1] ?? '';
    // It was an address all along: teh.com.
    if (dotted?.el === el) { const d = dotted; dotted = null; if (/[a-z\d]/.test(c) && spot.text.endsWith(d.now + '.' + c)) { const to = spot.text.length - 2; busy = true; try { spot.put(to - d.now.length, to, d.was); } finally { busy = false; } hide(); window.clearTimeout(saying); return; } }
    if (!/^(?:insertText|insertCompositionText|deleteContentBackward|insertLineBreak|insertParagraph)$/.test(kind)) { typed = null; return; }
    // An apostrophe in a word, unless it closes something in quotes.
    if (/['’]/.test(c) && typed?.el === el && kind !== 'deleteContentBackward' && !/[“‘][^”]*$/.test(spot.text)) { typed.word += "'"; return; }
    if (!ENDS.test(c)) {
      const w = wordBefore(spot.text), now = w?.ask.word ?? '', was = typed?.el === el ? typed.word : '';
      if (!w) { typed = null; return; }
      const grew = plainWord(now).slice(0, -1) === plainWord(was) || now.length === 1, cut = kind === 'deleteContentBackward';
      // Several letters at once: put in by the phone, or by a word they chose. It is theirs.
      if (!grew && !cut && plainWord(now) !== plainWord(was) && !(e.isComposing && plainWord(now).startsWith(plainWord(was)) && was)) { typed = null; return; }
      typed = { el, word: now };
      if (now.length > 1 || now === 'i') look(v, { ...w.ask, leaveI: spot.leaveI });
      return;
    }
    const mine = typed; typed = null;
    if (e.isComposing || kind === 'deleteContentBackward' || !mine || mine.el !== el) return;
    const w = wordBefore(spot.text.slice(0, -1));
    // The device has already changed it: nothing is fixed twice.
    if (!w || plainWord(w.ask.word) !== plainWord(mine.word)) return;
    finish(el, spot, c, w, v);
  }
  const keydown = (e: KeyboardEvent) => {
    const el = fieldOf(e.target);
    if (!el || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && offer) { e.preventDefault(); e.stopPropagation(); offer.remove(); offer = null; return; }
    if (last?.el === el && last.fresh) {
      const bare = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey, undo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z';
      if ((e.key === 'Backspace' && bare || undo) && straightAfter(last)) {
        // The document's own undo takes the fix back as one step.
        if (undo && !plain(el)) { keepWord(last.was); hide(); return; }
        const d = last;
        if (undo && plain(el) && document.execCommand('undo') && spotOf(el)?.text.includes(d.was)) {
          const at = el.value.lastIndexOf(d.was + d.tail); if (at >= 0) { const c = at + d.was.length + d.tail.length; el.setSelectionRange(c, c); }
          e.preventDefault(); e.stopPropagation(); keepWord(d.was); hide(); return;
        }
        if (takeBack(d)) { e.preventDefault(); e.stopPropagation(); return; }
      }
    }
    if (e.key !== 'Enter' || e.altKey) return;
    const mine = typed, v = host.english(el);
    if (!v || mine?.el !== el || document.querySelector('.slash-float, .mention-menu, .mention-sug')) return;
    const spot = spotOf(el), w = spot && wordBefore(spot.text);
    if (!spot || !w || plainWord(w.ask.word) !== plainWord(mine.word)) return;
    typed = null;
    const ask = { ...w.ask, leaveI: spot.leaveI }, fix = answers.get(keyOf(v, ask)) ?? sureFix(ask);
    if (!fix || !may(spot, w, fix, ' ')) return;
    put(spot, w, fix, '', true);
    // After the new line, Backspace joins the lines as always; the first one still puts the word back.
    const d = last;
    if (d && plain(el)) window.setTimeout(() => { if (last === d && el.isConnected && el.value.slice(0, el.selectionStart ?? 0).endsWith(d.now + '\n')) { d.tail = '\n'; d.back = d.now.length + 1; d.fresh = true; } }, 0);
  };
  // A tap on the marked word offers what was typed.
  const click = (e: MouseEvent) => {
    if (offer?.contains(e.target as Node)) return;
    offer?.remove(); offer = null;
    const d = last, el = fieldOf(e.target);
    if (!d || el !== d.el) return;
    const r = rectOf(d);
    if (!r || e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top - 6 || e.clientY > r.bottom + 6) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'typo-offer'; b.dataset.spellingUi = 'true'; b.textContent = `Put back “${d.was}”`;
    b.addEventListener('pointerdown', (x) => x.preventDefault()); b.addEventListener('mousedown', (x) => x.preventDefault());
    b.addEventListener('click', () => { const spot = spotOf(d.el); if (!spot || !putBackAnywhere(d)) hide(); });
    window.clearTimeout(d.timer);
    (el.closest('dialog') ?? document.body).append(b);
    const w = b.offsetWidth, h = b.offsetHeight, room = window.visualViewport?.height ?? window.innerHeight, under = r.bottom + 8 + h < room;
    Object.assign(b.style, { left: `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`, top: `${under ? r.bottom + 8 : r.top - h - 8}px` });
    offer = b;
  };
  /** From the button: the cursor may be inside the word by now. */
  function putBackAnywhere(d: Done): boolean {
    busy = true;
    try {
      if (plain(d.el)) {
        const at = d.el.value.lastIndexOf(d.now + d.tail), c = d.el.selectionStart ?? 0;
        if (at < 0) return false;
        d.el.setSelectionRange(at + d.now.length, at + d.now.length);
        const s = boxSpot(d.el); if (!s?.put(s.text.length - d.now.length, s.text.length, d.was)) return false;
        const e = c >= at + d.now.length ? c + d.was.length - d.now.length : at + d.was.length; d.el.setSelectionRange(e, e);
      } else {
        const view = viewOf(d.el), r = d.range;
        if (!view || !r || r.toString() !== d.now) return false;
        const from = view.posAtDOM(r.startContainer, r.startOffset), $a = view.state.doc.resolve(from), base = $a.start(), s = docSpot(d.el, view);
        if (!s || view.state.selection.$from.start() !== base || !s.put(from - base, from - base + d.now.length, d.was)) return false;
      }
    } finally { busy = false; }
    keepWord(d.was); hide(); say(`Put back ${d.was}.`); typed = null;
    return true;
  }
  const focus = (e: FocusEvent) => { typed = null; const el = fieldOf(e.target), v = el && host.english(el); if (v) wake(v); };
  const blur = () => { typed = null; if (last?.box || offer) hide(); };
  const moved = (e: Event) => { if (!last || e.target instanceof Node && !e.target.contains(last.el)) return; if (last.box) { last.box.remove(); last.box = undefined; } offer?.remove(); offer = null; };
  const opts = { capture: true } as const;
  document.addEventListener('input', input, opts); document.addEventListener('keydown', keydown, opts); document.addEventListener('click', click, opts);
  document.addEventListener('focusin', focus); document.addEventListener('focusout', blur); window.addEventListener('scroll', moved, opts); window.addEventListener('resize', moved);
  const now = fieldOf(document.activeElement), v = now && host.english(now); if (v) wake(v);
  return () => {
    hide(); worker?.terminate(); voice?.remove(); window.clearTimeout(saying);
    document.removeEventListener('input', input, opts); document.removeEventListener('keydown', keydown, opts); document.removeEventListener('click', click, opts);
    document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur); window.removeEventListener('scroll', moved, opts); window.removeEventListener('resize', moved);
  };
}
