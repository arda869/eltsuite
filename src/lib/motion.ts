// The times and curves in src/motion.css, for what is moved from here. Nothing else gives a time of its own.
export const T = { leave: 90, show: 120, move: 180, pane: 220 };
export const E = { out: 'cubic-bezier(.2, .8, .2, 1)', move: 'cubic-bezier(.3, 0, .2, 1)' };
/** Less motion is asked for on the device, or `el` is in an exam or on the class's screen (`data-still`). */
export const lessMotion = (el?: Element | null) => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!el?.closest('[data-still]');

// Marks the person has just made: a star, a reaction. Those grow in; the ones already there when a page opens
// are simply there.
const made = new Map<string, number>();
export const justMade = (key: string) => void made.set(key, Date.now());
export const madeNow = (key: string) => (Date.now() - (made.get(key) ?? 0) < 1000 ? ' is-new' : '');
