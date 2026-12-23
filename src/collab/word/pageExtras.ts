import type { JSONContent } from '@tiptap/react';
import { linesOf } from '../pagination';
import type { Layout } from '../documentLayout';

// What a page has besides its text: a watermark, a border, line numbers, and words split at the end of a line. One
// drawing serves the Pages view, Print, the PDF and the little page in Page setup.
export type Watermark = { text?: string; src?: string; alt?: string; /** Who made the picture, small at the foot of the page. */ credit?: string; /** Across the page, not from corner to corner. */ flat?: boolean };
export type BorderLine = 'solid' | 'double' | 'dashed' | 'dotted';
export type PageBorder = { line: BorderLine; pt: number; color: string };
/** `every` 1, 5 or 10; from 1 again on each page, or on through the document. */
export type LineNumbers = { every: number; each: 'page' | 'doc' };
export const BORDER_LINES: Record<BorderLine, string> = { solid: 'Line', double: 'Double line', dashed: 'Dashes', dotted: 'Dots' };
export const LANGUAGES = [['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['tr', 'Turkish'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['pl', 'Polish'], ['cs', 'Czech'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['el', 'Greek'], ['sv', 'Swedish'], ['da', 'Danish'], ['nb', 'Norwegian'], ['fi', 'Finnish'], ['hu', 'Hungarian'], ['ro', 'Romanian']] as const;
export const langOf = (l?: Pick<Layout, 'language'>) => (l?.language && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(l.language) ? l.language : null);

const hex = (c: unknown) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
export function readWatermark(v: unknown): Watermark | null {
  const w = v as Watermark | null | undefined, text = typeof w?.text === 'string' ? w.text.trim().slice(0, 60) : '', src = typeof w?.src === 'string' ? w.src : '';
  return text ? { text, ...(w!.flat ? { flat: true } : {}) } : src ? { src, ...(w!.alt ? { alt: String(w!.alt) } : {}), ...(w!.credit ? { credit: String(w!.credit).slice(0, 200) } : {}) } : null;
}
export function readBorder(v: unknown): PageBorder | null {
  const b = v as PageBorder | null | undefined;
  return b && Object.hasOwn(BORDER_LINES, b.line) ? { line: b.line, pt: Math.max(0.5, Math.min(6, Number(b.pt) || 1)), color: hex(b.color) ?? '#262420' } : null;
}
export function readLines(v: unknown): LineNumbers | null {
  const n = v as LineNumbers | null | undefined;
  return n && Number(n.every) >= 1 ? { every: Math.min(100, Math.round(Number(n.every))), each: n.each === 'doc' ? 'doc' : 'page' } : null;
}
export const hasExtras = (l?: Partial<Layout> | null) => !!l && !!(readWatermark(l.watermark) || readBorder(l.pageBorder) || readLines(l.lineNumbers));

// ------------------------------------------------------------------------------------------ the watermark and the border
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
let pen: CanvasRenderingContext2D | null = null;
const wide = (text: string, font: string) => { pen ??= document.createElement('canvas').getContext('2d'); if (!pen) return text.length * 0.6; pen.font = `700 100px ${font}`; return pen.measureText(text).width / 100; };
const MARK = '#77716b', FAINT = 0.2;
/** How far the border is from the edge of the page: 24 pt, or less where the margins are narrower. */
export const borderInset = (m: { top: number; bottom: number; left: number; right: number }) => Math.min(32, Math.max(8, Math.min(m.top, m.bottom, m.left, m.right) / 2));
export type Picture = { url: string; w?: number; h?: number };
/** The watermark and the border of one page, behind its text. */
export function pageSvg(l: Layout, w: number, h: number, m: { top: number; bottom: number; left: number; right: number }, picture?: Picture | null): string {
  const mark = readWatermark(l.watermark), border = readBorder(l.pageBorder), parts: string[] = [];
  if (!mark && !border) return '';
  if (mark?.text) {
    // It stays inside the page whatever its length: from corner to corner its height counts too.
    const font = `'${l.font.replace(/['"<\\]/g, '')}', Georgia, serif`, r = wide(mark.text, font), short = Math.min(w, h);
    const size = Math.min(short * 0.24, mark.flat ? (w * 0.8) / r : (short * 0.86 * Math.SQRT2) / (r + 1));
    parts.push(`<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="central" font-family="${esc(font)}" font-weight="700" font-size="${size.toFixed(1)}" fill="${MARK}" fill-opacity="${FAINT}"${mark.flat ? '' : ` transform="rotate(-45 ${w / 2} ${h / 2})"`}>${esc(mark.text)}</text>`);
  } else if (mark?.src && picture?.url) {
    parts.push(`<image href="${esc(picture.url)}" x="${w * 0.2}" y="${h * 0.2}" width="${w * 0.6}" height="${h * 0.6}" preserveAspectRatio="xMidYMid meet" opacity="${FAINT}"/>`);
    if (mark.credit) parts.push(`<text x="${w / 2}" y="${h - (border ? borderInset(m) + 6 : 12)}" text-anchor="middle" font-family="Karla, sans-serif" font-size="8" fill="#66615b">${esc(mark.credit)}</text>`);
  }
  if (border) {
    const px = (border.pt * 96) / 72, at = borderInset(m), box = (i: number, t: number, more = '') => `<rect x="${i}" y="${i}" width="${w - 2 * i}" height="${h - 2 * i}" fill="none" stroke="${border.color}" stroke-width="${t}"${more}/>`;
    if (border.line === 'double') parts.push(box(at, px), box(at + px * 2 + 1, px));
    else parts.push(box(at, px, border.line === 'dashed' ? ` stroke-dasharray="${px * 4} ${px * 3}"` : border.line === 'dotted' ? ` stroke-dasharray="0 ${px * 2.2}" stroke-linecap="round"` : ''));
  }
  return `<svg class="pg-extras" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
}
/** The watermark's picture, loaded, for paper: a data address, so it can be drawn anywhere. */
export async function markPicture(l: Layout, space: string): Promise<Picture | null> {
  const src = readWatermark(l.watermark)?.src;
  if (!src) return null;
  try {
    const [{ flattenTask, collectPictures }, { sheetPictures }] = await Promise.all([import('../../lib/worksheet'), import('../../lib/sheetMedia')]);
    const content: JSONContent = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src } }] }] };
    const items = [{ kind: 'task' as const, task: flattenTask({ title: '', content }) }], got = (await sheetPictures(space, items))[collectPictures(items)[0]?.key ?? ''];
    return got ? { url: got.data, w: got.w, h: got.h } : null;
  } catch { return null; }
}
/** A page's background as a picture, `scale` dots to a pixel (the PDF, and a watermark picture for the Word file). */
export async function pageCanvas(svg: string, w: number, h: number, scale: number, paper: string | null): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  if (paper) { ctx.fillStyle = paper; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  if (svg) {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

// ------------------------------------------------------------------------------------------ line numbers
export type Line = { top: number; bottom: number; /** The left edge of its column. */ left: number };
// Text in tables, contents, notes and tasks has no numbers, and nor has a paragraph left out by hand.
const SKIP = 'table, nav, aside, figure, .doc-ends, .doc-key, .doc-notes, .doc-worksheet, .studio-form, .task-title, .ref, .wc, [data-no-lines], .pg-hf, .hfx, .doc-textbox, .doc-title';
/** Every line that takes a number, in the order it is read. `at` turns the screen's places into the page's own. */
export function textLinesIn(root: ParentNode, at: (r: DOMRect) => { top: number; bottom: number; left: number }): Line[] {
  const out: Line[] = [], cols = new Map<Element, { left: number; step: number }>();
  root.querySelectorAll<HTMLElement>('p, h1, h2, h3, h4, h5, h6').forEach((el) => {
    if (el.closest(SKIP) || !el.getClientRects().length) return;
    const flow = el.closest('[data-columns], section[data-doc-section], .pgx-flow, .doc-export, .cd-view, .ProseMirror') ?? (root.nodeType === 1 ? (root as HTMLElement) : el.parentElement!);
    let col = cols.get(flow);
    if (!col) {
      const cs = getComputedStyle(flow), n = Number(cs.columnCount) || 1, r = flow.getBoundingClientRect(), pad = parseFloat(cs.paddingLeft) || 0, width = (flow as HTMLElement).offsetWidth || r.width, scale = r.width / width || 1, inner = (width - pad - (parseFloat(cs.paddingRight) || 0)) * scale;
      col = { left: r.left + pad * scale, step: n > 1 ? (inner + (parseFloat(cs.columnGap) || 0) * scale) / n : 0 };
      cols.set(flow, col);
    }
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    let rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 1);
    if (!rects.length) rects = [el.getClientRects()[0]].filter((r) => r.height > 4) as DOMRect[]; // an empty line has a number too
    const by = new Map<number, DOMRect[]>();
    for (const r of rects) { const i = col.step ? Math.max(0, Math.floor((r.left - col.left + 1) / col.step)) : 0; by.set(i, [...(by.get(i) ?? []), r]); }
    for (const i of [...by.keys()].sort((a, b) => a - b)) {
      const left = at({ left: col.left + i * col.step, top: 0, bottom: 0 } as DOMRect).left;
      for (const l of linesOf(by.get(i)!.map((r) => ({ ...at(r), width: r.width })))) out.push({ ...l, left });
    }
  });
  return out;
}
/** The numbers that show, each at its line. `page` says which page a line is on. */
export function numberLines<T extends Line>(lines: T[], set: LineNumbers, page: (l: T) => number): (T & { n: number; page: number })[] {
  let n = 0, last = -1;
  return lines.flatMap((l) => { const p = page(l); if (set.each === 'page' && p !== last) n = 0; last = p; n++; return n % set.every ? [] : [{ ...l, n, page: p }]; });
}
/** How far to the left of the text a number ends, in px. */
export const LINE_GAP = 20;
export const lineCss = '.pg-ln{position:absolute;width:40px;text-align:right;font-size:8pt;color:#66615b;display:flex;align-items:center;justify-content:flex-end;line-height:1}.pg-extras{position:absolute;left:0;top:0;width:100%;height:100%}';
export const lineSpan = (l: { top: number; bottom: number; left: number; n: number }, dx = 0, dy = 0) => `<span class="pg-ln" style="left:${(l.left + dx - LINE_GAP - 40).toFixed(1)}px;top:${(l.top + dy).toFixed(1)}px;height:${(l.bottom - l.top).toFixed(1)}px">${l.n}</span>`;

// ------------------------------------------------------------------------------------------ words split at the end of a line
/** The browser splits the words itself, by the document's language. Headings, tables and tasks stay as they are. */
export const hyphenCss = (at: string) => `${at} :is(p, li){hyphens:auto;-webkit-hyphens:auto} ${at} :is(table, nav, .doc-worksheet, .studio-form) :is(p, li){hyphens:manual;-webkit-hyphens:manual}`;
/** Whether this browser can split words in a language. */
export function canHyphenate(lang: string): boolean {
  const box = document.createElement('div');
  box.lang = lang; box.textContent = 'internationalisation representation information';
  box.style.cssText = 'position:absolute;visibility:hidden;width:20px;font:16px serif;hyphens:auto;-webkit-hyphens:auto';
  document.body.append(box);
  const tall = box.offsetHeight; box.style.hyphens = 'manual'; box.style.setProperty('-webkit-hyphens', 'manual');
  const plain = box.offsetHeight; box.remove();
  return tall > plain;
}
/** The PDF's text is drawn word by word, so the hyphens the browser adds are written in where it split a word. */
export function writeHyphens(root: HTMLElement) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walk.nextNode()) if (walk.currentNode.parentElement && getComputedStyle(walk.currentNode.parentElement).hyphens === 'auto') texts.push(walk.currentNode as Text);
  const cuts: [Text, number[]][] = [], range = document.createRange();
  for (const t of texts) {
    const s = t.data, at: number[] = [];
    let top = -1e6;
    for (let i = 0; i < s.length; i++) {
      if (!/[\p{L}\p{M}]/u.test(s[i])) { top = -1e6; continue; }
      range.setStart(t, i); range.setEnd(t, i + 1);
      const r = range.getClientRects(), y: number = r[r.length - 1]?.top ?? top;
      if (top > -1e6 && y - top > 4) at.push(i);
      top = y;
    }
    if (at.length) cuts.push([t, at]);
  }
  for (const [t, at] of cuts) { let s = t.data; for (const i of at.reverse()) s = s.slice(0, i) + '-​' + s.slice(i); t.data = s; }
}
