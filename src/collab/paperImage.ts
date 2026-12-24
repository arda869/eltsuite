import { equationCss } from './math/equationCss';
import { COLLAB_ACCENT } from '../lib/paperPieces';
// A piece of the printed page as a picture, for the Word download: questions and anything else Word
// can't hold as text keep their printed look. The print engine draws it in a hidden frame, in the
// document's font, at the width of the page's writing area.

const css = new Map<string, Promise<string>>();
function sheetStyles(accent: string) {
  let made = css.get(accent);
  if (!made) {
    made = import('../lib/worksheetHtml').then(({ sheetCss }) =>
      sheetCss({ header: false, key: false, qr: true, paper: 'A4', columns: 1, origin: location.origin, accent }).replace(/@page[^}]*}/g, ''),
    );
    css.set(accent, made);
  }
  return made;
}

/** The reading looks before they are drawn: their headline letters loaded, and each photo cut to its place, as
 *  the drawing would otherwise stretch it. */
async function readyReading(d: Document) {
  // The picture is drawn on a canvas of this page, not the frame's, so the letters have to be loaded here too.
  const used = new Set([...d.querySelectorAll('.bx, .bx *')].map((el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim()));
  const faces = (doc: Document) => [...(doc.fonts ?? [])].filter((f) => used.has(f.family.replace(/["']/g, '')));
  await Promise.all([...faces(d), ...faces(document)].map((f) => f.load().catch(() => null)));
  await Promise.all([...d.querySelectorAll<HTMLImageElement>('.bx-photo img')].map(async (img) => {
    await img.decode().catch(() => null);
    const w = img.clientWidth, h = img.clientHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!w || !h || !nw || !nh || getComputedStyle(img).objectFit !== 'cover') return;
    const canvas = d.createElement('canvas');
    canvas.width = w * 2; canvas.height = h * 2;
    const by = Math.max((w * 2) / nw, (h * 2) / nh);
    canvas.getContext('2d')!.drawImage(img, (w * 2 - nw * by) / 2, (h * 2 - nh * by) / 2, nw * by, nh * by);
    // A picture from another site can't be read back: it stays as it is.
    try { img.src = canvas.toDataURL('image/jpeg', 0.9); await img.decode(); } catch { /* as it was */ }
  }));
}

export async function paperPng(html: string, font: string, widthPx: number, { accent = COLLAB_ACCENT, scale = 2, extra = '', back = '#ffffff', ready }: { accent?: string; scale?: number; extra?: string; back?: string; ready?: (d: Document) => void } = {}): Promise<{ png: Uint8Array; w: number; h: number } | null> {
  const [style, { default: html2canvas }, { plainColours }] = await Promise.all([sheetStyles(accent), import('html2canvas'), import('../lib/pdfMake')]);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${widthPx}px;height:2000px;border:0`;
  document.body.appendChild(frame);
  try {
    const d = frame.contentDocument!;
    const family = JSON.stringify(font);
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><style>${html.includes('class="eq') ? equationCss() : ''}${style.replace(/@font-face[^}]*Fraunces[^}]*}/g, '').replace(/\bFraunces\b/g, family.slice(1, -1))}
html, body { background: ${back} !important; padding: 0 !important; margin: 0 !important; width: ${widthPx}px; }
body { font-family: ${family}, Georgia, serif; }
.doc-worksheet { padding: 2px 0; display: flow-root; }
.bx *::first-letter { float: none !important; font: inherit !important; color: inherit !important; padding: 0 !important; margin: 0 !important; }
.doc-worksheet:has(.bx-wrap) { padding: 2px 4px 2px 1px; }
.bx .bx-strips { display: none !important; }${extra}</style></head><body>${html}</body></html>`);
    d.close();
    await d.fonts?.ready;
    await new Promise((r) => setTimeout(r, 30));
    if (html.includes('class="eq')) await (await import('./math/equationCss')).equationPictures(d);
    if (html.includes('bx-wrap')) await readyReading(d);
    ready?.(d);
    plainColours(d);
    const el = d.querySelector<HTMLElement>('.doc-worksheet') ?? d.body;
    const canvas = await html2canvas(el, { scale, backgroundColor: back, logging: false, useCORS: true, windowWidth: widthPx });
    if (!canvas.width || !canvas.height) return null;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return null;
    return { png: new Uint8Array(await blob.arrayBuffer()), w: canvas.width / scale, h: canvas.height / scale };
  } catch {
    return null;
  } finally {
    frame.remove();
  }
}
