import type { DPage, El } from './model';
import { pageCanvas, pageText, type Env } from './render';
import { drawTextLayer } from '../lib/pdfText';
import { brandMark, credit } from '../lib/brand';
import { bleedEls, bleedPx, pagePrintBox, pdfLayout, pictureName, pixelSize, PRINT_SCALE, safeName, SCREEN_PDF_SCALE, type Format, type Picked } from './exportPlan';

export { safeName };

// ------------------------------------------------------------------ removing a background

// Like a magic eraser: the colour where you click, and every colour like it joined to it, becomes
// see-through. Works best on pictures with a plain background (clip art, photos on white).
export function eraseFrom(im: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }, px: number, py: number, tolerance = 32, everywhere = false): HTMLCanvasElement {
  const w = (im.naturalWidth || im.width) as number;
  const h = (im.naturalHeight || im.height) as number;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const data = g.getImageData(0, 0, w, h);
  const d = data.data;
  const sx = Math.max(0, Math.min(w - 1, Math.round(px)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(py)));
  const i0 = (sy * w + sx) * 4;
  const [r0, g0, b0] = [d[i0], d[i0 + 1], d[i0 + 2]];
  const t2 = tolerance * tolerance * 3;
  const near = (i: number) => d[i + 3] > 0 && (d[i] - r0) ** 2 + (d[i + 1] - g0) ** 2 + (d[i + 2] - b0) ** 2 <= t2;
  const done = new Uint8Array(w * h);
  if (everywhere) {
    for (let k = 0; k < w * h; k++) if (near(k * 4)) done[k] = 1;
  } else {
    const stack = [sy * w + sx];
    while (stack.length) {
      const k = stack.pop()!;
      if (done[k] || !near(k * 4)) continue;
      done[k] = 1;
      const x = k % w;
      if (x > 0) stack.push(k - 1);
      if (x < w - 1) stack.push(k + 1);
      if (k >= w) stack.push(k - w);
      if (k < w * (h - 1)) stack.push(k + w);
    }
  }
  // Soften the edge: pixels next to the cleared area become half see-through.
  for (let k = 0; k < w * h; k++) {
    if (done[k]) d[k * 4 + 3] = 0;
    else if (d[k * 4 + 3] && ((k % w > 0 && done[k - 1]) || (k % w < w - 1 && done[k + 1]) || (k >= w && done[k - w]) || (k < w * (h - 1) && done[k + w]))) d[k * 4 + 3] = Math.round(d[k * 4 + 3] * 0.5);
  }
  g.putImageData(data, 0, 0);
  return c;
}

// Where a point on the page falls in a picture's own pixels, allowing for turning, flipping and cropping.
export function pagePointToImage(e: El, x: number, y: number, iw: number, ih: number) {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const a = (-(e.rot ?? 0) * Math.PI) / 180;
  let lx = (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a);
  let ly = (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
  if (e.flipX) lx = -lx;
  if (e.flipY) ly = -ly;
  const u = (lx + e.w / 2) / e.w;
  const v = (ly + e.h / 2) / e.h;
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: (c.x + u * c.w) * iw, y: (c.y + v * c.h) * ih, inside: u >= 0 && u <= 1 && v >= 0 && v <= 1 };
}

// ------------------------------------------------------------------ downloads

export type Copy = { view: Env['view']; learner: boolean; label: string };

const saveBlob = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

// Every download carries a small logo in the bottom-right corner: the organisation's, or ELT Suite's.
let brandImg: Promise<{ img: HTMLImageElement; w: number; h: number } | null> | null = null;
function brandPicture() {
  brandImg ??= brandMark().then((b) => new Promise<{ img: HTMLImageElement; w: number; h: number } | null>((res) => {
    const img = new Image();
    img.onload = () => res({ img, w: b.w, h: b.h });
    img.onerror = () => res(null);
    img.src = b.dataUrl;
  })).catch(() => null);
  return brandImg;
}
// `inset` keeps the logo inside the trimmed page when the picture has a bleed around it.
export async function stampBrand(c: HTMLCanvasElement, inset = 0) {
  const b = await brandPicture();
  if (!b) return c;
  const g = c.getContext('2d')!;
  const side = Math.min(c.width, c.height) - 2 * inset;
  const h = Math.max(14, Math.round(side * 0.022));
  const w = Math.round((b.w / b.h) * h);
  const pad = Math.round(h * 0.45), m = Math.round(side * 0.025);
  const x = c.width - inset - m - w - pad * 2, y = c.height - inset - m - h - pad * 2;
  g.save();
  g.globalAlpha = 0.9;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(x, y, w + pad * 2, h + pad * 2, pad);
  g.fill();
  g.globalAlpha = 1;
  g.drawImage(b.img, x + pad, y + pad, w, h);
  g.restore();
  return c;
}

export async function downloadImage(page: DPage, els: El[], env: Env, name: string, type: 'png' | 'jpg', scale = 2) {
  const c = await stampBrand(pageCanvas(page, els, env, scale));
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), type === 'png' ? 'image/png' : 'image/jpeg', 0.92));
  saveBlob(blob, `${safeName(name)}.${type}`);
}

export async function pageBlob(page: DPage, els: El[], env: Env, scale = 2) {
  const c = pageCanvas(page, els, env, scale);
  return new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
}

const PT = 0.75; // points per page pixel (96 to the inch)

async function buildPdf(pages: DPage[], els: El[], env: Env, name: string, copies: Copy[]) {
  const { jsPDF } = await import('jspdf');
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const cp of copies)
    for (const p of pages) {
      const w = p.w * PT;
      const h = p.h * PT;
      const o = w > h ? 'l' : 'p';
      if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [w, h], orientation: o, compress: true });
      else pdf.addPage([w, h], o);
      const c = await stampBrand(pageCanvas(p, els, { ...env, view: cp.view, learner: cp.learner }, 2.5));
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h, undefined, 'FAST');
      // The words on the page, hidden over the picture, so the PDF can be searched and copied.
      drawTextLayer(pdf, pageText(p, els, { ...env, view: cp.view, learner: cp.learner }), { ml: 0, mt: 0, k: PT, from: 0 });
    }
  pdf?.setProperties({ title: name, author: credit().by, creator: 'ELT Suite' });
  return pdf;
}
export async function downloadPdf(pages: DPage[], els: El[], env: Env, name: string, copies: Copy[]) {
  const pdf = await buildPdf(pages, els, env, name, copies);
  if (pdf) saveBlob(pdf.output('blob'), `${safeName(name)}.pdf`);
}

// ------------------------------------------------------------------ choosing pages and format (D02, D03)

// What the teacher chose in "Choose pages and format": the pages (only what this copy shows on them),
// and how to make them.
export type ExportJob = {
  format: Format;
  pages: Picked[];
  env: Env; // pictures, accent, and which copy (view, learner)
  name: string;
  scale?: number; // pictures: 1, 2 or 3 times the page's size
  quality?: number; // JPG and screen PDF: 0.5 to 1
  transparent?: boolean; // PNG: no page colour
  pdf?: 'screen' | 'print';
  bleedMm?: number; // print PDF
  marks?: boolean; // print PDF: crop marks
};

const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(Error('Picture too big'))), type, quality));

// One page as a picture, as chosen.
async function pagePicture(p: Picked, job: ExportJob) {
  const s = pixelSize(p.page, job.scale ?? 2).scale;
  const transparent = job.format === 'png' && !!job.transparent;
  const c = await stampBrand(pageCanvas(p.page, p.els, { ...job.env, transparent }, s));
  return toBlob(c, job.format === 'png' ? 'image/png' : 'image/jpeg', job.format === 'jpg' ? job.quality ?? 0.92 : undefined);
}

// The file for a job: one picture, a ZIP of pictures, or a PDF.
export async function exportFile(job: ExportJob): Promise<{ blob: Blob; file: string }> {
  if (!job.pages.length) throw Error('No pages');
  const base = safeName(job.name);
  if (job.format !== 'pdf') {
    if (job.pages.length === 1) return { blob: await pagePicture(job.pages[0], job), file: `${base}.${job.format}` };
    const { zipSync } = await import('fflate');
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    const total = Math.max(...job.pages.map((p) => p.n));
    for (const p of job.pages) files[pictureName(p, total, job.format)] = [new Uint8Array(await (await pagePicture(p, job)).arrayBuffer()), { level: 0 }];
    return { blob: new Blob([zipSync(files)], { type: 'application/zip' }), file: `${base}.zip` };
  }
  const { jsPDF } = await import('jspdf');
  let pdf: InstanceType<typeof jsPDF> | null = null;
  const print = job.pdf === 'print';
  for (const p of job.pages) {
    // For printing: the page at its paper size, 300 dots to the inch, with any bleed and crop marks
    // around it. For screens: the page as it is, smaller.
    const box = pagePrintBox(p.page, print ? job.bleedMm ?? 0 : 0, print && !!job.marks);
    const L = pdfLayout(box);
    const b = print ? bleedPx(p.page, box.bleed) : 0;
    const s = pixelSize(p.page, print ? PRINT_SCALE : SCREEN_PDF_SCALE, b).scale;
    const o = L.media[0] > L.media[1] ? 'l' : 'p';
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: L.media, orientation: o, compress: true });
    else pdf.addPage(L.media, o);
    const c = await stampBrand(pageCanvas(p.page, bleedEls(p.page, p.els, b), { ...job.env, bleed: b }, s), b * s);
    pdf.addImage(c.toDataURL('image/jpeg', print ? 0.95 : job.quality ?? 0.85), 'JPEG', L.picture.x, L.picture.y, L.picture.w, L.picture.h, undefined, 'FAST');
    // The words on the page, hidden over the picture, so the PDF can be searched and copied. The
    // picture includes any bleed, so the page itself starts that far in.
    const k = L.picture.w / (p.page.w + 2 * b);
    drawTextLayer(pdf, pageText(p.page, p.els, { ...job.env, bleed: 0 }), { ml: L.picture.x + b * k, mt: L.picture.y + b * k, k, from: 0 });
    if (print) {
      // The boxes a print shop reads: where to trim, and how far the bleed goes.
      const ctx = (pdf as unknown as { getCurrentPageInfo(): { pageContext: Record<string, unknown> } }).getCurrentPageInfo().pageContext;
      ctx.trimBox = L.trimBox;
      if (box.bleed) ctx.bleedBox = L.bleedBox;
      if (L.marks.length) {
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.25);
        for (const [x1, y1, x2, y2] of L.marks) pdf.line(x1, y1, x2, y2);
      }
    }
  }
  pdf!.setProperties({ title: job.name, author: credit().by, creator: 'ELT Suite' });
  return { blob: pdf!.output('blob'), file: `${base}.pdf` };
}
export async function saveExport(job: ExportJob) {
  const { blob, file } = await exportFile(job);
  saveBlob(blob, file);
  return blob.size;
}

// A design as a PDF, for downloading a whole folder: everything loaded first.
export async function designPdfBytes(id: string, title: string): Promise<Uint8Array | null> {
  const [{ getDocs, getDoc }, m, a] = await Promise.all([import('firebase/firestore'), import('./model'), import('./assets')]);
  const pages = (await getDocs(m.pagesCol(id))).docs.map((x) => ({ id: x.id, ...(x.data() as Omit<DPage, 'id'>) })).sort((x, y) => x.order - y.order);
  if (!pages.length) return null;
  const els = (await getDocs(m.elsCol(id))).docs.map((x) => ({ id: x.id, ...(x.data() as Omit<El, 'id'>) }));
  const accent = ((await getDoc(m.metaRef(id))).data()?.accent as string | undefined) ?? '#c8764a';
  const imgs = new Map<string, CanvasImageSource>();
  await a.drawnImages(pages, els, accent, imgs);
  await Promise.all(
    els.map(async (e) => {
      try {
        if (e.t === 'image' && e.img) imgs.set(e.img, await m.loadPicture(id, e.img));
        if (e.t === 'figure' && e.figure?.kind === 'map' && e.figure.backgroundImage) imgs.set(e.figure.backgroundImage, await m.loadPicture(id, e.figure.backgroundImage));
        if (e.font) await m.ensureFont(e.font);
      } catch {
        /* drawn without it */
      }
    }),
  );
  const pdf = await buildPdf(pages, els, { imgs, view: 'all', accent }, title, [{ view: 'all', learner: false, label: '' }]);
  return pdf ? new Uint8Array(pdf.output('arraybuffer')) : null;
}

// Cut-out cards: each page cut into equal pieces, laid out on A4 with dashed lines to cut along,
// and scissors in the accent. Shuffled for a jigsaw.
export async function downloadCards(pages: DPage[], els: El[], env: Env, name: string, rows: number, cols: number, shuffle: boolean) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p', compress: true });
  const brand = await brandMark().catch(() => null);
  const foot = () => { if (brand) { const bh = 3.6, bw = (brand.w / brand.h) * bh; pdf.addImage(brand.dataUrl, 'PNG', 210 - 12 - bw, 297 - 8 - bh, bw, bh); } };
  const m = 12;
  const gap = 6;
  let first = true;
  for (const p of pages) {
    const c = pageCanvas(p, els, env, 2.5);
    const words = pageText(p, els, env);
    const pw = c.width / cols;
    const ph = c.height / rows;
    const pieces: (HTMLCanvasElement & { from?: { x: number; y: number } })[] = [];
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const pc: HTMLCanvasElement & { from?: { x: number; y: number } } = document.createElement('canvas');
        pc.width = Math.round(pw);
        pc.height = Math.round(ph);
        pc.getContext('2d')!.drawImage(c, k * pw, r * ph, pw, ph, 0, 0, pc.width, pc.height);
        pc.from = { x: (k * p.w) / cols, y: (r * p.h) / rows }; // where the piece was, in page pixels
        pieces.push(pc);
      }
    if (shuffle) pieces.sort(() => Math.random() - 0.5);
    // As many as fit on a page, the same size each, keeping the shape of the pieces.
    const ratio = ph / pw;
    let per = Math.max(1, Math.min(cols, 3));
    let cw = (210 - 2 * m - gap * (per - 1)) / per;
    while (cw * ratio > 297 - 2 * m && per < 6) per++, (cw = (210 - 2 * m - gap * (per - 1)) / per);
    const ch = cw * ratio;
    const down = Math.max(1, Math.floor((297 - 2 * m + gap) / (ch + gap)));
    pieces.forEach((pc, i) => {
      const at = i % (per * down);
      if (at === 0) {
        if (!first) pdf.addPage('a4', 'p');
        first = false;
        foot();
      }
      const x = m + (at % per) * (cw + gap);
      const y = m + Math.floor(at / per) * (ch + gap);
      pdf.addImage(pc.toDataURL('image/jpeg', 0.9), 'JPEG', x, y, cw, ch, undefined, 'FAST');
      // The piece's own words, hidden over it, so the cards can be searched too.
      const kk = cw / (p.w / cols), f = pc.from!;
      const own = words.filter((w) => { const cx = w.x + w.w / 2, cy = w.y + w.h / 2; return cx >= f.x && cx < f.x + p.w / cols && cy >= f.y && cy < f.y + p.h / rows; });
      drawTextLayer(pdf, own, { ml: x - f.x * kk, mt: y, k: kk, from: f.y, unitPt: 72 / 25.4 });
      pdf.setLineDashPattern([2, 1.5], 0);
      pdf.setDrawColor(150, 145, 138);
      pdf.setLineWidth(0.3);
      pdf.rect(x, y, cw, ch);
      if (at === 0) {
        pdf.setLineDashPattern([], 0);
        // Scissors, drawn: two loops and two blades.
        pdf.setDrawColor(env.accent);
        pdf.setLineWidth(0.35);
        const sx = x + 2;
        const sy = y - 3.2;
        pdf.circle(sx, sy - 1, 0.8);
        pdf.circle(sx, sy + 1, 0.8);
        pdf.line(sx + 0.7, sy - 0.6, sx + 4, sy + 0.8);
        pdf.line(sx + 0.7, sy + 0.6, sx + 4, sy - 0.8);
      }
    });
  }
  pdf.setProperties({ title: name + ' – cards', author: credit().by, creator: 'ELT Suite' });
  saveBlob(pdf.output('blob'), `${safeName(name)} – cards.pdf`);
}
