// How strongly each app's colour tints its file bars, so every app reads at the same strength.
// The title and menu rows take 3% of the app colour. The tools bar takes whatever share of it gives the
// same lightness (relative luminance) as Classes' tools bar, its terracotta at 14% on white: a deep
// blue needs much less than a light terracotta to look as strong.

import { strongAccent } from './lessonStyle';

const CLASSES = '#c8764a';
const CLASSES_TOOLS = 0.14;

const rgb = (hex: string) => {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
// color-mix(in srgb, colour p, white): the encoded channels mix in a straight line.
const mix = (c: number[], p: number) => c.map((x) => x * p + 255 * (1 - p));
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const target = luminance(mix(rgb(CLASSES), CLASSES_TOOLS));

/** The share of `color` (0–1) for the tools bar, to a tenth of a per cent. */
export function toolsMix(color: string): number {
  const c = rgb(color);
  if (c.some(Number.isNaN)) return CLASSES_TOOLS;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (luminance(mix(c, m)) > target) lo = m; else hi = m; }
  return Math.round(lo * 1000) / 1000;
}

const worn: { color: string }[] = [];
/** Puts an app's colour on the page root, for the bar and the start page's side list; returns how to take it off.
    An editor opened over a page wears its own on top, and the page's comes back when it closes. */
export function wearAppColour(color: string): () => void {
  const mine = { color };
  worn.push(mine);
  show();
  return () => {
    const at = worn.indexOf(mine);
    if (at < 0) return;
    worn.splice(at, 1);
    show();
  };
}
function show() {
  const root = document.documentElement, color = worn[worn.length - 1]?.color;
  if (!color) {
    root.style.removeProperty('--app-c');
    root.style.removeProperty('--app-deep');
    root.style.removeProperty('--tools-mix');
    delete root.dataset.appBar;
    return;
  }
  root.style.setProperty('--app-c', color);
  root.style.setProperty('--app-deep', strongAccent(color));
  root.style.setProperty('--tools-mix', `${(toolsMix(color) * 100).toFixed(1)}%`);
  root.dataset.appBar = '';
}
