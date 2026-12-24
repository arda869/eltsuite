import * as T from 'three';
import { balloonAt, balloonGone, dropAt, dropped, LANDED, SIGN } from '../more';
import type { World } from '../world';
import { at, clamp, COLOURS, ease, group, mesh, type Kit, type V3 } from './kit';
import { pickWorld, put, type Choice } from './pick';
import type { Stage } from './stage';

// Balloon pop: hot-air balloons at sunset, each with a word. The right one bursts, and its word comes down by
// parachute to the creature waiting on a cloud. The balloons fly the same in every dress (dawn.ts is the grown-up one).

/** What a balloon and its place look like. Nothing here moves a word. */
export type BalloonDress = {
  /** The colour of each balloon, its cloth, and what hangs under it, on its sign. */
  dyes: string[]; bag: (i: number) => T.Mesh; basket: () => T.Object3D; sign: (dye: string) => { wood: string; edge: string; ink: string };
  /** The other colour of the scraps and the parachute's lines, and of what is thrown when a word lands. */
  pale: string; party?: string[];
  /** The creatures, the clouds and the lamps. up: a word is on its way down, or has just landed. */
  look: (x: number, y: number) => void; tick: (dt: number, t: number, cheer: number, sad: number, up: boolean) => void;
};

const BAG = 1.42;
const DYE = [COLOURS[2], COLOURS[0], COLOURS[4], COLOURS[1], COLOURS[3], COLOURS[5]];

function envelope(kit: Kit, a: string, b: string) {
  const line: T.Vector2[] = [];
  for (let i = 0; i <= 28; i++) { const t = i / 28, r = Math.sin(t * Math.PI) ** 0.85 * 1.12 * (t > 0.55 ? 1 - (t - 0.55) * 0.55 : 1); line.unshift(new T.Vector2(Math.max(r, t > 0.97 ? 0.24 : 0), Math.cos(t * Math.PI) * 1.28 - (t > 0.55 ? (t - 0.55) * 0.75 : 0))); }
  const g = kit.keep(new T.LatheGeometry(line, 72)), p = g.attributes.position, dye: number[] = [], A = new T.Color(a), B = new T.Color(b);
  for (let i = 0; i < p.count; i++) {
    const turn = Math.atan2(p.getZ(i), p.getX(i)), c = Math.floor(((turn + Math.PI) / (2 * Math.PI)) * 12 + 0.001) % 2 ? A : B, puff = 1 + 0.035 * Math.abs(Math.sin(turn * 6));
    dye.push(c.r, c.g, c.b); p.setX(i, p.getX(i) * puff); p.setZ(i, p.getZ(i) * puff);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(dye, 3)); g.computeVertexNormals();
  const look = { vertexColors: true, side: T.DoubleSide, roughness: 0.5 };
  return mesh(g, kit.keep(kit.fine ? new T.MeshPhysicalMaterial({ ...look, clearcoat: 0.4, clearcoatRoughness: 0.4 }) : new T.MeshStandardMaterial(look)));
}

function sunset(stage: Stage): BalloonDress {
  const { kit, scene, api } = stage;
  scene.add(kit.sky('#4a3cc0', '#ff9a76', '#ff7f8f', { dir: [0, 0.06, -1], color: '#ffd07a', power: 0.7 }));
  scene.fog = new T.Fog('#ff9f86', 26, 110);
  const pale = kit.cloudMat('#ffe0d2'), pink = kit.cloudMat('#ffb7b0'), drifting: T.Object3D[] = [], stars = new T.Group();
  for (let i = 0; i < 34; i++) { const z = kit.rr(-55, -7); scene.add(at(kit.cloud(i % 2 ? pale : pink, kit.rr(3, 7), 7), kit.rr(-34, 34), -9.2 + kit.rr(-1, 1.6) + z * 0.1, z)); }
  for (const [x, y, z, w] of [[-10, 4.4, -24, 3], [9, 1.4, -30, 3.6], [2, 10, -36, 3], [-14, 13, -40, 4]]) { const c = at(kit.cloud(pale, w, 7), x, y, z); drifting.push(c); scene.add(c); }
  for (const [x, y, z, s, c] of [[-9, 3, -34, 1.3, '#ff9d5c'], [7.5, 8, -38, 1.3, '#8f7bff'], [15, 2.5, -34, 1.5, '#ff7aa8'], [-17, 9, -40, 1.4, '#4fc3d9'], [0, 14, -44, 1.3, '#ffc24a']] as [number, number, number, number, string][]) {
    const g = group(envelope(kit, c, '#fff3e4'), mesh(kit.box(0.5, 0.4, 0.5, 0.1), kit.mat('#a86c3e'), 0, -2.3, 0)); at(g, x, y, z); g.scale.setScalar(s); drifting.push(g); scene.add(g);
  }
  // The sea of clouds the balloons come up through, on below the frame.
  for (let r = 0; r < 8; r++) for (let i = -5; i <= 5; i++) scene.add(at(kit.cloud(r % 2 ? pink : pale, kit.rr(2.6, 3.6), 7), i * 3.9 + (r % 2) * 1.9, -6.4 - r * 1.35 + kit.rr(-0.2, 0.2), 1.6 + r * 0.35));
  // A tall phone shows far more sky than the frame, and the clouds under it.
  for (let i = 0; i < 9; i++) { const c = at(kit.cloud(i % 2 ? pink : pale, kit.rr(2.6, 4.6), 7), [-13, 12, -3, 17, -18, 6, -9, 14, 0][i], 15 + i * 3.4, -40 - (i % 3) * 3); drifting.push(c); scene.add(c); }
  for (const [x, y, z, s, c] of [[9, 19, -38, 2.1, '#35c26b'], [-10, 24, -40, 1.7, '#ff5f6d'], [2, 30, -42, 1.5, '#5ad1e0'], [-15, 35, -44, 1.5, '#ffc24a'], [14, 37, -44, 1.7, '#a066ff']] as [number, number, number, number, string][]) {
    const g = group(envelope(kit, c, '#fff3e4'), mesh(kit.box(0.5, 0.4, 0.5, 0.1), kit.mat('#a86c3e'), 0, -2.3, 0)); at(g, x, y, z); g.scale.setScalar(s); drifting.push(g); scene.add(g);
  }
  const star = kit.mat('#fff6d8', { rough: 1, coat: 0, glow: '#fff6d8', glowBy: 1 });
  for (let i = 0; i < 40; i++) { const o = mesh(kit.ball, star, kit.rr(-30, 30), kit.rr(26, 62), -60, kit.rr(0.08, 0.2)); o.castShadow = false; stars.add(o); }
  scene.add(kit.bake(stars));
  const pals = ([[-3.1, -8.1, '#5a8dff', 'bear'], [3.3, -9.4, '#ff8fb8', 'bunny'], [-1.9, -11.6, '#ffd34f', 'horn']] as const).map(([x, y, body, ears], i) => {
    const p = kit.pal({ body, ears, belly: '#fff6ea' }); p.scale.setScalar(1.25); p.arms(i % 2 ? 'cheer' : 'up'); scene.add(at(p, x, y, 2.6 + i * 0.6), at(kit.cloud(kit.cloudMat('#fff1ea'), 1.7, 8), x, y - 0.75, 2.4 + i * 0.6)); return p;
  });
  stage.light('#ffd9b0', 3, [5, 9, 12], '#fff0ea', '#e6a5b4', 1.75, 11);

  const hero = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f7dff' }), floor = -4.35;
  hero.scale.setScalar(1.42); hero.position.set(0, floor, -0.4);
  const nest = at(kit.cloud(kit.cloudMat('#fff1ea'), 1.9, 9), 0, floor - 0.55, -1);
  scene.add(nest, hero);

  return {
    dyes: DYE, bag: (i) => envelope(kit, DYE[i], '#fff4e6'), pale: '#fff4e6', sign: (dye) => ({ wood: '#f7e9d2', edge: dye, ink: '#2a1433' }),
    basket: () => {
      const g = group(mesh(kit.box(1.5, 0.75, 1.1, 0.18), kit.mat('#c98a4f', { rough: 0.85 }), 0, 1.1, -0.75), mesh(kit.box(1.66, 0.2, 1.24, 0.09), kit.mat('#9b6236'), 0, 1.48, -0.75));
      for (const s of [-1, 1]) { const o = mesh(kit.cyl(0.03, 0.03, 0.9, 6), kit.mat('#6b4730'), s * 0.52, 1.82, -0.6); o.rotation.z = s * 0.14; g.add(o); }
      return g;
    },
    look: (x, y) => hero.look(x, y),
    tick: (dt, t, cheer, sad, up) => {
      hero.arms(up ? 'up' : 'cheer');
      hero.blink((t % 4.3) < 0.13 ? 0.12 : sad ? 0.55 : 1);
      if (api.calm) return;
      hero.position.y = floor + (cheer ? Math.abs(Math.sin(cheer * 9)) * 0.45 : Math.sin(t * 1.6) * 0.04); hero.rotation.z = sad ? Math.sin(sad * 22) * 0.09 : Math.sin(t * 1.1) * 0.04;
      pals.forEach((p, i) => { p.rotation.z = Math.sin(t * 1.4 + i * 2) * 0.08; p.blink((t + i * 1.7) % 4.6 < 0.13 ? 0.12 : 1); });
      nest.position.y = floor - 0.55 + Math.sin(t * 1.6) * 0.04;
      drifting.forEach((o, i) => { o.position.x += dt * 0.05 * (i % 2 ? 1 : -1); });
    },
  };
}
export const balloonWorld = (stage: Stage) => balloons(stage, sunset(stage));

/** The balloons themselves, in this dress. */
export function balloons(stage: Stage, dress: BalloonDress): World {
  const { kit, scene, api } = stage;
  const picks: (Choice & { bag: T.Mesh; ride: T.Group; dye: string })[] = dress.dyes.slice(0, 4).map((dye, i) => {
    const sign = kit.sign({ w: SIGN.w - 0.12, h: SIGN.h - 0.12, ...dress.sign(dye) }), bag = dress.bag(i), ride = group(dress.basket(), bag);
    bag.scale.setScalar(BAG); bag.position.set(0, 3.72, -0.75); bag.rotation.y = 0.26;
    const g = group(sign, ride); g.visible = false; scene.add(g);
    return { i, g, sign, bag, ride, dye };
  });
  // The burst: scraps of the balloon, and a parachute for the word.
  const patch = kit.keep(new T.SphereGeometry(1.5, 6, 4, 0, 0.75, 1.2, 0.6)); patch.computeBoundingBox(); patch.center();
  const scrapMat = kit.keep(new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.5 })), scrapPale = kit.mat(dress.pale, { double: true });
  const scraps = Array.from({ length: 18 }, (_, i) => { const o = mesh(patch, i % 2 ? scrapPale : scrapMat); o.visible = false; scene.add(o); return { o, a: (i / 18) * 6.283 + kit.rr(-0.15, 0.15), v: kit.rr(3.4, 7.6), s: kit.rr(0.5, 1) }; });
  const flash = mesh(kit.ring(1, 0.09), kit.keep(new T.MeshBasicMaterial({ color: '#fff7dc', transparent: true, fog: false }))); flash.castShadow = false; flash.visible = false; scene.add(flash);
  const dome = mesh(kit.keep(new T.SphereGeometry(1.75, 40, 16, 0, 6.2832, 0, 1.35)), scrapMat); dome.scale.y = 0.72;
  const chute = group(dome); for (const s of [-1, 1]) { const o = mesh(kit.cyl(0.025, 0.025, 1.7, 6), kit.mat(dress.pale), s * 1.35, -0.5, 0); o.rotation.z = -s * 0.32; chute.add(o); }
  chute.visible = false; scene.add(chute);
  const confetti = kit.confetti(34, dress.party); scene.add(confetti);
  let from: V3 | null = null, cheer = 0, sad = 0, landed = false;

  return pickWorld(stage, {
    picks,
    at: balloonAt, gone: balloonGone,
    won: (raw, was, q) => {
      const p = raw as (typeof picks)[number], swell = 0.09;
      if (!from) {
        const s = dropAt(was, 0, api.calm); from = [s.x, s.y, 0]; landed = false;
        scrapMat.color.set(p.dye); scraps.forEach((o) => (o.o.visible = !api.calm)); flash.visible = !api.calm;
      }
      const at = dropAt(was, q, api.calm), [x, y] = from; put(p.g, at);
      if (q < swell && !api.calm) { p.bag.scale.setScalar(BAG * (1 + (q / swell) * 0.16)); chute.visible = false; return; }
      p.ride.visible = false; chute.visible = true;
      const b = q - swell, top = y + 3.72, fall = dropped(q, api.calm);
      if (!api.calm) {
        scraps.forEach(({ o, a, v, s }) => { const slow = (1 - Math.exp(-b * 3)) / 3; o.position.set(x + Math.cos(a) * (0.8 + v * slow * 1.5), top + Math.sin(a) * (0.8 + v * slow) - 4.2 * b * b, 0.4 + v * 0.12 * b); o.rotation.set(b * v * 1.3, b * v + a, a); o.scale.setScalar(s * Math.max(0.001, 1 - b * 0.75)); });
        flash.position.set(x, top, 0.6); flash.scale.setScalar(1.2 + ease(b * 4) * 2.2); (flash.material as T.MeshBasicMaterial).opacity = Math.max(0, 1 - b * 4.5);
      }
      // The parachute opens over the word, and closes when it is down.
      const open = ease((b - 0.05) * 5) * at.size, shut = 1 - ease((fall - 0.94) * 16);
      chute.position.set(at.x - at.lean * 2, at.y + 2.25 * at.size, 0.4); chute.rotation.z = at.lean; chute.scale.set(Math.max(0.001, open), Math.max(0.001, open * shut), Math.max(0.001, open));
      if (fall >= 1 && !landed) { landed = true; cheer = 1.1; api.sound('word'); if (!api.calm) confetti.at(0, LANDED + 0.6, 1.6, 1); }
      dress.look(clamp(at.x / 3, -1, 1), 1);
    },
    fresh: () => { from = null; chute.visible = flash.visible = false; scraps.forEach((s) => (s.o.visible = false)); picks.forEach((p) => { p.ride.visible = true; p.ride.scale.setScalar(api.calm ? 0.56 : 1); p.bag.scale.setScalar(BAG); p.g.scale.setScalar(1); p.g.rotation.z = 0; }); dress.look(0, 0.6); },
    oops: () => { sad = 0.9; },
    got: () => api.sound('burst'),
    tick: (dt, t) => {
      confetti.tick(dt); cheer = Math.max(0, cheer - dt); sad = Math.max(0, sad - dt);
      dress.tick(dt, t, cheer, sad, !!cheer || !!from);
    },
  });
}
