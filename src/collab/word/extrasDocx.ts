import type { Layout } from '../documentLayout';
import { pageMetrics } from '../documentLayout';
import { borderInset, langOf, pageCanvas, pageSvg, readBorder, readLines, readWatermark, type Picture } from './pageExtrasCore';

// The watermark, page border, line numbers, hyphens and language in a Word file, as Word keeps them: a watermark in
// each header that Word's own “Remove watermark” finds, and settings of the sections and the document.
type Docx = typeof import('docx');
/** What each section says. */
export function extrasDocx(D: Docx, l?: Layout): { page: object; section: object; settings: object; run: object } {
  const none = { page: {}, section: {}, settings: {}, run: {} };
  if (!l) return none;
  const b = readBorder(l.pageBorder), n = readLines(l.lineNumbers), lang = langOf(l);
  const side = b && { style: { solid: D.BorderStyle.SINGLE, double: D.BorderStyle.DOUBLE, dashed: D.BorderStyle.DASHED, dotted: D.BorderStyle.DOTTED }[b.line], size: Math.round(b.pt * 8), color: b.color.slice(1), space: Math.min(31, Math.round(borderInset(pageMetrics(l).m) * 0.75)) };
  return {
    page: side ? { borders: { pageBorders: { display: D.PageBorderDisplay.ALL_PAGES, offsetFrom: D.PageBorderOffsetFrom.PAGE, zOrder: D.PageBorderZOrder.BACK }, pageBorderTop: side, pageBorderRight: side, pageBorderBottom: side, pageBorderLeft: side } } : {},
    section: n ? { lineNumbers: { countBy: n.every, restart: n.each === 'page' ? D.LineNumberRestartFormat.NEW_PAGE : D.LineNumberRestartFormat.CONTINUOUS } } : {},
    settings: l.hyphenate ? { hyphenation: { autoHyphenation: true } } : {},
    run: lang ? { language: { value: lang } } : {},
  };
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
let shapes = 2048;
/** Makes the watermark for a page of this size; call the result once for each header. Null when there is none. */
export async function wordMark(D: Docx, l: Layout, picture: Picture | null, w: number, h: number): Promise<(() => object) | null> {
  const mark = readWatermark(l.watermark);
  if (mark?.text) {
    const text = mark.text;
    // The same size as here: Word stretches the words to fill the shape.
    const size = Number(/font-size="([\d.]+)"/.exec(pageSvg({ ...l, pageBorder: null }, w, h, pageMetrics(l).m))?.[1] ?? 100), pen = document.createElement('canvas').getContext('2d')!;
    pen.font = `700 ${size}px '${l.font}', Georgia, serif`;
    const wide = Math.round(pen.measureText(text).width * 0.75), tall = Math.round(size * 0.75);
    return () => {
      const id = ++shapes;
      const xml = `<w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype><v:shape id="PowerPlusWaterMarkObject${id}" o:spid="_x0000_s${id}" type="#_x0000_t136" alt="Watermark" style="position:absolute;margin-left:0;margin-top:0;width:${wide}pt;height:${tall}pt;${mark.flat ? '' : 'rotation:315;'}z-index:-251658752;mso-position-horizontal:center;mso-position-horizontal-relative:page;mso-position-vertical:center;mso-position-vertical-relative:page" o:allowincell="f" fillcolor="#77716b" stroked="f"><v:fill opacity=".2"/><v:textpath style="font-family:&quot;${esc(l.font)}&quot;;font-size:1pt;font-weight:bold" string="${esc(text)}"/></v:shape></w:pict></w:r>`;
      return D.ImportedXmlComponent.fromXmlString(xml);
    };
  }
  if (!mark?.src || !picture) return null;
  // The picture as it shows here: faint, on nothing.
  const canvas = await pageCanvas(pageSvg({ ...l, pageBorder: null }, w, h, pageMetrics(l).m, picture), w, h, 1.5, null);
  const data = new Uint8Array(await (await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'))).arrayBuffer());
  return () => new D.ImageRun({ type: 'png', data, transformation: { width: w, height: h }, altText: { name: 'WordPictureWatermark', title: 'Watermark', description: mark.alt ?? 'Watermark' }, floating: { horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, align: D.HorizontalPositionAlign.CENTER }, verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, align: D.VerticalPositionAlign.CENTER }, behindDocument: true, allowOverlap: true } });
}
