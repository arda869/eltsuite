import type { JSONContent } from '@tiptap/core';
import { layThings, type Flow, type Thing } from '../objects/placeFlow';
import { DRAWN_CSS, PLACE_CSS } from '../objects/drawnCss';
import { readPlace, turned, type Env, type Place, type Sheet } from '../objects/place';
import { fillCss, isOpen, lineCss, SHAPE_DEFAULT, shapeHtml, type ShapeAttrs } from '../objects/shapeDraw';

// The things that stand free on a document's page (objects/place.ts), and its shapes, on their way to
// paper and to a Word file. They are taken out of their paragraphs first, each with its own drawing at the
// size it has on the page, so the words round them stay words; then the same layout as on screen places them.

const INLINE = new Set(['picture', 'docShape']), BLOCK = new Set(['textBox', 'chart', 'map']);
const SIZE: Record<string, number> = { s: 180, m: 300, l: 460, full: 602 };
/** What a thing became: a `placedThing` node, standing free, or in line when it has no place (a shape). */
export type ThingAttrs = { place: Place | null; html: string; w: number; h: number; node: JSONContent; png?: string };
const attrsOf = (n: JSONContent) => n.attrs as unknown as ThingAttrs;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function drawn(n: JSONContent, space: string): Promise<Omit<ThingAttrs, 'place' | 'node'>> {
  const a = n.attrs ?? {}, place = readPlace(a.place);
  if (n.type === 'docShape') return { html: shapeHtml({ ...SHAPE_DEFAULT, ...a } as ShapeAttrs), w: Number(a.w), h: Number(a.h) };
  const w = n.type === 'picture' ? Number(a.w) || SIZE[String(a.size ?? 'm')] || 300 : place?.w ?? 400;
  const [{ flattenTask }, { inlineWorksheetHtml }, { sheetPictures }] = await Promise.all([import('../../lib/worksheet'), import('../../lib/worksheetHtml'), import('../../lib/sheetMedia')]);
  const copy = { ...structuredClone(n), attrs: { ...structuredClone(a), place: null, print: null, placement: null, w: 0, h: 0, align: '' } };
  const task = flattenTask({ title: '', content: { type: 'doc', content: [n.type === 'picture' ? { type: 'paragraph', content: [copy] } : copy] } });
  const media = await sheetPictures(space, [{ kind: 'task', task }]).catch(() => ({}));
  const html = inlineWorksheetHtml(task, media);
  if (n.type !== 'picture') return { html, w, h: 0 };
  const dom = new DOMParser().parseFromString(html, 'text/html'), pic = dom.querySelector<HTMLElement>('.ws-picture'), h = Number(a.h) || 0;
  if (!pic) return { html: '', w, h };
  pic.removeAttribute('style');
  // A height of its own crops the picture to it, as on screen.
  const frame = pic.querySelector<HTMLElement>('.pic');
  if (h && frame) { frame.style.height = `${h}px`; frame.classList.add('pl-crop'); }
  const only = !a.credit && !n.content?.length && !a.mark && !(Array.isArray(a.tags) && a.tags.length) && !h ? pic.querySelector('img')?.getAttribute('src') ?? '' : '';
  const ratio = Object.values(media as Record<string, { w: number; h: number; data: string }>)[0];
  return { html: pic.outerHTML + (a.credit ? `<small class="pl-credit">${esc(String(a.credit))}</small>` : ''), w, h: h || (ratio?.w ? (w * ratio.h) / ratio.w : 0), ...(only.startsWith('data:image/') ? { png: only } : {}) };
}

/** Takes the things out of a document's text, in place: what is left is words. */
export async function prepareThings(json: JSONContent, space = ''): Promise<void> {
  const jobs: Promise<void>[] = [];
  const swap = (parent: JSONContent, i: number) => {
    const n = parent.content![i], place = readPlace(n.attrs?.place);
    const to: JSONContent = { type: INLINE.has(n.type!) ? 'placedThing' : 'placedBox', attrs: { place, node: n, html: '', w: 0, h: 0 } };
    parent.content![i] = to;
    jobs.push(drawn(n, space).then((d) => { Object.assign(to.attrs!, d); }, () => undefined));
  };
  const walk = (n: JSONContent, free: boolean) => {
    const here = free && !['table', 'textBox', 'studioForm', 'revealBox'].includes(n.type ?? '') && !(n.type === 'docSection' && Number(n.attrs?.columns) > 1);
    n.content?.forEach((c, i) => {
      if (c.type === 'docShape') { if (!here && c.attrs?.place) c.attrs = { ...c.attrs, place: null }; swap(n, i); }
      else if (here && c.attrs?.place && (INLINE.has(c.type!) || BLOCK.has(c.type!))) swap(n, i);
      else if (c.type !== 'text') walk(c, here);
    });
  };
  walk(json, true);
  await Promise.all(jobs);
}
/** A thing in a page of HTML. */
export function thingHtml(n: JSONContent): string {
  const a = attrsOf(n), tag = n.type === 'placedBox' ? 'div' : 'span';
  return `<${tag} class="pl-thing"${a.place ? ` data-place="${esc(JSON.stringify(a.place))}"` : ''} style="width:${a.w}px">${a.html}</${tag}>`;
}
export const thingsCss = () => `${DRAWN_CSS} ${PLACE_CSS} .pl-thing { display: inline-block; vertical-align: top; } div.pl-thing { display: block; } .pl-thing .ws-picture, .pl-thing .pic { display: block !important; position: relative; width: 100% !important; max-width: none !important; margin: 0 !important; } .pl-thing .pic { overflow: hidden; border-radius: 12px; } .pl-thing .has-tags { overflow: visible; } .pl-thing .pic > img { display: block; width: 100%; height: auto; max-width: none; } .pl-thing .pl-crop > img { height: 100%; object-fit: cover; } .pl-thing .pic-tag { position: absolute; transform: translate(-50%, -50%); background: #fff; border: .5pt solid #a9a49d; border-radius: 6px; padding: 1px 6px; font-size: .8em; line-height: 1.4; white-space: nowrap; } .pl-thing .pic-label { position: absolute; left: 6px; top: 6px; background: #fff; border-radius: 99px; padding: 0 7px; font-size: .85em; line-height: 1.5; } .pl-thing .ws-picture-caption, .pl-credit { display: block; font-size: .85em; line-height: 1.35; margin-top: 3px; } .pl-thing .doc-worksheet, .pl-thing .doc-worksheet > * { margin: 0 !important; }`;
/** The worksheet's look for a box, chart or map that stands free, in the print window. */
export const thingBoxCss = async () => `@scope (.pl-thing) {${(await import('../../lib/worksheetHtml')).sheetCss({ header: false, key: false }).replace(/@page[^}]*}/g, '')}}`;
/** Puts the things' paper drawings where the screen's own are, in a block copied from the screen. */
export function swapThings(copy: Element, block: JSONContent | undefined) {
  const list: JSONContent[] = [];
  const find = (n: JSONContent) => { if (n.type === 'placedThing' || n.type === 'placedBox') list.push(n); else n.content?.forEach(find); };
  if (block) find(block);
  if (!list.length) return;
  copy.querySelectorAll('.node-picture[data-place], .node-docShape, .node-textBox[data-place], .node-chart[data-place], .node-map[data-place]').forEach((el, i) => { if (list[i]) el.outerHTML = thingHtml(list[i]); });
}

// ------------------------------------------------------------------ on paper
export type PageThing = { thing: Thing; page: number; x: number; y: number };
const again = new WeakMap<HTMLElement, () => void>();
/** Lays a printed flow's things out, with the words round them, and takes them out of it. */
export function thingsOnPaper(root: HTMLElement, blocks: () => HTMLElement[], measure: Flow['measure'], sheets: () => Sheet[], env: Env): PageThing[] {
  // Laid out again (page numbers written into the text): everything goes back where it was first.
  again.get(root)?.();
  again.delete(root);
  if (!root.querySelector('[data-place]')) return [];
  const { things, undo } = layThings({ root, blocks, measure, sheets, env, copy: false }, true), were = things.map(({ el }) => ({ el, css: el.style.cssText, spot: root.ownerDocument.createComment('') }));
  again.set(root, () => { for (const w of were) { w.el.style.cssText = w.css; w.spot.replaceWith(w.el); } undo(); });
  return things.map((thing, i) => {
    // It keeps the type of the words it stood in once it is out of them.
    const cs = (root.ownerDocument.defaultView ?? window).getComputedStyle(thing.el.parentElement ?? root);
    thing.el.style.font = cs.font;
    thing.el.style.color = cs.color;
    thing.el.replaceWith(were[i].spot);
    return { thing, page: thing.spot.page, x: thing.spot.x, y: thing.spot.y };
  });
}
/** Puts one thing on its page (a box as big as the page). */
export function putThing(box: HTMLElement, t: PageThing, z: number) {
  const el = t.thing.el;
  el.removeAttribute('data-place');
  el.style.cssText += `;position:absolute;left:${t.x}px;top:${t.y}px;width:${t.thing.spot.w}px;margin:0;z-index:${z}${t.thing.p.rot ? `;transform:rotate(${t.thing.p.rot}deg)` : ''}`;
  box.append(el);
}
/** The pages' things as pictures with nothing behind them, for the PDF, in the order they lie. */
export async function thingPictures(list: PageThing[], h2c: typeof import('html2canvas').default, scale: number, tidy: (d: Document) => void) {
  const out: { t: PageThing; x: number; y: number; w: number; h: number; png: string; holder: HTMLElement }[] = [];
  for (const t of list) {
    const box = turned(t.thing.spot.w, t.thing.spot.h, t.thing.p.rot), pad = 4, w = Math.ceil(box.w) + pad * 2, h = Math.ceil(box.h) + pad * 2, dx = (box.w - t.thing.spot.w) / 2 + pad, dy = (box.h - t.thing.spot.h) / 2 + pad;
    const holder = document.createElement('div');
    holder.dataset.pdfhost = '';
    holder.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:-1;clip-path:inset(0 0 100% 0);pointer-events:none`;
    holder.className = 'pdfx';
    const page = document.createElement('div');
    page.className = 'doc-export';
    page.style.cssText = 'position:absolute;inset:0;margin:0;padding:0';
    holder.append(page);
    putThing(page, { ...t, x: dx, y: dy }, 0);
    document.body.append(holder);
    if (holder.querySelector('.eq')) await (await import('../math/equationCss')).equationPictures(holder);
    const c = await h2c(holder, { scale, backgroundColor: null, useCORS: true, logging: false, width: w, height: h, onclone: (d: Document) => { d.querySelectorAll<HTMLElement>('[data-pdfhost]').forEach((x) => { x.style.clipPath = 'none'; }); tidy(d); } });
    out.push({ t, x: t.x - dx, y: t.y - dy, w, h, png: c.toDataURL('image/png'), holder });
  }
  return out;
}

// ------------------------------------------------------------------ in a Word file
const EMU = 9525, emu = (px: number) => Math.round(px * EMU), hex = (c: string) => c.replace('#', '').toUpperCase();
const PRST: Record<string, string> = { line: 'line', arrow: 'straightConnector1', arrow2: 'straightConnector1' };
let shapeId = 5000;
type Piece = { text: string; bold?: boolean; italics?: boolean; underline?: object; color?: string; font?: string; size?: number };
const textRun = (r: Piece, font: string, half: number) => `<w:r><w:rPr><w:rFonts w:ascii="${esc(r.font ?? font)}" w:hAnsi="${esc(r.font ?? font)}" w:cs="${esc(r.font ?? font)}"/>${r.bold ? '<w:b/>' : ''}${r.italics ? '<w:i/>' : ''}${r.color ? `<w:color w:val="${r.color}"/>` : ''}<w:sz w:val="${r.size ?? half}"/>${r.underline ? '<w:u w:val="single"/>' : ''}</w:rPr>${r.text === '\n' ? '<w:br/>' : `<w:t xml:space="preserve">${esc(r.text)}</w:t>`}</w:r>`;
function anchorXml(p: Place | null, w: number, h: number, name: string, graphic: string) {
  const id = ++shapeId, doc = `<wp:docPr id="${id}" name="${esc(name.slice(0, 60))}" descr="${esc(name)}"/><wp:cNvGraphicFramePr/>`;
  if (!p) return `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(w)}" cy="${emu(h)}"/>${doc}${graphic}</wp:inline>`;
  const page = p.from === 'page', gap = emu(p.gap), round = p.wrap === 'square' || p.wrap === 'tb' ? gap : 0;
  const wrap = p.wrap === 'square' ? `<wp:wrapSquare wrapText="${p.side === 'both' ? 'bothSides' : p.side}"/>` : p.wrap === 'tb' ? '<wp:wrapTopAndBottom/>' : '<wp:wrapNone/>';
  return `<wp:anchor distT="${round}" distB="${round}" distL="${round}" distR="${round}" simplePos="0" relativeHeight="${wordOrder(p)}" behindDoc="${p.wrap === 'behind' ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="${page ? 'page' : 'column'}"><wp:posOffset>${emu(p.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="${page ? 'page' : 'paragraph'}"><wp:posOffset>${emu(p.y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(w)}" cy="${emu(h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>${wrap}${doc}${graphic}</wp:anchor>`;
}
export const wordOrder = (p: Place) => 251658240 + (p.wrap === 'front' ? 200000 : p.wrap === 'behind' ? 0 : 100000) + (p.z + 400) * 10;
/** A shape as Word draws it, with its words as text. `inner`: ready paragraphs (a text box). */
export function shapeXml(a: ShapeAttrs, p: Place | null, name: string, font: string, half: number, inner = '', box = false): string {
  const open = isOpen(a.kind), fill = fillCss(a.fill), line = lineCss(a.line), dash = a.dash === 'dash' ? '<a:prstDash val="dash"/>' : a.dash === 'dot' ? '<a:prstDash val="sysDot"/>' : '';
  const flat = a.kind === 'line' || a.kind === 'arrow' || a.kind === 'arrow2', y = flat ? Number(a.h) / 2 : 0, h = flat ? 0 : Number(a.h);
  const place = p && y ? { ...p, y: p.y + y } : p;
  const ln = line === 'none' ? '<a:ln><a:noFill/></a:ln>' : `<a:ln w="${Math.round(Number(a.lw) * 9525)}"><a:solidFill><a:srgbClr val="${hex(line)}"/></a:solidFill>${dash}${a.kind === 'arrow2' ? '<a:headEnd type="triangle"/>' : ''}${flat && a.kind !== 'line' ? '<a:tailEnd type="triangle"/>' : ''}</a:ln>`;
  const words = inner || (a.text ? a.text.split('\n').map((t) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>${textRun({ text: t, color: '262420' }, font, half)}</w:p>`).join('') : '');
  const ins = box ? 'lIns="137160" tIns="91440" rIns="137160" bIns="91440"' : 'lIns="45720" tIns="45720" rIns="45720" bIns="45720"';
  const graphic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr${box ? ' txBox="1"' : ''}/><wps:spPr><a:xfrm${p?.rot ? ` rot="${Math.round(p.rot * 60000)}"` : ''}><a:off x="0" y="0"/><a:ext cx="${emu(a.w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="${PRST[a.kind] ?? a.kind}">${box ? `<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>` : `<a:avLst/>`}</a:prstGeom>${open || fill === 'none' ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${hex(fill)}"/></a:solidFill>`}${ln}</wps:spPr>${words ? `<wps:txbx><w:txbxContent>${words}</w:txbxContent></wps:txbx>` : ''}<wps:bodyPr rot="0" vert="horz" wrap="square" ${ins} anchor="${box ? 't' : 'ctr'}" anchorCtr="0">${box ? '<a:spAutoFit/>' : '<a:noAutofit/>'}</wps:bodyPr></wps:wsp></a:graphicData></a:graphic>`;
  return `<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${anchorXml(place, Number(a.w), h, name, graphic)}</w:drawing></mc:Choice><mc:Fallback/></mc:AlternateContent>`;
}
const BOX_FILL: Record<string, string> = { grey: '#f4f4f3', mist: '#f8f8f7', sand: '#f6f1e8', sage: '#eef3ef', sky: '#eef2f6', rose: '#f7eeec' };

/** Each thing ready to stand in a Word paragraph: a real picture, shape or text box; a chart, a map or a
 * box with more than words in it as a picture of its paper look. */
/** A piece of a Word file as we wrote it: the library puts an element with no name round what it reads. */
export function rawXml(D: typeof import('docx'), xml: string): object {
  const root = D.ImportedXmlComponent.fromXmlString(xml) as unknown as { root: object[]; rootKey?: string };
  return root.rootKey ? root : root.root[0];
}
export async function wordThings(D: typeof import('docx'), json: JSONContent, o: { font: string; size: number }, words: (nodes: JSONContent[] | undefined) => Piece[]): Promise<Map<JSONContent, object>> {
  const out = new Map<JSONContent, object>(), list: JSONContent[] = [];
  const find = (n: JSONContent) => { if (n.type === 'placedThing' || n.type === 'placedBox') list.push(n); else n.content?.forEach(find); };
  find(json);
  const raw = (xml: string) => { return rawXml(D, `<w:r>${xml}</w:r>`); };
  for (const n of list) {
    const a = attrsOf(n), src = a.node.attrs ?? {}, p = a.place;
    if (a.node.type === 'docShape') { out.set(n, raw(shapeXml({ ...SHAPE_DEFAULT, ...src } as ShapeAttrs, p, String(src.alt || src.text || 'Shape'), o.font, o.size * 2))); continue; }
    if (a.node.type === 'textBox' && (a.node.content ?? []).every((c) => (c.type === 'paragraph' || c.type === 'heading') && (c.content ?? []).every((x) => ['text', 'hardBreak'].includes(x.type ?? '')))) {
      const paras = [...(src.label ? [`<w:p><w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr>${textRun({ text: String(src.label), bold: true, color: '66615B' }, o.font, o.size * 2 - 2)}</w:p>`] : []), ...(a.node.content ?? []).map((c) => `<w:p><w:pPr><w:spacing w:before="0" w:after="80"/>${['center', 'right'].includes(c.attrs?.textAlign) ? `<w:jc w:val="${c.attrs!.textAlign}"/>` : ''}</w:pPr>${words(c.content).map((r) => textRun({ ...r, ...(c.type === 'heading' ? { bold: true } : {}) }, o.font, o.size * 2)).join('')}</w:p>`)].join('');
      const lines = Math.max(2, Math.ceil((a.node.content ?? []).reduce((t, c) => t + Math.max(1, words(c.content).map((r) => r.text).join('').length / (a.w / (o.size * 0.62))), 0)) + (src.label ? 1 : 0));
      out.set(n, raw(shapeXml({ ...SHAPE_DEFAULT, kind: 'roundRect', w: a.w, h: Math.round(lines * o.size * 2 + 28), fill: BOX_FILL[String(src.tone)] ?? '#f4f4f3', line: '#d6d3cd', lw: 1 }, p, String(src.label || 'Text box'), o.font, o.size * 2, paras, true)));
      continue;
    }
    let data = a.png ?? '', w = a.w, h = a.h;
    if (!data) {
      const { paperPng } = await import('../paperImage');
      const pic = await paperPng(`<style>${thingsCss()}</style>${a.html}`, o.font, Math.max(40, Math.round(a.w))).catch(() => null);
      if (!pic) continue;
      h = (pic.h / pic.w) * w;
      out.set(n, picture(D, pic.png, 'png', p, w, h, String(src.alt || src.caption || a.node.type)));
      continue;
    }
    const bytes = Uint8Array.from(atob(data.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    if (!h) h = w * 0.75;
    data = '';
    out.set(n, picture(D, bytes, bytes[0] === 0x89 ? 'png' : 'jpg', p, w, h, String(src.alt || 'Picture')));
  }
  return out;
}
function picture(D: typeof import('docx'), data: Uint8Array, type: 'png' | 'jpg', p: Place | null, w: number, h: number, name: string) {
  const page = p?.from === 'page', gap = p && (p.wrap === 'square' || p.wrap === 'tb') ? emu(p.gap) : 0;
  return new D.ImageRun({
    type, data, transformation: { width: Math.round(w), height: Math.round(h), ...(p?.rot ? { rotation: p.rot } : {}) }, altText: { title: name, name, description: name },
    ...(p ? { floating: {
      horizontalPosition: { relative: page ? D.HorizontalPositionRelativeFrom.PAGE : D.HorizontalPositionRelativeFrom.COLUMN, offset: emu(p.x) },
      verticalPosition: { relative: page ? D.VerticalPositionRelativeFrom.PAGE : D.VerticalPositionRelativeFrom.PARAGRAPH, offset: emu(p.y) },
      wrap: { type: p.wrap === 'square' ? D.TextWrappingType.SQUARE : p.wrap === 'tb' ? D.TextWrappingType.TOP_AND_BOTTOM : D.TextWrappingType.NONE, side: p.side === 'left' ? D.TextWrappingSide.LEFT : p.side === 'right' ? D.TextWrappingSide.RIGHT : D.TextWrappingSide.BOTH_SIDES },
      margins: { top: gap, bottom: gap, left: gap, right: gap }, behindDocument: p.wrap === 'behind', zIndex: wordOrder(p), allowOverlap: true,
    } } : {}),
  } as never);
}
