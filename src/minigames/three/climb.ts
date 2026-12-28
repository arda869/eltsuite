import * as T from 'three';
import { full } from '../prizeRules';
import { ACROSS, STRIP, type PrizeShape } from '../prizePlan';
import { climber, landed } from '../prizeScene';
import type { World } from '../world';
import { lamp, spot, wet } from './adult';
import { glassy, metal, turned } from './classic';
import { COLOURS, group, mesh, type Kit } from './kit';
import { cup, shine, text } from './prize';
import type { Stage } from './stage';

// Top prize seen from the side: ten steps that somebody climbs to a cup. They are a low strip along the floor while there is something to read,
// and the whole scene after a right answer (prizePlan.ts).

/** The ground under the steps, where the strip ends. */
const Y0 = -1.9, FACE = 0.7, HALF = ACROSS / 2;
/** The middle of a step, and how wide it is. The last one is wider, for the longest number. */
const placed = (steps: number) => { const wide = (ACROSS - 0.95 - 1.15) / (steps - 1); return Array.from({ length: steps }, (_, i) => (i < steps - 1 ? { x: -HALF + 0.95 + (i + 0.5) * wide, w: wide } : { x: HALF - 0.575, w: 1.15 })); };
type Pose = { p: T.Vector3; q: T.Quaternion };

function climb(stage: Stage) {
  const c = climber(stage.api), at = placed(c.steps); let seen: Pick<PrizeShape, 'open' | 'how'> & { few: boolean } = { open: true, how: 'wide', few: false }, o = 1, rise = 0.4, ready = false; const poses = new Map<string, Pose>();
  const pose = (key: string, a: [number, number], b: [number, number], box: { left: number; right: number; top: number; bottom: number }, tip = 0.12): Pose => {
    const had = poses.get(key); if (had) return had; stage.frame([[a[0], a[1], FACE], [b[0], b[1], FACE]], [0, tip, 1], box); const made = { p: stage.cam.position.clone(), q: stage.cam.quaternion.clone() }; poses.set(key, made); return made;
  };
  const LOW = 0.05, top = (i: number) => Y0 + 0.42 + (i + 1) * rise;
  /** Where somebody stands who is on this step: -1 is the ground. */
  const stand = (on: number): [number, number] => { const spotOf = (i: number): [number, number] => (i < 0 ? [-HALF + 0.46, Y0 + 0.3] : [at[Math.min(c.steps - 1, i)].x - (i === c.steps - 1 ? 0.24 : 0), top(i)]); const a = Math.floor(on), t = on - a; if (t < 0.002) return spotOf(a); const p = spotOf(a), q = spotOf(a + 1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + (c.v.falling ? 0 : Math.sin(t * Math.PI) * (0.25 + rise))]; };
  const view = (dt: number) => {
    const to = seen.open ? 1 : 0; o = !ready || !dt || stage.api.calm ? to : Math.abs(to - o) < 0.002 ? to : o + (to - o) * (1 - Math.exp(-dt * 7)); ready = true; rise = LOW + (0.4 - LOW) * o;
    const tall = seen.how === 'tall', [x, y] = stand(Math.max(-1, c.v.on)), k = 0.5 * STRIP * (4 / 3);
    const shut = pose('strip', [-HALF, Y0], [HALF, Y0 + ACROSS * STRIP], { left: 0, right: 1, top: 0.5 - k, bottom: 0.5 + k }, 0.1);
    const whole = tall ? pose('near', [-1.7, -2.2], [2.5, 2.4], { left: 0.2, right: 0.8, top: 0.24, bottom: 0.84 }, 0.16) : pose('whole', [-HALF - 0.1, Y0 - 0.35], [HALF + 0.1, Y0 + 0.42 + c.steps * 0.4 + 1.5], { left: 0.05, right: 0.95, top: 0.27, bottom: 0.93 }, 0.12);
    const end = whole.p.clone(); if (tall) end.add(new T.Vector3(x, y, 0));
    stage.cam.position.lerpVectors(shut.p, end, o); stage.cam.quaternion.slerpQuaternions(shut.q, whole.q, o); stage.cam.updateMatrixWorld();
  };
  return { ...c, at, top, stand, view, seen: () => seen, o: () => o, resize: (r: unknown) => { const s = r as PrizeShape; if (s.spots) seen = { open: s.open, how: s.how, few: s.spots.few }; } };
}
/** The name of the next prize over its step, where the steps are too narrow for their own. */
function tag(kit: Kit, look: { wood: string; edge: string; ink: string }) { const s = kit.sign({ w: 2.1, h: 0.62, ...look }); let was = ''; return Object.assign(s, { tell: (t: string) => { if (t !== was) { was = t; s.say(t); } } }); }

/** Young learner: a row of toy blocks goes up to a golden cup, and the cat walks along them. A rainbow comes when the scene opens. */
export function youngClimb(stage: Stage): World {
  const { scene, kit, api } = stage, c = climb(stage), { v, steps, prizes, safe, at } = c;
  scene.add(kit.sky('#2f8fe6', '#a9e0ff', '#e8f6ff', { dir: [-0.6, 0.5, -0.7], color: '#fff3cc', power: 0.6 })); scene.fog = new T.Fog('#cfeefb', 40, 100);
  stage.light('#fff0cc', 3, [-6, 11, 9], '#d5eeff', '#a5b8d8', 1.1, 12);
  ['#ff6f7d', '#ffa14a', '#ffd93e', '#5ccf8a', '#4aa8f0', '#a07cf0'].forEach((h, k) => { const r = mesh(kit.keep(new T.TorusGeometry(8.3 - k * 0.42, 0.22, 14, 120)), kit.mat(h, { rough: 0.8, coat: 0, glow: h, glowBy: 0.25 }), 0.4, -4.1, -6); r.castShadow = false; scene.add(r); });
  const blocks = at.map(({ x, w }, i) => {
    const g = group(mesh(kit.box(w - 0.035, 9, 1.4, 0.11), kit.toy(COLOURS[i % 7]), 0, -4.5, 0)), pw = w - 0.1, plate = mesh(kit.box(pw, 0.33, 0.08, 0.05), kit.mat('#fff6e2', { rough: 0.8 }), 0, -0.25, FACE), on = mesh(kit.box(pw + 0.03, 0.37, 0.12, 0.05), kit.toy('#ffd23e', { glow: '#ffb000', glowBy: 0.35 }), 0, -0.25, FACE);
    const n = text(kit, full(prizes[i]), 3.1, '#3a2140', Math.min(pw * 1.06, 1.45), 0, -0.25, FACE + 0.068); g.add(plate, on, n); g.position.x = x; scene.add(g);
    if (safe.includes(i)) { const s = kit.star(0.17); s.position.set(w * 0.3, 0.17, -0.42); g.add(s); }
    return { g, plate, on, n };
  });
  const ground = mesh(kit.box(6, 9, 1.4, 0.11), kit.toy('#7ccf6b'), -HALF + 0.93 - 3, Y0 + 0.3 - 4.5, 0); scene.add(ground);
  const prize = cup(kit, shine(kit, '#ffc22e', 0.28), kit.toy('#7a4bd6')); scene.add(prize);
  const cm = kit.cloudMat('#ffffff', 0.25); for (const [x, y, z, w] of [[-7, 4, -9, 2.1], [6.6, 4.8, -10, 2], [-8.5, 0.6, -7, 2.4], [9.5, 1.4, -8, 2.6], [-2.4, -0.5, -9, 1.7], [3.4, -0.35, -10, 1.5]]) { const k = kit.cloud(cm, w); k.position.set(x, y, z); scene.add(k); }
  const feet = new T.Group(); for (let i = 0; i < 13; i++) { const k = kit.cloud(cm, 1.7); k.position.set(-12 + i * 2, (i % 2) * 0.18, 1.35 + (i % 3) * 0.2); feet.add(k); } const under = mesh(kit.box(80, 30, 0.2, 0.05), kit.mat('#f6fafe', { rough: 1, coat: 0, glow: '#e4eef8', glowBy: 0.55 }), 0, -14.92, 1.5); under.castShadow = under.receiveShadow = false; feet.add(under); scene.add(feet);
  const hero = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f9bff' }); scene.add(hero); const next = tag(kit, { wood: '#fff6e2', edge: '#ffb01f', ink: '#3a2140' }); scene.add(next);
  const fun = kit.confetti(60); scene.add(fun);
  return { ...c.world, resize: c.resize, tick: (dt, now) => {
    if (!c.tick(dt)) return; c.view(dt); const [x, y] = c.stand(v.on), o = c.o(), few = c.seen().few && !c.seen().open, big = 0.52 + 0.16 * o;
    feet.position.y = Y0 - 0.45 - (1 - o) * 1.2; blocks.forEach((b, i) => { b.g.position.y = c.top(i); const lit = i === v.at && i >= v.done; b.on.visible = lit; b.plate.visible = !few && !lit; b.n.visible = !few || lit; if (few) b.on.visible = b.n.visible = false; });
    const rest = api.calm || v.falling || v.held || v.out || v.land < 0.3 ? 0 : Math.abs(Math.sin(now * 2.4)) * 0.04, k = landed(v.land); hero.position.set(x, y + rest, 0.1); hero.rotation.set(0, 0.3, v.falling ? 0.3 : 0); hero.scale.set(big * (1 + k), big * (1 - k), big * (1 + k));
    hero.arms(v.out ? 'down' : v.held ? 'hold' : v.won < 1.6 ? 'up' : 'cheer'); hero.look(0.5, v.out ? -1 : 0.6); hero.blink(v.out ? 0.5 : 1);
    const last = at[steps - 1], size = 0.36 + 0.36 * o; prize.scale.setScalar(size); prize.position.set(last.x + 0.24 * (v.to === steps - 1 ? 1 : 0.4), c.top(steps - 1) + 0.26 * size, -0.1); prize.rotation.y = api.calm ? 0.2 : Math.sin(now * 0.8) * 0.35;
    next.visible = few && v.at >= v.done && o < 0.5; if (next.visible) { next.tell(full(prizes[v.at])); next.position.set(v.at === steps - 1 ? at[v.at].x - 2.9 : Math.min(at[v.at].x + 0.62, HALF - 1.2), c.top(v.at) + 0.5, 0.5); }
    if (v.just) fun.at(...c.stand(v.to), 1.2, 0.8); fun.tick(dt);
  } };
}

/** Adult: a theatre. Steps of dark lacquer with brass edges go up in front of the fan, and a brass piece climbs them in its own light. */
export function adultClimb(stage: Stage): World {
  const { scene, kit, api } = stage, c = climb(stage), { v, steps: count, prizes, safe, at } = c;
  scene.background = new T.Color('#0c1a1b'); stage.light('#ffe2bd', 0.9, [-5, 10, 9], '#a9c6c8', '#3a241c', 0.95, 13);
  const brass = metal(kit, '#dca650', 0.28, 6, 0.16), black = kit.mat('#17161c', { rough: 0.3, coat: 1 });
  const wall = new T.Group(); wall.add(mesh(kit.box(60, 34, 0.3, 0.02), kit.mat('#164a4a', { rough: 0.95, coat: 0 }), 0, 6, -4.4));
  for (let i = -9; i <= 9; i++) { const a = i * 0.165, r = mesh(kit.box(0.06, 16, 0.08, 0.02), brass, Math.sin(a) * 9, Y0 - 1.6 + Math.cos(a) * 9, -4.2); r.rotation.z = -a; wall.add(r); }
  scene.add(kit.bake(wall));
  const cloth = kit.mat('#7c1526', { rough: 0.95, coat: 0, sheen: '#ff8a86' }), drape = new T.Group(); for (const s of [-1, 1]) for (let i = 0; i < 16; i++) drape.add(mesh(kit.cyl(0.3, 0.34, 20, 18), cloth, s * (6.05 + i * 0.4), 6, -2 + (i % 2) * 0.2 + i * 0.05)); scene.add(kit.bake(drape));
  wet(stage, 50, 30, Y0 - 0.02, 0, '#10201f', 0.35);
  const blocks = at.map(({ x, w }, i) => {
    const m = kit.keep(new T.MeshPhysicalMaterial({ color: '#1a4643', roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4, emissive: '#ffb04a', emissiveIntensity: 0 })), g = group(mesh(kit.box(w - 0.02, 9, 1.4, 0.02), m, 0, -4.5, 0), mesh(kit.box(w + 0.01, 0.05, 1.5, 0.015), brass, 0, 0, 0), mesh(kit.box(0.022, 9, 0.03, 0.008), brass, -w / 2, -4.5, FACE));
    const n = text(kit, full(prizes[i]), 3.1, '#f0d29a', Math.min((w - 0.1) * 1.1, 1.45), 0, -0.25, FACE + 0.012); g.add(n); if (safe.includes(i)) { const s = kit.star(0.16, '#f0c060', 0.5); s.position.set(w * 0.3, 0.19, -0.42); g.add(s); }
    g.position.x = x; scene.add(g); return { g, m, n, lit: -1 };
  });
  scene.add(mesh(kit.box(6, 9, 1.4, 0.02), kit.mat('#1b2a2a', { rough: 0.5, coat: 0.6 }), -HALF + 0.93 - 3, Y0 + 0.3 - 4.5, 0));
  const prize = cup(kit, shine(kit, '#ffc65a', 0.3), black), dome = mesh(kit.keep(new T.CapsuleGeometry(0.86, 1, 16, 40)), glassy(kit, '#dff2ff', 0.09)); dome.castShadow = false; scene.add(prize, dome);
  // The one who climbs: a turned brass piece.
  const piece = group(mesh(turned(kit, [[0, 0], [0.3, 0], [0.32, 0.05], [0.3, 0.12], [0.2, 0.17], [0.13, 0.26], [0.1, 0.5], [0.12, 0.58], [0.21, 0.62], [0.21, 0.66], [0.1, 0.7], [0, 0.72]], 56), shine(kit, '#ffd27a', 0.3)), mesh(kit.sph, shine(kit, '#ffd27a', 0.3), 0, 0.86, 0, 0.2)); scene.add(piece);
  const follow = spot(stage, '#ffe0ac', 120, [0, 8, 6], [0, 0, 0], 0.13, 0.7, false), glow = lamp(stage, '#ffc46a', 6, [0, 0, 1.6], 4); spot(stage, '#ffe0b0', 160, [at[count - 1].x, 9, 5], [at[count - 1].x, Y0 + 1, 0], 0.16, 0.7);
  // The fan is lit from above, away from the steps.
  lamp(stage, '#57d6ca', 26, [0, Y0 + 8.5, -3], 12);
  const next = tag(kit, { wood: '#ffdf9e', edge: '#b9812f', ink: '#241606' }); scene.add(next); const fun = kit.confetti(60); scene.add(fun);
  return { ...c.world, resize: c.resize, tick: (dt, now) => {
    if (!c.tick(dt)) return; c.view(dt); const [x, y] = c.stand(v.on), o = c.o(), few = c.seen().few && !c.seen().open;
    blocks.forEach((s, i) => { s.g.position.y = c.top(i); const lit = i === v.at && i >= v.done ? 2 : i < v.done ? 1 : 0; if (s.lit !== lit) { s.lit = lit; s.n.set(full(prizes[i]), lit === 2 ? '#241606' : lit ? '#ffe9bd' : '#f0d29a'); s.m.color.set(lit === 2 ? '#ffce7c' : lit ? '#8a561f' : '#1a4643'); } s.m.emissiveIntensity = lit === 2 ? 0.8 + (api.calm ? 0 : Math.sin(now * 3) * 0.08) : lit ? 0.16 : 0; s.n.visible = !few; });
    const big = 0.74 + 0.3 * o, k = landed(v.land); piece.position.set(x, y + 0.02, 0.1); piece.scale.set(big * (1 + k), big * (1 - k), big * (1 + k)); piece.rotation.z = v.falling ? 0.3 : 0;
    follow.position.set(x - 1.5, y + 8, 6); follow.target.position.set(x, y + 0.3, 0); glow.position.set(x, y + 0.8, 1.8);
    const last = at[count - 1], size = 0.36 + 0.36 * o; prize.scale.setScalar(size); prize.position.set(last.x + (v.to === count - 1 ? 0.24 : 0.08), c.top(count - 1) + 0.26 * size, -0.1); prize.rotation.y = api.calm ? 0.2 : now * 0.4; dome.scale.setScalar(size); dome.position.set(prize.position.x, prize.position.y + 0.62 * size, -0.1); dome.visible = v.to !== count - 1 && o > 0.5;
    next.visible = few && v.at >= v.done && o < 0.5; if (next.visible) { next.tell(full(prizes[v.at])); next.position.set(v.at === count - 1 ? at[v.at].x - 2.9 : Math.min(at[v.at].x + 0.62, HALF - 1.2), c.top(v.at) + 0.5, 0.5); }
    if (v.just) fun.at(...c.stand(v.to), 1, 0.9); fun.tick(dt);
  } };
}
