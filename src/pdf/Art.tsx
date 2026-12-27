import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { drawCode } from '../lib/lessonCode';
import { pdfStore, setPdfTool } from './PdfNodes';
import type { PageSize } from './pdfData';
import { shortLink } from './shortLink';
import { toView } from './screen/ui';

// A picture, or a sound or video as a QR code, on a PDF page. Both live in a box (`art` on pdfBox), so they
// move, copy, undo and download as every other box does.
export type Art = { kind: 'pic'; src: string; alt: string; credit?: string; ar: number; /** Somebody's signature. */ sign?: true } | { kind: 'qr'; url: string; title: string; video: boolean };

export function ArtBody({ a, move, remove }: { a: Art; move?: (dx: number, dy: number) => void; remove?: () => void }) {
  const [svg, setSvg] = useState('');
  const url = a.kind === 'qr' ? a.url : '';
  useEffect(() => { let live = true; if (url) void drawCode(url).then((c) => { if (live) setSvg(c.svg); }).catch(() => {}); return () => { live = false; }; }, [url]);
  const keys = move && {
    tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => {
      const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
      if (d) { e.preventDefault(); e.stopPropagation(); move(d[0] * (e.shiftKey ? 0.02 : 0.004), d[1] * (e.shiftKey ? 0.02 : 0.004)); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); remove?.(); }
    },
  };
  if (a.kind === 'pic') return <span className="pdf-art pic" contentEditable={false} role="img" aria-label={a.alt || 'Picture'} {...keys}><img src={a.src} alt="" draggable={false} style={{ aspectRatio: String(a.ar || 1) }} />{a.credit && <small>{a.credit}</small>}</span>;
  return (
    <span className="pdf-art qr" contentEditable={false} role="group" aria-label={`QR code: ${a.title}`} data-ready={svg ? '1' : undefined} {...keys}>
      <span className="pdf-qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <span className="pdf-qr-t"><b>{a.video ? 'Scan to watch' : 'Scan to listen'}</b><strong>{a.title}</strong><span>{shortLink(a.url)}</span></span>
    </span>
  );
}

/** An empty place for something this size, nearest the middle of the screen; the middle itself when the page is full. */
function freeSpot(page: number, w: number, h: number, mid: number): { x: number; y: number } {
  const plain = { x: (1 - w) / 2, y: Math.max(0.01, Math.min(0.98 - h, mid - h / 2)) }, wrap = document.querySelectorAll<HTMLElement>('.pdf-stack .pdf-page')[page], drawn = wrap instanceof HTMLCanvasElement ? wrap : wrap?.querySelector('canvas');
  if (!wrap || !drawn?.width) return plain;
  const W = 80, H = Math.round((W * drawn.height) / drawn.width), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, r = wrap.getBoundingClientRect();
  // Drawn at four times the size first, so thin letters still count.
  c.width = W * 4; c.height = H * 4; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(drawn, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data, sum = new Uint32Array((W + 1) * (H + 1)), full = new Uint8Array(W * H);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 690) full[(y >> 2) * W + (x >> 2)] = 1; }
  document.querySelectorAll('.pdf-stack .pdf-box').forEach((b) => { const q = b.getBoundingClientRect(); for (let y = Math.floor(((q.top - r.top) / r.height) * H); y < ((q.bottom - r.top) / r.height) * H; y++) for (let x = Math.floor(((q.left - r.left) / r.width) * W); x < ((q.right - r.left) / r.width) * W; x++) if (x >= 0 && y >= 0 && x < W && y < H) full[y * W + x] = 1; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sum[(y + 1) * (W + 1) + x + 1] = full[y * W + x] + sum[y * (W + 1) + x + 1] + sum[(y + 1) * (W + 1) + x] - sum[y * (W + 1) + x];
  const bw = Math.ceil(w * W) + 2, bh = Math.ceil(h * H) + 2;
  let best: { x: number; y: number } | null = null, near = Infinity;
  for (let y = 3; y + bh < H - 3; y++) for (let x = 4; x + bw < W - 4; x++) {
    if (sum[(y + bh) * (W + 1) + x + bw] - sum[y * (W + 1) + x + bw] - sum[(y + bh) * (W + 1) + x] + sum[y * (W + 1) + x]) continue;
    const far = Math.abs((y + bh / 2) / H - mid) * 1.4 + Math.abs((x + bw / 2) / W - 0.5) * 0.5;
    if (far < near) { near = far; best = { x: (x + 1) / W, y: (y + 1) / H }; }
  }
  return best ?? plain;
}
/** Puts it in an empty place near the middle of the screen, chosen and ready to drag. */
export const placeArt = (editor: Editor, art: Art, page: number, pages: PageSize[]) => {
  const size = pages[page];
  if (!size) return;
  // A code is 20 mm with its words beside it; a picture starts at a third of the page, a signature at a quarter.
  const most = art.kind === 'pic' && art.sign ? 0.24 : 0.4, w = art.kind === 'qr' ? Math.min(0.9, 200 / size.w) : Math.min(most, ((most * art.ar * size.h) / size.w) * (most < 0.4 ? 0.3 : 1)), h = art.kind === 'qr' ? 60 / size.h : (w * size.w) / art.ar / size.h;
  placeBox(editor, { art }, [w, h], page, pages);
};
/** Words in a text box of their own, such as today's date. */
export const placeWords = (editor: Editor, words: string, page: number, pages: PageSize[]) => { const size = pages[page]; if (size) placeBox(editor, { fs: 12 }, [Math.min(0.9, (words.length * 6.4 + 12) / size.w), 20 / size.h], page, pages, words); };
function placeBox(editor: Editor, attrs: { art?: Art; fs?: number }, [w, h]: [number, number], page: number, pages: PageSize[], words = '') {
  const block = editor.state.doc.firstChild, size = pages[page];
  if (!block || !size) return;
  const wrap = document.querySelectorAll('.pdf-stack .pdf-page')[page]?.getBoundingClientRect(), view = document.querySelector('.pdff-page')?.getBoundingClientRect();
  const mid = wrap && view && wrap.height ? ((Math.max(wrap.top, view.top) + Math.min(wrap.bottom, view.bottom)) / 2 - wrap.top) / wrap.height : 0.5, at0 = freeSpot(page, w, h, mid);
  const { schema } = editor.state, at = 1 + block.content.size, box = schema.nodes.pdfBox.create({ page, x: at0.x, y: at0.y, w, tone: 'clear', ...attrs }, schema.nodes.paragraph.create(null, words ? schema.text(words) : undefined)), tr = editor.state.tr.insert(at, box);
  tr.setSelection(NodeSelection.create(tr.doc, at));
  editor.view.dispatch(tr);
  if (pdfStore(editor).tool !== 'select') setPdfTool(editor, 'select');
  window.setTimeout(() => { const b = document.querySelector('.pdf-stack .pdf-box.on')?.getBoundingClientRect(), v = document.querySelector('.pdff-page')?.getBoundingClientRect(); if (b && v && (b.bottom > v.bottom - 8 || b.top < v.top + 8)) toView('.pdf-stack .pdf-box.on'); }, 80);
}
/** A picture as a plain JPEG or PNG kept in the file, with its shape. */
export async function readPicture(src: string): Promise<{ src: string; ar: number }> {
  const img = new Image();
  if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const ar = img.naturalWidth / img.naturalHeight || 1;
  if (/^data:image\/(jpeg|png)/.test(src)) return { src, ar };
  const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return { src: c.toDataURL('image/jpeg', 0.85), ar };
}
