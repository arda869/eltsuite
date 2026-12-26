import * as T from 'three';
import { CARD, PRIZES, SAFE, SCENE, SPOT, full, quiz, short, type Quiz } from '../prize';
import type { World } from '../world';
import { lamp, spot, wet } from './adult';
import { face, metal, turned, glassy } from './classic';
import { COLOURS, group, mesh, type Kit, type Words } from './kit';
import type { Stage } from './stage';

// Top prize and Double or nothing. In both, four answers stand along the front, and what is behind them shows how far you have come.

type Look = { card: string; board: string; edge: string; ink: string; chip: string; chipInk: string; right: string; wrong: string; metal?: boolean };
const TOY: Look = { card: '#fff3dd', board: '#ffffff', edge: '#ffffff', ink: '#43264a', chip: '', chipInk: '#ffffff', right: '#b6efb0', wrong: '#ffc9c4' };
const NIGHT: Look = { card: '#0f1014', board: '#1c4f4b', edge: '#d9a550', ink: '#fff3dc', chip: '#d9a550', chipInk: '#1d1410', right: '#1f6b45', wrong: '#5a1d24', metal: true };
const CHIPS = ['#ff5f6d', '#2f9bff', '#ffa62b', '#35c26b'];

/** Brass and gold that stay bright where nothing but the dark is round them. */
const shine = (kit: Kit, c: string, glow = 0.22) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.6, emissive: c, emissiveIntensity: glow }));
/** The four answers, standing at the front of the frame and facing whoever plays. */
function answers(stage: Stage, q: Quiz, look: Look) {
  const { kit, cam, scene } = stage, D = 9, high = 2 * D * Math.tan((cam.fov * Math.PI) / 360), wide = high * cam.aspect, near = (g: T.Object3D) => { g.position.lerp(cam.position, 0.6); g.scale.multiplyScalar(0.4); return g; }, W = wide * 0.45, H = high * 0.112;
  const back = kit.box(W + 0.1, H + 0.1, 0.16, look.metal ? 0.05 : 0.2), front = kit.box(W, H, 0.2, look.metal ? 0.03 : 0.17), edge = look.metal ? shine(kit, '#d9a34a') : null;
  // One card for the question and its answers, so they are read first and together.
  const card = kit.keep(new T.MeshBasicMaterial({ color: look.card, toneMapped: false })), sheet = mesh(kit.keep(new T.PlaneGeometry(wide * 1.2 * 1.03, high * (1.1 - CARD) * 1.03)), card, 0, 0, 0); sheet.castShadow = false; near(pin(stage, sheet, 0.5, (CARD + 1.1) / 2, D * 1.03));
  if (edge) { const line = mesh(kit.box(wide * 1.2, 0.025, 0.02, 0.005), edge); line.castShadow = false; near(pin(stage, line, 0.5, CARD, D)); }
  const all = [0, 1, 2, 3].map((i) => {
    const m = kit.keep(new T.MeshPhysicalMaterial({ color: look.board, roughness: look.metal ? 0.35 : 0.5, clearcoat: look.metal ? 0.8 : 0.4, emissive: look.board, emissiveIntensity: look.metal ? 0.25 : 0.4 }));
    const f = face(stage, W * 0.78, H * 0.9, look.ink), g = group(mesh(back, edge ?? kit.toy(CHIPS[i]), 0, 0, -0.03), mesh(front, m), f); f.position.set(W * 0.065, 0, 0.115);
    const chip = mesh(kit.cyl(H * 0.34, H * 0.34, 0.12, 40), edge ?? kit.toy(CHIPS[i]), -W / 2 + H * 0.52, 0, 0.1), l = kit.words('abcd'[i], 1, look.chipInk); chip.rotation.x = Math.PI / 2; l.scale.setScalar(H * 0.56); l.position.set(-W / 2 + H * 0.52, 0, 0.175); g.add(chip, l);
    const { x, y } = SPOT(i);
    g.position.set((x - 0.5) * wide, (0.5 - y) * high, -D).applyMatrix4(cam.matrixWorld); g.quaternion.setFromRotationMatrix(cam.matrixWorld); scene.add(near(g)); return { g, f, m, word: '' };
  }), plain = new T.Color(look.board), right = new T.Color(look.right), wrong = new T.Color(look.wrong);
  return () => all.forEach((a, i) => {
    const o = q.options[i] ?? '', bad = q.tried.includes(o); if (a.word !== o) { a.word = o; a.f.set({ w: o }); }
    const c = q.over && o === q.answer ? right : bad ? wrong : plain; a.m.color.copy(c); a.m.emissive.copy(c); a.m.emissiveIntensity = q.over && o === q.answer ? 0.55 : look.metal ? 0.25 : 0.4; a.f.dim(bad || (q.over && o !== q.answer) ? 0.5 : 1);
  });
}
/** Something standing at this place in the frame, this far from the camera. */
const pin = (stage: Stage, g: T.Object3D, x: number, y: number, far: number) => { const { cam } = stage, high = 2 * far * Math.tan((cam.fov * Math.PI) / 360); g.position.set((x - 0.5) * high * cam.aspect, (0.5 - y) * high, -far).applyMatrix4(cam.matrixWorld); g.quaternion.setFromRotationMatrix(cam.matrixWorld); stage.scene.add(g); return g; };
const text = (kit: Kit, s: string, aspect: number, ink: string, w: number, x: number, y: number, z: number): Words => { const t = kit.words(s, aspect, ink); t.scale.setScalar(w); t.position.set(x, y, z); return t; };

/** A gold cup on its foot, about 1.7 high. */
function cup(kit: Kit, gold: T.Material, dark: T.Material) {
  const g = group(mesh(turned(kit, [[0, 0], [0.42, 0], [0.42, 0.07], [0.3, 0.14], [0.1, 0.22], [0.075, 0.42], [0.14, 0.5], [0.09, 0.58], [0.2, 0.66], [0.44, 0.86], [0.54, 1.16], [0.56, 1.48], [0.6, 1.52], [0.56, 1.55], [0.5, 1.5], [0.46, 1.15], [0.3, 0.86], [0, 0.78]], 72), gold), mesh(kit.box(0.98, 0.26, 0.98, 0.05), dark, 0, -0.13, 0));
  for (const s of [-1, 1]) { const c = new T.CubicBezierCurve3(new T.Vector3(s * 0.52, 1.38, 0), new T.Vector3(s * 1.02, 1.5, 0), new T.Vector3(s * 0.92, 0.86, 0), new T.Vector3(s * 0.38, 0.86, 0)); g.add(mesh(kit.keep(new T.TubeGeometry(c, 40, 0.05, 14)), gold)); }
  return g;
}

/** Young learner: big toy steps go up through the clouds to a golden cup, and one of our friends climbs them. */
export function stairsWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { q, world } = quiz(api);
  stage.frame([[-6, -1.75, 0], [5.6, 3.75, 0]], [0, 0.12, 1], SCENE);
  scene.add(kit.sky('#2f8fe6', '#a9e0ff', '#e8f6ff', { dir: [-0.6, 0.5, -0.7], color: '#fff3cc', power: 0.6 })); scene.fog = new T.Fog('#cfeefb', 40, 100);
  stage.light('#fff0cc', 3, [-6, 11, 9], '#d5eeff', '#a5b8d8', 1.1, 12);
  // A rainbow comes down behind the cup.
  ['#ff6f7d', '#ffa14a', '#ffd93e', '#5ccf8a', '#4aa8f0', '#a07cf0'].forEach((c, k) => { const o = mesh(kit.keep(new T.TorusGeometry(7.9 - k * 0.42, 0.22, 14, 120)), kit.mat(c, { rough: 0.8, coat: 0, glow: c, glowBy: 0.25 }), 0.4, -4.4, -6); o.castShadow = false; scene.add(o); });
  const tops = PRIZES.map((_, i) => [-5.25 + i * 1.09, -1.02 + i * 0.315] as const), still = new T.Group(), nums: Words[] = [], shell = kit.box(1.05, 5, 1.7, 0.15);
  tops.forEach(([x, y], i) => {
    still.add(mesh(shell, kit.toy(COLOURS[i % 7]), x, y - 2.5, 0));
    const n = text(kit, short(PRIZES[i]), 1.9, '#ffffff', 0.94, x, y - 0.38, 0.862); nums.push(n); scene.add(n);
    if (SAFE.includes(i)) { const s = kit.star(0.22); s.position.set(x, y - 0.95, 0.9); scene.add(s); }
  });
  scene.add(kit.bake(still));
  const last = tops[9], prize = cup(kit, shine(kit, '#ffc22e', 0.28), kit.toy('#7a4bd6')); prize.scale.setScalar(0.86); prize.position.set(last[0], last[1] + 0.22, 0); scene.add(prize);
  // Clouds: some behind, some that hide the feet of the steps.
  const cm = kit.cloudMat('#ffffff', 0.25); for (const [x, y, z, w] of [[-8, 4.4, -9, 2.1], [7.6, 4.6, -10, 2], [-9.5, -0.6, -7, 2.4], [10.5, 0.2, -8, 2.6], [-1.4, 4.9, -11, 1.8]]) { const c = kit.cloud(cm, w); c.position.set(x, y, z); scene.add(c); }
  for (let i = 0; i < 11; i++) { const c = kit.cloud(cm, 1.7); c.position.set(-10 + i * 2, -3.5 + (i % 2) * 0.18, 1.35 + (i % 3) * 0.2); scene.add(c); }
  const hero = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f9bff' }); hero.scale.setScalar(0.94); scene.add(hero);
  // Three helps, each to be used once.
  const helps = [['50:50', '#a066ff'], ['Ask the class', '#16b8b8'], ['Clue', '#ff6fb5']].map(([w, c], i) => { const g = group(mesh(kit.box(1.9, 0.66, 0.2, 0.26), kit.toy(c)), text(kit, w, 3.6, '#ffffff', 1.62, 0, 0, 0.115)); pin(stage, g, 0.085, 0.16 + i * 0.062, 15.5); return g; });
  const show = answers(stage, q, TOY), fun = kit.confetti(44); scene.add(fun); let party = false;
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; show(); const at = Math.min(9, q.at + (q.over && q.won < 9 ? 1 : 0)), [x, y] = tops[at], hop = api.calm ? 0 : Math.abs(Math.sin(now * 2.4)) * 0.07;
    hero.position.set(x, y + hop, 0.15); hero.rotation.y = 0.28; hero.arms(q.over ? 'up' : 'cheer'); hero.look(0.5, 0.6);
    nums.forEach((n, i) => { ((n.children[0] as T.Mesh).material as T.MeshBasicMaterial).opacity = i === at ? 1 : 0.92; });
    prize.rotation.y = api.calm ? 0.2 : Math.sin(now * 0.8) * 0.35; helps.forEach((h, i) => { if (!api.calm) h.rotation.z = Math.sin(now * 1.3 + i) * 0.015; });
    if (q.over && q.won === 0 && !party) fun.at(x, y + 1, 1.4, 1); party = q.over; q.won += dt; fun.tick(dt);
  } };
}

/** Adult: a theatre at night. Steps of light go up to a cup under glass, between tall curtains. */
export function deckWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { q, world } = quiz(api);
  scene.background = new T.Color('#100c12'); stage.frame([[-4, -2.25, 0], [4, 3.3, -4.4]], [0, 0.2, 1], SCENE);
  stage.light('#ffe2bd', 0.35, [-5, 10, 9], '#9fb6c8', '#3a241c', 0.7, 13);
  const brass = metal(kit, '#dca650', 0.28, 6, 0.16), black = kit.mat('#17161c', { rough: 0.3, coat: 1 }), F = -2.0;
  // The back wall: a fan of brass rays on a deep teal cloth.
  const wall = new T.Group(); wall.add(mesh(kit.box(40, 24, 0.3, 0.02), kit.mat('#123b3d', { rough: 0.95, coat: 0 }), 0, 4, -7.4));
  for (let i = -8; i <= 8; i++) { const a = i * 0.178, r = mesh(kit.box(0.07, 9.4, 0.09, 0.02), brass, Math.sin(a) * 6.2, 0.7 + Math.cos(a) * 6.2 - 1.2, -7.1); r.rotation.z = -a; wall.add(r); if (i < 8) { const b = a + 0.089, s = mesh(kit.box(0.42, 5.4, 0.05, 0.02), kit.mat('#1b5250', { rough: 0.9, coat: 0 }), Math.sin(b) * 6.6, Math.cos(b) * 6.6 - 0.5, -7.2); s.rotation.z = -b; wall.add(s); } }
  scene.add(kit.bake(wall));
  // Curtains in deep folds.
  const cloth = kit.mat('#7c1526', { rough: 0.95, coat: 0, sheen: '#ff8a86' }), drape = new T.Group();
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const o = mesh(kit.cyl(0.36, 0.42, 15, 18), cloth, s * (4.7 + i * 0.47), 4, -3.6 + (i % 2) * 0.24 + i * 0.05); drape.add(o); }
  for (let i = -16; i <= 16; i++) drape.add(mesh(kit.cyl(0.42, 0.42, 1.7, 16), cloth, i * 0.52, 5.35 + Math.cos(i * 0.785) * 0.1, -2.6)); drape.add(mesh(kit.box(20, 0.13, 0.5, 0.05), brass, 0, 4.42, -2.35));
  scene.add(kit.bake(drape));
  wet(stage, 50, 30, F, 0, '#2a1a18', 0.6);
  // The steps. What has been won is lit from inside.
  const steps = PRIZES.map((p, i) => {
    const w = 7.7 - i * 0.44, y = F + 0.2 + i * 0.385, z = -0.4 - i * 0.44, m = kit.keep(new T.MeshPhysicalMaterial({ color: '#241f28', roughness: 0.35, clearcoat: 0.9, emissive: '#ffb04a', emissiveIntensity: 0 })), g = group(mesh(kit.box(w, 0.385, 0.9, 0.03), m, 0, y, z), mesh(kit.box(w + 0.08, 0.055, 0.98, 0.02), brass, 0, y + 0.2, z));
    const n = text(kit, full(p), 6.4, '#e9c98a', 2.35, 0, y - 0.03, z + 0.462); g.add(n);
    if (SAFE.includes(i)) for (const s of [-1, 1]) { const o = kit.star(0.13, '#e8b75c', 0.3); o.position.set(s * 1.25, y - 0.02, z + 0.48); g.add(o); }
    scene.add(g); return { m, n, lit: -1 };
  });
  const top = F + 0.4 + 9 * 0.385 + 0.05, z9 = -0.4 - 9 * 0.44, prize = cup(kit, shine(kit, '#ffc65a', 0.3), black); prize.scale.setScalar(0.78); prize.position.set(0, top + 0.2, z9); scene.add(prize);
  const dome = mesh(kit.keep(new T.CapsuleGeometry(0.86, 1, 16, 40)), glassy(kit, '#dff2ff', 0.09), 0, top + 0.72, z9); dome.castShadow = false; scene.add(dome);
  spot(stage, '#ffe0b0', 210, [0, 9, 3], [0, top, z9], 0.2, 0.7); const follow = spot(stage, '#ffd9a0', 120, [0, 8, 9], [0, 0, 0], 0.3, 0.8, false);
  for (const s of [-1, 1]) { spot(stage, '#ffd2a0', 90, [s * 7, 6, 6], [s * 6.5, 1, -3.5], 0.55, 0.9, false); lamp(stage, '#4fd0c4', 14, [s * 3, 3, -5.4], 9); }
  // Three helps, on brass plates.
  ['50 : 50', 'Ask the class', 'Clue'].forEach((w, i) => { const g = group(mesh(kit.box(1.72, 0.56, 0.1, 0.05), brass), mesh(kit.box(1.64, 0.48, 0.13, 0.04), kit.mat('#7c1526', { rough: 0.35, coat: 0.9, glow: '#7c1526', glowBy: 0.35 })), text(kit, w, 3.7, '#fff0d2', 1.44, 0, 0, 0.075)); pin(stage, g, 0.085, 0.16 + i * 0.058, 15.5); });
  const show = answers(stage, q, NIGHT), fun = kit.confetti(50); scene.add(fun); let party = false;
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; show(); const at = Math.min(9, q.at + (q.over && q.won < 9 ? 1 : 0));
    steps.forEach((s, i) => { const lit = i < at ? 1 : i === at ? 2 : 0; if (s.lit !== lit) { s.lit = lit; s.n.set(full(PRIZES[i]), lit === 2 ? '#2a1606' : lit ? '#fff0cf' : '#d8b97c'); s.m.color.set(lit === 2 ? '#ffce7c' : lit ? '#6b3a18' : '#241f28'); } s.m.emissiveIntensity = lit === 2 ? 0.85 + (api.calm ? 0 : Math.sin(now * 3) * 0.1) : lit ? 0.16 : 0; });
    follow.target.position.set(0, F + at * 0.385, -0.4 - at * 0.44); prize.rotation.y = api.calm ? 0.2 : now * 0.4;
    if (q.over && q.won === 0 && !party) fun.at(0, F + at * 0.385 + 0.5, 0.6, 1.2); party = q.over; q.won += dt; fun.tick(dt);
  } };
}

// Double or nothing -------------------------------------------------------------------------
const T0 = 0.12, FIRST = 100;
/** A coin lying flat, with a raised edge. */
const coin = (kit: Kit, r: number) => turned(kit, [[0, 0.012], [r * 0.76, 0.012], [r * 0.8, 0], [r * 0.96, 0], [r, 0.02], [r, T0 - 0.025], [r * 0.96, T0 - 0.005], [r * 0.8, T0 - 0.005], [r * 0.76, T0 - 0.02], [0, T0 - 0.02]], 44);
/** Heaps that double: 1, 2, 4, 8, 16, and the next 32 as two of 16, seen through. */
function heaps(stage: Stage, y: number, gold: T.Material, ghost: T.Material, r: number, xs: number[]) {
  const { kit, scene } = stage, one = coin(kit, r), tall = (n: number, m: T.Material, x: number, z = 0) => { const g = new T.Group(); for (let i = 0; i < n; i++) g.add(mesh(one, m, x + kit.rr(-1, 1) * r * 0.05, y + i * T0, z + kit.rr(-1, 1) * r * 0.05)); return kit.bake(g); };
  const all = [1, 2, 4, 8, 16].map((n, i) => tall(n, gold, xs[i])); all.forEach((g) => scene.add(g));
  const next = group(tall(16, ghost, xs[5] - r * 0.95), tall(16, ghost, xs[5] + r * 0.95, r * 0.5)); next.traverse((o) => { o.castShadow = false; }); scene.add(next);
  return { all, next };
}

/** Young learner: treasure on a beach. The heap of coins doubles, and a friend looks after it. */
export function treasureWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { q, world } = quiz(api);
  stage.frame([[-5.9, -2, 0.6], [5.9, 1.9, 0]], [0, 0.18, 1], SCENE);
  scene.add(kit.sky('#2a93e8', '#9fe0ff', '#fff0cf', { dir: [0.5, 0.35, -0.8], color: '#fff0c0', power: 0.7 })); scene.fog = new T.Fog('#c9efff', 40, 110);
  stage.light('#ffeec6', 3.2, [-6, 11, 8], '#cfeaff', '#e8c78a', 1.05, 12); const G = -1.65;
  const sea = mesh(kit.box(140, 0.4, 60, 0.05), kit.mat('#27b7d6', { rough: 0.25, coat: 1 }), 0, G - 0.75, -34), sand = mesh(kit.sph, kit.mat('#ffdf9e', { rough: 1, coat: 0, sheen: '#fff6d8' }), 0, G - 2.6, 1, [15, 2.62, 6.4]); sea.castShadow = false; scene.add(sea, sand);
  for (let i = 0; i < 3; i++) { const w = mesh(kit.ring(15.2 + i * 1.7, 0.1), kit.mat('#ffffff', { rough: 0.8, coat: 0 }), 0, G - 0.56 - i * 0.02, 1, [1, 0.47, 0.5]); w.rotation.x = Math.PI / 2; w.castShadow = false; scene.add(w); }
  const still = new T.Group(), bark = kit.mat('#b07a48', { rough: 0.9, coat: 0 }), leaf = kit.mat('#3fb35e', { rough: 0.7, coat: 0.1, sheen: '#e2ffb0' }), leaf2 = kit.mat('#64c84f', { rough: 0.7, coat: 0.1, sheen: '#e2ffb0' });
  // Palm trees: a leaning trunk of rings and a crown of long leaves.
  const frond = kit.keep(new T.SphereGeometry(1, 24, 10)); { const p = frond.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + 1) / 2; p.setXYZ(i, t * 2, p.getY(i) * 0.05 + Math.sin(t * 2.4) * 0.45 - t * t * 0.75, p.getZ(i) * 0.3 * Math.sin(Math.min(1, t * 1.15) * 3) + 0); } frond.computeVertexNormals(); }
  for (const [x, z, s, lean] of [[-6.3, -1.7, 1.2, 0.16], [-7.9, -3, 1, -0.1], [7.5, -2.4, 1.15, -0.12]]) { const g = new T.Group(); let X = 0; for (let k = 0; k < 11; k++) { X += lean * (0.2 + k * 0.06); g.add(mesh(kit.cyl(0.2 - k * 0.007, 0.25 - k * 0.008, 0.4, 16), bark, X, k * 0.36, 0)); } for (let k = 0; k < 9; k++) { const f = mesh(frond, k % 2 ? leaf : leaf2, X, 4.05, 0); f.rotation.y = (k / 9) * 6.283; g.add(f); } for (const a of [0.5, 2.4, 4.4]) g.add(mesh(kit.sph, kit.toy('#7b4a2a'), X + Math.cos(a) * 0.22, 3.82, Math.sin(a) * 0.22, 0.17)); g.position.set(x, G - 0.4, z); g.scale.setScalar(s); still.add(g); }
  // An open chest behind the friend, full to the top.
  const wood = kit.mat('#a8602f', { rough: 0.6 }), band = kit.toy('#ffc53d'), chest = new T.Group(); chest.add(mesh(kit.box(2.3, 1.05, 1.35, 0.1), wood, 0, 0.52, 0)); for (const x of [-0.85, 0, 0.85]) chest.add(mesh(kit.box(0.2, 1.1, 1.42, 0.05), band, x, 0.53, 0));
  const lid = mesh(kit.keep(new T.CylinderGeometry(0.68, 0.68, 2.3, 32, 1, false, 0, Math.PI)), kit.mat('#a8602f', { rough: 0.6, double: true }), 0, 1.66, -0.78); lid.rotation.order = 'YXZ'; lid.rotation.set(-1.25, 0, Math.PI / 2); chest.add(lid, mesh(kit.box(0.36, 0.4, 0.1, 0.06), band, 0, 0.72, 0.72));
  const gold = shine(kit, '#ffc026', 0.2), small = coin(kit, 0.24);
  for (let i = 0; i < 70; i++) { const a = kit.rr(0, 6.28), d = Math.sqrt(kit.r()), o = mesh(small, gold, Math.cos(a) * d * 0.95, 1.02 + (1 - d) * 0.42, Math.sin(a) * d * 0.5); o.rotation.set(kit.rr(-0.6, 0.6), 0, kit.rr(-0.6, 0.6)); chest.add(o); } chest.position.set(-4.35, G + 0.02, -1.15); chest.rotation.y = 0.3; still.add(chest);
  for (let i = 0; i < 16; i++) { const o = mesh(small, gold, kit.rr(-5.8, 5.6), G + 0.03, kit.rr(0.5, 1.5)); o.rotation.set(kit.rr(-0.2, 0.2), 0, kit.rr(-0.2, 0.2)); still.add(o); }
  scene.add(kit.bake(still)); const cm = kit.cloudMat('#ffffff', 0.2); for (const [x, y, z, w] of [[-11, 7, -40, 4], [10, 9, -42, 5], [0, 6.4, -46, 3.6]]) { const c = kit.cloud(cm, w); c.position.set(x, y, z); scene.add(c); }
  const xs = [-2.6, -1.62, -0.52, 0.68, 2.0, 4.35], h = heaps(stage, G + 0.05, gold, kit.keep(new T.MeshPhysicalMaterial({ color: '#ffd24a', transparent: true, opacity: 0.3, roughness: 0.4, emissive: '#ffb400', emissiveIntensity: 0.15, depthWrite: false })), 0.5, xs);
  const hero = kit.pal({ body: '#3cc48d', belly: '#eafff2', ears: 'horn', scarf: '#ff5f6d' }); hero.scale.setScalar(1.15); hero.position.set(-3.55, G, 0.55); hero.rotation.y = 0.35; scene.add(hero);
  const have = kit.sign({ w: 1.7, h: 0.62, wood: '#fff4dc', edge: '#ff8a3c', ink: '#43264a' }), next = kit.sign({ w: 1.9, h: 0.62, wood: '#fff4dc', edge: '#35c26b', ink: '#43264a' }); have.position.set(xs[4], G + 16 * T0 + 0.52, 0.2); next.position.set(xs[5], G + 16 * T0 + 0.52, 0.2); scene.add(have, next);
  const by = group(mesh(kit.cyl(0.4, 0.4, 0.16, 40), kit.toy('#35c26b')), text(kit, '×2', 1, '#ffffff', 0.58, 0, 0, 0.09)); by.children[0].rotation.x = Math.PI / 2; by.position.set((xs[4] + xs[5]) / 2 - 0.12, G + 1.2, 0.5); scene.add(by);
  const show = answers(stage, q, TOY), fun = kit.confetti(40, ['#ffc42e', '#ffe27a']); scene.add(fun); let party = false, told = -1;
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; show(); const n = FIRST * 2 ** (q.at + 0); if (n !== told) { told = n; have.say(full(n)); next.say(full(n * 2)); }
    const lost = q.tried.length > 0 && !q.over; h.all.forEach((g) => { g.visible = !lost; }); if (!api.calm) { hero.position.y = G + Math.abs(Math.sin(now * 3)) * 0.08; by.scale.setScalar(1 + Math.sin(now * 3.2) * 0.05); } hero.arms(q.over ? 'up' : 'cheer'); hero.look(0.5, 0.3);
    if (q.over && q.won === 0 && !party) fun.at(xs[4], G + 2, 1, 1.2); party = q.over; q.won += dt; fun.tick(dt);
  } };
}

/** Adult: a bank's vault. The round door stands open, and the gold on the table doubles. */
export function vaultWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { q, world } = quiz(api);
  scene.background = new T.Color('#0f1214'); stage.frame([[-5.6, -2, 0.6], [5.6, 1.6, 0]], [0, 0.2, 1], SCENE);
  stage.light('#ffe9cc', 0.6, [-5, 10, 9], '#b4c6d4', '#33271c', 0.85, 13);
  const steel = metal(kit, '#8d979e', 0.34, 4, 0.05), pale = metal(kit, '#c3cbd0', 0.22, 5, 0.06), brass = metal(kit, '#d9a550', 0.26, 6, 0.14), G = -1.7, C: [number, number, number] = [0, 1.5, -4.4];
  const wall = new T.Group(), slab = kit.mat('#2b3a3f', { rough: 0.55, coat: 0.4 });
  // The wall round the opening, in riveted plates.
  const hole = new T.Shape(); hole.moveTo(-14, -8); hole.lineTo(14, -8); hole.lineTo(14, 10); hole.lineTo(-14, 10); hole.closePath(); const o = new T.Path(); o.absarc(C[0], C[1], 3.05, 0, 6.2832, true); hole.holes.push(o); wall.add(mesh(kit.keep(new T.ExtrudeGeometry(hole, { depth: 0.6, bevelEnabled: false, curveSegments: 80 })), slab, 0, 0, C[2]));
  for (const x of [-9.4, -6.2, 6.2, 9.4]) { wall.add(mesh(kit.box(0.14, 18, 0.12, 0.03), steel, x, 1, C[2] + 0.63)); for (let y = -4; y < 8; y += 0.8) wall.add(mesh(kit.ball, pale, x - 0.24, y, C[2] + 0.62, 0.07), mesh(kit.ball, pale, x + 0.24, y, C[2] + 0.62, 0.07)); }
  wall.add(mesh(kit.ring(3.12, 0.2), pale, C[0], C[1], C[2] + 0.62), mesh(kit.ring(3.48, 0.08), brass, C[0], C[1], C[2] + 0.62)); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; wall.add(mesh(kit.ball, brass, C[0] + Math.cos(a) * 3.3, C[1] + Math.sin(a) * 3.3, C[2] + 0.66, 0.075)); }
  // Inside: shelves of bars, in warm light.
  const bar = (() => { const s = new T.Shape(); s.moveTo(-0.26, 0); s.lineTo(0.26, 0); s.lineTo(0.19, 0.2); s.lineTo(-0.19, 0.2); s.closePath(); return kit.keep(new T.ExtrudeGeometry(s, { depth: 0.86, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 })); })(), gold = metal(kit, '#f2b843', 0.24, 6, 0.22);
  wall.add(mesh(kit.box(9, 9, 0.2, 0.02), kit.mat('#4a3420', { rough: 0.8, coat: 0 }), 0, 1.5, -8)); for (let r = 0; r < 4; r++) { const y = -1.1 + r * 1.35; wall.add(mesh(kit.box(8, 0.1, 1.3, 0.02), steel, 0, y, -7.2)); for (let i = -5; i <= 5; i++) for (let k = 0; k < 1 + ((i * 7 + r * 3 + 40) % 3); k++) wall.add(mesh(bar, gold, i * 0.6 + (k % 2) * 0.05, y + 0.06 + k * 0.215, -7.6)); }
  scene.add(kit.bake(wall)); lamp(stage, '#ffb65c', 26, [0, 3.4, -5], 12); lamp(stage, '#ffb65c', 14, [0, 0, -4.8], 9);
  // The door, swung open to the left: thick, with bolts round it and a wheel.
  const door = new T.Group(), disc = (r: number, d: number, m: T.Material, z: number) => { const x = mesh(kit.cyl(r, r, d, 72), m, 0, 0, z); x.rotation.x = Math.PI / 2; door.add(x); };
  disc(2.95, 0.5, steel, 0); disc(2.7, 0.3, pale, 0.3); disc(1.9, 0.16, steel, 0.5); disc(0.5, 0.4, brass, 0.6); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = mesh(kit.cyl(0.15, 0.15, 0.7, 20), brass, Math.cos(a) * 3.02, Math.sin(a) * 3.02, 0.05); b.rotation.z = a - Math.PI / 2; door.add(b, mesh(kit.ball, brass, Math.cos(a) * 2.3, Math.sin(a) * 2.3, 0.48, 0.1)); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3, s = mesh(kit.cap(0.075, 1.2, 14), brass, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.84); s.rotation.z = a - Math.PI / 2; door.add(s, mesh(kit.ball, pale, Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0.84, 0.15)); } const wheel = mesh(kit.ring(1.12, 0.07), pale, 0, 0, 0.84); door.add(wheel);
  door.rotation.y = 1.02; door.position.set(-5.35, C[1], C[2] + 2.6); scene.add(kit.bake(door));
  // The table: green leather with a brass edge.
  const table = new T.Group(); table.add(mesh(kit.box(13.4, 0.5, 4.2, 0.12), kit.mat('#3b2417', { rough: 0.35, coat: 0.9 }), 0, G - 0.28, 0), mesh(kit.box(12.7, 0.06, 3.5, 0.02), kit.mat('#1c4d3f', { rough: 0.8, coat: 0.1, sheen: '#a6e6c4' }), 0, G - 0.03, 0)); for (const z of [-1.76, 1.76]) table.add(mesh(kit.box(12.8, 0.04, 0.05, 0.01), brass, 0, G - 0.01, z)); scene.add(kit.bake(table));
  const xs = [-3.3, -2.2, -1.05, 0.2, 1.6, 4.1], h = heaps(stage, G, gold, kit.keep(new T.MeshPhysicalMaterial({ color: '#ffe6a8', transparent: true, opacity: 0.2, roughness: 0.1, emissive: '#ffc24a', emissiveIntensity: 0.5, depthWrite: false })), 0.52, xs);
  spot(stage, '#ffe2b4', 190, [1, 9, 5], [xs[4], G, 0], 0.32, 0.8); spot(stage, '#ffe2b4', 70, [-5, 8, 7], [-3, 0, -1], 0.5, 0.9, false);
  const plate = (w: number, on: string) => { const g = group(mesh(kit.box(w + 0.09, 0.64, 0.1, 0.03), brass), mesh(kit.box(w, 0.55, 0.13, 0.02), kit.mat(on, { rough: 0.35, coat: 0.9, glow: on, glowBy: 0.4 }))), t = text(kit, '', w / 0.5, '#fff3dc', w * 0.9, 0, 0, 0.075); g.add(t); return Object.assign(g, { say: (s: string) => t.set(s) }); };
  const have = plate(1.9, '#12302f'), next = plate(2.1, '#6b1a26'); have.position.set(xs[4], G + 16 * T0 + 0.5, 0.2); next.position.set(xs[5], G + 16 * T0 + 0.5, 0.2); scene.add(have, next);
  const by = group(mesh(kit.cyl(0.36, 0.36, 0.1, 48), shine(kit, '#d9a34a')), text(kit, '×2', 1, '#1d1410', 0.54, 0, 0, 0.06)); by.children[0].rotation.x = Math.PI / 2; by.position.set((xs[4] + xs[5]) / 2 - 0.16, G + 1.15, 0.5); scene.add(by);
  const show = answers(stage, q, NIGHT), fun = kit.confetti(44); scene.add(fun); let party = false, told = -1;
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; show(); const n = FIRST * 2 ** q.at; if (n !== told) { told = n; have.say(full(n)); next.say(full(n * 2)); }
    const lost = q.tried.length > 0 && !q.over; h.all.forEach((g) => { g.visible = !lost; }); if (!api.calm) by.scale.setScalar(1 + Math.sin(now * 3) * 0.04);
    if (q.over && q.won === 0 && !party) fun.at(xs[4], G + 2, 1, 1.2); party = q.over; q.won += dt; fun.tick(dt);
  } };
}
