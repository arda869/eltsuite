import { clearFlowOf, pushBlock, splitAt } from '../pageFlowDom';
import { shutOf, spotOf, stripsOf, readPlace, layerOf, zoneOf, type Env, type Place, type Sheet, type Spot, type Zone } from './place';
import './objects.css';

// Lays the things that stand free on the page (place.ts) and sends the words round them. One way for
// the editor, a document being read, Print and the PDF, so all four agree: each gives its blocks and its
// pages, and this gives back where every thing goes.
//
// Words go round a thing by empty gaps in their lines: a line that meets it is [words][gap][words]. In the
// editor the gaps are widgets (nothing in the shared text changes); on paper they are in the page itself.

type R = { top: number; bottom: number; left: number; right: number };
export type Gap = { at: number; w: number; nl: boolean };
/** What was done to one block, so the editor can do the same to its own. */
export type Laid = { el: HTMLElement; gaps: Gap[]; bands: { at: number; h: number }[]; push: number };
export type Flow = {
  root: HTMLElement;
  /** The blocks of the text, in order. Asked for again after each change. */
  blocks: () => HTMLElement[];
  /** A rectangle on screen in the flow's own px, from the text's left edge and top. */
  measure: (r: DOMRect) => R;
  /** The pages, with the words as they stand now. */
  sheets: () => Sheet[];
  env: Env;
  /** `copy`: the blocks belong to someone else (React, the editor), so work on copies of them. */
  copy: boolean;
};
export type Thing = { el: HTMLElement; p: Place; spot: Spot };

export const PLACED = '[data-place]';
// Inside these a thing stays in line: they lay out their own words.
const HOLDS = 'td, th, .tbox, [data-text-box], .doc-worksheet .doc-worksheet, .studio-form, .doc-section[data-columns="2"], .doc-section[data-columns="3"], .rev-box, .cd-key';
export const canStand = (el: Element) => !el.parentElement?.closest(HOLDS);
export const placedIn = (root: Element) => [...root.querySelectorAll<HTMLElement>(PLACED)].filter((el) => canStand(el) && !!el.parentElement?.getClientRects().length && !!readPlace(el.dataset.place) && !el.closest('.pl-copy'));
/** Below this width there is no room to go round things: they stand in line (a phone, a narrow window). */
export const ROOM = 440;

const TEXT = 'p, h1, h2, h3, h4, h5, h6';
const OPEN = 'ul, ol, li, li > div, blockquote, .para, .doc-section, section[data-doc-section], .task-body';
const SKIP = '.wrap-gap, [data-place], .ProseMirror-widget, .ProseMirror-separator, .ProseMirror-trailingBreak, script, style';
const ATOM = '[contenteditable="false"], .react-renderer, img, svg, canvas, input, select, button, textarea, .doc-tab, .ws-picture';
const usable = (el: Element) => el.getClientRects().length > 0 && !el.matches(SKIP) && !(el as HTMLElement).dataset?.noFlow;

// ------------------------------------------------------------------ a paragraph's words, by offset
type Bit = { from: number; to: number; node: Node; atom: boolean };
export type Words = { text: string; bits: Bit[]; words: [number, number][] };
/** A paragraph as one string, each thing in it one character, with where every character is. */
export function readWords(el: HTMLElement): Words {
  const bits: Bit[] = [];
  let text = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) { const t = (n as Text).data; if (t) { bits.push({ from: text.length, to: text.length + t.length, node: n, atom: false }); text += t; } return; }
    if (n.nodeType !== 1) return;
    const x = n as HTMLElement;
    if (x !== el) {
      if (x.matches(SKIP)) return;
      if (x.tagName === 'BR' || x.matches(ATOM)) { bits.push({ from: text.length, to: text.length + 1, node: x, atom: true }); text += x.tagName === 'BR' ? '\n' : '\uFFFC'; return; }
    }
    x.childNodes.forEach(walk);
  };
  walk(el);
  const words: [number, number][] = [];
  const re = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|\uFFFC|[^\s\uFFFC\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) words.push([m.index, m.index + m[0].length]);
  return { text, bits, words };
}
/** Where a character is in the page: a text node and an offset, or an element and a child's number. */
export function pointAt(w: Words, at: number, el?: HTMLElement): { node: Node; offset: number } | null {
  const b = w.bits.find((x) => at >= x.from && at < x.to) ?? w.bits[w.bits.length - 1];
  if (!b) return el ? { node: el, offset: 0 } : null;
  return b.atom ? { node: b.node.parentNode!, offset: [...b.node.parentNode!.childNodes].indexOf(b.node as ChildNode) + (at >= b.to ? 1 : 0) } : { node: b.node, offset: Math.min(at - b.from, (b.node as Text).length) };
}
export function gapEl(doc: Document, g: { w: number; nl: boolean }) {
  const s = doc.createElement('span');
  s.className = 'wrap-gap pl-live';
  s.contentEditable = 'false';
  s.setAttribute('aria-hidden', 'true');
  if (g.nl) s.append(doc.createElement('br'));
  const i = doc.createElement('i');
  i.style.width = `${g.w}px`;
  s.append(i);
  return s;
}

function wrapText(el: HTMLElement, zones: Zone[], measure: Flow['measure'], out: Laid) {
  const doc = el.ownerDocument, view = doc.defaultView ?? window;
  const cs = view.getComputedStyle(el), box = measure(el.getBoundingClientRect());
  const px = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
  const L = box.left + px('padding-left') + px('border-left-width'), RR = box.right - px('padding-right') - px('border-right-width');
  const line = px('line-height') || px('font-size') * 1.4;
  const range = doc.createRange();
  let w = readWords(el);
  const rect = (k: number): R | null => {
    const [a, b] = w.words[k], bit = w.bits.find((x) => a >= x.from && a < x.to)!;
    if (bit.atom) return measure((bit.node as Element).getBoundingClientRect());
    const end = w.bits.find((x) => b > x.from && b <= x.to)!;
    range.setStart(bit.node, a - bit.from);
    if (end.atom) range.setEndAfter(end.node); else range.setEnd(end.node, b - end.from);
    const r = [...range.getClientRects()].find((x) => x.width > 0.2) ?? range.getClientRects()[0];
    return r ? measure(r) : null;
  };
  const middle = (r: R) => (r.top + r.bottom) / 2;
  let cur = 0;
  if (!w.words.length) {
    // An empty line starts beside the thing, where its first word will be, or goes below it.
    const hit = zones.filter((z) => z.top < box.bottom - 1 && z.bottom > box.top + 1), strips = stripsOf(hit, L, RR);
    if (hit.length && strips.length) {
      if (strips[0][0] > L + 1) { const g = { at: 0, w: Math.floor(strips[0][0] - L), nl: false }; el.classList.add('pl-start'); el.prepend(gapEl(doc, g)); out.gaps.push(g); }
    } else if (hit.length) { const h = Math.max(...hit.map((z) => z.bottom)) - box.top; splitAt(el, 0, h); out.bands.push({ at: 0, h }); }
    return;
  }
  const last = Math.max(...zones.map((z) => z.bottom));
  for (let guard = 0; guard < 4000 && cur < w.words.length; guard++) {
    const r = rect(cur);
    if (!r) { cur++; continue; }
    const c = middle(r), half = Math.max(line, r.bottom - r.top) / 2, top = c - half, bottom = c + half;
    if (top >= last) break;
    const same = (k: number) => { const x = rect(k); return !!x && Math.abs(middle(x) - c) < half * 0.9; };
    const hit = zones.filter((z) => z.top < bottom - 1 && z.bottom > top + 1);
    if (hit.length) {
      const strips = cs.direction === 'rtl' ? [] : stripsOf(hit, L, RR);
      if (!strips.length) {
        const at = Math.max(0, top - measure(el.getBoundingClientRect()).top), h = Math.min(...hit.map((z) => z.bottom)) - top;
        splitAt(el, at, Math.max(2, h));
        out.bands.push({ at, h: Math.max(2, h) });
        // Nothing moved (the band is past the end): don't try again for ever.
        const moved = rect(cur);
        if (moved && Math.abs(middle(moved) - c) < 1) cur++;
        continue;
      }
      el.classList.add('pl-start');
      for (const [a, b] of shutOf(strips, L, RR)) {
        let k = cur;
        while (k < w.words.length && same(k) && rect(k)!.right <= a + 0.5) k++;
        if (k >= w.words.length || !same(k)) break;
        const x = rect(k)!.left, wide = (b >= RR - 0.5 ? RR - 1 : b) - x;
        if (wide <= 1) continue;
        const at = w.words[k][0], p = pointAt(w, at)!;
        const gap: Gap = { at, w: Math.floor(wide * 10) / 10, nl: false };
        let span = gapEl(doc, gap);
        if (p.node.nodeType === 3) {
          const t = p.node as Text;
          if (p.offset > 0) t.parentNode!.insertBefore(span, t.splitText(p.offset)); else t.parentNode!.insertBefore(span, t);
        } else p.node.insertBefore(span, p.node.childNodes[p.offset] ?? null);
        // The line above had room for the gap: a line break keeps it in this one.
        if (k === cur && cur > 0 && middle(measure(span.getBoundingClientRect())) < top) { gap.nl = true; const next = gapEl(doc, gap); span.replaceWith(next); span = next; }
        out.gaps.push(gap);
        w = readWords(el);
        if (!same(k)) break;
      }
    }
    // On to the next line.
    let k = cur + (hit.length ? 0 : 1);
    while (k < w.words.length && (same(k) || (rect(k) && middle(rect(k)!) < c))) k++;
    if (k === cur) { const x = rect(k); if (x && Math.abs(middle(x) - c) < half * 0.9) k++; }
    cur = k;
  }
}

function lay(flow: Flow, zones: Zone[], laid: Map<HTMLElement, Laid>, copies: Map<HTMLElement, HTMLElement>) {
  const visit = (el: HTMLElement) => {
    if (!usable(el) || el.matches('.pl-copy')) return;
    if (el.matches(OPEN)) { ([...el.children] as HTMLElement[]).forEach(visit); return; }
    const r = flow.measure(el.getBoundingClientRect());
    const near = zones.filter((z) => z.top < r.bottom - 0.5 && z.bottom > r.top + 0.5);
    if (!near.length) return;
    const out: Laid = laid.get(el) ?? { el, gaps: [], bands: [], push: 0 };
    laid.set(el, out);
    // A thing with parts to click or fill in is never copied: it goes below instead.
    if (el.matches(TEXT) && !(flow.copy && [...el.querySelectorAll('input, select, textarea, button')].some((x) => !x.closest(PLACED)) && !el.isContentEditable)) {
      let on = el;
      if (flow.copy) {
        on = el.cloneNode(true) as HTMLElement;
        on.querySelectorAll('.wrap-gap, [data-place], .ProseMirror-trailingBreak').forEach((x) => { if (!x.matches('.ProseMirror-trailingBreak')) x.remove(); });
        on.classList.add('pl-copy');
        el.classList.add('pl-hidden');
        el.after(on);
        copies.set(el, on);
      }
      // Lower zones can be met once upper ones have made it longer.
      wrapText(on, zones.filter((z) => z.bottom > r.top + 0.5), flow.measure, out);
      if (flow.copy && !out.gaps.length && !out.bands.length) { on.remove(); el.classList.remove('pl-hidden'); copies.delete(el); laid.delete(el); }
      return;
    }
    for (let i = 0; i < 20; i++) {
      const now = flow.measure(el.getBoundingClientRect());
      const hit = zones.find((z) => z.top < now.bottom - 0.5 && z.bottom > now.top + 0.5 && (z.full || (z.left < now.right - 0.5 && z.right > now.left + 0.5)));
      if (!hit) break;
      pushBlock(el, hit.bottom - now.top);
      out.push += hit.bottom - now.top;
    }
  };
  flow.blocks().forEach(visit);
}

/** Takes the gaps out of a page of ours, and joins its words again. */
function undo(laid: Map<HTMLElement, Laid>, copies: Map<HTMLElement, HTMLElement>) {
  for (const [el, copy] of copies) { copy.remove(); el.classList.remove('pl-hidden'); if (!el.getAttribute('class')) el.removeAttribute('class'); }
  for (const { el } of laid.values()) {
    if (!copies.has(el)) { el.querySelectorAll('.wrap-gap').forEach((g) => g.remove()); el.normalize(); }
    unbend(el);
  }
  laid.clear();
  copies.clear();
}
function unbend(el: HTMLElement) { el.classList.remove('pl-start'); clearFlowOf(el); }

/** The block a thing belongs to: its own paragraph, or the next block for one that is a block itself. */
export function anchorOf(el: HTMLElement): { el: HTMLElement; end: boolean } | null {
  const own = el.parentElement?.closest<HTMLElement>(TEXT);
  if (own) return { el: own, end: false };
  for (let n = el.nextElementSibling as HTMLElement | null; n; n = n.nextElementSibling as HTMLElement | null) if (!n.matches(SKIP) && !n.matches('.pl-copy') && !n.dataset.noFlow && n.getClientRects().length) return { el: n, end: false };
  for (let n = el.previousElementSibling as HTMLElement | null; n; n = n.previousElementSibling as HTMLElement | null) if (!n.matches(SKIP) && !n.matches('.pl-copy') && !n.dataset.noFlow && n.getClientRects().length) return { el: n, end: true };
  return el.parentElement ? { el: el.parentElement, end: false } : null;
}

/** Lays everything out. The page is left as it was for `copy` flows unless `keep`; the caller puts what
 * comes back in place (placeThings), after doing `laid` to its own blocks when it needs to. */
export function layThings(flow: Flow, keep: boolean): { things: Thing[]; laid: Laid[]; undo: () => void } {
  const { root, measure, env } = flow;
  const found = placedIn(root);
  const things: Thing[] = [];
  const laid = new Map<HTMLElement, Laid>(), copies = new Map<HTMLElement, HTMLElement>();
  if (!found.length) return { things, laid: [], undo: () => undefined };
  root.classList.add('pl-on');
  // Each thing's own size, on its own, before anything moves.
  for (const el of found) {
    const p = readPlace(el.dataset.place)!;
    if (p.w && !el.matches('.node-picture, .node-docShape, .pic-rendered, span')) el.style.width = `${env.paged ? p.w : Math.min(p.w, env.width)}px`;
    const was = el.style.transform;
    el.style.transform = 'none';
    const r = measure(el.getBoundingClientRect());
    el.style.transform = was;
    things.push({ el, p, spot: { page: 0, x: 0, y: 0, w: Math.max(1, r.right - r.left), h: Math.max(1, r.bottom - r.top) } });
  }
  root.classList.add('pl-measure');
  const anchors = things.map((t) => anchorOf(t.el));
  let last = '';
  let zones: Zone[] = [];
  for (let i = 0; i < 12; i++) {
    const sheets = flow.sheets();
    zones = [];
    things.forEach((t, k) => {
      const a = anchors[k], on = a && (copies.get(a.el) ?? a.el);
      const r = on ? measure(on.getBoundingClientRect()) : { top: 0, bottom: 0 };
      const top = a?.end ? r.bottom : r.top - (a ? laid.get(a.el)?.push ?? 0 : 0);
      // Where two things keep moving each other's paragraph they stop: the words go round them where they are.
      if (i < 9) t.spot = spotOf(t.p, t.spot, Math.max(0, top), sheets, env);
      const z = zoneOf(t.p, t.spot, sheets, env, i < 9 ? Math.max(0, top) : 0);
      if (z) zones.push(z);
    });
    zones.sort((a, b) => a.top - b.top);
    const key = JSON.stringify(zones.map((z) => [z.page, Math.round(z.top), Math.round(z.bottom), Math.round(z.left)]));
    if (key === last || (!i && !zones.length)) break;
    last = key;
    undo(laid, copies);
    lay(flow, zones, laid, copies);
  }
  root.classList.remove('pl-measure');
  const list = [...laid.values()].filter((l) => l.gaps.length || l.bands.length || l.push);
  const back = () => undo(laid, copies);
  if (flow.copy && !keep) back();
  return { things, laid: list, undo: back };
}

/** Does to a block what was worked out for it on a copy (the gaps are the caller's to draw). */
export function bend(l: Laid) {
  if (l.push) pushBlock(l.el, l.push);
  for (const b of l.bands) splitAt(l.el, b.at, b.h);
  if (l.gaps.length) l.el.classList.add('pl-start');
}

/** Puts each thing in its place. `at` gives its left and top in the flow's px (as `measure` reads them). */
export function placeThings(things: Thing[], measure: Flow['measure'], at: (s: Spot) => { x: number; y: number }) {
  for (const { el, p, spot } of things) {
    const want = at(spot), st = el.style;
    st.transform = 'none';
    st.left = st.top = '0px';
    const r = measure(el.getBoundingClientRect());
    st.left = `${want.x - r.left}px`;
    st.top = `${want.y - r.top}px`;
    st.zIndex = String(layerOf(p));
    st.transform = p.rot ? `rotate(${p.rot}deg)` : '';
    el.classList.toggle('pl-behind', p.wrap === 'behind');
  }
}
/** Everything back in line. */
export function clearThings(root: HTMLElement) {
  root.classList.remove('pl-on', 'pl-measure');
  root.querySelectorAll('.pl-copy').forEach((x) => x.remove());
  root.querySelectorAll<HTMLElement>('.pl-hidden, .pl-start').forEach((x) => x.classList.remove('pl-hidden', 'pl-start'));
  root.querySelectorAll<HTMLElement>(PLACED).forEach((el) => { for (const k of ['left', 'top', 'z-index', 'transform', 'width']) el.style.removeProperty(k); });
}
