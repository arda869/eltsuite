import { useEffect, useRef, type RefObject } from 'react';
import { E, T, lessMotion } from './motion';
import { buzz } from './buzz';
import { zoomOf } from './zoom';
export { useBackCloses } from './backStep';
export { usePullDown } from './pullDown';
export { usePageSwipe, PageSwipe } from './pageSwipe';

/* Fingers on the page, one way everywhere. Mouse and keyboard are left alone: each of these only adds to a button.

     swipe(el, …)      one finger along (axis 'x') or down (axis 'y'); what it moves follows, and can be let go
     pinch(el, …)      two fingers: zoom about the point between them, and move about; the last finger may go on moving
     doubleTap(el, …)  two quick taps in one place
     carry(e, …)       from onPointerDown: a thing is picked up, goes with the finger and is put down on a place.
                       With `hold` it is picked up after that long (a line of a list), so a quick move still scrolls:
                       what holds it has ref={mayCarry}
     glide(el, …)      from where the finger left it to where it belongs; with less motion it is there at once
     useBackCloses()   the phone's Back closes what is open over the page, the newest first, not the page (backStep.ts)
     usePullDown()     a sheet at the foot of the screen goes down with the finger and closes (pullDown.ts)
     usePageSwipe()    sideways is the next or the one before: a day, a task, a learner's work (pageSwipe.tsx)

   The first four give back a function that takes them away. In React: useEffect(() => swipe(ref.current!, {…}), []).
   What swipe leaves alone: the screen's edges (Back is the phone's), an up and down scroll, a page made larger, words
   being chosen, fields, sliders, and anything that says it has gestures of its own: its CSS has a touch-action
   (none, pan-y …), it scrolls sideways, or it (or something round it) has data-own-touch.
   data-swiped: this is what the swipe itself moves, so its touch-action is the swipe's.
   data-sure: a swipe has gone far enough that letting go does it (swipe puts it on `el`). The phone ticks as it passes that
   point, and as it comes back over it. carry ticks over each new place and when it is put down (buzz.ts). */

export type Way = -1 | 0 | 1;
type Axis = 'x' | 'y';
export const EDGE = 24, START = 10;

// ---------------------------------------------------------------- what the numbers mean (tested on their own)

/** Which way a finger is going, once it has gone far enough to say. */
export const heading = (dx: number, dy: number): Axis | null => (Math.hypot(dx, dy) < START ? null : Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y');
/** The edges of the screen are the phone's own. */
export const atEdge = (x: number, width: number) => x < EDGE || x > width - EDGE;
/** What a finger went, or a third of it where there is nothing that way. */
export const held = (d: number, open: boolean) => (open ? d : d / 3);
/** How far is enough: a quarter of the way. */
const enough = (size: number) => Math.min(size / 4, 110);
/** Has a finger at `d` passed the point where letting go does it? Coming back, it is a little nearer, so a finger that
    shakes on the line doesn't pass it again and again. */
export const isSure = (d: number, size: number, was: boolean) => Math.abs(d) >= enough(size) - (was ? 10 : 0);
/** Let go: does it go on (which way), or back? A quarter of the way is enough, or a flick. Turning back takes it back. */
export function letGo(d: number, speed: number, size: number): Way {
  const way = Math.sign(d) as Way;
  if (!way || speed * way < -0.15) return 0;
  return Math.abs(d) >= enough(size) || (Math.abs(d) >= 24 && speed * way > 0.35) ? way : 0;
}
/** Px a millisecond over the last tenth of a second. */
export function speedOf(trail: { t: number; d: number }[], now: number): number {
  const last = trail.at(-1), from = trail.find((p) => now - p.t <= 100);
  return !last || !from || last.t === from.t ? 0 : (last.d - from.d) / (last.t - from.t);
}
type P = { x: number; y: number };
const middle = (f: P[]) => ({ x: f.reduce((s, p) => s + p.x, 0) / f.length, y: f.reduce((s, p) => s + p.y, 0) / f.length, far: f.length > 1 ? Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) : 0 });
/** One step of two fingers: how much larger, about which point, and how far they moved. */
export function pinchStep(was: P[], now: P[]) {
  const a = middle(was), b = middle(now);
  return { scale: a.far > 8 && b.far > 8 && was.length === now.length ? b.far / a.far : 1, x: b.x, y: b.y, dx: b.x - a.x, dy: b.y - a.y };
}

// ---------------------------------------------------------------- the page

const FIELDS = 'input:not([type=radio], [type=checkbox], [type=button]), textarea, select, [contenteditable="true"], [role=slider], [data-own-touch]';
const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.02;
/** Something under the finger, inside `root`, that has gestures of its own. */
export function ownTouch(target: Element | null, root: Element): boolean {
  const field = target?.closest(FIELDS);
  // A gap nobody is writing in is a line in the text: a task full of gaps still swipes.
  if (field && !(field.matches('.gap-input') && field !== document.activeElement)) return true;
  for (let el = target; el && el !== root; el = el.parentElement) {
    const css = getComputedStyle(el);
    if (!el.hasAttribute('data-swiped') && !/^(auto|manipulation)?$/.test(css.touchAction)) return true;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(css.overflowX) && css.display !== 'inline') return true;
  }
  return false;
}
/** The tap a browser may still make of a finger that moved something. Only that one: the next finger down is a new tap, and
    what the app presses itself (the next picture) always counts, however late a busy phone gets round to it. */
function noTap() {
  const stop = (e: Event) => { if (!e.isTrusted) return; e.preventDefault(); e.stopPropagation(); };
  const over = () => { window.removeEventListener('click', stop, true); window.removeEventListener('pointerdown', over, true); };
  window.addEventListener('click', stop, true);
  window.addEventListener('pointerdown', over, true);
  window.setTimeout(over, 60);
}
const on = (list: [string, (e: never) => void][], to: EventTarget, opts?: AddEventListenerOptions) => {
  for (const [k, f] of list) to.addEventListener(k, f as EventListener, opts);
  return () => { for (const [k, f] of list) to.removeEventListener(k, f as EventListener, opts); };
};

export type SwipeOpts = {
  axis: Axis;
  /** Asked as the finger goes down: may this be a swipe now? */
  may?: (e: PointerEvent) => boolean;
  /** Is there something that way (1 right or down, -1 left or up)? With nothing there it only gives a little. */
  can?: (way: 1 | -1) => boolean;
  /** What follows the finger. */
  move: (d: number) => void;
  /** The finger has gone: 1 or -1 it goes on that way, 0 it goes back. `d` is where it was left. */
  end: (way: Way, d: number) => void;
  /** Letting go only shows something: what follows the finger says itself when it does more (RowSwipe). */
  quiet?: boolean;
};
export function swipe(el: HTMLElement, o: SwipeOpts): () => void {
  let id = -1, from = { x: 0, y: 0, t: 0 }, ours = false, sure = false, d = 0, trail: { t: number; d: number }[] = [], away: (() => void) | null = null;
  const fingers = new Set<number>();
  const size = () => (o.axis === 'x' ? el.offsetWidth : el.offsetHeight);
  const passes = (now: boolean) => { if (now === sure) return; sure = now; el.toggleAttribute('data-sure', now); };
  const stop = (way: Way) => { const was = ours; id = -1; ours = false; passes(false); away?.(); away = null; if (was) { noTap(); o.end(way, d); } };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    if (lifting) return stop(0); // the finger has picked something up
    const dx = e.clientX - from.x, dy = e.clientY - from.y, along = o.axis === 'x' ? dx : dy, can = (n: number) => !!n && (o.can?.(n > 0 ? 1 : -1) ?? true);
    if (!ours) {
      const way = heading(dx, dy);
      if (!way) return;
      // Another way, a finger that rested first (it is choosing words), or down where only up is: not a swipe.
      if (way !== o.axis || e.timeStamp - from.t > 450 || window.getSelection()?.isCollapsed === false || (o.axis === 'y' && !can(along))) return stop(0);
      ours = true;
      // Counted from where it became clear, not from where this event is: a slow phone gives a quick flick as one long step.
      trail = [{ t: from.t, d: 0 }];
      from = o.axis === 'x' ? { ...from, x: from.x + Math.sign(dx) * START, y: e.clientY } : { ...from, x: e.clientX, y: from.y + Math.sign(dy) * START };
    }
    const far = o.axis === 'x' ? e.clientX - from.x : e.clientY - from.y, open = can(far), before = sure;
    d = held(far, open);
    trail = [...trail, { t: e.timeStamp, d }].slice(-12);
    o.move(d);
    passes(open && isSure(d, size(), sure));
    if (sure !== before && !o.quiet) buzz('tick');
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (e.pointerId !== id) return;
    const open = !d || (o.can?.(d > 0 ? 1 : -1) ?? true);
    const speed = speedOf(trail, e.timeStamp), on = Math.sign(d) as Way;
    // What the phone and the page have said is what happens, unless the finger has turned back.
    stop(e.type === 'pointercancel' || !open ? 0 : letGo(d, speed, size()) || (sure && speed * on >= -0.15 ? on : 0));
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) fingers.clear();
    fingers.add(e.pointerId);
    if (fingers.size > 1) return stop(0); // two fingers are a pinch
    if (e.defaultPrevented || zoomed() || (o.axis === 'x' && atEdge(e.clientX, window.innerWidth)) || ownTouch(e.target as Element, el) || o.may?.(e) === false) return;
    id = e.pointerId; from = { x: e.clientX, y: e.clientY, t: e.timeStamp }; d = 0; trail = []; ours = false;
    away = on([['pointermove', move], ['pointerup', up], ['pointercancel', up]], window);
  };
  // Once it is ours the browser doesn't scroll with it.
  const guard = (e: TouchEvent) => { if (ours && e.cancelable) e.preventDefault(); };
  // Up and down stay the browser's. A page somebody made larger is moved about with one finger, so not then.
  const was = el.style.touchAction, own = getComputedStyle(el).touchAction === 'none';
  const allow = () => { if (o.axis === 'x' && !own) el.style.touchAction = zoomed() ? was : 'pan-y pinch-zoom'; };
  allow();
  const offs = [on([['pointerdown', down]], el), on([['pointerup', (e: PointerEvent) => fingers.delete(e.pointerId)], ['pointercancel', (e: PointerEvent) => fingers.delete(e.pointerId)]], window), on([['touchmove', guard]], el, { passive: false }), window.visualViewport ? on([['resize', allow]], window.visualViewport) : () => {}];
  return () => { stop(0); offs.forEach((f) => f()); if (o.axis === 'x' && !own) el.style.touchAction = was; };
}

export type PinchOpts = { may?: () => boolean; start?: () => void; move: (step: ReturnType<typeof pinchStep>) => void; end?: () => void };
export function pinch(el: HTMLElement, o: PinchOpts): () => void {
  const fingers = new Map<number, P>();
  let going = false;
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) fingers.clear();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2 && !going && o.may?.() !== false) { going = true; o.start?.(); }
  };
  const move = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId)) return;
    const was = [...fingers.values()];
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (going) o.move(pinchStep(was, [...fingers.values()]));
  };
  const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId) && going && !fingers.size) { going = false; noTap(); o.end?.(); } };
  const guard = (e: TouchEvent) => { if ((going || e.touches.length > 1) && o.may?.() !== false && e.cancelable) e.preventDefault(); };
  const offs = [on([['pointerdown', down]], el, { capture: true }), on([['pointermove', move], ['pointerup', up], ['pointercancel', up]], window), on([['touchmove', guard]], el, { passive: false })];
  return () => offs.forEach((f) => f());
}

export function doubleTap(el: HTMLElement, then: (x: number, y: number) => void): () => void {
  let from = { x: 0, y: 0, t: 0 }, last = { x: 0, y: 0, t: 0 }, alone = true;
  const down = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; alone = e.isPrimary; from = { x: e.clientX, y: e.clientY, t: e.timeStamp }; };
  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || !alone || e.timeStamp - from.t > 300 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > START) return;
    if (e.timeStamp - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 32) { last.t = 0; then(e.clientX, e.clientY); } else last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  };
  return on([['pointerdown', down], ['pointerup', up]], el);
}

export type CarryOpts = {
  /** The places it can be put down on: a selector, or what is at a point. The one under the finger has data-over. */
  onto: string | ((x: number, y: number) => HTMLElement | null);
  /** Only places in here (the task, the question). */
  within?: Element | null;
  /** Picked up, and on its way. */
  start?: () => void;
  /** Each step of the way, over a place or none, also while the page scrolls under a finger that rests. */
  move?: (place: HTMLElement | null, x: number, y: number) => void;
  /** Put down: on a place, or on none of them (null). */
  drop: (place: HTMLElement | null) => void;
  /** Ms to rest on it before it is picked up. What holds it needs `ref={mayCarry}`. */
  hold?: number;
  /** What the finger takes, when it isn't the thing pressed: a copy of this… */
  of?: Element | null;
  /** …or this card, made for it. */
  card?: HTMLElement;
  /** How far above the finger its foot is, so the finger doesn't hide it. */
  rise?: number;
  /** It has a menu too: held still, it opens when the finger is lifted, or after this long. Moving on closes it and carries. */
  menu?: { after: number; open: (x: number, y: number) => void };
};
let lifting = false; // something is carried, or about to be: the page doesn't scroll or swipe with that finger
const stay = (e: TouchEvent) => { if (lifting && e.cancelable) e.preventDefault(); };
/** ref of what holds things picked up after a hold. A phone has to know before the finger comes down that scrolling may be stopped. */
export const mayCarry = (el: HTMLElement | null) => { el?.addEventListener('touchmove', stay, { passive: false }); };
/** From onPointerDown, for a finger only. What can be carried straight away needs `touch-action: none` in its CSS. */
export function carry(e: { nativeEvent: PointerEvent; currentTarget: EventTarget }, o: CarryOpts) {
  const ev = e.nativeEvent, el = e.currentTarget as HTMLElement;
  if (ev.pointerType !== 'touch' || !ev.isPrimary || lifting || atEdge(ev.clientX, window.innerWidth)) return;
  const x0 = ev.clientX, y0 = ev.clientY, id = ev.pointerId, native = el.draggable;
  let ready = !o.hold, ghost: HTMLElement | null = null, over: HTMLElement | null = null, x = x0, y = y0, frame = 0, wait = 0;
  let gone = false, shown = false, asking = false; // it has moved; its menu is open; its menu is being asked for
  let home = { x: 0, y: 0 }, up = 0, wide = 0, zoom = 1; // on the screen, whatever the size of the page it is on
  el.draggable = false; // the browser's own dragging would take the finger away
  if (o.menu) el.setAttribute('data-own-hold', ''); // longPress.ts leaves it to us
  const box = scrollerOf(el);
  const shift = (dx: number, dy: number) => `${dx / zoom}px ${dy / zoom}px`;
  // A wide one stays on the screen.
  const at = () => shift(Math.max(Math.min(0, 8 - home.x), Math.min(Math.max(0, window.innerWidth - wide - 8 - home.x), x - x0)), Math.max(y - y0 - up, 8 - home.y));
  const look = () => {
    ghost!.style.translate = at();
    const hit = typeof o.onto === 'string' ? document.elementFromPoint(x, y)?.closest<HTMLElement>(o.onto) ?? null : o.onto(x, y), place = hit && (!o.within || o.within.contains(hit)) ? hit : null;
    if (place !== over) { over?.removeAttribute('data-over'); place?.setAttribute('data-over', ''); over = place; if (place) buzz('tick'); }
    o.move?.(place, x, y);
  };
  // Near the top or the bottom, the page comes along.
  const along = () => {
    const r = box === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : box.getBoundingClientRect(), top = Math.max(0, r.top), end = Math.min(window.innerHeight, r.bottom);
    const by = y < top + 64 ? -Math.min(12, (top + 64 - y) / 4) : y > end - 72 ? Math.min(12, (y - end + 72) / 4) : 0;
    if (by) { box.scrollTop += by; look(); }
    frame = requestAnimationFrame(along);
  };
  const lift = () => {
    const from = o.of ?? el, r = from.getBoundingClientRect();
    ghost = o.card ?? (from.cloneNode(true) as HTMLElement);
    for (const a of ['id', 'data-flip', 'data-own-hold', 'data-held']) ghost.removeAttribute(a);
    ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('data-carried', ''); ghost.classList.add('is-carried'); ghost.inert = true;
    // Beside the thing itself, so it is dressed the same.
    (o.card ? document.body : from.closest('.ft-cell, .ca, .task-body') ?? document.body).append(ghost);
    Object.assign(ghost.style, { position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '1000', pointerEvents: 'none', rotate: '0deg' });
    zoom = zoomOf(ghost.parentElement);
    Object.assign(ghost.style, o.card ? { width: '' } : { width: `${r.width / zoom}px`, height: `${r.height / zoom}px` });
    const g = ghost.getBoundingClientRect(), h = g.height;
    wide = g.width;
    // Another thing than the one pressed comes to the finger.
    home = from === el && !o.card ? { x: r.left, y: r.top } : { x: Math.max(8, Math.min(x0 - wide / 2, window.innerWidth - wide - 8)), y: y0 - h };
    ghost.style.left = `${(home.x - g.left) / zoom}px`; ghost.style.top = `${(home.y - g.top) / zoom}px`; ghost.style.rotate = '';
    up = home.y + h - y0 + (o.rise ?? 14);
    ghost.style.translate = at();
    if (!lessMotion(ghost)) ghost.animate?.([{ transform: `translateY(${Math.min(up, 40)}px) scale(.96)`, opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: T.show, easing: E.out });
    el.setAttribute('data-lifted', '');
    lifting = true;
    buzz('pick');
    if (o.menu) wait = window.setTimeout(() => { if (gone) return; shown = true; ghost!.style.visibility = 'hidden'; el.removeAttribute('data-lifted'); ask(); }, Math.max(0, o.menu.after - (o.hold ?? 0)));
  };
  const ask = () => { asking = true; o.menu!.open(x0, y0); asking = false; };
  // On a busy phone the finger is heard before the time that was up: it rested long enough all the same.
  const rested = (m: PointerEvent) => !!o.hold && m.timeStamp - ev.timeStamp >= o.hold;
  const move = (m: PointerEvent) => {
    if (m.pointerId !== id) return;
    x = m.clientX; y = m.clientY;
    if (!gone) {
      if (Math.hypot(x - x0, y - y0) < (shown ? 12 : 6)) return;
      if (!ready && !rested(m)) return finish(); // it was a scroll
      ready = true;
      if (!ghost) lift();
      if (shown) { ghost!.style.visibility = ''; el.setAttribute('data-lifted', ''); shown = false; }
      gone = true;
      o.start?.();
      frame = requestAnimationFrame(along);
    }
    look();
  };
  const finish = (place?: HTMLElement | null, let_go = false) => {
    window.clearTimeout(timer); window.clearTimeout(wait); cancelAnimationFrame(frame); offs.forEach((f) => f());
    if (native) el.draggable = true;
    over?.removeAttribute('data-over'); el.removeAttribute('data-lifted'); el.removeAttribute('data-own-hold');
    if (!ghost) return;
    const g = ghost;
    lifting = false;
    // Only rested on: a slow tap is a tap, or it opens the menu.
    if (!gone) { g.remove(); if (o.menu && let_go) { noTap(); noMouse(el); if (!shown) ask(); } return; }
    noTap(); noMouse(el);
    if (place) buzz('tick');
    const to = el.isConnected ? el.getBoundingClientRect() : null, mid = o.of || o.card;
    if (place || !to) g.remove(); else glide(g, { from: { translate: g.style.translate }, to: { translate: shift(to.left + (mid ? (to.width - wide) / 2 : 0) - home.x, to.top - home.y), opacity: mid ? 0 : 1 } }, () => g.remove());
    o.drop(place ?? null);
  };
  const timer = o.hold ? window.setTimeout(() => { ready = true; lift(); }, o.hold) : 0;
  const offs = [
    on([['pointermove', move], ['pointerup', (m: PointerEvent) => { if (m.pointerId !== id) return; if (o.menu && !ghost && rested(m)) lift(); finish(over, true); }], ['pointercancel', (m: PointerEvent) => { if (m.pointerId === id) finish(); }],
      // A second finger puts it back.
      ['pointerdown', (m: PointerEvent) => { if (m.pointerId !== id) finish(); }]], window, { capture: true }),
    on([['touchmove', (m: TouchEvent) => { if (ready && m.cancelable) m.preventDefault(); }]], el, { passive: false }),
    // A finger that shakes a little doesn't close the menu it has just opened.
    on([['touchmove', (m: TouchEvent) => { if (shown) { if (m.cancelable) m.preventDefault(); m.stopImmediatePropagation(); } }]], window, { capture: true, passive: false }),
    on([['contextmenu', (m: Event) => { if (asking) return; m.preventDefault(); m.stopPropagation(); }]], window, { capture: true }),
  ];
}
/** No mouse is made of the finger that is just being lifted: its press would close what it opened. */
function noMouse(el: HTMLElement) {
  const end = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); off(); }, off = on([['touchend', end], ['touchcancel', end]], el, { passive: false });
  window.setTimeout(off, 80);
}
function scrollerOf(el: Element): Element {
  for (let n = el.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n;
  return document.scrollingElement ?? document.documentElement;
}

/** What the finger let go of goes on to its place, in the app's own time. Nothing stays behind on it. */
export function glide(el: HTMLElement, { from, to, time = T.move }: { from: Keyframe; to: Keyframe; time?: number }, then?: () => void) {
  if (lessMotion(el) || !el.animate) return void then?.();
  const run = el.animate([from, to], { duration: time, easing: E.out, fill: 'forwards' });
  // A hidden page plays nothing: what comes next never waits for it.
  let done = false;
  const end = () => { if (done) return; done = true; then?.(); run.cancel(); };
  run.onfinish = end;
  window.setTimeout(end, time + 120);
}

/** The screen is pressed with a finger (a phone or a tablet), so words about keys and hovering don't fit it. */
export const byTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

/** swipe() for a component: the newest answers are always the ones asked. */
export function useSwipe(ref: RefObject<HTMLElement>, on: boolean, o: SwipeOpts, again?: unknown) {
  const now = useRef(o);
  now.current = o;
  useEffect(() => {
    if (!on || !ref.current) return;
    return swipe(ref.current, { axis: now.current.axis, may: (e) => now.current.may?.(e) ?? true, can: (w) => now.current.can?.(w) ?? true, move: (d) => now.current.move(d), end: (w, d) => now.current.end(w, d) });
  }, [ref, on, again]); // eslint-disable-line react-hooks/exhaustive-deps
}
