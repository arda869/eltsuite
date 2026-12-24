import * as T from 'three';
import { at, group, mesh, type Kit, type Pal, type V3 } from './kit';
import type { Stage } from './stage';

// The grown-up look of the word games: a river in a city at night (Word bridge), a theatre's stage (Pop-ups) and the
// streets from above (Maze run). Only what is seen: where things stand, what they do and when is in each game's own
// file, the same for both looks.

/** Muted colours that cream letters are easy to read on. */
export const DEEP = ['#8c2f3f', '#1f5f63', '#8a5a1c', '#2f4c82', '#643f74', '#2f6646', '#8a4426'];
const glow = (kit: Kit, c: string, by: number) => kit.mat(c, { rough: 1, coat: 0, glow: c, glowBy: by });
const lamp = (stage: Stage, c: string, power: number, p: V3, far: number) => { const l = new T.PointLight(c, power, far, 1.7); l.position.set(...p); stage.scene.add(l); return l; };
const plain = (kit: Kit, w: number, h: number, d: number) => kit.keep(new T.BoxGeometry(w, h, d));
/** It stands where one of our friends does in the other look, so it answers the same calls. */
const asPal = (g: T.Group): Pal => Object.assign(g, { arms: () => {}, look: () => {}, blink: () => {} }) as Pal;

/** A small car, its front towards us: 1.3 long, 0.75 high. `chaser`: a dark van with red lights. */
export function car(kit: Kit, chaser = false): Pal {
  const g = new T.Group(), dark = kit.mat('#17161d', { rough: 0.5, coat: 0.3 }), paint = kit.mat(chaser ? '#54202e' : '#f0b23e', { rough: 0.26, coat: 1 }), glass = kit.mat('#1a2740', { rough: 0.08, coat: 1 }), wheel = kit.cyl(0.15, 0.15, 0.1, 20), hub = kit.cyl(0.07, 0.07, 0.11, 14), steel = kit.mat('#c9ccd4', { rough: 0.3 });
  if (chaser) {
    g.add(mesh(kit.box(0.7, 0.5, 1.2, 0.1), paint, 0, 0.42, 0), mesh(kit.box(0.6, 0.2, 0.06, 0.03), glass, 0, 0.55, 0.59), mesh(kit.box(0.72, 0.06, 1.22, 0.02), dark, 0, 0.22, 0));
    for (const s of [-1, 1]) g.add(mesh(kit.box(0.04, 0.2, 0.34, 0.02), glass, s * 0.345, 0.54, 0.34));
    g.add(mesh(kit.box(0.44, 0.09, 0.14, 0.04), glow(kit, '#ff3b4e', 2.4), 0, 0.72, 0.18));
  } else {
    g.add(mesh(kit.box(0.68, 0.25, 1.3, 0.11), paint, 0, 0.3, 0), mesh(kit.box(0.58, 0.27, 0.7, 0.1), glass, 0, 0.51, -0.06), mesh(kit.box(0.54, 0.08, 0.5, 0.04), paint, 0, 0.64, -0.08), mesh(kit.box(0.7, 0.05, 1.32, 0.02), dark, 0, 0.2, 0));
    for (const s of [-1, 1]) g.add(mesh(kit.box(0.035, 0.24, 0.05, 0.01), paint, s * 0.285, 0.51, -0.08));
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.38, 0.38]) { const w = mesh(wheel, dark, s * 0.32, 0.15, z), h = mesh(hub, steel, s * 0.325, 0.15, z); w.rotation.z = h.rotation.z = Math.PI / 2; g.add(w, h); }
    g.add(mesh(kit.ball, glow(kit, chaser ? '#ff8f7a' : '#fff1cc', 2.6), s * 0.22, 0.32, chaser ? 0.6 : 0.64, [0.075, 0.06, 0.04]), mesh(kit.box(0.14, 0.06, 0.04, 0.015), glow(kit, '#ff3b4e', 1.4), s * 0.22, 0.34, chaser ? -0.6 : -0.65));
  }
  return asPal(group(kit.bake(g)));
}

/** A row of tall houses, some windows lit: from x0 to x1, standing at y 0. */
function houses(kit: Kit, x0: number, x1: number, z: number, low: number, high: number) {
  const g = new T.Group(), walls = ['#3d3654', '#2d3b5c', '#4a3549', '#27404f', '#453d5a', '#31355a'], lit = ['#ffc98a', '#ffdca8', '#ffb06a'].map((c) => glow(kit, c, 0.5)), off = kit.mat('#151a33', { rough: 0.3, coat: 0.6 }), top = kit.mat('#1b1c33', { rough: 0.8, coat: 0 }), win = plain(kit, 0.5, 0.72, 0.06);
  for (let x = x0, i = 0; x < x1; i++) {
    const w = kit.rr(2.8, 4.4), h = kit.rr(low, high), cx = x + w / 2, d = z + kit.rr(-0.6, 0.6), n = Math.max(1, Math.floor((w - 0.4) / 0.86)), front = d + 1.53;
    g.add(mesh(plain(kit, w - 0.05, h, 3), kit.mat(walls[i % walls.length], { rough: 0.95, coat: 0 }), cx, h / 2, d), mesh(plain(kit, w + 0.12, 0.2, 3.2), top, cx, h, d));
    if (i % 3 === 0) g.add(mesh(kit.cone(w * 0.36, 1.5, 4), top, cx, h + 0.8, d)); else if (i % 3 === 1) g.add(mesh(plain(kit, 0.4, 0.8, 0.4), top, cx + w * 0.25, h + 0.4, d));
    for (let r = 0; r < Math.floor((h - 1) / 1.3); r++) for (let k = 0; k < n; k++) g.add(mesh(win, kit.r() > 0.52 ? lit[(i + r + k) % 3] : off, cx + (k - (n - 1) / 2) * 0.86, 1.1 + r * 1.3, front));
    x += w;
  }
  g.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  return kit.bake(g);
}
const stars = (kit: Kit, n: number, place: () => V3, size: number) => { const g = kit.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: n }, place).flat(), 3)); return new T.Points(g, kit.keep(new T.PointsMaterial({ color: '#dfe4ff', size, fog: false }))); };
/** A street lamp, its foot at y 0. */
const lampPost = (kit: Kit, h: number) => { const iron = kit.mat('#23222c', { rough: 0.5, coat: 0.5 }); return group(mesh(kit.cyl(0.035, 0.06, h, 12), iron, 0, h / 2, 0), mesh(kit.cyl(0.1, 0.13, 0.16, 16), iron, 0, 0.08, 0), mesh(kit.sph, glow(kit, '#ffe0ac', 1.7), 0, h + 0.1, 0, 0.15)); };

/** Word bridge: two quays with a river between, houses along the far bank and what they leave in the water. */
export function river(stage: Stage) {
  const { scene, kit } = stage;
  scene.add(kit.sky('#1a2358', '#6a5a9c', '#d98a6a', { dir: [0.35, 0.05, -1], color: '#ff9d6b', power: 0.6 }));
  scene.fog = new T.Fog('#2b3264', 40, 120);
  stage.light('#ffe0bd', 2.1, [6, 11, 9], '#8fa2ea', '#3a3050', 1.25, 13);
  const stone = kit.mat('#6f6a7c', { rough: 0.9, coat: 0 }), pale = kit.mat('#a39cab', { rough: 0.85, coat: 0 }), joint = kit.mat('#565164', { rough: 0.95, coat: 0 }), iron = kit.mat('#23222c', { rough: 0.5, coat: 0.5 });
  /** `side`: which way its water is. `top`: how high it is walked on. */
  const quay = (side: 1 | -1, top: number, edge: number, posts: number[]) => {
    const L = 16, mid = side * (edge - L / 2), walk = group(mesh(kit.box(L, 0.22, 5, 0.05), pale, mid, top - 0.11, -1.2), mesh(kit.box(L, 0.1, 0.16, 0.03), joint, mid, top - 0.02, 1.15));
    for (const x of posts) walk.add(at(lampPost(kit, 1.9), side * x, top, -1.6));
    // Rails along the back, and two bollards at the water.
    for (const y of [0.34, 0.6]) { const r = mesh(kit.cap(0.025, L - 1, 6), iron, mid, top + y, -2.4); r.rotation.z = Math.PI / 2; walk.add(r); }
    for (let i = 0; i < 14; i++) walk.add(mesh(kit.cyl(0.03, 0.03, 0.62, 8), iron, side * (edge - 0.6 - i * 1.1), top + 0.31, -2.4));
    const wall = new T.Group(); wall.add(mesh(kit.box(L - 0.16, 1, 4.6, 0.02), stone, mid, -0.5, -1.2));
    const g = group(kit.bake(walk)), w = group(kit.bake(wall)); w.position.y = top - 0.2;
    // Courses of stone, drawn on the face.
    for (let r = 1; r < 12; r++) { const line = mesh(plain(kit, L - 0.2, 0.05, 0.04), joint, mid, -r * 0.55, 1.12); line.castShadow = false; w.userData[r] = line; g.add(line); line.position.y = top - 0.2 - r * 0.55; }
    g.add(w); g.userData.wall = (deep: number) => { w.scale.y = deep; for (let r = 1; r < 12; r++) (w.userData[r] as T.Mesh).visible = r * 0.55 < deep - 0.1; };
    scene.add(g); return g;
  };
  const near = quay(1, 0.55, 2.68, [0.4, -3.6]), far = quay(-1, 0.67, 2.88, [-1.0, -5]);
  // The way on: an arch with a lamp, where the other look has its gate and star.
  const gate = kit.bake(group(mesh(kit.cyl(0.06, 0.08, 1.7, 16), iron, -0.62, 0.85, 0), mesh(kit.cyl(0.06, 0.08, 1.7, 16), iron, 0.62, 0.85, 0), mesh(kit.ring(0.62, 0.055, Math.PI), iron, 0, 1.68, 0)));
  const star = kit.star(0.3, '#ffdf9a', 1.5); star.position.set(0, 1.78, 0); gate.add(star);
  at(gate, -1.35, 0.67, -0.5, -0.35); far.add(gate);
  // The far bank, and the same upside down under the water.
  const low = new T.Group(), high = new T.Group(), bank = group(houses(kit, -46, 46, -27, 5.5, 11), houses(kit, -46, 46, -34, 9, 15)), under = bank.clone();
  const wall = mesh(plain(kit, 120, 1.3, 2), stone, 0, 0.1, -24.2); wall.castShadow = false; under.scale.y = -1; low.add(bank, wall, under);
  for (let i = -9; i <= 9; i++) for (const s of [1, -1]) { const b = mesh(kit.ball, glow(kit, '#ffd9a0', 1.6), i * 4.6 + 1, s * 2.1, -23.4, [0.16, s > 0 ? 0.16 : 0.42, 0.16]); b.castShadow = false; low.add(b); }
  const water = mesh(kit.keep(new T.PlaneGeometry(160, 70)), kit.mat('#16204a', { rough: 1, coat: 0, opacity: 0.66 }), 0, 0, 2); water.rotation.x = -Math.PI / 2; water.castShadow = false; low.add(water);
  const deep = mesh(kit.keep(new T.PlaneGeometry(260, 120)), kit.mat('#101634', { rough: 1, coat: 0 }), 0, -16, -40); deep.castShadow = false; low.add(deep);
  // Light on the ripples.
  const ripple = kit.keep(new T.InstancedMesh(plain(kit, 1, 0.012, 0.05), kit.mat('#ffcf96', { rough: 1, coat: 0, glow: '#ffb871', glowBy: 0.5, opacity: 0.34 }), 150)), o = new T.Object3D();
  for (let i = 0; i < 150; i++) { const z = kit.rr(-22, 6); o.position.set(kit.rr(-30, 30), 0.02, z); o.scale.set(kit.rr(0.3, 1.5), 1, 1 - z * 0.05); o.updateMatrix(); ripple.setMatrixAt(i, o.matrix); }
  low.add(ripple);
  high.add(stars(kit, 260, () => [kit.rr(-70, 70), kit.rr(12, 60), -90], 0.32)); const moon = mesh(kit.sph, glow(kit, '#fff0d0', 1.1), 15, 21, -80, 2.4); moon.castShadow = false; high.add(moon);
  scene.add(low, high);
  // What the loose letters stand on: a wooden rack for each row, with a brass edge.
  const wood = kit.mat('#4a3226', { rough: 0.6, coat: 0.4 }), edge = kit.mat('#d2a052', { rough: 0.3, coat: 1 });
  const rack = (wide: number, k: number) => group(mesh(kit.box(wide, 0.2 * k, 1.5 * k, 0.05 * k), wood, 0, -0.66 * k, 0.1 * k), mesh(kit.box(wide - 0.1 * k, 0.05 * k, 0.04 * k, 0.015 * k), edge, 0, -0.66 * k, 0.86 * k));
  /** The cable over one row of the bridge, with a hanger to each place. Its middle is the row's. */
  const cable = (n: number, step: number) => {
    const g = new T.Group(), half = (n * step) / 2, sag = (x: number) => 1.12 + 0.72 * (x / half) ** 2, pts = Array.from({ length: 25 }, (_, i) => { const x = -half + (i / 24) * 2 * half; return new T.Vector3(x, sag(x), 0); });
    g.add(mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 48, 0.032, 6)), pale));
    for (let i = 0; i <= n; i++) { const x = -half + i * step, h = sag(x); g.add(mesh(kit.cyl(0.013, 0.013, h - 0.4, 5), pale, x, 0.4 + (h - 0.4) / 2, 0)); }
    for (const s of [-1, 1]) g.add(mesh(kit.cyl(0.05, 0.07, 2, 12), iron, s * half, 0.92, 0), mesh(kit.ball, glow(kit, '#ffe0ac', 1.7), s * half, 1.96, 0, 0.09));
    g.position.z = -0.52; return g;
  };
  return { near, far, gate, star, low, high, base: undefined, rack, cable };
}

/** Pop-ups: a stage with a curtain, and brass-ringed traps where the other look has burrows. */
export function theatre(stage: Stage, holes: [number, number][]) {
  const { scene, kit } = stage;
  scene.background = new T.Color('#120b10'); scene.fog = new T.Fog('#160d12', 60, 110);
  stage.light('#ffdcae', 1.7, [-5, 12, 8], '#9a86b0', '#3b2418', 0.8, 12);
  const still = new T.Group(), boards = ['#4a2d1d', '#533422', '#412718'].map((c) => kit.mat(c, { rough: 0.7, coat: 0.15 })), brass = kit.keep(new T.MeshPhysicalMaterial({ color: '#e0ab57', metalness: 1, roughness: 0.28, envMapIntensity: 4.5 })), pit = kit.mat('#0b0709', { rough: 1, coat: 0 });
  for (let i = -46; i < 46; i++) { const b = mesh(plain(kit, 0.53, 0.1, 30), boards[(i * 7 + 700) % 3], i * 0.54 + 0.27, -0.05, 3); b.castShadow = false; still.add(b); }
  holes.forEach(([x, z], i) => {
    const rim = mesh(kit.ring(1.06, 0.1), brass, x, 0.03, z); rim.rotation.x = Math.PI / 2; still.add(rim);
    const dark = mesh(kit.cyl(1.04, 1.04, 0.03, 48), pit, x, 0.012, z); dark.castShadow = false; still.add(dark);
    // Its number, for the keyboard.
    still.add(mesh(kit.box(0.46, 0.09, 0.4, 0.04), brass, x + 1.08, 0.05, z + 0.72)); const n = kit.words(String(i + 1), 1, '#2a1a10'); n.scale.setScalar(0.34); n.position.set(x + 1.08, 0.105, z + 0.72); n.rotation.x = -Math.PI / 2; scene.add(n);
  });
  // The curtain, in deep folds, and one at each side.
  const cloth = kit.mat('#7d1f2c', { rough: 0.85, coat: 0, sheen: '#ff9a8a', double: true }), fold = (w: number, h: number) => { const g = kit.keep(new T.PlaneGeometry(w, h, Math.round(w * 9), 1)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 3.1) * 0.34 + Math.sin(x * 1.3 + 1) * 0.16); } g.computeVertexNormals(); return g; };
  scene.add(mesh(fold(56, 13), cloth, 0, 6.4, -7.4));
  for (const s of [-1, 1]) { const side = mesh(fold(9, 13), cloth, s * 13.5, 6.4, -3.2); side.rotation.y = -s * 0.5; scene.add(side); }
  // Footlights along the front of the stage, and small lights along its back.
  for (let i = -8; i <= 8; i++) { still.add(mesh(kit.box(0.5, 0.2, 0.34, 0.06), kit.mat('#1a1418', { rough: 0.5 }), i * 1.5, 0.1, 6.4)); const b = mesh(kit.sph, glow(kit, '#ffdba0', 1.5), i * 1.5, 0.2, 6.26, [0.17, 0.1, 0.1]); b.castShadow = false; still.add(b); }
  scene.add(kit.bake(still));
  // A pool of light round each trap.
  const c = document.createElement('canvas'); c.width = c.height = 128; const x2 = c.getContext('2d')!, r = x2.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, 'rgba(255,170,84,.8)'); r.addColorStop(0.55, 'rgba(255,140,60,.3)'); r.addColorStop(1, 'rgba(255,130,50,0)'); x2.fillStyle = r; x2.fillRect(0, 0, 128, 128);
  const pool = kit.keep(new T.MeshBasicMaterial({ map: kit.keep(new T.CanvasTexture(c)), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.4, fog: false })), flat = kit.keep(new T.PlaneGeometry(4.6, 4.6));
  holes.forEach(([x, z]) => { const p = new T.Mesh(flat, pool); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.022, z + 0.1); scene.add(p); });
  lamp(stage, '#ffb070', 34, [-8, 5, -4.4], 13); lamp(stage, '#ffb070', 34, [8, 5, -4.4], 13);
}
/** What comes up through a trap: a stage lamp. A clear bulb with its wire glowing in it, a brass collar with its
 * screw and a cap, on a stem. Each bulb's glass has a tint of its own. */
export function stageLamp(kit: Kit, i: number): Pal {
  const tint = ['#ffe9c4', '#ffd7a0', '#f6e3ff', '#d9f2ff', '#ffe08f'][i % 5], brass = kit.keep(new T.MeshPhysicalMaterial({ color: '#e0ab57', metalness: 1, roughness: 0.26, envMapIntensity: 4.5 })), wire = glow(kit, '#ffb14a', 3.2), stem = kit.mat('#4a3a2a', { rough: 0.4, coat: 0.6 });
  const glass = kit.keep(new T.MeshPhysicalMaterial({ color: tint, transparent: true, opacity: 0.24, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3, depthWrite: false, side: T.DoubleSide }));
  // The bulb: round above, narrow where it goes into its collar.
  const pear = kit.keep(new T.LatheGeometry([[0.14, 0], [0.15, 0.06], [0.2, 0.15], [0.3, 0.27], [0.355, 0.42], [0.345, 0.55], [0.28, 0.67], [0.17, 0.745], [0.07, 0.775], [0, 0.78]].map(([x, y]) => new T.Vector2(x, y)), 40));
  const g = group(mesh(kit.cyl(0.06, 0.08, 0.7, 16), brass, 0, 0.28, 0), mesh(kit.cyl(0.21, 0.24, 0.06, 28), brass, 0, 0.6, 0), mesh(kit.cyl(0.16, 0.19, 0.17, 28), brass, 0, 0.72, 0));
  for (const y of [0.67, 0.72, 0.77]) { const r = mesh(kit.ring(0.178, 0.018), brass, 0, y, 0); r.rotation.x = Math.PI / 2; g.add(r); }
  g.add(mesh(kit.cyl(0.035, 0.06, 0.2, 12), stem, 0, 0.88, 0));
  // Two posts, and the wire up and down between them.
  const zig = Array.from({ length: 9 }, (_, k) => new T.Vector3(-0.17 + (k / 8) * 0.34, k % 2 ? 1.31 : 1.1, 0));
  g.add(mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(zig, false, 'catmullrom', 0.35), 80, 0.017, 8)), wire));
  for (const s of [-1, 1]) { const p = mesh(kit.cap(0.011, 0.24, 6), stem, s * 0.105, 0.99, 0); p.rotation.z = -s * 0.5; g.add(p); }
  const bulb = mesh(pear, glass, 0, 0.79, 0); bulb.castShadow = false; bulb.renderOrder = 1;
  g.add(bulb, mesh(kit.cyl(0.03, 0.05, 0.05, 12), brass, 0, 1.585, 0)); g.position.z = -0.05;
  return asPal(group(g));
}
/** The lamp's light on the board below it: brightest at the top, in the middle. */
export function litBy(kit: Kit, w: number, h: number) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d')!; x.scale(1, 0.55); const r = x.createRadialGradient(128, 0, 4, 128, 0, 150); r.addColorStop(0, 'rgba(255,214,140,.62)'); r.addColorStop(0.5, 'rgba(255,196,110,.24)'); r.addColorStop(1, 'rgba(255,190,100,0)'); x.fillStyle = r; x.fillRect(0, 0, 256, 176);
  const o = new T.Mesh(kit.keep(new T.PlaneGeometry(w, h)), kit.keep(new T.MeshBasicMaterial({ map: kit.keep(new T.CanvasTexture(c)), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false })));
  o.position.z = 0.106; o.renderOrder = 1; return o;
}

/** Maze run: the streets from above, at night. */
export function streets(stage: Stage, walls: [number, number][], ways: [number, number][]) {
  const { scene, kit } = stage;
  scene.background = new T.Color('#0c1024'); scene.fog = new T.Fog('#0c1024', 74, 108);
  stage.light('#bccaff', 1.35, [-5, 13, 5], '#8b9cdf', '#3a2f4a', 1.25, 11);
  const still = new T.Group(), roofs = ['#4b4666', '#3c4c6f', '#574258', '#35525f'].map((c) => kit.mat(c, { rough: 0.9, coat: 0 })), tops = ['#5e5880', '#4c5f8a', '#6b5370', '#446878'].map((c) => kit.mat(c, { rough: 0.9, coat: 0 })), lit = ['#ffc98a', '#ffe0b0', '#ffb06a'].map((c) => glow(kit, c, 0.85)), off = kit.mat('#171c36', { rough: 0.4, coat: 0.4 }), dash = kit.mat('#c9cfe6', { rough: 0.9, coat: 0 }), vent = kit.mat('#8d93ad', { rough: 0.7 });
  still.add(mesh(kit.box(12.4, 1.1, 11.6, 0.12), kit.mat('#252a44', { rough: 0.95, coat: 0 }), 0, -0.62, 0), mesh(kit.box(11.4, 0.22, 7.4, 0.05), kit.mat('#5a6080', { rough: 0.95, coat: 0 }), 0, -0.13, 0));
  const road = plain(kit, 1.001, 0.06, 1.001), black = kit.mat('#2c3150', { rough: 0.85, coat: 0.15 }), line = plain(kit, 0.05, 0.012, 0.24), across = plain(kit, 0.24, 0.012, 0.05), open = new Set(ways.map(([x, z]) => `${x},${z}`));
  for (const [x, z] of ways) {
    const o = mesh(road, black, x, 0, z); o.castShadow = false; still.add(o);
    if (open.has(`${x + 1},${z}`)) still.add(mesh(across, dash, x + 0.5, 0.034, z)); if (open.has(`${x},${z + 1}`)) still.add(mesh(line, dash, x, 0.034, z + 0.5));
  }
  // Low enough that the car above a block is never behind it.
  const pane = plain(kit, 0.18, 0.17, 0.02);
  walls.forEach(([x, z], i) => {
    const h = 0.32 + ((i * 5) % 4) * 0.025, k = (i * 3) % 4;
    still.add(mesh(kit.box(0.92, h, 0.92, 0.04), roofs[k], x, h / 2, z), mesh(kit.box(0.8, 0.06, 0.8, 0.02), tops[k], x, h + 0.01, z));
    for (const px of [-0.28, 0, 0.28]) still.add(mesh(pane, kit.r() > 0.3 ? lit[i % 3] : off, x + px, 0.18, z + 0.465));
    if (i % 3) still.add(mesh(kit.box(0.2, 0.08, 0.2, 0.02), vent, x + kit.rr(-0.2, 0.2), h + 0.07, z + kit.rr(0, 0.2))); else still.add(mesh(kit.cyl(0.13, 0.13, 0.08, 16), vent, x + 0.14, h + 0.07, z + 0.1));
  });
  // The rest of the city, lower down and darker, as far as any screen shows.
  const town = new T.Group(), far = ['#262c4c', '#2c2a48', '#212f4a'].map((c) => kit.mat(c, { rough: 1, coat: 0 })), small = plain(kit, 0.3, 0.26, 0.02);
  town.add(mesh(plain(kit, 90, 0.2, 90), kit.mat('#141931', { rough: 1, coat: 0 }), 0, -3.6, 0));
  for (let i = -12; i <= 12; i++) for (let k = -13; k <= 11; k++) {
    const x = i * 2.35 + kit.rr(-0.15, 0.15), z = k * 2.5; if (Math.abs(x) < 7.5 && Math.abs(z) < 7.2) continue;
    const w = kit.rr(1.4, 1.8), h = kit.rr(0.9, 2.5), d = kit.rr(1.3, 1.7); town.add(mesh(plain(kit, w, h, d), far[(i + k + 40) % 3], x, -3.5 + h / 2, z));
    for (let r = 0; r < Math.floor(h / 0.5); r++) for (const p of [-0.45, 0, 0.45]) if (kit.r() > 0.5) town.add(mesh(small, lit[(i + r + 30) % 3], x + p, -3.2 + r * 0.5, z + d / 2 + 0.02));
  }
  town.traverse((o) => { o.castShadow = false; });
  scene.add(kit.bake(still), kit.bake(town));
}
