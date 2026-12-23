import type { JSONContent } from '@tiptap/react';
import { indentsOf } from './indents';
import type { DocStyles } from './documentLayout';
import { lookOf, styleKey } from './styles';

// Borders and shading round paragraphs. Neighbours with the same borders, shading and indents share one box, as one
// piece: no line and no gap between them. It is worked out here for the page, Viewing, print, the PDF and Word.
export type Side = 't' | 'r' | 'b' | 'l';
export type Line = 'solid' | 'dashed' | 'dotted' | 'double';
export type Edge = { w: number; c: string; s: Line };
export type Box = Partial<Record<Side, Edge>> & { /** Space between the line and the words, in points. */ pad?: number; fill?: string };
export const SIDES: Side[] = ['t', 'r', 'b', 'l'];
export const LINES: { k: Line; label: string }[] = [{ k: 'solid', label: 'Solid' }, { k: 'dashed', label: 'Dashed' }, { k: 'dotted', label: 'Dotted' }, { k: 'double', label: 'Double' }];
export const WIDTHS = [0.5, 1, 1.5, 2.25, 3, 4.5, 6];
export const PAD = 4;
const NAMES = { t: 'top', r: 'right', b: 'bottom', l: 'left' } as const, HEX = /^#[0-9a-f]{6}$/i;

/** What a paragraph carries, made safe: it comes from a file or from someone else in the document. */
export function readBox(v: unknown): Box | null {
  let b = v as Record<string, unknown> | null;
  if (typeof v === 'string') { try { b = JSON.parse(v); } catch { return null; } }
  if (!b || typeof b !== 'object') return null;
  const out: Box = {};
  for (const k of SIDES) { const e = b[k] as Partial<Edge> | undefined; if (e && Number(e.w) > 0) out[k] = { w: Math.min(12, Math.max(0.25, Number(e.w))), c: HEX.test(String(e.c)) ? String(e.c).toLowerCase() : '#262420', s: LINES.some((l) => l.k === e.s) ? e.s! : 'solid' }; }
  if (HEX.test(String(b.fill))) out.fill = String(b.fill).toLowerCase();
  if (!SIDES.some((k) => out[k]) && !out.fill) return null;
  if (b.pad !== undefined && b.pad !== null && Number.isFinite(Number(b.pad))) out.pad = Math.min(48, Math.max(0, Number(b.pad)));
  return out;
}
/** Dark or light words, whichever can be read on a colour. */
export function inkOn(fill: string) {
  const v = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.3 ? '#262420' : '#ffffff';
}

type Para = { type: string; attrs: Record<string, unknown> };
const boxed = (p: Para | null | undefined) => (p && (p.type === 'paragraph' || p.type === 'heading') ? readBox(p.attrs.box) : null);
const alike = (a: Para, b: Para) => { const i = indentsOf(a.attrs), j = indentsOf(b.attrs); return i.left === j.left && i.right === j.right && b.attrs.breakBefore !== true; };
const spaceOf = (p: Para, side: 'spaceBefore' | 'spaceAfter', styles?: DocStyles) => { const own = p.attrs[side]; if (typeof own === 'number') return own; const l = lookOf(styleKey(p.type, p.attrs, styles), styles); return (side === 'spaceBefore' ? l.before : l.after) ?? null; };
/** The CSS of a paragraph's box, given the paragraphs next to it. Empty when it has none. */
export function boxCss(p: Para, prev: Para | null | undefined, next: Para | null | undefined, styles?: DocStyles): string {
  const box = boxed(p);
  if (!box) return '';
  const same = (q: Para | null | undefined) => { const b = boxed(q); return !!b && JSON.stringify(b) === JSON.stringify(box); };
  const up = same(prev) && alike(prev!, p), down = same(next) && alike(p, next!), pad = box.pad ?? PAD, css: string[] = ['box-decoration-break:slice'];
  for (const k of SIDES) {
    const e = box[k], joined = (k === 't' && up) || (k === 'b' && down);
    if (joined) { css.push(`margin-${NAMES[k]}:0`); if (k === 'b') { const gap = [spaceOf(p, 'spaceAfter', styles), spaceOf(next!, 'spaceBefore', styles)].filter((n): n is number => n !== null); css.push(`padding-bottom:${gap.length ? `${Math.max(...gap)}pt` : '.6em'}`); } continue; }
    if (e) css.push(`border-${NAMES[k]}:${e.s === 'double' ? Math.max(2.25, e.w) : e.w}pt ${e.s} ${e.c}`);
    if (e || box.fill) css.push(`padding-${NAMES[k]}:${pad}pt`);
  }
  if (box.fill) css.push(`background-color:${box.fill}`, `color:${inkOn(box.fill)}`);
  return css.join(';');
}
/** Every boxed paragraph of a document, for Viewing and paper. */
export function boxesOf(doc: JSONContent, styles?: DocStyles): Map<JSONContent, string> {
  const out = new Map<JSONContent, string>(), as = (n?: JSONContent): Para | null => (n ? { type: n.type ?? '', attrs: n.attrs ?? {} } : null);
  const walk = (n: JSONContent) => n.content?.forEach((c, i, all) => { if (c.attrs?.box) { const css = boxCss(as(c)!, as(all[i - 1]), as(all[i + 1]), styles); if (css) out.set(c, css); } if (c.type !== 'paragraph' && c.type !== 'heading') walk(c); });
  walk(doc);
  return out;
}
