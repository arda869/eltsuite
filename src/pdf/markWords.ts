// Highlighting words: from the invisible words over a page, which ones a drag goes across. Lines are
// kept apart, so a highlight follows the words and not the margins. A photo has no words of its own:
// there a highlight is a box.
type R = { l: number; t: number; r: number; b: number; /** Its letters, in the page's invisible words. */ in?: { n: Text; a: number; z: number } };
export type WordRow = R;

/** `read`: also the words read from a scan, to be chosen and copied. */
export function wordsOn(wrap: HTMLElement, read = false): R[] {
  const host = wrap.querySelector('.textLayer');
  if (!host || (!read && host.querySelector('.ocr-word'))) return [];
  const out: R[] = [], range = document.createRange(), w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode())
    for (const m of (n.nodeValue ?? '').matchAll(/\S+/g)) {
      range.setStart(n, m.index!); range.setEnd(n, m.index! + m[0].length);
      const b = range.getBoundingClientRect();
      if (b.width && b.height) out.push({ l: b.left, t: b.top, r: b.right, b: b.bottom, ...(read ? { in: { n: n as Text, a: m.index!, z: m.index! + m[0].length } } : {}) });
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
// Choosing words on a page with Select: from one word to another, as the browser's own selection, so they are copied like
// any others. The words between them are in reading order, and an empty part of the page never adds any.
export function chooseWords(words: R[], a: number, z: number) {
  const from = words[Math.min(a, z)]?.in, to = words[Math.max(a, z)]?.in, s = window.getSelection();
  if (!from || !to || !s) return;
  if (a <= z) s.setBaseAndExtent(from.n, from.a, to.n, to.z); else s.setBaseAndExtent(to.n, to.z, from.n, from.a);
}
/** The first and last word of the line this one is in. */
export function lineOf(words: R[], at: number): [number, number] {
  const w = words[at], same = (o: R) => Math.abs((o.t + o.b) / 2 - (w.t + w.b) / 2) < (w.b - w.t) * 0.45;
  let a = at, z = at;
  while (a > 0 && same(words[a - 1]) && words[a].l - words[a - 1].r < (w.b - w.t) * 2.5) a--;
  while (z < words.length - 1 && same(words[z + 1]) && words[z + 1].l - words[z].r < (w.b - w.t) * 2.5) z++;
  return [a, z];
}
/** The words chosen on this page, by their places in `words`; null when there are none. */
export function chosenOn(words: R[]): [number, number] | null {
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount) return null;
  const r = s.getRangeAt(0), on: number[] = [];
  // A word counts when any of its letters is chosen, not when the choice only touches its end.
  words.forEach((w, i) => { if (!w.in) return; const { n, a, z } = w.in; if (r.comparePoint(n, z) >= 0 && r.comparePoint(n, a) <= 0 && !(r.startContainer === n && r.startOffset >= z) && !(r.endContainer === n && r.endOffset <= a)) on.push(i); });
  return on.length ? [on[0], on[on.length - 1]] : null;
}
