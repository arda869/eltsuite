// Highlighting words: from the invisible words over a page, which ones a drag goes across. Lines are
// kept apart, so a highlight follows the words and not the margins. A photo has no words of its own:
// there a highlight is a box.
type R = { l: number; t: number; r: number; b: number };
export type WordRow = R;

export function wordsOn(wrap: HTMLElement): R[] {
  const host = wrap.querySelector('.textLayer');
  if (!host || host.querySelector('.ocr-word')) return [];
  const out: R[] = [], range = document.createRange(), w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode())
    for (const m of (n.nodeValue ?? '').matchAll(/\S+/g)) {
      range.setStart(n, m.index!); range.setEnd(n, m.index! + m[0].length);
      const b = range.getBoundingClientRect();
      if (b.width && b.height) out.push({ l: b.left, t: b.top, r: b.right, b: b.bottom });
    }
  return out;
}
const away = (w: R, x: number, y: number) => { const h = w.b - w.t, dy = Math.max(w.t - y, 0, y - w.b), dx = Math.max(w.l - x, 0, x - w.r); return dx + dy * 6 + (dy > h * 0.9 ? 1e4 : 0); };
export const nearest = (words: R[], x: number, y: number) => { let at = -1, d = Infinity; words.forEach((w, i) => { const k = away(w, x, y); if (k < d) { d = k; at = i; } }); return { at, d }; };
// The lines between two words, in reading order. A drag straight down one column stays in it.
export function rowsBetween(words: R[], a: number, z: number): R[] {
  const [from, to] = a <= z ? [a, z] : [z, a], rows: R[] = [];
  for (const w of words.slice(from, to + 1)) {
    const l = rows[rows.length - 1], h = w.b - w.t;
    if (l && Math.abs((l.t + l.b) / 2 - (w.t + w.b) / 2) < h * 0.45 && w.l >= l.l - 1 && w.l - l.r < h * 2.5) { l.r = Math.max(l.r, w.r); l.t = Math.min(l.t, w.t); l.b = Math.max(l.b, w.b); } else rows.push({ ...w });
  }
  return rows;
}
// The size of the words round a place on the page, in the page's own points.
export function sizeNear(wrap: HTMLElement | undefined, x: number, y: number, pxPerPoint: number): number {
  let best = 0, d = Infinity;
  wrap?.querySelectorAll<HTMLElement>('.textLayer span').forEach((s) => {
    if (!s.textContent?.trim() || s.classList.contains('markedContent')) return;
    const r = s.getBoundingClientRect(), k = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (k < d) { d = k; best = parseFloat(getComputedStyle(s).fontSize) / pxPerPoint; }
  });
  return best ? Math.max(6, Math.min(36, Math.round(best * 2) / 2)) : 12;
}
