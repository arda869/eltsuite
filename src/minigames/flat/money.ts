import { coinsMove, STACKS, stillThere, tableOf, TABLES, type Named, type Table } from '../coinsPlan';
import type { PrizeShape } from '../prizePlan';
import { full } from '../prizeRules';
import type { World } from '../world';
import { C, scatter, type Cutter, type Sheet } from './sheet';

// Double up in cut paper: jars on a shelf (prizePlan.ts, coinsPlan.ts).

const none = { load: () => { /* The moment says it all. */ }, change: () => { /* The same. */ }, press: () => { /* Nothing here is pressed. */ } }, U = 100, TOP = STACKS.length - 1;
/** How wide a jar is, and how many coins are in it. */
const JARS: [number, number][] = [[46, 1], [54, 2], [64, 4], [74, 8], [84, 14], [94, 20], [100, 26]], HIGH = 1.06;
export function doubleCoins(s: Sheet): World {
  const { v, tick } = coinsMove(s.api); let p: PrizeShape | null = null;
  const body = (w: number) => (g: CanvasRenderingContext2D) => { const h = w * HIGH, r = w * 0.16; g.roundRect(-w / 2, -h, w, h, [r * 1.5, r * 1.5, r, r]); };
  const jar = (c: Cutter, n: number, ghost: boolean) => {
    const [w, many] = JARS[n], h = w * HIGH, r = Math.min(9.6, w * 0.13);
    if (ghost) { c.g.globalAlpha = 0.35; c.cut(body(w), C.cream, 0); c.g.globalAlpha = 1; c.strip(body(w), C.cream, 4, 0, [10, 9]); c.strip((g) => g.roundRect(-w * 0.36, -h - 12, w * 0.72, 11, 4), C.cream, 3.5, 0, [8, 8]); } else c.cut(body(w), '#e2f1f0', 2);
    c.inside(body(w), () => { const cols = Math.max(1, Math.floor((w - 10) / (r * 1.95))); for (let i = 0; i < many; i++) { const row = Math.floor(i / cols), k = i % cols, x = (k - (Math.min(cols, many) - 1) / 2) * r * 1.95 + (row % 2) * 5 + (scatter(i + many) - 0.5) * 3, y = -r - 4 - row * r * 1.62; if (ghost) c.strip((g) => g.arc(x, y, r - 2.5, 0, 6.3), '#fbe6b0', 2.4, 0, [5, 4]); else c.disc(x, y, r, C.yellow, 1).disc(x, y, r * 0.68, C.gold, 0).disc(x, y, r * 0.55, C.yellow, 0); } });
    if (!ghost) { c.g.globalAlpha = 0.55; c.rect(-w * 0.4, -h * 0.86, w * 0.09, h * 0.6, C.cream, 6, 0); c.g.globalAlpha = 1; c.rect(-w * 0.38, -h - 11, w * 0.76, 13, C.red, 4, 1); }
  };
  const room = (line: number, k: number) => (c: Cutter) => { const { l, r, t, b } = c.all; c.fill('#3f93a0'); const d = 74 * Math.max(0.8, k); for (let x = Math.floor(l / d) * d, i = 0; x < r; x += d / 2, i++) for (let y = line - (i % 2 ? d * 0.5 : d); y > t - d; y -= d) c.disc(x, y, 5.5 * k, '#4d9ca8', 0); c.rect(l - 10, line, r - l + 20, 24 * k, C.clay, 0, 3).rect(l - 10, line + 17 * k, r - l + 20, 8 * k, C.brick, 0, 0).rect(l - 10, line + 24 * k, r - l + 20, Math.max(1, b - line), C.pine, 0, 0); };
  return { ...none, resize: (r: unknown) => { const n = r as PrizeShape; if (n.spots?.stand) p = n; }, tick: (dt, now) => {
    const calm = s.api.calm, name: Named = tableOf(p); tick(dt, name === 'all'); const t: Table = TABLES[name], st = p?.spots.stand, f = p?.frame, band = name !== 'all' && st && f ? (st.h / f.w) * 1000 : 0;
    const k = Math.max(5, name === 'all' ? 930 / t.w : Math.min(1000 / t.w, band / t.h)) / U, big = name === 'all' ? 1.3 : 1, line = name === 'all' ? 620 : 375 + band / 2 - 0.34 * U * k, X = (x: number) => 500 + (x - t.w / 2) * U * k;
    s.scene('coins' + name + Math.round(line) + Math.round(k * 50), room(line, k));
    const put = (n: number, x: number, size: number, ghost = false, up = 0, turn = 0) => { const m = Math.min(TOP, n), [w] = JARS[m]; s.put(s.piece((ghost ? 'pale' : 'jar') + m, [-w / 2 - 8, -w * HIGH - 22, w / 2 + 8, 8], (c) => jar(c, m, ghost)), x, line - up, { size: size * k * big, turn }); };
    const L = v.level, e = v.away * v.away * (3 - 2 * v.away), mix = (a: number, b: number) => a + (b - a) * e, high = (n: number) => JARS[Math.min(TOP, n)][0] * HIGH * k * big;
    if (L > 1 && t.old[1] > 0.2) put(L - 2, mix(X(t.old[1]), X(t.old[0])), mix(0.48, 0.6)); if (L > 0 && t.old[0] > -1) put(L - 1, mix(X(t.old[0]), X(t.main)), mix(0.6, 1));
    // What a right answer brings: as many again, or one coin when the question has come back.
    const there = stillThere(v, calm), coin = (c: Cutter) => { c.disc(0, 0, 22, C.yellow, 2).disc(0, 0, 15.5, C.gold, 0).disc(0, 0, 12.5, C.yellow, 0); }, one = (x: number, up: number, size: number) => s.put(s.piece('coin1', [-28, -28, 28, 28], coin), x, line - 24 * k * big - up, { size: size * k * big });
    if (v.again && v.away < 0.05) { if (there > 0.02) one(X(t.next), 0, there); if (v.few < 0.55 && !calm) { const u = v.few / 0.55; one(X(t.next) + (X(t.main) - X(t.next)) * u, Math.sin(u * Math.PI) * 90 * k + high(L) * 0.7 * u, 1 - u * 0.5); } }
    else if ((v.away < 0.05 && there > 0.02) || v.fill < 1) put(L + (v.away > 0.5 ? 0 : 1), X(t.next), v.away > 0.5 ? 1 : there, true);
    put(L, mix(X(t.main), X(t.next)), v.away > 0.99 ? Math.max(0.1, v.fill) : 1);
    const label = (text: string, w: number, q: [number, number], fill: string, n?: number, x = X(q[0])) => s.put(s.label(text, w * k, 52 * k, { most: 40 * k, fill, sh: 2, r: 8 * k }), x, q[1] > 1 ? line - (n === undefined ? 95 * k * big : high(n)) - 46 * k : line - q[1] * U * k);
    if (t.mine) label(full(v.pile), 156, t.mine, C.yellow, L, t.mine[1] > 1 ? mix(X(t.main), X(t.next)) : undefined); if (v.away < 0.05 && there > 0.5) label(full(v.next), 178, t.more, C.cream, v.again ? 0 : L + 1);
    if (v.away < 0.05 && there > 0.5) s.put(s.piece(v.again ? 'by100' : 'by2', [-34, -34, 34, 34], (c) => c.disc(0, 0, 30, C.purple, 2).words(v.again ? '+100' : '×2', 0, -1, 50, 48, { sans: true, most: v.again ? 22 : 33, colour: C.cream })), X(t.by), line - 38 * k, { size: k * (0.92 + (calm ? 0 : Math.sin(now * 3) * 0.03)) });
    if (v.won < 2) s.bits(X(t.next), line - 100 * k, v.won, { colours: [C.yellow, C.gold] });
  } };
}
