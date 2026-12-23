import * as T from 'three';
import { riseAt } from '../more';
import type { World } from '../world';
import { at, clamp, COLOURS, ease, group, mesh, type Kit, type V3 } from './kit';
import { FIELD, pickWorld, type Choice } from './pick';
import type { Stage } from './stage';

// Balloon pop: hot-air balloons at sunset, each with a word. The right one bursts, and its word comes down by
// parachute to the creature waiting on a cloud.

const SIGN = { w: 5.6, h: 1.84 }, BAG = 1.42, LANE = 3.72;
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

export function balloonWorld(stage: Stage): World {
  const { kit, scene, api } = stage;
  scene.add(kit.sky('#4a3cc0', '#ff9a76', '#ff7f8f', { dir: [0, 0.06, -1], color: '#ffd07a', power: 0.7 }));
  scene.fog = new T.Fog('#ff9f86', 26, 110);
  const pale = kit.cloudMat('#ffe0d2'), pink = kit.cloudMat('#ffb7b0'), drifting: T.Object3D[] = [];
  for (let i = 0; i < 34; i++) { const z = kit.rr(-55, -7); scene.add(at(kit.cloud(i % 2 ? pale : pink, kit.rr(3, 7), 7), kit.rr(-34, 34), -9.2 + kit.rr(-1, 1.6) + z * 0.1, z)); }
  for (const [x, y, z, w] of [[-10, 4.4, -24, 3], [9, 1.4, -30, 3.6], [2, 10, -36, 3], [-14, 13, -40, 4]]) { const c = at(kit.cloud(pale, w, 7), x, y, z); drifting.push(c); scene.add(c); }
  for (const [x, y, z, s, c] of [[-9, 3, -34, 1.3, '#ff9d5c'], [7.5, 8, -38, 1.3, '#8f7bff'], [15, 2.5, -34, 1.5, '#ff7aa8'], [-17, 9, -40, 1.4, '#4fc3d9'], [0, 14, -44, 1.3, '#ffc24a']] as [number, number, number, number, string][]) {
    const g = group(envelope(kit, c, '#fff3e4'), mesh(kit.box(0.5, 0.4, 0.5, 0.1), kit.mat('#a86c3e'), 0, -2.3, 0)); at(g, x, y, z); g.scale.setScalar(s); drifting.push(g); scene.add(g);
  }
  // The sea of clouds the balloons come up through, on below the frame.
  for (let r = 0; r < 8; r++) for (let i = -5; i <= 5; i++) scene.add(at(kit.cloud(r % 2 ? pink : pale, kit.rr(2.6, 3.6), 7), i * 3.9 + (r % 2) * 1.9, -6.4 - r * 1.35 + kit.rr(-0.2, 0.2), 1.6 + r * 0.35));
  stage.light('#ffd9b0', 3, [5, 9, 12], '#fff0ea', '#e6a5b4', 1.75, 11);

  const hero = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f7dff' }), floor = -4.35;
  hero.scale.setScalar(1.42); hero.position.set(0, floor, 0.2);
  const nest = at(kit.cloud(kit.cloudMat('#fff1ea'), 1.9, 9), 0, floor - 0.55, -0.5);
  scene.add(nest, hero);

  const picks: (Choice & { bag: T.Mesh; ride: T.Group; dye: string })[] = DYE.slice(0, 4).map((dye, i) => {
    const sign = kit.sign({ ...SIGN, wood: '#f7e9d2', edge: dye, ink: '#2a1433' }), bag = envelope(kit, dye, '#fff4e6'), rope = kit.mat('#6b4730');
    const ride = group(mesh(kit.box(1.5, 0.75, 1.1, 0.18), kit.mat('#c98a4f', { rough: 0.85 }), 0, 1.1, -0.75), mesh(kit.box(1.66, 0.2, 1.24, 0.09), kit.mat('#9b6236'), 0, 1.48, -0.75), bag);
    for (const s of [-1, 1]) { const o = mesh(kit.cyl(0.03, 0.03, 0.9, 6), rope, s * 0.52, 1.82, -0.6); o.rotation.z = s * 0.14; ride.add(o); }
    bag.scale.setScalar(BAG); bag.position.set(0, 3.72, -0.75); bag.rotation.y = 0.26;
    const g = group(sign, ride); g.visible = false; scene.add(g);
    return { i, g, sign, bag, ride, dye };
  });
  // The burst: scraps of the balloon, and a parachute for the word.
  const patch = kit.keep(new T.SphereGeometry(1.5, 6, 4, 0, 0.75, 1.2, 0.6)); patch.computeBoundingBox(); patch.center();
  const scrapMat = kit.keep(new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.5 })), scrapPale = kit.mat('#fff4e6', { double: true });
  const scraps = Array.from({ length: 18 }, (_, i) => { const o = mesh(patch, i % 2 ? scrapPale : scrapMat); o.visible = false; scene.add(o); return { o, a: (i / 18) * 6.283 + kit.rr(-0.15, 0.15), v: kit.rr(3.4, 7.6), s: kit.rr(0.5, 1) }; });
  const flash = mesh(kit.ring(1, 0.09), kit.keep(new T.MeshBasicMaterial({ color: '#fff7dc', transparent: true, fog: false }))); flash.castShadow = false; flash.visible = false; scene.add(flash);
  const dome = mesh(kit.keep(new T.SphereGeometry(1.75, 40, 16, 0, 6.2832, 0, 1.35)), scrapMat); dome.scale.y = 0.72;
  const chute = group(dome); for (const s of [-1, 1]) { const o = mesh(kit.cyl(0.025, 0.025, 1.7, 6), kit.mat('#fff4e6'), s * 1.35, -0.5, 0); o.rotation.z = -s * 0.32; chute.add(o); }
  chute.visible = false; scene.add(chute);
  const confetti = kit.confetti(); scene.add(confetti);
  let from: V3 | null = null, cheer = 0, sad = 0, landed = false;

  return pickWorld(stage, {
    picks,
    move: (p, t, calm) => {
      const x = (p.i % 2 ? 1 : -1) * LANE;
      p.g.scale.setScalar(1);
      if (calm) { (p as (typeof picks)[number]).ride.scale.setScalar(0.62); p.g.position.set(x, p.i < 2 ? 1.05 : -3.85, 0); p.g.rotation.z = 0; return true; }
      const k = riseAt(t, p.i);
      if (k === null) return false;
      p.g.position.set(x + Math.sin(t * 0.7 + p.i * 1.9) * 0.16, -5 - 5.4 + k * (FIELD.h + 6.6), 0);
      p.g.rotation.z = Math.sin(t * 0.9 + p.i * 2.3) * 0.035;
      return true;
    },
    // It lets go and is off, up out of the picture.
    leave: (p, q, dt) => { if (api.calm) { p.g.scale.setScalar(Math.max(0.001, 1 - q * 2)); return; } p.g.position.y += dt * (2 + q * 22); p.g.rotation.z = Math.sin(q * 26) * 0.12 * Math.max(0, 1 - q * 1.6); p.g.position.z = -q * 1.5; },
    won: (raw, q) => {
      const p = raw as (typeof picks)[number];
      if (!from) {
        from = [p.g.position.x, clamp(p.g.position.y, -3.8, 3.6), 0]; landed = false;
        scrapMat.color.set(p.dye); scraps.forEach((s) => (s.o.visible = !api.calm)); flash.visible = !api.calm; chute.visible = true;
      }
      const [x, y] = from, swell = 0.09;
      if (q < swell && !api.calm) { p.bag.scale.setScalar(BAG * (1 + (q / swell) * 0.16)); chute.visible = false; return; }
      p.ride.visible = false; chute.visible = true;
      const b = q - swell, top = y + 3.72;
      if (!api.calm) {
        scraps.forEach(({ o, a, v, s }) => { const slow = (1 - Math.exp(-b * 3)) / 3; o.position.set(x + Math.cos(a) * (0.8 + v * slow * 1.5), top + Math.sin(a) * (0.8 + v * slow) - 4.2 * b * b, 0.4 + v * 0.12 * b); o.rotation.set(b * v * 1.3, b * v + a, a); o.scale.setScalar(s * Math.max(0.001, 1 - b * 0.75)); });
        flash.position.set(x, top, 0.6); flash.scale.setScalar(1.2 + ease(b * 4) * 2.2); (flash.material as T.MeshBasicMaterial).opacity = Math.max(0, 1 - b * 4.5);
      }
      // Down to the one who waits, swinging a little.
      const fall = clamp((b - 0.12) / (api.calm ? 0.5 : 1.15), 0, 1), k = ease(fall), swing = api.calm ? 0 : Math.sin(b * 5.2) * 0.13 * (1 - fall), size = 1 - k * 0.42;
      p.g.position.set(x * (1 - k) + Math.sin(fall * Math.PI * 2) * 0.35 * (api.calm ? 0 : 1), y + (floor + 3.0 - y) * k, 0.9); p.g.rotation.z = swing; p.g.scale.setScalar(size);
      const open = ease((b - 0.05) * 5), shut = 1 - ease((fall - 0.94) * 16);
      chute.position.set(p.g.position.x - swing * 2, p.g.position.y + 2.25 * size, 0.6); chute.rotation.z = swing; chute.scale.set(Math.max(0.001, open * size), Math.max(0.001, open * size * shut), Math.max(0.001, open * size));
      if (fall >= 1 && !landed) { landed = true; cheer = 1.1; api.sound('word'); if (!api.calm) confetti.at(0, floor + 2.6, 1.6, 1); }
      hero.look(clamp(p.g.position.x / 3, -1, 1), 1);
          },
    fresh: () => { from = null; chute.visible = flash.visible = false; scraps.forEach((s) => (s.o.visible = false)); picks.forEach((p) => { p.ride.visible = true; p.ride.scale.setScalar(1); p.bag.scale.setScalar(BAG); p.g.scale.setScalar(1); p.g.rotation.z = 0; }); hero.look(0, 0.6); },
    oops: () => { sad = 0.9; },
    gone: () => api.sound('burst'),
    tick: (dt, t) => {
      confetti.tick(dt); cheer = Math.max(0, cheer - dt); sad = Math.max(0, sad - dt);
      hero.arms(cheer || from ? 'up' : 'cheer');
      hero.blink((t % 4.3) < 0.13 ? 0.12 : sad ? 0.55 : 1);
      if (api.calm) return;
      hero.position.y = floor + (cheer ? Math.abs(Math.sin(cheer * 9)) * 0.45 : Math.sin(t * 1.6) * 0.04); hero.rotation.z = sad ? Math.sin(sad * 22) * 0.09 : Math.sin(t * 1.1) * 0.04;
      nest.position.y = floor - 0.55 + Math.sin(t * 1.6) * 0.04;
      drifting.forEach((o, i) => { o.position.x += dt * 0.05 * (i % 2 ? 1 : -1); });
    },
  });
}
