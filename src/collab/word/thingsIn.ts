import { DEFAULT_GAP, newPlace, type Place } from '../objects/place';
import { MARKS } from './readWord';
import { SHAPES, SHAPE_COLOURS, SHAPE_DEFAULT, type ShapeAttrs } from '../objects/shapeDraw';

// A Word file's floating pictures, shapes and text boxes, read back as things that stand free on the page
// (objects/place.ts). Null when a drawing is none of these: the reader does what it always did.

const all = (el: Element, name: string) => Array.from(el.getElementsByTagName(name));
const child = (el: Element | null | undefined, name: string) => Array.from(el?.children ?? []).find((c) => c.nodeName === name) ?? null;
// Its words, without the marks readWord leaves in them.
const said = (el: Element) => all(el, 'w:t').map((t) => t.textContent).join('').replace(MARKS, '').trim();
const px = (v: string | null | undefined) => { const n = Number(v); return Number.isFinite(n) ? Math.round((n / 9525) * 10) / 10 : 0; };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type PageIn = { w: number; h: number; left: number; right: number; top: number; bottom: number };
export const PAGE_IN: PageIn = { w: 794, h: 1123, left: 96, right: 96, top: 96, bottom: 96 };
/** The page's size and margins, from a section's settings. */
export function pageIn(sect: Element | null | undefined): PageIn {
  const s = child(sect, 'w:pgSz'), m = child(sect, 'w:pgMar'), t = (el: Element | null, k: string, or: number) => { const n = Number(el?.getAttribute('w:' + k)); return Number.isFinite(n) && n > 0 ? n / 15 : or; };
  return { w: t(s, 'w', 794), h: t(s, 'h', 1123), left: t(m, 'left', 96), right: t(m, 'right', 96), top: t(m, 'top', 96), bottom: t(m, 'bottom', 96) };
}
function placeOf(a: Element, w: number, h: number, page: PageIn): Place {
  const wrap = child(a, 'wp:wrapSquare') ?? child(a, 'wp:wrapTight') ?? child(a, 'wp:wrapThrough'), tb = child(a, 'wp:wrapTopAndBottom'), behind = ['1', 'true'].includes(a.getAttribute('behindDoc') ?? '');
  const side = wrap?.getAttribute('wrapText'), H = child(a, 'wp:positionH'), V = child(a, 'wp:positionV');
  const hf = H?.getAttribute('relativeFrom') ?? 'column', vf = V?.getAttribute('relativeFrom') ?? 'paragraph';
  const width = page.w - page.left - page.right, height = page.h - page.top - page.bottom;
  // Across: from the text's left edge. An alignment (left, centre, right) becomes the length it stands for.
  const hOn = hf === 'page' ? { at: -page.left, size: page.w } : hf === 'leftMargin' ? { at: -page.left, size: page.left } : hf === 'rightMargin' ? { at: width, size: page.right } : { at: 0, size: width };
  const ha = child(H, 'wp:align')?.textContent?.trim(), x = hOn.at + (ha ? (ha === 'center' ? (hOn.size - w) / 2 : ha === 'right' || ha === 'outside' ? hOn.size - w : 0) : px(child(H, 'wp:posOffset')?.textContent));
  const fixed = ['page', 'margin', 'topMargin', 'bottomMargin'].includes(vf), vOn = vf === 'page' ? { at: 0, size: page.h } : vf === 'topMargin' ? { at: 0, size: page.top } : vf === 'bottomMargin' ? { at: page.h - page.bottom, size: page.bottom } : fixed ? { at: page.top, size: height } : { at: 0, size: 0 };
  const va = child(V, 'wp:align')?.textContent?.trim(), y = vOn.at + (va ? (va === 'center' ? (vOn.size - h) / 2 : va === 'bottom' || va === 'outside' ? vOn.size - h : 0) : px(child(V, 'wp:posOffset')?.textContent));
  const rot = Number(all(a, 'a:xfrm')[0]?.getAttribute('rot')) / 60000 || 0;
  const order = Number(a.getAttribute('relativeHeight')) || 0;
  // Our own files carry the order; another program's numbers are far apart, so only their size is kept (see rank).
  return newPlace(wrap ? 'square' : tb ? 'tb' : behind ? 'behind' : 'front', {
    side: side === 'left' || side === 'right' ? side : 'both', from: fixed ? 'page' : 'text', x: Math.round((fixed ? page.left + x : x) * 10) / 10, y: Math.round(y * 10) / 10,
    gap: wrap || tb ? Math.max(...['distL', 'distR', 'distT', 'distB'].map((k) => px(a.getAttribute(k)))) : DEFAULT_GAP, rot: ((rot % 360) + 360) % 360,
    z: order >= 251658240 && order < 251658240 + 300000 ? Math.max(-400, Math.min(400, Math.round(((order - 251658240) % 100000) / 10) - 400)) : 0,
  });
}
const hexOf = (el: Element | null | undefined): string | null => { const c = el && (all(el, 'a:srgbClr')[0]?.getAttribute('val')); return c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c.toLowerCase() : null; };
const THEME: Record<string, string> = { accent1: 'blue', accent2: 'red', accent3: 'grey', accent4: 'gold', accent5: 'blue', accent6: 'green', tx1: 'ink', dk1: 'ink', tx2: 'blue', dk2: 'blue' };
const named = (v: string | null, soft: boolean) => (v && SHAPE_COLOURS.find((c) => (soft ? c.soft : c.css) === v)?.value) || (v === '#ffffff' && soft ? 'white' : v);
const KIN: Record<string, ShapeAttrs['kind']> = { straightConnector1: 'arrow', flowChartProcess: 'rect', flowChartAlternateProcess: 'roundRect', flowChartDecision: 'diamond', flowChartConnector: 'ellipse', flowChartTerminator: 'roundRect', wedgeRectCallout: 'wedgeRoundRectCallout', wedgeEllipseCallout: 'wedgeRoundRectCallout', cloudCallout: 'wedgeRoundRectCallout', rtTriangle: 'triangle', snip1Rect: 'rect', round1Rect: 'roundRect', round2SameRect: 'roundRect', octagon: 'hexagon', homePlate: 'rightArrow', leftRightArrow: 'arrow2', bracketPair: 'bracePair' };

/** `el`: the drawing. `picture`: a picture's address from its relationship. `inner`: a text box's own
 * paragraphs as HTML. Gives HTML for the line it stands in, and for before its paragraph (a text box). */
export async function thingIn(el: Element, page: PageIn, picture: (rid: string) => Promise<string>, inner: (els: Element[]) => Promise<string>, tone = 'mist'): Promise<{ inline: string; before: string } | null> {
  const anchor = all(el, 'wp:anchor')[0] ?? null, host = anchor ?? all(el, 'wp:inline')[0];
  if (!host || all(el, 'c:chart').length || all(el, 'dgm:relIds').length || all(el, 'wpg:wgp').length || all(el, 'wpc:wpc').length) return null;
  const ext = child(host, 'wp:extent'), w = px(ext?.getAttribute('cx')), h = px(ext?.getAttribute('cy')), doc = child(host, 'wp:docPr'), alt = doc?.getAttribute('descr') ?? '';
  const wsp = all(el, 'wps:wsp')[0];
  if (wsp) {
    const pr = child(wsp, 'wps:spPr'), prst = all(pr ?? wsp, 'a:prstGeom')[0]?.getAttribute('prst') ?? '', box = all(wsp, 'w:txbxContent')[0], style = child(wsp, 'wps:style');
    const paras = box ? Array.from(box.children) : [], text = said(wsp);
    const place = anchor ? placeOf(anchor, w, h, page) : null;
    const ln = child(pr, 'a:ln'), scheme = (e: Element | null | undefined) => THEME[(e && all(e, 'a:schemeClr')[0]?.getAttribute('val')) ?? ''] ?? null;
    const isBox = !!text && (child(wsp, 'wps:cNvSpPr')?.getAttribute('txBox') === '1' || paras.length > 3 || all(wsp, 'w:tbl').length > 0);
    if (isBox) {
      const html = await inner(paras);
      if (!html.replace(/<p[^>]*><\/p>/g, '')) return null;
      return { inline: '', before: `<div data-text-box="" style="box" tone="${tone}"${place ? ` data-place="${esc(JSON.stringify({ ...place, w: Math.max(60, w) }))}"` : ''}>${html}</div>` };
    }
    let kind = (SHAPES.some((s) => s.value === prst) ? prst : KIN[prst] ?? '') as ShapeAttrs['kind'] | '';
    if (!kind) { if (!text || !prst) return null; kind = 'rect'; }
    const head = ln && child(ln, 'a:headEnd')?.getAttribute('type'), tail = ln && child(ln, 'a:tailEnd')?.getAttribute('type'), ends = [head, tail].filter((t) => t && t !== 'none').length;
    if (kind === 'line' || prst === 'straightConnector1') kind = ends === 2 ? 'arrow2' : ends ? 'arrow' : 'line';
    const flat = kind === 'line' || kind === 'arrow' || kind === 'arrow2', len = flat ? Math.hypot(w, h) : w;
    const xf = all(pr ?? wsp, 'a:xfrm')[0], flip = (k: string) => ['1', 'true'].includes(xf?.getAttribute(k) ?? '');
    let angle = 0;
    if (flat) {
      angle = (Math.atan2(flip('flipV') ? -h : h, flip('flipH') ? -w : w) * 180) / Math.PI;
      if (ends === 1 && head && head !== 'none') angle += 180;
      if (place) { place.x += w / 2 - len / 2; place.y += h / 2 - 8; place.rot = (((place.rot + angle) % 360) + 360) % 360; }
    }
    const fillEl = child(pr, 'a:solidFill'), lineEl = child(ln, 'a:solidFill'), dash = child(ln, 'a:prstDash')?.getAttribute('val') ?? '';
    const a: ShapeAttrs = {
      ...SHAPE_DEFAULT, kind, w: Math.max(12, Math.round(len)), h: flat ? 16 : Math.max(12, Math.round(h)), text, alt: alt && alt !== text && alt !== 'Shape' ? alt : '',
      fill: flat || child(pr, 'a:noFill') ? '' : named(hexOf(fillEl), true) ?? scheme(fillEl) ?? (style ? scheme(child(style, 'a:fillRef')) ?? '' : ''),
      line: child(ln, 'a:noFill') ? 'none' : named(hexOf(lineEl), false) ?? scheme(lineEl) ?? (style ? scheme(child(style, 'a:lnRef')) ?? 'ink' : ln ? 'ink' : 'none'),
      lw: Math.max(0.5, Math.min(12, Math.round((px(ln?.getAttribute('w')) || 1) * 100) / 100)), dash: /dot$/i.test(dash) && !/dash/i.test(dash) ? 'dot' : /dash/i.test(dash) ? 'dash' : '',
    };
    if (box && text) a.text = paras.map(said).join('\n').trim();
    return { inline: `<span data-doc-shape="" ${Object.entries(a).map(([k, v]) => `data-${k}="${esc(String(v))}"`).join(' ')}${place ? ` data-place="${esc(JSON.stringify(place))}"` : ''}></span>`, before: '' };
  }
  const blip = all(el, 'a:blip')[0], rid = blip?.getAttribute('r:embed');
  if (!anchor || !rid || all(el, 'pic:pic').length !== 1) return null;
  const src = await picture(rid);
  if (!src) return { inline: '', before: '' };
  const cut = all(el, 'a:srcRect')[0], [l, t, r, b] = ['l', 't', 'r', 'b'].map((k) => Math.max(0, Number(cut?.getAttribute(k)) / 100000 || 0));
  const crop = l + t + r + b > 0.005 && l + r < 1 && t + b < 1 ? ` crop="${[l, t, 1 - l - r, 1 - t - b].map((n) => Math.round(n * 1e4) / 1e4).join(' ')}" ar="${Math.round((w / Math.max(1, h)) * 1e4) / 1e4}"` : '';
  return { inline: `<span data-picture="" src="${esc(src)}" alt="${esc(alt)}" w="${Math.round(Math.max(20, Math.min(w, 1400)))}"${crop} data-place="${esc(JSON.stringify(placeOf(anchor, w, h, page)))}"></span>`, before: '' };
}
