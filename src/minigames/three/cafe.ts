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
  const brass = metal(kit, '#e0ab57', 0.25), silver = metal(kit, '#e4e7ec', 0.2), china = kit.mat('#f7f3ea', { rough: 0.25, coat: 0.9 }), wood = ['#6b4a36', '#755340', '#604230'].map((c) => kit.mat(c, { rough: 0.42, coat: 0.45 })), velvet = kit.mat('#b8603d', { rough: 0.9, coat: 0, sheen: '#ffc7a0' }), dark = kit.mat('#3a2216', { rough: 0.5, coat: 0.4 });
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

  // A baked potato on its dish: brown skin, open along the top, with butter in it.
  const skin = kit.mat('#7d5536', { rough: 0.85, coat: 0.05 }), flesh = kit.mat('#f6e3a4', { rough: 0.8, coat: 0.1 }), dish = group(mesh(kit.cyl(0.92, 0.7, 0.09, 64), silver, 0, 0.045, 0), mesh(kit.ring(0.91, 0.03), silver, 0, 0.09, 0));
  dish.children[1].rotation.x = Math.PI / 2;
  const lump = kit.keep(new T.SphereGeometry(1, 48, 32)), v = lump.attributes.position;
  for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i), z = v.getZ(i), k = 1 + 0.045 * Math.sin(x * 4.1 + 1) + 0.03 * Math.sin(y * 7 + z * 5) + 0.012 * Math.sin(x * 23 + z * 19); v.setXYZ(i, x * k * 0.72, (y * k + 0.1 * x * x) * 0.41, z * k * 0.46); }
  lump.computeVertexNormals();
  dish.add(mesh(lump, skin, 0, 0.45, 0), mesh(kit.sph, flesh, 0, 0.74, 0, [0.5, 0.15, 0.17]), mesh(kit.sph, flesh, 0.02, 0.73, 0.02, [0.15, 0.15, 0.32]));
  for (const [x, z, s] of [[-0.3, 0.05, 0.1], [0.28, -0.04, 0.11], [0.05, 0.17, 0.09], [-0.08, -0.14, 0.1], [0.14, 0.06, 0.09]]) dish.add(mesh(kit.ball, flesh, x, 0.85, z, [s, s * 0.7, s]));
  const pat = mesh(kit.box(0.23, 0.09, 0.2, 0.02), butter, -0.02, 0.93, 0.01), parsley = kit.mat('#4f8a4a', { rough: 0.8, coat: 0 }); pat.rotation.y = 0.5; dish.add(pat);
  for (let i = 0; i < 12; i++) dish.add(mesh(kit.ball, parsley, kit.rr(-0.4, 0.4), 0.885, kit.rr(-0.1, 0.1), [0.03, 0.012, 0.022]));

  return {
    cam: CAFE.cam, seat: cafeAt, stand: () => { lights.visible = !stage.tall; }, placed: () => {}, potato: kit.bake(dish), size: 0.54, steam: [0.3, 5], cream, puff: '#fff3d6', lively: false, tick: (now, calm) => flames.forEach((f, i) => { f.scale.y = 0.08 + (calm ? 0 : Math.sin(now * 8 + i * 2) * 0.008); }),
    hands: (w) => [0, 0.05, plateBack(w)],
    guest: (p) => {
      const place = new T.Group(), mash = new T.Group(), figure = new T.Group() as unknown as ReturnType<PotatoSet['guest']>['figure'], ink = NAPKINS[count++ % NAPKINS.length];
      place.add(mesh(mat, linen, 0, 0.008, 0), mesh(plate, china, 0, 0.036, 0), mesh(rim, brass, 0, 0.058, 0), mesh(well, kit.mat('#efe9dc', { rough: 0.3 }), 0, 0.054, 0), mesh(cloth, kit.mat(ink, { rough: 0.95, coat: 0 }), -0.49, 0.024, 0));
      place.children[2].rotation.x = Math.PI / 2;
      for (const [shape, x, y] of [[forkShape, -0.49, 0.045], [knifeShape, 0.455, 0.028], [spoonShape, 0.56, 0.028]] as const) place.add(mesh(shape, silver, x, y, 0, 0.56));
      for (const [x, y, z, s] of [[0, 0.1, 0, 0.17], [-0.11, 0.09, 0.05, 0.11], [0.12, 0.09, 0.04, 0.11], [0.02, 0.17, -0.02, 0.11], [0.04, 0.08, -0.12, 0.1], [-0.2, 0.07, -0.08, 0.05]]) mash.add(mesh(kit.ball, cream, x, y, z, [s, s * 0.62, s]));
      mash.add(mesh(kit.box(0.09, 0.04, 0.09, 0.012), butter, 0.03, 0.245, -0.01));
      // Everything on the table moves with its card, which is nearer to us.
      figure.add(place); figure.arms = figure.look = figure.blink = () => {}; const food = group(mash);
      const name = kit.words(p.name, PICNIC.board.w / PICNIC.board.h, '#2a2320'), sign = group(mesh(card, kit.mat('#fffaf0', { rough: 0.8, coat: 0 })), mesh(edge, kit.mat(ink, { rough: 0.6 }), 0, -PICNIC.board.h / 2 + 0.02, 0.004), name);
      name.scale.setScalar(PICNIC.board.w * 0.96); name.position.set(0, 0.012, 0.018); sign.rotation.x = CAFE.tilt; sign.userData.back = [place, mash];
      return { g: group(figure, food, sign), figure, mash: food, board: sign };
    },
    // A card stands on its lower edge, and the plate lies clear of it whatever its size.
    board: (o, w) => { const h = (PICNIC.board.h * w) / 2; o.position.set(0, h * Math.cos(CAFE.tilt), h * Math.sin(CAFE.tilt)); for (const c of o.userData.back as T.Object3D[]) c.position.z = plateBack(w); },
  };
}
export const cafeLook = { glow: [0.22, 0.45, 1.6] as V3, around: 0.16 };
