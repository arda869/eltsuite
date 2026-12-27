// Where a mark is drawn round the thing somebody points at (Pointing.tsx). A thing with an edge of its own (a card,
// a square, a button, a table cell) is marked on that edge, with its corners and its tilt. A thing without one (an
// option, a word) is marked round what it shows, with room to breathe.
import { zoomOf } from './zoom';

export type Edge = {
  /** The element whose edge is marked; none: the thing's words and controls. */
  el: Element | null;
  line: number; // the width of its own line
  corners: string[]; // px (as on the screen, with any zoom) or %, from the top left
  turn: number; // degrees
  pad: [across: number, down: number];
};
export type EdgeBox = { left: number; top: number; width: number; height: number };

const CELL = 'td, th, [data-sq], [data-square], [role=gridcell]';
const solid = (colour: string) => { const m = /rgba?\(([^)]+)\)/.exec(colour)?.[1].split(/[\s,/]+/).filter(Boolean); return !!m && (m[3] === undefined || parseFloat(m[3]) > 0.15); };
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

/** The colour behind an element. */
function behind(el: Element) {
  for (let p = el.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p).backgroundColor; if (solid(c)) return c; }
  return 'rgb(255, 255, 255)';
}
/** The width of an edge that can be seen on all four sides; -1 when there is none. */
function lineOf(el: Element): number {
  const css = getComputedStyle(el);
  if (css.visibility === 'hidden' || css.opacity === '0') return -1;
  if (SIDES.every((s) => parseFloat(css[`border${s}Width`]) > 0 && css[`border${s}Style`] !== 'none' && solid(css[`border${s}Color`]))) return parseFloat(css.borderTopWidth);
  return (solid(css.backgroundColor) && css.backgroundColor !== behind(el)) || css.backgroundImage !== 'none' ? 0 : -1;
}
/** A corner's radius across: “14px”, “14px 9px” or “min(14px, 16%)”. */
const across = (r: string) => /^(?:[a-z-]+\(.*?\)|\S+)(?=\s|$)/.exec(r)?.[0] ?? '0px';
const cornersOf = (el: Element) => { const css = getComputedStyle(el); return [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius].map(across); };
/** How far it is turned on the page, with everything it is in. */
function turnOf(el: Element) {
  let turn = 0;
  for (let p: Element | null = el; p && !p.matches('.task-frame'); p = p.parentElement) {
    const css = getComputedStyle(p), m = /^matrix\(([^)]+)\)/.exec(css.transform)?.[1].split(',').map(Number);
    if (m) turn += Math.atan2(m[1], m[0]) * (180 / Math.PI);
    if (css.rotate && css.rotate !== 'none') turn += parseFloat(css.rotate) || 0;
  }
  return Math.abs(turn) < 0.2 || Math.abs(turn) > 30 ? 0 : turn;
}

export function edgeOf(thing: Element, word: boolean): Edge {
  if (word) return { el: null, line: 0, corners: ['4px'], turn: 0, pad: [4, 2] };
  let el: Element | null = null, line = lineOf(thing);
  if (line >= 0) el = thing;
  else {
    // The edge may be on something inside that is nearly the whole of it: the round of Start, the top card of a pile.
    const whole = thing.getBoundingClientRect();
    let most = 0;
    for (const inner of [...thing.querySelectorAll('*')].slice(0, 60)) {
      const r = inner.getBoundingClientRect();
      if (r.width < whole.width * 0.5 || r.height < whole.height * 0.6) continue;
      // The one on top of others like it, and the outer one of two in each other.
      if (r.width * r.height < most * (el?.contains(inner) ? 1.01 : 0.85)) continue;
      const own = lineOf(inner);
      if (own >= 0) { el = inner; line = own; most = r.width * r.height; }
    }
  }
  if (el) { const z = zoomOf(el); return { el, line: line * z, corners: cornersOf(el).map((r) => (z === 1 ? r : r.replace(/([\d.]+)px/g, (_, n: string) => `${+n * z}px`))), turn: turnOf(el), pad: [0, 0] }; }
  if (thing.matches(CELL)) return { el: thing, line: 1, corners: ['3px'], turn: turnOf(thing), pad: [0, 0] };
  return { el: null, line: 0, corners: ['8px'], turn: 0, pad: [8, 4] };
}

/** The box of the edge on the screen now, before it is turned. */
export function boxOf(edge: Edge, thing: Element, word?: Range): EdgeBox {
  if (word) return word.getBoundingClientRect();
  if (edge.el) {
    const r = edge.el.getBoundingClientRect();
    if (!edge.turn || !(edge.el instanceof HTMLElement) || !edge.el.offsetWidth) return r;
    // A turned box is wider and higher on the screen than it is.
    const a = Math.abs(edge.turn) * (Math.PI / 180), w = edge.el.offsetWidth, h = edge.el.offsetHeight, k = r.width / (w * Math.cos(a) + h * Math.sin(a));
    return { left: r.left + (r.width - w * k) / 2, top: r.top + (r.height - h * k) / 2, width: w * k, height: h * k };
  }
  // What it shows: its words and controls, not the empty room of the row it is in.
  const whole = thing.getBoundingClientRect(), range = thing.ownerDocument.createRange();
  range.selectNodeContents(thing);
  const seen = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2 && r.right > whole.left && r.left < whole.right && r.bottom > whole.top && r.top < whole.bottom);
  if (!seen.length) return whole;
  const left = Math.min(...seen.map((r) => r.left)), top = Math.min(...seen.map((r) => r.top));
  return { left, top, width: Math.max(...seen.map((r) => r.right)) - left, height: Math.max(...seen.map((r) => r.bottom)) - top };
}
