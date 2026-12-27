// The times and curves in src/motion.css, for what is moved from here. Nothing else gives a time of its own.
export const T = { leave: 90, show: 120, move: 180, pane: 220 };
export const E = { out: 'cubic-bezier(.2, .8, .2, 1)', move: 'cubic-bezier(.3, 0, .2, 1)' };
export const lessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
