import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { MARK_COLORS, inkColor } from './colours';
import type { Art } from './Art';
import { asLearnerBox, hasQuestion } from './learnerBox';
import { arePictures, asPictures, notePictures, openPages, PROTECTED_COPY, ProtectedPdf } from './protected';
import { shownPage } from './shownPage';
import { BOX_W } from './PdfStack';
import { tell } from '../lib/ask';
import { latin, textLayerWords, type LayerWord } from '../lib/pdfText';

// The PDF as it looks in ELT Suite: the original pages, untouched and sharp, with the highlights and
// drawings drawn on as shapes and each text box as a crisp picture where it sits, with its words
// written over it in invisible type so they can be searched and copied. Answer boxes, and the
// answers in questions, are left out unless asked for.

const hexRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex) ?? ['', 'ff', 'ff', '00'];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
};
// A highlight colour as solid RGB: the mark colours are CSS colours, sometimes with alpha.
function markRgb(k: string): [number, number, number] {
  const bg = MARK_COLORS.find((c) => c.k === k)?.bg ?? '#ffe066';
  const probe = document.createElement('span');
  probe.style.color = bg;
  document.body.append(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  const n = c.match(/[\d.]+/g)?.map(Number) ?? [255, 224, 102];
  return [n[0] / 255, n[1] / 255, n[2] / 255];
}

// asItIs: nothing is written into it afterwards, so a protected PDF without notes can go out untouched.
export type ExportChoice = { answers: boolean; asItIs?: boolean; ocr?: Record<number, import('./ocr').OcrPage> };

export async function annotatedPdf(bytes: Uint8Array, editor: Editor, opts: ExportChoice): Promise<Uint8Array> {
  const [{ rgb, BlendMode, StandardFonts, pushGraphicsState, popGraphicsState, concatTransformationMatrix }, { toPng }] = await Promise.all([import('pdf-lib/dist/pdf-lib.esm.js'), import('html-to-image')]); // the self-contained ES module build
  let block: PMNode | null = null;
  editor.state.doc.descendants((n) => { if (!block && n.type.name === 'pdfBlock') block = n; return !block; });
  if (!block) return bytes;
  const b = block as PMNode;
  // A protected PDF can't be written into: with nothing to add it goes out as it is, otherwise as pictures of its pages.
  const plain = await openPages(bytes).catch((e) => { if (e instanceof ProtectedPdf) return null; throw e; });
  if (!plain && opts.asItIs && !b.childCount) return bytes;
  const pdf = plain ?? (await asPictures(bytes));
  const first = Number(b.attrs.first) || 0;
  const pageAt = (i: number) => pdf.getPage(Math.min(pdf.getPageCount() - 1, first + i));
  // A turned or cropped page (Page tools, or a scan saved sideways): notes are kept as the page shows, so we
  // draw in the page as shown, through a transform to the page's own coordinates.
  type P = ReturnType<typeof pdf.getPage>;
  const turned = new Set<P>();
  const shown = (page: P) => {
    const s = shownPage(page);
    if (s.to && !turned.has(page)) {
      turned.add(page);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...s.to));
    }
    return s;
  };
  const jobs: Promise<void>[] = [];
  // A text box's words, for the invisible text drawn over its picture.
  const boxWords: { page: ReturnType<typeof pageAt>; x: number; top: number; k: number; H: number; words: LayerWord[] }[] = [];
  const shapes: { page: ReturnType<typeof pageAt>; W: number; H: number; a: Record<string, unknown> }[] = [];
  if (opts.answers) document.documentElement.setAttribute('data-answers-red', '');
  b.forEach((child, offset) => {
    const a = child.attrs as Record<string, unknown>;
    const page = pageAt(Number(a.page) || 0);
    const { width: W, height: H } = shown(page);
    if (child.type.name === 'pdfMark') {
      const [r, g, bl] = markRgb(String(a.color || 'yellow'));
      page.drawRectangle({ x: Number(a.x) * W, y: H - (Number(a.y) + Number(a.h)) * H, width: Number(a.w) * W, height: Number(a.h) * H, color: rgb(r, g, bl), opacity: 0.45, blendMode: BlendMode.Multiply });
    } else if (child.type.name === 'pdfShape') {
      shapes.push({ page, W, H, a });
    } else if (child.type.name === 'pdfInk') {
      const pts = (a.pts as [number, number][]) ?? [];
      if (pts.length < 2) return;
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(p[0] * W).toFixed(2)} ${(p[1] * H).toFixed(2)}`).join(' ');
      const [r, g, bl] = hexRgb(inkColor(String(a.color || 'ink')));
      page.drawSvgPath(d, { x: 0, y: H, borderColor: rgb(r, g, bl), borderWidth: Math.max(1.2, W / 420) * (Number(a.t) || 1), borderLineCap: 1 as never });
    } else if (child.type.name === 'pdfBox') {
      if (a.key && !opts.answers) return;
      // The box as it shows on the page, without its handle bar or selection.
      const pos = b === block ? findPos(editor, child) : null;
      const el = pos !== null ? (editor.view.nodeDOM(pos) as HTMLElement | null) : null;
      const box = el?.classList.contains('pdf-box') ? el : el?.querySelector<HTMLElement>('.pdf-box') ?? null;
      if (!box) return;
      jobs.push((async () => {
        const rect = box.getBoundingClientRect();
        if (!rect.width) return;
        const art = a.art as Art | null;
        // A picture goes in as it is, at its own size; its words, if any, are only its credit.
        if (art?.kind === 'pic') {
          const pic = art.src.startsWith('data:image/png') ? await pdf.embedPng(art.src) : await pdf.embedJpg(art.src), pw = Number(a.w) * W, ph = pw / (art.ar || 1), px = Number(a.x) * W, py = H - Number(a.y) * H;
          page.drawImage(pic, { x: px, y: py - ph, width: pw, height: ph });
          if (art.credit) { const font = await pdf.embedFont(StandardFonts.Helvetica), t = latin(art.credit); if (t) page.drawText(t, { x: px, y: py - ph - 7, size: Math.min(6, 6 * (pw / Math.max(1, font.widthOfTextAtSize(t, 6)))), font, color: rgb(0.4, 0.38, 0.35) }); }
          return;
        }
        // Without what only the editor draws: its marks, its cursors, and the empty picture it ends a line with.
        const put = async (box: HTMLElement, inside: Node = box) => {
          const rect = box.getBoundingClientRect();
          const png = await toPng(box, { pixelRatio: 3, cacheBust: true, filter: (n) => !(n instanceof HTMLElement && (n.tagName === 'STYLE' || n.classList.contains('pdf-box-bar') || n.matches('.ProseMirror-gapcursor, .ProseMirror-separator, .collaboration-cursor__caret'))), style: { boxShadow: 'none', outline: 'none', transform: 'none', margin: '0px', inset: '0px' } }); // inset: the copy must not keep its place on the page, or its words fall outside the picture
          const img = await pdf.embedPng(png);
          // A box whose answer was too long for it has grown over the page, on the side where there was room.
          const grown = (k: string) => parseFloat(box.style.getPropertyValue(k)) || 0, own = Number(a.w) * W, one = own / (Number(a.w) * BOX_W), long = grown('--ans-w') > 0 && !!box.querySelector('.long'), w = long ? grown('--ans-w') * one : own, left = Number(a.x) * W + (long ? grown('--ans-x') * one : 0);
          const h = w * (rect.height / rect.width);
          page.drawImage(img, { x: left, y: H - Number(a.y) * H - h, width: w, height: h });
          boxWords.push({ page, x: left, top: H - Number(a.y) * H, k: w / rect.width, H, words: textLayerWords(box, 0, inside) });
        };
        if (!opts.answers && hasQuestion(child)) await asLearnerBox(box, child, put);
        else await put(box);
      })());
    }
    void offset;
  });
  try { await Promise.all(jobs); } finally { document.documentElement.removeAttribute('data-answers-red'); }
  if (boxWords.some((b) => b.words.length)) {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (const { page, x, top, k, words } of boxWords)
      for (const w of words) {
        const t = latin(w.t);
        if (!t) continue;
        try { page.drawText(t, { x: x + w.x * k, y: top - (w.y + w.h * 0.8) * k, size: Math.max(2, w.h * k * 0.78), font, opacity: 0 }); } catch { /* a character the font can't show */ }
      }
  }
  // Shapes and stamps, as vector shapes in the pen colour.
  if (shapes.length) {
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    for (const { page, W, H, a } of shapes) {
      const [r, g, bl] = hexRgb(inkColor(String(a.color || 'ink')));
      const colour = rgb(r, g, bl);
      const x1 = Number(a.x1) * W, y1 = Number(a.y1) * H, x2 = Number(a.x2) * W, y2 = Number(a.y2) * H;
      const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      const width = Math.max(1.4, W / 340);
      const path = (d: string, k = 1) => page.drawSvgPath(d, { x: 0, y: H, borderColor: colour, borderWidth: width * k, borderLineCap: 1 as never });
      const at = (fx: number, fy: number) => `${(l + fx * w).toFixed(2)} ${(t + fy * h).toFixed(2)}`;
      switch (a.kind) {
        case 'line': path(`M${x1} ${y1}L${x2} ${y2}`); break;
        case 'arrow': {
          const ang = Math.atan2(y2 - y1, x2 - x1), len = Math.min(0.03 * W, Math.hypot(x2 - x1, y2 - y1) * 0.35);
          const p = (d: number) => `${x2 - len * Math.cos(ang + d)} ${y2 - len * Math.sin(ang + d)}`;
          path(`M${x1} ${y1}L${x2} ${y2}M${p(0.45)}L${x2} ${y2}L${p(-0.45)}`);
          break;
        }
        case 'rect': page.drawRectangle({ x: l, y: H - t - h, width: w, height: h, borderColor: colour, borderWidth: width }); break;
        case 'ellipse': page.drawEllipse({ x: l + w / 2, y: H - t - h / 2, xScale: w / 2, yScale: h / 2, borderColor: colour, borderWidth: width }); break;
        case 'tick': path(`M${at(0.1, 0.55)}L${at(0.4, 0.85)}L${at(0.92, 0.15)}`, 1.4); break;
        case 'cross': path(`M${at(0.15, 0.15)}L${at(0.85, 0.85)}M${at(0.85, 0.15)}L${at(0.15, 0.85)}`, 1.4); break;
        case 'signA': case 'signB': {
          const solid = a.kind === 'signA';
          page.drawRectangle({ x: l, y: H - t - h, width: w, height: h, color: solid ? colour : rgb(1, 1, 1), borderColor: colour, borderWidth: width * 0.8 });
          const size = h * 0.68, letter = solid ? 'A' : 'B';
          page.drawText(letter, { x: l + w / 2 - bold.widthOfTextAtSize(letter, size) / 2, y: H - t - h * 0.74, size, font: bold, color: solid ? rgb(1, 1, 1) : colour });
          break;
        }
      }
    }
  }
  // Scanned pages: the words OCR found go in as invisible text in their places, so the PDF can be
  // searched and its words copied in any PDF reader.
  if (opts.ocr && Object.keys(opts.ocr).length) {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const safe = (t: string) => t.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '');
    for (const [k, p] of Object.entries(opts.ocr)) {
      const n = Number(k);
      if (n < 0 || n >= pdf.getPageCount()) continue;
      const page = pdf.getPage(n);
      const { width: W, height: H } = shown(page);
      for (const w of p.words) {
        const t = safe(w.t);
        if (!t) continue;
        const size = Math.max(2, w.h * H * 0.9);
        try { page.drawText(t, { x: w.x * W, y: H - (w.y + w.h) * H + w.h * H * 0.18, size, font, opacity: 0 }); } catch { /* a character the font can't show */ }
      }
    }
  }
  turned.forEach((page) => page.pushOperators(popGraphicsState()));
  const out = await pdf.save();
  return plain ? out : notePictures(out);
}

function findPos(editor: Editor, node: PMNode): number | null {
  let at: number | null = null;
  editor.state.doc.descendants((n, pos) => { if (at === null && n === node) at = pos; return at === null; });
  return at;
}

export function savePdf(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = (name || 'PDF').replace(/[\\/:*?"<>|]+/g, ' ').trim().replace(/\.pdf$/i, '') + '.pdf';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  if (arePictures(bytes)) void tell(PROTECTED_COPY);
}

export function printPdf(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const w = window.open(url, '_blank');
  if (!w) throw new Error('Your browser blocked the print window. Allow pop-ups, or download the PDF and print it.');
  window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
}
