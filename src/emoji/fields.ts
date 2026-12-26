import { composing } from '../lib/keys';
import { inWords } from '../../functions/emoji/teaching.js';
import { startCopy } from './copy';
import { leave, look, placeOf, typed, type Place } from './ask';
import { loadHave } from './pictures';

// Plain boxes of several lines (comments, notes, replies). A box like that can't show a picture, so an emoji in it is
// the device's own until the words are shown on the page (one of our own is its words, and stays so); typing one is the same as in rich text. One-line boxes
// (titles, names, answers, search) are left as they are. A box that holds something other than ordinary words says
// data-emoji="off", for itself or for all inside it.

const places = new WeakMap<HTMLTextAreaElement, Place>();
let replaced = ''; // what the last emoji took the place of
const boxOf = (t: EventTarget | null) => (t instanceof HTMLTextAreaElement && !t.readOnly && !t.disabled && !t.closest('[data-emoji="off"]') ? t : null);
function placeIn(box: HTMLTextAreaElement): Place {
  const line = () => box.value.lastIndexOf('\n', box.selectionStart - 1) + 1;
  let place = places.get(box);
  if (!place) places.set(box, place = {
    field: box,
    before: () => (box.selectionStart === box.selectionEnd ? box.value.slice(line(), box.selectionStart) : null),
    at: (n) => spot(box, line() + n),
    put: (from, to, emoji) => {
      const text = inWords(emoji);
      const s = line(), caret = box.selectionStart + text.length - (to - from);
      box.focus();
      box.setSelectionRange(s + from, s + to);
      replaced = box.value.slice(s + from, s + to);
      // As if it were typed: the box's own Undo gives back what was there, and the page hears of it.
      if (!document.execCommand('insertText', false, text)) { box.setRangeText(text, s + from, s + to, 'end'); box.dispatchEvent(new InputEvent('input', { bubbles: true })); }
      box.setSelectionRange(caret, caret);
    },
  });
  return place;
}
const SAME = ['boxSizing', 'width', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textAlign', 'textTransform', 'tabSize', 'direction'] as const;
/** Where a letter of a plain box is on the screen: the same words are laid out out of sight, and measured there. */
function spot(box: HTMLTextAreaElement, n: number) {
  const look = getComputedStyle(box), copy = document.createElement('div'), mark = document.createElement('span'), r = box.getBoundingClientRect();
  for (const k of SAME) copy.style[k] = look[k];
  Object.assign(copy.style, { position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
  mark.textContent = box.value.slice(n, n + 1) || '.';
  copy.append(box.value.slice(0, n), mark, box.value.slice(n + 1));
  document.body.append(copy);
  const at = { left: r.left + mark.offsetLeft - box.scrollLeft, top: Math.max(r.top, r.top + mark.offsetTop - box.scrollTop) }, tall = mark.offsetHeight;
  copy.remove();
  return { ...at, bottom: Math.min(r.bottom, at.top + tall) };
}

let started = false;
/** Once for the page (main.tsx). */
export function startEmoji() {
  if (started) return;
  started = true;
  startCopy();
  document.addEventListener('input', (e) => {
    const box = boxOf(e.target), how = (e as InputEvent).inputType;
    if (!box) return;
    if (/^insert(Text|Composition)/.test(how)) return typed(placeIn(box));
    // Undo gives the :) back, and leaves it selected: the next letter would take its place.
    if (how === 'historyUndo' && replaced && box.value.slice(box.selectionStart, box.selectionEnd) === replaced) box.setSelectionRange(box.selectionEnd, box.selectionEnd);
    look(placeIn(box));
  });
  document.addEventListener('selectionchange', () => { const box = boxOf(document.activeElement); if (box && places.has(box)) look(placeIn(box)); }, true);
  document.addEventListener('focusout', (e) => { const box = boxOf(e.target); if (box) leave(places.get(box)); });
  // A heart typed last (<3), sent or ended with Enter: before a chat box takes the key and sends.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || composing(e)) return;
    const box = boxOf(e.target), place = box ? placeIn(box) : placeOf((e.target as Element | null)?.closest?.('.ProseMirror'));
    if (place && /<3$/.test(place.before() ?? '')) typed(place, true);
  }, true);
  // Print and PDFs need to know which pictures there are; nothing on screen waits for this.
  const later = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 3000));
  later(() => void loadHave());
}
