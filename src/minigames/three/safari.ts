import * as T from 'three';
import { baseOf, wordsOf, type MiniMark } from '../rules';
import { herd, walkTime, WALK } from '../soundRules';
import { beastAt, beastHit, inSight, pastEdge, SAFARI, safariPlan, signSize, signUp, strollAt } from '../places';
import type { Hit, World } from '../world';
import { at, ease, group, mesh, type Kit, type Sign, type V3 } from './kit';
import type { Stage } from './stage';
import { street } from './street';

// Sound safari: a word is heard, and the animals walk past with words on their signs. The one carrying the word that
// was heard is photographed before it has gone. Nothing shows the word until then, except its sign.

export type Beast = T.Group & { step: (t: number, still: boolean) => void; turn: (to: 1 | -1) => void; nod: (v: number) => void };
type Coat = { body: string; belly: string; neck?: number; size?: number; ears?: 'big' | 'round' | 'mane' | 'leaf'; trunk?: boolean; stripes?: string; spots?: string; horns?: string; snout?: number; mane?: string };
const COATS: Coat[] = [
  { body: '#8fa6d8', belly: '#cdd9f5', ears: 'big', trunk: true, size: 1.08 },
  { body: '#ffd35a', belly: '#fff1c4', neck: 0.62, ears: 'leaf', spots: '#d98a35', horns: '#a8642a' },
  { body: '#f7f3ee', belly: '#ffffff', neck: 0.26, ears: 'leaf', stripes: '#3b3550', mane: '#3b3550' },
  { body: '#f7b04e', belly: '#ffe7bd', ears: 'mane', mane: '#c8622d' },
  { body: '#b58ad6', belly: '#e6d2f5', ears: 'round', snout: 1.35, size: 1.02 },
  { body: '#7ed0a2', belly: '#e0f8d8', ears: 'round', horns: '#fff0d0', snout: 1.15, spots: '#4fae84' },
];

/** One of our own animals on four legs, looking along x, about 2.6 high with its feet at 0. */
function beast(kit: Kit, c: Coat): Beast {
  const m = kit.mat(c.body, { rough: 0.55, sheen: '#ffffff', coat: 0.15 }), pale = kit.mat(c.belly, { rough: 0.7 }), black = kit.toy('#1d1a22', { rough: 0.08 }), white = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.8 });
  const body = new T.Group(), barrel = mesh(kit.cap(0.72, 0.95, 28), m, 0, 1.35, 0); barrel.rotation.z = Math.PI / 2;
  const under = mesh(kit.cap(0.6, 0.85, 20), pale, 0, 1.18, 0); under.rotation.z = Math.PI / 2;
  body.add(barrel, under);
  if (c.stripes) for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) { const r = Math.abs(x) > 0.5 ? 0.7 : 0.735, s = mesh(kit.ring(r, 0.045), kit.mat(c.stripes, { rough: 0.8 }), x, 1.35, 0); s.rotation.y = Math.PI / 2; body.add(s); }
  if (c.spots) for (const [x, y, z, s] of [[-0.6, 1.72, 0.55, 0.17], [-0.05, 1.86, 0.48, 0.2], [0.5, 1.62, 0.63, 0.15], [-0.3, 1.36, 0.71, 0.14], [0.22, 1.28, 0.71, 0.16], [-0.85, 1.35, 0.62, 0.12]]) { const o = mesh(kit.ball, kit.mat(c.spots, { rough: 0.7 }), x, y, z, [s, s, 0.05]); o.lookAt(o.position.x, 1.35 + (y - 1.35) * 4, z * 4); body.add(o); }
  const tail = mesh(kit.cap(0.05, 0.42, 10), m, -1.24, 1.5, 0); tail.rotation.z = -0.5;
  body.add(tail, mesh(kit.ball, kit.mat(c.mane ?? c.spots ?? c.body), -1.38, 1.24, 0, [0.12, 0.15, 0.12]));
  // The head, on as long a neck as it has.
  const n = c.neck ?? 0, head = new T.Group(), up = 1.72 + n;
  if (n) { const neck = mesh(kit.cap(0.3, n + 0.5, 18), m, 0.98 + n * 0.12, 1.6 + n * 0.42, 0); neck.rotation.z = -0.34; body.add(neck); if (c.mane) for (let i = 0; i < 4; i++) body.add(mesh(kit.ball, kit.mat(c.mane), 0.72 + i * 0.09, 1.95 + i * 0.17, 0, 0.13)); }
  head.position.set(1.22 + n * 0.2, up, 0);
  if (c.ears === 'mane') head.add(mesh(kit.sph, kit.mat(c.mane!, { rough: 0.9, coat: 0 }), -0.14, 0.04, 0, [0.46, 0.82, 0.82]), ...Array.from({ length: 11 }, (_, i) => mesh(kit.ball, kit.mat(c.mane!, { rough: 0.9, coat: 0 }), -0.06, 0.04 + Math.sin((i / 11) * 6.283) * 0.72, Math.cos((i / 11) * 6.283) * 0.72, 0.24)));
  const long = c.snout ?? 1;
  head.add(mesh(kit.sph, m, 0, 0, 0, [0.56, 0.54, 0.56]), mesh(kit.sph, pale, 0.4, -0.16, 0, [0.36 * long, 0.27 * long, 0.38 * long]));
  for (const s of [-1, 1]) {
    const eye = group(mesh(kit.sph, black, 0, 0, 0, [0.06, 0.125, 0.1]), mesh(kit.ball, white, 0.045, 0.045, -0.02 * s, 0.034), mesh(kit.ball, white, 0.045, -0.04, 0.03 * s, 0.016));
    eye.position.set(0.44, 0.16, s * 0.27); eye.rotation.y = -s * 0.5; head.add(eye);
    head.add(mesh(kit.ball, kit.mat('#ff7d86', { opacity: 0.55 }), 0.4, -0.02, s * 0.42, [0.05, 0.05, 0.08]));
    if (!c.trunk) head.add(mesh(kit.ball, black, 0.4 + 0.34 * long, -0.08, s * 0.12, [0.03, 0.035, 0.03]));
    if (c.ears === 'big') { const e = mesh(kit.sph, m, -0.12, 0.04, s * 0.78, [0.13, 0.58, 0.46]), i = mesh(kit.sph, kit.mat('#ffc3c9'), -0.04, 0.02, s * 0.8, [0.09, 0.44, 0.33]); e.rotation.y = i.rotation.y = s * 0.55; head.add(e, i); }
    if (c.ears === 'round' || c.ears === 'mane') head.add(mesh(kit.sph, m, -0.12, 0.5, s * 0.38, 0.17), mesh(kit.ball, pale, -0.03, 0.5, s * 0.4, 0.1));
    if (c.ears === 'leaf') { const e = mesh(kit.sph, m, -0.12, 0.44, s * 0.46, [0.09, 0.13, 0.27]); e.rotation.x = -s * 0.5; head.add(e); }
    if (c.horns) { const h = c.ears === 'leaf' ? group(mesh(kit.cap(0.05, 0.24, 10), m, 0, 0.12, 0), mesh(kit.ball, kit.mat(c.horns), 0, 0.3, 0, 0.1)) : mesh(kit.cone(0.1, 0.32, 14), kit.toy(c.horns), 0, 0.1, 0); h.position.set(0, 0.5, s * 0.17); h.rotation.x = s * 0.22; head.add(h); }
  }
  const smile = mesh(kit.ring(0.13, 0.02, Math.PI), black, 0.4 + 0.33 * long, -0.22, 0); smile.rotation.set(0, Math.PI / 2, Math.PI); if (!c.trunk) head.add(smile);
  if (c.trunk) for (let i = 0; i < 7; i++) { const a = i * 0.36; head.add(mesh(kit.ball, m, 0.62 + Math.sin(a) * 0.3 + i * 0.012, -0.2 - (1 - Math.cos(a)) * 0.34 - i * 0.05, 0, 0.21 - i * 0.017)); }
  const legs = [[0.62, 0.36], [-0.62, -0.36], [0.62, -0.36], [-0.62, 0.36]].map(([x, z]) => { const g = group(mesh(kit.cap(0.23, 0.55, 14), m, 0, -0.45, 0), mesh(kit.ball, kit.mat(c.mane ?? c.belly), 0.05, -0.86, 0, [0.27, 0.13, 0.25])); g.position.set(x, 0.98, z); return g; });
  const baked = kit.bake(body), skull = kit.bake(head), out = group(baked, skull, ...legs) as Beast;
  let nod = 0;
  out.scale.setScalar(c.size ?? 1);
  out.turn = (to) => { out.rotation.y = to === 1 ? -0.52 : Math.PI + 0.52; };
  out.nod = (v) => { nod = v; };
  out.step = (t, still) => {
    legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 6.2 + (i % 2) * Math.PI) * (still ? 0.25 : 0.42); });
    const b = still ? 0 : Math.abs(Math.sin(t * 6.2)) * 0.07; baked.position.y = b; skull.position.y = up + b * 1.4; skull.rotation.x = still ? 0 : Math.sin(t * 3.1) * 0.05; skull.rotation.y = nod;
  };
  out.step(0, true);
  return out;
}

/** What differs between the game's two looks: the place, what goes past, its sign, and the photo. The game is the same. */
export type SafariSet = {
  beasts: Beast[]; size: (i: number, tall: boolean) => number;
  /** A sign (its first part) and what holds it. */
  sign: () => T.Group; faded: string;
  /** Which way the one in the photo stands, and the photo's colours. */
  yaw: number; photo: { paper: string; back: string; ground: string; light: string; ink: string }; confetti?: string[];
  /** The frame changed: whoever takes the photos, and what only the upright frame has. */
  stand: () => void; face: (to: 1 | -1) => void; tick: (now: number, calm: boolean, cheer: number | null) => void;
};
const GROUND = SAFARI.ground, SIGN = SAFARI.sign;
/** The young look: a sunny plain, our animals, and a fox with a camera. */
function plain(stage: Stage): SafariSet {
  const { scene, kit } = stage;
  scene.add(kit.sky('#0f86d8', '#b5ecf4', '#ffe2a8', { dir: [-0.42, 0.2, -0.88], color: '#ffd98a', power: 0.9 }));
  scene.fog = new T.Fog('#ffe9c4', 26, 120);
  stage.light('#ffe3b8', 3.1, [-6, 11, 10], '#ffeccc', '#b99a5a', 1.2, 13);

  // The plain: warm grass, flat-topped trees, far hills.
  const land = new T.Group(), grass = kit.mat('#e2b64c', { rough: 0.95, coat: 0, sheen: '#fff0a8' }), green = kit.mat('#a9bf4e', { rough: 0.95, coat: 0, sheen: '#f4ffb0' });
  const hills: { m: T.Material; at: V3; size: V3 }[] = [{ m: grass, at: [0, GROUND - 9.92, 0], size: [90, 10, 26] }, { m: green, at: [-16, GROUND - 6.2, -22], size: [26, 9, 12] }, { m: grass, at: [15, GROUND - 6.4, -26], size: [30, 10, 12] }, { m: kit.mat('#8fae5a', { rough: 1, coat: 0 }), at: [2, GROUND - 7, -38], size: [60, 11, 12] }];
  hills.forEach((h) => land.add(mesh(kit.sph, h.m, ...h.at, h.size)));
  /** How high the land is here. */
  const high = (x: number, z: number) => Math.max(...hills.map(({ at: a, size: q }) => a[1] + q[1] * Math.sqrt(Math.max(0, 1 - ((x - a[0]) / q[0]) ** 2 - ((z - a[2]) / q[2]) ** 2))));
  for (const [x, z, r, h, c] of [[-20, -52, 6, 9, '#d98d5c'], [-12, -56, 8, 7, '#e09a66'], [17, -54, 7, 10, '#d98d5c'], [27, -58, 9, 8, '#e5a673'], [5, -60, 5, 6, '#e09a66'], [-34, -56, 9, 8, '#dd9560']] as const) land.add(mesh(kit.cyl(r * 0.72, r, h, 9), kit.mat(c, { rough: 1, coat: 0, flat: true }), x, GROUND + h / 2 - 1.5, z));
  const tree = (s: number, c: string) => {
    const leaf = kit.mat(c, { rough: 0.85, coat: 0, sheen: '#eaffb8' }), bark = kit.mat('#8a5a3a', { rough: 0.9 }), t = mesh(kit.cyl(0.1, 0.2, 2.3, 10), bark, 0, 1.1, 0), a = mesh(kit.cyl(0.06, 0.1, 1.2, 8), bark, 0.42, 2.3, 0), b = mesh(kit.cyl(0.06, 0.1, 1.2, 8), bark, -0.4, 2.25, 0.05);
    t.rotation.z = 0.08; a.rotation.z = -0.75; b.rotation.z = 0.8;
    const g = group(t, a, b, mesh(kit.sph, leaf, 0.15, 3, 0, [1.75, 0.4, 1.3]), mesh(kit.sph, leaf, -0.85, 2.7, 0.2, [1.05, 0.32, 0.8]), mesh(kit.sph, leaf, 1.15, 2.75, 0.1, [1, 0.3, 0.8]), mesh(kit.sph, leaf, 0, 3.3, -0.1, [1.05, 0.3, 0.8]));
    g.scale.setScalar(s); return g;
  };
  for (const [x, z, s, c] of [[-5.9, -5.4, 1.65, '#7fa845'], [6.4, -7, 1.8, '#8fb84a'], [-13, -9, 1.7, '#7fa845'], [14, -8, 1.9, '#86b047'], [1.2, -17, 1.6, '#93b552'], [-20, -14, 2, '#8fb84a'], [22, -15, 2.1, '#7fa845']] as const) land.add(at(tree(s, c), x, high(x, z) - 0.12, z, x));
  const bush = kit.mat('#9bbb4c', { rough: 0.9, coat: 0, sheen: '#f0ffb0' }), stone = kit.mat('#c98f6a', { rough: 1, coat: 0, flat: true });
  for (let i = 0; i < 26; i++) { const x = kit.rr(-26, 26), z = kit.rr(-15, -4); land.add(mesh(kit.ball, i % 4 ? bush : stone, x, high(x, z) + 0.05, z, [kit.rr(0.4, 1.1), kit.rr(0.3, 0.6), 0.6])); }
  scene.add(kit.bake(land));
  scene.add(kit.grass(kit.fine ? 5200 : 1800, () => { const x = kit.rr(-16, 16), z = kit.rr(-9, 3.2); return [x, high(x, z) - 0.04, z]; }, '#f0cf5e'));
  // Long grass at the front edge, darker, so the animals walk behind it.
  const tall = kit.grass(kit.fine ? 900 : 420, () => [kit.rr(-7, 7), kit.rr(-0.06, 0), kit.rr(-0.25, 0.25)], '#b9cf4e'); tall.scale.set(2, 3, 2); scene.add(tall);
  const white = kit.cloudMat('#fff2de', 0.25), clouds = new T.Group();
  for (const [x, y, z, w] of [[-9, 9.5, -30, 3.4], [7, 11, -36, 4.4], [18, 8, -34, 3.6], [-22, 13, -40, 5], [2, 17, -44, 5]] as const) clouds.add(at(kit.cloud(white, w, 8), x, y, z));
  scene.add(clouds);
  const flowers = new T.Group();
  for (let i = 0; i < 16; i++) { const f = kit.flower(['#ff6f7d', '#ffffff', '#ff9f3e'][i % 3], kit.rr(1, 1.5)); f.position.set(kit.rr(-13, 13), GROUND - 0.1, kit.rr(1.5, 2.6)); flowers.add(f); }
  // A tall phone sees the ground in front too.
  for (let i = 0; i < 26; i++) { const x = kit.rr(-7, 7), z = kit.rr(4.4, 9), f = i % 3 ? mesh(kit.ball, i % 4 ? bush : stone, x, high(x, z), z, [kit.rr(0.25, 0.6), kit.rr(0.16, 0.36), 0.4]) : kit.flower(['#ff6f7d', '#ffffff', '#ff9f3e'][i % 9 / 3], 1.2); if (!(i % 3)) f.position.set(x, high(x, z) - 0.05, z); flowers.add(f); }
  scene.add(kit.grass(kit.fine ? 900 : 420, () => { const x = kit.rr(-7, 7), z = kit.rr(4.2, 9); return [x, high(x, z) - 0.05, z]; }, '#f0cf5e'));
  scene.add(kit.bake(flowers));
  // In an upright frame half of the animals walk along a bank behind the others.
  const lane = SAFARI.tall.lanes[1], bank = new T.Group(), side = new T.Group(), crest = (z: number) => GROUND + lane.up - 3.4 + 3.4 * Math.sqrt(Math.max(0, 1 - ((z - lane.z + 0.5) / 2.6) ** 2));
  side.add(mesh(kit.sph, kit.mat('#cdb24a', { rough: 0.95, coat: 0, sheen: '#fff0a8' }), 0, GROUND + lane.up - 3.4, lane.z - 0.5, [70, 3.4, 2.6]));
  for (let i = 0; i < 22; i++) { const x = kit.rr(-6, 6), z = kit.rr(-2.3, -1.4); side.add(i % 3 ? mesh(kit.ball, i % 4 ? bush : stone, x, crest(z), z, [kit.rr(0.2, 0.5), kit.rr(0.14, 0.3), 0.3]) : at(kit.flower(['#ff6f7d', '#ffffff', '#ff9f3e'][(i / 3) % 3], 1.2), x, crest(z) - 0.05, z)); }
  bank.add(kit.bake(side), kit.grass(kit.fine ? 1500 : 600, () => { const x = kit.rr(-8, 8), z = kit.rr(-3.9, -1.3); return [x, crest(z) - 0.05, z]; }, '#f0cf5e')); scene.add(bank);

  // Our fox, at the front with the camera, all of it in the picture.
  const fox = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f7dff' });
  const lens = group(mesh(kit.box(0.62, 0.42, 0.26, 0.07), kit.toy('#39425c'), 0, 0, 0), mesh(kit.cyl(0.15, 0.17, 0.24, 20), kit.toy('#20263a'), 0, -0.01, 0.2), mesh(kit.cyl(0.115, 0.115, 0.02, 20), kit.toy('#7fd3ff', { glow: '#9fe2ff', glowBy: 0.5 }), 0, -0.01, 0.33), mesh(kit.box(0.2, 0.1, 0.16, 0.03), kit.toy('#ff5f6d'), 0.12, 0.25, 0));
  lens.children[1].rotation.x = lens.children[2].rotation.x = Math.PI / 2; lens.position.set(0, 0.52, 0.62); fox.add(lens); fox.arms('hold');
  fox.rotation.y = 0.5; scene.add(fox);
  let foxAt = 0;
  const pole = kit.cyl(0.07, 0.07, 1.5, 10), wood = kit.mat('#a8703f');
  const stand = () => {
    bank.visible = stage.tall;
    const f = stage.point(stage.tall ? 0.15 : 0.075, 0.975, { z: 3.4 }), e = stage.point(0.5, 1, { z: 4.3 }); foxAt = f.y; fox.position.copy(f); fox.scale.setScalar(stage.tall ? 0.8 : 0.82); tall.position.set(0, e.y - 0.55, 4.3);
  };
  return {
    beasts: COATS.map((c) => beast(kit, c)), size: (i, high) => (COATS[i].size ?? 1) * safariPlan(high).size,
    sign: () => group(kit.sign({ w: SIGN.w, h: SIGN.h }), mesh(pole, wood, -0.95, -1.1, -0.16), mesh(pole, wood, 0.95, -1.1, -0.16)), faded: '#b9a48c',
    yaw: -0.75, photo: { paper: '#ffffff', back: '#8fd6f2', ground: '#f1c65a', light: '#fff3b8', ink: '#3a2a4a' }, stand,
    face: (to) => fox.look(to === 1 ? 1 : -1, 0.4),
    tick: (now, calm, cheer) => {
      clouds.position.x = calm ? 0 : Math.sin(now * 0.03) * 2;
      fox.blink(!calm && now % 4.1 > 3.98 ? 0.1 : 1); fox.position.y = foxAt + (calm ? 0 : Math.sin(now * 2.2) * 0.03) + (cheer !== null && !calm ? Math.abs(Math.sin(cheer * 7)) * 0.3 : 0);
    },
  };
}

export function safariWorld(stage: Stage): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), set = kit.look === 'adult' ? street(stage) : plain(stage);
  let plan = safariPlan(stage.tall);
  const stand = () => { plan = safariPlan(stage.tall); stage.see(plan.cam); set.stand(); };
  stand();

  // The animals of this word, each with its sign.
  type Walker = { word: string; g: T.Group; beast: Beast; sign: Sign; board: T.Group; hit: Hit; x: number; out: number; shy: number; rise: number };
  const { beasts } = set, walkers: Walker[] = [];
  for (let i = 0; i < WALK.most; i++) {
    const board = set.sign(), sign = board.children[0] as Sign, g = group(board);
    g.visible = false; scene.add(g);
    walkers.push({ word: '', g, beast: beasts[i], sign, board, x: -1, out: 0, shy: 9, rise: 1, hit: { id: 'a' + i, label: '', x: -1, y: 0.6, w: 0.3, h: 0.5, key: String(i + 1), body: g } });
  }
  // What the camera sees: four corners round one animal.
  const corner = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 1 }), view = new T.Group(), arm = kit.box(0.62, 0.1, 0.06, 0.03);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const a = mesh(arm, corner, x * 1.75, y * 2.55, 0), b = mesh(arm, corner, x * 2.01, y * 2.29, 0); b.rotation.z = Math.PI / 2; a.castShadow = b.castShadow = false; view.add(a, b); }
  view.visible = false; scene.add(view);
  const flash = new T.Mesh(kit.keep(new T.PlaneGeometry(200, 200)), kit.keep(new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, fog: false, depthTest: false, depthWrite: false, toneMapped: false })));
  flash.position.set(0, 1, 9); flash.renderOrder = 9; flash.visible = false; scene.add(flash);
  // The photo, with the animal stepping out of it.
  const photo = new T.Group(), sheet = mesh(kit.box(4.3, 5.1, 0.14, 0.1), kit.mat(set.photo.paper, { rough: 0.5, coat: 0.5 }), 0, 0, 0), pane = mesh(kit.box(3.8, 3.7, 0.06, 0.04), kit.mat(set.photo.back, { rough: 0.9, coat: 0 }), 0, 0.42, 0.07), hill = mesh(kit.sph, kit.mat(set.photo.ground, { rough: 0.95, coat: 0 }), 0, -0.98, 0.1, [1.88, 0.5, 0.1]), sun = mesh(kit.ball, kit.mat(set.photo.light, { rough: 1, glow: '#ffe27a', glowBy: 0.6 }), 1.1, 1.5, 0.08, [0.42, 0.42, 0.04]);
  const caption = kit.words('', 4.2, set.photo.ink), hero = new T.Group(); caption.scale.setScalar(3.7); caption.position.set(0, -2.02, 0.3);
  photo.add(sheet, pane, hill, sun, caption, hero); photo.visible = false; scene.add(photo);
  const confetti = kit.confetti(api.calm ? 0 : 40, set.confetti); scene.add(confetti);

  let count = 3, index = 0, from = 0, walk = 0, start = 0, long = 1, to: 1 | -1 = 1, over: '' | 'right' | 'missed' = '', done = 9, now = 0, tried: string[] = [], mark: MiniMark = {}, aim: { w: Walker; q: number } | null = null, again = 0;
  let same: number | undefined;
  const past = () => pastEdge(api.zones());
  const say = () => api.hits(over ? [] : walkers.filter((w, i) => w.word && !tried.includes(w.word) && inSight(i, w.x, stage.tall, past())).map((w) => w.hit));
  /** The animals of the walk that is on now. */
  const setWalk = (k: number) => {
    walk = k; start = from + WALK.lead;
    for (let j = 0; j < k; j++) start += walkTime(herd(words, index, j, api.seed).signs.length) + WALK.rest;
    const h = herd(words, index, k, api.seed); to = h.to; long = walkTime(h.signs.length); count = h.signs.length; same = kit.oneSize(h.signs, SIGN.w / SIGN.h);
    walkers.forEach((w, i) => {
      w.g.remove(w.beast); w.beast = beasts[(i * 1 + index * 2 + k * 3) % beasts.length]; w.word = h.signs[i] ?? ''; w.out = 0; w.shy = 9;
      if (!w.word) { w.g.visible = false; return; }
      w.g.add(w.beast); w.beast.position.set(0, 0, 0); w.beast.scale.setScalar(set.size(beasts.indexOf(w.beast), stage.tall)); w.beast.turn(to); w.beast.nod(0);
      w.sign.say(w.word, undefined, same); w.hit.label = w.word; w.board.position.set(0, plan.board, 0.3);
    });
    place();
  };
  const place = () => {
    walkers.forEach((w, i) => {
      if (!w.word) return;
      const x = strollAt(i, now - start, to, stage.tall, count), b = beastAt(i, x, stage.tall);
      w.x = x; Object.assign(w.hit, beastHit(i, x, stage.tall, past())); w.g.position.set(...b.at); w.g.scale.setScalar(b.by); w.g.visible = x > -1.4 && x < 2.4;
      // The sign goes up as its animal comes in, and down as it leaves: outside the frame there is nothing to read.
      const up = signUp(i, x, stage.tall, past()); w.board.visible = up > 0.02; w.board.scale.setScalar(signSize(up)); w.rise = up;
    });
  };
  const showPhoto = (kind: 'right' | 'missed') => {
    const w = walkers.find((x) => x.word === words[baseOf(index)].w), b = w?.beast ?? beasts[0];
    hero.clear(); const copy = b.clone(); copy.position.set(0, 0, 0); copy.scale.setScalar(0.94); copy.rotation.y = set.yaw; hero.add(copy); hero.position.set(-0.1, -1.2, 0.5);
    if (w && kind === 'right') w.g.visible = false;
    caption.set(words[baseOf(index)].w); photo.visible = true;
  };
  const load = (i: number, f: number, m: MiniMark) => {
    index = i; from = f; mark = m; tried = m.w ?? []; over = m.r ? 'right' : m.x ? 'missed' : ''; done = over ? 1 : 9; aim = null; again = 0;
    photo.visible = view.visible = flash.visible = false;
    setWalk(m.h ?? 0);
    if (over) showPhoto(over);
    set.face(to); say();
  };
  return {
    shape: () => { stand(); place(); walkers.forEach((w) => { if (w.word) w.beast.scale.setScalar(set.size(beasts.indexOf(w.beast), stage.tall)); }); say(); },
    load,
    change: (m, before) => {
      mark = m; tried = m.w ?? [];
      if ((m.n ?? 0) > (before.n ?? 0)) { const w = walkers.find((x) => x.word === tried[tried.length - 1]); if (w) { w.shy = 0; w.sign.say(w.word, set.faded, same); aim = { w, q: 0 }; } api.sound('wrong'); if (!m.x) again = 0.9; }
      if (m.r && !before.r) { over = 'right'; done = 0; const w = walkers.find((x) => x.word === words[baseOf(index)].w); if (w) aim = { w, q: 0 }; showPhoto('right'); api.sound('word'); again = 0.7; }
      else if (m.x && !before.x) { over = 'missed'; done = 0; showPhoto('missed'); api.sound('lost'); again = 0.7; }
      else if ((m.h ?? 0) > (before.h ?? 0)) { api.sound('caught'); setWalk(m.h ?? 0); again = 0.5; }
      say();
    },
    press: (id) => {
      const w = walkers.find((x) => x.hit.id === id); if (!w?.word || over || tried.includes(w.word)) return;
      api.sound('shutter');
      if (w.word === words[baseOf(index)].w) api.right(); else api.wrong(w.word);
    },
    tick: (dt, g) => {
      now = g;
      const calm = api.calm;
      if (!over) {
        place(); say();
        // Every one of them has gone by. The screens all see it at the same moment, and it counts once.
        if (now - start > long && (mark.h ?? 0) === walk) api.caught();
      }
      walkers.forEach((w, i) => {
        if (!w.word) return;
        w.shy += dt; w.beast.step(now + i * 0.4, calm);
        w.beast.nod(w.shy < 0.8 && !calm ? Math.sin(w.shy * 22) * 0.35 * (1 - w.shy / 0.8) : 0);
        const gone = tried.includes(w.word) ? 1 : 0; w.out += (gone - w.out) * Math.min(1, dt * 5);
        w.board.rotation.z = (calm ? 0 : Math.sin(now * 3.1 + i) * 0.018) + w.out * 0.1; w.board.position.y = plan.board - w.out * 0.34 - (1 - w.rise) * 1.5;
      });
      if (again > 0 && (again -= dt) <= 0) api.listen();
      if (aim) {
        aim.q += dt; const k = ease(aim.q / 0.16);
        view.visible = aim.q < 0.55 && aim.w.g.visible; const { x, y, z } = aim.w.g.position, big = aim.w.g.scale.x * (stage.tall ? 0.86 : 1); view.position.set(x, y + 2.35 * big, z + 1.4); view.scale.setScalar(big * (0.92 + (1 - k) * 0.35));
        const f = flash.material as T.MeshBasicMaterial, lit = calm ? 0 : Math.max(0, 0.34 - Math.abs(aim.q - 0.12) * 2.6); f.opacity = lit; flash.visible = lit > 0;
        if (aim.q > 0.8) aim = null;
      } else view.visible = flash.visible = false;
      if (over) {
        done += dt; const k = calm ? 1 : ease((done - 0.12) / 0.5), pop = calm ? 1 : 1 + Math.sin(Math.min(1, done / 0.75) * Math.PI) * 0.1;
        const mid = stage.point(0.5, 0.5, { z: 3.4 }).y; photo.position.set(0, mid - 5.62 * (1 - k), 3.4); photo.scale.setScalar((0.55 + 0.45 * k) * pop * (stage.tall ? 0.78 : 0.92)); photo.rotation.set(-0.05, (1 - k) * 1.6 + (calm ? 0 : Math.sin(now * 1.6) * 0.05), over === 'right' ? -0.05 : 0.06);
        hero.scale.setScalar(0.6 + 0.3 * k); (hero.children[0] as Beast | undefined)?.rotation.set(0, set.yaw + (calm ? 0 : Math.sin(now * 2) * 0.12), 0);
        if (over === 'right' && !calm && done > 0.45 && done - dt <= 0.45) confetti.at(0, 1.2, 4.2, 1.1);
      }
      set.tick(now, calm, over === 'right' ? done : null);
      confetti.tick(dt);
    },
  };
}
export const safariLook = { glow: [0.2, 0.5, 0.92] as V3, around: 0.22 };
