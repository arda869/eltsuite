import { boardOf, computersTurn, matchOf, mayAnswer, promptAt, SIDES, type Side } from '../classicRules';
import { pictureAt } from '../dress';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { C, ease, gapped, picsOf, settle, shake, tilt, type Cutter, type Sheet } from './sheet';

// Noughts and crosses, simple: a craft table with a board of paper squares. Crosses are two strips of red paper, noughts a ring of blue,
// and each drops onto its square and settles. The rules are the other looks' own (three/noughts.ts): matchOf says what is on the board.

const FITS = { 3: 30, 4: 14 } as Record<number, number>;
type Square = { side: Side | null; q: number; text: string; p?: string };
export function noughts(s: Sheet): World {
  const { api } = s, { calm } = api, all = playable(api.game.items ?? [], 'noughts'), { size } = boardOf(api.game.settings), n = size * size, short = all.every((i) => i.w.length <= FITS[size]);
  const S = 588, W = S / size, L = 500 - S / 2, T = 362 - S / 2, mid = (q: number): [number, number] => [L + ((q % size) + 0.5) * W, T + (Math.floor(q / size) + 0.5) * W];
  const squares: Square[] = Array.from({ length: n }, () => ({ side: null, q: 9, text: '' })), glow = squares.map(() => 0);
  const pics = picsOf(api);
  let game = '', seen = '', side: Side = 0, won: Side | null = null, over = false, line: number[] | null = null, drawn = 9, chosen: number | undefined, first = true, no = { k: -1, q: 9 };
  const show = (jump: boolean) => {
    const c = api.now(); if (!c) return null;
    const m = matchOf(c.game, c.play, all.length), turn = c.ended ? m.turns[c.i] ?? null : null, board = turn?.board ?? m.board, nth = turn?.game ?? m.game, id = `${seedOf(c.play)}:${nth}`, q = c.ended ? undefined : markOf(c.play, c.i).q;
    // A new game, or the same one played again.
    if (id !== game) { game = id; line = null; squares.forEach((x, k) => { const it = all[promptAt(all.length, seedOf(c.play), n, nth, k)]; x.side = null; x.text = short ? gapped(it.w) : String(k + 1); x.p = short ? pictureAt(it, 'w') : ''; }); }
    squares.forEach((x, k) => { const v = board[k]; if (v !== null && x.side !== v) { x.side = v; x.q = jump ? 9 : 0; if (!jump) api.sound('place'); } });
    chosen = q; side = turn?.side ?? m.side; over = !!turn?.end; won = turn?.winner ?? null;
    if (turn?.line && !line) { line = turn.line; drawn = jump ? 9 : 0; }
    const can = !c.ended && q === undefined && !m.over && !computersTurn(c.play, c.people, m.side) && mayAnswer(c.play, c.people, api.me, m.side), sig = JSON.stringify([can, board, nth, q]);
    if (sig !== seen) { seen = sig; api.hits(!can ? [] : squares.flatMap((_, k) => (board[k] !== null ? [] : [{ id: 'q' + k, label: `Square ${k + 1}: ${all[promptAt(all.length, seedOf(c.play), n, nth, k)].w}`, x: mid(k)[0] / 1000, y: mid(k)[1] / 750, w: (W * 0.96) / 1000, h: (W * 0.96) / 750, ...(k < 9 ? { key: String(k + 1) } : {}) }]))); }
    return { turn, board };
  };
  /** One of the marks, cut out: how far its arms go, and how wide they are. */
  const mark = (who: Side, r: number) => s.piece(`mark${who}|${Math.round(r)}`, [-r * 1.2, -r * 1.2, r * 1.2, r * 1.2], (c) => {
    if (who) { c.cut((g) => { g.arc(0, 0, r, 0, 6.2832); g.arc(0, 0, r * 0.52, 0, 6.2832, true); }, C.teal, 2).inside((g) => { g.arc(0, 0, r, 0, 6.2832); g.arc(0, 0, r * 0.52, 0, 6.2832, true); }, () => { c.g.globalAlpha = 0.5; c.rect(0, -r, r, r * 2, C.pine, 0, 0); c.g.globalAlpha = 1; }); return; }
    c.at(0, 0, () => { c.rect(-r * 1.12, -r * 0.24, r * 2.24, r * 0.48, C.rust, r * 0.09, 2); }, { turn: -0.8 }).at(0, 0, () => { c.rect(-r * 1.12, -r * 0.24, r * 2.24, r * 0.48, C.red, r * 0.09, 1); }, { turn: 0.76 });
  });
  const table = () => s.scene('table:' + size, (c: Cutter) => {
    const { l, t, r, b } = c.all; c.fill(C.kraft); for (let y = Math.floor(t / 130) * 130 + 20; y < b; y += 130) c.strip((g) => { g.moveTo(l - 5, y); g.lineTo(r + 5, y); }, '#c9a172', 3, 0);
    // What lies about on it: sheets of paper, scissors, a pencil, a glue stick and the scraps.
    const lie = (x: number, y: number, turn: number, d: () => void, k = 1) => c.at(x, y, d, { turn, size: k });
    lie(20, 640, -0.3, () => c.rect(-120, -80, 240, 160, C.yellow, 6, 2)); lie(60, 700, 0.12, () => c.rect(-120, -80, 240, 160, C.lilac, 6, 2)); lie(990, 90, 0.25, () => c.rect(-120, -80, 240, 160, C.moss, 6, 2)); lie(1050, 170, -0.14, () => c.rect(-110, -80, 220, 160, C.peach, 6, 2));
    const pencil = () => { c.rect(-90, -11, 150, 22, C.yellow, 3, 2).rect(-90, -3.6, 150, 7, C.gold, 0, 0).poly([[60, -11], [94, 0], [60, 11]], C.card, 0).poly([[83, -3.8], [94, 0], [83, 3.8]], C.ink, 0).rect(-106, -11, 20, 22, C.peach, 5, 0); };
    const scissors = () => { c.strip((g) => { g.moveTo(-40, -22); g.lineTo(96, 26); }, C.off, 13, 2).strip((g) => { g.moveTo(-40, 22); g.lineTo(96, -26); }, '#ece6da', 13, 1).disc(12, 0, 5, C.slate, 0); for (const k of [-1, 1]) c.cut((g) => { g.ellipse(-68, k * 34, 36, 25, k * 0.35, 0, 6.2832); g.ellipse(-68, k * 34, 20, 12, k * 0.35, 0, 6.2832, true); }, C.hot, 1); };
    lie(96, 150, 1.15, pencil); lie(925, 560, -1.2, scissors, 0.95);
    if (t < -120) { lie(200, -190, -0.2, scissors); lie(760, -230, 0.3, () => c.rect(-130, -90, 260, 180, C.teal, 6, 2)); lie(430, -330, 2.7, pencil, 1.2); } if (b > 900) { lie(230, 960, 0.2, () => c.rect(-150, -100, 300, 200, C.peach, 6, 2)); lie(730, 1010, 2.8, pencil, 1.3); lie(330, 1190, 0.4, scissors, 1.2); lie(840, 1230, -0.2, () => c.rect(-120, -90, 240, 180, C.moss, 6, 2)); }
    for (let i = 0; i < 26; i++) { const x = l + ((i * 0.618) % 1) * (r - l), y = t + ((i * 0.377 + 0.1) % 1) * (b - t); if (x > 170 && x < 830 && y > 20 && y < 690) continue; lie(x, y, i, () => c.poly([[-9, -7], [10, -4], [2, 10]], [C.red, C.teal, C.cream, C.yellow, C.purple][i % 5], 1)); }
    // The board: one sheet, and a square of paper for each place.
    c.rect(500 - S / 2 - 20, 362 - S / 2 - 20, S + 40, S + 40, C.wood, 16, 3);
    squares.forEach((_, k) => { const [x, y] = mid(k); c.at(x, y, () => { c.rect(-W / 2 + 5, -W / 2 + 5, W - 10, W - 10, C.card, 8, 1); }, { turn: tilt(k + 1, 0.012) }); });
  });
  return {
    load: () => { show(first); first = false; },
    change: (m, before) => {
      if ((m.r || m.x) && !(before.r || before.x)) {
        const now = show(false), t = now?.turn; if (t?.end === 'won') api.sound('word'); else if (m.r) api.sound('coin'); else api.sound('wrong');
        if (t && !t.ok) no = { k: t.q, q: 0 };
        if (t) api.say(t.ok || now!.board[t.q] !== null ? `${SIDES[now!.board[t.q] ?? 0]} take square ${t.q + 1}.` : 'The square stays open.');
      } else { if (m.q !== before.q) api.sound('pop'); show(false); }
    },
    press: (id) => api.reply('q:' + id.slice(1)),
    tick: (dt, t) => {
      show(false); drawn += dt; no.q += dt; table(); const r = W * 0.33;
      squares.forEach((x, k) => {
        const [X, Y] = mid(k), win = !!line?.includes(k), lit = chosen === k || win; x.q += dt / (calm ? 0.15 : 0.5); glow[k] += ((lit ? 1 : 0) - glow[k]) * (dt ? Math.min(1, dt * 10) : 1);
        const jog = no.k === k ? shake(no.q, calm) * 10 : 0, up = win && !calm ? Math.max(0, Math.sin(Math.min(Math.PI, Math.max(0, drawn * 6 - line!.indexOf(k) * 0.9)))) * 20 : 0;
        if (glow[k] > 0.02) s.put(s.piece(`lit${size}|${win}`, [-W / 2, -W / 2, W / 2, W / 2], (c) => { c.rect(-W / 2 + 1, -W / 2 + 1, W - 2, W - 2, win ? C.moss : C.yellow, 10, 2).rect(-W / 2 + 10, -W / 2 + 10, W - 20, W - 20, C.cream, 6, 0); }), X + jog, Y - up, { alpha: glow[k], turn: tilt(k + 1, 0.012) });
        const pic = pics(x.p)?.img ?? null;
        if (x.side === null) s.put(s.piece(`text${k}|${x.text}|${size}${pic ? `|${x.p}` : ''}`, [-W / 2, -W / 2, W / 2, W / 2], (c) => { c.words(x.text, 0, 0, W * 0.8, W * 0.68, { most: short ? 42 : 60, lines: 4, pic }); }), X + jog, Y);
        else { const q = Math.min(1, x.q); s.put(mark(x.side, r), X, Y - up - (calm ? 0 : (1 - ease(q * 1.6)) * 60), { size: calm ? 1 : 1 + (1 - settle(q)) * 0.7, turn: tilt(k + 9, 0.09) + (calm ? 0 : (1 - settle(q)) * 0.5), alpha: line && !win ? 0.5 : Math.min(1, q * 4) }); }
      });
      // Whose go it is, at the two sides of the board.
      ([0, 1] as Side[]).forEach((v) => {
        const x = v ? 500 + S / 2 + 112 : 500 - S / 2 - 112, on = won !== null ? won === v : !over && side === v;
        s.put(s.piece(`side${v}|${on}`, [-84, -84, 84, 96], (c) => { c.rect(-76, -78, 152, 168, on ? C.yellow : C.cream, 12, on ? 3 : 1).rect(-68, -70, 136, 152, C.cream, 8, 0).words(SIDES[v], 0, 56, 124, 34, { sans: true, most: 26 }); }), x, 338 - (on && !calm ? Math.abs(Math.sin(t * 2.6)) * 6 : 0), { turn: v ? 0.03 : -0.03, alpha: 1, size: on ? 1.05 : 0.95 });
        s.put(mark(v, 38), x, 318 - (on && !calm ? Math.abs(Math.sin(t * 2.6)) * 6 : 0), { size: on ? 1.05 : 0.95 });
      });
      if (line && won !== null) s.bits(500, 340, drawn - 0.3, { n: 40, r: 420, size: 20 });
    },
  };
}
