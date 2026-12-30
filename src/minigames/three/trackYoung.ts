import * as T from 'three';
import type { World } from '../world';
import { face } from './classic';
import { group, mesh, type Kit } from './kit';
import type { Stage } from './stage';
import { rivalBot } from './rivalBot';
import { trackWorld, WIDE, type Dress } from './track';

// Track dash for young learners: our fox runs along three wooden paths, from one floating island to the next.

const EDGES = ['#ff5f6d', '#ffb020', '#2f9bff'], LONG = 24;

export function islandsTrack(stage: Stage): World {
  const { scene, kit } = stage, box = (w: number, h: number, d: number) => kit.keep(new T.BoxGeometry(w, h, d));
  scene.add(kit.sky('#2f8fea', '#bfe9ff', '#e9f8ff', { dir: [-0.5, 0.6, -0.7], color: '#fff3c4', power: 0.5 })); scene.fog = new T.Fog('#c6ebff', 34, 105);
  stage.light('#fff1d0', 2.5, [-5, 11, 5], '#d8f1ff', '#8fc46a', 1.5, 13, 0.3);

  // Islands, with wooden paths over them and a bridge to the next ---------------------------------
  const grass = kit.mat('#7ccf4c', { rough: 0.9, coat: 0, sheen: '#eaffb0' }), turf = kit.mat('#69b83f', { rough: 0.95, coat: 0 }), rock = kit.mat('#c08a66', { flat: true, rough: 0.95, coat: 0 }), deep = kit.mat('#a87256', { flat: true, rough: 0.95, coat: 0 });
  const woods = ['#e6ad6c', '#dea05d', '#edb97c'].map((c) => kit.mat(c, { rough: 0.8, coat: 0 })), rail = kit.mat('#a9693c', { rough: 0.8, coat: 0 }), rope = kit.mat('#f4e2bd', { rough: 1, coat: 0 });
  const water = kit.mat('#45b5ee', { rough: 0.15, coat: 1 }), foam = kit.mat('#eafaff', { rough: 0.6 });
  const plank = box(1.72, 0.12, 0.5), beam = box(0.16, 0.2, LONG), leafs = ['#4fb45c', '#3fa056', '#7cc653', '#ffb3c7'].map((c) => kit.mat(c, { rough: 0.85, coat: 0, sheen: '#f3ffd2' })), trunk = kit.mat('#94623f', { rough: 0.9, coat: 0 });
  const tree = (x: number, z: number, s: number, m: T.Material) => {
    const g = group(mesh(kit.cyl(0.13, 0.22, 1.5, 9), trunk, 0, 0.7, 0), mesh(kit.ball, m, 0, 2.05, 0, [0.95, 0.9, 0.95]), mesh(kit.ball, m, 0.55, 1.65, 0.2, 0.6), mesh(kit.ball, m, -0.58, 1.72, 0.12, 0.62), mesh(kit.ball, m, 0.06, 2.75, -0.05, 0.62)); g.scale.setScalar(s); g.position.set(x, -0.06, z); return g;
  };
  const fir = (x: number, z: number, s: number) => { const g = group(mesh(kit.cyl(0.11, 0.17, 0.7, 8), trunk, 0, 0.3, 0)); for (const [r, h, y] of [[0.95, 1.2, 1.1], [0.75, 1.05, 1.75], [0.5, 0.9, 2.35]]) g.add(mesh(kit.cone(r, h, 12), leafs[1], 0, y, 0)); g.scale.setScalar(s); g.position.set(x, -0.06, z); return g; };
  const house = (x: number, z: number, wall: string, roof: string, turn: number) => {
    const g = group(mesh(kit.box(2.1, 1.7, 1.9, 0.12), kit.mat(wall, { rough: 0.7 }), 0, 0.85, 0), mesh(kit.cone(1.85, 1.35, 4), kit.mat(roof, { rough: 0.6, flat: true }), 0, 2.35, 0), mesh(kit.box(0.5, 0.95, 0.1, 0.05), kit.mat('#8a5a3a'), 0, 0.48, 0.96), mesh(kit.box(0.34, 0.7, 0.34, 0.05), kit.mat('#d6694f'), 0.62, 2.55, -0.3));
    g.children[1].rotation.y = Math.PI / 4;
    for (const s of [-1, 1]) g.add(mesh(kit.box(0.42, 0.42, 0.08, 0.04), kit.mat('#ffffff'), s * 0.66, 1.05, 0.95), mesh(box(0.32, 0.32, 0.1), kit.mat('#8fdcff', { rough: 0.2 }), s * 0.66, 1.05, 0.96));
    g.position.set(x, -0.1, z); g.rotation.y = turn; return g;
  };
  const petals = ['#ff7fae', '#ffd23e', '#ffffff', '#b48bff', '#ff8a5c'].map((c) => kit.mat(c, { rough: 0.7, coat: 0 })), stem = kit.mat('#4c9a43', { rough: 0.9, coat: 0 }), eye = kit.mat('#ffcf4a', { coat: 0 }), small = kit.keep(new T.SphereGeometry(1, 7, 5));
  const bloom = (x: number, z: number, n: number) => { const g = group(mesh(kit.cyl(0.03, 0.035, 0.4, 5), stem, 0, 0.16, 0), mesh(small, eye, 0, 0.42, 0, [0.09, 0.07, 0.09])); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; g.add(mesh(small, petals[n % petals.length], Math.cos(a) * 0.14, 0.4, Math.sin(a) * 0.14, [0.1, 0.05, 0.1])); } g.position.set(x, 0, z); g.rotation.x = 0.3; return g; };
  const stretch = (n: number) => {
    const g = new T.Group(), mid = -LONG / 2 + 2, isle = LONG - 4.2;
    g.add(mesh(kit.box(13.5, 1, isle, 0.45), grass, 0, -0.62, mid - 2), mesh(kit.box(13.8, 0.5, isle + 0.25, 0.25), turf, 0, -1, mid - 2));
    // A stream between this island and the next, falling off both sides: the ground never stops under the paths.
    g.add(mesh(box(13.3, 0.5, 5), water, 0, -0.98, -LONG), mesh(box(13.4, 1.2, 5), rock, 0, -1.8, -LONG)); for (const s of [-1, 1]) { g.add(mesh(box(0.14, 2.6, 3.9), water, s * 6.7, -2.05, -LONG)); for (const d of [-1.95, 1.95]) g.add(mesh(kit.box(4.2, 0.06, 0.16, 0.03), foam, s * 4.4, -0.72, -LONG + d)); }
    for (const [w, h, y, m] of [[6.6, 2.6, -2.2, rock], [4.6, 2.6, -4.2, deep]] as const) { const c = kit.cyl(1, 0.62, h, 9), o = mesh(c, m, kit.rr(-0.3, 0.3), y, mid - 2, [w, 1, isle * 0.47 * (w / 6.6)]); o.castShadow = false; g.add(o); }
    for (let l = 0; l < 3; l++) {
      const x = (l - 1) * WIDE; for (const s of [-0.62, 0.62]) g.add(mesh(beam, rail, x + s, -0.15, -LONG / 2));
      for (let k = 0; k < 42; k++) { const p = mesh(plank, woods[Math.floor(kit.r() * 3)], x + kit.rr(-0.03, 0.03), 0.03 - 0.06, -(k + 0.5) * (LONG / 42)); p.rotation.y = kit.rr(-0.02, 0.02); g.add(p); }
    }
    // The bridge at its far end: posts, and a rope that hangs between them.
    const from = mid - 2 - isle / 2 + 0.4, to = -LONG - 2.5;
    for (const s of [-1, 1]) {
      for (const z of [from, to]) g.add(mesh(kit.cyl(0.1, 0.12, 1.15, 10), rail, s * 3.5, 0.45, z), mesh(kit.ball, petals[1], s * 3.5, 1.08, z, 0.15));
      const line = new T.CatmullRomCurve3([new T.Vector3(s * 3.5, 0.9, from), new T.Vector3(s * 3.5, 0.55, (from + to) / 2), new T.Vector3(s * 3.5, 0.9, to)]); g.add(mesh(kit.keep(new T.TubeGeometry(line, 12, 0.045, 6)), rope));
    }
    // What grows and stands at the sides. Nothing tall comes nearer than the paths' edge.
    for (const s of [-1, 1]) {
      const kind = (n * 2 + (s > 0 ? 1 : 0)) % 5;
      if (kind === 0) g.add(house(s * 5.6, -9, '#fff1d6', '#ff7b6b', -s * 0.7), tree(s * 5.2, -15.5, 0.9, leafs[0]), tree(s * 6, -4.4, 0.8, leafs[2]));
      if (kind === 1) g.add(tree(s * 5, -5, 1.05, leafs[0]), tree(s * 5.8, -10.5, 1.25, leafs[3]), tree(s * 4.9, -16.5, 0.85, leafs[2]));
      if (kind === 2) g.add(fir(s * 5, -4.5, 1), fir(s * 5.9, -7.5, 1.3), fir(s * 4.9, -12, 0.9), fir(s * 5.7, -16.5, 1.2));
      if (kind === 3) g.add(house(s * 5.7, -12.5, '#d9f1ff', '#5a8df0', -s * 0.6), tree(s * 5.1, -5.5, 0.95, leafs[3]), fir(s * 5.2, -17.5, 0.9));
      if (kind === 4) g.add(tree(s * 5.3, -7, 1.3, leafs[2]), fir(s * 5.1, -13, 1.05), tree(s * 5.7, -17, 1, leafs[0]));
      for (let k = 0; k < 9; k++) g.add(bloom(s * kit.rr(3.5, 6.2), kit.rr(-20, -1.5), k + n));
    }
    return kit.bake(g);
  };

  // Clouds and other islands, far off, passing more slowly -----------------------------------------
  const white = kit.cloudMat('#ffffff', 0.25), drift: { o: T.Object3D; z: number }[] = [];
  const puffy = [0, 1, 2].map((k) => kit.cloud(white, 3.2 + k * 0.8, 7)), isles = [0, 1].map((k) => { const g = kit.island(4.2, 5, k ? '#8ed65a' : '#79c94f', '#b98261'); g.add(tree(-1.2, 0.4, 1.1, leafs[k ? 3 : 0]).translateY(0.9), tree(1.3, -0.4, 0.9, leafs[2]).translateY(0.85)); if (k) g.add(house(0.2, 1.2, '#fff1d6', '#ff9f43', 0.2).translateY(0.95)); return kit.bake(g); });
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, land = i % 3 === 0, o = (land ? isles[(i / 3) % 2 | 0] : puffy[i % 3]).clone(); o.position.set(s * kit.rr(land ? 15 : 12, land ? 28 : 34), land ? kit.rr(-5, 1) : kit.rr(-6, 9), 0); o.scale.setScalar(kit.rr(0.8, 1.3)); scene.add(o); drift.push({ o, z: -(i / 12) * 130 }); }
  for (let i = 0; i < 9; i++) { const o = puffy[i % 3].clone(); o.position.set((i - 4) * 16 + kit.rr(-3, 3), kit.rr(-9, 14), -120); o.scale.setScalar(2.6); scene.add(o); }

  // On the paths ----------------------------------------------------------------------------------
  const bark = kit.mat('#9a6238', { rough: 0.9, coat: 0 }), cut = kit.mat('#f0cd93', { rough: 0.8, coat: 0 }), ringed = kit.mat('#d19a58', { rough: 0.8, coat: 0 }), stoneA = kit.mat('#9aa3b8', { flat: true, rough: 0.9, coat: 0 }), moss = kit.mat('#6cc04a', { rough: 0.95, coat: 0 }), red = kit.toy('#ff4f5e'), cream = kit.mat('#fff0d8', { rough: 0.7 });
  const log = () => {
    const g = new T.Group(), body = mesh(kit.cyl(0.36, 0.38, 1.7, 18), bark, 0, 0.36, 0); body.rotation.z = Math.PI / 2; g.add(body);
    for (const s of [-1, 1]) for (const [r, m, d] of [[0.31, cut, 0.855], [0.2, ringed, 0.862], [0.13, cut, 0.869]] as const) { const e = mesh(kit.cyl(r, r, 0.02, 18), m, s * d, 0.36, 0); e.rotation.z = Math.PI / 2; g.add(e); }
    for (const [x, a] of [[-0.5, 0.5], [0.1, 0.1], [0.55, -0.4]]) { const b = mesh(kit.cap(0.03, 1.2, 6), rail, x, 0.4 + Math.cos(a) * 0.33, Math.sin(a) * 0.33 + 0.05); b.rotation.z = Math.PI / 2; b.scale.y = 0.35; g.add(b); }
    g.add(mesh(kit.cyl(0.05, 0.07, 0.3, 8), bark, 0.35, 0.76, 0), mesh(kit.ball, leafs[0], 0.47, 0.93, 0, [0.16, 0.06, 0.1]), mesh(kit.ball, leafs[2], 0.25, 0.9, 0.02, [0.13, 0.05, 0.09]), mesh(kit.ball, moss, -0.4, 0.68, 0.05, [0.3, 0.08, 0.2])); return kit.bake(g);
  };
  const shrooms = () => {
    const g = new T.Group();
    for (const [x, s] of [[-0.5, 0.82], [0.1, 1.05], [0.62, 0.7]]) { const m = group(mesh(kit.cyl(0.14, 0.18, 0.42, 14), cream, 0, 0.2, 0), mesh(kit.keep(new T.SphereGeometry(0.4, 20, 10, 0, 6.283, 0, 1.65)), red, 0, 0.36, 0, [1, 0.85, 1])); for (const [a, b] of [[0, 0.1], [1.4, 0.8], [3.1, 0.85], [4.7, 0.8], [0.4, 1.1]]) m.add(mesh(small, cream, Math.sin(b) * Math.cos(a) * 0.39, 0.36 + Math.cos(b) * 0.335, Math.sin(b) * Math.sin(a) * 0.39, [0.07, 0.05, 0.07])); m.scale.setScalar(s); m.position.x = x; g.add(m); }
    return kit.bake(g);
  };
  const branch = () => {
    const g = new T.Group();
    for (const s of [-1, 1]) { const t = mesh(kit.cyl(0.12, 0.17, 2.5, 10), bark, s * 0.95, 1.2, 0); t.rotation.z = s * 0.04; g.add(t, mesh(kit.ball, leafs[0], s * 0.95, 2.5, 0, [0.45, 0.38, 0.42]), mesh(kit.ball, leafs[2], s * 0.7, 2.62, 0.12, 0.28)); }
    const b = mesh(kit.cyl(0.11, 0.14, 2, 10), bark, 0, 1.72, 0); b.rotation.z = Math.PI / 2 + 0.05; g.add(b);
    for (let i = 0; i < 7; i++) g.add(mesh(kit.ball, leafs[[0, 2, 1][i % 3]], (i - 3) * 0.27, 1.72 + (i % 2 ? 0.2 : -0.02), i % 2 ? 0.1 : -0.04, [0.3, 0.27, 0.27]));
    for (let i = 0; i < 6; i++) { const h = 0.24 + (i % 3) * 0.1; g.add(mesh(kit.cap(0.02, h, 5), leafs[1], (i - 2.5) * 0.3, 1.46 - h / 2, 0.1), mesh(small, leafs[i % 2 ? 0 : 2], (i - 2.5) * 0.3, 1.42 - h, 0.1, [0.09, 0.12, 0.06])); }
    return kit.bake(g);
  };
  const boulder = () => {
    const geo = new T.IcosahedronGeometry(0.98, 2).toNonIndexed(), p = geo.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.12 * Math.sin(v.x * 4 + 1) + 0.1 * Math.sin(v.y * 5 + v.z * 3); p.setXYZ(i, v.x * k * 0.92, v.y * k * 1.22, v.z * k * 0.8); } geo.computeVertexNormals();
    const g = group(mesh(kit.keep(geo), stoneA, 0, 0.98, 0), mesh(kit.ball, moss, 0.05, 1.98, 0, [0.62, 0.3, 0.55]), mesh(kit.ball, moss, -0.45, 1.75, 0.2, [0.35, 0.22, 0.35])); g.add(bloom(0.15, 0, 0).translateY(2.1)); return kit.bake(g);
  };
  const stump = () => {
    const g = group(mesh(kit.cyl(0.66, 0.82, 1.9, 14), bark, 0, 0.92, 0), mesh(kit.cyl(0.6, 0.6, 0.04, 18), cut, 0, 1.89, 0), mesh(kit.cyl(0.4, 0.4, 0.05, 18), ringed, 0, 1.892, 0), mesh(kit.cyl(0.28, 0.28, 0.06, 18), cut, 0, 1.894, 0), mesh(kit.box(0.5, 0.75, 0.12, 0.06), kit.toy('#ff8a3d'), 0, 0.42, 0.76), mesh(kit.ball, eye, 0.14, 0.42, 0.84, 0.045), mesh(kit.box(0.3, 0.3, 0.08, 0.04), kit.mat('#fff2b0', { glow: '#ffd866', glowBy: 0.5 }), 0, 1.25, 0.7));
    for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.3; g.add(mesh(kit.ball, bark, Math.cos(a) * 0.8, 0.08, Math.sin(a) * 0.72, [0.3, 0.17, 0.3])); } g.add(mesh(kit.ball, leafs[0], -0.5, 1.9, 0.2, [0.3, 0.16, 0.28])); return kit.bake(g);
  };
  const flap = (c: string) => { const g = group(mesh(kit.box(0.88, 1.75, 0.1, 0.05), kit.toy(c), 0, 0, 0)); for (const y of [-0.55, 0.55]) g.add(mesh(kit.box(0.88, 0.14, 0.14, 0.04), kit.mat('#ffffff', { rough: 0.6 }), 0, y, 0)); return kit.bake(g); };

  const dress: Dress = {
    runner: foxRunner(kit), long: LONG, stretches: [0, 1, 2, 3, 4].map(stretch), size: [2, 0.92], top: 3.05, bot: () => rivalBot(kit, 'young'), puff: kit.mat('#fff3d6', { rough: 1, coat: 0, opacity: 0.45 }),
    thing: (k, n) => (k === 'low' ? (n % 2 ? shrooms() : log()) : k === 'high' ? branch() : n % 2 ? stump() : boulder()),
    coin: () => kit.star(0.3, '#ffd23e', 0.55),
    gate: (l) => {
      const c = EDGES[l], still = new T.Group(), white = kit.mat('#ffffff', { rough: 0.55 });
      for (const s of [-1, 1]) { for (let k = 0; k < 6; k++) still.add(mesh(kit.cyl(0.11, 0.11, 0.4, 14), k % 2 ? white : kit.toy(c), s * 0.98, 0.2 + k * 0.4, 0)); still.add(mesh(kit.sph, kit.toy('#ffd23e'), s * 0.98, 2.52, 0, 0.17)); }
      const top = mesh(kit.cap(0.1, 1.8, 14), kit.toy(c), 0, 2.38, 0); top.rotation.z = Math.PI / 2; still.add(top);
      const doors = [-1, 1].map((s) => { const g = new T.Group(), f = flap(c); f.position.x = -s * 0.45; g.add(f); g.position.set(s * 0.92, 1.12, 0); return g; }), star = kit.star(0.34, '#ffe27a', 0.3); star.position.set(0, 1.25, 0.12);
      const bars = kit.bake(group(...[-0.5, 0, 0.5].map((y) => { const b = mesh(kit.box(2, 0.24, 0.14, 0.06), rail, 0, 1.15 + y, 0.1); b.rotation.z = y ? 0 : 0.5; return b; }))); bars.visible = false;
      const g = group(kit.bake(still), ...doors, star, bars);
      return { g, open: (k, good) => { doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * k * 2.1; }); star.visible = !bars.visible && !(good && k > 0.3); star.position.y = 1.25; star.rotation.z = k * 3; }, shut: (on) => { bars.visible = on; star.visible = !on; } };
    },
    board: (l) => {
      const c = EDGES[l], edge = mesh(kit.box(2.12, 1.04, 0.1, 0.06), kit.toy(c)), lit = mesh(kit.box(2.24, 1.16, 0.09, 0.07), kit.mat('#ffffff', { glow: '#ffffff', glowBy: 0.35 }), 0, 0, -0.02), ok = mesh(kit.box(2.24, 1.16, 0.09, 0.07), kit.toy('#1fa04f', { glow: '#1fa04f', glowBy: 0.25 }), 0, 0, -0.01), f = face(stage, 1.86, 0.8, '#3a2352');
      f.position.z = 0.1; const g = group(edge, lit, ok, mesh(kit.box(2, 0.92, 0.14, 0.06), kit.mat('#fffaf0', { rough: 0.8, coat: 0, glow: '#fff6e4', glowBy: 0.2 }), 0, 0, 0.012), f), balls: T.Object3D[] = [];
      for (const s of [-1, 1]) { const b = group(mesh(kit.sph, kit.toy(c, { rough: 0.2 }), 0, 0, 0, [0.2, 0.24, 0.2]), mesh(kit.cone(0.05, 0.07, 8), kit.toy(c), 0, -0.25, 0), mesh(kit.cap(0.008, 0.3, 4), rope, 0, -0.42, 0)); b.position.set(s * 0.86, 0.98, -0.05); g.add(b); balls.push(b); }
      lit.visible = ok.visible = false; g.traverse((o) => { o.castShadow = false; });
      return { g, say: (t, most) => { if (t) f.set(t, undefined, most); }, look: (h) => { lit.visible = h === 'here'; ok.visible = h === 'right'; }, tick: (n) => balls.forEach((b, i) => { b.rotation.z = stage.api.calm ? 0 : Math.sin(n * 2.1 + i + l) * 0.12; }) };
    },
    tick: (_, far) => drift.forEach((d) => { let z = (d.z + far * 0.4) % 130; if (z > 12) z -= 130; d.o.position.z = z; }),
  };
  return trackWorld(stage, dress);
}

/** Our fox from behind, on two quick legs. */
function foxRunner(kit: Kit): Dress['runner'] {
  const fox = kit.pal({ body: '#ff8a45', belly: '#fff2e0', ears: 'cat', scarf: '#2f9bff', feet: false }), fur = kit.mat('#ff8a45', { rough: 0.55, sheen: '#ffffff', coat: 0.15 }), tip = kit.mat('#fff2e0', { rough: 0.8 }), dark = kit.mat('#6b3420', { rough: 0.7 });
  fox.rotation.y = Math.PI; fox.traverse((o) => { o.receiveShadow = false; });
  // Its tail, and the ends of its scarf, out behind.
  const tail = new T.Group(); for (const [y, r, m] of [[0.1, 0.13, fur], [0.28, 0.19, fur], [0.48, 0.21, fur], [0.67, 0.17, tip], [0.81, 0.1, tip]] as const) tail.add(mesh(kit.sph, m, 0, y, Math.sin(y * 2) * 0.12, [r, r * 1.15, r])); tail.position.set(0, 0.36, 0.34);
  const ends = [-1, 1].map((s) => { const e = group(mesh(kit.box(0.13, 0.42, 0.05, 0.02), kit.mat('#2f9bff', { rough: 0.85, coat: 0 }), 0, -0.2, 0)); e.position.set(s * 0.09, 0.66, 0.36); return e; });
  const legs = [-1, 1].map((s) => { const l = group(mesh(kit.cap(0.1, 0.2, 12), fur, 0, -0.12, 0), mesh(kit.sph, dark, 0, -0.29, -0.06, [0.13, 0.09, 0.2])); l.position.set(s * 0.19, 0.36, 0); return l; });
  const arms = [-1, 1].map((s) => { const a = group(mesh(kit.cap(0.085, 0.2, 12), fur, 0, -0.14, 0)); a.position.set(s * 0.42, 0.75, 0); return a; });
  const body = group(fox, tail, ...ends, ...arms), all = group(body, ...legs), g = group(all); fox.position.y = 0.14; fox.arms('hide'); g.scale.setScalar(1.12);
  g.traverse((o) => { if (o !== g) o.receiveShadow = false; });
  return {
    g,
    pose: ({ stride, pace, y, jump, low, lean, hurt, joy, now }) => {
      const a = stride * Math.PI * 2, run = pace * (jump === null ? 1 : 0) * (1 - low), bad = hurt < 0.8 ? Math.sin((hurt / 0.8) * Math.PI) : 0, up = joy < 1.2 && jump === null && !low ? Math.abs(Math.sin(joy * 7)) * 0.35 * (1 - joy / 1.2) : 0;
      all.position.y = y + up + Math.abs(Math.sin(a)) * 0.1 * run; all.rotation.set(-0.16 * pace * (1 - low) + low * 0.85 - bad * 0.5, 0, -lean * 0.28 + Math.sin(hurt * 30) * bad * 0.12); all.position.z = low * -0.55; if (low) all.position.y = low * 0.16;
      body.position.y = Math.sin(a * 2) * 0.025 * run + (pace < 0.1 ? Math.sin(now * 2.4) * 0.012 : 0); body.rotation.z = Math.sin(a) * 0.06 * run; body.rotation.y = Math.sin(a) * 0.09 * run - lean * 0.35;
      legs.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.x = jump !== null ? (i ? 0.9 : -0.7) : low ? 0.5 : Math.sin(a) * s * 1.15 * run; l.position.y = 0.36 + Math.max(0, Math.cos(a) * s) * 0.1 * run; });
      arms.forEach((m, i) => { const s = i ? 1 : -1; m.rotation.x = jump !== null || joy < 0.9 ? 2.7 : low ? 1.4 : -Math.sin(a) * s * 1.1 * run + 0.25; m.rotation.z = s * (jump !== null || joy < 0.9 ? -0.35 : 0.28); });
      tail.rotation.x = 0.95 - y * 0.35 + Math.sin(a * 2) * 0.1 * run; tail.rotation.z = Math.sin(a) * 0.3 * run + lean * 0.5 + (pace < 0.1 ? Math.sin(now * 2) * 0.15 : 0);
      ends.forEach((e, i) => { e.rotation.x = -0.35 - pace * 0.95 + Math.sin(now * 13 + i * 2) * 0.16 * pace; e.rotation.z = lean * 0.4 + (i ? 0.1 : -0.1); });
    },
  };
}
