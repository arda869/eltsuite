import { E, T, lessMotion } from './motion';

// When someone deletes, moves, renames or adds something in a list, the rows left slide to their new places
// and what is new fades in. What has gone is gone at once, so nobody wonders whether it went. Nothing waits:
// the list is already as it will be, and the next press or key
// puts every row there at once. Only that person's own change moves: a list that loads, loads again, is
// filtered or hears from someone else is simply there.

const WAIT = 1500; // the longest a change takes to reach the list
const MOST = 60; // rows moved at once; no screen shows more
let stop = () => {};
if (typeof window !== 'undefined') for (const type of ['keydown', 'pointerdown', 'wheel'] as const) window.addEventListener(type, () => stop(), { capture: true, passive: true });

/** Call just before the change. `rows` finds the rows of the list, and the cards they are in, which move whole.
 * `opens`: something unfolds or folds, so its room is there at once and only what is new fades in. */
export function rowsWillMove(rows: string, opens = false) {
  if (typeof document === 'undefined') return;
  stop();
  const all = () => [...document.querySelectorAll<HTMLElement>(rows)].filter((r) => !r.closest('[data-leaving]'));
  const before = all();
  const root = before[0]?.closest<HTMLElement>('main, .pp-list') ?? before[0]?.parentElement;
  if (!root || lessMotion(root)) return;
  const home = root.getBoundingClientRect(), was = new Map(before.map((r) => [r, r.getBoundingClientRect()]));
  // A list that hides what sticks out keeps its height until the last row is in its place.
  let list = before[0].parentElement;
  while (list && getComputedStyle(list).display === 'contents') list = list.parentElement;
  const tall = list && getComputedStyle(list).overflowY !== 'visible' ? list.getBoundingClientRect().height : 0;
  const seen = (top: number, bottom: number) => bottom > 0 && top < window.innerHeight;
  const moving: Animation[] = [];
  const watch = new MutationObserver(() => {
    const now = all();
    if (now.length === before.length && now.every((r, i) => r === before[i])) return;
    stop();
    // Another list altogether: a folder opened, or another part of the app.
    if (!now.some((r) => was.has(r)) && now.length) return;
    if (list && tall) list.style.minHeight = tall + 'px';
    const { left, top } = root.getBoundingClientRect(), dx = left - home.left, dy = top - home.top;
    const places = now.map((r) => r.getBoundingClientRect());
    let n = 0;
    const by = new Map<Element, [number, number]>();
    now.forEach((r, i) => {
      if (n >= MOST) return;
      const to = places[i], from = was.get(r);
      if (!from) { if (seen(to.top, to.bottom)) n++, moving.push(r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T.show, easing: E.out })); return; }
      if (opens) return;
      let x = from.left + dx - to.left, y = from.top + dy - to.top;
      by.set(r, [x, y]);
      // Its card takes it most of the way.
      const card = by.get(r.parentElement?.closest(rows) ?? r);
      if (card && card !== by.get(r)) { x -= card[0]; y -= card[1]; }
      if (Math.abs(x) + Math.abs(y) < 1 || !(seen(to.top, to.bottom) || seen(from.top + dy, from.bottom + dy))) return;
      n++;
      moving.push(r.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: T.move, easing: E.move }));
    });
    const done = () => { if (list && tall) list.style.minHeight = ''; if (stop === end) stop = () => {}; };
    const end = () => { moving.forEach((a) => a.cancel()); done(); };
    stop = end;
    void Promise.allSettled(moving.map((a) => a.finished)).then(done);
  });
  watch.observe(root, { childList: true, subtree: true });
  const late = window.setTimeout(() => stop(), WAIT);
  stop = () => { watch.disconnect(); window.clearTimeout(late); stop = () => {}; };
}
