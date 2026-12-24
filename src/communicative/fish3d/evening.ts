import * as T from 'three';
import { at, group, mesh, type V3 } from '../../minigames/three/kit';
import type { Stage } from '../../minigames/three/stage';
import type { Setting, TableApi } from './table';

// Adult: a walnut card table by the window of a café in the evening. A warm lamp over it, leather chairs, a glass and a
// candle here and there. Nobody is drawn: each person has a place card with their name, and their cards in a brass stand.

const F = -3.1;

export function eveningSetting(stage: Stage<TableApi>): Setting {
  const { scene, kit, api } = stage;
  scene.background = new T.Color('#120f14'); scene.fog = new T.Fog('#17131a', 20, 46);
  const metal = (c: string, rough: number, shine = 3.2) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: shine }));
  const brass = metal('#d9a55a', 0.28), wood = kit.mat('#5a3420', { rough: 0.42, coat: 0.7 }), dark = kit.mat('#331d13', { rough: 0.5, coat: 0.5 }), leather = kit.mat('#7a3f28', { rough: 0.6, coat: 0.25, sheen: '#ffb98a' });
  const clear = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, envMapIntensity: 5, depthWrite: false, side: T.DoubleSide }));
  const glow = (c: string, by: number) => kit.mat(c, { rough: 1, coat: 0, glow: c, glowBy: by });
  const bulb = (c: string, power: number, p: V3, far: number) => { const o = new T.PointLight(c, power, far, 1.7); o.position.set(...p); scene.add(o); return o; };
  stage.light('#ffe2c4', 0.6, [-5, 9, 6], '#ffe6cf', '#3a2a26', 0.95, 9);
  const over = new T.SpotLight('#ffe6c6', 105, 40, 0.5, 0.85, 1.6); over.position.set(0, 10, 1.6); over.target.position.set(0, 0, -0.4); over.castShadow = true; over.shadow.mapSize.setScalar(kit.fine ? 2048 : 1024); over.shadow.bias = -0.0005; over.shadow.normalBias = 0.03; over.shadow.radius = 6; scene.add(over, over.target);

  // The room: a wooden floor, a panelled wall, and three tall windows with the city's lights a long way off.
  const room = new T.Group(), wall = kit.mat('#3c5f66', { rough: 0.85, coat: 0 }), rail = kit.mat('#2f4c52', { rough: 0.8, coat: 0 }), Zw = -10.4;
  for (let i = -13; i < 13; i++) for (let k = 0; k < 7; k++) { const b = mesh(kit.box(1.5, 0.05, 0.46, 0.01), kit.mat(['#5b3a28', '#66422d', '#52341f'][(i * 3 + k * 5 + 60) % 3], { rough: 0.5, coat: 0.35 }), i * 1.5 + (k % 2) * 0.75, F, -9.8 + k * 0.48); room.add(b); }
  room.add(mesh(kit.box(46, 0.06, 26, 0.01), kit.mat('#5b3a28', { rough: 0.55, coat: 0.3 }), 0, F - 0.03, 2.5));
  const span: [number, number][] = [[-23, -9.1], [-5.1, -2], [2, 5.1], [9.1, 23]];
  for (const [a, b] of span) room.add(mesh(kit.box(b - a, 11, 0.4, 0.02), wall, (a + b) / 2, F + 5.5, Zw));
  for (const [a, b] of [[-9.1, -5.1], [-2, 2], [5.1, 9.1]]) {
    const cx = (a + b) / 2, w = b - a; room.add(mesh(kit.box(w, 1.5, 0.4, 0.02), wall, cx, F + 0.75, Zw), mesh(kit.box(w + 0.5, 0.14, 0.75, 0.03), dark, cx, F + 1.55, Zw + 0.2), mesh(kit.box(w, 3, 0.4, 0.02), wall, cx, F + 9.6, Zw));
    for (const s of [-1, 1]) { room.add(mesh(kit.box(0.2, 6.8, 0.55, 0.02), dark, cx + s * (w / 2), F + 4.9, Zw + 0.1)); for (let k = 0; k < 4; k++) room.add(mesh(kit.cap(0.17, 6, 10), kit.mat('#6b2a34', { rough: 0.95, coat: 0 }), cx + s * (w / 2 - 0.08 + k * 0.22), F + 4.6, Zw + 0.5 + (k % 2) * 0.1)); }
    for (let k = 1; k < 3; k++) room.add(mesh(kit.box(0.07, 6.6, 0.12, 0.01), dark, a + (w * k) / 3, F + 4.8, Zw)); for (const y of [3.5, 5.6]) room.add(mesh(kit.box(w, 0.07, 0.12, 0.01), dark, cx, F + y, Zw));
  }
  for (const x of [-21, -17.5, -14, -10.7, -3.55, 3.55, 10.7, 14, 17.5, 21]) for (const [y, h] of [[0.85, 1.1], [4.4, 5]]) { const w = Math.abs(x) < 5 ? 2 : 2.4; for (const s of [-1, 1]) room.add(mesh(kit.box(0.08, h, 0.08, 0.01), rail, x + (s * w) / 2, F + y, Zw + 0.22), mesh(kit.box(w, 0.08, 0.08, 0.01), rail, x, F + y + (s * h) / 2, Zw + 0.22)); }
  room.add(mesh(kit.box(46, 0.3, 0.5, 0.02), dark, 0, F + 0.15, Zw + 0.1));
  // A sideboard with books and plants on each side.
  for (const s of [-1, 1]) {
    room.add(mesh(kit.box(3.6, 1.6, 0.9, 0.05), wood, s * 11.4, F + 0.8, Zw + 0.95)); for (const k of [-1, 0, 1]) room.add(mesh(kit.ball, brass, s * 11.4 + k * 1.1, F + 0.95, Zw + 1.42, 0.06));
    for (let n = 0; n < 7; n++) { const h = kit.rr(0.6, 0.85); room.add(mesh(kit.box(0.15, h, 0.5, 0.01), kit.mat(['#8a4a3a', '#d8b46a', '#3f6470', '#e6dcc8'][n % 4], { rough: 0.8, coat: 0 }), s * 11.9 + n * 0.17 - 0.3, F + 1.6 + h / 2, Zw + 0.95)); }
    const pot = new T.Group(); pot.add(mesh(kit.cyl(0.42, 0.3, 0.7, 24), kit.mat('#b8694a', { rough: 0.85, coat: 0 }), 0, 0.35, 0)); for (let n = 0; n < 17; n++) { const a = n * 2.4, l = mesh(kit.sph, kit.mat(n % 2 ? '#4f8a5e' : '#356b4b', { rough: 0.6, coat: 0.3 }), Math.cos(a) * 0.42, 1.05 + (n % 5) * 0.27, Math.sin(a) * 0.36, [0.16, 0.52, 0.05]); l.rotation.set(Math.sin(a) * 0.55, -a, -Math.cos(a) * 0.65); pot.add(l); }
    pot.position.set(s * 7.95, F, Zw + 1.8); pot.scale.setScalar(1.25); room.add(pot);
  }
  scene.add(kit.bake(room));
  const night = kit.sky('#0c1230', '#2b2f63', '#e08a5e', { dir: [0.2, 0.0, -1], color: '#ff9a62', power: 0.25 }); (night.material as T.ShaderMaterial).depthTest = true; scene.add(night);
  for (let i = 0; i < 150; i++) { const o = mesh(kit.ball, glow(['#ffc37a', '#ffe0b0', '#ff9a6a', '#9fc4ff'][i % 4], 1.1), kit.rr(-16, 16), F + 1.4 + kit.r() ** 2 * 4.4, kit.rr(-19, -15), kit.rr(0.03, 0.085)); o.castShadow = o.receiveShadow = false; (o.material as T.MeshStandardMaterial).fog = false; scene.add(o); }
  // Lamps on the wall between the windows.
  for (const x of [-3.55, 3.55]) { scene.add(mesh(kit.box(0.14, 0.7, 0.12, 0.03), brass, x, F + 5.2, Zw + 0.3), mesh(kit.cyl(0.22, 0.34, 0.5, 28), glow('#ffcf94', 0.8), x, F + 5.55, Zw + 0.62)); bulb('#ffc890', 15, [x, F + 5.7, Zw + 1.3], 8); }

  // The table: walnut with a brass line, and dark green leather let into the middle.
  const R = 3.55, table = new T.Group();
  table.add(mesh(kit.cyl(R, R - 0.06, 0.22, 110), wood, 0, -0.13, 0), mesh(kit.cyl(R - 0.12, R - 0.4, 0.5, 80), dark, 0, -0.45, 0), mesh(kit.cyl(0.55, 0.8, 2.3, 40), dark, 0, F + 1.4, 0), mesh(kit.cyl(1.7, 1.9, 0.2, 60), dark, 0, F + 0.1, 0));
  scene.add(kit.bake(table));
  const hide = mesh(kit.cyl(R - 0.78, R - 0.78, 0.02, 100), kit.mat('#17453d', { rough: 0.82, coat: 0.08, sheen: '#7fd0b4' }), 0, -0.014, 0); hide.castShadow = false; scene.add(hide);
  for (const [r, t] of [[R - 0.76, 0.022], [R - 0.94, 0.008], [R - 0.14, 0.012]]) { const o = mesh(kit.keep(new T.TorusGeometry(r, t, 10, 140)), brass, 0, -0.008, 0); o.rotation.x = Math.PI / 2; scene.add(o); }

  // Small things on the table: a candle in a glass, and a cup.
  const flames: T.Mesh[] = [], candle = (x: number, z: number) => { const g = group(mesh(kit.cyl(0.2, 0.17, 0.34, 32), clear, 0, 0.17, 0), mesh(kit.cyl(0.16, 0.15, 0.17, 28), kit.mat('#fff3df', { rough: 0.6, coat: 0, glow: '#ff9a4a', glowBy: 0.4 }), 0, 0.09, 0)); g.children[0].castShadow = false; const f = mesh(kit.sph, glow('#ffcf7a', 3), x, 0.26, z, [0.03, 0.07, 0.03]); f.castShadow = false; flames.push(f); g.position.set(x, 0, z); scene.add(g, f); return bulb('#ff9d52', 2, [x, 0.55, z], 3.4); };
  const glims = [candle(-2.55, 1)]; // clear of the place cards, held upright or sideways; the cup is across from it
  // A teaspoon in one piece: a handle that widens towards its end and rises at the neck, and a filled bowl, egg-shaped and slightly hollow.
  const teaspoon = () => {
    const L = 44, W = 10, at: number[] = [], faces: number[] = [];
    for (let i = 0; i <= L; i++) {
      const y = -0.6 + (1.2 * i) / L, b = Math.max(0, Math.min(1, (y - 0.16) / 0.44)), end = Math.min(1, (y + 0.6) / 0.05);
      const handle = (0.026 + 0.034 * Math.max(0, -y / 0.6) ** 1.6) * Math.sqrt(1 - (1 - end) ** 2 * 0.9), bowl = 0.135 * Math.sqrt(Math.max(0, 1 - ((b - 0.56) / (b < 0.56 ? 0.6 : 0.44)) ** 2)), w = i === L ? 0.002 : Math.max(y < 0.3 ? handle : 0, bowl);
      for (let k = 0; k <= W; k++) { const v = -1 + (2 * k) / W; at.push(v * w, 0.03 + 0.045 * Math.exp(-((y - 0.12) ** 2) / 0.02) + (b > 0 ? -0.05 * Math.sin(Math.PI * b) * (1 - v * v) + 0.008 : 0.01 * (1 - v * v)), -y); }
    }
    for (let i = 0; i < L; i++) for (let k = 0; k < W; k++) { const a = i * (W + 1) + k, c = a + W + 1; faces.push(a, a + 1, c, a + 1, c + 1, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(faces); g.computeVertexNormals(); return kit.keep(g);
  };
  const silver = kit.keep(new T.MeshPhysicalMaterial({ color: '#c9cbd0', roughness: 0.28, clearcoat: 1, side: T.DoubleSide }));
  const spoon = () => { const o = group(mesh(teaspoon(), silver)); o.scale.setScalar(0.44); o.position.set(0.02, 0.055, 0.29); o.rotation.y = -1.25; return o; };
  const cup = (x: number, z: number, turn: number) => { const g = new T.Group(), china = kit.mat('#f4ede0', { rough: 0.22, coat: 0.9, glow: '#ffe9cf', glowBy: 0.22 }), handle = mesh(kit.ring(0.09, 0.02), china, 0.25, 0.16, 0); g.add(mesh(kit.cyl(0.38, 0.24, 0.045, 44), china, 0, 0.025, 0), mesh(kit.cyl(0.21, 0.13, 0.24, 36), china, 0, 0.16, 0), mesh(kit.cyl(0.185, 0.185, 0.012, 32), kit.mat('#3a1d10', { rough: 0.15, coat: 1 }), 0, 0.278, 0), handle, spoon()); g.position.set(x, 0, z); g.rotation.y = turn; scene.add(g); };
  cup(2.35, 1.5, 0.5);
  const gold = Array.from({ length: 44 }, (_, i) => { const o = mesh(kit.ball, glow(i % 3 ? '#ffce7a' : '#fff0c8', 1.6), 0, 0, 0, kit.rr(0.018, 0.045)); o.castShadow = false; o.visible = false; o.userData.v = [kit.rr(-3.4, 3.4), kit.rr(0.5, 2.4), kit.rr(-1.2, 1.6), kit.rr(0, 0.5)]; scene.add(o); return o; });
  const warm = bulb('#ffc87a', 0, [0, 2.4, 1], 9); let party = 9; const from = new T.Vector3();

  return {
    ring: 4.35, face: 1.0, top: 1.72, wide: 1.05, bend: 0.1, lit: 0.71,
    fan: { y: 0.36, z: 1.16, tilt: 0.3, size: 0.72 }, tag: { z: 1.95, tilt: 0.42, board: (w, h) => group(mesh(kit.box(w + 0.012, h + 0.012, 0.03, 0.008), brass), mesh(kit.box(w, h, 0.03, 0.008), kit.mat('#fbf6ea', { rough: 0.8, coat: 0 }), 0, 0, 0.012)) },
    sitter: (n) => {
      // A leather chair: a deep back with a seam round it and rows of buttons, and a brass line of studs.
      const g = new T.Group(), ch = new T.Group(), back = new T.Group(); back.add(mesh(kit.box(2.1, 1.75, 0.3, 0.15), leather, 0, 0, 0), mesh(kit.box(1.78, 1.42, 0.16, 0.08), kit.mat('#8d4b30', { rough: 0.62, coat: 0.2, sheen: '#ffb98a' }), 0, 0.02, 0.12));
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - (r % 2); k++) back.add(mesh(kit.ball, dark, (k - (3 - (r % 2)) / 2) * 0.46, 0.42 - r * 0.38, 0.2, [0.035, 0.035, 0.02]));
      for (let k = 0; k < 15; k++) back.add(mesh(kit.ball, brass, (k - 7) * 0.13, 0.8, 0.14, 0.026)); back.position.set(0, 0.72, -0.62); back.rotation.x = -0.12;
      ch.add(back, mesh(kit.box(2, 0.36, 1.7, 0.15), leather, 0, -0.5, 0.15)); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; ch.add(mesh(kit.cyl(0.06, 0.04, 2.3, 10), dark, Math.cos(a) * 0.6, F + 1.25, Math.sin(a) * 0.6)); }
      const still = kit.bake(ch); still.position.z = -0.35; g.add(still);
      // Their cards stand in a brass holder; a glass beside it.
      const stand = new T.Group(); stand.add(mesh(kit.box(1.0, 0.07, 0.3, 0.03), brass, 0, 0.035, 0.0), mesh(kit.box(0.92, 0.13, 0.03, 0.012), brass, 0, 0.13, 0.1), mesh(kit.box(0.92, 0.1, 0.03, 0.012), brass, 0, 0.12, -0.08)); stand.position.set(0, 0, 1.16); g.add(kit.bake(stand));
      if (n % 2 === 0) { const drink = group(mesh(kit.cyl(0.19, 0.15, 0.56, 32), clear, 0, 0.29, 0), mesh(kit.cyl(0.165, 0.14, 0.36, 32), kit.keep(new T.MeshPhysicalMaterial({ color: ['#e8944a', '#c9484a', '#e8c25a'][n % 3], transparent: true, opacity: 0.82, roughness: 0.08, envMapIntensity: 1.5 })), 0, 0.2, 0), mesh(kit.box(0.1, 0.1, 0.1, 0.02), clear, 0.03, 0.37, 0.02)); drink.children.forEach((o) => { o.castShadow = false; }); g.add(at(drink, 0.86, 0, 1.25)); }
      return { g };
    },
    cheer: (p) => { party = 0; from.copy(p); api.sound('end'); },
    tick: (dt, now) => {
      if (party < 3) { party += dt; gold.forEach((o) => { const [a, b, c, d] = o.userData.v as number[], q = Math.max(0, party - d); o.visible = q > 0 && q < 2.4; const e = 1 - Math.exp(-q * 1.7); o.position.set(from.x + a * e, from.y + b * e - q * q * 0.12 + Math.sin(q * 5 + a) * 0.04, from.z + c * e); }); warm.intensity = Math.max(0, Math.sin(Math.min(1, party / 2.6) * Math.PI)) * 9; }
      if (api.calm) return; glims.forEach((g, i) => { g.intensity = 1.3 + Math.sin(now * 8 + i * 2) * 0.16; }); flames.forEach((f, i) => { f.scale.y = 0.07 + Math.sin(now * 9 + i * 2) * 0.008; });
    },
  };
}
