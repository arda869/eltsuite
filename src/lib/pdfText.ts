// Hidden text that makes a PDF searchable and its words selectable. Pages that are drawn as pictures
// (a worksheet page, a Collab document) get every word they show written over the
// picture in invisible type, in the place it appears. Used by every PDF export that draws pages as
// pictures: folderExport (Collab), pdfMake (worksheets), pdf/pdfExport (text
// boxes on a PDF file) and the Resource Hub print packs.

export type LayerWord = { t: string; x: number; y: number; w: number; h: number; angle?: number };

// Every word on the page and where it sits, in CSS pixels from the top left of the host. Words that
// are hidden, or outside the host (cut off by the page edge), are left out. The host may sit in
// another document (the worksheet's hidden frame).
export function textLayerWords(host: HTMLElement, /** the host shows this much more on its right */ more = 0, /** where the words are, when they are in a part drawn apart from the page */ inside: Node = host): LayerWord[] {
  const doc = host.ownerDocument;
  const view = doc.defaultView ?? window;
  const box = host.getBoundingClientRect(), out: LayerWord[] = [];
  const hidden = new Map<Element, boolean>();
  const isHidden = (el: Element | null) => {
    if (!el) return false;
    if (!hidden.has(el)) hidden.set(el, view.getComputedStyle(el).visibility === 'hidden');
    return hidden.get(el)!;
  };
  const walker = doc.createTreeWalker(inside, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('style,script,template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const range = doc.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (isHidden(node.parentElement)) continue;
    const text = node.data;
    for (const m of text.matchAll(/\S+/g)) {
      range.setStart(node, m.index!); range.setEnd(node, m.index! + m[0].length);
      // A word hyphenated across two lines is placed at its first part.
      const r = [...range.getClientRects()].find((rect) => rect.width > 0 && rect.height > 0);
      if (!r) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < box.left || cx > box.right + more || cy < box.top || cy > box.bottom) continue;
      out.push({ t: m[0], x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
    }
  }
  range.detach?.();
  return out;
}

// The standard PDF font covers Latin-1. A letter outside it keeps its base letter (ş → s, ł → l), so a
// search still finds the word; anything with no Latin form is left out of the hidden text.
const BASE_LETTER: Record<string, string> = { ı: 'i', İ: 'I', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ħ: 'h', Ħ: 'H', œ: 'oe', Œ: 'OE', ŋ: 'n', ĸ: 'k', ſ: 's' };
const toLatin1 = (ch: string) => (ch <= '\xff' ? ch : BASE_LETTER[ch] ?? ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
export const latin = (t: string) => [...t.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')].map(toLatin1).join('').replace(/[^\x20-\x7e\xa0-\xff]/g, '');

// Write the words, invisibly, onto the current jsPDF page. k turns CSS pixels into the PDF's units,
// ml and mt are the page margins in those units, and from is where this page starts in the host.
// unitPt is how many points one PDF unit is (1 for pt, 72 / 25.4 for mm): font sizes are in points.
export function drawTextLayer(pdf: import('jspdf').jsPDF, words: LayerWord[], at: { ml: number; mt: number; k: number; from: number; unitPt?: number }) {
  pdf.setFont('helvetica', 'normal');
  const unitPt = at.unitPt ?? 1;
  for (const w of words) {
    const t = latin(w.t);
    if (!t) continue;
    const size = Math.max(2, w.h * at.k * 0.78 * unitPt);
    pdf.setFontSize(size);
    const natural = pdf.getTextWidth(t) || 1, wide = w.w * at.k;
    const x = at.ml + w.x * at.k, y = at.mt + (w.y - at.from + w.h * 0.8) * at.k;
    try { pdf.text(t + ' ', x, y, { renderingMode: 'invisible', horizontalScale: Math.min(4, Math.max(0.25, wide / natural)), ...(w.angle ? { angle: w.angle } : {}) } as never); } catch { /* a character the font can't take */ }
  }
}

// The words of a PDF page read with pdf.js, placed as on a picture of it drawn at this viewport, so
// that a page redrawn as a picture (a print pack, black and white) keeps its words as hidden text.
type TextItemish = { str?: string; transform?: number[]; width?: number };
export async function pdfPageWords(page: { getTextContent(): Promise<{ items: unknown[] }> }, viewport: { scale: number; convertToViewportPoint(x: number, y: number): number[] }): Promise<LayerWord[]> {
  const out: LayerWord[] = [];
  const { items } = await page.getTextContent().catch(() => ({ items: [] as unknown[] }));
  for (const it of items as TextItemish[]) {
    if (!it.str?.trim() || !it.transform) continue;
    const [a, b, c, d, e, f] = it.transform;
    const [x, y] = viewport.convertToViewportPoint(e, f); // the start of the baseline, in picture pixels
    const h = Math.hypot(c, d) * viewport.scale;
    const w = (it.width ?? 0) * viewport.scale || h * it.str.length * 0.5;
    const angle = (Math.atan2(b, a) * 180) / Math.PI;
    out.push({ t: it.str, x, y: y - h * 0.8, w, h, ...(Math.abs(angle) > 0.5 ? { angle } : {}) });
  }
  return out;
}
