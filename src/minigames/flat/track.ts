import { runs } from '../phone/spot';
import { BESIDE_SIZE, besideAt, besideX, gatesOf, hitsIt, isSteer3, keyOf, legOf, linesIn, poseAt, questionOf, steer3, takes, TRACKS, type Coin, type Lane, type Leg, type Pose, type Steer3, type Thing3 } from '../dashRules';
import { momentOf, type MiniMark, type MiniSteer } from '../rules';
import type { Mood } from '../rival';
import type { World } from '../world';
import { house, WALLS } from './parts';
import { C, clamp, ease, picsOf, scatter, type Cutter, type Sheet } from './sheet';

// Track dash, simple: a street in a paper town. Whoever plays runs along it, and houses, trees and gates of flat paper stand up on both
// sides and come nearer. The run, and what is met on it, is worked out in dashRules.ts, the same as in the other looks (three/track.ts).

const WIDE = 2.15, LATE = 1.4, SEE = 66, LAND = 1.5, SIZE = [2, 0.92], TOP = 3.05, M = 110, FAR = -72, PACE = 9;
const KEYS: Record<string, 'left' | 'right' | 'up' | 'down' | undefined> = { a: 'left', d: 'right', w: 'up', s: 'down' }, LANES: [string, string][] = [[C.red, C.rust], [C.yellow, C.gold], [C.teal, C.pine]];
type Item = { kind: Exclude<Thing3, ''>; lane: Lane; t: number; hit: number };
type Star = { c: Coin; t: number; got: number };
type Course = { i: number; from: number; leg: Leg; things: Item[]; coins: Star[]; born: number };
export function track(s: Sheet): World {
  const { api } = s, { calm } = api, pics = picsOf(api);
  let now = 0, seen = 0, now3: Steer3 | null = null, steered = 0, key3 = '', course: Course | null = null, ahead: Course | null = null, old: Course | null = null;
  let answers: ({ w: string; p?: string } | null)[] = [], right = '', over = false, won = false, overAt = 0, owed: { at: number; lane: Lane } | null = null, waits: Parameters<typeof steer3>[3] | null = null, told = false, asked = false;
  let far = 0, speed = 0, stride = 0, stars = 0, hurt = 9, joy = 9, camX = 0, lean = 0, bodyY = 0, through: Lane = 1, step = 0, here: Lane = 1, dust: { t: number; x: number; far: number }[] = [], boards: { x: number; y: number; s: number }[] = [];

  let botZ = NaN, botMood: Mood = 'ready', botAt = 0;

  // Looking along the street from behind the runner: where a point of it is on the sheet, and how large a metre is there.
  const see = (x: number, y: number, z: number): [number, number, number] => {
    const [px, py, pz] = [camX, 3.75, 7.3], f = [camX * 0.86 - px, 2 - py, -6 - pz], n = Math.hypot(...f), [fx, fy, fz] = f.map((v) => v / n), h = Math.hypot(fx, fz), rx = -fz / h, rz = fx / h;
    const dx = x - px, dy = y - py, dz = z - pz, deep = Math.max(0.35, dx * fx + dy * fy + dz * fz), side = dx * rx + dz * rz;
    // Up, for somebody who looks along f with a level head.
    const ux = -fy * fx / h, uz = -fy * fz / h, high = dx * ux + dy * h + dz * uz, F = s.h / 2 / 0.41421; return [s.w / 2 + (side / deep) * F, s.h / 2 - (high / deep) * F, F / deep];
  };
  const play = () => api.now()?.play ?? null, pose = (t: number): Pose => poseAt(now3, steered, t);
  const build = (i: number, from: number): Course | null => {
    const p = play(); if (!p) return null; const leg = legOf(api.game, p, linesIn(api.game, api.seed)[i], i, from); if (calm) return { i, from, leg: { ...leg, ask: 0, rows: [], coins: [] }, things: [], coins: [], born: now };
    return { i, from, leg, born: now, things: leg.rows.flatMap((r) => r.on.flatMap((kind, l) => (kind ? [{ kind, lane: l as Lane, t: from + r.t, hit: -1 }] : []))), coins: leg.coins.map((c) => ({ c, t: from + c.t, got: -1 })) };
  };
  const send = (to: Parameters<typeof steer3>[3]) => { if (owed) { waits = to; return; } const v = steer3(now3, steered, api.now()?.g ?? now, to); if (!v) return; api.sound(to === 'up' ? 'hop' : 'tap'); api.steer(v); };
  const settle = (l: Lane) => { told = true; through = l; api.reply(`g:${l}:${stars}`); };
  /** With nothing moving by itself: it goes to that track, and through. */
  const go = (l: Lane) => { if (over || told || !answers[l]) return; const v = steer3(now3, steered, api.now()?.g ?? now, l); if (v) api.steer(v); settle(l); };
  const hits = () => { if (over || !asked) { api.hits([]); return; } api.hits(boards.flatMap((b, l) => { const a = answers[l]; return a ? [{ id: 'l' + l, label: a.w, x: b.x / s.w, y: b.y / s.h, w: (SIZE[0] * b.s) / s.w, h: Math.max(0.12, (SIZE[1] * b.s) / s.h), key: String(l + 1) }] : []; })); };

  const country = (c: Cutter) => {
    const { l, t, r } = c.all, hz = 258; c.fill(C.sky).sun(s.w * 0.82, 96, 52); for (let i = 0; i < 6; i++) c.cloud(l + (i + 0.5) * ((r - l) / 6), 30 + (i % 3) * 58, 0.6 + (i % 3) * 0.16); for (let y = -70; y > t; y -= 120) c.cloud(500 + (scatter(y) - 0.5) * 700, y, 0.8);
    c.land(C.dusk, (x) => hz - 58 + Math.sin(x / 120) * 26).land(C.hill, (x) => hz - 20 + Math.sin(x / 160 + 2) * 16); for (let i = 0, x = l; x < r; i++, x += 34 + scatter(i) * 30) if (Math.abs(x - 500) > 40) house(c, x, hz + 8, 30 + scatter(i + 5) * 16, 40 + scatter(i) * 50, WALLS[(i * 3) % 7], i); c.land(C.wood, () => hz + 4, 1);
  };
  /** A flat shape that lies on the ground, from one place along the street to another. */
  const lie = (x0: number, x1: number, z0: number, z1: number, fill: string) => { const a = see(x0, 0, z1), b = see(x1, 0, z1), c = see(x1, 0, z0), d = see(x0, 0, z0), { g } = s; g.fillStyle = fill; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); };
  const ground = () => {
    const near = 6.2, all = far % 6; lie(-5.3, 5.3, near, FAR, C.off); lie(-5.1, 5.1, near, FAR, C.card); for (let k = 0; k < 13; k++) { const z = near - 6 * k + all - 3; if (z < near) lie(-5.1, 5.1, Math.min(near, z + 0.09), z, C.dune); }
    lie(-3.5, 3.5, near, FAR, '#7d8b9c'); lie(-3.32, 3.32, near, FAR, '#8f9dae'); lie(-3.32, -3.18, near, FAR, C.cream); lie(3.18, 3.32, near, FAR, C.cream);
    for (let k = 0; k < 26; k++) { const z = near - 3 * k + (far % 3) - 0.6; for (const x of [-1, 1]) if (z < near) lie(x * (WIDE / 2) - 0.07, x * (WIDE / 2) + 0.07, Math.min(near, z + 1.5), z, C.cream); }
  };
  type Up = { z: number; draw: () => void };
  /** A sheet of paper that stands on the street here. Its foot is at 0, and 110 is a metre. */
  const stand = (p: ReturnType<Sheet['piece']>, x: number, y: number, z: number, lie0: { turn?: number; sx?: number; size?: number; alpha?: number } = {}) => { const [X, Y, k] = see(x, y, z), fade = clamp((z - FAR) / 14, 0, 1) * (lie0.alpha ?? 1); s.put(p, X, Y, { ...lie0, size: (k / M) * (lie0.size ?? 1), alpha: fade }); };
  const sides = (list: Up[]) => {
    const first = Math.floor(far / PACE); for (let k = 0; k < 9; k++) for (const d of [-1, 1]) {
      const n = first + k, z = -(k * PACE) + (far % PACE) + 1, id = ((n * 7 + (d > 0 ? 3 : 0)) % 12 + 12) % 12, w = 440 + scatter(id) * 120, h = 380 + scatter(id + 20) * 260; if (z > 4.5 || z < FAR) continue;
      list.push({ z: z - 2.5, draw: () => stand(s.piece('house' + id, [-w * 0.6, -h - w * 0.5, w * 0.6, 8], (c) => c.at(0, 0, () => house(c, 0, 0, w / 2.4, h / 2.4, WALLS[(id * 3 + 1) % 7], id), { size: 2.4 })), d * (5.6 + w / 220 + 0.2), 0, z - 2.5) });
      if (z < 2.6) list.push({ z, draw: () => stand(id % 3 === 0 ? s.piece('lamp', [-60, -400, 60, 6], (c) => c.rect(-7, -330, 14, 334, C.slate, 5, 1).rect(-22, -10, 44, 14, C.slate, 4, 1).cut('M-36-330H36L24-388H-24Z', C.yellow, 1).rect(-42, -338, 84, 14, C.slate, 5, 1).rect(-28, -398, 56, 14, C.slate, 5, 1)) : s.piece('tree' + (id % 2), [-130, -390, 130, 10], (c) => c.tree(0, 0, 2.7, id % 2 ? [C.wood, C.deep] : ['#a8c66c', '#86a84f'])), d * 4.55, 0, z) });
    }
  };
  const thing = (kind: Exclude<Thing3, ''>) => (kind === 'low'
    ? s.piece('low', [-104, -78, 104, 6], (c) => { for (const k of [-1, 1]) c.rect(k * 82 - 8, -72, 16, 76, C.slate, 4, 1).rect(k * 82 - 22, -4, 44, 10, C.slate, 4, 1); c.rect(-100, -66, 200, 34, C.cream, 5, 2).inside((g) => g.roundRect(-100, -66, 200, 34, 5), () => { for (let i = -3; i < 4; i++) c.poly([[i * 56 - 16, -30], [i * 56 + 4, -68], [i * 56 + 32, -68], [i * 56 + 12, -30]], C.red, 0); }); })
    : kind === 'high'
      ? s.piece('high', [-112, -262, 112, 6], (c) => { for (const k of [-1, 1]) c.rect(k * 98 - 8, -250, 16, 254, C.brick, 4, 1).disc(k * 98, -252, 12, C.yellow, 1); c.cut('M-100-236H100V-122L75-104 50-122 25-104 0-122-25-104-50-122-75-104-100-122Z', C.purple, 2).cut('M-100-236H100V-214H-100Z', C.plum, 0).strip('M-34-168L0-146 34-168', C.cream, 13, 0); })
      : s.piece('block', [-104, -200, 104, 6], (c) => { c.rect(-92, -104, 184, 106, C.kraft, 5, 2).rect(-14, -104, 28, 106, C.clay, 0, 0).rect(-66, -194, 132, 92, C.dune, 5, 2).rect(-10, -194, 20, 92, C.clay, 0, 0).rect(20, -160, 34, 22, C.cream, 2, 0).rect(-76, -44, 40, 26, C.cream, 2, 0); }));
  const star = () => s.piece('star', [-34, -34, 34, 34], (c) => { c.disc(0, 0, 32, C.yellow, 2).disc(0, 0, 25, C.gold, 0).cut((g) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832 - 1.571, q = k % 2 ? 9 : 20; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); }, C.cream, 0); });
  const gate = (l: number, z: number, x: number, open: number, shut: boolean) => {
    const [a, b] = shut ? [C.off, C.dune] : LANES[l], leaf = s.piece('leaf' + a, [0, -240, 88, 4], (c) => { c.rect(0, -236, 86, 238, b, 3, 1).rect(12, -218, 62, 88, a, 3, 0).rect(12, -112, 62, 98, a, 3, 0).disc(74, -118, 6, C.cream, 0); });
    if (open < 0.98) for (const k of [-1, 1]) stand(leaf, x - k * (88 / M), 0, z, { sx: k * Math.max(0.04, 1 - open) });
    stand(s.piece('arch' + a, [-116, -320, 116, 6], (c) => { for (const k of [-1, 1]) c.rect(k * 98 - 13, -262, 26, 266, a, 4, 2).rect(k * 98 - 18, -12, 36, 18, b, 4, 1); c.cut('M-116-236V-262Q-110-316 0-318 110-316 116-262V-236Z', a, 2).cut('M-92-246Q-84-294 0-296 84-294 92-246Z', b, 0); if (shut) c.at(0, -150, () => c.rect(-104, -15, 208, 30, C.red, 5, 2).rect(-104, -5, 208, 10, C.cream, 0, 0), { turn: 0.16 }); }), x, 0, z);
  };
  /** Whoever plays, seen as they run. */
  const runner = (at: Pose, X: number) => {
    const [gx, gy, k0] = see(X, 0, 0), k = k0 / M, y = bodyY * k0, run = Math.min(1, speed / 9), swing = Math.sin(stride * 6.2832) * run, down = at.low, off = hurt < 0.9 && !calm ? Math.sin((hurt / 0.9) * Math.PI) : 0, glad = joy < 1.4 && !calm ? Math.sin((joy / 1.4) * Math.PI) : 0, bob = Math.abs(Math.cos(stride * 6.2832)) * 5 * run;
    s.put(s.piece('shade', [-66, -14, 66, 14], (c) => { c.g.globalAlpha = 0.24; c.disc(0, 0, 62, C.ink, 0, 13); c.g.globalAlpha = 1; }), gx, gy, { size: k * (1 - clamp(bodyY / 5, 0, 0.5)) });
    s.at(gx, gy - y - glad * 26 * k, () => {
      const leg = s.piece('leg', [-13, -8, 24, 82], (c) => c.rect(-10, -6, 20, 74, C.slate, 9, 1).rect(-11, 60, 32, 18, C.red, 8, 1)), arm = s.piece('arm', [-11, -8, 11, 66], (c) => c.rect(-9, -6, 18, 58, C.yellow, 9, 1).disc(0, 54, 11, C.dune, 1)), jump = at.jump === null ? 0 : 1, low = 1 - down * 0.42;
      s.put(arm, -42, -138 * low - bob, { turn: 0.5 - swing * 0.9 + jump * 1.4 + glad * 1.8 }); s.put(arm, 42, -138 * low - bob, { turn: -0.5 - swing * 0.9 - jump * 1.4 - glad * 1.8 });
      s.put(leg, -19, -74 * low - bob, { turn: jump ? 0.7 : down ? -1.1 * down : 0, sy: jump ? 0.75 : 1 - Math.max(0, swing) * 0.42 }); s.put(leg, 19, -74 * low - bob, { turn: jump ? -0.5 : down ? -1.3 * down : 0, sy: jump ? 0.75 : 1 - Math.max(0, -swing) * 0.42 });
      s.put(s.piece('coat', [-50, -92, 50, 12], (c) => c.cut('M-32-84H32Q46-82 46-62L42 4Q0 14-42 4L-46-62Q-46-82-32-84Z', C.yellow, 2).cut('M0-84H32Q46-82 46-62L42 4Q20 9 0 9Z', C.gold, 0).rect(-46, -30, 92, 14, C.cream, 0, 0)), 0, -64 * low - bob);
      s.put(s.face(api.me, 58), 0, -196 * low - bob - (jump ? 6 : 0), { turn: lean * 0.12 - off * 0.2 });
      if (off > 0) for (let i = 0; i < 3; i++) { const a = now * 7 + i * 2.09; s.put(star(), Math.cos(a) * 66, -262 * low + Math.sin(a) * 14, { size: 0.42 }); }
    }, { size: k, turn: lean * 0.1 + off * 0.2 * (through - 1 || 1) });
  };
  /** The computer, a paper robot that flies over the pavement (../rival.ts): as far in front as its score is. */
  const robot = (dt: number, g: number, list: Up[]) => {
    const foe = api.rival(); if (!foe) return; if (foe.mood !== botMood) { botMood = foe.mood; botAt = g; }
    const goes = besideAt(foe.lead, api.zones().how === 'tall'), X = besideX(camX); botZ = calm || Number.isNaN(botZ) ? goes : botZ + (goes - botZ) * Math.min(1, dt * 1.6);
    const t = g - botAt, glad = botMood === 'right' && !calm && t < 1.1 ? Math.sin((t / 1.1) * Math.PI) : 0, sad = botMood === 'missed' && !calm && t < 1.2 ? Math.sin((t / 1.2) * Math.PI) : 0, shut = botMood === 'missed' && t < 1.6, z = botZ, y = 0.5 + (calm ? 0 : Math.sin(g * 2.6) * 0.1) + glad * 0.5 - sad * 0.3;
    // In front of the trees it goes by, so it is always seen.
    list.push({ z: z + 2.99, draw: () => stand(s.piece('botshade', [-50, -12, 50, 12], (c) => { c.g.globalAlpha = 0.2; c.disc(0, 0, 44, C.ink, 0, 10); c.g.globalAlpha = 1; }), X, 0, z, { size: BESIDE_SIZE }) });
    list.push({ z: z + 3, draw: () => stand(s.piece('bot' + (shut ? 1 : 0), [-74, -170, 74, 34], (c) => {
      c.cut('M-14-4Q0 40 14-4Z', C.yellow, 1).rect(-62, -58, 18, 44, C.clay, 9, 1).rect(44, -58, 18, 44, C.clay, 9, 1).rect(-40, -66, 80, 66, C.off, 26, 2).rect(-22, -46, 44, 26, C.slate, 8, 1).disc(0, -33, 7, C.yellow, 0);
      c.rect(-4, -156, 8, 22, C.slate, 2, 1).disc(0, -156, 9, C.red, 1).rect(-50, -138, 100, 76, C.off, 24, 2).rect(-38, -124, 76, 48, C.slate, 16, 0);
      if (shut) c.rect(-26, -103, 18, 6, C.cream, 3, 0).rect(8, -103, 18, 6, C.cream, 3, 0); else c.disc(-17, -101, 8, C.cream, 0).disc(17, -101, 8, C.cream, 0);
    }), X, y, z, { size: BESIDE_SIZE, turn: sad * Math.sin(g * 22) * 0.1 + glad * 0.18 }) });
  };
  return {
    load: (i, from, mark) => {
      const p = play(); if (!p) return; now = seen = Math.max(from, api.now()?.g ?? from); old = null;
      if (ahead && ahead.i === i && Math.abs(ahead.from - from) < 0.06) { old = course; course = ahead; ahead = null; } else { ahead = null; course = build(i, from); }
      over = !!mark.r || !!api.now()?.ended; won = !!mark.r; overAt = over ? mark.t ?? now : 0; owed = null; told = false; asked = false; stars = 0; api.tally(0);
      const it = linesIn(api.game, api.seed)[i]; answers = gatesOf(api.game, it, keyOf(api.seed, i, from)); right = questionOf(it).right; hits();
      if (waits) { const to = waits; waits = null; send(to); }
    },
    change: (mark: MiniMark, before: MiniMark) => {
      if (over || (mark.t === before.t && !mark.r) || !course) return; over = true; won = !!mark.r; overAt = now; owed = null; told = true; stars = 0; api.tally(0); if (!calm) through = pose(now).lane;
      if (waits) { const to = waits; waits = null; send(to); } // a swipe made while the answer was on its way still counts
      if (won) { api.sound('word'); joy = 0; } else { api.sound('wrong'); if (answers[through]) hurt = 0; } hits();
      // The next run can already be seen coming.
      const p = play(), next = p && momentOf(api.game, p, now + 9); if (!calm && next && !next.ended) ahead = build(next.i, next.from);
    },
    steer: (m: MiniSteer | null) => { if (!m || !isSteer3(m.v)) return; const k = `${m.t}:${m.u}`; if (k === key3) return; key3 = k; now3 = m.v; steered = m.t; },
    press: (id) => { const l = Number(id.slice(1)) as Lane; if (calm) go(l); else send(l); },
    where: () => { const [X, Y] = see(camX, 0.9, 0); return { x: X / s.w, y: Y / s.h }; },
    move: (to) => { if (calm && to === 'up') go(pose(now).lane); else if (!calm || to === 'left' || to === 'right') send(to); },
    key: (k) => { const to = KEYS[k.toLowerCase()], l = Number(k) - 1; if (to) { if (calm && to === 'up') go(pose(now).lane); else send(to); return true; } if (l >= 0 && l < TRACKS) { if (calm) go(l as Lane); else send(l as Lane); return true; } return false; },
    tap: (x) => { const a = see(-WIDE, 0, 1)[0], b = see(WIDE, 0, 1)[0], l = clamp(Math.round(((x * s.w - a) / (b - a)) * 2), 0, 2) as Lane; if (calm) go(l); else send(l); },
    tick: (dt, g) => {
      now = g; hurt += dt; joy += dt; s.scene('country', country); const c = course; if (!c) { ground(); return; } const { leg, from } = c, at = pose(g);
      // What the runner met since the last picture, each at its own moment, so a slow device misses nothing.
      if (!calm && !over) {
        for (const x of c.things) if (x.hit < 0 && x.t > seen && x.t <= g && [-0.07, 0, 0.07].every((d) => { const q = pose(x.t + d); return q.lane === x.lane && hitsIt(x.kind, q); })) { x.hit = g; hurt = 0; stars = Math.max(0, stars - 3); api.tally(stars); api.sound('boom'); }
        for (const x of c.coins) if (x.got < 0 && x.t > seen && x.t <= g && takes(x.c, pose(x.t))) { x.got = g; stars++; api.tally(stars); api.sound('coin'); }
        if (g >= from + leg.gate && !owed && !told) owed = { at: g, lane: pose(from + leg.gate).lane }; if (owed && !told && (api.mine() || g - owed.at > LATE)) settle(owed.lane);
      }
      seen = g;
      // How fast the world goes by: slower for a moment after a knock, quicker after a right answer.
      const slow = hurt < 0.9 ? 1 - Math.sin((hurt / 0.9) * Math.PI) * 0.55 : 1, quick = joy < 1.3 ? 1 + Math.sin((joy / 1.3) * Math.PI) * 0.35 : 1, sofar = g - overAt, want = calm ? (over && sofar < 1 ? 11 : 0) : leg.v * slow * quick; speed += (want - speed) * Math.min(1, dt * 7); far += speed * dt; stride += (speed * dt) / 3.1;
      const lagging = hurt < 0.9 ? Math.sin((hurt / 0.9) * Math.PI) * 1.1 : 0, zAt = (t: number) => (t - g) * -leg.v - lagging, X = (at.x - 1) * WIDE; bodyY = at.jump === null && bodyY > at.y ? Math.max(at.y, bodyY - dt * 9) : at.y;
      const turn = now3 && !calm ? clamp((now3.l - at.x) * 1.2, -1, 1) : 0; lean += (turn - lean) * Math.min(1, dt * 14); camX += (X * 0.62 - camX) * Math.min(1, dt * 7);
      ground(); const list: Up[] = []; sides(list); robot(dt, g, list);
      for (const q of [old, c, ahead]) if (q) {
        const born = calm ? 1 : ease((g - q.born) / 0.45), at0 = (t: number) => (q === ahead ? (t - g) * -q.leg.v : zAt(t));
        for (const x of q.things) {
          const z = at0(x.t), lane = (x.lane - 1) * WIDE; if (x.hit >= 0) { const v = g - x.hit, side = x.lane === 1 ? (x.t % 2 > 1 ? 1 : -1) : x.lane - 1; if (v < 0.95) list.push({ z: 0.4, draw: () => stand(thing(x.kind), lane + side * v * 5, 5.5 * v - 8 * v * v, -v * 3, { turn: side * v * 3.4 }) }); continue; }
          // Once it has gone by it fades, so it never hides whoever runs.
          const gone = 1 - ease((z - 0.05) / 0.9); if (z > -SEE && gone > 0) list.push({ z, draw: () => stand(thing(x.kind), lane, 0, z, { size: Math.max(0.01, born), alpha: gone }) });
        }
        for (const x of q.coins) {
          const z = at0(x.t); if (z < -SEE || z > 4.6 || (x.got >= 0 && g - x.got >= 0.35)) continue; const v = x.got < 0 ? 0 : (g - x.got) / 0.35, spin = calm ? 1 : Math.cos(g * 3.2 + x.c.t * 2); list.push({ z: x.got < 0 ? z : 0.2, draw: () => stand(star(), (x.c.lane - 1) * WIDE, x.c.up + v * 1.6, x.got < 0 ? z : -0.2, { sx: Math.abs(spin) < 0.1 ? 0.1 : spin, size: born * 0.95 * (1 + v * 0.6 - v * v * 1.5) }) });
        }
      }
      // The gates, and the answers over them.
      const T0 = from + leg.gate, gz = calm ? -8.5 + (over ? Math.min(1.4, sofar) * 13 : 0) : zAt(T0), show = calm || g >= from + leg.ask - 0.1, was = asked; asked = !over && show;
      if (asked && !was) api.say(`${api.now() ? questionOf(linesIn(api.game, api.seed)[c.i]).ask : ''} ${answers.map((a, l) => (a ? `${['Left', 'Middle', 'Right'][l]}: ${a.w}.` : '')).join(' ')}`);
      if (gz > -SEE && gz < 4.6) [0, 1, 2].forEach((l) => { const mine = over && l === through && !!answers[l], opened = mine ? ease(sofar / (won ? 0.18 : 0.3)) : 0, sh = mine && !won && !calm && sofar < 0.6 ? Math.sin(sofar * 48) * 0.09 * (1 - sofar / 0.6) : 0; list.push({ z: gz, draw: () => gate(l, gz, (l - 1) * WIDE + sh, opened, !answers[l]) }); });
      if (speed > 5 && !calm && at.jump === null && Math.floor(stride * (at.low ? 8 : 2)) !== step) { step = Math.floor(stride * (at.low ? 8 : 2)); dust.push({ t: g, x: X + (step % 2 ? 0.16 : -0.16), far }); } dust = dust.filter((p) => g - p.t < 0.5).slice(-14);
      for (const p of dust) { const k = (g - p.t) / 0.5; list.push({ z: 0.1, draw: () => stand(s.piece('dust', [-20, -20, 20, 20], (q) => q.disc(0, 0, 18, C.cream, 1)), p.x, 0.12 + k * 0.24, 0.25 + (far - p.far) * 0.3, { size: 0.15 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.8 }) }); }
      list.push({ z: 0, draw: () => runner(at, X) }); list.sort((a, b) => a.z - b.z).forEach((q) => q.draw());
      here = at.lane;
      const row = api.zones().field, most = Math.min(56, ...answers.filter((a) => a && !a.p).map((a) => s.fit(a!.w, SIZE[0] * 110 * 0.82, SIZE[1] * 110 * 0.82, { most: 56, lines: 2 }).size));
      boards = answers.map((a, l) => {
        const good = a?.w === right, come = over || calm ? 1 : ease((g - (from + leg.ask - 0.1)) / 0.5), k = over || calm ? 0 : ease((g - (T0 - LAND)) / (LAND - 0.25)), sway = calm ? 0 : Math.sin(g * 1.7 + l * 2) * 0.05;
        const [gx, gy, gm] = see((l - 1) * WIDE, TOP, gz + 0.12), hx = (row.x + row.w * (over ? 0.5 : (l + 0.5) / 3)) * s.w, hy = (row.y + row.h * 0.54) * s.h - (1 - come) * 420 + sway * 40, big = Math.min((row.w * s.w * 0.31) / SIZE[0], (row.h * s.h) / SIZE[1] / 1.02) * (over ? 1.1 + Math.sin(Math.min(1, sofar / 0.35) * Math.PI) * 0.15 : 1), x = hx + (gx - hx) * k, y = hy + (gy - hy) * k, size = big + (gm - big) * k;
        if (a && (over ? good && g < overAt + 2.6 : show)) {
          const w = SIZE[0] * 110, h = SIZE[1] * 110, lit = !over && l === here && !calm, how = over ? 'right' : 'plain';
          s.at(x, y, () => { if (k < 0.98) s.put(s.piece('float' + l, [-46, -132, 46, 6], (q) => { q.strip('M0 4Q5-14 0-36', C.cream, 4, 1).disc(0, -84, 38, LANES[l][0], 2, 46).inside((z) => z.ellipse(0, -84, 38, 46, 0, 0, 6.2832), () => { q.g.globalAlpha = 0.6; q.rect(0, -140, 60, 120, LANES[l][1], 0, 0); q.g.globalAlpha = 1; }).poly([[-8, -32], [8, -32], [0, -44]], LANES[l][1], 1); }), 0, -h * 0.48, { alpha: 1 - k }); s.put(s.label(a.w, w, h, { how, most, lines: 2, sh: 2, r: 9, fill: lit ? '#fbdf9b' : C.cream, pic: pics(a.p) }), 0, 0); s.put(s.piece('tab' + l, [-w / 2, -8, w / 2, 8], (q) => q.rect(-w / 2 + 8, -6, w - 16, 9, LANES[l][0], 4, 0)), 0, h / 2 - 7); }, { size: size / 110, turn: calm ? 0 : Math.sin(g * 1.3 + l) * 0.012 * (1 - k) });
        }
        return { x, y, s: size };
      });
      { const [x0, y0] = see(X - 0.55, 2, 0), [x1, y1] = see(X + 0.55, 0, 0); runs.row = row; runs.at = { x: x0 / s.w, y: y0 / s.h, w: (x1 - x0) / s.w, h: (y1 - y0) / s.h }; }
      if (asked || was) hits();
      if (over && won) { const [x, y] = see((through - 1) * WIDE, 1.6, -1.5); s.bits(x, y, sofar, { n: 34, r: 330 }); }
    },
  };
}
