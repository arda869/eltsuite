import type { DMeta, DPage, El } from './model';

// Saved versions and comments (D08), with no saving or drawing: checked in Node.
//
// Undo takes back your own changes while a design is open. A saved version stays with the design:
// every page and thing as they were, under a name. It is never put back over the design; it opens as
// a new copy, so the latest design is always intact.

export type Snapshot = { pages: DPage[]; els: El[]; meta: Pick<DMeta, 'accent' | 'print' | 'styles' | 'palettes' | 'pairs' | 'logos' | 'from'> };
export type VersionInfo = { id: string; name: string; at: number; by: string; byName: string; pages: number; things: number; parts: number };

// A database record holds up to 1 MB: a version is kept in parts small enough for any words.
export const PART_CHARS = 240_000;

export function snapshot(pages: DPage[], els: El[], meta: DMeta): Snapshot {
  const keep = new Set(pages.map((p) => p.id));
  return JSON.parse(JSON.stringify({
    pages: [...pages].sort((a, b) => a.order - b.order),
    els: els.filter((e) => keep.has(e.page)),
    meta: { accent: meta.accent, print: meta.print, styles: meta.styles, palettes: meta.palettes, pairs: meta.pairs, logos: meta.logos, from: meta.from },
  }));
}

export function packVersion(s: Snapshot): string[] {
  const json = JSON.stringify(s);
  const out: string[] = [];
  for (let i = 0; i < json.length; i += PART_CHARS) out.push(json.slice(i, i + PART_CHARS));
  return out.length ? out : ['{}'];
}

export function unpackVersion(parts: string[]): Snapshot {
  const s = JSON.parse(parts.join('')) as Snapshot;
  if (!Array.isArray(s.pages) || !Array.isArray(s.els)) throw Error('Not a saved version');
  return s;
}

// A version made into a new design: new ids for its pages, things and groups, so nothing in it can
// touch the design it came from. The pictures it uses are listed, to copy into the new file.
export function versionCopy(s: Snapshot, newId: () => string): { pages: DPage[]; els: El[]; media: string[] } {
  const ids = new Map<string, string>();
  const pages = s.pages.map((p, i) => {
    const id = newId();
    ids.set(p.id, id);
    return { ...structuredClone(p), id, order: i };
  });
  const groups = new Map<string, string>();
  const media = new Set<string>();
  const els: El[] = [];
  for (const e of s.els) {
    const page = ids.get(e.page);
    if (!page) continue;
    const c = { ...structuredClone(e), id: newId(), page };
    if (c.group) {
      if (!groups.has(c.group)) groups.set(c.group, newId());
      c.group = groups.get(c.group);
    }
    if (c.t === 'image' && c.img) media.add(c.img);
    if (c.cut?.src) media.add(c.cut.src);
    if (c.cut?.mask) media.add(c.cut.mask);
    if (c.t === 'figure' && c.figure?.kind === 'map' && c.figure.backgroundImage) media.add(c.figure.backgroundImage);
    els.push(c);
  }
  return { pages, els, media: [...media] };
}

// ------------------------------------------------------------------ comments

// A comment pinned to a thing keeps its place on the thing (`fx`, `fy`: parts of its box), so it
// follows the thing when it moves, grows or turns. Where it was on the page (`x`, `y`) is kept too:
// if the thing is deleted, the comment stays on its page; if the page goes, it says which it was.
export type Anchor = { page: string; el?: string; fx: number; fy: number; x: number; y: number; n?: number };
export type DComment = { id: string; by: string; name: string; text: string; at: number; done?: boolean; parent?: string; anchor?: Anchor };

export function anchorFor(page: string, at: { x: number; y: number }, el?: El, n?: number): Anchor {
  if (!el) return { page, fx: 0, fy: 0, x: Math.round(at.x), y: Math.round(at.y), n };
  // The point in the thing's own box, before it was turned.
  const cx = el.x + el.w / 2;
  const cy = el.y + el.h / 2;
  const a = (-(el.t === 'label' ? 0 : el.rot ?? 0) * Math.PI) / 180;
  const lx = (at.x - cx) * Math.cos(a) - (at.y - cy) * Math.sin(a);
  const ly = (at.x - cx) * Math.sin(a) + (at.y - cy) * Math.cos(a);
  const r = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
  return { page, el: el.id, fx: r(lx / el.w + 0.5), fy: r(ly / el.h + 0.5), x: Math.round(at.x), y: Math.round(at.y), n };
}

export type Pin = { page: string | null; x: number; y: number; gone: '' | 'thing' | 'page'; pageNo: number };
export function pinOf(a: Anchor, els: El[], pages: DPage[]): Pin {
  const el = a.el ? els.find((e) => e.id === a.el) : undefined;
  const page = pages.find((p) => p.id === (el?.page ?? a.page));
  const pageNo = page ? pages.indexOf(page) + 1 : a.n ?? 0;
  if (!page) return { page: null, x: a.x, y: a.y, gone: 'page', pageNo };
  if (!el) return { page: page.id, x: a.x, y: a.y, gone: a.el ? 'thing' : '', pageNo };
  const cx = el.x + el.w / 2;
  const cy = el.y + el.h / 2;
  const t = ((el.t === 'label' ? 0 : el.rot ?? 0) * Math.PI) / 180;
  const lx = (a.fx - 0.5) * el.w;
  const ly = (a.fy - 0.5) * el.h;
  return { page: page.id, x: cx + lx * Math.cos(t) - ly * Math.sin(t), y: cy + lx * Math.sin(t) + ly * Math.cos(t), gone: '', pageNo };
}

// Threads with their replies, newest thread last, and which are open.
export function threads(list: DComment[]): { top: DComment; replies: DComment[] }[] {
  const byParent = new Map<string, DComment[]>();
  for (const c of list) if (c.parent) byParent.set(c.parent, [...(byParent.get(c.parent) ?? []), c]);
  return list.filter((c) => !c.parent).sort((a, b) => a.at - b.at).map((top) => ({ top, replies: (byParent.get(top.id) ?? []).sort((a, b) => a.at - b.at) }));
}
