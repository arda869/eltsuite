import { picnic, seatBoxes, type Spot } from '../places';
import type { MiniMark, MiniSteer } from '../rules';
import { cardName, FRIENDS, heatAt, HUSH, THROW, holder, nextHolder, passedTo, seats, type Passed } from '../soundRules';
import type { Hit, World } from '../world';
import { boards, fruitCut } from './parts';
import { C, clamp, ease, settle, tilt, type Cutter, type Sheet } from './sheet';

// Hot potato, simple: a kitchen table from above. Everybody's own picture sits round it with their name on a strip of paper, and the
// one with the potato is at the front. Who has it and when it goes off is as in the other looks (three/potato.ts).

/** Somebody's place: the middle of their picture, how large it is, and their name. */
type Pose = { x: number; y: number; R: number; nx: number; ny: number; nw: number; nh: number };
type Seat = { id: string; name: string; now: Pose; from: Pose; to: Pose; q: number; gone: boolean };
export function potato(s: Sheet): World {
  const { api } = s, { calm } = api, sitting = new Map<string, Seat>();
  let index = 0, now = 0, over = false, done = 9, to: string | null = null, n = 0, holding = '', who = '', fly = 9, was: [number, number] = [500, 500], spud: [number, number] = [500, 500], start = 0, ticked = 0, beat = 9, warm = 0, caught = true, boom = false, ready = false;
  // One screen for everyone: the potato goes round friends with no names, and any press passes it on.
  const alone = () => api.people().length < 2, everyone = () => (alone() ? FRIENDS : api.people()), names = () => everyone().map((p) => p.id + p.name).join('|');
  const hit: Hit = { id: 'potato', label: 'Pass the potato', x: 0.5, y: 0.6, w: 0.3, h: 0.5, key: ' ' }, say = () => api.hits(over || !(alone() || holding === api.me) ? [] : [hit]);
  const poseAt = (p: Spot): Pose => { const { name, body } = seatBoxes(p, s.tall), W = s.w, H = s.h, R = Math.min(((body.r - body.l) * W) / 2, ((name.t - body.t) * H) / 1.9) * 0.96; return { x: ((name.l + name.r) / 2) * W, y: name.t * H - R * 0.84, R, nx: ((name.l + name.r) / 2) * W, ny: ((name.t + name.b) / 2) * H, nw: (name.r - name.l) * W, nh: (name.b - name.t) * H }; };
  /** Beside whoever holds it. */
  const hand = (p: Pose): [number, number] => [p.x + p.R * (s.tall ? 0.44 : 0.62), p.y + p.R * 0.42];
  /** Everyone moves up one: whoever has the potato comes to the middle. */
  const seat = (jump: boolean) => {
    const all = everyone(), next = holder(all, api.seed, index, to), list = seats(all, api.seed, next), spots = picnic(list.length, s.api.zones().how), goals = spots.map(poseAt);
    for (const { p, place } of list) {
      const goal = goals[place]; let o = sitting.get(p.id); if (!o) { o = { id: p.id, name: p.name, now: { ...goal, R: 2 }, from: { ...goal, R: 2 }, to: { ...goal, R: 0 }, q: 0, gone: false }; sitting.set(p.id, o); }
      o.name = p.name; if (jump) o.now = goal; if (JSON.stringify(o.to) !== JSON.stringify(goal) || o.gone) { o.from = { ...o.now }; o.to = goal; o.q = jump ? 1 : 0; o.gone = false; }
    }
    for (const [id, o] of sitting) if (!list.some((x) => x.p.id === id) && !o.gone) { o.from = { ...o.now }; o.to = { ...o.now, R: 1 }; o.q = 0; o.gone = true; }
    const { body, name } = seatBoxes(spots[0], s.tall); Object.assign(hit, { x: (body.l + body.r) / 2, y: (body.t + name.b) / 2, w: body.r - body.l, h: name.b - body.t });
    if (next !== holding) { was = [...spud]; fly = jump ? 9 : 0; holding = next; }
  };
  const table = (c: Cutter) => {
    const { l, t, b } = c.all, W = s.w, H = s.h; boards(c);
    // The cloth, in checks, with its corners over the edges of the frame.
    c.at(W / 2, H / 2, () => {
      const w = W * 0.98, h = H * 0.95, cloth = (g: CanvasRenderingContext2D) => g.roundRect(-w / 2, -h / 2, w, h, 26); c.cut(cloth, C.cream, 3).inside(cloth, () => { c.g.globalAlpha = 0.3; for (let x = -10; x < 10; x += 2) c.rect(x * 58, -h, 58, h * 2, C.teal, 0, 0); for (let y = -10; y < 10; y += 2) c.rect(-w, y * 58, w * 2, 58, C.teal, 0, 0); c.g.globalAlpha = 1; }).strip((g) => g.roundRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 14), C.teal, 5, 0);
    }, { turn: 0.012 });
    const plate = (x: number, y: number, k: number, on: () => void, turn = 0) => c.at(x, y, () => { c.disc(0, 0, 78, C.card, 2).disc(0, 0, 54, C.cream, 1); on(); }, { size: k, turn }), fork = (x: number, y: number, turn: number) => c.at(x, y, () => { c.rect(-5, -14, 10, 96, C.off, 5, 1).cut('M-17-66V-22Q-17-6 0-6 17-6 17-22V-66H9V-28H4V-66H-4V-28H-9V-66Z', C.off, 1); }, { turn }), spoon = (x: number, y: number, turn: number) => c.at(x, y, () => c.rect(-5, -10, 10, 92, C.off, 5, 1).disc(0, -34, 19, C.off, 1, 29), { turn }), cup = (x: number, y: number, dye: string) => c.disc(x + 34, y, 17, dye, 1).disc(x, y, 34, dye, 2).disc(x, y, 26, C.brick, 0).disc(x - 7, y - 7, 8, C.clay, 0);
    if (l < -120) { plate(-160, 190, 1.1, () => c.at(0, 6, () => fruitCut(c, 0, 1), { size: 0.4 })); fork(-54, 480, 0.12); cup(-190, 560, C.red); plate(1170, 540, 1.1, () => c.at(0, 6, () => fruitCut(c, 1, 1), { size: 0.4 })); spoon(1064, 210, -0.14); cup(1200, 210, C.purple); }
    if (t < -130) { plate(190, t < -200 ? -120 : -60, 0.95, () => c.at(0, 6, () => fruitCut(c, 2, 1), { size: 0.38 })); fork(330, -110, 0.1); cup(820, -80, C.red); } if (b > H + 130) { plate(560, H + 130, 0.95, () => c.at(0, 6, () => fruitCut(c, 0, 1), { size: 0.4 })); spoon(420, H + 120, -0.1); cup(180, H + 130, C.purple); }
  };
  const mat = (i: number) => s.piece('mat' + i, [-80, -80, 80, 80], (c) => { const [a, b] = [[C.red, C.rust], [C.yellow, C.gold], [C.purple, C.plum], [C.teal, C.pine], [C.peach, C.hot], [C.wood, C.deep], [C.lilac, C.purple], [C.clay, C.brick]][i % 8]; c.cut((g) => { for (let k = 0; k < 18; k++) { const q = (k / 18) * 6.2832; g.moveTo(Math.cos(q) * 64 + 13, Math.sin(q) * 64); g.arc(Math.cos(q) * 64, Math.sin(q) * 64, 13, 0, 6.2832); } g.moveTo(66, 0); g.arc(0, 0, 66, 0, 6.2832); }, a, 2).disc(0, 0, 62, b, 0); });
  const spudCut = () => s.piece('spud', [-90, -76, 90, 76], (c) => {
    const d = 'M-80 6C-84-40-46-66 0-62 44-70 84-42 80 4 78 48 40 64-4 60-48 66-78 44-80 6Z'; c.cut(d, '#c98f4e', 3).inside(d, () => { c.g.globalAlpha = 0.5; c.rect(0, -80, 90, 160, '#a96f35', 0, 0); c.g.globalAlpha = 1; });
    for (const [x, y] of [[-52, -20], [-30, 42], [52, 34], [44, -38], [4, -48]]) c.disc(x, y, 6, '#8d5a28', 0, 4); for (const k of [-1, 1]) c.disc(k * 20, -4, 7, C.ink, 0, 9).disc(k * 20 + 2, -8, 2.4, C.cream, 0).disc(k * 38, 14, 8, C.hot, 0, 5); c.disc(0, 18, 8, '#6e2f22', 0, 10);
  });
  const mash = () => s.piece('mash', [-70, -50, 70, 44], (c) => { c.cut('M-62 14C-70-10-48-22-38-18-34-44-6-50 8-36 26-46 48-34 46-14 66-12 66 14 54 22 52 40 34 40 32 26 20 30 14 24 10 22 6 42-14 42-16 24-34 32-54 30-62 14Z', '#f8e3a6', 2).disc(-16, -14, 9, C.cream, 0, 6); });
  const load = (i: number, from: number, m: MiniMark) => { index = i; start = from; ticked = heatAt(api.seed, i, Math.max(0, now - from)).tick; boom = false; over = !!(m.r || m.x); n = m.p ?? 0; to = null; done = over ? 2 : 9; who = names(); seat(!ready); if (!ready) spud = hand(sitting.get(holding)!.now); ready = true; say(); };
  const press = () => {
    // It has to land before it can be passed on.
    if (over || fly < 0.7 || !(alone() || holding === api.me)) return; const next = nextHolder(everyone(), api.seed, holding), k = n + 1; api.steer({ to: next, n: k } satisfies Passed); api.placed(k);
  };
  return {
    resize: () => { if (ready) { seat(true); say(); } },
    shape: () => { if (!ready) return; seat(true); say(); const h = sitting.get(holding); if (h) spud = hand(h.now); },
    load, press,
    tap: (x, y) => { if (Math.hypot(x * s.w - spud[0], y * s.h - spud[1]) < 90) press(); },
    steer: (m: MiniSteer | null) => { const next = passedTo(m), k = Number((m?.v as Passed | undefined)?.n) || 0; if (next === null || over || (next === to && k <= n)) return; to = next; n = Math.max(n, k); api.sound('throw'); caught = false; seat(false); say(); },
    change: (m, before) => { n = Math.max(n, m.p ?? 0); if ((m.r || m.x) && !(before.r || before.x)) { over = true; boom = true; done = calm ? 0 : -HUSH; api.hits([]); api.say(`The potato went off after ${n === 1 ? '1 pass' : `${n} passes`}.`); } },
    tick: (dt, g) => {
      if (!ready) return; now = g; const list = names();
      if (!over && list !== who) { who = list; for (const [id, o] of sitting) if (!everyone().some((p) => p.id === id)) o.gone = false; seat(false); say(); }
      // How hot it is comes and goes, and is no sign of the end (heatAt). Then a short silence, and the bang.
      const { heat, tick } = heatAt(api.seed, index, Math.max(0, now - start)), still = over && done < 0; if (!over && tick !== ticked) { ticked = tick; api.sound('tock'); beat = 0; } beat += dt; warm += (heat / 2 - warm) * Math.min(1, dt * 3);
      fly += dt / (calm ? 0.25 : THROW); if (fly >= 1 && !caught) { caught = true; api.sound('catch'); } if (still) { done += dt; } if (boom && done >= 0) { boom = false; api.sound('splat'); } s.scene('table:' + s.tall, table);
      const order = everyone().map((p) => p.id).sort(), tiled = [...sitting.values()].sort((a, b) => a.now.y - b.now.y);
      for (const o of tiled) {
        o.q = Math.min(1, o.q + dt / (calm ? 0.3 : 0.55)); const k = ease(o.q); for (const x of ['x', 'y', 'R', 'nx', 'ny', 'nw', 'nh'] as const) o.now[x] = o.from[x] + (o.to[x] - o.from[x]) * k;
        if (o.gone && o.q >= 1) { sitting.delete(o.id); continue; }
        const p = o.now, i = Math.max(0, order.indexOf(o.id)), has = o.id === holding && !over, hop = calm ? 0 : (o.q < 1 ? Math.sin(k * Math.PI) * 26 : Math.abs(Math.sin(now * (over ? 6 : has ? 5 : 2) + i)) * (over ? 10 : has ? 6 : 2)), lean = tilt(i + 2, 0.05) + (over && !calm ? Math.sin(now * 9 + i) * 0.05 * clamp(2 - done, 0, 1) : 0);
        s.put(mat(i), p.x, p.y, { size: (p.R * 1.16) / 77 }); s.put(s.face(o.id, 100), p.x, p.y - hop, { size: (p.R * 0.88) / 100, turn: lean });
        if (over && !still) s.put(mash(), p.x, p.y - hop - p.R * 0.74, { size: (p.R / 74) * settle(clamp(done * 3, 0, 1)), turn: tilt(i, 0.16) });
        if (o.name) s.put(s.label(cardName(o.name, everyone().map((x) => x.name), api.zones().how !== 'wide'), o.to.nw, o.to.nh, { most: 46, sh: 2, lines: 1, fill: has ? '#fbdf9b' : C.cream }), p.nx, p.ny, { size: o.to.nw ? p.nw / o.to.nw : 1, turn: tilt(i + 5, 0.014) });
      }
      const h = sitting.get(holding);
      if (h && (!over || still)) {
        const goal = hand(h.now), k = ease(fly), up = fly < 1 ? Math.sin(k * Math.PI) * (calm ? 30 : 150) : 0, size = (h.now.R * 0.66) / 84; spud = [was[0] + (goal[0] - was[0]) * k, was[1] + (goal[1] - was[1]) * k]; const [x, y] = [spud[0], spud[1] - up - (calm || fly < 1 ? 0 : Math.abs(Math.sin(now * 5.2)) * 8)], swell = calm ? 1 : still ? 1.12 + (done + HUSH) * 1.2 : 1 + 0.1 * Math.max(0, 1 - beat / 0.22);
        if (warm > 0.02) s.put(s.piece('heat', [-150, -140, 150, 140], (c) => { const a = c.g.createRadialGradient(0, 0, 30, 0, 0, 138); a.addColorStop(0, '#ff6a2acc'); a.addColorStop(1, '#ff6a2a00'); c.g.fillStyle = a; c.g.fillRect(-150, -140, 300, 280); }), x, y, { size, alpha: warm * 0.9 });
        for (let i = 0; i < 1 + Math.round(warm * 2); i++) { const q = (now * 0.6 + i / 3) % 1; s.put(s.piece('steam', [-14, -40, 14, 20], (c) => c.strip('M0 18Q-14 4 0-10T0-36', C.cream, 7, 1)), x + (i - 1) * 40 * size, y - (66 + q * 60) * size, { size: size * 0.9, alpha: calm ? 0.8 : Math.sin(q * Math.PI) * 0.9 }); }
        s.put(spudCut(), x, y, { size: size * swell, turn: calm ? 0 : fly < 1 ? k * 6.283 : Math.sin(now * 5.2) * 0.1 });
      }
      if (over && !still) { done += dt; const [x, y] = spud; if (done < 0.7) s.put(mash(), x, y, { size: 1 + ease(done / 0.3) * 1.6, alpha: 1 - ease((done - 0.35) / 0.35) }); s.bits(x, y, done, { n: 40, r: 420, size: 24, colours: ['#f8e3a6', C.cream, '#c98f4e', C.yellow] }); }
    },
  };
}
