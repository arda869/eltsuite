import type { Emoji } from './data';
import { emojiBook, inMyTone, offered, usedEmoji } from './book';
import { closedName, nameBefore, smileyBefore } from './parse';

// Typing a colon, wherever words are written. A place to write (rich text: EmojiText.ts; a plain box: fields.ts) says
// what stands before its caret and how to change it; this decides what that means and opens the one list (EmojiMenu.tsx).
export type Place = {
  /** The text before the caret on its line, or null where nothing is turned into emoji. */
  before: () => string | null;
  /** Puts `text` in place of what is from..to in that text, as one step for Undo. */
  put: (from: number, to: number, text: string) => void;
  /** Where the sign at that place is on the screen. */
  at: (n: number) => { left: number; top: number; bottom: number };
  /** The element that has the focus. */
  field: HTMLElement;
};
/** Each editor's place, by its element; also for keys that a page takes before its editor does (fields.ts). */
export const PLACES = new WeakMap<Element, Place>();
export const placeOf = (el: Element | null | undefined) => (el ? PLACES.get(el) : undefined);
export type Asking = { place: Place; from: number; name: string };
let now: Asking | null = null, shut: { place: Place; from: number } | null = null, mounted = false;
const hear = new Set<() => void>();
export const asking = () => now;
export const onAsking = (f: () => void) => { hear.add(f); return () => void hear.delete(f); };
function set(next: Asking | null) {
  if (next === now) return;
  now = next;
  if (now && !mounted) { mounted = true; void import('./EmojiMenu').then((m) => m.mountEmojiMenu(), () => { mounted = false; }); }
  hear.forEach((f) => f());
}
/** After typing: a finished :) or :name:, or a name being typed. */
export function typed(place: Place, enter = false) {
  const before = place.before();
  if (before === null) return leave(place);
  const smiley = smileyBefore(before, enter);
  if (smiley) { leave(place); place.put(smiley.from, smiley.to, smiley.emoji); return; }
  if (enter) return;
  const closed = closedName(before);
  if (closed) {
    leave(place);
    void emojiBook().then(({ book, byName }) => {
      const e = byName(book, closed.name);
      if (e && offered(e) && place.before() === before) choose(place, closed.from, before.length, e);
    }).catch(() => {});
    return;
  }
  look(place, before, true);
}
/** After anything else that moves the caret: the list follows it or closes, and never opens. */
export function look(place: Place, before = place.before(), opens = false) {
  // The list is in this page: a window of its own has none, and there a name ends with its second colon.
  const name = before === null || place.field.ownerDocument !== document ? null : nameBefore(before);
  if (!name) { if (shut?.place === place) shut = null; return leave(place); }
  if ((!opens && now?.place !== place) || (shut?.place === place && shut.from === name.from)) return;
  if (now?.place === place && now.from === name.from && now.name === name.name) return;
  set({ place, ...name });
}
export function leave(place?: Place) { if (now && (!place || now.place === place)) set(null); }
/** Closed with Escape: it stays closed for this colon. */
export function dismiss() { if (now) { shut = { place: now.place, from: now.from }; set(null); } }
export function pick(e: Emoji) { if (now) { const { place, from, name } = now; set(null); choose(place, from, from + name.length + 1, e); } }
function choose(place: Place, from: number, to: number, e: Emoji) { usedEmoji(e.char); place.put(from, to, inMyTone(e)); }
