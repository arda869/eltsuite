import type { JSONContent } from '@tiptap/react';
import { nextStop } from './DocumentStructure';
import { documentTableCss } from '../lib/tableModel';
import { pageMetrics, type Layout } from './documentLayout';
import { paginate } from './pagination';
import { mapFlow } from './pageFlowDom';
import { putThing, thingsOnPaper, type PageThing } from './word/things';
import { layerOf } from './objects/place';
import { fillRunning, footerDistance, hasField, headerDistance, idsAt, isEmptyRun, keyFor, roomFor, runningIn, type RunCtx, type RunIds, type Running } from './running';

// Headers and footers on paper: made ready for Print, the PDF and the Word file, and, for Print, the
// document laid out page by page, so each page has its own header and footer as on screen.

export type RunPaper = { layout: Layout; running: Running; ctx: RunCtx; png: Uint8Array | null };
export const needsLogo = (layout?: Layout) => !!layout && Object.values(runningIn(layout)).some((j) => hasField(j, 'logo'));
const PIC_WIDTH: Record<string, number> = { s: 180, m: 300, l: 460 };

// The document's headers and footers with their pictures loaded, and what their fields say.
export async function runPaper(layout: Layout, about: { title: string; author?: string; space?: string; logo?: { png: Uint8Array; dataUrl?: string; w: number; h: number } | null }): Promise<RunPaper> {
  const running = structuredClone(Object.fromEntries(Object.entries(runningIn(layout)).filter(([, j]) => !isEmptyRun(j)))) as Running;
  let logo = about.logo ?? null;
  if (!logo && needsLogo(layout)) logo = await import('../lib/brand').then((m) => m.orgMark()).catch(() => null);
  const dataUrl = logo && ('dataUrl' in logo && logo.dataUrl ? logo.dataUrl : 'data:image/png;base64,' + btoa(Array.from(logo.png, (b) => String.fromCharCode(b)).join('')));
  const m = pageMetrics(layout), full = m.w - m.m.left - m.m.right;
  const pictures: JSONContent[] = [];
  const walk = (n: JSONContent) => { if (n.type === 'picture' && n.attrs?.src) pictures.push(n); else n.content?.forEach(walk); };
  Object.values(running).forEach(walk);
  if (pictures.length) {
    const [{ flattenTask, collectPictures }, { sheetPictures }] = await Promise.all([import('../lib/worksheet'), import('../lib/sheetMedia')]);
    for (const n of pictures) {
      const items = [{ kind: 'task' as const, task: flattenTask({ title: '', content: { type: 'doc', content: [{ type: 'paragraph', content: [structuredClone(n)] }] } }) }];
      const got = (await sheetPictures(about.space ?? '', items).catch(() => ({} as Awaited<ReturnType<typeof sheetPictures>>)))[collectPictures(items)[0]?.key ?? ''];
      const a = n.attrs!, width = Math.min(full, Number(a.w) || (a.size === 'full' ? full : PIC_WIDTH[String(a.size ?? 'm')] ?? 300));
      n.type = 'image';
      n.attrs = got ? { src: got.data, alt: String(a.alt ?? ''), runW: Math.round(width), runH: Math.round(Number(a.h) || (width * got.h) / Math.max(1, got.w)) } : { src: '', alt: '' };
      delete n.content;
    }
  }
  return { layout, running, ctx: { title: about.title, author: about.author, logo: logo && dataUrl ? { url: dataUrl, w: logo.w, h: logo.h } : null }, png: logo?.png ?? null };
}

// How a header or footer is set on paper: the document's type, set close (running.css on screen).
export const runCss = (font: string, pt: number) => `.hfx { font: ${pt}pt/1.25 ${font}; color: #111; } .hfx p, .hfx h2, .hfx h3, .hfx h4, .hfx ul, .hfx ol { margin: 0 !important; } .hfx table { margin-block: 0 !important; } .hfx p { min-height: 1.25em; line-height: 1.25; } .hfx table { width: 100%; } ${documentTableCss('.hfx table')} .hfx img { max-width: 100%; vertical-align: middle; } .run-tabs { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); } .run-tabs > :nth-child(2) { text-align: center; } .run-tabs > :nth-child(3) { text-align: right; }`;

// The header and footer of each page: which one it is, what it says there, and how tall it is.
export function pageRunner(paper: RunPaper, html: (json: JSONContent) => string, measure: (html: string, width: number) => number) {
  const { layout, running, ctx } = paper, tall = new Map<string, number>();
  const at = (part: 'header' | 'footer', page: number, pages: number, ids: RunIds) => { const j = running[keyFor(layout, part, page, ids)]; return j ? html(fillRunning(j, layout, page, pages, ctx)) : ''; };
  const height = (part: 'header' | 'footer', page: number, ids: RunIds, width: number) => {
    const key = keyFor(layout, part, page, ids), k = key + '|' + width;
    if (!running[key]) return 0;
    if (!tall.has(k)) tall.set(k, measure(at(part, page, 10, ids), width));
    return tall.get(k)!;
  };
  return { at, room: (page: number, ids: RunIds, width: number, paperHeight: number) => roomFor(layout, paperHeight, height('header', page, ids, width), height('footer', page, ids, width)) };
}

// Lays the document out in the print window, one box for each page, with its own header and footer.
// False when it can't be (text in columns): the browser's own page margins carry them then.
export async function layPages(w: Window, paper: RunPaper, html: (json: JSONContent) => string): Promise<boolean> {
  const { layout } = paper, doc = w.document, body = doc?.body;
  if (!body || layout.columns > 1) return false;
  await Promise.all([...doc.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
  await doc.fonts?.ready;
  const m = pageMetrics(layout), short = Math.min(m.w, m.h), long = Math.max(m.w, m.h);
  const sizeOf = (orient: string) => (orient === 'landscape' ? { w: long, h: short, css: 'width:297mm;height:209.9mm' } : { w: short, h: long, css: 'width:210mm;height:296.9mm' });
  // The document's blocks in a row, out of their sections, each with what its section says.
  type Leaf = { el: HTMLElement; orient: string; ids: RunIds; fresh: boolean };
  const leaves: Leaf[] = [];
  let columns = false;
  const take = (el: HTMLElement, orient: string, fresh: boolean) => {
    if (['SCRIPT', 'STYLE'].includes(el.tagName)) return;
    if (el.matches('section[data-doc-section]')) {
      if (Number(el.style.columnCount) > 1) { columns = true; return; }
      [...el.children].forEach((c, i) => take(c as HTMLElement, el.dataset.orient ?? orient, i === 0 && (fresh || el.hasAttribute('data-new-page'))));
      return;
    }
    leaves.push({ el, orient, ids: idsAt(el), fresh: fresh || el.matches('.doc-key') });
  };
  ([...body.children] as HTMLElement[]).forEach((c) => take(c, layout.orientation, false));
  if (columns || !leaves.length) return false;
  const infos = new Map(leaves.map((l) => [l.el, l])), groups: { orient: string; el: HTMLElement; blocks: HTMLElement[] }[] = [];
  const flow = doc.createElement('div'), old = [...body.children].filter((c) => c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE');
  body.prepend(flow);
  const css = doc.createElement('style');
  css.textContent = `body { margin: 0; column-count: 1; } .pgx { position: relative; isolation: isolate; overflow: hidden; break-after: page; } .pgx:last-of-type { break-after: auto; } .pgx.landscape { page: pgxl; } .pgx.portrait { page: pgxp; } .pgx * { break-before: auto !important; break-after: auto !important; break-inside: auto !important; } .pgx-view, .hfx { position: absolute; } .pgx-view { overflow: hidden; } .pgx-view > * { position: absolute !important; margin: 0 !important; box-sizing: border-box; } @page { size: ${m.css} ${layout.orientation}; margin: 0; } @page pgxl { size: ${m.css} landscape; margin: 0; } @page pgxp { size: ${m.css} portrait; margin: 0; }`;
  doc.getElementById('native-pages')?.remove();
  doc.head.append(css);
  for (const l of leaves) {
    let g = groups[groups.length - 1];
    if (g?.orient !== l.orient) {
      const el = doc.createElement('div');
      el.style.cssText = `display:flow-root;width:${sizeOf(l.orient).w - m.m.left - m.m.right}px`;
      flow.append(el);
      groups.push((g = { orient: l.orient, el, blocks: [] }));
    } else if (l.fresh && g.blocks.length) {
      const b = doc.createElement('div');
      b.setAttribute('data-doc-page-break', '');
      g.el.append(b);
      g.blocks.push(b);
    }
    g.el.append(l.el);
    g.blocks.push(l.el);
  }
  old.forEach((x) => { if (!flow.contains(x)) x.remove(); });
  // Tabs reach the same stops as on screen, from the edge of the text.
  for (const g of groups) {
    const tabs = [...g.el.querySelectorAll<HTMLElement>('.doc-tab')], left = g.el.getBoundingClientRect().left;
    tabs.forEach((s) => { s.style.display = 'inline-block'; s.style.width = '0'; });
    tabs.forEach((s) => { const x = s.getBoundingClientRect().left - left; s.style.width = Math.max(4, nextStop(x, layout.tabs ?? []) - x) + 'px'; });
  }
  const probe = doc.createElement('div');
  probe.className = 'hfx';
  probe.style.visibility = 'hidden';
  body.append(probe);
  const runner = pageRunner(paper, html, (h, width) => { probe.style.width = width + 'px'; probe.innerHTML = h; return probe.offsetHeight; });
  type Page = { g: (typeof groups)[number]; ids: RunIds; from: number; to: number; head: { top: number; height: number; table: HTMLElement } | null; row: boolean };
  const pages: Page[] = [], things: { page: Page; t: PageThing }[] = [];
  for (const g of groups) {
    const size = sizeOf(g.orient), width = size.w - m.m.left - m.m.right, base = pages.length, top = g.el.getBoundingClientRect().top;
    const idsOf = (el?: HTMLElement | null) => { for (let x: HTMLElement | null | undefined = el; x; x = x.parentElement) { const i = infos.get(x); if (i) return i.ids; } return null; };
    const ids: RunIds[] = [infos.get(g.blocks[0])!.ids];
    const flowMap = () => mapFlow(g.blocks, (r) => ({ top: r.top - top, bottom: r.bottom - top }), { lines: true, rows: true });
    const roomAt = (page: number) => runner.room(base + page, ids[page] ?? ids[ids.length - 1], width, size.h);
    const cut = (map: ReturnType<typeof mapFlow>) => paginate(map.total, (page, gap) => {
      // A page break has no section of its own: the page belongs to what follows it.
      if (page) { let el = gap >= 0 ? map.targets[gap].el : null; while (el?.matches('[data-doc-page-break]') && el.nextElementSibling) el = el.nextElementSibling as HTMLElement; ids[page] = idsOf(el) ?? ids[page - 1]; }
      const r = runner.room(base + page, ids[page], width, size.h);
      return size.h - r.top - r.bottom;
    }, map.gaps);
    // Pictures, boxes and shapes that stand free, with the words round them, as on screen (objects/placeFlow.ts).
    const left = g.el.getBoundingClientRect().left;
    const free = thingsOnPaper(g.el, () => g.blocks, (r) => ({ top: r.top - top, bottom: r.bottom - top, left: r.left - left, right: r.right - left }), () => {
      const cuts = cut(flowMap()), sheet = (page: number, from: number, lift: number) => { const r = roomAt(page); return { from, top: r.top + lift, room: size.h - r.top - r.bottom - lift }; };
      return [sheet(0, 0, 0), ...cuts.map((c, i) => sheet(i + 1, c.start, c.repeat?.height ?? 0))];
    }, { paged: true, w: size.w, h: size.h, left: m.m.left, width });
    const map = flowMap(), cuts = cut(map);
    let from = 0, head: Page['head'] = null;
    cuts.forEach((c, i) => {
      const t = c.gap >= 0 ? map.targets[c.gap] : null;
      pages.push({ g, ids: ids[i], from, to: c.end, head, row: t?.kind === 'row' });
      from = c.start;
      head = c.repeat && t?.kind === 'row' ? { ...c.repeat, table: t.table } : null;
    });
    pages.push({ g, ids: ids[cuts.length] ?? ids[ids.length - 1], from, to: map.total, head, row: false });
    for (const t of free) things.push({ page: pages[Math.min(pages.length - 1, base + t.page)], t });
  }
  // Each page's blocks are copied into its box, in their places, and cut where the page ends.
  const out = doc.createDocumentFragment(), rect = (g: Page['g'], el: HTMLElement) => { const r = el.getBoundingClientRect(), b = g.el.getBoundingClientRect(); return { top: r.top - b.top, left: r.left - b.left, width: r.width, height: r.height }; };
  const shown = pages.filter((p) => p.to - p.from >= 2 || pages.length === 1 || things.some((t) => t.page === p));
  shown.forEach((p, i) => {
    const size = sizeOf(p.g.orient), width = size.w - m.m.left - m.m.right, room = runner.room(i, p.ids, width, size.h), lift = p.head?.height ?? 0;
    const box = doc.createElement('div');
    box.className = 'pgx ' + p.g.orient;
    box.style.cssText = size.css;
    const view = (top: number, height: number, from: number, blocks: HTMLElement[]) => {
      const v = doc.createElement('div');
      v.className = 'pgx-view';
      v.style.cssText = `top:${top}px;left:${m.m.left - 4}px;width:${width + 8}px;height:${height}px`;
      for (const b of blocks) {
        const r = rect(p.g, b), c = b.cloneNode(true) as HTMLElement;
        c.style.top = r.top - from + 'px'; c.style.left = r.left + 4 + 'px'; c.style.width = r.width + 'px'; c.style.height = r.height + 'px';
        v.append(c);
      }
      box.append(v);
    };
    if (p.head) view(room.top, p.head.height, p.head.top, p.g.blocks.filter((b) => b.contains(p.head!.table)));
    view(room.top + lift, p.to - p.from + (p.row ? 1 : 0), p.from, p.g.blocks.filter((b) => { const r = rect(p.g, b); return r.height > 0 && r.top < p.to - 0.5 && r.top + r.height > p.from + 0.5; }));
    for (const part of ['header', 'footer'] as const) {
      const h = runner.at(part, i, shown.length, p.ids);
      if (!h) continue;
      const el = doc.createElement('div');
      el.className = 'hfx hfx-' + part;
      el.style.cssText = `left:${m.m.left}px;width:${width}px;${part === 'header' ? `top:${headerDistance(layout)}px` : `bottom:${footerDistance(layout)}px`}`;
      el.innerHTML = h;
      box.append(el);
    }
    things.filter((t) => t.page === p).sort((a, b) => layerOf(a.t.thing.p) - layerOf(b.t.thing.p)).forEach(({ t }) => putThing(box, t, t.thing.p.wrap === 'behind' ? -1 : 1));
    out.append(box);
  });
  flow.remove();
  probe.remove();
  body.prepend(out);
  return true;
}
