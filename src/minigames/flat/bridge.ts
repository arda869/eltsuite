import { crumbled, nextSlot, rowsOfSlots, slotsOf, tileForKey, traysOf, usedTiles, wordsOf, type MiniMark, type Slot } from '../rules';
import type { Hit, World } from '../world';
import { clamp, ease, shake, type Sheet } from './sheet';

// Word bridge, simple: a drawn bridge between two banks. Each letter is a plank hung from its cable, and the counter walks
// as far as the letters go. A long word crosses on more than one floor, from the right bank of one to the left of the next.

const FOX = 1.9, ROW = 2.35; // room over a row, and one row to the next, in planks
const TILE = 0.1385; // the smallest loose letter, across the frame: 44 px when it is 320 wide
type Tile = { ch: string; x: number; y: number; to: [number, number] | null; hit: Hit; used: boolean; q: number; size: number };
type Plank = { ch: string; how: 'in' | 'missed' | 'given'; q: number; from: [number, number, number] | null };
type Stop = { x: number; y: number; row: number };

export function bridge(s: Sheet): World {
  const { api } = s, words = wordsOf(api.game), calm = api.calm;
  let item = words[0], slots: Slot[] = [], trays: string[][] = [], rows: number[][] = [], tiles: Tile[] = [], planks = new Map<number, Plank>(), placed = 0, part = 0, over: '' | 'right' | 'missed' = '', now = 0, began = 0, fell = -1, warned = false, rush = false;
  // One plank across, and where the first row's planks are, in units.
  let P = 100, top = 200, path: Stop[] = [], walk = 0, goal = 0, pace = 3.4, sad = 9, won = 9, foot = 0.8;
  const partStart = (n: number) => trays.slice(0, n).reduce((a, t) => a + t.length, 0);
  const trayTop = (n: number) => 0.985 - (n > 7 ? 2 * TILE : clamp(0.94 / Math.max(1, n), TILE, 0.17)) * (4 / 3);
  const at = (slot: number): [number, number] => { const r = rows.findIndex((x) => x.includes(slot)), row = rows[r]; return [s.w / 2 + (row.indexOf(slot) - (row.length - 1) / 2) * P, top + r * ROW * P]; };
  const say = () => api.hits(over ? [] : tiles.filter((t) => !t.used).map((t) => t.hit));
  const reached = () => { const n = nextSlot(slots, placed), stops = slots.map((_, i) => i).filter((i) => rows.some((r) => r.includes(i))); if (n < 0) return stops.length; return placed ? stops.filter((i) => i < n).length : 0; };

  const layTray = () => {
    const tray = trays[part] ?? [], n = tray.length; tiles = [];
    if (n && !over) {
      const lines = n > 7 ? 2 : 1, most = Math.ceil(n / lines), w = clamp(0.94 / most, TILE, lines > 1 ? TILE : 0.17), h = w * (4 / 3), used = usedTiles(tray, slots.filter((x) => !x.given).slice(partStart(part)), placed - partStart(part));
      tiles = tray.map((ch, i) => { const row = Math.floor(i / most), inRow = row ? n - most : most, x = 0.5 + ((i % most) - (inRow - 1) / 2) * w, y = 0.985 - h * (lines - row - 0.5); return { ch, x: x * s.w, y: y * s.h, to: null, used: used.has(i), q: 9, size: w * s.w * 0.82, hit: { id: 't' + i, label: ch, x, y, w, h, drag: true } }; });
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
    P = pitch * s.w; const high = (FOX + 1.15 + (rows.length - 1) * ROW) * P; top = Math.max(0, room * s.h - high) / 2 + (FOX + 0.55) * P;
    path = [{ x: at(rows[0][0])[0] - P * 1.35, y: top - P / 2, row: 0 }]; rows.forEach((r, k) => r.forEach((i) => { const [x, y] = at(i); path.push({ x, y: y - P / 2, row: k }); }));
    const end = path[path.length - 1]; path.push({ x: end.x + P * 1.7, y: end.y, row: end.row });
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

  const letter = (ch: string, size: number, how: 'plain' | 'in' | 'right' | 'missed' | 'wrong') => {
    const { c } = s, [fill, line, ink] = ({ plain: [c.paper, c.line, c.ink], in: [c.wash, c.strong, c.ink], right: [c.rightWash, c.rightLine, c.right], missed: [c.paper, c.wrongLine, c.wrong], wrong: [c.wrongWash, c.wrongLine, c.wrong] } as const)[how];
    s.box(0, 0, size, size, { fill, line, wide: how === 'plain' ? 1 : 1.5, r: size * 0.14, lift: how === 'plain', dash: how === 'missed' }); s.words(ch, 0, 0, size * 0.8, size * 0.8, { colour: ink });
  };
  /** The banks, the water and the cable each row hangs from. */
  const land = () => {
    const { c, all } = s, last = rows.length - 1, low = s.h * foot - 8;
    const waves = (y: number, l: number, r: number) => { const { g } = s; g.beginPath(); const slip = calm ? 0 : (now * 9) % 56; for (let x = l; x <= r; x += 7) { const Y = y + Math.sin(((x + slip) / 56) * 6.2832) * 2.6; if (x === l) g.moveTo(x, Y); else g.lineTo(x, Y); } s.pen(c.line, 1); g.stroke(); };
    const sea = Math.min(low, top + last * ROW * P + P * 1.75);
    waves(sea, all.l, all.r); waves(sea + 14, s.w * 0.2, s.w * 0.46); waves(sea + 14, s.w * 0.6, s.w * 0.86);
    rows.forEach((row, r) => {
      const y = top + r * ROW * P - P / 2, l = at(row[0])[0] - P * 0.58, e = at(row[row.length - 1])[0] + P * 0.58, deep = r === last ? all.b - y + 40 : P * 1.05;
      const bank = (a: number, b: number, right: boolean) => { const { g } = s; g.beginPath(); g.roundRect(a, y, b - a, deep, right ? [0, 0, 0, r === last ? 0 : P * 0.3] : [0, 0, r === last ? 0 : P * 0.3, 0]); g.fillStyle = c.soft; g.fill(); s.path([[a, y], [b, y]], c.muted, 1.5); };
      bank(all.l - 20, l, false); bank(e, all.r + 20, true);
      // Two towers and a cable, with a hanger for each plank that is in.
      const mast = y - P * 1.25, A = l - P * 0.12, B = e + P * 0.12, sag = (x: number) => { const k = (x - A) / (B - A); return mast + P * 0.72 * 4 * k * (1 - k); }, line: [number, number][] = Array.from({ length: 33 }, (_, k) => { const x = A + ((B - A) * k) / 32; return [x, sag(x)]; });
      s.path([[A - P * 1.5, y], ...line, [B + P * 1.5, y]], c.muted, 1.25); for (const x of [A, B]) s.path([[x, y], [x, mast - P * 0.06]], c.muted, 2.5);
      row.forEach((i) => { const p = planks.get(i), x = at(i)[0]; if (p && p.how !== 'missed' && p.q >= 1) s.path([[x, sag(x)], [x, y]], c.line, 1); });
    });
    // Where it is going: a flag on the far bank.
    const f = path[path.length - 1], X = f.x + P * 0.55, k = over === 'right' && walk >= goal ? ease(won * 1.6) : 0; s.path([[X, f.y], [X, f.y - P * 1.25]], c.muted, 2); s.path([[X, f.y - P * 1.25], [X + P * 0.56, f.y - P * 1.04 + (calm ? 0 : Math.sin(now * 2.4) * P * 0.03)], [X, f.y - P * 0.83]], c.strong, 1.5, { shut: true, fill: k > 0.5 ? c.strong : c.wash });
  };
  return {
    load, change, press,
    drag: (id, x, y, done) => { const t = tiles.find((q) => q.hit.id === id); if (!t || t.used || over) return; t.to = done ? null : [x * s.w, y * s.h]; if (done && y < foot) press(id); },
    key: (key) => {
      if ([...key].length !== 1 || over || !/[\p{L}\p{N}]/u.test(key)) return false;
      const i = nextSlot(slots, placed), used = new Set(tiles.flatMap((t, k) => (t.used ? [k] : []))), k = i < 0 ? -1 : tileForKey(tiles.map((t) => t.ch), used, slots[i].ch, key);
      if (k >= 0) press(tiles[k].hit.id); else if (i >= 0) api.sound('tap');
      return true;
    },
    tick: (dt, g) => {
      if (!rows.length) return;
      now = g; sad += dt; if (over === 'right' && walk >= goal) won += dt;
      const { c } = s, next = nextSlot(slots, placed), n = rush && !over ? crumbled(item, now - began) : -9;
      // It falls away behind the counter, a plank at a time. What has fallen can still be read. The one that goes next shakes.
      if (rush && !over) {
        const near = placed - n < 0.75; if (near && !warned) { warned = true; api.sound('tick'); api.say('Be quick. The bridge is falling.'); } else if (!near) warned = false;
        const done = Math.floor(n); if (done > fell && done >= 0) { fell = done; if (done > 0) api.sound('hop'); }
      }
      land(); let k = 0;
      const flying: (() => void)[] = [];
      slots.forEach((x, i) => {
        if (!rows.some((r) => r.includes(i))) return;
        const [X, Y] = at(i), p = planks.get(i), order = x.given ? k - 0.5 : k++;
        if (!p) { const on = i === next && !over, size = P * 0.88 * (on && !calm ? 1 + 0.02 * Math.sin(now * 4) : 1); s.box(X, Y, size, size, { fill: on ? c.wash : null, line: on ? c.strong : c.line, wide: on ? 2 : 1.25, dash: !on, r: P * 0.13 }); return; }
        p.q = Math.min(9, p.q + dt / (calm ? 0.15 : 0.5));
        const gone = clamp((n - order - 1) * 3, 0, 1), soon = clamp(n - order, 0, 1), wave = gone || calm ? 0 : soon * Math.sin(now * 32 + i) * 0.03, e = ease(gone);
        if (p.how === 'given') { s.at(X, Y + e * P * 0.5, () => { s.box(0, -P * 0.42, P, P * 0.16, { fill: c.soft, line: c.muted, wide: 1.25, r: P * 0.05 }); if (x.ch !== ' ') s.words(x.ch, 0, P * 0.05, P * 0.7, P * 0.8, {}); }, { turn: e * 0.2 + wave }); return; }
        const how = over === 'right' ? 'right' : p.how === 'missed' ? 'missed' : 'in', a = ease(p.q);
        if (p.from && p.q < 1) { const [fx, fy, fs] = p.from; flying.push(() => s.at(fx + (X - fx) * a, fy + (Y - fy) * a - (calm ? 0 : Math.sin(a * Math.PI) * P * 0.5), () => letter(p.ch, P * 0.92, how), { size: fs + (1 - fs) * a })); return; }
        s.at(X + wave * P, Y + e * P * 0.55, () => letter(p.ch, P * 0.92, how), { turn: (i % 2 ? 1 : -1) * e * 0.26 + wave, alpha: (p.how === 'missed' ? a : 1) * (1 - e * 0.45) });
      });
      // Whoever crosses, with a small hop at each plank.
      if (walk < goal) walk = Math.min(goal, walk + dt * pace); else walk = goal;
      const i = Math.floor(walk), f = walk - i, a = path[i] ?? path[0], b = path[Math.min(path.length - 1, i + 1)] ?? a, e = ease(f), jump = a.row !== b.row, tall = P * 1.12;
      if (jump && f > 0) { const off = f < 0.5; s.counter(off ? a.x + P * 1.1 * ease(f * 2) : b.x - P * 1.1 * (1 - ease(f * 2 - 1)), off ? a.y : b.y, tall * Math.max(0.05, Math.abs(1 - 2 * f))); }
      else { const cheer = over === 'right' && f === 0 && won < 1.2 && !calm ? Math.abs(Math.sin(won * 8)) * P * 0.16 * (1 - won / 1.2) : 0; s.counter(a.x + (b.x - a.x) * e + shake(sad, calm) * P * 0.08, a.y - (calm ? 0 : Math.sin(f * Math.PI) * P * 0.26) - cheer, tall, { lean: f > 0 && !calm ? 0.07 : 0, squash: sad < 9 ? 0.12 * ease(sad * 4) : 0 }); }
      if (over === 'right' && !calm && walk >= goal) { const q = path[path.length - 1]; s.burst(q.x + P * 0.5, q.y - P * 1.05, P * 0.72, won / 0.7); }
      if (!over) tiles.forEach((t) => {
        if (t.used) return;
        const home: [number, number] = [t.hit.x * s.w, t.hit.y * s.h], [X, Y] = t.to ?? home, r = dt ? Math.min(1, dt * (t.to ? 30 : 14)) : 1; t.q += dt; t.x += (X - t.x) * r; t.y += (Y - t.y) * r;
        s.at(t.x + shake(t.q, calm) * t.size * 0.09, t.y, () => letter(t.ch, t.size, t.q < 0.9 ? 'wrong' : 'plain'), { size: t.to ? 1.06 : 1 });
      });
      flying.forEach((d) => d());
    },
  };
}
