import type { JSONContent } from '@tiptap/react';
import { nextStop } from './DocumentStructure';
import { documentTableCss } from '../lib/tableModel';
import { pageMetrics, type Layout } from './documentLayout';
import { paginate } from './pagination';
import { pageList } from './refs';
import { fillPages, hasHoles, pageNumber } from './word/pageNumbers';
import { hasExtras, lineCss, lineSpan, markPicture, numberLines, pageSvg, readLines, textLinesIn, type Picture } from './word/pageExtrasCore';
import { mapFlow } from './pageFlowDom';
import { putThing, thingsOnPaper, type PageThing } from './word/things';
import { layerOf } from './objects/place';
import { fillRunning, footerDistance, hasField, headerDistance, idsAt, isEmptyRun, keyFor, roomFor, runningIn, startOf, type RunCtx, type RunIds, type Running } from './running';

// Headers and footers on paper: made ready for Print, the PDF and the Word file, and, for Print, the
// document laid out page by page, so each page has its own header and footer as on screen.

export type RunPaper = { mark: Picture | null;  layout: Layout; running: Running; ctx: RunCtx; png: Uint8Array | null };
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
  return { mark: await markPicture(layout, about.space ?? ''), layout, running, ctx: { title: about.title, author: about.author, logo: logo && dataUrl ? { url: dataUrl, w: logo.w, h: logo.h } : null }, png: logo?.png ?? null };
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

const ready = async (doc: Document) => { await Promise.all([...doc.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })))); await doc.fonts?.ready; };
// Lays the document out in the print window, one box for each page, with its own header and footer.
// False when it can't be (text in columns): the browser's own page margins carry them then.
export async function layPages(w: Window, paper: RunPaper, html: (json: JSONContent) => string): Promise<boolean> {
  const { layout } = paper, doc = w.document, body = doc?.body;
  if (!body) return false;
  const holes = hasHoles(body) || hasExtras(layout), numbers = readLines(layout.lineNumbers);
  if (layout.columns > 1) return holes && layColumns(w, paper, html);
  await ready(doc);
  const m = pageMetrics(layout), short = Math.min(m.w, m.h), long = Math.max(m.w, m.h);
  const sizeOf = (orient: string) => (orient === 'landscape' ? { w: long, h: short, css: 'width:297mm;height:209.9mm' } : { w: short, h: long, css: 'width:210mm;height:296.9mm' });
  // The document's blocks in a row, out of their sections, each with what its section says.
  type Leaf = { el: HTMLElement; orient: string; ids: RunIds; fresh: boolean };
  const leaves: Leaf[] = [];
  let columns = false;
  const take = (el: HTMLElement, orient: string, fresh: boolean) => {
    if (['SCRIPT', 'STYLE'].includes(el.tagName)) return;
    if (el.matches('section[data-doc-section]')) {
      // A part in columns stays whole on its page; without page numbers to write in, the browser lays it out.
      if (Number(el.style.columnCount) > 1) { if (holes) leaves.push({ el, orient: el.dataset.orient ?? orient, ids: idsAt(el), fresh: fresh || el.hasAttribute('data-new-page') }); else columns = true; return; }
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
  // No columns at all, not one: a body in one column is a box of its own, and the pages in it lose their turned sheets.
  css.textContent = lineCss + `body { margin: 0; column-count: auto; } .pgx { position: relative; isolation: isolate; overflow: hidden; break-after: page; } .pgx > svg:first-child { z-index: -2; } .pgx:last-of-type { break-after: auto; } .pgx.landscape { page: pgxl; } .pgx.portrait { page: pgxp; } .pgx * { break-before: auto !important; break-after: auto !important; break-inside: auto !important; } .pgx-view, .hfx { position: absolute; } .pgx-view { overflow: hidden; } .pgx-view > * { position: absolute !important; margin: 0 !important; box-sizing: border-box; } @page { size: ${m.css} ${layout.orientation}; margin: 0; } @page pgxl { size: ${m.css} landscape; margin: 0; } @page pgxp { size: ${m.css} portrait; margin: 0; }`;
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
  let pages: Page[] = [], things: { page: Page; t: PageThing }[] = [];
  const cutPages = () => { pages = []; things = []; for (const g of groups) {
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
  } };
  cutPages();
  // Page numbers in the text: written in from the pages as they are, and laid out again until they agree.
  const shownNow = () => pages.filter((p) => p.to - p.from >= 2 || pages.length === 1 || things.some((t) => t.page === p));
  if (holes) for (let i = 0; i < 5; i++) {
    const list = shownNow(), at = (el: Element) => { const g = groups.find((x) => x.el.contains(el)), y = g ? el.getBoundingClientRect().top - g.el.getBoundingClientRect().top : 0; let found: number | null = null; if (g) list.forEach((p, k) => { if (p.g === g && (found === null || p.from <= y + 1)) found = k; }); return found; };
    if (!fillPages(flow, at, (n) => pageList(n, (p) => pageNumber(p, startOf(layout), layout.numberFormat)))) break;
    cutPages();
  }
  // Each page's blocks are copied into its box, in their places, and cut where the page ends.
  const out = doc.createDocumentFragment(), rect = (g: Page['g'], el: HTMLElement) => { const r = el.getBoundingClientRect(), b = g.el.getBoundingClientRect(); return { top: r.top - b.top, left: r.left - b.left, width: r.width, height: r.height }; };
  const shown = shownNow();
  const inPage = (g: Page['g'], y: number) => { let at = 0; shown.forEach((p, k) => { if (p.g === g && p.from <= y + 1) at = k; }); return at; };
  const lines = numbers ? numberLines(groups.flatMap((g) => { const o = g.el.getBoundingClientRect(); return textLinesIn(g.el, (r) => ({ top: r.top - o.top, bottom: r.bottom - o.top, left: r.left - o.left })).map((l) => ({ ...l, g })); }), numbers, (l) => inPage(l.g, l.top)) : [];
  shown.forEach((p, i) => {
    const size = sizeOf(p.g.orient), width = size.w - m.m.left - m.m.right, room = runner.room(i, p.ids, width, size.h), lift = p.head?.height ?? 0;
    const box = doc.createElement('div');
    box.className = 'pgx ' + p.g.orient;
    box.style.cssText = size.css;
    box.innerHTML = pageSvg(layout, size.w, size.h, m.m, paper.mark) + lines.filter((l) => l.page === i).map((l) => lineSpan(l, m.m.left, room.top + lift - p.from)).join('');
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

// A document in columns: its text flows through columns as tall as a page, and each page shows its own. The first
// column of a page is always one of a set, so where something is says which page it is on.
async function layColumns(w: Window, paper: RunPaper, html: (json: JSONContent) => string): Promise<boolean> {
  const { layout } = paper, doc = w.document, body = doc.body, m = pageMetrics(layout), n = Math.min(3, layout.columns), gap = 24;
  if ([...doc.querySelectorAll<HTMLElement>('section[data-orient]')].some((s) => s.dataset.orient !== layout.orientation)) return false;
  await ready(doc);
  const width = m.w - m.m.left - m.m.right, land = layout.orientation === 'landscape', css = land ? 'width:297mm;height:209.9mm' : 'width:210mm;height:296.9mm';
  const style = doc.createElement('style');
  style.textContent = lineCss + `body { margin: 0; column-count: auto; } @page { size: ${m.css} ${layout.orientation}; margin: 0; } .pgx { position: relative; overflow: hidden; break-after: page; } .pgx:last-of-type { break-after: auto; } .pgx-view { position: absolute; overflow: hidden; } .hfx { position: absolute; } .pgx-flow { column-fill: auto; column-gap: ${gap}px; } .pgx-flow .doc-page-break, .pgx-flow [data-break-before="true"], .pgx-flow section[data-new-page] { break-before: column; }`;
  doc.getElementById('native-pages')?.remove();
  doc.head.append(style);
  const probe = doc.createElement('div');
  probe.className = 'hfx';
  probe.style.visibility = 'hidden';
  const flow = doc.createElement('div');
  flow.className = 'pgx-flow';
  flow.append(...[...body.childNodes].filter((c) => !(c instanceof (w as Window & typeof globalThis).HTMLElement && ['SCRIPT', 'STYLE'].includes(c.tagName))));
  body.prepend(flow, probe);
  const runner = pageRunner(paper, html, (h, wide) => { probe.style.width = wide + 'px'; probe.innerHTML = h; return probe.offsetHeight; });
  // Every page has the room of the one with the tallest header and footer: the columns are all one height.
  const rooms = [0, 1, 2].map((p) => runner.room(p, idsAt(null), width, m.h)), room = { top: Math.max(...rooms.map((r) => r.top)), bottom: Math.max(...rooms.map((r) => r.bottom)) }, tall = Math.floor(m.h - room.top - room.bottom), stride = width + gap;
  flow.style.cssText = `width:${width}px;height:${tall}px;column-count:${n}`;
  const left = () => flow.getBoundingClientRect().left, pageAt = (el: Element) => Math.max(0, Math.floor(((el.getClientRects()[0] ?? el.getBoundingClientRect()).left - left() + 1) / stride));
  // A page break goes to the next page, past the columns left on this one.
  const col = (width + gap) / n;
  for (const b of flow.querySelectorAll<HTMLElement>('.doc-page-break, [data-break-before="true"], section[data-new-page]')) for (let i = 0; i < n && Math.round(((b.getClientRects()[0] ?? b.getBoundingClientRect()).left - left()) / col) % n; i++) { const pad = doc.createElement('div'); pad.style.cssText = 'break-before:column;height:1px'; b.before(pad); }
  for (let i = 0; i < 5; i++) if (!fillPages(flow, pageAt, (list) => pageList(list, (p) => pageNumber(p, startOf(layout), layout.numberFormat)))) break;
  const numbers = readLines(layout.lineNumbers), lines = numbers ? numberLines(textLinesIn(body, (r) => ({ top: r.top - flow.getBoundingClientRect().top, bottom: r.bottom - flow.getBoundingClientRect().top, left: r.left - left() })), numbers, (l) => Math.max(0, Math.floor((l.left + 1) / stride))) : [];
  const count = Math.max(1, Math.round((flow.scrollWidth + gap) / stride)), out = doc.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const box = doc.createElement('div'), view = doc.createElement('div'), copy = flow.cloneNode(true) as HTMLElement;
    box.className = 'pgx';
    box.style.cssText = css;
    box.innerHTML = pageSvg(layout, m.w, m.h, m.m, paper.mark) + lines.filter((l) => l.page === i).map((l) => lineSpan(l, m.m.left - i * stride, room.top)).join('');
    view.className = 'pgx-view';
    view.style.cssText = `top:${room.top}px;left:${m.m.left}px;width:${width}px;height:${tall}px`;
    copy.style.marginLeft = `${-i * stride}px`;
    view.append(copy);
    box.append(view);
    for (const part of ['header', 'footer'] as const) {
      const h = runner.at(part, i, count, idsAt(null));
      if (!h) continue;
      const el = doc.createElement('div');
      el.className = 'hfx hfx-' + part;
      el.style.cssText = `left:${m.m.left}px;width:${width}px;${part === 'header' ? `top:${headerDistance(layout)}px` : `bottom:${footerDistance(layout)}px`}`;
      el.innerHTML = h;
      box.append(el);
    }
    out.append(box);
  }
  flow.remove();
  probe.remove();
  body.prepend(out);
  return true;
}
