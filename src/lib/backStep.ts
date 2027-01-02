import { useEffect, useRef } from 'react';
import { tapIsOver } from './leaving';
import { byTouch } from './touch';

// The phone's Back closes what is on top (a window, a sheet, a menu), never the page under it. One way for the whole
// app: useBackCloses(open, close), from touch.ts, called where windows and sheets are made (Window.tsx, menuKeys.ts, Pop.tsx …).
//
// What is open puts a step in the browser's history: the same page and address, with `win` saying how many are open
// (1 the first, 2 one over it). Back goes down a step and the top one closes. One closed with its own button leaves
// its step as it is: the next window uses it, a link pressed there goes on from it, and a Back that finds nothing
// open on it goes on to the page before. So closing never moves the browser itself, which would race with whatever
// the same press opened. After a reload the steps are like that too.
//
// Only on a screen worked with a finger. A computer's Back stays what it was.

// `before` is the address of the page before, for the arrow at the top left (phoneWay.ts).
type State = { win?: number; idx?: number; before?: string } | null;
const depthOf = (s: State) => s?.win ?? 0;

export type Move = { close: number[]; on: boolean };
/** Back or Forward from step `was` to step `now` of one page, with `open` things open: which close (1 is the lowest),
    and whether the browser goes on, because there was nothing on that step to close. */
export function moved(was: number, now: number, open: number): Move {
  if (now >= was) return { close: [], on: false };
  if (!open) return { close: [], on: true };
  const close: number[] = [];
  for (let n = open; n > Math.min(now, open - 1); n--) close.push(n);
  return { close, on: false };
}

type Layer = { close: () => void; wait: number; asked: number };
const layers: Layer[] = [];
let now: { state: State; url: string } = { state: null, url: '' };
const put = typeof history === 'undefined' ? null : { push: history.pushState.bind(history), replace: history.replaceState.bind(history) };
const note = () => { now = { state: history.state as State, url: location.href }; };

/** A step for each thing that is open. */
function steps() {
  for (let n = depthOf(history.state); n < layers.length; n++) put!.push({ ...(history.state ?? {}), win: n + 1 }, '');
  note();
}

if (put) {
  note();
  history.pushState = (data, unused, url) => { put.push(data && typeof data === 'object' ? { ...data, before: location.pathname + location.search } : data, unused, url); note(); if (layers.length) window.setTimeout(steps, 0); };
  // A page that only changes its address stays on the step it is on.
  history.replaceState = (data, unused, url) => { const { win, before } = (history.state ?? {}) as NonNullable<State>; put.replace(data && typeof data === 'object' ? { ...(win ? { win } : {}), ...(before ? { before } : {}), ...data } : data, unused, url); note(); };
  window.addEventListener('popstate', (e) => {
    tapIsOver();
    const was = now, to = e.state as State;
    if (!to || !was.state || to.idx !== was.state.idx || depthOf(to) === depthOf(was.state)) return note(); // another page, or not our step
    const { close, on } = moved(depthOf(was.state), depthOf(to), layers.length);
    // The page is as it was: nobody else needs to hear of this, and what its address had become stays.
    e.stopImmediatePropagation();
    if (location.href !== was.url) put.replace({ ...was.state, win: depthOf(to) }, '', was.url);
    note();
    const asked = close.map((n) => layers[n - 1]), again = asked[0];
    if (on || (again?.wait && e.timeStamp - again.asked < again.wait)) return history.back();
    for (const l of asked) l.asked = e.timeStamp;
    for (const l of asked) l.close();
    // One that stays (it asks about unsaved work first) has its step again.
    if (asked.length) window.setTimeout(steps, Math.max(300, ...asked.map((l) => l.wait)));
  });
}

/** The address of the page before this one, when it is one of the app's. */
export const pageBefore = () => (history.state as State)?.before;
/** To the page before, past the steps of what is open here. */
export const leaveTo = () => history.go(-1 - depthOf(history.state));

/** Something is open: Back runs `close` until it is taken away again (what this gives back). */
export function over(close: () => void, wait = 0) {
  const me: Layer = { close, wait, asked: -1e9 };
  layers.push(me);
  steps();
  return () => { layers.splice(layers.indexOf(me), 1); };
}

/** While `open`, the phone's Back runs `close` and the page stays. `wait`: when `close` leaves it open, how long until
    Back is heard again; a second Back before that leaves the page. `open` can be the thing itself: another one in its place
    has its step at once. */
export function useBackCloses(open: unknown, close: () => void, wait = 0) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => (open && byTouch() ? over(() => latest.current(), wait) : undefined), [open, wait]);
}
