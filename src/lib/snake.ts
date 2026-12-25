// Word snake: the words to find hidden in one long line of letters that winds across the page like a
// snake, among other words and letters ("MYWHEREWHAWHOHELLO…"). Learners circle each word they find.
// The same layout is used on screen (PackRender) and on paper (worksheetHtml), so a ring drawn on one
// is where it would be on the other.

export type SnakeWord = { word: string; clue: string };
export type SnakePlaced = { start: number; word: string; clue: string };

const clean = (w: string) => String(w ?? '').toUpperCase().replace(/[^A-ZÀ-ÖØ-Þ]/g, '');

function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Everyday words to hide the answers among when the teacher gives none.
const DECOYS = ['MY', 'HELLO', 'ARE', 'THE', 'BOOK', 'NAME', 'FROM', 'AND', 'HER', 'YOU', 'RED', 'SUN', 'BIG', 'PEN', 'CUP', 'TOP', 'DOG', 'BUS', 'MILK', 'BLUE', 'DESK', 'TREE', 'FISH', 'LAMP'];
const ODD = 'BCDFGJKLMPQVXZ';

/** The letters of a word snake and where each word starts. Each word appears exactly once. */
export function layoutSnake(items: SnakeWord[], decoys: string, seed: string): { letters: string; placed: SnakePlaced[] } {
  const words = items.map((x) => ({ word: clean(x.word), clue: String(x.clue ?? '') })).filter((x) => x.word.length > 1);
  const uniq = words.filter((w, i) => words.findIndex((x) => x.word === w.word) === i);
  const own = String(decoys ?? '').split(/[\s,;/|]+/).map(clean).filter((w) => w.length > 1);
  const safe = (d: string) => !uniq.some((w) => d.includes(w.word) || w.word.includes(d));
  const pool = (own.length ? own : DECOYS).filter(safe);
  for (let attempt = 0; attempt < 60; attempt++) {
    const rand = seeded(seed + ':' + attempt);
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
    const order = uniq.map((w) => ({ w, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.w);
    // The other words in a shuffled order, so the same one does not keep coming back.
    const deck = pool.map((w) => ({ w, r: rand() })).sort((x, y) => x.r - y.r).map((x) => x.w);
    let used = -1;
    let letters = '';
    const placed: SnakePlaced[] = [];
    // A filler piece: one of the other words, sometimes the start of a word to find (a near miss).
    const filler = () => {
      if (attempt > 40 || !pool.length) return Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(ODD.split(''))).join('');
      const tease = rand() < 0.22 ? pick(uniq).word : '';
      if (tease.length > 3) return tease.slice(0, Math.max(2, tease.length - 1 - Math.floor(rand() * 2)));
      used = (used + 1) % deck.length;
      return deck[used];
    };
    letters += filler();
    for (const w of order) {
      placed.push({ start: letters.length, word: w.word, clue: w.clue });
      letters += w.word;
      letters += filler();
      if (rand() < 0.35) letters += filler();
    }
    // Every word exactly once, so a ring in the wrong place is never right by chance.
    if (placed.every((p) => letters.indexOf(p.word) === p.start && letters.lastIndexOf(p.word) === p.start)) {
      const back = items.map((x) => clean(x.word));
      placed.sort((a, b) => back.indexOf(a.word) - back.indexOf(b.word));
      return { letters, placed };
    }
  }
  // Fall back to the words with single odd letters between them.
  let letters = 'Q';
  const placed = uniq.map((w) => { const p = { start: letters.length, word: w.word, clue: w.clue }; letters += w.word + 'Z'; return p; });
  return { letters, placed };
}

// ---- Drawing ----------------------------------------------------------------------------------
export const SNAKE_W = 1000;
const ROW_H = 150;
const PER_ROW = 44, PER_ROW_NARROW = 16;
export type SnakePoint = { x: number; y: number; a: number };

/** Where each letter sits: rows of a gentle wave, left to right, in a 1000-wide box, the letters
 *  evenly spaced along the curve (not across the page), so steep parts are as easy to read as flat ones.
 *  `narrow`: fewer letters in a row, and bigger, for a phone. */
export function snakePoints(n: number, narrow = false): { pts: SnakePoint[]; h: number; step: number; rows: number[][] } {
  const rows = Math.max(1, Math.ceil(n / (narrow ? PER_ROW_NARROW : PER_ROW)));
  const per = Math.ceil(n / rows);
  const amp = 34;
  const k = (Math.PI * 2 * 1.15) / SNAKE_W;
  const curve = (r: number) => {
    const out: { x: number; y: number; l: number }[] = [];
    let l = 0;
    for (let i = 0; i <= 600; i++) {
      const x = 50 + (900 * i) / 600;
      const y = 78 + r * ROW_H + Math.sin(x * k + r * 1.7) * amp;
      if (i) l += Math.hypot(x - out[i - 1].x, y - out[i - 1].y);
      out.push({ x, y, l });
    }
    return out;
  };
  const first = curve(0);
  const len = first[first.length - 1].l;
  const step = Math.min(narrow ? 56 : 30, len / Math.max(1, per));
  const lead = (len - step * (per - 1)) / 2;
  const pts: SnakePoint[] = [];
  const rowsOut: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const c = curve(r);
    const ids: number[] = [];
    for (let q = 0; q < per && r * per + q < n; q++) {
      const want = lead + q * step;
      let a = 1;
      while (a < c.length - 1 && c[a].l < want) a++;
      const p0 = c[a - 1];
      const p1 = c[a];
      const t = (want - p0.l) / Math.max(1e-6, p1.l - p0.l);
      const x = p0.x + (p1.x - p0.x) * t;
      const y = p0.y + (p1.y - p0.y) * t;
      ids.push(pts.length);
      pts.push({ x, y, a: (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI });
    }
    rowsOut.push(ids);
  }
  return { pts, h: rows * ROW_H + 10, step, rows: rowsOut };
}

/** The snake's body under the letters: one band for each row. */
export function snakeBody(pts: SnakePoint[], rows: number[][], step: number): string[] {
  return rows.filter((ids) => ids.length).map((ids) => {
    const a = pts[ids[0]];
    const b = pts[ids[ids.length - 1]];
    const out = (p: SnakePoint, dir: number) => ({ x: p.x + Math.cos((p.a * Math.PI) / 180) * dir * step * 0.6, y: p.y + Math.sin((p.a * Math.PI) / 180) * dir * step * 0.6 });
    return 'M' + [out(a, -1), ...ids.map((i) => pts[i]), out(b, 1)].map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L');
  });
}

/** A ring round letters start … start + len − 1, as one or more paths (a word can cross a row). */
export function snakeRing(pts: SnakePoint[], start: number, len: number, step: number): string[] {
  const out: string[] = [];
  let seg: SnakePoint[] = [];
  const flush = () => {
    if (!seg.length) return;
    const a = seg[0];
    const b = seg[seg.length - 1];
    const ext = (p: SnakePoint, dir: number) => ({ x: p.x + Math.cos((p.a * Math.PI) / 180) * dir * step * 0.42, y: p.y + Math.sin((p.a * Math.PI) / 180) * dir * step * 0.42 });
    const all = [ext(a, -1), ...seg, ext(b, 1)];
    out.push('M' + all.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L'));
    seg = [];
  };
  for (let i = start; i < start + len && i < pts.length; i++) {
    if (seg.length && pts[i].x < seg[seg.length - 1].x) flush();
    seg.push(pts[i]);
  }
  flush();
  return out;
}

const escXml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** The snake as an SVG string for paper. Rings (start, len) are drawn for the answer key. */
export function snakeSvg(letters: string, rings: { start: number; len: number }[] = []): string {
  const { pts, h, step, rows } = snakePoints(letters.length);
  const body = snakeBody(pts, rows, step).map((d) => `<path d="${d}" fill="none" stroke="#ecebe7" stroke-width="${(step * 1.2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const ringPaths = rings.flatMap((r) => snakeRing(pts, r.start, r.len, step)).map((d) => `<path d="${d}" class="snk-ring" stroke-width="${(step * 1.02).toFixed(1)}"/>`).join('');
  const glyphs = letters.split('').map((ch, i) => { const p = pts[i]; return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" transform="rotate(${p.a.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})">${escXml(ch)}</text>`; }).join('');
  return `<svg class="snk" viewBox="0 0 ${SNAKE_W} ${h}" role="img" aria-label="${escXml(letters)}">${body}${ringPaths}<g class="snk-l" font-size="${(step * 0.74).toFixed(1)}" text-anchor="middle" dominant-baseline="central">${glyphs}</g></svg>`;
}
