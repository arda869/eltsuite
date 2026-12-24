import { boardOf, computersTurn, matchOf, mayAnswer, promptAt, SIDES, type Side } from '../classicRules';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { ease, type Sheet } from './sheet';

// Noughts and crosses, simple: a board drawn with four lines. Crosses are in ink and noughts in the class colour, and each
// is drawn as a pen would. The rules are the other looks' own (three/noughts.ts): matchOf says what is on the board.

const FITS = { 3: 30, 4: 14 } as Record<number, number>;
type Square = { side: Side | null; q: number; text: string };
export function noughts(s: Sheet): World {
  const { api } = s, { calm } = api, all = playable(api.game.items ?? [], 'noughts'), { size } = boardOf(api.game.settings), n = size * size, short = all.every((i) => i.w.length <= FITS[size]);
  const S = 585, W = S / size, L = 500 - S / 2, T = 362 - S / 2, mid = (q: number): [number, number] => [L + ((q % size) + 0.5) * W, T + (Math.floor(q / size) + 0.5) * W];
  const squares: Square[] = Array.from({ length: n }, () => ({ side: null, q: 9, text: '' })), glow = squares.map(() => 0);
  let game = '', seen = '', side: Side = 0, won: Side | null = null, over = false, line: number[] | null = null, drawn = 9, chosen: number | undefined, first = true, turned = 0;
  const show = (jump: boolean) => {
    const c = api.now(); if (!c) return null;
    const m = matchOf(c.game, c.play, all.length), turn = c.ended ? m.turns[c.i] ?? null : null, board = turn?.board ?? m.board, no = turn?.game ?? m.game, id = `${seedOf(c.play)}:${no}`, q = c.ended ? undefined : markOf(c.play, c.i).q;
    // A new game, or the same one played again.
    if (id !== game) { game = id; line = null; squares.forEach((x, k) => { x.side = null; x.text = short ? all[promptAt(all.length, seedOf(c.play), n, no, k)].w : String(k + 1); }); }
    squares.forEach((x, k) => { const v = board[k]; if (v !== null && x.side !== v) { x.side = v; x.q = jump ? 9 : 0; if (!jump) api.sound('place'); } });
    chosen = q; side = turn?.side ?? m.side; over = !!turn?.end; won = turn?.winner ?? null;
    if (turn?.line && !line) { line = turn.line; drawn = jump ? 9 : 0; }
    const can = !c.ended && q === undefined && !m.over && !computersTurn(c.play, c.people, m.side) && mayAnswer(c.play, c.people, api.me, m.side), sig = JSON.stringify([can, board, no, q]);
    if (sig !== seen) { seen = sig; api.hits(!can ? [] : squares.flatMap((_, k) => (board[k] !== null ? [] : [{ id: 'q' + k, label: `Square ${k + 1}: ${all[promptAt(all.length, seedOf(c.play), n, no, k)].w}`, x: mid(k)[0] / 1000, y: mid(k)[1] / 750, w: (W * 0.96) / 1000, h: (W * 0.96) / 750, ...(k < 9 ? { key: String(k + 1) } : {}) }]))); }
    return { turn, board };
  };
  const mark = (who: Side, x: number, y: number, r: number, k: number, colour: string, wide: number) => {
    const { g } = s, a = Math.min(1, k * 2), b = Math.min(1, Math.max(0, k * 2 - 1)), d = r * 0.86;
    if (who) { if (k <= 0) return; g.beginPath(); g.arc(x, y, r, -1.9, -1.9 + 6.2832 * Math.min(1, k)); s.pen(colour, wide / s.px); g.stroke(); return; }
    if (a > 0) s.path([[x - d, y - d], [x - d + 2 * d * a, y - d + 2 * d * a]], colour, wide / s.px); if (b > 0) s.path([[x + d, y - d], [x + d - 2 * d * b, y - d + 2 * d * b]], colour, wide / s.px);
  };
  return {
    load: () => { show(first); first = false; },
    change: (m, before) => {
      if ((m.r || m.x) && !(before.r || before.x)) {
        const now = show(false), t = now?.turn; if (t?.end === 'won') api.sound('word'); else if (m.r) api.sound('coin'); else api.sound('wrong');
        if (t) api.say(t.ok || now!.board[t.q] !== null ? `${SIDES[now!.board[t.q] ?? 0]} take square ${t.q + 1}.` : 'The square stays open.');
      } else { if (m.q !== before.q) api.sound('pop'); show(false); }
    },
    press: (id) => api.reply('q:' + id.slice(1)),
    tick: (dt) => {
      show(false); drawn += dt; const { c } = s, r = W * 0.27, pen = W * 0.062, colour = (v: Side) => (v ? c.strong : c.ink);
      squares.forEach((x, k) => {
        const [X, Y] = mid(k), lit = chosen === k || !!line?.includes(k); x.q += dt / (calm ? 0.15 : 0.45); glow[k] += ((lit ? 1 : 0) - glow[k]) * (dt ? Math.min(1, dt * 10) : 1);
        if (glow[k] > 0.02) s.at(0, 0, () => s.box(X, Y, W - 14, W - 14, { fill: c.wash, line: chosen === k ? c.strong : null, wide: 2, r: 12 }), { alpha: glow[k] });
        if (x.side === null) s.words(x.text, X, Y, W * 0.8, W * 0.66, { most: short ? 40 : 54, lines: 4, colour: short ? c.ink : c.muted, sans: !short });
        else s.at(0, 0, () => mark(x.side!, X, Y, r, calm ? 1 : ease(Math.min(1, x.q)), colour(x.side!), pen), { alpha: line && !line.includes(k) ? 0.35 : calm ? ease(x.q) : 1 });
      });
      for (let i = 1; i < size; i++) { const v = i * W; s.path([[L + v, T + 4], [L + v, T + S - 4]], c.ink, 2); s.path([[L + 4, T + v], [L + S - 4, T + v]], c.ink, 2); }
      if (line) { const a = mid(line[0]), b = mid(line[line.length - 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = ((b[0] - a[0]) / l) * W * 0.4, uy = ((b[1] - a[1]) / l) * W * 0.4, k = ease(drawn / (calm ? 0.1 : 0.5)); s.path([[a[0] - ux, a[1] - uy], [a[0] - ux + (b[0] - a[0] + 2 * ux) * k, a[1] - uy + (b[1] - a[1] + 2 * uy) * k]], won === null ? c.muted : colour(won), 5); }
      // Whose go it is, at the two sides of the board.
      turned += ((side ? 1 : 0) - turned) * (dt ? Math.min(1, dt * 8) : 1);
      ([0, 1] as Side[]).forEach((v) => { const x = v ? 500 + S / 2 + 104 : 500 - S / 2 - 104, on = won !== null ? won === v : !over && side === v; s.at(x, 330, () => { mark(v, 0, 0, 30, 1, colour(v), 8); s.words(SIDES[v], 0, 66, 150, 30, { sans: true, most: 23, colour: c.ink }); if (on) s.path([[-34, 92], [34, 92]], colour(v), 3); }, { alpha: on ? 1 : 0.38 }); });
    },
  };
}
