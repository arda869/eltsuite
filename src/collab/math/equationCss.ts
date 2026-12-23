import { equationHtml } from './mathml';
// The look of equations, the same in the editor, where the document is read, in print and in the PDF. The maths font
// is our own copy of STIX Two Math (public/fonts/math), fetched only when a page has an equation.
export const FONT_URL = '/fonts/math/stix-two-math.woff2';
const origin = () => (typeof location === 'undefined' ? '' : location.origin);
export const equationCss = () => `@font-face { font-family: "STIX Two Math"; src: url("${origin()}${FONT_URL}") format("woff2"); font-display: block; }
.eq { display: inline-block; max-width: 100%; vertical-align: baseline; white-space: nowrap; text-indent: 0; } .eq.is-display { padding: .3em 0; }
.eq math { font-family: "STIX Two Math", "Cambria Math", math; font-size: 1.06em; font-style: normal; font-weight: 400; line-height: 1.2; } .eq mtext { font-family: inherit; }
.eq mtd { padding: .2em .5em; } .eq .eq-gap { color: #a65a2e; }`;
/** Once in the page of the app. */
export function useEquationCss() {
  if (typeof document === 'undefined' || document.getElementById('eq-css')) return;
  const s = document.createElement('style');
  s.id = 'eq-css'; s.textContent = equationCss();
  document.head.append(s);
}
export const readEquation = (a: { source?: unknown; display?: unknown }) => { useEquationCss(); return equationHtml(a); };

let font: Promise<string> | null = null;
const fontData = () => (font ??= fetch(FONT_URL).then((r) => r.blob()).then((b) => new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(b); })).catch(() => { font = null; return ''; }));
/** Draws each equation as a picture in its place, for what can't draw MathML itself (the PDF, pieces in a Word file). */
export async function equationPictures(root: ParentNode, scale = 3): Promise<void> {
  const all = [...root.querySelectorAll<HTMLElement>('.eq')].filter((e) => e.querySelector('math'));
  if (!all.length) return;
  const data = await fontData();
  await Promise.all(all.map(async (eq) => {
    const math = eq.querySelector('math')!, doc = eq.ownerDocument, view = doc.defaultView!, cs = view.getComputedStyle(math), r = math.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const mark = doc.createElement('span');
    mark.style.cssText = 'display:inline-block;width:0;height:0';
    eq.prepend(mark);
    const base = mark.getBoundingClientRect().bottom, now = math.getBoundingClientRect();
    mark.remove();
    // A little room all round: italic letters and tall brackets lean out of their box.
    const pad = 4, w = Math.ceil(now.width) + pad * 2, h = Math.ceil(now.height) + pad * 2, copy = math.cloneNode(true) as Element;
    const words = view.getComputedStyle(eq).fontFamily.replace(/"/g, "'");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><style>${data ? `@font-face{font-family:"STIX Two Math";src:url(${data}) format("woff2")}` : ''} math{font-family:"STIX Two Math","Cambria Math",math;line-height:1.2} mtext{font-family:"STIX Two Math",${words.replace(/[<&]/g, '')}} mtd{padding:.2em .5em}</style><foreignObject width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="position:absolute;left:${pad}px;top:${pad}px;font-size:${cs.fontSize};color:${cs.color};white-space:nowrap;line-height:0">${new XMLSerializer().serializeToString(copy)}</div></foreignObject></svg>`;
    const img = new Image();
    try {
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      // The letters in a new picture can take a moment more than the picture itself.
      await new Promise((ok) => setTimeout(ok, 60));
      const c = document.createElement('canvas');
      c.width = w * scale; c.height = h * scale;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const out = doc.createElement('img');
      out.src = c.toDataURL('image/png');
      out.alt = math.textContent ?? '';
      out.className = 'eq-png';
      out.style.cssText = `display:inline-block;width:${w}px;height:${h}px;max-width:none;margin:${-pad}px;vertical-align:${(base - now.bottom).toFixed(2)}px;border:0;border-radius:0`;
      await out.decode().catch(() => undefined);
      eq.replaceChildren(out);
    } catch { /* it keeps its letters */ }
  }));
}
