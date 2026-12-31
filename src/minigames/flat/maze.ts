import { kindOf } from '../kinds';
import { baseOf, chasers, choicesFor, DOORS, MAZE, mix, runFrom, runner, runTo, runWay, SAFE, START, touching, wordsOf, type Cell, type MiniMark, type MiniSteer, type Run } from '../rules';
import type { World } from '../world';
import { flower } from './parts';
import { C, clamp, DYES, scatter, shake, tilt, type Cutter, type Sheet } from './sheet';

// Maze run, simple: a garden of paper hedges seen from above, with a word at each gate. The learner's picture runs to the one that fits,
// and two prickly neighbours go round to catch it. The running and the catching are the other looks' own (three/maze.ts).

const LATE = 1.6; // seconds before another screen says what the steering one should have said
/** The hedges' size and middle, and how high a sign is: signs as wide as half the frame, and the maze between them. */
const PLANS = { wide: { W: 74, H: 40, MID: 500, high: 80 }, side: { W: 70, H: 60, MID: 375, high: 128 }, tall: { W: 84, H: 92, MID: 375, high: 176 } };
/** The boards with the words: middle, and size, in parts of the frame. */
const boardsOf = ({ H, MID, high }: { H: number; MID: number; high: number }) => [-1, 1].flatMap((d) => [0.2535, 0.7465].map((x) => [x, (MID + d * (3.5 * H + 22 + high / 2)) / 750, 0.475, high / 750]));
export function maze(s: Sheet): World {
  let how = s.api.zones().how, { W, H, MID } = PLANS[how], BOARDS = boardsOf(PLANS[how]), one = 58;
  const AT = (c: { x: number; y: number }): [number, number] => [500 + (c.x - 5) * W, MID + (c.y - 3) * H];
  const { api } = s, { calm } = api, words = wordsOf(api.game), kind = kindOf(api.game.game);
  let from = 0, now = 0, seen = 0, answer = '', signs: string[] = [], shut: number[] = [], flip = false, over = false, won = 9, bad: { w: string; q: number } | null = null, ready = false;
  let run: Run = runFrom([START]), sent = 0, home = 0, done = false, owed: { at: number; what: 'caught' | 'door' } | null = null, dizzy = 9, sentKey = '';
  const doorAt = (c: Cell) => DOORS.findIndex((d) => d.x === c.x && d.y === c.y);
  const hits = () => api.hits(over ? [] : signs.flatMap((w, i) => { if (!w || shut.includes(i)) return []; const [x, y, wide, high] = BOARDS[i]; return [{ id: 'd' + (i + 1), label: w, x, y, w: wide, h: high, key: String(i + 1) }]; }));
  const dress = (w: string[]) => { shut = signs.flatMap((q, i) => (!q || w.includes(q) ? [i] : [])); };
  const send = (r: Run | null) => { if (!r || over || owed) return; api.sound('tap'); api.steer(r); };
  /** What came of the running: said by the screen that steered, or a moment later by any other. */
  const settle = (what: 'caught' | 'door') => {
    owed = null; const d = doorAt(runner(run, now - sent).next);
    if (what === 'door' && signs[d] === answer) { api.right(); return; }
    if (what === 'door') api.wrong(signs[d] ?? ''); else api.caught();
    if (!over) api.steer({ ...runFrom([START]), home: 1 });
  };
  const garden = () => s.scene('garden' + how, (c: Cutter) => {
    c.fill(C.leaf); const { l, t, r, b } = c.all;
    // Lawns and beds round it, for as far as the page goes.
    c.cut((g) => { for (let x = Math.floor(l / 120) * 120; x < r; x += 240) g.rect(x, t - 30, 120, b - t + 60); }, '#8abb98', 0);
    // Tree tops and flowers, each with room round it.
    const put: [number, number, number][] = [];
    for (let i = 0; i < 260 && put.length < 46; i++) { const x = l + scatter(i) * (r - l), y = t + scatter(i + 400) * (b - t), R = i % 3 ? 15 : 44 + scatter(i * 3) * 30; if ((x > 20 - R && x < 980 + R && y > (MID - 600) - R && y < (MID + 600) + R) || put.some(([X, Y, q]) => Math.hypot(x - X, y - Y) < q + R + 26)) continue; put.push([x, y, R]); if (i % 3) flower(c, x, y, R, [C.peach, C.cream, C.red, C.lilac][i % 4]); else top(c, x, y, R, [[C.wood, C.deep], [C.yellow, C.gold], [C.moss, C.wood], [C.peach, C.hot]][put.length % 4] as [string, string], i); }
    // The path, in one piece with the four gates, and the hedges on it.
    c.rect(500 - 5.5 * W - 16, MID - 3.5 * H - 16, 11 * W + 32, 7 * H + 32, C.wood, 26, 3).rect(500 - 5.5 * W, MID - 3.5 * H, 11 * W, 7 * H, C.sand, 14, 0);
    DOORS.forEach((d) => { const [x, y] = AT(d); c.rect(x - W / 2, y - H / 2 - (d.y < 0 ? 0 : 20), W, H + 20, C.sand, 0, 0); });
    const at = (x: number, y: number) => MAZE[y]?.[x] === '#', hedge = (g: CanvasRenderingContext2D, m: number) => MAZE.forEach((row, y) => [...row].forEach((q, x) => { if (q !== '#') return; const [X, Y] = AT({ x, y }); g.roundRect(X - W / 2 + m, Y - H / 2 + m, W - m * 2, H - m * 2, 16 - m); if (at(x + 1, y)) g.rect(X, Y - H / 2 + m, W, H - m * 2); if (at(x, y + 1)) g.rect(X - W / 2 + m, Y, W - m * 2, H); }));
    c.cut((g) => hedge(g, 3), C.deep, 2).cut((g) => hedge(g, 11), C.wood, 0);
    MAZE.forEach((row, y) => [...row].forEach((q, x) => { if (q !== '#') return; const [X, Y] = AT({ x, y }), n = x * 7 + y * 13; c.disc(X + tilt(n, 16), Y + tilt(n + 1, 8), 7, C.leaf, 0).disc(X + tilt(n + 5, 24), Y + tilt(n + 6, 12), 5, C.moss, 0); if (scatter(n) > 0.55) flower(c, X + tilt(n + 2, 18), Y + tilt(n + 3, 8), 9, [C.peach, C.cream, C.yellow][n % 3]); }));
  });
  /** A tree from above: two rounds of leaves. */
  const top = (c: Cutter, x: number, y: number, r: number, [light, dark]: [string, string], n: number) => { const ring = (R: number, k: number) => (g: CanvasRenderingContext2D) => { for (let i = 0; i < k; i++) { const a = (i / k) * 6.2832 + n; g.moveTo(x + Math.cos(a) * R + R * 0.46, y + Math.sin(a) * R); g.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, R * 0.46, 0, 6.2832); } g.moveTo(x + R, y); g.arc(x, y, R, 0, 6.2832); }; c.cut(ring(r * 0.74, 9), dark, 3).cut(ring(r * 0.42, 7), light, 1); };
  /** A neighbour: prickles, a brow and two eyes that look where it goes. */
  const grump = (i: number) => s.piece('grump' + i, [-36, -36, 36, 36], (c) => {
    c.cut((g) => { for (let n = 0; n < 24; n++) { const a = (n / 24) * 6.2832, r = n % 2 ? 24 : 34; if (n) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0); } g.closePath(); }, [C.plum, C.rust][i], 2).disc(0, 0, 22, [C.purple, C.red][i], 0);
    for (const k of [-1, 1]) c.disc(k * 9, 1, 7, C.cream, 0).disc(k * 9 + 1, 2, 3.4, C.ink, 0).strip((g) => { g.moveTo(k * 16, -11); g.lineTo(k * 4, -6); }, C.ink, 3.4, 0); c.strip((g) => { g.moveTo(-6, 13); g.quadraticCurveTo(0, 8, 6, 13); }, C.ink, 3, 0);
  });
  /** One size for all four words. */
  const sizes = () => { one = Math.min(78, ...signs.filter(Boolean).map((w) => s.fit(w, BOARDS[0][2] * 1000 - 30 - 52, (BOARDS[0][3] * 750 - 26) * 0.86, { most: 78, lines: 2 }).size)); };
  const crumb = () => s.piece('crumb', [-8, -8, 8, 8], (c) => { c.disc(0, 0, 6.5, C.cream, 1); });
  return {
    load: (i, start, mark) => {
      ready = true; from = start; now = seen = start; over = !!(mark.r || mark.x); won = mark.r ? 0 : 9; bad = null; done = false; owed = null; dizzy = 9; sentKey = '';
      answer = kind.answer(words[baseOf(i)]); signs = ['', '', '', '']; choicesFor(api.game, i, 4, api.seed).forEach((w, k) => { signs[k] = w; });
      sizes();
      flip = mix([0, 1], `${api.seed}:${i}:way`)[0] === 1; run = runFrom([START]); sent = home = start; dress(mark.w ?? []); hits();
    },
    change: (mark: MiniMark, before: MiniMark) => {
      if ((mark.n ?? 0) > (before.n ?? 0)) { const w = mark.w?.[mark.w.length - 1] ?? ''; api.sound('wrong'); api.say(`Not ${w}.`); dress(mark.w ?? []); dizzy = 0; bad = { w, q: 0 }; }
      if ((mark.h ?? 0) > (before.h ?? 0)) { api.sound('caught'); api.say('Caught. Back to the start.'); dizzy = 0; }
      if (mark.r && !before.r) { over = true; won = 0; api.sound('word'); }
      if (mark.x && !before.x) { over = true; api.sound('lost'); }
      hits();
    },
    steer: (m: MiniSteer | null) => {
      if (!m) return;
      const key = `${m.t}:${m.u}`, v = m.v as Run & { home?: 1 }; if (key === sentKey || !Array.isArray(v?.c) || !v.c.length) return;
      sentKey = key; run = v; sent = m.t; done = false; owed = null; if (v.home) home = m.t;
    },
    press: (id) => { const d = Number(id.slice(1)) - 1; if (DOORS[d]) send(runTo(run, now - sent, DOORS[d], shut)); },
    move: (to) => send(runWay(run, now - sent, to, shut)),
    resize: () => { const next = api.zones().how; if (next === how) return; how = next; ({ W, H, MID } = PLANS[how]); BOARDS = boardsOf(PLANS[how]); if (ready) { sizes(); hits(); } },
    where: () => { const [X, Y] = AT(runner(run, now - sent)); return { x: X / 1000, y: Y / 750 }; },
    tap: (x, y) => {
      const X = x * s.w, Y = y * s.h, all: Cell[] = MAZE.flatMap((row, j) => [...row].flatMap((c, i) => (c === '.' ? [{ x: i, y: j }] : [])));
      const near = all.map((c) => ({ c, d: Math.hypot((AT(c)[0] - X) / W, (AT(c)[1] - Y) / H) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 1.6) send(runTo(run, now - sent, near.c, shut));
    },
    tick: (dt, g) => {
      if (!ready) return; now = g; dizzy += dt; won += dt; if (bad) bad.q += dt;
      // Every moment since the last picture is looked at, so a slow device misses nothing.
      if (!over && !owed) for (let t = Math.max(seen, g - 6); t <= g && !owed; t += 0.05) {
        const r = runner(run, t - sent);
        if (r.there && !done && run.c.length > 1) { done = true; if (doorAt(r.next) >= 0) { owed = { at: t, what: 'door' }; break; } }
        // Until it sets off nothing can happen to it: there is time to read the clue.
        if (run.c.length > 1 && t - home > SAFE && doorAt(r.at) < 0 && chasers(t - from, flip).some((c) => touching(c, r))) owed = { at: t, what: 'caught' };
      }
      seen = g;
      if (owed && !over && (api.mine() || g - owed.at > LATE)) settle(owed.what);
      const at0 = owed ? owed.at : g, r = runner(run, at0 - sent), [X, Y] = AT({ x: r.x, y: clamp(r.y, -0.4, 6.4) }), going = !r.there && !over;
      garden();
      if (going) r.rest.slice(0, 30).forEach((c, i) => { const [x, y] = AT(c); s.put(crumb(), x, y, { size: calm ? 1 : 1 + Math.sin(now * 4 + i) * 0.12 }); });
      signs.forEach((w, i) => {
        if (!w) return; const [x, y, wide, high] = BOARDS[i], X = x * 1000, Y = y * 750, up = i < 2, right = over && w === answer, wrong = !!bad && bad.w === w && bad.q < 1.2, closed = shut.includes(i), hop = right && !calm ? Math.abs(Math.sin(won * 7)) * 12 * Math.max(0, 1 - won / 1.4) : 0;
        s.put(s.piece('gate' + i, [-30, -30, 30, 30], (c) => { c.rect(-W * 0.52, -9, 18, 24, DYES[i][1], 4, 1).rect(W * 0.52 - 18, -9, 18, 24, DYES[i][1], 4, 1); }), AT(DOORS[i])[0], up ? MID - 3.5 * H - 8 : MID + 3.5 * H + 4);
        s.put(s.piece(`flag${i}|${closed}`, [-wide * 500, -high * 375, wide * 500, high * 375], (c) => { const a = wide * 1000 - 14, b = high * 750 - 12; c.rect(-a / 2, -b / 2, a, b, closed ? C.off : DYES[i][0], 14, 2); }), X, Y - hop, { turn: tilt(i + 3, 0.012) });
        s.put(s.label(w, wide * 1000 - 30, high * 750 - 26, { how: right ? 'right' : wrong ? 'wrong' : 'plain', fill: closed ? '#f1ebdf' : C.cream, most: one, sh: 1 }), X + (wrong ? shake(bad!.q, calm) * 12 : 0), Y - hop, { turn: tilt(i + 3, 0.012), alpha: closed && !wrong ? 0.62 : over && !right ? 0.5 : 1 });
      });
      if (!over) chasers(at0 - from, flip).forEach((c, i) => { const [x, y] = AT(c); s.put(grump(i), x, y - (calm ? 0 : Math.abs(Math.sin(now * 7 + i)) * 4), { turn: calm ? 0 : Math.sin(now * 6 + i * 2) * 0.1 }); });
      // At peace for a moment: it shows by coming and going.
      const peace = !over && !calm && (run.c.length > 1 ? g - home <= SAFE && home !== from : chasers(g - from, flip).some((c) => Math.hypot(c.x - r.x, c.y - r.y) < 1.4)), hop = calm ? 0 : Math.abs(Math.sin(now * (going ? 11 : won < 2 ? 7 : 2.4))) * (going ? 7 : won < 2 ? 18 : 2);
      s.put(s.face(api.me, 34), X, Y - hop - 3, { turn: dizzy < 0.8 && !calm ? Math.sin(dizzy * 26) * 0.35 * (1 - dizzy / 0.8) : 0, alpha: peace && Math.floor(g * 5) % 2 ? 0.55 : 1 });
      if (won < 3) s.bits(X, Y - 20, won, { r: 260 });
    },
  };
}
