import type { DPage, El } from './model';
import { bounds } from './geometry';
import { clippedLines, hasWords, wordsHeight, type Measure } from './textFit';
import { SIZES } from './units';
import { mediaOf } from './styles';

// A resized copy (D01): the pages fitted into a new size, every thing scaled by the same amount so
// nothing is stretched (faces, diagrams and charts keep their shape), with new ids. Nothing here
// writes anything: the copy is only saved when the teacher makes it (ResizeDialog), as a new file.

export const RESIZE_SIZES = (['a4', 'a4l', 'a3', 'square', 'slide'] as const).map((k) => SIZES.find((s) => s.k === k)!);
export const MIN_SIDE = 64;
export const MAX_SIDE = 8192;

export type ResizeOptions = {
  w: number;
  h: number;
  // Words are never made smaller than this (page pixels); a box wraps them again instead.
  minText: number;
  // Full-page pictures and edge-to-edge bands reach the new edges. Pictures are cropped, never stretched.
  fill: boolean;
  newId: () => string;
  measure: Measure;
};
export type ResizeWarning = { page: string; id: string; rule: 'clip' | 'outside' | 'min-text'; lines?: string[] };
export type ResizedCopy = { pages: DPage[]; els: El[]; warnings: ResizeWarning[]; media: string[] };

const SCALED = ['w', 'h', 'size', 'radius', 'sw', 'outline', 'border', 'gap', 'amount'] as const;
// What a thing is drawn with when it has no size of its own (the same numbers as render.ts). They
// scale with the page too, so a cover hides as much of what is under it on a larger page as it did
// before, writing lines keep their share of the box, and a drawn line keeps its weight.
function implied(e: El): Partial<Record<(typeof SCALED)[number], number>> {
  if (e.t === 'cover') {
    const mode = e.mode ?? 'blur';
    return { radius: 8, ...(mode === 'blur' ? { amount: 14 } : mode === 'pixel' ? { amount: 16 } : {}) };
  }
  if (e.t === 'lines') return { gap: 28, sw: 1 };
  if (e.t === 'path') return { sw: 6 };
  return {};
}
const round = (n: number) => Math.round(n * 100) / 100;
const okSide = (n: number) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE;

// The part of a picture to show so it covers a frame of the given shape: the middle of what it shows
// now, as large as the picture allows.
export function coverCrop(e: El, frameW: number, frameH: number) {
  const iw = e.iw ?? 0;
  const ih = e.ih ?? 0;
  if (!(iw > 0 && ih > 0)) return e.crop;
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const cx = (c.x + c.w / 2) * iw;
  const cy = (c.y + c.h / 2) * ih;
  const want = frameW / frameH;
  let w = Math.min(iw, ih * want);
  let h = w / want;
  if (h > ih) (h = ih), (w = h * want);
  const x = Math.max(0, Math.min(iw - w, cx - w / 2));
  const y = Math.max(0, Math.min(ih - h, cy - h / 2));
  return { x: x / iw, y: y / ih, w: w / iw, h: h / ih };
}

export function resizedCopy(pages: DPage[], els: El[], o: ResizeOptions): ResizedCopy {
  if (!pages.length) throw Error('Choose a page');
  if (!okSide(o.w) || !okSide(o.h)) throw Error('Invalid page size');
  if (!(Number.isFinite(o.minText) && o.minText > 0)) throw Error('Invalid text size');
  if (!pages.every((p) => [p.w, p.h].every((n) => Number.isFinite(n) && n > 0))) throw Error('Invalid page size');
  const ids = new Set(pages.map((p) => p.id));
  const mine = els.filter((e) => ids.has(e.page));
  if (!mine.every((e) => [e.x, e.y, e.w, e.h].every(Number.isFinite))) throw Error('Invalid selection');
  const used = new Set([...pages.map((p) => p.id), ...els.flatMap((e) => [e.id, e.group ?? ''])]);
  const fresh = () => {
    const id = o.newId();
    if (typeof id !== 'string' || !id || used.has(id)) throw Error('Choose a fresh ID');
    used.add(id);
    return id;
  };
  const W = o.w;
  const H = o.h;
  const pageIds = new Map(pages.map((p) => [p.id, fresh()]));
  const groups = new Map<string, string>();
  const warnings: ResizeWarning[] = [];
  const media = new Set<string>();
  const outPages: DPage[] = [];
  const outEls: El[] = [];
  pages.forEach((p, order) => {
    const k = Math.min(W / p.w, H / p.h);
    const dx = (W - p.w * k) / 2;
    const dy = (H - p.h * k) / 2;
    const page: DPage = { ...structuredClone(p), id: pageIds.get(p.id)!, w: W, h: H, order };
    if (p.guides) page.guides = { x: (p.guides.x ?? []).map((g) => round(dx + g * k)), y: (p.guides.y ?? []).map((g) => round(dy + g * k)) };
    // A page made in bulk stays tied to its template only if the template comes too.
    if (p.bulk) {
      if (pageIds.has(p.bulk.from)) page.bulk = { ...p.bulk, from: pageIds.get(p.bulk.from)! };
      else delete page.bulk;
    }
    outPages.push(page);
    for (const source of mine.filter((e) => e.page === p.id).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id))) {
      const e = structuredClone(source) as El;
      e.id = fresh();
      e.page = page.id;
      if (e.group) {
        if (!groups.has(e.group)) groups.set(e.group, fresh());
        e.group = groups.get(e.group);
      }
      const flat = !source.rot;
      const fullPage = flat && source.x <= 1 && source.y <= 1 && source.x + source.w >= p.w - 1 && source.y + source.h >= p.h - 1;
      const across = flat && source.x <= 1 && source.x + source.w >= p.w - 1;
      const down = flat && source.y <= 1 && source.y + source.h >= p.h - 1;
      e.x = round(dx + source.x * k);
      e.y = round(dy + source.y * k);
      const drawnWith = k === 1 ? {} : implied(source);
      for (const prop of SCALED) {
        const from = Number.isFinite(source[prop]) ? (source[prop] as number) : drawnWith[prop];
        if (from != null) (e as Record<string, unknown>)[prop] = round(from * k);
      }
      if (Number.isFinite(source.ax)) e.ax = round(dx + source.ax! * k);
      if (Number.isFinite(source.ay)) e.ay = round(dy + source.ay! * k);
      if (o.fill) {
        if (e.t === 'image' && fullPage) {
          // A full-page picture covers the new page; the picture is cropped to the new shape.
          Object.assign(e, { x: 0, y: 0, w: W, h: H });
          const crop = coverCrop(source, W, H);
          if (crop) e.crop = crop;
        } else if (e.t === 'shape' && e.shape === 'rect' && !e.text) {
          // A band or a background reaches the edges it reached before.
          if (across) (e.x = 0), (e.w = W);
          if (down) (e.y = 0), (e.h = H);
        }
      }
      // Words: never below the smallest size chosen; text boxes wrap again at their new width.
      if (hasWords(e) || e.t === 'wordbank') {
        const base = source.size ?? (e.t === 'wordbank' ? 18 : 22);
        if (base * k < o.minText) {
          e.size = round(Math.max(o.minText, base * k));
          warnings.push({ page: page.id, id: e.id, rule: 'min-text' });
        } else e.size = round(base * k);
      }
      if (e.t === 'text' && hasWords(e)) e.h = wordsHeight(e, e.w, o.measure);
      const cut = clippedLines(e, { w: W, h: H }, o.measure);
      if (cut.length) warnings.push({ page: page.id, id: e.id, rule: 'clip', lines: cut });
      const b = bounds([e]);
      const offPoint = e.t === 'label' && e.ax != null && (e.ax < -0.5 || e.ax > W + 0.5 || (e.ay ?? 0) < -0.5 || (e.ay ?? 0) > H + 0.5);
      if (!cut.length && (b.x < -0.5 || b.y < -0.5 || b.x + b.w > W + 0.5 || b.y + b.h > H + 0.5 || offPoint)) warnings.push({ page: page.id, id: e.id, rule: 'outside' });
      // Its pictures, a cut-out's original and mask included, are copied into the new file.
      for (const m of mediaOf(e)) media.add(m);
      outEls.push(e);
    }
  });
  return { pages: outPages, els: outEls, warnings, media: [...media] };
}
