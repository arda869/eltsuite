import * as T from 'three';
import { glowing, lamp, spot } from './adult';
import { dipOf, FRUIT, fruits, fruitShape, type FruitDress } from './fruit';
import { faced, fill, haze, hills, leafShape, leaves, painted, planks, speckle, wicker } from './surfaces';
import { group, mesh, type Kit, type V3 } from './kit';
import type { Stage } from './stage';

// Fruit catch for grown-ups: a stone terrace over the hills in the evening, and a basket on a long table. Only the
// looks: the fruit flies as in fruit.ts.

type Kind = (typeof FRUIT)[number]['k'];

/** The skin of each fruit, as it is. */
function skin(kit: Kit, k: Kind) {
  return painted(kit, 1024, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h), stops = { apple: ['#b98a2c', '#9e1f1d', '#8e1219', '#a52a1c', '#b7842f'], orange: ['#d9741a', '#e8841c', '#ea881f', '#e47d18', '#cf6a14'], pear: ['#8d8a34', '#a9a540', '#b9b44c', '#aea842', '#8f8a36'], plum: ['#3b2150', '#45265c', '#4d2a63', '#42234f', '#34193f'] }[k];
    stops.forEach((c, i) => g.addColorStop([0, 0.16, 0.5, 0.86, 1][i], c)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (k === 'apple') { for (let i = 0; i < 520; i++) { const X = kit.r() * w, y = kit.r() * h * 0.35; x.globalAlpha = kit.rr(0.05, 0.3); x.strokeStyle = ['#d9583a', '#e0a24a', '#7a0c14'][i % 3]; x.lineWidth = kit.rr(1, 4); x.beginPath(); x.moveTo(X, y); x.quadraticCurveTo(X + kit.rr(-8, 8), y + h * 0.25, X + kit.rr(-12, 12), y + h * kit.rr(0.3, 0.6)); x.stroke(); } x.globalAlpha = 1; speckle(kit, x, w, h, 500, ['#f3d9a4'], [0.8, 1.8], 0.8); }
    if (k === 'orange') { speckle(kit, x, w, h, 7000, ['#a84f0a', '#f7ab4c'], [1, 2.4], 0.55); speckle(kit, x, w, h, 40, ['#f09a35', '#c9640f'], [30, 80], 0.2); }
    if (k === 'pear') { const b = x.createRadialGradient(w * 0.7, h * 0.55, 10, w * 0.7, h * 0.55, w * 0.2); b.addColorStop(0, '#b9562e90'); b.addColorStop(1, '#b9562e00'); x.fillStyle = b; x.fillRect(0, 0, w, h); speckle(kit, x, w, h, 2600, ['#6b5a22', '#7d6a2a', '#d8d07a'], [0.8, 2.4], 0.7); speckle(kit, x, w, h, 60, ['#7d6a2a'], [10, 40], 0.18); }
    if (k === 'plum') { speckle(kit, x, w, h, 90, ['#8f86b8', '#7a6fa8', '#2a1238'], [30, 90], 0.34); speckle(kit, x, w, h, 700, ['#b8aed0'], [0.8, 1.6], 0.5); }
  });
}
/** Real fruit: its shape, its skin, a stalk and leaves. */
function basketry(kit: Kit) {
  const parts = FRUIT.map(({ k }) => ({ k, g: fruitShape(kit, k), m: kit.keep(kit.fine ? new T.MeshPhysicalMaterial({ map: skin(kit, k), roughness: k === 'orange' ? 0.5 : 0.36, clearcoat: k === 'plum' ? 0.1 : 0.45, clearcoatRoughness: 0.35 }) : new T.MeshStandardMaterial({ map: skin(kit, k), roughness: 0.42 })), top: { apple: 0.66, orange: 0.97, pear: 1.14, plum: 0.92 }[k] }));
  const bark = kit.mat('#4d3520', { rough: 0.9, coat: 0 }), green = kit.mat('#48702f', { rough: 0.55, coat: 0.2, double: true }), leaf = leafShape(kit, 0.72, 0.36);
  return (i: number, leafy = true) => {
    const { k, g, m, top } = parts[i % 4], long = k === 'orange' ? 0.08 : 0.42, stalk = mesh(kit.keep(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0, 0, 0), new T.Vector3(0, long * 0.7, 0), new T.Vector3(0.1, long, 0.03)), 8, 0.035, 8)), bark, 0, top - 0.04, 0), o = group(mesh(g, m), stalk);
    if (leafy) (k === 'orange' ? [-1.15, 1.3] : [-1.2]).forEach((a, n) => { const l = mesh(leaf, green, 0.03, top + long * 0.35, 0.03); l.rotation.set(0.35, 0.3 - n * 0.6, a); o.add(l); });
    return o;
  };
}

function evening(stage: Stage): FruitDress {
  const { kit, scene, api } = stage, mist = haze(kit), one = basketry(kit), top = -3.55, mid = -4.35; // mid: the middle of the table, behind the deepest fruit (about -2.9)
  scene.add(kit.sky('#1b2750', '#eb9a68', '#5a4256', { dir: [-0.4, 0.1, -1], color: '#ffcf8e', power: 0.8 }));
  scene.fog = new T.Fog('#8d6a72', 30, 110);
  stage.light('#ffe6cc', 2.5, [-6, 9, 10], '#9fb0de', '#4a342c', 0.75, 12); fill(stage, '#ff9d5c', 0.9, [8, 3, -5]);
  scene.add(hills(kit, { y: 0.4, z: -74, wide: 86, high: 4.4, top: '#a0738a', low: '#e39c79', deep: 14 }), hills(kit, { y: -3, z: -52, wide: 66, high: 3, top: '#6d5778', low: '#b67f7f', deep: 12 }), hills(kit, { y: -4.6, z: -32, wide: 46, high: 1.6, top: '#3f3c55', low: '#7d5f70', deep: 10, pines: 1 }));
  for (const [x, y, z, w, h] of [[-20, -4, -62, 66, 8], [18, -6, -42, 56, 7]]) scene.add(mist('#ffc79c', 0.45, [x, y, z], w, h));
  for (const [x, y, w, h, c] of [[-14, 17, 60, 2.8, '#f4b08c'], [16, 24, 70, 2.6, '#c98f9a'], [-4, 31, 80, 3, '#7f73a0']] as [number, number, number, number, string][]) scene.add(mist(c, 0.5, [x, y, -88], w, h));

  // The terrace: stone flags, a low wall, and two old lemon trees in pots of earth.
  const stone = painted(kit, 1024, 1024, (x, w, h) => { x.fillStyle = '#3a302c'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let q = -1; q < 6; q++) { x.fillStyle = ['#8f7a68', '#857060', '#9a8571', '#7d6a5c'][(r * 3 + q * 5 + 10) % 4]; x.fillRect(q * 205 + (r % 2) * 90 + 3, r * 128 + 3, 199, 122); } speckle(kit, x, w, h, 5000, ['#5c4c40', '#b9a38c', '#4b3d34'], [1, 5], 0.3); });
  const ground = mesh(kit.keep(new T.PlaneGeometry(60, 40)), faced(kit, stone, 0.9), 0, -8.2, -2); stone.repeat.set(10, 6.6); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const wall = painted(kit, 1024, 256, (x, w, h) => { x.fillStyle = '#4a3c34'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) { let X = -30 * (r % 3); while (X < w) { const W = kit.rr(60, 150); x.fillStyle = ['#8c7663', '#9b8670', '#7c6857', '#a08c76'][Math.floor(kit.r() * 4)]; x.beginPath(); x.roundRect(X + 3, r * 64 + 3, W - 6, 58, 10); x.fill(); X += W; } } speckle(kit, x, w, h, 2500, ['#5c4c40', '#c2ad94'], [1, 5], 0.3); }); wall.repeat.set(5, 1);
  scene.add(mesh(kit.keep(new T.BoxGeometry(50, 5.4, 0.8)), faced(kit, wall, 0.95), 0, -5.6, -7), mesh(kit.box(50, 0.22, 1.1, 0.04), kit.mat('#a8947d', { rough: 0.9, coat: 0 }), 0, -2.8, -7));
  const pier = kit.keep(wall.clone()); pier.repeat.set(0.4, 0.8);
  const bark = kit.mat('#5c4636', { rough: 0.95, coat: 0 }), limb = (p: V3[], r: number) => scene.add(mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(p.map((q) => new T.Vector3(...q))), 24, r, 9)), bark));
  for (const s of [-1, 1]) {
    const x = s * 7.6, balls: [number, number, number, number][] = [[x, 3.6, -5.2, 1.9], [x - s * 1.6, 3, -4.9, 1.4], [x + s * 1.7, 2.8, -5.2, 1.6], [x - s * 0.5, 5.2, -5.3, 1.5], [x - s * 1.9, 4.7, -5.3, 1.1], [x + s * 1.5, 4.8, -5.4, 1.5]];
    limb([[x, -2.8, -5.3], [x - s * 0.25, -0.6, -5.2], [x + s * 0.15, 1.3, -5.2], [x, 3.4, -5.2]], 0.2); limb([[x, 1, -5.2], [x - s * 0.8, 2.1, -5], [x - s * 1.6, 3, -4.9]], 0.1); limb([[x, 0.8, -5.2], [x + s * 0.9, 1.9, -5.1], [x + s * 1.7, 2.8, -5.2]], 0.1);
    scene.add(mesh(kit.cyl(1.05, 0.75, 1.5, 36), kit.mat('#a65a3a', { rough: 0.9, coat: 0 }), x, -3.4, -5.2), mesh(kit.cyl(1.14, 1.14, 0.22, 36), kit.mat('#b4653f', { rough: 0.9, coat: 0 }), x, -2.68, -5.2), mesh(kit.keep(new T.BoxGeometry(2, 4.1, 2)), faced(kit, pier, 0.95), x, -6.2, -5.2), leaves(kit, balls, kit.fine ? 2600 : 900, ['#3f6230', '#54783a', '#2f4f2a', '#6d8c42'], 0.52));
    for (let i = 0; i < 16; i++) { const [bx, by, bz, r] = balls[i % 6], a = kit.rr(0.3, 2.8); scene.add(mesh(kit.sph, kit.mat('#e6bd3a', { rough: 0.45 }), bx + Math.cos(a) * r * 0.85, by + kit.rr(-0.8, 0.5) * r, bz + Math.sin(a) * r * 0.85, [0.15, 0.19, 0.15])); }
  }
  // Bulbs on wires from tree to tree, more of them over a tall phone's picture.
  const cord = kit.mat('#191720', { rough: 0.8, coat: 0 }), glass = glowing(kit, '#ffd08a', 2.4);
  for (const [a, b, sag, n] of [[[-11, 5.6, -3.6], [11, 5.4, -3.6], 0.9, 15], [[-11, 7.6, -5], [12, 8.2, -5], 1.2, 15], [[-12, 11, -4.4], [12, 10.4, -4.4], 1.4, 14], [[-12, 14, -5], [13, 14.6, -5], 1.6, 14]] as [V3, V3, number, number][]) {
    const c = new T.QuadraticBezierCurve3(new T.Vector3(...a), new T.Vector3(0, (a[1] + b[1]) / 2 - sag * 2, a[2]), new T.Vector3(...b)); scene.add(mesh(kit.keep(new T.TubeGeometry(c, 40, 0.018, 5)), cord));
    for (let i = 0; i < n; i++) { const p = c.getPoint((i + 0.5) / n), o = mesh(kit.sph, glass, p.x, p.y - 0.2, p.z, [0.085, 0.11, 0.085]); o.castShadow = false; scene.add(o, mesh(kit.cyl(0.04, 0.04, 0.1, 8), cord, p.x, p.y - 0.06, p.z), mist('#ffb35c', 0.42, [p.x, p.y - 0.2, p.z + 0.1], 1.3, 1.3, true)); }
  }
  lamp(stage, '#ffbf78', 26, [-4, 3.4, -2.4], 12); lamp(stage, '#ffbf78', 26, [4, 3.4, -2.4], 12);

  // The long table, behind the fruit, so neither a word nor its fruit ever touches it.
  const board = faced(kit, planks(kit, '#94683f', '#53341c', 5), 0.6), old = kit.mat('#5f3f27', { rough: 0.8, coat: 0.1 }), table = new T.Group();
  scene.add(mesh(kit.keep(new T.BoxGeometry(12.4, 0.2, 2.7)), board, 0, top - 0.1, mid)); table.add(mesh(kit.box(11.8, 0.5, 0.12, 0.02), old, 0, top - 0.45, mid + 1.1)); for (const x of [-5.7, -1.9, 1.9, 5.7]) for (const z of [mid + 1, mid - 1]) table.add(mesh(kit.box(0.34, 4.5, 0.34, 0.04), old, x, top - 2.4, z)); table.add(mesh(kit.box(11.4, 0.22, 0.16, 0.03), old, 0, -7.3, mid));
  const slat = kit.mat('#a87a4c', { rough: 0.9, coat: 0 });
  /** A crate of slats, with fruit in it. */
  const crate = (x: number, y: number, z: number, turn: number, i: number, s = 1) => {
    const g = new T.Group(), box = new T.Group(); for (let r = 0; r < 3; r++) for (const d of [-1, 1]) box.add(mesh(kit.box(2, 0.24, 0.06, 0.01), slat, 0, 0.16 + r * 0.3, d * 0.56), mesh(kit.box(0.06, 0.24, 1.1, 0.01), slat, d * 0.98, 0.16 + r * 0.3, 0)); for (const a of [-1, 1]) for (const d of [-1, 1]) box.add(mesh(kit.box(0.1, 0.94, 0.1, 0.01), old, a * 0.92, 0.47, d * 0.49)); box.add(mesh(kit.box(1.9, 0.08, 1.06, 0.01), slat, 0, 0.05, 0)); g.add(kit.bake(box));
    for (let n = 0; n < 11; n++) { const f = one(i, n % 4 === 0); f.scale.setScalar(0.27); f.position.set(-0.7 + (n % 4) * 0.46 + (n > 7 ? 0.24 : 0), n > 7 ? 1.12 : 0.82, [-0.26, 0.26, 0][Math.floor(n / 4)] + kit.rr(-0.04, 0.04)); f.rotation.set(kit.rr(-0.5, 0.5), kit.rr(0, 6), kit.rr(-0.5, 0.5)); g.add(f); }
    g.position.set(x, y, z); g.rotation.y = turn; g.scale.setScalar(s); scene.add(g); return g;
  };
  // The fruit is thrown up out of these two.
  const from: [T.Object3D, T.Object3D] = [crate(-4.3, top, mid - 0.15, 0.12, 0, 1.1), crate(4.3, top, mid - 0.15, -0.14, 1, 1.1)]; scene.add(kit.bake(table));
  for (const [x, z, i, r] of [[-2.9, 0.6, 2, 0.4], [-2.4, 0.35, 2, -0.9], [2.75, 0.55, 3, 0.3], [2.3, 0.75, 3, 1.1], [3.15, 0.8, 3, -0.4]]) { const f = one(i, false); f.scale.setScalar(0.28); f.position.set(x, top + 0.26, mid + z); f.rotation.z = r; scene.add(f); }
  // Under it and in front, for a tall phone: more crates, and lanterns on the stone. None stands where a word goes by.
  crate(-1.9, -8.2, mid, 0.2, 3, 1.25); crate(1.8, -8.2, mid, -0.16, 2, 1.25); crate(-0.2, -8.2, 3.4, 0.12, 1, 1.15);
  const flames = ([[-2.05, top, mid - 0.75], [2.05, top, mid - 0.75], [2.3, -8.2, 3.2], [-2.5, -8.2, 3.8]] as V3[]).map(([x, y, z]) => {
    const iron = kit.mat('#24222a', { rough: 0.5 }), g = group(mesh(kit.box(0.42, 0.06, 0.42, 0.01), iron, 0, 0.03, 0), mesh(kit.box(0.42, 0.05, 0.42, 0.01), iron, 0, 0.78, 0), mesh(kit.cone(0.27, 0.22, 4), iron, 0, 0.9, 0), mesh(kit.cyl(0.09, 0.09, 0.3, 16), kit.mat('#f7ecd6', { rough: 0.5, glow: '#ffb566', glowBy: 0.3 }), 0, 0.2, 0)); (g.children[2] as T.Mesh).rotation.y = Math.PI / 4;
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(mesh(kit.box(0.035, 0.74, 0.035, 0.005), iron, a * 0.18, 0.4, b * 0.18)); g.position.set(x, y, z);
    const f = mesh(kit.sph, glowing(kit, '#ffc777', 2.8), x, y + 0.45, z, [0.045, 0.1, 0.045]); f.castShadow = false; scene.add(g, f, mist('#ffa552', 0.55, [x, y + 0.45, z + 0.3], 1.9, 1.9, true)); return f;
  });
  lamp(stage, '#ffad5e', 3.5, [0, -6, 5.4], 8); spot(stage, '#ffe2bd', 22, [0, 9, 3.5], [0, top, mid], 0.3, 0.9, kit.fine);

  // The basket, on a folded cloth.
  const team = new T.Group(), basket = wicker(kit, { top: 1.12, foot: 0.82, high: 0.98, deep: 0.82 }), handle = mesh(kit.keep(new T.TorusGeometry(1.05, 0.06, 10, 40, Math.PI)), kit.mat('#8a5a2c', { rough: 0.8 }), 0, 0.9, -0.12, [1, 0.9, 1]);
  const linen = kit.mat('#e9e0cd', { rough: 1, coat: 0 }), slot = (i: number, n: number) => { const f = one(i, n % 3 === 0); f.scale.setScalar(0.3); f.position.set([-0.55, 0.05, 0.6, -0.25, 0.35, 0, -0.65, 0.55][n], [0.88, 0.88, 0.88, 0.92, 0.92, 1.2, 1.08, 1.1][n], [0.05, 0.3, 0.05, -0.35, -0.35, 0, -0.2, -0.2][n]); f.rotation.set(0.2, n, [0.4, -0.3, 0.1, -0.2][n % 4]); team.add(f); }; let full = 2; slot(0, 0); slot(1, 1);
  scene.add(mesh(kit.box(3.1, 0.035, 1.7, 0.01), linen, 0, top + 0.02, mid + 0.2), mesh(kit.box(2.7, 0.03, 1.4, 0.01), kit.mat('#7d2f36', { rough: 1, coat: 0 }), 0.05, top + 0.045, mid + 0.2)); handle.rotation.x = -0.12; team.add(basket, handle); team.position.set(0, top + 0.07, mid + 0.15); scene.add(team);

  return {
    fruit: (i) => one(i), sign: (i) => ({ wood: '#fffaf0', edge: ['#8e1219', '#c2650f', '#7f7a2c', '#45265c'][i], ink: '#231a18' }), into: [0, 0.35, -7.6], party: ['#e2ab4f', '#f3e7d0', '#54783a', '#6d8c42'],
    crates: from, down: { y: top + 0.03, z: mid + 1 },
    keep: (i) => { if (full < 8) slot(i, full++); },
    tick: (_dt, t, cheer, sad) => {
      if (api.calm) return;
      const give = cheer ? Math.sin(cheer * 16) * 0.05 * cheer : 0; team.position.y = top + 0.07 - dipOf(cheer) * 0.6; team.scale.set(1 - give, 1 + give, 1); team.rotation.z = sad ? Math.sin(sad * 22) * 0.03 : 0;
      flames.forEach((f, i) => { f.scale.y = 0.1 + Math.sin(t * 9 + i * 2) * 0.01; });
    },
  };
}
export const terraceWorld = (stage: Stage) => fruits(stage, evening(stage));
