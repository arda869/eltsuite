import { openFlat, type FlatWorld } from '../../minigames/flat/open';
import { flower, grass } from '../../minigames/flat/parts';
import { C, clamp, ease, scatter, shake, type Cutter, type Piece, type Sheet } from '../../minigames/flat/sheet';
import type { Engine, Room } from '../../minigames/three/open';
import type { Art, Face } from '../fish3d/cards';
import { handPlaces, MINI, type Box, type TableLayout } from '../fish3d/layout';
import type { SeatView, TableApi, TableView, TableWorld } from '../fish3d/table';

// The card table of Go fish in the simple look: a picnic on the grass, seen from above and cut from paper. The others sit round the
// cloth, each with their own picture, a name and a fan of cards. It is told the same things as the 3D table (fish3d/table.ts), and
// moves the cards from where they were to where they are now. Everything is in the pixels of the room (fish3d/layout.ts).

const HIGH = 1.4;
type Slot = { x: number; y: number; turn: number; w: number };
type Card = { id: string; from: Slot; to: Slot; up: [boolean, boolean]; k: number; wait: number; long: number; arc: number; early: boolean; loud: boolean };
type Place = { x: number; y: number; R: number; fan: number; tag: Box; box: Box };
const same = (a: Slot, b: Slot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 0.4 && Math.abs(a.turn - b.turn) < 0.002;

/** Opens the paper table on this canvas. */
export const openPaperTable = (canvas: HTMLCanvasElement, api: TableApi, room: Room): Promise<Engine<TableWorld>> => openFlat(canvas, table, api, room, () => performance.now() / 1000, true);

function table(s: Sheet<TableApi>): TableWorld & FlatWorld {
  const { api } = s, { calm } = api, zones = new Map<string, Card[]>(), places = new Map<string, Place>(), moods = new Map<string, { is: 'yes' | 'no' | 'win'; q: number }>();
  let l: TableLayout | null = null, v: TableView | null = null, mood = '', won = 9;

  // Where everybody sits ------------------------------------------------------------------
  /** One row, or two or three where that leaves more room for each of them. */
  const seat = () => {
    places.clear(); if (!l || !v || !v.seats.length) return;
    // On a phone held upright they stay clear of the chosen card, so everybody's name can always be read.
    const n = v.seats.length, b = l.how === 'tall' && l.hand.y < l.h ? { ...l.seats, h: Math.max(110, Math.min(l.seats.h, l.big.y - l.big.h / 2 - 8 - l.seats.y)) } : l.seats, edge = l.how === 'wide' ? 24 : 6, W = b.w - 2 * edge, foot = (h: number) => clamp(h * 0.2, 30, 50), size = (rows: number) => { const w = W / Math.ceil(n / rows), h = b.h / rows; return Math.min(w * 0.36, (h - foot(h) - 6) / 3.1, v!.hand.length ? 78 : 96); };
    const rows = l.how !== 'tall' ? 1 : [1, 2, 3].reduce((a, r) => (n >= r && size(r) > size(a) * 1.08 ? r : a), 1), per = Array.from({ length: rows }, (_, r) => Math.floor((n + r) / rows)), R = size(rows), h = b.h / rows, th = foot(h);
    let i = 0; per.forEach((many, r) => {
      const w = Math.min(W / many, R * 5.2, 300);
      for (let k = 0; k < many; k++, i++) {
        const off = many > 1 ? (k / (many - 1)) * 2 - 1 : 0, all = R * 3.1 + th, spare = h - all, x = b.x + b.w / 2 + (k - (many - 1) / 2) * w, top = b.y + r * h + (rows > 1 ? spare / 2 : Math.min(spare, 14) * off * off + Math.max(0, spare - 14) * 0.4), tw = Math.min(w - 8, Math.max(R * 2.9, l!.how === 'tall' ? 108 : 120)), y = top + R * 1.3;
        const tag = { x: x - tw / 2, y: top + R * 3.1, w: tw, h: th }; places.set(v!.seats[i].id, { x, y, R, fan: R * 0.66, tag, box: { x: Math.min(tag.x, x - R * 1.3), y: top - 2, w: Math.max(tw, R * 2.6), h: all + 4 } });
      }
    });
    api.placed(Object.fromEntries([...places].map(([id, p]) => [id, { ...p.box, fx: p.x, fy: p.y }])));
  };

  // Cards ----------------------------------------------------------------------------------
  const deck = (): Slot => ({ x: l ? l.w / 2 : 0, y: l ? l.talk.y + l.talk.h * 0.4 : 0, turn: 0.1, w: l ? l.hand.w * 0.7 : 60 });
  const slots = (zone: string, n: number): Slot[] => {
    if (!l || !v) return [];
    if (zone === 'me') { const chosen = v.hand.indexOf(v.chosen); return handPlaces(l, n, chosen).map((p, i) => ({ ...p, turn: i === chosen ? 0 : (i - (n - 1) / 2) * 0.01 })); }
    if (zone === 'family') {
      if (l.how !== 'tall') return handPlaces(l, n, -1).map((p, i) => ({ ...p, turn: (i - (n - 1) / 2) * 0.012 }));
      const w = Math.min(130, (l.w - 40) / 4.24, (l.talk.y + l.talk.h - l.plate.y - l.plate.h) / 1.75), y = l.talk.y + l.talk.h - w * 0.72; return Array.from({ length: n }, (_, i) => ({ x: l!.w / 2 + (i - (n - 1) / 2) * w * 1.07, y, w, turn: 0 }));
    }
    const p = places.get(zone); if (!p) return []; const step = Math.min(0.24, 1.05 / Math.max(1, n)), reach = p.fan * 2.5;
    return Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * step; return { x: p.x + Math.sin(a) * reach, y: p.y + p.R * 1.38 + (1 - Math.cos(a)) * reach, turn: a, w: p.fan }; });
  };
  const at = (c: Card): Slot => { const e = c.k >= c.long ? 1 : ease(c.k / c.long), m = (a: number, b: number) => a + (b - a) * e; return { x: m(c.from.x, c.to.x), y: m(c.from.y, c.to.y) - Math.sin(e * Math.PI) * c.arc, turn: m(c.from.turn, c.to.turn), w: m(c.from.w, c.to.w) * (1 + Math.sin(e * Math.PI) * (c.arc ? 0.08 : 0)) }; };
  const go = (c: Card, to: Slot, up: boolean, long: number, arc: number, wait = 0, loud = false, early = false) => {
    if (same(c.to, to) && c.up[1] === up) return; const from = at(c), was = c.k >= c.long ? c.up[1] : c.up[0];
    Object.assign(c, calm ? { from, to, up: [up, up], k: 0, wait: 0, long: 0.01, arc: 0, loud, early } : { from, to, up: [was, up], k: 0, wait, long, arc, loud, early });
  };
  const settle = (moved: Set<Card>, dealing: boolean) => {
    const mine = zones.get('me') ?? [], others = [...zones].filter(([z]) => z !== 'me' && z !== 'family'), nth = new Map<Card, number>();
    if (dealing) { let n = 0; const all = [...others.map(([, c]) => c), mine]; for (let r = 0; r < 9; r++) for (const h of all) if (h[r]) nth.set(h[r], n++); }
    for (const [zone, cards] of zones) { const up = zone === 'me' || zone === 'family'; slots(zone, cards.length).forEach((p, i) => { const c = cards[i], m = moved.has(c); go(c, p, up, dealing ? 0.55 : m ? (zone === 'family' ? 0.9 : 1) : 0.32, dealing ? 30 : m ? 46 : 0, dealing ? 0.25 + (nth.get(c) ?? 0) * 0.085 : zone === 'family' ? i * 0.16 : 0, dealing || m, up); }); }
  };
  /** A picture on a card, or its word where there is none. */
  const art = (c: Cutter, a: Art, x: number, y: number, w: number, h: number, faint = false) => {
    const { g } = c; if (!a.image) { c.words(a.word, x, y, w, h, { lines: 2 }); return; }
    const k = Math.min(w / a.image.width, h / a.image.height), W = a.image.width * k, H = a.image.height * k; g.save(); g.globalAlpha = faint ? 0.42 : 1; if (!faint) { g.shadowColor = 'rgba(43,33,24,0.26)'; g.shadowBlur = w * 0.03 * c.k; g.shadowOffsetY = w * 0.018 * c.k; }
    try { g.drawImage(a.image, x - W / 2, y - H / 2, W, H); } catch { g.restore(); c.words(a.word, x, y, w, h, { lines: 2 }); return; } g.restore();
  };
  /** The face of a card: its picture on a sheet of coloured paper, its word, and the three others of its family. */
  const front = (id: string, w: number): Piece => {
    const { key, face } = api.face(id), wide = Math.round(w); return s.piece(`card|${key}|${wide}`, [-w / 2, -w * 0.7, w / 2, w * 0.7], (c) => paint(c, face, w, ground(id)));
  };
  /** Each card has the paper of its family. */
  const ground = (id: string) => { const all = [id, ...api.face(id).face.rest.map((r) => r.art.word)], name = [api.face(id).face.main.word, ...all.slice(1)].sort().join(); let n = 0; for (const ch of name) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return ['#cfe8d5', '#fbe3ad', '#cfe3ee', '#fbd5c4', '#e2d7f3'][n % 5]; };
  const paint = (c: Cutter, f: Face, w: number, dye: string) => {
    const h = w * HIGH, L = -w / 2, T = -h / 2, line = T + h * MINI.line, m = w * 0.055, word = f.words && f.main.image ? h * 0.115 : 0;
    c.rect(L, T, w, h, C.cream, w * 0.08, w > 60 ? 2 : 1).rect(L + m, T + m, w - m * 2, line - T - m - word - h * 0.018, dye, w * 0.05, 0);
    art(c, f.main, 0, (T + m + line - word - h * 0.018) / 2, w * 0.7, line - T - m - word - h * 0.07); if (word) c.words(f.main.word, 0, line - word * 0.56, w * 0.86, word * 0.98, { most: w * 0.15, lines: 1 });
    if (f.rest.length) c.strip((g) => { g.moveTo(L + w * 0.07, line); g.lineTo(-L - w * 0.07, line); }, C.off, Math.max(1, w * 0.008), 0);
    f.rest.slice(0, 3).forEach((r, i) => {
      const q = w * MINI.w, x = L + w * MINI.x[i], y = T + h * MINI.y;
      if (r.want) c.rect(x - q * 0.56, y - q * 0.56, q * 1.12, q * 1.12, C.hot, q * 0.17, 1).rect(x - q * 0.46, y - q * 0.46, q * 0.92, q * 0.92, C.cream, q * 0.12, 0); else c.rect(x - q * 0.5, y - q * 0.5, q, q, r.have ? '#f1eadb' : dye, q * 0.14, r.have ? 0 : 1);
      art(c, r.art, x, y, q * 0.78, q * 0.78, r.have);
      if (r.have) { const X = x + q * 0.34, Y = y + q * 0.34, R = q * 0.2; c.disc(X, Y, R, C.wood, 1).strip((g) => { g.moveTo(X - R * 0.45, Y); g.lineTo(X - R * 0.1, Y + R * 0.36); g.lineTo(X + R * 0.5, Y - R * 0.36); }, C.cream, R * 0.3, 0); }
    });
  };
  /** The back: waves, and a paper fish. */
  const back = (w: number): Piece => s.piece('back' + Math.round(w), [-w / 2, -w * 0.7, w / 2, w * 0.7], (c) => {
    const h = w * HIGH, m = w * 0.075; c.rect(-w / 2, -h / 2, w, h, C.cream, w * 0.08, w > 60 ? 2 : 1).inside((g) => g.roundRect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m, w * 0.04), () => {
      c.rect(-w / 2, -h / 2, w, h, C.teal, 0, 0); for (let i = 0; i < 4; i++) c.cut((g) => { const y = -h * 0.16 + i * h * 0.17; g.moveTo(-w, h); g.lineTo(-w, y); for (let x = -w; x <= w; x += w / 24) g.lineTo(x, y + Math.sin((x / w) * 9.4 + i * 2.1) * h * 0.02); g.lineTo(w, h); g.closePath(); }, [C.pine, C.teal, C.pine, C.tide][i], w > 40 ? 1 : 0);
    });
    c.poly([[w * 0.14, 0], [w * 0.31, -w * 0.13], [w * 0.31, w * 0.13]], C.gold, 1).disc(-w * 0.04, 0, w * 0.22, C.yellow, 1, w * 0.145).disc(-w * 0.15, -w * 0.03, w * 0.022, C.ink, 0);
  });
  const draw = (c: Card) => {
    const p = at(c), e = c.k >= c.long ? 1 : ease(c.k / c.long), [was, will] = c.up, f = was === will ? 1 : c.early ? clamp(e * 2.2, 0, 1) : clamp(e * 2.2 - 1.2, 0, 1), up = f < 0.5 ? was : will, sx = was === will ? 1 : Math.max(0.03, Math.abs(Math.cos(f * Math.PI))), big = Math.max(c.k >= c.long ? 0 : c.from.w, c.to.w);
    s.put(up && c.id ? front(c.id, big) : back(big), p.x, p.y, { turn: p.turn, size: p.w / big, sx });
  };

  // The picnic -------------------------------------------------------------------------------
  const cloth = () => { const { w, h } = s, side = l?.how === 'wide' ? 40 : 14, p = [...places.values()], top = p.length ? Math.min(...p.map((x) => x.y)) : 100; return { l: side, r: w - side, t: Math.max(l ? l.plate.y + l.plate.h * 0.5 : 0, top - 6), b: h + 40 }; };
  const picnic = (c: Cutter) => {
    const { w, h } = s, q = cloth(), u = clamp(w / 24, 22, 40); c.fill(C.moss);
    for (let i = 0; i < 9; i++) c.disc(scatter(i + 3) * w, scatter(i + 40) * h, 60 + scatter(i) * 90, '#9fcbab', 0, 40 + scatter(i + 9) * 50);
    // A pond in the corner, with a fish in it.
    const pond = (x: number, y: number, k: number) => c.at(x, y, () => {
      c.disc(0, 0, 176, C.sand, 1, 112).disc(0, 4, 160, C.sea, 0, 97).disc(-20, 14, 118, '#8fcdd6', 0, 62);
      for (const [X, Y, d, t] of [[-40, 6, C.peach, -0.2], [46, 34, C.yellow, 2.9]] as const) c.at(X, Y, () => { c.poly([[18, 0], [40, -13], [40, 13]], d, 1).disc(0, 0, 25, d, 1, 13).disc(-14, -3, 2.6, C.ink, 0); }, { turn: t });
      c.disc(70, -30, 24, C.wood, 1, 17).disc(98, 0, 17, C.deep, 1, 12); flower(c, 70, -33, 8, C.cream, 1);
    }, { size: k });
    if (l?.how === 'tall') pond(w - 40, 40, 0.62); else pond(w * 0.94, 44, clamp(w / 1000, 0.6, 1));
    for (let i = 0; i < 46; i++) { const x = scatter(i + 11) * w, y = scatter(i + 77) * h; if ((x > q.l - 10 && x < q.r + 10 && y > q.t - 14) || (x > w * 0.76 && y < 170) || (l && y > l.plate.y - 10 && y < l.plate.y + l.plate.h + 24 && Math.abs(x - w / 2) < 220)) continue; if (i % 3) grass(c, x, y + 10, 0.42, [C.leaf, C.hill][i % 2]); else flower(c, x, y, 7, [C.cream, C.yellow, C.lilac, C.peach][(i / 3) % 4 | 0], 1); }
    // The cloth: two papers woven, with a fringe.
    const box = (g: CanvasRenderingContext2D) => g.roundRect(q.l, q.t, q.r - q.l, q.b - q.t, 10);
    for (let x = q.l + 7; x < q.r - 4; x += 13) c.rect(x, q.t - 9, 5.5, 16, C.cream, 2, 1); c.cut(box, C.cream, 2).inside(box, () => {
      const n = Math.round((q.r - q.l) / u / 2) * 2 + 1, z = (q.r - q.l) / n; c.g.globalAlpha = 0.3; for (let i = 0; i < n; i += 2) c.rect(q.l + i * z, q.t, z, q.b - q.t, C.peach, 0, 0); for (let y = q.t, i = 0; y < q.b; y += z, i++) if (i % 2 === 0) c.rect(q.l, y, q.r - q.l, z, C.peach, 0, 0); c.g.globalAlpha = 1;
    });
    // Something to eat, where there is room at the two sides.
    const plate = (x: number, y: number, k: number, on: () => void) => c.at(x, y, () => { c.disc(0, 0, 64, C.cream, 2).disc(0, 0, 47, '#f1e8d6', 0); on(); }, { size: k });
    const melon = () => { for (const [t, d] of [[-0.5, 0], [0.7, 1]] as const) c.at(d * 14 - 8, d * 12 - 4, () => { c.cut('M-36 0A36 36 0 0 0 36 0Z', C.wood, 1).cut('M-31 0A31 31 0 0 0 31 0Z', C.cream, 0).cut('M-27 0A27 27 0 0 0 27 0Z', C.red, 0); for (const X of [-13, 0, 13]) c.disc(X, 9, 2.2, C.ink, 0, 3); }, { turn: t }); };
    const buns = () => { for (const [x, y, d] of [[-16, -12, C.kraft], [18, -4, C.gold], [-4, 20, C.clay]] as const) c.disc(x, y, 19, d, 1).disc(x - 5, y - 6, 4, C.cream, 0, 2.6); }, cup = (x: number, y: number, k: number, d: string, e: string) => c.at(x, y, () => { c.disc(0, 0, 27, d, 2).disc(0, 0, 20, e, 0).strip('M6-6L30-34', C.cream, 6, 1); }, { size: k });
    if (l?.how === 'wide') {
      const y = l.talk.y + l.talk.h * 0.35, k = clamp(w / 1100, 0.7, 1.05); plate(q.l + 84 * k, y - 6, k, melon); cup(q.l + 178 * k, y + 36 * k, k, C.purple, C.plum); if (!v?.hand.length || w > 900) { plate(q.r - 84 * k, y - 20 * k, k, buns); cup(q.r - 176 * k, y + 20 * k, k, C.yellow, C.gold); }
    }
  };
  /** One of the others: a round of paper with their picture, their name and what they have won. */
  const person = (x: SeatView, now: number) => {
    const p = places.get(x.id); if (!p) return; const m = moods.get(x.id), q = m?.q ?? 9, { R } = p, hop = calm ? 0 : m?.is === 'win' && q < 2.4 ? Math.abs(Math.sin(q * 6)) * R * 0.28 * (1 - q / 2.4) : m?.is === 'yes' && q < 0.7 ? -Math.sin((q / 0.7) * Math.PI) * R * 0.12 : x.now ? Math.abs(Math.sin(now * 2.4)) * R * 0.045 : 0, no = m?.is === 'no' ? shake(q * 0.6, calm) : 0, talk = v?.speaker === x.id && !calm ? 1.05 : 1;
    s.put(s.piece(`seat|${x.id}|${R | 0}|${!!x.face}|${x.colour}|${x.name[0]}|${x.asked}`, [-R * 1.4, -R * 1.4, R * 1.4, R * 1.4], (c) => {
      c.cut((g) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; g.moveTo(Math.cos(a) * R * 1.06 + R * 0.3, Math.sin(a) * R * 1.06); g.arc(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, R * 0.29, 0, 6.2832); } g.moveTo(R, 0); g.arc(0, 0, R, 0, 6.2832); }, x.asked ? C.yellow : x.colour, 2); c.disc(0, 0, R * 1.06, C.cream, 1).disc(0, 0, R * 0.96, x.face ? '#cfe3e6' : x.colour, 0);
      if (x.face) c.inside((g) => g.arc(0, 0, R * 0.96, 0, 6.2832), () => c.g.drawImage(x.face!, -R * 0.96, -R * 0.96, R * 1.92, R * 1.92)); else c.words((x.name[0] ?? '?').toUpperCase(), 0, 0, R, R * 1.3, { colour: C.cream, most: R });
    }), p.x + no * R * 0.12, p.y - hop, { size: talk, turn: no * 0.08 });
  };
  const cut = (name: string, w: number, size: number) => { let t = name; while (t.length > 3 && s.wide(t, size) > w) t = t.slice(0, -2).trimEnd() + '…'; return t; };
  const tag = (x: SeatView) => {
    const p = places.get(x.id); if (!p) return; const { w, h } = p.tag, wins = x.wins, note = x.note; s.put(s.piece(`tag|${x.id}|${w | 0}|${h | 0}|${x.name}|${note}|${wins}|${x.now}|${x.asked}|${api.accent}`, [-w / 2, -h / 2, w / 2, h / 2], (c) => {
      const dark = x.asked, paper = dark ? C.pine : x.now ? C.yellow : C.cream, ink = dark ? C.cream : C.ink, under = !!note || wins > 0; c.rect(-w / 2, -h / 2, w, h, paper, 7, 2); if (!dark && !x.now) c.inside((g) => g.roundRect(-w / 2, -h / 2, w, h, 7), () => c.rect(-w / 2, -h / 2, 6, h, x.colour, 0, 0));
      const size = clamp(Math.min(h * (under ? 0.46 : 0.58), (w - 22) / Math.max(1, s.wide(x.name, 1))), Math.min(15, h * 0.46), 25), small = clamp(h * 0.3, 11.5, 15); s.write([cut(x.name, w - 20, size)], 0, under ? -h * 0.19 : 0, size, { colour: ink }, c.g); if (!under) return;
      const y = h * 0.27, text = [note, wins ? String(wins) : ''].filter(Boolean), W = s.wide(note, small, { sans: true }) + (note && wins ? 8 : 0) + (wins ? small * 1.25 + s.wide(String(wins), small, { sans: true }) : 0); let X = -W / 2; if (!text.length) return;
      if (note) { const n = s.wide(note, small, { sans: true }); s.write([note], X + n / 2, y, small, { sans: true, colour: ink }, c.g); X += n + 8; }
      if (wins) { const r = small * 0.56, cx = X + r; c.cut((g) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832 - 1.571, z = k % 2 ? r * 0.46 : r; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * z, y + Math.sin(a) * z); } g.closePath(); }, dark ? C.yellow : C.hot, 0); const n = s.wide(String(wins), small, { sans: true, weight: 800 }); s.write([String(wins)], X + small * 1.25 + n / 2, y, small, { sans: true, weight: 800, colour: ink }, c.g); }
    }), p.x, p.tag.y + h / 2);
  };

  return {
    lay: (next) => { l = next; seat(); settle(new Set(), false); },
    // A picture that has come is part of its card's name (face().key) and of its seat's, so it is cut again by itself.
    repaint: () => {},
    show: (next) => {
      const first = !v, dealt = !v || v.round !== next.round, had = v?.seats.map((x) => x.id).join('|'); v = next; if (had !== next.seats.map((x) => x.id).join('|')) seat();
      const moved = new Set<Card>(), pool: Card[] = [], want = new Map<string, string[] | number>([['me', next.hand], ['family', next.family], ...next.seats.map((x) => [x.id, x.cards] as [string, number])]);
      if (dealt) zones.clear();
      for (const [zone, cards] of zones) { const w = want.get(zone), keep = Array.isArray(w) ? cards.filter((c) => w.includes(c.id)) : cards.slice(0, w ?? 0); pool.push(...cards.filter((c) => !keep.includes(c))); zones.set(zone, keep); }
      for (const [zone, w] of want) {
        const cards = zones.get(zone) ?? [], take = (id: string) => { const is = pool.findIndex((c) => id && c.id === id), n = is >= 0 ? is : pool.findIndex((c) => !id || !c.id), d = deck(), c: Card = n >= 0 ? pool.splice(n, 1)[0] : { id: '', from: d, to: d, up: [false, false], k: 1, wait: 0, long: 1, arc: 0, early: false, loud: false }; if (id) c.id = id; moved.add(c); return c; };
        if (Array.isArray(w)) { const have = new Map(cards.map((c) => [c.id, c])); zones.set(zone, w.map((id) => have.get(id) ?? take(id))); } else { while (cards.length < w) cards.push(take('')); zones.set(zone, cards); }
      }
      settle(moved, dealt && next.fresh); if (first && !next.fresh) for (const cards of zones.values()) for (const c of cards) { c.k = c.long; c.wait = 0; }
      if (next.mood && next.mood.key !== mood) { mood = next.mood.key; if (!first) { moods.set(next.mood.seat, { is: next.mood.is, q: 0 }); if (next.mood.is === 'win') won = 0; } }
    },
    tick: (dt, now) => {
      if (!l || !v) return; won += dt; for (const m of moods.values()) m.q += dt;
      s.scene(`picnic:${s.w}x${s.h}|${l.how}|${v.seats.length}|${l.plate.y}`, picnic);
      for (const x of v.seats) person(x, now);
      const flying: Card[] = []; for (const cards of zones.values()) for (const c of cards) { if (c.wait > 0) c.wait -= dt; else if (c.k < c.long) { if (c.k === 0 && c.loud) api.sound('card'); c.k = Math.min(c.long, c.k + dt); } if (c.k > 0 && c.k < c.long && c.arc) flying.push(c); }
      const lying = (zone: string) => { for (const c of zones.get(zone) ?? []) if (!flying.includes(c) && !(c.wait > 0 && c.k === 0 && same(c.from, deck()))) draw(c); };
      for (const x of v.seats) lying(x.id); for (const x of v.seats) tag(x);
      const chosen = zones.get('me')?.find((c) => c.id === v!.chosen); for (const c of zones.get('me') ?? []) if (c !== chosen && !flying.includes(c) && !(c.wait > 0 && c.k === 0 && same(c.from, deck()))) draw(c); if (chosen && !flying.includes(chosen)) draw(chosen);
      lying('family'); for (const c of flying) draw(c);
      const w = v.winner && places.get(v.winner); s.bits(w ? w.x : s.w / 2, w ? w.y : s.h * 0.5, won - 0.2, { n: 44, r: Math.min(s.w, s.h) * 0.5, size: 13 });
    },
  };
}
