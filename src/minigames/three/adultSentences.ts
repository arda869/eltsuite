import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { glowing, lamp, spot as beam } from './adult';
import { at, group, mesh, type Kit, type Pal } from './kit';
import type { Stage } from './stage';
import type { TrainSet } from './train';
import type { BugsSet } from './bugs';
import type { EchoSet } from './echo';

// The grown-up look of the sentence games: a railway yard at dusk, a glasshouse and a lamplit cave. Only what things
// look like is here. Where they stand, what can be pressed and what comes of it is the same as in the young look, in
// train.ts, bugs.ts and echo.ts.

const metal = (kit: Kit, c: string, rough: number, bright = 4) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: bright }));
/** Nobody stands here, in a game whose young look has one of our creatures. */
const nobody = () => Object.assign(new T.Group(), { arms: () => {}, look: () => {}, blink: () => {} }) as unknown as Pal;
const lathe = (kit: Kit, pts: [number, number][], n = 40) => kit.keep(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n));
const lying = (o: T.Mesh, axis: 'x' | 'z' = 'x') => { if (axis === 'x') o.rotation.z = Math.PI / 2; else o.rotation.x = Math.PI / 2; return o; };

// Sentence train ---------------------------------------------------------------------------

/** Bricks, painted once and laid along a wall. */
function bricks(kit: Kit, w: number, h: number) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 512; c.height = 256; x.fillStyle = '#2b2321'; x.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 8; r++) for (let i = -1; i < 8; i++) { x.fillStyle = `hsl(${12 + kit.rr(-5, 6)} ${kit.rr(24, 36)}% ${kit.rr(23, 34)}%)`; x.fillRect(i * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }
  const t = kit.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w / 2.4, h / 1.2); t.anisotropy = 8;
  const o = new T.Mesh(kit.keep(new T.PlaneGeometry(w, h)), kit.keep(new T.MeshStandardMaterial({ map: t, roughness: 0.95 }))); o.receiveShadow = true; return o;
}
/** A wheel with a steel tyre and spokes. */
function spoked(kit: Kit, r: number, paint: T.Material, steel: T.Material, pin = 0) {
  const g = new T.Group(); g.add(mesh(kit.ring(r * 0.93, r * 0.075), steel), mesh(kit.ring(r * 0.8, r * 0.07), paint), lying(mesh(kit.cyl(r * 0.24, r * 0.24, 0.07, 20), paint), 'z'));
  for (let i = 0; i < 6; i++) { const s = mesh(kit.box(r * 0.07, r * 1.66, 0.03, 0.005), paint); s.rotation.z = (i / 6) * Math.PI; g.add(s); }
  if (pin) g.add(lying(mesh(kit.cyl(0.03, 0.03, 0.1, 12), steel, pin, 0, 0.03), 'z'));
  return kit.bake(g);
}

export function yardSet(stage: Stage, { steps, deep: DEEP }: { steps: number[]; deep: number[] }): TrainSet {
  const { scene, kit } = stage, MAIN = steps.length - 1, LONG = 70;
  scene.add(kit.sky('#0c1530', '#39477a', '#f09a6c', { dir: [-0.35, 0.05, -1], color: '#ffb27a', power: 0.55 })); scene.fog = new T.Fog('#303a60', 24, 95);
  stage.light('#ffd9b4', 1.5, [-6, 11, 10], '#a9b8ea', '#3a3036', 0.95, 15);
  const steel = metal(kit, '#c3cad6', 0.3), iron = kit.mat('#22262e', { rough: 0.55, coat: 0.3 }), stone = kit.mat('#8d857c', { rough: 0.95, coat: 0 }), ash = kit.mat('#4d4845', { rough: 1, coat: 0 }), timber = kit.mat('#3a2c24', { rough: 1, coat: 0 });
  const ground = new T.Group();
  steps.forEach((y, i) => {
    const z = DEEP[i], main = i === MAIN, d = main ? 7 : 1.5;
    ground.add(mesh(kit.box(LONG, i ? 3 : 14, i ? d : 2.4, 0.02), ash, 0, y - (i ? 1.62 : 7.12), main ? z - 2.75 : i ? z - 0.02 : z + 0.45), mesh(kit.box(LONG, 0.13, 0.2, 0.03), stone, 0, y - 0.13, z + (i ? 0.72 : 1.6)));
    for (const s of [-0.34, 0.34]) ground.add(mesh(kit.box(LONG, 0.09, 0.06, 0.02), steel, 0, y - 0.04, z + s), mesh(kit.box(LONG, 0.025, 0.14, 0.01), iron, 0, y - 0.08, z + s));
    // The wall that holds this siding up above the one in front of it.
    const foot = i ? steps[i - 1] - 0.14 : y - 9, w = bricks(kit, LONG, y - 0.18 - foot); w.position.set(0, (y - 0.18 + foot) / 2, z + (i ? 0.78 : 1.68)); scene.add(w);
  });
  const o3 = new T.Object3D(), ties = kit.keep(new T.InstancedMesh(kit.box(0.2, 0.07, 1.05, 0.02), timber, steps.length * 110)), k3 = new T.Color();
  steps.forEach((y, i) => { for (let k = 0; k < 110; k++) { o3.position.set((k - 55) * 0.62, y - 0.1, DEEP[i]); o3.updateMatrix(); ties.setMatrixAt(i * 110 + k, o3.matrix); } });
  const stones = kit.keep(new T.InstancedMesh(kit.keep(new T.IcosahedronGeometry(0.052, 0)), kit.mat('#8a837d', { rough: 1, coat: 0, flat: true }), 3600));
  for (let i = 0; i < 3600; i++) { const s = i % steps.length; o3.position.set(kit.rr(-15, 15), steps[s] - 0.115, DEEP[s] + kit.rr(-0.68, 0.64)); o3.rotation.set(kit.rr(0, 3), kit.rr(0, 3), 0); o3.scale.setScalar(kit.rr(0.6, 1.25)); o3.updateMatrix(); stones.setMatrixAt(i, o3.matrix); stones.setColorAt(i, k3.setScalar(kit.rr(0.45, 1))); }
  o3.rotation.set(0, 0, 0); o3.scale.setScalar(1); ties.receiveShadow = stones.receiveShadow = true; scene.add(ties, stones);

  // The platform behind the main line, with its lamps, and the station: a long hall with a canopy, and the great glass roof.
  const back = steps[MAIN] - 0.12, far = new T.Group(), P = back + 0.42, brick = kit.mat('#6b463c', { rough: 0.95, coat: 0 }), trim = kit.mat('#c9b8a0', { rough: 0.9, coat: 0 }), warm = glowing(kit, '#ffc98a', 0.75), dim = glowing(kit, '#e8a86a', 0.4);
  far.add(mesh(kit.box(LONG, 0.6, 3.4, 0.04), kit.mat('#6e6964', { rough: 0.9, coat: 0 }), 0, P - 0.3, -4.7), mesh(kit.box(LONG, 0.07, 0.34, 0.02), stone, 0, P + 0.01, -3.12), mesh(kit.box(LONG, 0.02, 0.07, 0.004), kit.mat('#ece6d8', { rough: 0.9, coat: 0 }), 0, P + 0.05, -3.4));
  far.add(mesh(kit.box(56, 5.4, 2, 0.05), brick, 0, P + 2.7, -9.4), mesh(kit.box(56.4, 0.3, 2.3, 0.05), trim, 0, P + 5.4, -9.4), mesh(kit.box(56, 0.14, 2.06, 0.02), trim, 0, P + 3.15, -9.4));
  const arch = (() => { const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(-0.5, 1.5); s.absarc(0, 1.5, 0.5, Math.PI, 0, true); s.lineTo(0.5, 0); return kit.keep(new T.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 16 })); })();
  for (let i = -13; i <= 13; i++) {
    const x = i * 2.05;
    far.add(mesh(arch, trim, x, P + 0.32, -8.42, [1.22, 1.08, 1]), mesh(arch, i % 5 === 2 ? dim : warm, x, P + 0.4, -8.36), mesh(kit.box(0.05, 1.9, 0.06, 0.01), iron, x, P + 1.3, -8.28), mesh(kit.box(1, 0.05, 0.06, 0.01), iron, x, P + 1.35, -8.28), mesh(kit.box(0.72, 1.05, 0.06, 0.02), i % 3 ? dim : kit.mat('#1c2338', { rough: 0.25 }), x, P + 4.2, -8.38), mesh(kit.box(0.9, 0.09, 0.2, 0.02), trim, x, P + 3.62, -8.34));
  }
  // The canopy on iron columns, a row of lamps under it.
  far.add(mesh(kit.box(56, 0.1, 2.6, 0.03), iron, 0, P + 3, -6.9), mesh(kit.box(56, 0.3, 0.07, 0.02), kit.mat('#2d5148', { rough: 0.6 }), 0, P + 2.92, -5.6));
  for (let i = -28; i <= 28; i++) far.add(mesh(kit.cone(0.09, 0.2, 4), kit.mat('#2d5148', { rough: 0.6 }), i * 0.98, P + 2.7, -5.6, [1, -1, 0.3]));
  for (let i = -6; i <= 6; i++) { const x = i * 4.1 + 1.1; far.add(mesh(kit.cyl(0.07, 0.09, 3, 14), iron, x, P + 1.5, -5.75), mesh(kit.cyl(0.14, 0.17, 0.3, 14), iron, x, P + 0.15, -5.75), mesh(kit.ring(0.42, 0.03, Math.PI / 2), iron, x - 0.45, P + 2.48, -5.75), mesh(kit.sph, glowing(kit, '#ffdca6', 1.8), x + 2.05, P + 2.62, -6.1, 0.13)); }
  for (const [bx, w] of [[-3.7, 1.5], [6.8, 1.5], [-10.5, 1.5]] as const) far.add(mesh(kit.box(w, 0.07, 0.42, 0.02), kit.mat('#7a4d2e', { rough: 0.7 }), bx, P + 0.42, -4.7), mesh(kit.box(w, 0.4, 0.06, 0.02), kit.mat('#7a4d2e', { rough: 0.7 }), bx, P + 0.74, -4.92), ...[-1, 1].map((s) => mesh(kit.box(0.06, 0.44, 0.42, 0.01), iron, bx + s * (w / 2 - 0.15), P + 0.22, -4.72)));
  // Cases waiting on the platform.
  for (const [x, w, h, c] of [[2.7, 0.62, 0.42, '#7b4a2b'], [2.72, 0.5, 0.3, '#a5763f'], [3.5, 0.34, 0.62, '#34424f'], [-7.2, 0.7, 0.46, '#6a2f2f']] as const) { const y = P + (w === 0.5 ? 0.42 : 0) + h / 2; far.add(mesh(kit.box(w, h, 0.24, 0.04), kit.mat(c, { rough: 0.6 }), x, y, -4.2), mesh(kit.box(0.05, h + 0.02, 0.26, 0.01), kit.mat('#2a1d16'), x - w * 0.28, y, -4.2), mesh(kit.box(0.05, h + 0.02, 0.26, 0.01), kit.mat('#2a1d16'), x + w * 0.28, y, -4.2), mesh(kit.ring(0.07, 0.016, Math.PI), kit.mat('#2a1d16'), x, y + h / 2, -4.2)); }
  // The roof over the lines beyond: ribs of iron with light between them.
  for (const cx of [-19, 0, 19]) {
    far.add(mesh(kit.keep(new T.CircleGeometry(9.2, 48, 0, Math.PI)), glowing(kit, '#5b6a9c', 0.35), cx, P + 4.2, -13.2), mesh(kit.ring(9.3, 0.22, Math.PI), iron, cx, P + 4.2, -13));
    for (let i = 1; i < 14; i++) { const x = (i / 7 - 1) * 9.2; far.add(mesh(kit.box(0.08, Math.sqrt(Math.max(0, 9.2 ** 2 - x * x)), 0.1, 0.01), iron, cx + x, P + 4.2 + Math.sqrt(Math.max(0, 9.2 ** 2 - x * x)) / 2, -13)); }
    for (const r of [3, 6]) far.add(mesh(kit.ring(r, 0.07, Math.PI), iron, cx, P + 4.2, -13));
  }
  for (let i = 0; i < 22; i++) { const w = kit.rr(3, 6), h = kit.rr(9, 24), x = -52 + i * 5, z = kit.rr(-46, -36); far.add(mesh(kit.box(w, h, 3, 0.05), kit.mat(['#232c4c', '#2a3358', '#1f2744'][i % 3], { rough: 1, coat: 0 }), x, P + h / 2 - 2, z)); for (let k = 0; k < 9; k++) far.add(mesh(kit.box(0.34, 0.5, 0.1, 0.01), dim, x + kit.rr(-0.4, 0.4) * w, P + kit.rr(2, h - 3), z + 1.52)); }
  scene.add(kit.bake(far), kit.bake(ground));
  for (const x of [-6.5, 0.5, 7.5]) lamp(stage, '#ffbf80', 26, [x, P + 2.2, -4.6], 9);
  beam(stage, '#ffe0bc', 170, [-5, 11, 11], [0, steps[1], DEEP[1]], 0.62, 0.8, false);

  // A small tank engine, as such engines are: boiler, side tanks, cab and three pairs of coupled wheels.
  const green = kit.mat('#1f4a3a', { rough: 0.24, coat: 1 }), black = kit.mat('#17191d', { rough: 0.38, coat: 0.6 }), red = kit.mat('#9c2424', { rough: 0.35, coat: 0.8 }), brass = metal(kit, '#dba950', 0.24), cream = kit.mat('#e6d9b8', { rough: 0.5 }), g = new T.Group();
  g.add(mesh(kit.box(1.72, 0.12, 0.5, 0.02), black, -0.02, 0.33, 0), lying(mesh(kit.cyl(0.235, 0.235, 0.86, 40), green, -0.28, 0.68, 0)), lying(mesh(kit.cyl(0.25, 0.25, 0.27, 40), black, -0.82, 0.68, 0)), lying(mesh(kit.cyl(0.2, 0.235, 0.04, 40), black, -0.975, 0.68, 0)), mesh(kit.sph, steel, -1, 0.68, 0, [0.025, 0.045, 0.045]));
  for (const x of [-0.66, -0.36, -0.08]) g.add(lying(mesh(kit.cyl(0.242, 0.242, 0.025, 40), brass, x, 0.68, 0)));
  g.add(mesh(lathe(kit, [[0.1, 0], [0.075, 0.05], [0.07, 0.24], [0.1, 0.27], [0.1, 0.31], [0.07, 0.31], [0.055, 0.2]], 28), black, -0.82, 0.9, 0), mesh(kit.ring(0.093, 0.012), brass, -0.82, 1.19, 0), mesh(lathe(kit, [[0.12, 0], [0.095, 0.05], [0.09, 0.13], [0.06, 0.2], [0, 0.225]], 28), brass, -0.4, 0.89, 0), mesh(kit.cyl(0.02, 0.02, 0.12, 10), brass, -0.12, 0.96, 0), mesh(kit.cyl(0.032, 0.02, 0.04, 10), brass, -0.12, 1.03, 0)); g.children[g.children.length - 4].rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    g.add(mesh(kit.box(0.78, 0.4, 0.1, 0.02), green, -0.13, 0.61, s * 0.28), mesh(kit.box(0.72, 0.012, 0.105, 0.003), cream, -0.13, 0.775, s * 0.281), mesh(kit.box(0.72, 0.012, 0.105, 0.003), cream, -0.13, 0.445, s * 0.281), mesh(kit.box(0.012, 0.33, 0.105, 0.003), cream, -0.485, 0.61, s * 0.281), mesh(kit.box(0.012, 0.33, 0.105, 0.003), cream, 0.225, 0.61, s * 0.281), mesh(kit.box(0.28, 0.12, 0.11, 0.02), brass, -0.13, 0.61, s * 0.282), mesh(kit.box(0.25, 0.09, 0.115, 0.015), black, -0.13, 0.61, s * 0.282));
    // The cab's side, open above, and its lit inside.
    g.add(mesh(kit.box(0.5, 0.36, 0.05, 0.015), green, 0.52, 0.56, s * 0.3), mesh(kit.box(0.07, 0.46, 0.05, 0.01), green, 0.305, 0.96, s * 0.3), mesh(kit.box(0.07, 0.46, 0.05, 0.01), green, 0.735, 0.96, s * 0.3), mesh(kit.box(0.5, 0.05, 0.05, 0.01), green, 0.52, 1.16, s * 0.3), mesh(kit.box(0.38, 0.02, 0.055, 0.005), brass, 0.52, 0.75, s * 0.302));
    g.add(lying(mesh(kit.cyl(0.085, 0.085, 0.3, 24), black, -0.8, 0.27, s * 0.3)), lying(mesh(kit.cyl(0.09, 0.09, 0.03, 24), brass, -0.96, 0.27, s * 0.3)), lying(mesh(kit.cyl(0.03, 0.03, 0.09, 14), steel, -1.03, 0.36, s * 0.19)), lying(mesh(kit.cyl(0.06, 0.06, 0.02, 20), steel, -1.08, 0.36, s * 0.19)), mesh(kit.cap(0.012, 0.95, 6), steel, -0.42, 0.95, s * 0.19)); g.children[g.children.length - 1].rotation.z = Math.PI / 2;
  }
  g.add(mesh(kit.box(0.42, 0.42, 0.52, 0.01), glowing(kit, '#ffb866', 0.5), 0.52, 0.92, 0), mesh(kit.box(0.03, 0.5, 0.58, 0.01), green, 0.75, 0.72, 0), mesh(kit.box(0.2, 0.4, 0.58, 0.02), green, 0.86, 0.6, 0), mesh(kit.box(0.17, 0.1, 0.5, 0.04), kit.mat('#0f1012', { rough: 0.7, flat: true }), 0.86, 0.82, 0), mesh(kit.box(0.05, 0.17, 0.62, 0.01), red, -0.98, 0.36, 0), mesh(kit.box(0.05, 0.17, 0.62, 0.01), red, 0.97, 0.36, 0));
  const roof = lying(mesh(kit.keep(new T.CylinderGeometry(0.62, 0.62, 0.62, 28, 1, false, Math.PI / 2 - 0.56, 1.12)), black, 0.52, 0.655, 0)); g.add(roof);
  g.add(mesh(kit.box(0.09, 0.12, 0.1, 0.02), black, -1, 0.52, 0), mesh(kit.sph, glowing(kit, '#ffe6b8', 2.4), -1.05, 0.52, 0, [0.02, 0.045, 0.045]));
  const engine = new T.Group(), PIN = 0.085, wheels = [[-0.46, 0.2], [-0.02, 0.2], [0.42, 0.2], [0.82, 0.13]].flatMap(([x, r]) => [0.27, -0.27].map((z) => at(spoked(kit, r, r > 0.15 ? red : black, steel, r > 0.15 ? PIN : 0), x, r, z)));
  const rod = mesh(kit.box(0.96, 0.05, 0.025, 0.01), steel), drive = mesh(kit.box(1, 0.035, 0.022, 0.008), steel);
  engine.add(kit.bake(g), ...wheels, rod, drive);
  const turned = () => { const a = wheels[0].rotation.z, x = Math.cos(a) * PIN, y = 0.2 + Math.sin(a) * PIN; rod.position.set(-0.02 + x, y, 0.35); const px = -0.02 + x, dx = px + 0.64, dy = y - 0.27, l = Math.hypot(dx, dy); drive.scale.x = l; drive.position.set(px - dx / 2, y - dy / 2, 0.375); drive.rotation.z = Math.atan2(dy, dx); };
  turned();

  // Steam: soft all round, with no edge to it.
  const soft = document.createElement('canvas'), pen = soft.getContext('2d')!, fade = pen.createRadialGradient(64, 64, 4, 64, 64, 64); soft.width = soft.height = 128; fade.addColorStop(0, '#fff0e070'); fade.addColorStop(0.45, '#e8dcea30'); fade.addColorStop(1, '#d8d4ea00'); pen.fillStyle = fade; pen.fillRect(0, 0, 128, 128);
  const cloudy = kit.keep(new T.MeshBasicMaterial({ map: kit.keep(new T.CanvasTexture(soft)), transparent: true, depthWrite: false })), sheet = kit.keep(new T.PlaneGeometry(2, 2)), steam = () => new T.Mesh(sheet, cloudy);

  // Goods vans, painted in the companies' dark colours, with the word on an enamel board.
  const PAINT = ['#24513f', '#6d2230', '#23406a', '#7a4a22', '#46505a', '#5a3560', '#2b5c66'], tyre = spoked(kit, 0.13, black, steel), enamel = kit.mat('#f1e8d2', { rough: 0.35, coat: 0.8 }), lid = kit.mat('#8f949c', { rough: 0.75, coat: 0.1 });
  const carriage = (word: T.Mesh, wide: number, n: number, tail = false) => {
    const w = wide - 0.1, body = kit.mat(PAINT[n % PAINT.length], { rough: 0.5, coat: 0.45 }), q = new T.Group(), b = new T.Group(), turn: T.Object3D[] = [];
    b.add(mesh(kit.box(w, 0.62, 0.6, 0.02), body, 0, 0.58, 0), mesh(kit.box(w, 0.07, 0.52, 0.01), black, 0, 0.245, 0), mesh(kit.box(w - 0.07, 0.575, 0.03, 0.02), metal(kit, '#b98f45', 0.35), 0, 0.585, 0.3), mesh(kit.box(w - 0.1, 0.545, 0.04, 0.02), enamel, 0, 0.585, 0.305));
    const top = lying(mesh(kit.keep(new T.CylinderGeometry(0.56, 0.56, w + 0.05, 24, 1, false, Math.PI / 2 - 0.62, 1.24)), lid, 0, 0.455, 0)); b.add(top);
    for (const x of [-1, 1]) { for (const z of [-0.17, 0.17]) b.add(lying(mesh(kit.cyl(0.025, 0.025, 0.07, 10), steel, x * (w / 2 + 0.025), 0.29, z)), lying(mesh(kit.cyl(0.045, 0.045, 0.012, 16), steel, x * (w / 2 + 0.055), 0.29, z))); b.add(mesh(kit.box(0.24, 0.035, 0.04, 0.01), black, x * (w / 2 - 0.2), 0.19, 0.3), mesh(kit.box(0.08, 0.1, 0.05, 0.01), black, x * (w / 2 - 0.2), 0.14, 0.31)); }
    if (tail) b.add(mesh(kit.box(0.06, 0.1, 0.08, 0.01), black, w / 2 + 0.03, 0.62, 0.2), mesh(kit.sph, glowing(kit, '#ff4a36', 2.4), w / 2 + 0.065, 0.62, 0.2, [0.02, 0.035, 0.035]));
    q.add(kit.bake(b)); for (const x of [-1, 1]) for (const z of [0.24, -0.24]) { const o = tyre.clone(); o.position.set(x * (w / 2 - 0.2), 0.13, z); q.add(o); turn.push(o); }
    word.position.set(0, 0.655, 0.335); word.scale.setScalar(0.94); q.add(word); return { g: q, wheels: turn };
  };
  return {
    engine, wheels, turned, driver: nobody(), master: nobody(), carriage, ink: '#1f1a17', party: 0, smoke: { make: steam, size: 1.9, x: -0.82 },
    board: { face: '#14171d', edge: '#363c47', ink: '#fff1d0', gap: '#f0b45a', square: true }, posts: kit.mat('#2a2f38', { rough: 0.5, coat: 0.3 }), shown: ['#fff1d0', '#f0b45a'],
    clock: { rim: iron, face: kit.mat('#fbf6e8', { rough: 0.4, glow: '#fff0cf', glowBy: 0.25 }), ink: kit.mat('#1f2126'), hand: kit.mat('#1f2126'), pie: ['#e9bf80', '#e07a5c'] },
  };
}

// Bug hunt ---------------------------------------------------------------------------------

/** A leaf with a fold down its middle, bent by its own weight. 1 long, growing up. */
function leafShape(kit: Kit, wide: number, bend: number, point = 0.8) {
  const g = new T.PlaneGeometry(2, 1, 2, 9), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, s = p.getX(i), w = wide * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.97 + 0.03), point)), 0.85); p.setXYZ(i, s * w, t - bend * 0.35 * t * t, bend * t * t - Math.abs(s) * w * -0.35); }
  g.computeVertexNormals(); return kit.keep(g);
}

export function glasshouseSet(stage: Stage, { floor, near }: { floor: number; near: number }): BugsSet {
  const { scene, kit } = stage, both = (c: string, o = {}) => kit.mat(c, { rough: 0.6, coat: 0.25, double: true, ...o });
  scene.add(kit.sky('#7f9fb4', '#e8d3ac', '#cfa877', { dir: [0.55, 0.3, -0.8], color: '#ffe0a8', power: 0.7 })); scene.fog = new T.Fog('#c9c3a2', 22, 70);
  stage.light('#ffe9c8', 2.9, [7, 10, 9], '#e6ecea', '#5a5640', 1.1, 13);
  const house = new T.Group(), frame = kit.mat('#e4e2d4', { rough: 0.6 }), hedge = ['#5d7a4c', '#6d8a55', '#4e6c48'].map((c) => kit.mat(c, { rough: 1, coat: 0 }));
  // The garden outside, seen through the glass.
  for (let i = 0; i < 150; i++) { const far = i % 3, r = kit.rr(0.9, 1.9) * (1 + far * 0.45); house.add(mesh(kit.ball, hedge[(i * 7) % 3], (i / 150 - 0.5) * 74 + kit.rr(-1.5, 1.5), floor - 1.5 + kit.rr(0, 3.4) + far * 1.9, -13.5 - far * 5, [r, r * 0.85, r])); }
  house.add(mesh(kit.box(80, 0.4, 40, 0.05), kit.mat('#8a7a5e', { rough: 1, coat: 0 }), 0, floor - 4.6, -10));
  // Its ribs and rows of panes. They throw no shadows: those would lie across the words.
  const pane0 = (o: T.Mesh) => { o.castShadow = false; house.add(o); }, slat = (w: number, h: number) => kit.keep(new T.PlaneGeometry(w, h));
  // Old glass, a little misted, with the garden soft behind it.
  const misted = new T.Mesh(slat(80, 40), kit.keep(new T.MeshBasicMaterial({ color: '#efe6cc', transparent: true, opacity: 0.5, depthWrite: false }))); misted.position.set(0, floor + 12, -10.3); scene.add(misted);
  for (let i = -22; i <= 22; i++) pane0(mesh(slat(i % 4 ? 0.07 : 0.18, 30), frame, i * 1.25, floor + 11, -10));
  for (const y of [-2.2, 1.2, 4.6, 8, 11.4, 14.8, 18.2]) pane0(mesh(slat(56, y === 4.6 || y === 14.8 ? 0.22 : 0.07), frame, 0, floor + y, -9.95));
  // Between the great ribs, a fan of iron at the top of each window.
  for (let i = -6; i < 6; i++) { const x = (i * 4 + 2) * 1.25; pane0(mesh(kit.ring(2.42, 0.07, Math.PI), frame, x, floor + 8, -9.9)); pane0(mesh(kit.ring(1.1, 0.05, Math.PI), frame, x, floor + 8, -9.9)); for (const a of [0.52, 1.05, 2.09, 2.62]) { const o = mesh(slat(0.05, 1.3), frame, x + Math.cos(a) * 1.76, floor + 8 + Math.sin(a) * 1.76, -9.9); o.rotation.z = a - Math.PI / 2; pane0(o); } }
  house.add(mesh(kit.box(56, 2.6, 0.4, 0.03), kit.mat('#8f6a55', { rough: 0.95, coat: 0 }), 0, floor - 3.4, -9.9));

  // The potting bench the page stands on.
  const oak = ['#8d6844', '#96714b', '#83603e', '#9c7850'].map((c) => kit.mat(c, { rough: 0.75, coat: 0.12 }));
  for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) house.add(mesh(kit.box(11.96, 0.22, 1.24, 0.025), oak[(i * 3 + k * 2) % 4], (k - 2) * 12 + (i % 2) * 5, floor - 0.11, -3.2 + i * 1.26));

  // Pots, and what grows in them.
  const clay = ['#b5694a', '#a65d40', '#c07a57'].map((c) => kit.mat(c, { rough: 0.9, coat: 0 })), soil = kit.mat('#3a2a20', { rough: 1, coat: 0 });
  const potted = (s: number, i: number) => { const g = group(mesh(lathe(kit, [[0, 0], [0.42, 0], [0.56, 0.74], [0.62, 0.74], [0.64, 0.96], [0.56, 0.96], [0.53, 0.8]], 36), clay[i % 3]), mesh(kit.cyl(0.54, 0.54, 0.05, 28), soil, 0, 0.84, 0)); g.scale.setScalar(s); return g; };
  const leaflet = leafShape(kit, 0.16, 0.25), paddle = leafShape(kit, 0.23, 0.5, 0.62), drop = leafShape(kit, 0.3, -0.35, 0.6);
  const greens = ['#3f7a44', '#4f8c4a', '#2f6a45', '#6a9a4e'].map((c) => both(c)), stalk = kit.mat('#5c7a3c', { rough: 0.8, coat: 0 });
  const frond = (len: number, up: number, m: T.Material, n = 13, broad = 0.34) => {
    const g = new T.Group(); let px = 0, py = 0, a = up;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), step = len / n, s = len * broad * Math.sin(Math.PI * (0.14 + t * 0.8)); a -= (up + 0.5) / n * 1.05; px += Math.cos(a) * step; py += Math.sin(a) * step;
      const r = mesh(kit.cyl(0.018 * (1.2 - t), 0.02 * (1.25 - t), step * 1.1, 5), stalk, px, py, 0); r.rotation.z = a - Math.PI / 2; g.add(r);
      for (const q of [-1, 1]) { const l = mesh(leaflet, m, px, py, 0, [s * 1.1, s, s]); l.rotation.set(q * 1.35, 0, a - Math.PI / 2 - 0.35, 'ZXY'); g.add(l); }
    }
    return g;
  };
  const fern = (s: number, m: T.Material, n = 11) => { const g = new T.Group(); for (let i = 0; i < n; i++) { const f = frond(1.5 * kit.rr(0.8, 1.15), 1.25 - (i % 3) * 0.22, m, 11); f.rotation.y = (i / n) * 6.283 + kit.rr(-0.2, 0.2); g.add(f); } g.scale.setScalar(s); return g; };
  const palm = (s: number, m: T.Material) => { const g = new T.Group(); for (let i = 0; i < 9; i++) { const f = frond(3.4 * kit.rr(0.85, 1.1), 1.32 - (i % 3) * 0.2, m, 15, 0.27); f.rotation.y = (i / 9) * 6.283 + 0.3; g.add(f); } g.scale.setScalar(s); return g; };
  const paddles = (s: number, m: T.Material, n = 7) => { const g = new T.Group(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + kit.rr(-0.3, 0.3), tilt = kit.rr(0.16, 0.5), h = kit.rr(0.9, 1.9), f = new T.Group(), st = mesh(kit.cyl(0.03, 0.045, h, 7), stalk, 0, h / 2, 0), l = mesh(paddle, m, 0, h - 0.05, 0, kit.rr(1.5, 2.1)); f.add(st, l); f.rotation.set(tilt, a, 0, 'YXZ'); g.add(f); } g.scale.setScalar(s); return g; };
  const succulent = (s: number, m: T.Material) => { const g = new T.Group(); for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const l = mesh(drop, m, 0, r * 0.05, 0, 0.62 - r * 0.12); l.rotation.set(1.25 - r * 0.3, (i / 8) * 6.283 + r * 0.4, 0, 'YXZ'); g.add(l); } g.scale.setScalar(s); return g; };
  const stand = (x: number, z: number, s: number, i: number, plant: T.Object3D) => { const y = floor; plant.position.y = 0.82 * s; const p = at(group(potted(s, i), plant), x * near, y, z, kit.rr(0, 6)); house.add(p); };
  const S = near < 1 ? 0.78 : 1;
  stand(-8, -1.9, 1.5 * S, 0, palm(1.02 * S, greens[0])); stand(8.3, -2.1, 1.5 * S, 1, paddles(1.45 * S, greens[1], 9)); stand(-11.5, -2.4, 1.7 * S, 2, paddles(1.7 * S, greens[2])); stand(11.9, -2.4, 1.7 * S, 0, palm(1.25 * S, greens[1])); stand(-15.5, -2, 1.5, 1, fern(2.4, greens[1])); stand(16, -2.2, 1.6, 2, paddles(1.7, greens[0]));
  stand(-6.6, 1.5, 1.05 * S, 1, fern(1.05 * S, greens[3])); stand(6.8, 1.4, 1.1 * S, 2, fern(1.15 * S, greens[1])); stand(-9.3, 1.9, 0.85 * S, 0, succulent(1.05 * S, both('#8fae92'))); stand(9.7, 1.7, 0.95 * S, 1, succulent(1.15 * S, both('#a7b98a')));
  stand(-3.7, -1.9, 0.9 * S, 2, fern(0.95 * S, greens[0])); stand(3.6, -2, 0.9 * S, 0, succulent(1.1 * S, both('#7f9f84'))); stand(0.2, -2.2, 1 * S, 1, fern(1 * S, greens[1]));
  // A jar with a cork, a hand lens and a brass can, as a gardener leaves them.
  const brass = metal(kit, '#d9a64e', 0.27), glass = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, roughness: 0.04, clearcoat: 1, envMapIntensity: 5 })), k = near < 1 ? 0.6 : 1;
  const ring = mesh(kit.ring(0.62, 0.06), brass, 0, 0, 0), pane = new T.Mesh(kit.keep(new T.CircleGeometry(0.6, 40)), glass), grip = mesh(kit.cap(0.09, 0.95, 16), kit.mat('#4a2a1c', { rough: 0.35, coat: 0.8 }), 0, -1.32, 0), neck = mesh(kit.cyl(0.07, 0.07, 0.2, 16), brass, 0, -0.74, 0), lens = group(ring, pane, neck, grip);
  lens.rotation.set(-Math.PI / 2 + 0.03, 0, 0.9, 'YXZ'); lens.position.set(-1.6 * k, floor + 0.09, 2); lens.scale.setScalar(k === 1 ? 1 : 0.85); scene.add(lens);
  const can = group(mesh(lathe(kit, [[0, 0], [0.55, 0], [0.55, 0.06], [0.5, 0.1], [0.46, 0.85], [0.5, 0.9], [0.3, 0.98], [0.28, 1.1]], 36), brass)), spout = mesh(kit.cyl(0.05, 0.1, 1.15, 14), brass, 0.82, 0.62, 0); spout.rotation.z = -0.85; const rose = mesh(kit.cyl(0.16, 0.06, 0.16, 20), brass, 1.29, 1.02, 0); rose.rotation.z = -0.85; const hand = mesh(kit.ring(0.42, 0.045, Math.PI * 1.1), brass, -0.42, 0.62, 0); hand.rotation.z = Math.PI * 0.42; can.add(spout, rose, hand); can.scale.setScalar(1.05 * S); at(can, 2.6 * k, floor, 1.1, -0.35); house.add(can);
  scene.add(kit.bake(house));

  // Real beetles, seen from above, with the head to the right: wing cases with a seam, a shield, a head with feelers,
  // and six jointed legs.
  const dark = kit.mat('#16140f', { rough: 0.35, coat: 0.7 }), wingM = kit.mat('#f3ead2', { rough: 0.2, opacity: 0.45, double: true });
  const shell = (c: string) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 0.55, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 3.2, ...(kit.fine ? { iridescence: 0.6, iridescenceIOR: 1.6 } : {}) }));
  const makeBug = (c: string) => {
    const g = new T.Group(), m = shell(c), b = new T.Group();
    b.add(mesh(kit.sph, dark, -0.1, 0, 0.05, [0.47, 0.3, 0.12]));
    for (const s of [-1, 1]) {
      const half = mesh(kit.sph, m, -0.13, s * 0.105, 0.1, [0.46, 0.215, 0.23]); b.add(half); for (const y of [0.1, 0.19]) { const line = mesh(kit.sph, dark, -0.13, s * y * 1.02, 0.12, [0.38 - y * 0.6, 0.007, 0.215 - y * 0.12]); b.add(line); }
      // A feeler: a stalk that bends outward, with a small club.
      const f1 = mesh(kit.cap(0.014, 0.12, 6), dark, 0.62, s * 0.1, 0.11), f2 = mesh(kit.cap(0.012, 0.16, 6), dark, 0.72, s * 0.2, 0.11); f1.rotation.z = -Math.PI / 2 + s * 0.45; f2.rotation.z = -Math.PI / 2 + s * 1; b.add(f1, f2, mesh(kit.ball, dark, 0.775, s * 0.275, 0.11, [0.028, 0.028, 0.022]), mesh(kit.ball, kit.mat('#3a3025', { rough: 0.1, coat: 1 }), 0.525, s * 0.105, 0.14, [0.036, 0.034, 0.034]), mesh(kit.cone(0.022, 0.09, 8), dark, 0.625, s * 0.035, 0.09)); b.children[b.children.length - 1].rotation.z = -Math.PI / 2 + s * -0.35;
    }
    b.add(mesh(kit.sph, m, 0.33, 0, 0.1, [0.155, 0.235, 0.17]), mesh(kit.sph, dark, 0.5, 0, 0.09, [0.105, 0.135, 0.1]), mesh(kit.cone(0.055, 0.09, 12), dark, 0.2, 0, 0.29, [1, 1, 0.3])); b.children[b.children.length - 1].rotation.z = Math.PI / 2;
    g.add(kit.bake(b));
    const legs = [-1, 1].flatMap((s) => ([[-0.22, 2.25, 0.27], [0.04, 1.7, 0.23], [0.3, 0.95, 0.2]] as const).map(([x, way, l]) => {
      const a = s * way, l1 = mesh(kit.cap(0.028, l, 7), dark, Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.6, 0.02), kx = Math.cos(a) * l * 1.15, ky = Math.sin(a) * l * 1.15, a2 = a + s * (way > 1.5 ? 0.6 : -0.75), l2 = mesh(kit.cap(0.017, l * 0.95, 7), dark, kx + Math.cos(a2) * l * 0.5, ky + Math.sin(a2) * l * 0.5, -0.02);
      l1.rotation.z = a - Math.PI / 2; l2.rotation.z = a2 - Math.PI / 2; const o = kit.bake(group(l1, l2)); o.position.set(x, s * 0.14, 0.03); g.add(o); return o as T.Object3D;
    }));
    const wings = [-1, 1].map((s) => { const o = mesh(kit.sph, wingM, -0.38, s * 0.42, 0, [0.52, 0.2, 0.012]); o.rotation.z = -s * 0.45; const w = group(o); w.position.set(0.12, s * 0.06, 0.3); w.visible = false; g.add(w); return w as T.Object3D; });
    return { g, legs, wings };
  };
  // The page: an old specimen sheet on a board, held by two brass clips.
  const page = (w: number, h: number) => {
    const g = new T.Group(), wood = kit.mat('#5e3f28', { rough: 0.45, coat: 0.5 });
    g.add(mesh(kit.box(w, h, 0.2, 0.05), wood, 0, 0, -0.2), mesh(kit.box(w - 0.24, h - 0.24, 0.12, 0.015), kit.mat('#dccfae', { rough: 0.95, coat: 0 }), 0, 0, -0.09));
    for (const s of [-1, 1]) { g.add(mesh(kit.box(0.2, 11, 0.24, 0.03), wood, s * (w / 2 - 0.9), -h / 2 - 5, -0.42), mesh(kit.box(0.5, 0.26, 0.1, 0.03), brass, s * w * 0.3, h / 2 - 0.1, -0.02), lying(mesh(kit.cyl(0.045, 0.045, 0.54, 12), brass, s * w * 0.3, h / 2 - 0.02, 0.05))); }
    return g;
  };
  const card = (c: string) => kit.mat(c, { rough: 0.95, coat: 0 });
  return {
    page, makeBug, paints: ['#1d7a4e', '#a5562a', '#4d3288', '#0e6c7c', '#a02a24', '#9c7a1e', '#23418c'], keeper: nobody(), party: 0, ink: '#1f1a17',
    cards: { plain: card('#fffaf0'), lit: kit.mat('#f0c46c', { rough: 0.7, coat: 0.1 }), good: card('#cfe3b4'), shown: card('#f6d68c') },
    pick: (w, h) => group(mesh(kit.box(w, h, 0.16, 0.05), kit.mat('#173f31', { rough: 0.25, coat: 1 })), mesh(kit.box(w - 0.12, h - 0.12, 0.17, 0.04), kit.mat('#e9e2cd', { rough: 0.4 })), mesh(kit.box(w - 0.16, h - 0.16, 0.185, 0.035), kit.mat('#1d4d3c', { rough: 0.25, coat: 1 })), mesh(kit.cyl(0.05, 0.05, 1.6, 12), kit.mat('#2a2f2c', { rough: 0.5 }), 0, -h / 2 - 0.75, -0.06)),
  };
}

// Echo cave --------------------------------------------------------------------------------

export function grottoSet(stage: Stage, { seat }: { seat: T.Vector3 }): EchoSet {
  const { scene, kit, tall } = stage;
  scene.add(kit.sky('#0a1224', '#1c2f4e', '#0a1826', { dir: [0.1, 0.14, -1], color: '#b9d2ff', power: 0.5 })); scene.fog = new T.Fog('#16222f', 17, 58);
  stage.light('#c6d8ff', 1.25, [-5, 10, 9], '#a9bedd', '#453d33', 1.35, 13);
  // Rock that water has worn: a ball pushed in and out, never the same way twice.
  const worn = [0, 1, 2, 3].map((q) => {
    const g = new T.IcosahedronGeometry(1, 7), p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.sin(v.x * 2.6 + q * 2.1) * Math.sin(v.y * 2.2 + q) * Math.sin(v.z * 2.9 + q * 0.7), b = Math.sin(v.x * 7 + v.y * 5 + q) * Math.sin(v.z * 6.4 - v.y * 4 + q * 3), c = Math.sin(v.x * 17 + q * 5) * Math.sin(v.y * 15) * Math.sin(v.z * 16); v.multiplyScalar(1 + a * 0.26 + b * 0.075 + c * 0.03); p.setXYZ(i, v.x, v.y, v.z); }
    // The same normal wherever two sides meet, so the rock is rounded.
    const sum = new Map<string, T.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)) ?? new T.Vector3(); s.add(v.fromBufferAttribute(n, i)); sum.set(key(i), s); } for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    return kit.keep(g);
  }), rock = ['#59616b', '#4d555f', '#636a70', '#525049'].map((c) => kit.mat(c, { rough: 0.82, coat: 0.18 }));
  const cave = new T.Group(), put = (x: number, y: number, z: number, s: number, i: number, flat = 1) => { const o = mesh(worn[i % 4], rock[(i * 3) % 4], x, y, z, [s * kit.rr(0.95, 1.4), s * kit.rr(0.8, 1.15) * flat, s]); o.rotation.set(flat < 1 ? 0 : kit.r() * 3, kit.r() * 6, 0); cave.add(o); };
  for (let i = 0; i < 74; i++) { const a = (i / 74) * 6.283, r = kit.rr(12.5, 16.5), z = kit.rr(-24, -3), s = kit.rr(3, 5); if (Math.sin(a) < -0.5 && z > -8) continue; put(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.92 + 1.5, z, s, i); }
  for (let i = 0; i < 26; i++) put(kit.rr(-34, 34) + (i % 2 ? 10 : -10), kit.rr(-12, 24), kit.rr(-34, -24), kit.rr(5, 8), i);
  for (let i = 0; i < 26; i++) put((i % 2 ? 1 : -1) * kit.rr(10.6, 24), kit.rr(-8, -5.2), kit.rr(-8, 5), kit.rr(1.9, 3.2), i, 0.7);
  // Stone that has dripped from the roof, and grown up to meet it.
  const drip = [0, 1, 2].map((q) => lathe(kit, Array.from({ length: 13 }, (_, i): [number, number] => { const t = i / 12; return [(1 - t) ** 1.5 * (0.24 + 0.035 * Math.sin(t * 21 + q * 2)) + 0.008, -t]; }), 16));
  for (let i = 0; i < 46; i++) { const x = kit.rr(-22, 22), h = kit.rr(1.4, 5.6), z = kit.rr(-15, -4.5); cave.add(mesh(drip[i % 3], rock[i % 4], x, 11 - Math.abs(x) * 0.13 + kit.rr(0, 1.4), z, [h * kit.rr(0.55, 0.9), h, h * 0.7])); }
  for (let i = 0; i < 16; i++) { const h = kit.rr(1, 3.2), x = (i % 2 ? 1 : -1) * kit.rr(tall ? 5.4 : 9.4, 20); const o = mesh(drip[i % 3], rock[i % 4], x, -4.6, kit.rr(-9, -3), [h * 0.95, h, h * 0.95]); o.rotation.x = Math.PI; cave.add(o); }
  // The ledge.
  cave.add(mesh(worn[0], rock[0], seat.x, seat.y - 0.72, seat.z - 0.1, [2.5, 0.8, 1.35]), mesh(worn[1], rock[1], seat.x - 1.7, seat.y - 1.15, seat.z, [1.3, 0.9, 1.1]), mesh(worn[2], rock[2], seat.x + 1.8, seat.y - 1.2, seat.z, [1.4, 0.95, 1.1]), mesh(worn[3], rock[3], seat.x, seat.y - 2.4, seat.z - 0.6, [1.9, 1.7, 1.2]));
  scene.add(kit.bake(cave));
  // Still, dark water that shows the lamps.
  if (kit.fine) {
    const w = new Reflector(new T.PlaneGeometry(80, 34), { textureWidth: 1024, textureHeight: 768, color: 0x9fb0bd, clipBias: 0.003 }); w.rotation.x = -Math.PI / 2; w.position.set(0, -4.42, -4); scene.add(w); kit.keep(w); kit.keep(w.geometry);
    // Words are not mirrored: upside down they would only be in the way.
    const draw = w.onBeforeRender; w.onBeforeRender = (...a) => { const words = scene.children.filter((o) => o.visible && o.userData.words); words.forEach((o) => { o.visible = false; }); draw.apply(w, a); words.forEach((o) => { o.visible = true; }); };
  }
  const over = mesh(kit.keep(new T.PlaneGeometry(80, 34)), kit.mat('#0d2a38', { rough: 0.35, coat: 0.2, opacity: kit.fine ? 0.62 : 0.97 }), 0, -4.4, -4); over.rotation.x = -Math.PI / 2; over.castShadow = false; scene.add(over);

  const brass = metal(kit, '#dda84c', 0.24), iron = kit.mat('#23262b', { rough: 0.5, coat: 0.4 }), glass = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffe6bd', transparent: true, opacity: 0.28, roughness: 0.08, emissive: '#ffb45a', emissiveIntensity: 0.35 }));
  // A storm lantern: a tank, a glass with a flame in it, a cap and a wire handle.
  const lantern = (x: number, y: number, z: number, s: number, power: number) => {
    const b = group(mesh(lathe(kit, [[0, 0], [0.3, 0], [0.32, 0.05], [0.3, 0.2], [0.17, 0.27], [0.17, 0.32]], 28), iron), mesh(lathe(kit, [[0.16, 0.82], [0.19, 0.86], [0.13, 0.94], [0.13, 1.02], [0.17, 1.05], [0.1, 1.12], [0, 1.13]], 28), iron), ...[-1, 1].map((q) => mesh(kit.cap(0.018, 0.68, 6), iron, q * 0.27, 0.55, 0)), mesh(kit.ring(0.3, 0.013, Math.PI), iron, 0, 0.98, 0));
    const f = mesh(kit.sph, glowing(kit, '#ffcf80', 2), 0, 0.48, 0, [0.045, 0.115, 0.045]), gl = mesh(lathe(kit, [[0.15, 0.3], [0.22, 0.46], [0.22, 0.6], [0.15, 0.84]], 28), glass); f.castShadow = gl.castShadow = false;
    const g = group(kit.bake(b), gl, f); g.position.set(x, y, z); g.scale.setScalar(s); scene.add(g); return lamp(stage, '#ffad5c', power, [x, y + 0.6 * s, z + 0.7], 13);
  };
  const lamps = [lantern(seat.x - 1.75, seat.y - 0.12, seat.z + 0.35, 0.92, 20), ...(tall ? [lantern(5.4, -4.35, -3.6, 1.2, 22)] : [lantern(-10.1, -3.4, -3.4, 1.25, 22), lantern(10.5, -3.1, -3.8, 1.25, 22)])].map((l) => ({ l, power: l.intensity }));
  lamp(stage, '#8fb4ff', 90, [-3, 9, -19], 34);

  // A gramophone with a brass horn. It is the button that plays the sentence.
  const wood = kit.mat('#5a2c1a', { rough: 0.28, coat: 1 }), box = group(mesh(kit.box(1.16, 0.09, 0.98, 0.03), wood, 0, 0.045, 0), mesh(kit.box(1.02, 0.34, 0.86, 0.03), wood, 0, 0.26, 0), mesh(kit.box(1.12, 0.06, 0.94, 0.025), wood, 0, 0.45, 0), mesh(kit.cyl(0.4, 0.4, 0.03, 48), kit.mat('#101114', { rough: 0.35, coat: 0.7 }), 0, 0.5, 0.04), mesh(kit.cyl(0.13, 0.13, 0.034, 32), kit.mat('#a0362a', { rough: 0.6 }), 0, 0.501, 0.04), mesh(kit.cyl(0.015, 0.015, 0.09, 8), brass, 0, 0.53, 0.04));
  for (const r of [0.2, 0.26, 0.32, 0.37]) { const o = mesh(kit.ring(r, 0.0025), kit.mat('#3a3d44', { rough: 0.3 }), 0, 0.516, 0.04); o.rotation.x = Math.PI / 2; box.add(o); }
  const crank = mesh(kit.cap(0.022, 0.2, 8), brass, 0.6, 0.26, 0.1); crank.rotation.z = Math.PI / 2; box.add(crank, mesh(kit.cap(0.022, 0.2, 8), brass, 0.72, 0.17, 0.1), mesh(kit.cap(0.035, 0.09, 10), wood, 0.77, 0.06, 0.1)); box.children[box.children.length - 1].rotation.z = Math.PI / 2;
  const line = new T.CatmullRomCurve3([new T.Vector3(0.12, 0.53, 0.12), new T.Vector3(0.3, 0.6, -0.1), new T.Vector3(0.3, 0.74, -0.42), new T.Vector3(0.1, 1.0, -0.5), new T.Vector3(0.02, 1.1, -0.34)]), arm = mesh(kit.keep(new T.TubeGeometry(line, 40, 0.036, 12)), brass); box.add(arm, lying(mesh(kit.cyl(0.075, 0.075, 0.05, 24), brass, 0.1, 0.55, 0.14), 'z'));
  const bell = mesh(kit.keep(new T.LatheGeometry(Array.from({ length: 26 }, (_, i) => { const t = i / 25; return new T.Vector2(0.036 + 0.1 * t + 0.56 * t ** 3.4, t * 1.02); }), 48)), kit.keep(new T.MeshPhysicalMaterial({ color: '#e0ad55', metalness: 1, roughness: 0.27, envMapIntensity: 4, side: T.DoubleSide })), 0.02, 1.1, -0.34), lip = mesh(kit.ring(0.694, 0.022), brass, 0, 1.02, 0); lip.rotation.x = Math.PI / 2; bell.add(lip); bell.rotation.set(1.12, 0, -0.3, 'YXZ'); box.add(bell);
  const player = new T.Group(); player.add(kit.bake(box)); player.rotation.y = 0.12;
  const flat = (w: number) => { const r = 0.5, s = new T.Shape(), x = Math.max(0.001, w / 2 - r); s.absarc(-x, 0, r, Math.PI / 2, Math.PI * 1.5, false); s.absarc(x, 0, r, -Math.PI / 2, Math.PI / 2, false); return s; };
  const rim = kit.keep(new T.MeshBasicMaterial({ color: '#f2c987', toneMapped: false }));
  return {
    pal: nobody(), shell: player, at: { x: 0, y: -0.02, z: 0.15 }, beat: 0.012, mouth: { x: 0.12, y: 1.5, z: 0.9 }, party: 0, dot: '#ffc27a',
    board: { face: '#20262e', edge: '#454d57', ink: '#fbf1dc', gap: '#f0b45a', square: true }, shown: ['#ffffff', '#f0b45a'], plate: { wood: '#1b1512', edge: '#c9974a', ink: '#ffe3b3' }, waves: '#ffd9a0', ripple: '#2f5160', sparks: ['#ffd9a0', '#ffe8c4', '#cfe0ff'], tones: ['#1d3446', '#2c2f4a', '#23403f', '#3a2f3c', '#31363f'], ink: '#fff6e4',
    // Smoked glass with a thin line of light round it.
    bubble: (w, h, c) => {
      const skin = new T.Mesh(kit.cap(h * 0.41, Math.max(0.01, w * 0.97 - h * 0.82), 28), kit.mat(c, { rough: 0.12, coat: 1, glow: c, glowBy: 0.25, opacity: 0.9 })); skin.rotation.z = Math.PI / 2; skin.scale.z = 0.4; skin.renderOrder = 1;
      const s = flat((w * 0.97) / (h * 0.82)), hole = new T.Path(flat(((w * 0.97) / (h * 0.82) - 0.05) / 0.95).getPoints(24).map((q) => q.multiplyScalar(0.95))); s.holes.push(hole);
      const line2 = new T.Mesh(kit.keep(new T.ShapeGeometry(s, 24)), rim); line2.scale.setScalar(h * 0.82); line2.position.z = h * 0.17; line2.renderOrder = 2; return { skin, shine: line2 };
    },
    tick: (g, still) => lamps.forEach(({ l, power }, i) => { l.intensity = power * (1 + still * 0.05 * (Math.sin(g * 9 + i * 2) + Math.sin(g * 13.7 + i))); }),
  };
}
