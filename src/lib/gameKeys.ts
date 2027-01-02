// The keys every game answers to, said once, so the same key does the same thing in all of them:
//   1 to 9            one of the answers that are showing, in the order they stand
//   A, B, C, D…       the same answers, where letters aren't typed and don't steer
//   the arrow keys    go from one thing to the next, or steer; Enter or Space presses what the keyboard is on
// Nothing here listens to the page: a game hears only the keys pressed while the keyboard is in it, so two games on one page never both answer.

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import './gameKeys.css';
import { keyed } from '../minigames/together';

type Press = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null };
/** Nothing to do with a game: a shortcut of the browser, or somebody is typing. */
export const notForGame = (e: Press) => e.ctrlKey || e.metaKey || e.altKey || !!(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable=true], [role=combobox], [role=listbox], [role=slider]');
/** Which of the answers this key means, from 0, or -1. */
export const choiceOf = (key: string, letters: boolean) => (/^[1-9]$/.test(key) ? Number(key) - 1 : letters && /^[a-z]$/i.test(key) ? key.toLowerCase().charCodeAt(0) - 97 : -1);
// What the keys do is said once a key has been pressed in this visit: most learners tap, and a long line about keys is in their way.
let pressed = false;
export function useKeyPressed(): boolean {
  const [on, setOn] = useState(pressed);
  useEffect(() => {
    if (on) return;
    const key = (e: globalThis.KeyboardEvent) => { if (!notForGame(e) && !/^(Shift|Control|Alt|Meta|AltGraph|Unidentified)$/.test(e.key)) { pressed = true; setOn(true); } };
    window.addEventListener('keydown', key, { capture: true, passive: true });
    return () => window.removeEventListener('keydown', key, true);
  }, [on]);
  return on;
}
/** Enter and Space press the button the keyboard is on, as anywhere else. */
export const pressesIt = (e: Press) => (e.key === 'Enter' || e.key === ' ') && !!(e.target as Element | null)?.closest?.('button, a, summary, [role=button]');

export type Way = 'up' | 'down' | 'left' | 'right';
export const ARROWS: Record<string, Way | undefined> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
export const WASD: Record<string, Way | undefined> = { w: 'up', s: 'down', a: 'left', d: 'right' };
/** Where an arrow goes from here: the nearest that way, and where there is none, the next one round. */
export function stepTo<T extends Element>(all: T[], from: Element | null, way: Way): T | undefined {
  const on = way === 'right' || way === 'down' ? 1 : -1, at = from ? all.indexOf(from as T) : -1;
  if (at < 0) return on > 0 ? all[0] : all[all.length - 1];
  const middle = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, a = middle(all[at]), across = way === 'left' || way === 'right';
  let best: T | undefined, near = Infinity;
  for (const e of all) {
    if (e === all[at]) continue;
    const b = middle(e), along = (across ? b.x - a.x : b.y - a.y) * on, aside = Math.abs(across ? b.y - a.y : b.x - a.x);
    // Only what is truly that way, not a little lower on the same line.
    if (along < (across ? Math.min(a.w, b.w) : Math.min(a.h, b.h)) * 0.4 || aside > along * 2.5) continue;
    if (along + aside * 2 < near) { near = along + aside * 2; best = e; }
  }
  return best ?? all[(at + on + all.length) % all.length];
}

// ---------------------------------------------------------------- the games made of ordinary buttons
// [data-keys]: a set of answers, which 1 to 9 choose (and A, B, C… unless it says data-keys="numbers"). aria-keyshortcuts on
// a button: the key that presses it from anywhere in the game ("S", "Space"). data-next: the button that goes on once an answer is chosen. The arrows go between all there is to press.
const usable = (e: HTMLElement) => !e.matches(':disabled, [aria-disabled=true]') && e.getClientRects().length > 0;
const PRESSABLE = 'button, [role=button][tabindex="0"], [data-lift][tabindex="0"]';
const chosen = (e: Element) => e.matches('[aria-pressed=true], [aria-checked=true]');
/** Press it as Enter would, and show the others in the copy that it was pressed. */
const pressIt = (e: HTMLElement) => { keyed(e); e.focus(); e.click(); };
const nearestTo = (all: HTMLElement[], r: DOMRect) => all.map((e) => { const b = e.getBoundingClientRect(); return { e, d: Math.hypot(b.left + b.width / 2 - r.left - r.width / 2, b.top + b.height / 2 - r.top - r.height / 2) }; }).sort((a, b) => a.d - b.d)[0]?.e;

/** What a game drawn as a page answers to. `on`: it is being played. `here`: it is on the screen, and its result too. Put the ref and onKeyDown on the game's own element, with
 * tabIndex -1: the keyboard goes there when the button it was on is gone, and back to the button when it can be pressed again. */
export function useGameKeys(root: RefObject<HTMLElement | null>, on: boolean, here = on) {
  const last = useRef<{ el: HTMLElement; at: DOMRect } | null>(null);
  useEffect(() => {
    const el = root.current; if (!el || !here) return;
    let inside = el.contains(document.activeElement), frame = 0;
    const keep = () => {
      frame = 0; const now = document.activeElement, was = last.current?.el;
      if (!inside || (now && now !== document.body && now !== el)) return;
      if (was?.isConnected && usable(was)) was.focus({ preventScroll: true }); else if (now !== el) el.focus({ preventScroll: true });
    };
    // Straight after the page has changed, not with the next picture: on a slow computer that is much later, and the keys pressed until then would be lost.
    const soon = () => { if (inside && !frame) frame = window.setTimeout(keep); };
    const came = (e: FocusEvent) => { inside = true; const t = e.target as HTMLElement; if (t !== el) last.current = { el: t, at: t.getBoundingClientRect() }; };
    const went = (e: FocusEvent) => { if (e.relatedTarget ? !el.contains(e.relatedTarget as Node) : false) inside = false; else soon(); };
    // A press with a mouse or a finger is never followed by a jump of the keyboard.
    const pressed = () => { inside = false; };
    const watch = new MutationObserver(soon); watch.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'tabindex'] });
    el.addEventListener('focusin', came); el.addEventListener('focusout', went); document.addEventListener('pointerdown', pressed, true);
    return () => { window.clearTimeout(frame); watch.disconnect(); el.removeEventListener('focusin', came); el.removeEventListener('focusout', went); document.removeEventListener('pointerdown', pressed, true); };
  }, [root, here]);
  return (e: KeyboardEvent) => {
    const el = e.currentTarget as HTMLElement;
    // Not one of ours: already answered nearer by, somebody types, or it is a window of its own opened from the game.
    if (!on || e.defaultPrevented || notForGame(e) || !el.contains(e.target as Node) || (e.target as Element).closest('[role=menu], [aria-modal=true]')) return;
    const card = el.querySelector<HTMLElement>('[role=dialog]'), scope = card && usable(card) ? card : el;
    const all = [...scope.querySelectorAll<HTMLElement>(PRESSABLE)].filter((x) => usable(x) && !x.closest('.ca-run, [data-keys-none]'));
    const at = document.activeElement as HTMLElement | null, on1 = at && all.includes(at) ? at : null, way = ARROWS[e.key], done = () => { e.preventDefault(); e.stopPropagation(); };
    if (way) {
      const group = on1?.closest('[data-keys]'), next = on1 ? stepTo(group && all.some((x) => x !== on1 && x.closest('[data-keys]') === group && ahead(on1, x, way)) ? all.filter((x) => x.closest('[data-keys]') === group) : all, on1, way) : (last.current && nearestTo(all, last.current.at)) || all.find((x) => x.closest('[data-keys]')) || all[0];
      if (next) { done(); next.focus(); } return;
    }
    if (pressesIt(e)) return;
    // On the game itself Enter is as good as Space: the die that comes back is rolled with either.
    const short = e.key === ' ' || (e.key === 'Enter' && e.target === el) ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : '';
    const own = short && all.find((x) => x.getAttribute('aria-keyshortcuts')?.split(' ').includes(short)); if (own) { done(); pressIt(own); return; }
    if (e.key === ' ' && e.target === el) { done(); return; }
    const groups = [...scope.querySelectorAll<HTMLElement>('[data-keys]')].map((g) => ({ g, all: [...g.querySelectorAll<HTMLElement>('button, [role=button], [role=radio]')].filter((x) => x.closest('[data-keys]') === g && x.getClientRects().length > 0) })).filter((x) => x.all.some(usable));
    if (!groups.length) return;
    // The set the keyboard is in, unless it is answered: then the next one that isn't, so 2, 1, 3 answers three questions.
    const here = groups.findIndex((x) => x.g.contains(at)), open = (x: (typeof groups)[number]) => !x.all.some(chosen), pick = here >= 0 && open(groups[here]) ? groups[here] : groups.slice(here + 1).find(open) ?? groups.find(open) ?? groups[Math.max(0, here)];
    const n = choiceOf(e.key, pick.g.dataset.keys !== 'numbers'), it = n >= 0 ? pick.all[n] : undefined;
    if (!it || !usable(it)) return;
    done(); pressIt(it);
    // What there is to do with the answer, once it is chosen (“Ask Leo”), has the keyboard next: a number, a number, Enter.
    window.setTimeout(() => { const next = scope.querySelector<HTMLElement>('[data-next]'); if (next && usable(next) && document.activeElement === (it.isConnected ? it : document.body)) next.focus({ preventScroll: true }); }, 60);
  };
}
function ahead(from: Element, to: Element, way: Way) { const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); return way === 'left' ? b.right <= a.left + 4 : way === 'right' ? b.left >= a.right - 4 : way === 'up' ? b.bottom <= a.top + 4 : b.top >= a.bottom - 4; }

/** How to play with a keyboard, in plain words, for the games that have a card saying what to do. */
export const KEYS_SAY: Partial<Record<string, string>> = {
  board: 'Space rolls the die.', bingo: 'Use the arrow keys to move round your card and Enter to mark a square.', strips: 'Use the arrow keys to choose and Enter to pick up. Then move the item with the arrow keys and press Enter.',
  memory: 'Arrow keys and Enter, or the number of the card.', survey: 'Press the number or letter of an answer.', taboo: 'Press G for Got it and S for Skip.', languageMaze: 'Use the arrow keys or W, A, S and D to choose a direction, then press Enter.', logicGrid: 'Use the arrow keys to move. Press Enter to mark a square.',
  tiles: 'Use the arrow keys to move, Enter to choose and R to turn.', snap: 'Press S to call Snap, and T to turn a card.', counters: 'Arrow keys and Enter, or the number of the answer.', hangman: 'Type a letter.', findPartner: 'Press the number of the person.', spot: 'Use the arrow keys to move the marker and Enter to mark.', opinion: 'Use the arrow keys to move your pin.', findSomeone: 'Arrow keys and Enter.',
  goFish: 'Press a number to choose a card, then a number to choose a player. Press Enter to ask.', ships: 'Use the arrow keys to move and Enter to choose.', secretPicture: 'Use the arrow keys to move and Enter to choose.', pairedCrossword: 'Type the letters. Arrow keys move between squares.',
};
KEYS_SAY.ranking = KEYS_SAY.strips; KEYS_SAY.dominoes = 'Press the number of a tile, then 1 for the start of the line or 2 for the end.';
