import * as T from 'three';
import { CAFE, cafeAt, PICNIC, plateBack } from '../places';
import { cutlery, glowing, lamp, metal, spot } from './adult';
import { group, mesh, type V3 } from './kit';
import type { PotatoSet } from './potato';
import type { Stage } from './stage';

// Hot potato's grown-up look: a long table in a café, seen from above, with a place laid for everyone and their name on a
// card in front of it. The potato is a baked one, on a dish, and everything on the table has its real shape.

const TOP = CAFE.top, F = TOP - 2.9;
const NAPKINS = ['#a04a3f', '#2f6a62', '#c08a3a', '#3f5a86', '#7a4a6c', '#5f7a48', '#b5653a', '#4a6f7c'];

export function cafe(stage: Stage): PotatoSet {
  const { scene, kit } = stage;
  scene.background = new T.Color('#1a2c2a'); scene.fog = new T.Fog('#20332f', 24, 50);
  stage.light('#ffdcb8', 1.05, [-6, 11, 4], '#ffe8d0', '#5a3a26', 1.05, 12);
  spot(stage, '#ffe2bd', 230, [1.5, 11, 2.5], [0, TOP, -0.6], 0.62, 0.9, kit.fine);
  const brass = metal(kit, '#e0ab57', 0.25), silver = metal(kit, '#d9dce3', 0.46), china = kit.mat('#f7f3ea', { rough: 0.25, coat: 0.9 }), wood = ['#6b4a36', '#755340', '#604230'].map((c) => kit.mat(c, { rough: 0.42, coat: 0.45 })), velvet = kit.mat('#b8603d', { rough: 0.9, coat: 0, sheen: '#ffc7a0' }), dark = kit.mat('#3a2216', { rough: 0.5, coat: 0.4 });
  const room = new T.Group(), tile = kit.box(0.98, 0.05, 0.98, 0.01), floor = ['#4d3527', '#5c4030'].map((c) => kit.mat(c, { rough: 0.6, coat: 0.2 }));
  for (let i = -18; i < 18; i++) for (let k = -10; k < 12; k++) room.add(mesh(tile, floor[Math.abs(i + k) % 2], i + 0.5, F, k));
  // The far side: a panelled wall, shelves with a light under each, and chairs pushed in.
  const wall = kit.mat('#2f5d57', { rough: 0.85, coat: 0 }), panel = kit.mat('#274f4a', { rough: 0.8, coat: 0 });
  room.add(mesh(kit.box(50, 13, 0.3, 0.02), wall, 0, F + 6.5, -10.6)); for (let i = -13; i <= 13; i++) room.add(mesh(kit.box(0.09, 4, 0.12, 0.01), panel, i * 1.5, F + 2, -10.4)); room.add(mesh(kit.box(50, 0.14, 0.2, 0.02), panel, 0, F + 4, -10.38));
  for (let k = 0; k < 2; k++) {
    const y = F + 5.4 + k * 1.8; room.add(mesh(kit.box(16, 0.12, 0.8, 0.02), dark, 0, y - 0.06, -10.05));
    for (let i = 0; i < 19; i++) {
      const x = (i - 9) * 0.82, pick = Math.floor(kit.r() * 4);
      if (pick < 2) for (let n = 0; n < 2 + pick; n++) room.add(mesh(kit.cyl(0.21, 0.15, 0.24, 20), kit.mat(['#f1e8d8', '#c9784f', '#6f8f86'][(i + n) % 3], { rough: 0.35, coat: 0.7 }), x, y + 0.12 + n * 0.2, -10));
      else if (pick === 2) { room.add(mesh(kit.cyl(0.2, 0.15, 0.3, 18), kit.mat('#b8694a', { rough: 0.9, coat: 0 }), x, y + 0.15, -10)); for (let n = 0; n < 9; n++) { const a = n * 0.7, l = mesh(kit.sph, kit.mat(n % 2 ? '#4f8a5e' : '#3a7050', { rough: 0.7, coat: 0.2 }), x + Math.cos(a) * 0.17, y + 0.5 + (n % 3) * 0.12, -10 + Math.sin(a) * 0.14, [0.07, 0.19, 0.04]); l.rotation.z = -Math.cos(a) * 0.7; room.add(l); } }
      else for (let n = 0; n < 4; n++) { const h = kit.rr(0.55, 0.78); room.add(mesh(kit.box(0.12, h, 0.4, 0.01), kit.mat(['#8a4a3a', '#d8b46a', '#3f6470', '#e6dcc8'][(i + n) % 4], { rough: 0.8, coat: 0 }), x + (n - 1.5) * 0.14, y + h / 2, -10)); }
    }
    const tube = mesh(kit.box(15.6, 0.04, 0.06, 0.01), glowing(kit, '#ffb566', 1.4), 0, y - 0.16, -10); tube.castShadow = false; scene.add(tube);
  }
  for (const x of [-5, 5]) lamp(stage, '#ffc080', 15, [x, F + 6.8, -8.6], 9);
  for (let i = -4; i <= 4; i++) { const x = i * 2.5, back = mesh(kit.box(1.7, 1.7, 0.3, 0.15), velvet, x, TOP + 0.35, -7.5); back.rotation.x = -0.08; room.add(back, mesh(kit.box(1.65, 0.32, 1.3, 0.14), velvet, x, TOP - 1, -6.9)); }
  // The table: long boards that go on past the frame, on every screen.
  const board = kit.box(23, 0.16, 0.96, 0.02);
  for (let i = 0; i < 17; i++) { const o = mesh(board, wood[(i * 2) % 3], (i % 2) * 0.4, TOP - 0.08, -5.75 + i * 0.975); o.castShadow = i === 0; room.add(o); }
  room.add(mesh(kit.box(22, 0.6, 0.3, 0.02), dark, 0, TOP - 0.45, -5.7)); // A runner along the middle, and small lights on it where there is room.
  const strip = kit.box(23, 0.012, 1.15, 0.005), run = mesh(strip, kit.mat('#3c5a52', { rough: 1, coat: 0 }), 0, TOP + 0.007, -1.75), hem = kit.box(23, 0.006, 0.05, 0.002); run.castShadow = false;
  room.add(run, mesh(hem, kit.mat('#c9a566', { rough: 0.9, coat: 0 }), 0, TOP + 0.015, -2.24), mesh(hem, kit.mat('#c9a566', { rough: 0.9, coat: 0 }), 0, TOP + 0.015, -1.26)); scene.add(kit.bake(room));
  const lights = new T.Group(), cup = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, roughness: 0.05, clearcoat: 1, envMapIntensity: 5 })), flames: T.Mesh[] = [];
  for (const x of [-7.6, -0.55, 0, 0.55, 7.6]) { const g = mesh(kit.cyl(0.17, 0.14, 0.24, 28), cup, x, TOP + 0.13, -1.75), f = mesh(kit.sph, glowing(kit, '#ffcf7a', 2.6), x, TOP + 0.22, -1.75, [0.035, 0.08, 0.035]); g.castShadow = f.castShadow = false; flames.push(f); lights.add(g, mesh(kit.cyl(0.12, 0.12, 0.1, 24), china, x, TOP + 0.07, -1.75), f); }
  scene.add(lights);

  const forkShape = kit.keep(cutlery('fork')), knifeShape = kit.keep(cutlery('knife')), spoonShape = kit.keep(cutlery('spoon')), cream = kit.mat('#fbeec2', { rough: 0.7, coat: 0.25, sheen: '#ffffff' }), butter = kit.mat('#f5cd55', { rough: 0.35, coat: 0.6 });
  const plate = kit.cyl(0.37, 0.25, 0.04, 56), rim = kit.ring(0.345, 0.006), well = kit.cyl(0.245, 0.235, 0.012, 48), mat = kit.box(1.24, 0.015, 0.84, 0.007), linen = kit.mat('#d9cdb8', { rough: 0.95, coat: 0 }), cloth = kit.box(0.17, 0.016, 0.72, 0.006), card = kit.box(PICNIC.board.w, PICNIC.board.h, 0.025, 0.008), edge = kit.box(PICNIC.board.w, 0.03, 0.035, 0.008);
  let count = 0;

  // A jacket potato on a plain dish: an oval potato in its rough brown skin, cut in a cross and pressed open, with the
  // white inside pushed up, a pat of butter melting into it and a few chives.
  const dish = new T.Group(), plain = kit.keep(new T.LatheGeometry([[0, 0.02], [0.5, 0.02], [0.56, 0], [0.6, 0.02], [0.82, 0.09], [0.99, 0.15], [1.02, 0.17], [1, 0.19], [0.97, 0.185], [0.78, 0.12], [0.62, 0.075], [0, 0.07]].map(([x, y]) => new T.Vector2(x, y)), 72)), line = mesh(kit.ring(0.955, 0.009), kit.mat('#7d8f96', { rough: 0.4 }), 0, 0.183, 0); line.rotation.x = Math.PI / 2;
  dish.add(mesh(plain, china), line);
  const lump = kit.keep(new T.SphereGeometry(1, kit.fine ? 220 : 110, kit.fine ? 150 : 76)), v = lump.attributes.position, tint = new Float32Array(v.count * 3), c = new T.Color(), skin = new T.Color('#8a5a34'), burnt = new T.Color('#4f2f1b'), pale = new T.Color('#fff4cf'), warm = new T.Color('#efcf85');
  const bumps = (x: number, y: number, z: number) => Math.sin(x * 7.1 + Math.sin(z * 9.3) * 1.3) * Math.sin(z * 8.3 + y * 6.1 + Math.sin(x * 11.7)), fine = (x: number, y: number, z: number) => bumps(x * 2.7 + 1, y * 2.7, z * 2.7 + 2) * 0.6 + bumps(x * 6.3, y * 6.3 + 4, z * 6.3) * 0.4;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i), lie = 1 + 0.035 * Math.sin(x * 2.6 + 0.8) + 0.02 * Math.sin(z * 4 + x * 2);
    // How far inside the cut it is: two slits across each other, widest where they meet, ragged at the edge.
    const slit = (a: number, b: number, long: number, wide: number) => wide * Math.max(0, 1 - (a / long) ** 2) ** 0.8 - Math.abs(b), open = y > 0 ? Math.max(slit(x, z, 0.74, 0.3), slit(z, x, 0.8, 0.24)) + 0.02 * bumps(x * 3, 0, z * 3) : -1, inside = Math.min(1, Math.max(0, open / 0.05)), lip = Math.exp(-((open + 0.035) ** 2) / 0.0022) * (y > 0 ? 1 : 0), crumb = fine(x * 1.5, y, z * 1.5);
    const k = lie + (1 - inside) * 0.012 * fine(x, y, z), high = y * 0.42 * k + inside * (0.035 + 0.05 * crumb + 0.09 * Math.max(0, 1 - (x * x + z * z) / 0.2)) + lip * 0.055;
    v.setXYZ(i, x * k * 0.75 * (1 + 0.05 * x), high, z * k * 0.5);
    const spots = Math.max(0, fine(x * 2.2, y * 2.2, z * 2.2) - 0.25); c.copy(skin).lerp(burnt, Math.min(1, 0.32 + 0.3 * fine(x, y, z) + spots + (y < -0.1 ? 0.35 : 0))).lerp(new T.Color('#b98350'), lip * 0.5);
    if (inside) c.lerp(new T.Color().copy(warm).lerp(pale, Math.min(1, Math.max(0, 0.62 + crumb * 0.7))), inside); c.toArray(tint, i * 3);
  }
  lump.setAttribute('color', new T.BufferAttribute(tint, 3)); lump.computeVertexNormals();
  const jacket = mesh(lump, kit.keep(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.86, sheen: 0.25, sheenColor: new T.Color('#ffe9c0'), sheenRoughness: 0.8 })), 0, 0.46, 0);
  const pat = mesh(kit.box(0.2, 0.075, 0.17, 0.018), butter, 0.01, 1.01, 0.0), pool = mesh(kit.sph, kit.keep(new T.MeshPhysicalMaterial({ color: '#f7c63f', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.86 })), 0.02, 0.965, 0.03, [0.19, 0.035, 0.16]), drip = mesh(kit.sph, pool.material as T.Material, 0.17, 0.925, 0.08, [0.13, 0.03, 0.055]); pat.rotation.set(0.1, 0.5, -0.12); drip.rotation.z = -0.3;
  // Chives: short green tubes, scattered over the top, some on the dish.
  const chive = kit.cap(0.012, 0.055, 6), green = ['#4f9a44', '#3b7f36'].map((x) => kit.mat(x, { rough: 0.6, coat: 0.2 }));
  const greens = new T.Group();
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 0.07 + 0.36 * Math.sqrt(i / 26), o = mesh(chive, green[i % 2], Math.cos(a) * d * 1.15, 0, Math.sin(a) * d * 0.62), q = o.position; q.y = topAt(q.x, q.z) + 0.012; o.rotation.set(Math.PI / 2, 0, kit.rr(0, 3.1), 'YXZ'); o.rotation.y = kit.rr(0, 3.1); greens.add(o); }
  function topAt(x: number, z: number) { let best = 9, high = 0.8; for (let i = 0; i < v.count; i += 3) { if (v.getY(i) < 0) continue; const d = (v.getX(i) - x) ** 2 + (v.getZ(i) - z) ** 2; if (d < best) { best = d; high = v.getY(i); } } return high + 0.46; }
  const whole = group(kit.bake(dish), jacket, pat, pool, drip, kit.bake(greens)); for (const o of [pat, pool, drip]) { const at = topAt(o.position.x, o.position.z); o.position.y = at + (o === pat ? 0.035 : 0.006); }

  return {
    cam: CAFE.cam, seat: cafeAt, stand: () => { lights.visible = !stage.tall; }, placed: () => {}, potato: whole, size: 0.54, steam: [0.3, 5], cream, puff: '#fff3d6', lively: false, tick: (now, calm) => flames.forEach((f, i) => { f.scale.y = 0.08 + (calm ? 0 : Math.sin(now * 8 + i * 2) * 0.008); }),
    hands: (w) => [0, 0.05, plateBack(w)],
    guest: () => {
      const place = new T.Group(), mash = new T.Group(), figure = new T.Group() as unknown as ReturnType<PotatoSet['guest']>['figure'], ink = NAPKINS[count++ % NAPKINS.length];
      place.add(mesh(mat, linen, 0, 0.008, 0), mesh(plate, china, 0, 0.036, 0), mesh(rim, brass, 0, 0.058, 0), mesh(well, kit.mat('#efe9dc', { rough: 0.3 }), 0, 0.054, 0), mesh(cloth, kit.mat(ink, { rough: 0.95, coat: 0 }), -0.49, 0.024, 0));
      place.children[2].rotation.x = Math.PI / 2;
      for (const [shape, x, y] of [[forkShape, -0.49, 0.045], [knifeShape, 0.455, 0.028], [spoonShape, 0.56, 0.028]] as const) place.add(mesh(shape, silver, x, y, 0, 0.56));
      for (const [x, y, z, s] of [[0, 0.1, 0, 0.17], [-0.11, 0.09, 0.05, 0.11], [0.12, 0.09, 0.04, 0.11], [0.02, 0.17, -0.02, 0.11], [0.04, 0.08, -0.12, 0.1], [-0.2, 0.07, -0.08, 0.05]]) mash.add(mesh(kit.ball, cream, x, y, z, [s, s * 0.62, s]));
      mash.add(mesh(kit.box(0.09, 0.04, 0.09, 0.012), butter, 0.03, 0.245, -0.01));
      // Everything on the table moves with its card, which is nearer to us.
      figure.add(place); figure.arms = figure.look = figure.blink = () => {}; const food = group(mash);
      const name = kit.words('', PICNIC.board.w / PICNIC.board.h, '#2a2320'), sign = group(mesh(card, kit.mat('#fffaf0', { rough: 0.8, coat: 0 })), mesh(edge, kit.mat(ink, { rough: 0.6 }), 0, -PICNIC.board.h / 2 + 0.02, 0.004), name);
      name.scale.setScalar(PICNIC.board.w * 0.96); name.position.set(0, 0.012, 0.018); sign.rotation.x = CAFE.tilt; sign.userData.back = [place, mash];
      return { g: group(figure, food, sign), figure, mash: food, board: sign, name };
    },
    // A card stands on its lower edge, and the plate lies clear of it whatever its size.
    board: (o, w) => { const h = (PICNIC.board.h * w) / 2; o.position.set(0, h * Math.cos(CAFE.tilt), h * Math.sin(CAFE.tilt)); for (const c of o.userData.back as T.Object3D[]) c.position.z = plateBack(w); },
  };
}
export const cafeLook = { glow: [0.22, 0.45, 1.6] as V3, around: 0.16 };
