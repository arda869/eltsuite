import * as T from 'three';
import { runs } from '../phone/spot';
import { BESIDE_SIZE, besideAt, besideX, gatesOf, hitsIt, isSteer3, keyOf, legOf, linesIn, poseAt, questionOf, steer3, takes, TRACKS, type Coin, type Lane, type Leg, type Pose, type Steer3, type Thing3 } from '../dashRules';
import { momentOf, type MiniMark, type MiniSteer } from '../rules';
import type { Mood } from '../rival';
import type { World } from '../world';
import { ease } from './kit';
import type { Bot } from './rivalBot';
import type { Stage } from './stage';

// Track dash. A runner seen from behind, on three tracks. Things to jump, slide under or go round come first; then the
// question, with an answer hanging in the air over each track, large enough to read from the start, and the gates they
// belong to coming nearer. How it is dressed is a file for each look (trackYoung.ts, trackAdult.ts).

export type Runner = {
  g: T.Group;
  /** stride: how far its legs are round, in turns. lean: to one side. hurt, joy: seconds since it ran into something, or got one right. */
  pose: (p: { stride: number; pace: number; y: number; jump: number | null; low: number; lean: number; hurt: number; joy: number; now: number }) => void;
};
export type Gate = { g: T.Group; /** 0 shut, 1 open. */ open: (k: number, right: boolean) => void; /** Nobody can go through. */ shut: (on: boolean) => void };
export type Board = { g: T.Group; say: (t: { w: string; p?: string } | null, /** One size for the three. */ most?: number) => void; look: (how: '' | 'here' | 'right') => void; tick: (now: number) => void };
export type Dress = {
  runner: Runner; gate: (l: Lane) => Gate; board: (l: Lane) => Board; /** Its size, one unit being a metre at the gates. */ size: [number, number]; top: number;
  thing: (kind: Exclude<Thing3, ''>, n: number) => T.Object3D; coin: () => T.Object3D;
  /** A stretch of the way, `long` metres of it from 0 towards -z, and how many there are before they come round again. */
  long: number; stretches: T.Object3D[];
  /** The computer they run against, made when there is one. */ bot: () => Bot; puff: T.Material; /** What passes more slowly, further away. far: metres run. */ tick?: (dt: number, far: number, now: number) => void;
};
export const WIDE = 2.15;
const KEYS: Record<string, 'left' | 'right' | 'up' | 'down' | undefined> = { a: 'left', d: 'right', w: 'up', s: 'down' };
const LATE = 1.4, SEE = 66, HOVER = { z: -2 }, LAND = 1.5;
type Item = { o: T.Object3D; kind: Exclude<Thing3, ''>; lane: Lane; t: number; from: number; hit: number };
type Star = { o: T.Object3D; c: Coin; t: number; got: number; from: number };
type Course = { i: number; from: number; leg: Leg; things: Item[]; coins: Star[]; born: number };

export function trackWorld(stage: Stage, dress: Dress): World {
  const { scene, kit, api } = stage, calm = api.calm, cam = stage.cam;
  cam.fov = 45;
  dress.stretches.forEach((s, n) => { s.position.z = -n * dress.long; scene.add(s); });
  scene.add(dress.runner.g);
  const gates = ([0, 1, 2] as Lane[]).map((l) => { const g = dress.gate(l); g.g.position.x = (l - 1) * WIDE; g.g.visible = false; scene.add(g.g); return g; });
  const boards = ([0, 1, 2] as Lane[]).map((l) => { const b = dress.board(l); b.g.visible = false; scene.add(b.g); return b; });
  const confetti = kit.confetti(calm ? 0 : 40); scene.add(confetti);
  // Things and stars are kept and used again.
  const spare: Record<string, T.Object3D[]> = { low: [], high: [], block: [], coin: [] }; let made = 0;
  const take = (k: Exclude<Thing3, ''> | 'coin') => { const o = spare[k].pop() ?? (k === 'coin' ? dress.coin() : dress.thing(k, made++)); o.visible = true; o.scale.setScalar(1); o.rotation.set(0, 0, 0); scene.add(o); return o; };
  const give = (c: Course | null) => { c?.things.forEach((x) => { x.o.visible = false; spare[x.kind].push(x.o); }); c?.coins.forEach((x) => { x.o.visible = false; spare.coin.push(x.o); }); };
  // Made now, so that nothing has to be made while it runs.
  if (!calm) for (const [k, n] of [['low', 5], ['high', 5], ['block', 5], ['coin', 24]] as const) { const all = Array.from({ length: n }, () => take(k)); all.forEach((o) => { o.visible = false; spare[k].push(o); }); }
  const puffs = calm ? [] : Array.from({ length: 14 }, () => { const o = new T.Mesh(kit.ball, dress.puff); o.visible = false; scene.add(o); return { o, age: 9, x: 0 }; }); let nextPuff = 0;

  let now = 0, seen = 0, now3: Steer3 | null = null, steered = 0, key3 = '', course: Course | null = null, ahead: Course | null = null, old: Course | null = null;
  let answers: ({ w: string; p?: string } | null)[] = [], right = '', over = false, won = false, overAt = 0, owed: { at: number; lane: Lane } | null = null, waits: Parameters<typeof steer3>[3] | null = null, told = false, asked = false;
  let far = 0, speed = 0, stride = 0, stars = 0, hurt = 9, joy = 9, camX = 0, lean = 0, bodyY = 0, through: Lane = 1, step = 0, here = -1;
  let bot: Bot | null = null, botZ = 0, botMood: Mood = 'ready', botAt = 0, botCame = 0;

  const play = () => api.now()?.play ?? null;
  const build = (i: number, from: number): Course | null => {
    const p = play(); if (!p) return null;
    const it = linesIn(api.game, api.seed)[i], leg = legOf(api.game, p, it, i, from); if (calm) return { i, from, leg: { ...leg, ask: 0, rows: [], coins: [] }, things: [], coins: [], born: now };
    return {
      i, from, leg, born: now,
      things: leg.rows.flatMap((r) => r.on.flatMap((kind, l) => (kind ? [{ o: take(kind), kind, lane: l as Lane, t: from + r.t, from, hit: -1 }] : []))),
      coins: leg.coins.map((c) => ({ o: take('coin'), c, t: from + c.t, got: -1, from })),
    };
  };
  const pose = (t: number): Pose => poseAt(now3, steered, t);
  const lay = () => dress.stretches.forEach((s, n) => { const whole = dress.long * dress.stretches.length; let z = (far - n * dress.long) % whole; if (z > dress.long + 16) z -= whole; if (z < dress.long + 16 - whole) z += whole; s.position.z = z; });
  // Before the first question, and behind the result of a game that was over when it was opened: the way as it is at the start.
  lay(); cam.position.set(0, 3.75, 7.3); cam.lookAt(0, 2.0, -6); cam.updateMatrixWorld(); dress.runner.pose({ stride: 0, pace: 0, y: 0, jump: null, low: 0, lean: 0, hurt: 9, joy: 9, now: 0 });
  const send = (to: Parameters<typeof steer3>[3]) => {
    if (owed) { waits = to; return; }
    const v = steer3(now3, steered, api.now()?.g ?? now, to); if (!v) return;
    api.sound(to === 'up' ? 'hop' : 'tap'); api.steer(v);
  };
  const hits = () => {
    if (over || !asked) { api.hits([]); return; }
    api.hits(boards.flatMap((b, l) => {
      const a = answers[l]; if (!a) return [];
      const s = b.g.scale.x, [w, h] = dress.size, p = stage.place(new T.Vector3(b.g.position.x - (w * s) / 2, b.g.position.y + (h * s) / 2, b.g.position.z)), q = stage.place(new T.Vector3(b.g.position.x + (w * s) / 2, b.g.position.y - (h * s) / 2, b.g.position.z));
      return [{ id: 'l' + l, label: a.w, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, w: q.x - p.x, h: Math.max(0.12, q.y - p.y), key: String(l + 1), body: b.g }];
    }));
  };
  const settle = (l: Lane) => { told = true; through = l; api.reply(`g:${l}:${stars}`); };
  /** With nothing moving by itself: it goes to that track, and through. */
  const go = (l: Lane) => { if (over || told || !answers[l]) return; const v = steer3(now3, steered, api.now()?.g ?? now, l); if (v) api.steer(v); settle(l); };

  return {
    load: (i, from, mark) => {
      const p = play(); if (!p) return;
      now = seen = Math.max(from, api.now()?.g ?? from);
      give(old); old = null;
      if (ahead && ahead.i === i && Math.abs(ahead.from - from) < 0.06) { old = course; course = ahead; ahead = null; } else { give(ahead); ahead = null; give(course); course = build(i, from); }
      over = !!mark.r || !!api.now()?.ended; won = !!mark.r; overAt = over ? mark.t ?? now : 0; owed = null; told = false; asked = false; stars = 0; api.tally(0); here = -1;
      const it = linesIn(api.game, api.seed)[i]; answers = gatesOf(api.game, it, keyOf(api.seed, i, from)); right = questionOf(it).right;
      const most = stage.kit.oneSize(answers.map((a) => a?.w ?? ''), dress.size[0] / dress.size[1]);
      boards.forEach((b, l) => { b.say(answers[l], most); b.look(''); b.g.visible = false; });
      gates.forEach((g, l) => { g.open(0, false); g.shut(!answers[l]); g.g.visible = false; });
      hits();
      if (waits) { const to = waits; waits = null; send(to); }
    },
    change: (mark: MiniMark, before: MiniMark) => {
      if (over || (mark.t === before.t && !mark.r) || !course) return;
      over = true; won = !!mark.r; overAt = now; owed = null; told = true; stars = 0; api.tally(0);
      if (!calm) through = pose(now).lane;
      // A swipe made while the answer was on its way still counts.
      if (waits) { const to = waits; waits = null; send(to); }
      if (won) { api.sound('word'); joy = 0; confetti.at((through - 1) * WIDE, 1.6, -1.5, 1.1); } else { api.sound('wrong'); if (answers[through]) hurt = 0; }
      boards.forEach((b, l) => b.look(answers[l]?.w === right ? 'right' : ''));
      hits();
      // The next run can already be seen coming.
      const p = play(), next = p && momentOf(api.game, p, now + 9);
      if (!calm && next && !next.ended) { give(ahead); ahead = build(next.i, next.from); }
    },
    steer: (m: MiniSteer | null) => {
      if (!m || !isSteer3(m.v)) return;
      const k = `${m.t}:${m.u}`; if (k === key3) return;
      key3 = k; now3 = m.v; steered = m.t;
    },
    press: (id) => { const l = Number(id.slice(1)) as Lane; if (calm) go(l); else send(l); },
    where: () => stage.place(dress.runner.g.position.clone().setY(0.9)),
    move: (to) => { if (calm && to === 'up') go(pose(now).lane); else if (!calm || to === 'left' || to === 'right') send(to); },
    key: (k) => { const to = KEYS[k.toLowerCase()]; const l = Number(k) - 1; if (to) { if (calm && to === 'up') go(pose(now).lane); else send(to); return true; } if (l >= 0 && l < TRACKS) { if (calm) go(l as Lane); else send(l as Lane); return true; } return false; },
    tap: (x) => { const p = stage.point(x, 0.7, { y: 0 }), l = Math.max(0, Math.min(2, Math.round(p.x / WIDE) + 1)) as Lane; if (calm) go(l); else send(l); },
    tick: (dt, g) => {
      now = g; hurt += dt; joy += dt;
      const c = course; if (!c) return;
      const { leg, from } = c, at = pose(g);
      // What the runner met since the last picture, each at its own moment, so a slow device misses nothing.
      if (!calm && !over) {
        for (const x of c.things) if (x.hit < 0 && x.t > seen && x.t <= g && [-0.07, 0, 0.07].every((d) => { const q = pose(x.t + d); return q.lane === x.lane && hitsIt(x.kind, q); })) {
          x.hit = g; hurt = 0; stars = Math.max(0, stars - 3); api.tally(stars); api.sound('boom');
        }
        for (const x of c.coins) if (x.got < 0 && x.t > seen && x.t <= g && takes(x.c, pose(x.t))) { x.got = g; stars++; api.tally(stars); api.sound('coin'); }
        if (g >= from + leg.gate && !owed && !told) owed = { at: g, lane: pose(from + leg.gate).lane };
        if (owed && !told && (api.mine() || g - owed.at > LATE)) settle(owed.lane);
      }
      seen = g;
      // How fast the world goes by: slower for a moment after a knock, quicker after a right answer.
      const slow = hurt < 0.9 ? 1 - Math.sin((hurt / 0.9) * Math.PI) * 0.55 : 1, quick = joy < 1.3 ? 1 + Math.sin((joy / 1.3) * Math.PI) * 0.35 : 1, sofar = g - overAt;
      const want = calm ? (over && sofar < 1 ? 11 : 0) : leg.v * slow * quick; speed += (want - speed) * Math.min(1, dt * 7); far += speed * dt; stride += (speed * dt) / 3.1;
      const lagging = hurt < 0.9 ? Math.sin((hurt / 0.9) * Math.PI) * 1.1 : 0, zAt = (t: number) => (t - g) * -leg.v - lagging;
      lay();
      dress.tick?.(dt, far, g);
      // The runner.
      const X = (at.x - 1) * WIDE; bodyY = at.jump === null && bodyY > at.y ? Math.max(at.y, bodyY - dt * 9) : at.y;
      const turn = now3 && !calm ? Math.max(-1, Math.min(1, ((now3.l - at.x) * 1.2))) : 0; lean += (turn - lean) * Math.min(1, dt * 14);
      dress.runner.g.position.set(X, 0, 0);
      dress.runner.pose({ stride, pace: Math.min(1, speed / 9), y: bodyY, jump: at.jump, low: at.low, lean, hurt: calm ? 9 : hurt, joy: calm ? 9 : joy, now: g });
      camX += (X * 0.62 - camX) * Math.min(1, dt * 7);
      const bob = calm ? 0 : Math.sin(stride * Math.PI * 4) * 0.025 * Math.min(1, speed / 9);
      cam.position.set(camX, 3.75 + bob + bodyY * 0.12, 7.3); cam.lookAt(camX * 0.86, 2.0, -6); cam.rotateZ(calm ? 0 : -lean * 0.035); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      // The computer flies beside the way, as far in front as its score is.
      const foe = api.rival(), tall = api.zones().how === 'tall';
      if (foe && !bot) { bot = dress.bot(); bot.g.scale.setScalar(BESIDE_SIZE); scene.add(bot.g); botZ = besideAt(foe.lead, tall); botCame = g; }
      if (bot) {
        bot.g.visible = !!foe; if (foe) { if (foe.mood !== botMood) { botMood = foe.mood; botAt = g; } const goes = besideAt(foe.lead, tall); botZ = calm ? goes : botZ + (goes - botZ) * Math.min(1, dt * 1.6); }
        const glad = botMood === 'right' && !calm && g - botAt < 1.1 ? Math.sin(((g - botAt) / 1.1) * Math.PI) * 0.5 : 0, drop = botMood === 'missed' && !calm && g - botAt < 1.2 ? Math.sin(((g - botAt) / 1.2) * Math.PI) * 0.45 : 0;
        bot.g.position.set(besideX(camX), 0.72 + (calm ? 0 : Math.sin(g * 2.6) * 0.1) + glad - drop, botZ + (calm ? 0 : (1 - ease((g - botCame) / 0.9)) * 9)); bot.pose({ mood: botMood, since: g - botAt, now: g, pace: Math.min(1, speed / 9), calm });
      }
      // What lies on the tracks.
      for (const q of [old, c, ahead]) {
        if (!q) continue;
        const born = calm ? 1 : ease((g - q.born) / 0.45);
        for (const x of q.things) {
          const z = q === c || q === old ? zAt(x.t) : (x.t - g) * -q.leg.v; x.o.visible = z > -SEE && z < 10; if (!x.o.visible) continue;
          x.o.position.set((x.lane - 1) * WIDE, (born - 1) * 2.6, z);
          // Knocked away.
          if (x.hit >= 0) { const s = g - x.hit, side = x.lane === 1 ? (x.t % 2 > 1 ? 1 : -1) : x.lane - 1; x.o.position.x += side * s * 5; x.o.position.y = 5.5 * s - 8 * s * s; x.o.position.z = -s * 3; x.o.rotation.set(-s * 3, s * 2, -side * s * 3.4); x.o.visible = s < 0.95; }
        }
        for (const x of q.coins) {
          const z = q === c || q === old ? zAt(x.t) : (x.t - g) * -q.leg.v; x.o.visible = z > -SEE && z < 10 && (x.got < 0 || g - x.got < 0.35); if (!x.o.visible) continue;
          const s = x.got < 0 ? 0 : (g - x.got) / 0.35; x.o.position.set((x.c.lane - 1) * WIDE, x.c.up + (born - 1) * 2 + s * 1.6, x.got < 0 ? z : -0.2); x.o.rotation.y = g * 3.2 + x.c.t * 2; x.o.scale.setScalar(1 + s * 0.6 - s * s * 1.5);
        }
      }
      // The gates, and the answers over them.
      const T0 = from + leg.gate, gz = calm ? -8.5 + (over ? Math.min(1.4, sofar) * 13 : 0) : zAt(T0), show = calm || g >= from + leg.ask - 0.1;
      const was = asked; asked = !over && show;
      if (asked && !was) { api.say(`${api.now() ? questionOf(linesIn(api.game, api.seed)[c.i]).ask : ''} ${answers.map((a, l) => (a ? `${['Left', 'Middle', 'Right'][l]}: ${a.w}.` : '')).join(' ')}`); }
      const opened = over ? sofar : 0;
      gates.forEach((q, l) => {
        q.g.visible = gz > -SEE && gz < 9; q.g.position.z = gz;
        const mine = over && l === through && !!answers[l]; q.open(mine ? ease(opened / (won ? 0.18 : 0.3)) : 0, won); q.g.position.x = (l - 1) * WIDE + (mine && !won && !calm && opened < 0.6 ? Math.sin(opened * 48) * 0.09 * (1 - opened / 0.6) : 0);
      });
      // They hang in the row under the question (`WorldApi.zones`) until they come down to their gates.
      const lane = at.lane, row = api.zones().field;
      if (asked && lane !== here) { here = lane; boards.forEach((b, l) => b.look(l === lane ? 'here' : '')); }
      boards.forEach((b, l) => {
        const a = answers[l], good = a?.w === right; b.g.visible = !!a && (over ? good && g < overAt + 2.6 : show); if (!b.g.visible) return;
        const come = over || calm ? 1 : ease((g - (from + leg.ask - 0.1)) / 0.5), k = over ? 0 : calm ? 0 : ease((g - (T0 - LAND)) / (LAND - 0.25)), sway = calm ? 0 : Math.sin(g * 1.7 + l * 2) * 0.07;
        const u = row.x + row.w * (over ? 0.5 : (l + 0.5) / 3), mid = stage.point(u, row.y + row.h * 0.54, { z: HOVER.z }), to = stage.point(u + row.w * 0.155, row.y + row.h * 0.04, { z: HOVER.z });
        const x0 = mid.x, y0 = mid.y + (1 - come) * 6 + sway * 0.4, big = Math.min((to.x - mid.x) / 1.08, (to.y - mid.y) / 0.54) * (over ? 1.15 + Math.sin(Math.min(1, sofar / 0.35) * Math.PI) * 0.15 : 1);
        b.g.position.set(x0 + ((l - 1) * WIDE - x0) * k, y0 + (dress.top - y0) * k, HOVER.z + (gz + 0.12 - HOVER.z) * k); b.g.scale.setScalar(big + (1 - big) * k); b.g.rotation.z = calm ? 0 : Math.sin(g * 1.3 + l) * 0.012 * (1 - k); b.tick(g);
      });
      { const p = stage.place(new T.Vector3(X - 0.55, 2, 0)), q = stage.place(new T.Vector3(X + 0.55, 0, 0)); runs.row = row; runs.at = { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }; }
      if (asked) hits(); else if (was) hits();
      // Dust at its feet.
      if (puffs.length && speed > 5 && at.jump === null && Math.floor(stride * (at.low ? 8 : 2)) !== step) { step = Math.floor(stride * (at.low ? 8 : 2)); const p = puffs[nextPuff++ % puffs.length]; p.age = 0; p.x = X + (step % 2 ? 0.16 : -0.16); }
      puffs.forEach((p) => { p.age += dt; const k = p.age / 0.5; p.o.visible = k < 1; if (k < 1) { p.o.position.set(p.x, 0.08 + k * 0.22, 0.25 + p.age * speed * 0.22); p.o.scale.setScalar(0.02 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.12); } });
      confetti.tick(dt);
    },
  };
}
