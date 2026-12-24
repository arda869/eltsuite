import * as T from 'three';
import { BASKET, catchAt, caughtBy, fruitAt, fruitGone, SIGN } from '../more';
import type { World } from '../world';
import { at, clamp, group, mesh, type Kit, type V3 } from './kit';
import { pickWorld, put, type Choice } from './pick';
import type { Stage } from './stage';

// Fruit catch: fruit is tossed up in an orchard, each with a word. The right one is caught in the basket. The fruit
// flies the same in every dress (terrace.ts is the grown-up one).

/** What the fruit and its place look like. Nothing here moves a word. */
export type FruitDress = {
  /** Each fruit, the size of a ball one unit round. */
  fruit: (i: number) => T.Group; sign: (i: number) => { wood: string; edge: string; ink: string };
  /** Where the caught fruit goes from its sign, when the basket stands further back. */
  into?: V3; party?: string[];
  /** One more is in the basket. */
  keep: () => void;
  /** The creatures and the clouds. near: where the highest fruit is, from the left (-1) to the right (1). */
  tick: (dt: number, t: number, cheer: number, sad: number, near: number) => void;
};

const SIZE = 1.4, OVER = 1.62;
export const FRUIT = [{ c: '#ff4d5a', k: 'apple' }, { c: '#ffa21f', k: 'orange' }, { c: '#a9cf35', k: 'pear' }, { c: '#8d5bd8', k: 'plum' }] as const;

/** The real shape of each fruit. */
export function fruitShape(kit: Kit, k: (typeof FRUIT)[number]['k']) {
  const g = kit.keep(new T.SphereGeometry(1, 40, 28)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const q = Math.hypot(x, z);
    if (k === 'apple') { y = y * 0.9 - (y > 0 ? 0.28 : -0.12) * Math.exp(-q * q * 9); const s = 1 + 0.06 * y; x *= s; z *= s; }
    if (k === 'pear') { const s = y > 0 ? 1 - 0.42 * y ** 1.2 : 1; x *= s; z *= s; y *= 1.16; }
    if (k === 'plum') { const s = 1 - 0.07 * Math.exp(-((Math.atan2(z, x) - 1.2) ** 2) * 14); x *= s; z *= s; y *= 0.94; }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
function fruit(kit: Kit, { c, k }: (typeof FRUIT)[number]) {
  const g = fruitShape(kit, k), top = k === 'apple' ? 0.78 : k === 'pear' ? 1.2 : 1.02, leaf = mesh(kit.sph, kit.mat('#53b548'), 0.24, top + 0.08, 0, [0.25, 0.05, 0.13]); leaf.rotation.z = 0.35;
  const o = group(mesh(g, kit.toy(c, { rough: 0.36 })), mesh(kit.cyl(0.035, 0.05, 0.34, 10), kit.mat('#7a5230'), 0, top, 0), leaf); return o;
}

function orchard(stage: Stage): FruitDress {
  const { kit, scene, api } = stage;
  scene.add(kit.sky('#2f9bee', '#bfe9ff', '#dff3c0', { dir: [-0.5, 0.42, -0.85], color: '#ffe9a8', power: 0.9 }));
  scene.fog = new T.Fog('#cdeedd', 26, 90);
  const floor = -4.75, high = (x: number, z: number) => floor + 0.22 * Math.sin(x * 0.4 + 0.6) * Math.cos(z * 0.3) + Math.max(0, -z - 2) * 0.13;
  const land = kit.keep(new T.PlaneGeometry(130, 80, 150, 110)); land.rotateX(-Math.PI / 2); land.translate(0, 0, -24); const p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, high(p.getX(i), p.getZ(i)));
  land.computeVertexNormals(); scene.add(mesh(land, kit.mat('#6cbb48', { rough: 0.92, coat: 0, sheen: '#efffa8' })));
  for (const [x, z, r, c] of [[-20, -44, 14, '#7ccb62'], [17, -48, 17, '#5fb870'], [0, -52, 20, '#8ad18f']] as [number, number, number, string][]) scene.add(mesh(kit.sph, kit.mat(c, { rough: 1, coat: 0 }), x, -2, z, [r, r * 0.55, r * 0.6]));
  const hang = ['#ff4d5a', '#ffa21f', '#ffd84a']; let n = 0;
  for (const [z, s, step] of [[-6.5, 2.7, 5.6], [-13, 2.9, 5.6], [-20, 3, 5.6], [-28, 3.2, 6]]) for (let x = -5; x <= 5; x++) {
    const X = x * step + (n % 2 ? 0.9 : -0.7); n++;
    if (Math.abs(X) < (z === -6.5 ? 5 : 1.6)) continue;
    const t = kit.tree(['#4fb255', '#5fbf4c', '#43a55c'][n % 3], 1);
    for (let i = 0; i < 9; i++) { const a = kit.rr(-0.3, 3.4); t.add(mesh(kit.ball, kit.toy(hang[n % 3]), Math.cos(a) * 0.58, kit.rr(0.75, 1.7), Math.abs(Math.sin(a)) * 0.5 + 0.14, 0.085)); }
    const b = kit.bake(t); b.scale.setScalar(s); scene.add(at(b, X, high(X, z) - 0.1, z, kit.rr(-0.2, 0.2)));
  }
  scene.add(kit.grass(kit.fine ? 2600 : 900, () => { const x = kit.rr(-16, 16), z = kit.rr(-8, 11); return [x, high(x, z) - 0.02, z]; }, '#58ad3c'));
  for (let i = 0; i < 46; i++) { const x = kit.rr(-13, 13), z = kit.rr(-6, 10); scene.add(at(kit.bake(kit.flower(['#ff6f9f', '#ffffff', '#ffd23e', '#9d86ff'][i % 4], kit.rr(1, 1.6))), x, high(x, z), z)); }
  const cm = kit.cloudMat('#fffaf0'), clouds = ([[-12, 9, -40, 3.6], [10, 12, -44, 4], [0, 17, -46, 3], [-16, 21, -48, 4]] as [number, number, number, number][]).map(([x, y, z, w]) => at(kit.cloud(cm, w, 7), x, y, z)); scene.add(...clouds);
  stage.light('#fff0cc', 3.2, [-6, 11, 9], '#cfeaff', '#8dbb5a', 1.05, 12);

  // What a tall phone shows above and below the frame: a rainbow and high clouds, and the near end of the orchard.
  ['#ff6f6f', '#ffb14a', '#ffe25a', '#6fd37a', '#5aa9ff', '#a583ff'].forEach((c, i) => { const o = mesh(kit.keep(new T.TorusGeometry(31 - i * 1.15, 0.6, 8, 90, Math.PI)), kit.mat(c, { rough: 1, coat: 0, opacity: 0.55, glow: c, glowBy: 0.25 }), 4, -4, -58); o.castShadow = o.receiveShadow = false; scene.add(o); });
  for (let i = 0; i < 7; i++) { const c = at(kit.cloud(cm, kit.rr(2.8, 4.6), 7), [-12, 11, 1, -17, 15, -6, 8][i], 25 + i * 4, -46); clouds.push(c); scene.add(c); }
  const crate = (x: number, z: number, ry: number, what: number) => {
    const wood = kit.mat('#c98a4f', { rough: 0.85 }), g = group();
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.add(mesh(kit.box(1.3, 0.2, 0.08, 0.03), wood, 0, 0.14 + i * 0.24, s * 0.42), mesh(kit.box(0.08, 0.2, 0.84, 0.03), wood, s * 0.62, 0.14 + i * 0.24, 0));
    for (let i = 0; i < 8; i++) g.add(mesh(kit.ball, kit.toy([FRUIT[0].c, FRUIT[1].c, FRUIT[3].c][what]), -0.42 + (i % 4) * 0.28, 0.66 + (i % 3) * 0.05, i < 4 ? -0.18 : 0.16, 0.19));
    const b = kit.bake(g); b.rotation.y = ry; b.position.set(x, high(x, z), z); return b;
  };
  scene.add(crate(-2.2, 6.4, 0.3, 0), crate(2.5, 7.3, -0.35, 1), crate(-1.4, 9.4, -0.1, 2));
  const mate = kit.pal({ body: '#ff8fb8', belly: '#fff0f6', ears: 'bunny' }); mate.scale.setScalar(0.95); mate.arms('cheer'); scene.add(at(mate, 0.4, high(0.4, 6.2), 6.2, -0.2));
  // The one with the basket, held up over the head.
  const hero = kit.pal({ body: '#5a8dff', belly: '#e6eeff', ears: 'bear', scarf: '#ff6f91' }); hero.scale.setScalar(1.3); hero.arms('up');
  const weave = kit.mat('#cf9354', { rough: 0.85 }), band = kit.mat('#9c6436', { rough: 0.8 }), basket = group(mesh(kit.cyl(0.98, 0.76, 0.9, 40), weave, 0, 0.45, 0));
  for (let i = 0; i < 4; i++) { const r = mesh(kit.ring(0.79 + i * 0.06, 0.045), band, 0, 0.1 + i * 0.23, 0); r.rotation.x = Math.PI / 2; basket.add(r); }
  const rim = mesh(kit.ring(1, 0.09), band, 0, 0.92, 0); rim.rotation.x = Math.PI / 2; const inside = mesh(kit.keep(new T.CircleGeometry(0.97, 40)), kit.mat('#5c351c', { rough: 1, coat: 0 }), 0, 0.915, 0); inside.rotation.x = -Math.PI / 2; basket.add(rim, inside);
  const kept = FRUIT.map((f, i) => { const o = fruit(kit, f); o.scale.setScalar(0.36); o.position.set([-0.42, 0.36, -0.02, 0.1][i], 0.95, [0.1, 0.16, -0.3, 0.3][i]); o.rotation.z = [0.4, -0.3, 0.1, -0.2][i]; o.visible = false; basket.add(o); return o; });
  const team = group(hero, basket), ground = high(0, -0.3); basket.position.y = 1.62; basket.scale.setScalar(0.84); team.position.set(0, ground, -0.3); scene.add(team);

  return {
    fruit: (i) => fruit(kit, FRUIT[i]), sign: (i) => ({ wood: '#fffaf0', edge: FRUIT[i].c, ink: '#26160c' }),
    keep: () => { const free = kept.find((o) => !o.visible); if (free) free.visible = true; },
    tick: (dt, t, cheer, sad, near) => {
      hero.blink((t % 4.7) < 0.13 ? 0.12 : sad ? 0.55 : 1); hero.look(near, 1);
      if (api.calm) return;
      const squash = cheer ? Math.sin(cheer * 16) * 0.07 * cheer : 0;
      team.position.y = ground + (cheer ? Math.abs(Math.sin(cheer * 8)) * 0.24 : 0); team.scale.set(1 - squash, 1 + squash, 1); team.rotation.z = sad ? Math.sin(sad * 22) * 0.08 : Math.sin(t * 1.7) * 0.03;
      mate.rotation.z = Math.sin(t * 1.5) * 0.07; mate.blink((t + 1.6) % 4.4 < 0.13 ? 0.12 : 1);
      clouds.forEach((o, i) => { o.position.x += dt * 0.06 * (i % 2 ? 1 : -1); });
    },
  };
}
export const fruitWorld = (stage: Stage) => fruits(stage, orchard(stage));

/** The fruit itself, in this dress. */
export function fruits(stage: Stage, dress: FruitDress): World {
  const { kit, scene, api } = stage;
  const picks: (Choice & { f: T.Group })[] = FRUIT.map((_, i) => {
    const sign = kit.sign({ w: SIGN.w - 0.12, h: SIGN.h - 0.12, ...dress.sign(i) }), f = dress.fruit(i);
    f.position.set(0, OVER, -1.5);
    const g = group(f, sign); g.visible = false; scene.add(g); return { i, g, sign, f };
  });
  const confetti = kit.confetti(34, dress.party); scene.add(confetti);
  let cheer = 0, sad = 0, landed = false;

  return pickWorld(stage, {
    picks,
    at: (t, i, calm) => { picks[i].f.rotation.y = calm ? 0.4 : t * 0.8; picks[i].f.scale.setScalar(calm ? SIZE * 0.85 : SIZE); return fruitAt(t, i, calm); },
    gone: fruitGone,
    won: (raw, was, q, dt) => {
      const p = raw as (typeof picks)[number], k = caughtBy(q, api.calm);
      put(p.g, catchAt(was, q, api.calm)); p.f.scale.setScalar(SIZE * (1 - k * 0.3)); p.f.rotation.y += dt * 5;
      if (dress.into) { const [x, y, z] = dress.into, e = k * k * (2 - k); p.f.position.set(x * e, OVER + (y - OVER) * e, -1.5 + (z + 1.5) * e); }
      if (k >= 1) {
        if (!landed) { landed = true; cheer = 1; api.sound('word'); dress.keep(); if (!api.calm) confetti.at(0, BASKET + 1.6, 1.8, 1); }
        p.f.visible = false;
      }
    },
    fresh: () => { landed = false; picks.forEach((p) => { p.f.visible = true; p.f.scale.setScalar(SIZE); p.f.position.set(0, OVER, -1.5); }); },
    oops: () => { sad = 0.9; },
    got: () => api.sound('hop'),
    tick: (dt, t) => {
      confetti.tick(dt); cheer = Math.max(0, cheer - dt); sad = Math.max(0, sad - dt);
      const near = picks.filter((q) => q.g.visible).sort((a, b) => b.g.position.y - a.g.position.y)[0]; dress.tick(dt, t, cheer, sad, near ? clamp(near.g.position.x / 3, -1, 1) : 0);
    },
  });
}
