// A worksheet as a real PDF: the worksheet page is laid out in a hidden frame, exactly as it
// prints, then each page is drawn onto a PDF page of the same paper size and direction (a board is a landscape page). Every word on the page is
// also written over the picture in invisible type (pdfText.ts), so the PDF can be searched and its
// text selected and copied, like the printed worksheet saved as a PDF.
import { drawTextLayer, textLayerWords } from './pdfText';

// The worksheet laid out in a hidden frame, exactly as it prints, each page ready to be pictured.
async function withLaidOutPages<T>(html: string, use: (pages: HTMLElement[], doc: Document) => Promise<T>): Promise<T> {
  const f = document.createElement('iframe');
  // On the page so it lays out, clipped so nobody sees it.
  f.style.cssText = 'position:fixed;left:0;top:0;width:1200px;height:1300px;border:0;z-index:-1;clip-path:inset(0 0 100% 0);pointer-events:none';
  f.setAttribute('aria-hidden', 'true');
  document.body.append(f);
  try {
    const d = f.contentDocument!;
    d.open();
    d.write(html);
    d.close();
    const w = f.contentWindow as unknown as { __laidOut?: boolean };
    const t0 = Date.now();
    while (!w.__laidOut && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 120));
    if (!w.__laidOut) throw new Error('The worksheet pages did not finish laying out. Please try the export again.');
    await d.fonts.ready;
    await Promise.all([...d.images].map((i) => (i.complete ? null : new Promise((r) => ((i.onload = r), (i.onerror = r))))));
    // The pages sit centred on a grey desk on screen; for the picture each is taken on its own, with
    // no margin around it, or the PDF page would start with a strip of white and lose its right edge.
    const st = d.createElement('style');
    st.textContent = 'body { padding: 0 !important; background: #fff !important; } .page { margin: 0 !important; box-shadow: none !important; } .toolbar { display: none !important; }';
    d.head.append(st);
    const pages = [...d.querySelectorAll<HTMLElement>('.page')];
    if (!pages.length) throw new Error('The worksheet has no pages yet.');
    return await use(pages, d);
  } finally {
    f.remove();
  }
}

const usableJpeg = async (src: string) => {
  if (!src.startsWith('data:image/jpeg;base64,') || src.length < 1000) return false;
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return false; }
  if (!img.naturalWidth || !img.naturalHeight) return false;
  // A failed browser capture can also return a perfectly valid, entirely white JPEG.
  const sample = document.createElement('canvas');
  sample.width = 192;
  sample.height = 272;
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, sample.width, sample.height);
  const rgba = ctx.getImageData(0, 0, sample.width, sample.height).data;
  let marks = 0;
  for (let p = 0; p < rgba.length; p += 4) if (rgba[p] < 230 || rgba[p + 1] < 230 || rgba[p + 2] < 230) marks++;
  return marks > 12;
};

// Stands for a picture that can't be loaded: without it, one broken picture stops the whole page being drawn.
const NO_PICTURE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** One printed page as a JPEG, drawn by the browser itself (through SVG), so every colour and font comes out as on screen. */
async function pagePicture(page: HTMLElement, d: Document, index: number, pixelRatio: number, quality: number): Promise<string> {
  const h2i = await import('html-to-image');
  const r = page.getBoundingClientRect();
  if (r.width < 100 || r.height < 100) throw new Error(`Worksheet page ${index + 1} has no printable size. Please try again.`);
  const options = { imagePlaceholder: NO_PICTURE, quality, backgroundColor: '#ffffff', cacheBust: false, width: Math.round(r.width), height: Math.round(r.height), style: { margin: '0', boxShadow: 'none', transform: 'none' } };
  let jpg = '';
  try { jpg = await h2i.toJpeg(page, { ...options, pixelRatio }); } catch { /* retry below */ }
  if (!(await usableJpeg(jpg))) {
    try { jpg = await h2i.toJpeg(page, { ...options, pixelRatio: Math.min(1, pixelRatio) }); } catch { /* use the fallback below */ }
  }
  if (!(await usableJpeg(jpg))) {
    // Some browsers exhaust the SVG foreignObject canvas on later pages. Use a separate
    // renderer for those pages rather than putting a zero-size image into the PDF.
    const { default: html2canvas } = await import('html2canvas');
    plainColours(d);
    // The canvas belongs to the worksheet's own document, where its typefaces are loaded.
    const scale = Math.max(.5, Math.min(1.5, pixelRatio)), canvas = d.createElement('canvas');
    canvas.width = Math.floor(r.width * scale);
    canvas.height = Math.floor(r.height * scale);
    await html2canvas(page, { canvas, scale, backgroundColor: '#ffffff', useCORS: true, logging: false });
    jpg = canvas.toDataURL('image/jpeg', quality);
  }
  if (!(await usableJpeg(jpg))) throw new Error(`Worksheet page ${index + 1} could not be drawn. No PDF was saved; please try again.`);
  return jpg;
}

export async function worksheetPdf(html: string, paper: 'A4' | 'Letter' | 'A5' = 'A4'): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  return withLaidOutPages(html, async (pages, d) => {
    const size: [number, number] = paper === 'Letter' ? [215.9, 279.4] : paper === 'A5' ? [148, 210] : [210, 297];
    const wide = (page: HTMLElement) => page.classList.contains('land');
    const pdf = new jsPDF({ unit: 'mm', format: paper.toLowerCase(), orientation: wide(pages[0]) ? 'landscape' : 'portrait' });
    for (let i = 0; i < pages.length; i++) {
      const r = pages[i].getBoundingClientRect();
      const jpg = await pagePicture(pages[i], d, i, 2, 0.92);
      const [w, h] = wide(pages[i]) ? [size[1], size[0]] : size;
      if (i) pdf.addPage(paper.toLowerCase(), wide(pages[i]) ? 'landscape' : 'portrait');
      pdf.addImage(jpg, 'JPEG', 0, 0, w, h);
      drawTextLayer(pdf, textLayerWords(pages[i]), { ml: 0, mt: 0, k: w / r.width, from: 0, unitPt: 72 / 25.4 });
    }
    return new Uint8Array(pdf.output('arraybuffer'));
  });
}

/** Pictures of the printed pages (the first `max`), for previews: the same layout as the PDF, as JPEGs.
 *  `start` measures something on the first page while it is laid out. */
export async function worksheetPictures(html: string, { max = Infinity, pixelRatio = 1, quality = 0.85 }: { max?: number; pixelRatio?: number; quality?: number } = {}, start?: (page: HTMLElement) => number): Promise<{ pages: string[]; count: number; start?: number }> {
  return withLaidOutPages(html, async (pages, d) => {
    const out: string[] = [], from = start?.(pages[0]); // measured before a fallback renderer can touch the page
    for (let i = 0; i < Math.min(max, pages.length); i++) out.push(await pagePicture(pages[i], d, i, pixelRatio, quality));
    return { pages: out, count: pages.length, ...(from === undefined ? {} : { start: from }) };
  });
}

export const pdfName = (...parts: (string | undefined | false)[]) =>
  parts
    .filter(Boolean)
    .map((p) => String(p).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' · ')
    .slice(0, 110) || 'Worksheet';

// html2canvas cannot read colours written as color(srgb …), which is how browsers report
// color-mix(). Before the picture is taken, every such colour is written out as rgb().
const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke', 'text-decoration-color', 'column-rule-color', 'caret-color'];
const CORNERS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
const toRgb = (v: string) =>
  v.replace(/color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+%?))?\)/g, (_m, r, g, b, a) => {
    const c = (x: string) => Math.round(Math.max(0, Math.min(1, Number(x))) * 255);
    const al = a === undefined ? 1 : a.endsWith('%') ? Number(a.slice(0, -1)) / 100 : Number(a);
    return al >= 1 ? `rgb(${c(r)}, ${c(g)}, ${c(b)})` : `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${al})`;
  });
export function plainColours(doc: Document) {
  const win = doc.defaultView;
  if (!win) return;
  const rules: string[] = [];
  for (const el of Array.from(doc.querySelectorAll<HTMLElement | SVGElement>('*'))) {
    const cs = win.getComputedStyle(el);
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      if (v && v.includes('color(')) el.style.setProperty(p, toRgb(v), 'important');
    }
    // Corners written as a sum (“min(14px, 16%)”) can't be read either: they're worked out for the box's size.
    for (const p of CORNERS) {
      const v = cs.getPropertyValue(p);
      if (!v.includes('(')) continue;
      const box = el.getBoundingClientRect(), side = Math.min(box.width, box.height);
      const parts = [...v.matchAll(/([\d.]+)(px|%)/g)].map(([, n, unit]) => (unit === '%' ? (side * Number(n)) / 100 : Number(n)));
      el.style.setProperty(p, `${parts.length ? Math.min(...parts) : 0}px`, 'important');
    }
    // What a style draws before and after an element (a board's arrows) has no style of its own to write on: it gets a rule.
    for (const side of ['::before', '::after']) {
      const drawn = win.getComputedStyle(el, side);
      if (drawn.content === 'none' || drawn.content === 'normal') continue;
      const own = PROPS.flatMap((p) => { const v = drawn.getPropertyValue(p); return v.includes('color(') ? [`${p}:${toRgb(v)} !important`] : []; });
      if (!own.length) continue;
      if (!el.dataset.plain) el.dataset.plain = String(rules.length + 1);
      rules.push(`[data-plain="${el.dataset.plain}"][data-plain]${side}{${own.join(';')}}`);
    }
  }
  if (rules.length) { const sheet = doc.createElement('style'); sheet.textContent = rules.join('\n'); doc.head.append(sheet); }
}
