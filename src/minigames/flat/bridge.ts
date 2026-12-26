import { crumbled, nextSlot, rowsOfSlots, slotsOf, tileForKey, traysOf, usedTiles, wordsOf, type MiniMark, type Slot } from '../rules';
import type { Hit, World } from '../world';
import { C, clamp, DYES, ease, PALE, settle, shake, tilt, type Cutter, type Sheet } from './sheet';

// Word bridge, simple: two clay cliffs over a paper sea. Each letter is a card that hangs between them, and the learner's picture walks
// as far as the letters go. A long word crosses on more than one floor, from the right cliff of one to the left of the next.

const FOX = 1.35, ROW = 2.1; // room over a row, and one row to the next, in planks
const TILE = 0.1385; // the smallest loose letter, across the frame: 44 px when it is 320 wide
type Tile = { ch: string; x: number; y: number; to: [number, number] | null; hit: Hit; used: boolean; q: number; size: number; dye: string };
type Plank = { ch: string; how: 'in' | 'missed' | 'given'; q: number; from: [number, number, number] | null };
type Stop = { x: number; y: number; row: number };

export function bridge(s: Sheet): World {
  const { api } = s, words = wordsOf(api.game), calm = api.calm;
  let item = words[0], slots: Slot[] = [], trays: string[][] = [], rows: number[][] = [], tiles: Tile[] = [], planks = new Map<number, Plank>(), placed = 0, part = 0, over: '' | 'right' | 'missed' = '', now = 0, began = 0, fell = -1, warned = false, rush = false;
  // One plank across, and where the first row's planks are, in units.
  let P = 100, top = 200, path: Stop[] = [], walk = 0, goal = 0, pace = 3.4, sad = 9, won = 9, foot = 0.8, lay = '';
  const partStart = (n: number) => trays.slice(0, n).reduce((a, t) => a + t.length, 0);
  const trayTop = (n: number) => 0.985 - (n > 7 ? 2 * TILE : clamp(0.94 / Math.max(1, n), TILE, 0.17)) * (4 / 3);
  const at = (slot: number): [number, number] => { const r = rows.findIndex((x) => x.includes(slot)), row = rows[r]; const n = row.length, k = row.indexOf(slot); return [s.w / 2 + (k - (n - 1) / 2) * P, top + r * ROW * P + (n > 2 ? Math.sin((k / (n - 1)) * Math.PI) * P * 0.1 : 0)]; };
  const say = () => api.hits(over ? [] : tiles.filter((t) => !t.used).map((t) => t.hit));
  const reached = () => { const n = nextSlot(slots, placed), stops = slots.map((_, i) => i).filter((i) => rows.some((r) => r.includes(i))); if (n < 0) return stops.length; return placed ? stops.filter((i) => i < n).length : 0; };

  const layTray = () => {
    const tray = trays[part] ?? [], n = tray.length; tiles = [];
    if (n && !over) {
      const lines = n > 7 ? 2 : 1, most = Math.ceil(n / lines), w = clamp(0.94 / most, TILE, lines > 1 ? TILE : 0.17), h = w * (4 / 3), used = usedTiles(tray, slots.filter((x) => !x.given).slice(partStart(part)), placed - partStart(part));
      tiles = tray.map((ch, i) => { const row = Math.floor(i / most), inRow = row ? n - most : most, x = 0.5 + ((i % most) - (inRow - 1) / 2) * w, y = 0.985 - h * (lines - row - 0.5); return { ch, x: x * s.w, y: y * s.h, to: null, used: used.has(i), q: 9, size: w * s.w * 0.84, dye: PALE[(i + part) % 5], hit: { id: 't' + i, label: ch, x, y, w, h, drag: true } }; });
    }
    foot = trayTop(n); say();
  };
  const load = (index: number, from: number, mark: MiniMark) => {
    item = words[index]; slots = slotsOf(item.w); trays = traysOf(item.w, `${api.seed}:${index}`); placed = mark.p ?? 0; over = mark.r ? 'right' : mark.x ? 'missed' : ''; began = from; fell = -1; warned = false; rush = api.game.settings.rush !== false; sad = won = 9;
    part = 0; while (part < trays.length - 1 && placed >= partStart(part + 1)) part++;
    // The most room is kept for the bridge whichever part of the letters is showing.
    const room = trayTop(Math.max(0, ...trays.map((t) => t.length))) - 0.02; let pitch = 0;
    for (let n = slots.length; n >= Math.min(4, slots.length); n--) {
      const all = rowsOfSlots(slots, n), wide = Math.max(...all.map((r) => r.length)), p = Math.min(0.8 / wide, ((room * 0.75) / (FOX + 1.15 + (all.length - 1) * ROW)), 0.118);
      if (Math.min(p, 0.078) > Math.min(pitch, 0.078) * 1.04) { pitch = p; rows = all; }
    }
    const free = s.h * 0.13, floors = FOX + 1.15 + (rows.length - 1) * ROW; P = Math.min(pitch * s.w, (room * s.h - free) / floors); top = free + Math.max(0, room * s.h - free - floors * P) * 0.5 + (FOX + 0.55) * P; lay = `${index}:${s.tall}`;
    path = [{ x: at(rows[0][0])[0] - P * 1.35, y: top - P / 2, row: 0 }]; rows.forEach((r, k) => r.forEach((i) => { const [x, y] = at(i); path.push({ x, y: y - P / 2, row: k }); }));
    const end = path[path.length - 1]; path.push({ x: end.x + P * 1.45, y: end.y, row: end.row });
    planks = new Map(); let k = 0;
    slots.forEach((x, i) => { if (!rows.some((r) => r.includes(i))) return; if (x.given) planks.set(i, { ch: x.ch, how: 'given', q: 9, from: null }); else { const has = k++ < placed; if (has || over) planks.set(i, { ch: x.ch, how: has || over === 'right' ? 'in' : 'missed', q: 9, from: null }); } });
    walk = goal = over === 'right' ? path.length - 1 : reached(); pace = 3.4; layTray();
  };
  const change = (mark: MiniMark, before: MiniMark) => {
    const p = mark.p ?? 0;
    while (placed < p) {
      const i = nextSlot(slots, placed); if (i < 0) break;
      const ch = slots[i].ch, t = tiles.find((x) => !x.used && x.ch === ch); if (t) t.used = true;
      planks.set(i, { ch, how: 'in', q: t ? 0 : 9, from: t ? [t.x, t.y, t.size / P] : null }); placed++;
    }
    if (p > (before.p ?? 0)) goal = reached();
    if ((mark.n ?? 0) > (before.n ?? 0)) { const said = mark.w?.[mark.w.length - 1], t = tiles.find((x) => !x.used && x.ch === said); if (t) { t.q = 0; t.to = null; } api.sound('wrong'); api.say(`${said ?? ''} is not next.`); }
    if (mark.r && !before.r) { over = 'right'; won = 0; pace = Math.max(3.4, (path.length - 1 - walk) / 1.25); goal = path.length - 1; api.sound('word'); }
    else if (mark.x && !before.x) {
      over = 'missed'; sad = 0; api.sound('lost'); if (mark.o) api.say('The bridge has fallen.');
      // The answer stands in its places at once, so there is time to read it.
      slots.forEach((x, i) => { if (!planks.has(i) && rows.some((r) => r.includes(i))) planks.set(i, { ch: x.ch, how: 'missed', q: 0, from: null }); });
    }
    if (!over && part < trays.length - 1 && placed >= partStart(part + 1)) { part++; layTray(); } else say();
  };
  const press = (id: string) => {
    const t = tiles.find((x) => x.hit.id === id), i = nextSlot(slots, placed);
    if (!t || t.used || over || i < 0) return;
    if (t.ch !== slots[i].ch) { api.wrong(t.ch); return; }
    api.sound('place'); api.placed(placed + 1);
    if (nextSlot(slots, placed) < 0 && !over) api.right();
  };

  /** The two cliffs, each with a ledge where a row of the bridge begins. */
  const cliffs = (c: Cutter) => {
    const { all } = s, level = rows.map((_, r) => top + r * ROW * P - P / 2), half = rows.map((r) => (r.length / 2) * P + P * 0.06), mid = s.w / 2, low = all.b + 60;
    const face = (side: number, inset: number, down: number) => (g: CanvasRenderingContext2D) => {
      const X = (x: number) => mid + side * x, far = (side < 0 ? mid - all.l : all.r - mid) + 60; g.moveTo(X(far), level[0] + down); g.lineTo(X(half[0] + inset + P * 0.1), level[0] + down);
      rows.forEach((_, r) => {
        const x = half[r] + inset, y0 = level[r] + down, y1 = level[r + 1] === undefined ? low : level[r + 1] + down;
        if (r) g.lineTo(X(x), y0);
        const h = Math.min(y1 - y0, P * 5); g.bezierCurveTo(X(x - P * 0.16), y0 + h * 0.3, X(x + P * 0.14), y0 + h * 0.5, X(x + P * 0.04), y0 + h * 0.7); g.lineTo(X(x - P * 0.05), y1);
      });
      g.lineTo(X(far), low); g.closePath();
    };
    for (const side of [-1, 1]) c.cut(face(side, 0, 0), C.clay, 2).inside(face(side, 0, 0), () => { c.cut(face(side, P * 0.62, P * 0.66), C.brick, 2); });
  };
  const swell = (y: number, high: number, long: number, off: number) => (x: number) => y + Math.sin(x / long + off) * high;
  const back = () => {
    const y = top - P / 2, last = top + (rows.length - 1) * ROW * P, sea = Math.min(foot * s.h - 26, last + P * 1.35);
    s.scene('sky:' + lay, (c) => { c.fill(C.sky).sun(s.w * 0.86, Math.max(110, y - P * 1.75), 66); });
    s.drift(1, s.w * 0.2, Math.max(90, y - P * 1.5), 0.85, 5, now); s.drift(2, s.w * 1.24, Math.max(30, y - P * 2.3), 0.7, 5, now); s.drift(3, -s.w * 0.24, Math.max(150, y - P * 0.9), 0.62, 5, now); if (s.all.t < -200) { s.drift(4, s.w * 0.7, -170, 0.9, 4, now); s.drift(5, s.w * 0.1, -330, 0.7, 4, now); }
    s.scene('land:' + lay, (c) => {
      c.land(C.hill, (x) => y - P * 0.35 + Math.sin(x / 178 - 0.5) * 44 + Math.sin(x / 95) * 8).land(C.wood, (x) => y + P * 0.35 + Math.sin(x / 210 + 2.6) * 40);
      c.land(C.sea, swell(sea - P * 0.42, 14, 110, 1), 2).land(C.wave, swell(sea, 12, 96, 2.4), 2); cliffs(c);
      // The near water lies in front of the cliffs: the loose letters are all on it.
      c.land(C.tide, swell(foot * s.h - 8, 7, 120, 0.4), 2);
      for (let n = 0, y = s.h + 40; y < c.all.b; n++, y += 190 + n * 60) c.land([C.abyss, '#235c74', '#1d4e64', '#184355'][Math.min(3, n)], swell(y, 13, 150, n * 1.9), 2);
      for (let i = 0; i < 7; i++) { const y = s.h + 110 + i * 92; if (y < c.all.b - 20) c.at(c.all.l + (c.all.r - c.all.l) * (0.14 + ((i * 0.618) % 1) * 0.72), y, () => { c.poly([[34, 0], [66, -24], [60, 0], [66, 24]], DYES[(i * 2 + 1) % 6][1], 1).cut('M-52 0Q-14 -40 40 0 -14 40-52 0Z', DYES[(i * 2 + 1) % 6][0], 1).disc(-28, -5, 4.5, C.ink, 0); }, { size: 0.75 + (i % 3) * 0.18, sx: i % 2 ? -1 : 1, turn: tilt(i, 0.12) }); }
    });
  };
  const blank = (on: boolean) => s.piece(`blank${on}|${Math.round(P)}`, [-P / 2, -P / 2, P / 2, P / 2], (c) => { const w = P * 0.88, box = (g: CanvasRenderingContext2D) => g.roundRect(-w / 2, -w / 2, w, w, P * 0.08); c.cut(box, on ? '#fffdf899' : '#fffdf838', 0).strip(box, C.cream, P * (on ? 0.05 : 0.03), 0, on ? undefined : [P * 0.09, P * 0.09]); });
  const card = (ch: string, how: 'in' | 'right' | 'missed') => s.tile(ch, P * 0.96, how === 'right' ? C.moss : how === 'missed' ? '#f3c4b1' : C.card);
  return {
    load, change, press,
    drag: (id, x, y, done) => { const t = tiles.find((q) => q.hit.id === id); if (!t || t.used || over) return; t.to = done ? null : [x * s.w, y * s.h]; if (done && y < foot) press(id); },
    key: (key) => {
      if ([...key].length !== 1 || over || !/[\p{L}\p{N}]/u.test(key)) return false;
      const i = nextSlot(slots, placed), used = new Set(tiles.flatMap((t, k) => (t.used ? [k] : []))), k = i < 0 ? -1 : tileForKey(tiles.map((t) => t.ch), used, slots[i].ch, key);
      if (k >= 0) { api.keyed(tiles[k].hit.id); press(tiles[k].hit.id); } else if (i >= 0) api.sound('tap');
      return true;
    },
    tick: (dt, g) => {
      if (!rows.length) return;
      now = g; sad += dt; if (over === 'right' && walk >= goal) won += dt;
      const next = nextSlot(slots, placed), n = rush && !over ? crumbled(item, now - began) : -9;
      // It falls away behind whoever walks, a card at a time. What has fallen can still be read. The one that goes next shakes.
      if (rush && !over) {
        const near = placed - n < 0.75; if (near && !warned) { warned = true; api.sound('tick'); api.say('Be quick. The bridge is falling.'); } else if (!near) warned = false;
        const done = Math.floor(n); if (done > fell && done >= 0) { fell = done; if (done > 0) api.sound('hop'); }
      }
      back(); let k = 0;
      const flying: (() => void)[] = [];
      slots.forEach((x, i) => {
        if (!rows.some((r) => r.includes(i))) return;
        const [X, Y] = at(i), p = planks.get(i), order = x.given ? k - 0.5 : k++, lean = tilt(i + slots.length, 0.022);
        if (!p) { const on = i === next && !over; s.put(blank(on), X, Y, { size: on && !calm ? 1 + 0.025 * Math.sin(now * 4) : 1 }); return; }
        p.q = Math.min(9, p.q + dt / (calm ? 0.15 : 0.5));
        const gone = clamp((n - order - 1) * 3, 0, 1), soon = clamp(n - order, 0, 1), wave = gone || calm ? 0 : soon * Math.sin(now * 32 + i) * 0.03, e = ease(gone);
        if (p.how === 'given') { s.put(s.piece(`given${x.ch}|${Math.round(P)}`, [-P / 2, -P / 2, P / 2, P / 2], (c) => { c.rect(-P / 2, -P * 0.5, P, P * 0.2, C.kraft, 4, 1); if (x.ch !== ' ') c.words(x.ch, 0, P * 0.1, P * 0.7, P * 0.7, { colour: C.cream }); }), X, Y + e * P * 0.5, { turn: e * 0.2 + wave }); return; }
        const how = over === 'right' ? 'right' : p.how === 'missed' ? 'missed' : 'in', a = ease(p.q), c = card(p.ch, how);
        if (p.from && p.q < 1) { const [fx, fy, fs] = p.from; flying.push(() => s.put(c, fx + (X - fx) * a, fy + (Y - fy) * a - (calm ? 0 : Math.sin(a * Math.PI) * P * 0.7), { size: fs + (1 - fs) * a, turn: lean + (calm ? 0 : Math.sin(a * Math.PI) * 0.18) })); return; }
        const hop = over === 'right' && !calm ? Math.max(0, Math.sin(clamp(won * 7 - i * 0.35, 0, Math.PI))) * P * 0.12 : 0;
        s.put(c, X + wave * P, Y + e * P * 0.5 - hop, { turn: lean + (i % 2 ? 1 : -1) * e * 0.24 + wave, alpha: p.how === 'missed' ? a : 1 });
      });
      // The learner's picture crosses, with a small hop at each card.
      if (walk < goal) walk = Math.min(goal, walk + dt * pace); else walk = goal;
      const i = Math.floor(walk), f = walk - i, a = path[i] ?? path[0], b = path[Math.min(path.length - 1, i + 1)] ?? a, e = ease(f), jump = a.row !== b.row, R = P * 0.4, me = s.face(api.me, Math.round(R));
      if (jump && f > 0) { const off = f < 0.5; s.put(me, off ? a.x + P * 1.1 * ease(f * 2) : b.x - P * 1.1 * (1 - ease(f * 2 - 1)), (off ? a.y : b.y) - R, { size: Math.max(0.05, Math.abs(1 - 2 * f)) }); }
      else { const cheer = over === 'right' && f === 0 && won < 1.2 && !calm ? Math.abs(Math.sin(won * 8)) * P * 0.3 * (1 - won / 1.2) : 0; s.put(me, a.x + (b.x - a.x) * e + shake(sad, calm) * P * 0.08, a.y + (b.y - a.y) * e - R - (calm ? 0 : Math.sin(f * Math.PI) * P * 0.36) - cheer, { turn: calm ? 0 : f > 0 ? Math.sin(f * Math.PI) * 0.16 : sad < 9 ? -0.12 : 0 }); }
      if (over === 'right' && walk >= goal) { const q = path[path.length - 1]; s.bits(q.x, q.y - P * 0.6, won); }
      if (!over) tiles.forEach((t, i) => {
        if (t.used) return;
        const home: [number, number] = [t.hit.x * s.w, t.hit.y * s.h], [X, Y] = t.to ?? home, r = dt ? Math.min(1, dt * (t.to ? 30 : 14)) : 1; t.q += dt; t.x += (X - t.x) * r; t.y += (Y - t.y) * r;
        s.put(s.tile(t.ch, t.size, t.q < 0.7 ? '#f3c4b1' : t.dye), t.x + shake(t.q, calm) * t.size * 0.09, t.y, { size: t.to ? 1.08 : calm ? 1 : settle(clamp((now - began) * 3.2 - i * 0.18, 0, 1)), turn: tilt(i * 5 + part * 3 + 2) });
      });
      flying.forEach((d) => d());
    },
  };
}
