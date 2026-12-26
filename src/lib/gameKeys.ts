// The keys every game answers to, said once, so the same key does the same thing in all of them:
//   1 to 9            one of the answers that are showing, in the order they stand
//   A, B, C, D…       the same answers, where letters aren't typed and don't steer
//   the arrow keys    go from one thing to the next, or steer; Enter or Space presses what the keyboard is on
// Nothing here listens to the page: a game hears only the keys pressed while the keyboard is in it, so two games on one page never both answer.

type Press = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null };
/** Nothing to do with a game: a shortcut of the browser, or somebody is typing. */
export const notForGame = (e: Press) => e.ctrlKey || e.metaKey || e.altKey || !!(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable=true], [role=combobox], [role=listbox], [role=slider]');
/** Which of the answers this key means, from 0, or -1. */
export const choiceOf = (key: string, letters: boolean) => (/^[1-9]$/.test(key) ? Number(key) - 1 : letters && /^[a-z]$/i.test(key) ? key.toLowerCase().charCodeAt(0) - 97 : -1);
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
