import * as T from 'three';
import { complete, couple, endOf, layOut, lineIn, looseOf, sentenceOf, textOf, trainAt, trainLeaves, trainOf, trainPlan, tried, type Line } from '../sentences';
import { wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { yardSet } from './adultSentences';
import { at, clamp, COLOURS, ease, group, mesh, type Pal } from './kit';
import { board, bothFrames, line, spot, type BoardLook, type Piece } from './sentence';
import type { Stage } from './stage';

// Sentence train: the words stand on carriages in the sidings of a small mountain station. Coupled in order behind the
// engine they make a sentence, and it pulls away. The station clock shows how long the engine will wait.

const UNIT = 0.9; // a carriage is this much of its row's height

type Car = { id: number; g: T.Group; wheels: T.Object3D[]; wide: number; home: T.Vector3; size: number; row: number; hit: Hit; shake: number; held: T.Vector3 | null; q: number; from: T.Vector3; fromSize: number; inTrain: number };

const world = (dress: (stage: Stage, yard: Yard) => TrainSet) => (stage: Stage) => bothFrames(stage, (tall) => ({ look: [0, 0, 0], from: [0, 0.24, 1], far: 17, tall }), (s) => station(s, dress));
export const trainWorld = world(mountainSet);
export const yardWorld = world(yardSet);

/** What the game looks like: its scenery, its engine and carriages, and the colours of its board and clock. */
export type TrainSet = {
  engine: T.Group; wheels: T.Object3D[]; turned?: () => void; driver: Pal; master: Pal;
  /** A carriage with this word on its side, one high. `n` chooses its colour. */
  carriage: (word: T.Mesh, wide: number, n: number, tail?: boolean) => { g: T.Group; wheels: T.Object3D[] };
  ink: string; party: number; /** One puff, one across each way from its middle; how large it grows, and where the chimney is. */
  smoke: { make: () => T.Mesh; size: number; x: number };
  board: BoardLook; posts: T.Material; shown: [string, string];
  clock: { rim: T.Material; face: T.Material; ink: T.Material; hand: T.Material; pie: [string, string] };
};
type Yard = { steps: number[]; deep: number[] };

/** The young look: a small mountain station. */
function mountainSet(stage: Stage, { steps, deep: DEEP }: Yard): TrainSet {
  const { scene, kit, tall } = stage, MAIN = steps.length - 1, LONG = 70;
  scene.add(kit.sky('#2a86e2', '#9fdcff', '#ffe9c9', { dir: [-0.5, 0.3, -0.8], color: '#ffe2a8', power: 0.7 }));
  scene.fog = new T.Fog('#c4e6fb', 40, 120);
  stage.light('#fff0d2', 3, [-6, 11, 10], '#cfeaff', '#8fb27a', 1.15, 15);

  const sleeper = kit.box(0.2, 0.07, 1.05, 0.03), rail = kit.box(LONG, 0.07, 0.08, 0.03), wood = kit.mat('#8a5f43', { rough: 0.9, coat: 0 }), steel = kit.mat('#c8d3de', { rough: 0.35, coat: 0.4 }), stones = kit.mat('#d8cbb6', { rough: 1, coat: 0 }), wall = kit.mat('#c9a47e', { rough: 0.95, coat: 0 });
  const greens = ['#86cf57', '#7cc952', '#73c24d', ...(tall ? ['#70bf4c'] : []), '#6cbb4b'].map((c) => kit.mat(c, { rough: 0.9, coat: 0, sheen: '#e9ffb0' })), ground = new T.Group();
  steps.forEach((y, i) => {
    const z = DEEP[i], d = i === MAIN ? 7 : 1.5, back = z - 0.75 - (i === MAIN ? 5.5 : 0) + d / 2 - 0.02;
    ground.add(mesh(kit.box(LONG, i ? 3 : 14, i ? d : 2.4, 0.12), greens[i], 0, y - (i ? 1.62 : 7.12), i === MAIN ? z - 2.75 : i ? back : z + 0.45), mesh(kit.box(LONG, 0.1, 1.25, 0.04), stones, 0, y - 0.13, z));
    ground.add(mesh(kit.box(LONG, 0.16, 0.12, 0.05), wall, 0, y - 0.14, z + 0.72));
    for (const s of [-0.34, 0.34]) ground.add(mesh(rail, steel, 0, y - 0.03, z + s));
  });
  scene.add(kit.bake(ground));
  const ties = kit.keep(new T.InstancedMesh(sleeper, wood, (MAIN + 1) * 110)), o3 = new T.Object3D();
  steps.forEach((y, i) => { for (let k = 0; k < 110; k++) { o3.position.set((k - 55) * 0.62, y - 0.075, DEEP[i]); o3.updateMatrix(); ties.setMatrixAt(i * 110 + k, o3.matrix); } });
  ties.receiveShadow = true; scene.add(ties);
  // In front, where a tall screen shows more: the meadow going down to a stream.
  const front = new T.Group(), low = steps[0] - 0.12;
  for (const [x, z, r, c] of [[-7, 7, 6, '#7fcf58'], [6, 8, 6.5, '#76c853'], [-20, 7, 9, '#7fcf58'], [20, 8, 9, '#76c853'], [0, 11.5, 6, '#8ad65f']] as const) front.add(mesh(kit.sph, kit.mat(c, { rough: 0.95, coat: 0, sheen: '#e9ffb0' }), x, low - r * 0.44 - (z - 6) * 0.35, z, [r * 1.5, r * 0.5, r * 0.6]));
  for (let i = 0; i < 40; i++) front.add(at(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'][i % 4], kit.rr(1, 1.7)), kit.rr(-10, 10), low - kit.rr(0.15, 0.7), kit.rr(4.8, 6.6)));
  for (let i = 0; i < 8; i++) front.add(at(kit.tree(['#4fb75a', '#7ccf4a', '#ff9fbd'][i % 3], kit.rr(0.8, 1.2)), (i % 2 ? 1 : -1) * kit.rr(1, 9), low - 2.1 - kit.rr(0, 1.2), kit.rr(7, 8.5)));
  scene.add(kit.bake(front));
  // Bushes, stones and flowers along the back of each siding.
  const edge = new T.Group();
  for (let i = 0; i < MAIN; i++) for (let k = 0; k < 26; k++) {
    const x = (k - 12.5) * 1.05 + kit.rr(-0.4, 0.4), z = DEEP[i] - kit.rr(0.68, 0.86), y = steps[i] - 0.1, q = kit.r();
    if (q < 0.42) { const r = kit.rr(0.28, 0.5), m = kit.mat(['#58b84e', '#4aa957', '#7ccf4a'][k % 3], { rough: 0.9, coat: 0, sheen: '#eaffc4' }); edge.add(mesh(kit.sph, m, x, y + r * 0.45, z, [r * 1.25, r, r * 0.6]), mesh(kit.ball, m, x + r * 0.9, y + r * 0.25, z, [r * 0.7, r * 0.6, r * 0.5])); if (q < 0.16) for (let j = 0; j < 4; j++) edge.add(mesh(kit.ball, kit.mat(j % 2 ? '#ffffff' : '#ff9fc4', { rough: 0.7 }), x + kit.rr(-r, r), y + r * kit.rr(0.6, 1.1), z + r * 0.5, 0.07)); } else if (q < 0.6) edge.add(mesh(kit.ball, kit.mat('#cfc6bd', { rough: 1, coat: 0, flat: true }), x, y + 0.06, z, [0.26, 0.17, 0.2]));
    else if (q < 0.9) edge.add(at(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'][k % 4], kit.rr(1.1, 1.6)), x, y, z), at(kit.flower(['#ffffff', '#ffd23e'][k % 2], kit.rr(0.9, 1.2)), x + 0.25, y, z));
  }
  scene.add(kit.bake(edge));
  scene.add(kit.grass(900, () => { const i = Math.floor(kit.r() * (MAIN + 1)); return i < MAIN ? [kit.rr(-16, 16), steps[i] - 0.13, DEEP[i] - kit.rr(0.66, 0.85)] : [kit.rr(-26, 26), steps[MAIN] - 0.13, DEEP[MAIN] - kit.rr(0.75, 4)]; }, '#6fc247'));

  // The valley behind.
  const far = new T.Group(), hill = (x: number, y: number, z: number, r: number, c: string) => far.add(mesh(kit.sph, kit.mat(c, { rough: 1, coat: 0 }), x, y, z, [r * 1.5, r, r]));
  for (const [x, z, r, c] of [[-17, -24, 8, '#7ec86a'], [15, -26, 9, '#74c07c'], [-1, -34, 9, '#8fd0a0'], [-34, -34, 13, '#8fd0a0'], [34, -34, 13, '#93d2ac'], [-9, -15, 4, '#8fd35d'], [20, -15, 5, '#8fd35d'], [-26, -14, 6, '#83ca5c']] as const) hill(x, -3.2, z, r, c);
  for (const [x, z, h, r] of [[-12, -52, 17, 11], [3, -58, 22, 13], [20, -54, 16, 11], [-32, -58, 20, 14], [40, -60, 20, 14]] as const) far.add(mesh(kit.cone(r, h, 7), kit.mat('#8fb6d9', { flat: true, rough: 1, coat: 0 }), x, h / 2 - 4, z), mesh(kit.cone(r * 0.34, h * 0.34, 7), kit.mat('#ffffff', { flat: true, rough: 1, coat: 0 }), x, h * 0.835 - 4, z));
  const white = kit.cloudMat();
  for (const [x, y, z, w] of [[-15, 9, -44, 3.4], [9, 13, -48, 4], [23, 9, -44, 3], [-30, 15, -50, 5], [0, 21, -50, 5], [33, 19, -50, 5], [-14, 25, -50, 5]] as const) far.add(at(kit.cloud(white, w, 8), x, y, z));
  const back = steps[MAIN] - 0.12;
  for (let i = 0; i < 26; i++) { const x = kit.rr(-30, 30), z = kit.rr(-8.5, -4.5); if (Math.abs(x - 6) < 3.2 && z > -7) continue; far.add(at(kit.r() < 0.5 ? kit.tree(['#4fb75a', '#7ccf4a', '#ff9fbd', '#ffc46b'][i % 4], kit.rr(0.9, 1.4)) : kit.pine('#2fa07a', kit.rr(0.9, 1.5)), x, back - 0.1, z)); }
  // The station house, with our bunny on the platform.
  const house = group(mesh(kit.box(3.6, 1.7, 1.5, 0.1), kit.mat('#fff0d8', { rough: 0.8 }), 0, 0.85, 0), mesh(kit.box(4.3, 0.2, 2.1, 0.09), kit.toy('#e2574c'), 0, 1.78, 0.1), mesh(kit.box(3.5, 0.5, 1.4, 0.2), kit.toy('#e2574c'), 0, 2.02, 0), mesh(kit.box(0.7, 1.1, 0.1, 0.06), kit.toy('#2f8fb8'), 0, 0.6, 0.76));
  for (const x of [-1.2, 1.2]) house.add(mesh(kit.box(0.72, 0.6, 0.1, 0.05), kit.toy('#8fd8ff', { glow: '#ffe9a8', glowBy: 0.25 }), x, 0.95, 0.76), mesh(kit.box(0.84, 0.16, 0.22, 0.05), kit.mat('#a86b3f'), x, 0.58, 0.8), at(kit.flower('#ff7aa8', 0.8), x - 0.2, 0.62, 0.8), at(kit.flower('#ffd23e', 0.8), x + 0.2, 0.62, 0.8));
  far.add(at(house, tall ? 3.2 : 6.1, back - 0.05, -5, -0.12));
  scene.add(kit.bake(far));
  const master = kit.pal({ body: '#f4f0ff', belly: '#ffffff', ears: 'bunny', scarf: '#e2574c' }); at(master, tall ? 1.5 : 3.2, back, -3.7, 0.1); master.scale.setScalar(1.05); scene.add(master);

  // The engine, one unit for each carriage's height, facing left, with our fox driving.
  const wheel = (r: number, c = '#3b3446') => { const w = group(mesh(kit.cyl(r, r, 0.12, 24), kit.toy(c)), mesh(kit.cyl(r * 0.45, r * 0.45, 0.15, 16), kit.toy('#ffd23e')), mesh(kit.box(r * 1.5, 0.14, r * 0.2, 0.02), kit.toy('#ffd23e'))); w.rotation.x = Math.PI / 2; const b = kit.bake(group(w)); return b; };
  const red = kit.toy('#e8453c'), gold = kit.toy('#ffd23e'), dark = kit.toy('#3b3446'), blue = kit.toy('#2f6fd0');
  const boiler = mesh(kit.cap(0.27, 0.62), red, -0.35, 0.56, 0); boiler.rotation.z = Math.PI / 2;
  const eng = kit.bake(group(boiler, mesh(kit.box(1.5, 0.16, 0.6, 0.06), dark, 0, 0.26, 0), mesh(kit.box(0.56, 0.12, 0.72, 0.05), blue, 0.44, 1.3, 0), mesh(kit.box(0.52, 0.42, 0.62, 0.07), red, 0.44, 0.48, 0), mesh(kit.box(0.07, 0.62, 0.07, 0.03), red, 0.22, 0.95, 0.27), mesh(kit.box(0.07, 0.62, 0.07, 0.03), red, 0.66, 0.95, 0.27), mesh(kit.box(0.07, 0.62, 0.07, 0.03), red, 0.22, 0.95, -0.27), mesh(kit.box(0.07, 0.62, 0.07, 0.03), red, 0.66, 0.95, -0.27),
    mesh(kit.cyl(0.1, 0.08, 0.34, 20), dark, -0.55, 0.95, 0), mesh(kit.cyl(0.16, 0.1, 0.14, 20), gold, -0.55, 1.14, 0), mesh(kit.sph, gold, -0.18, 0.86, 0, 0.11), mesh(kit.sph, kit.toy('#fff6c8', { glow: '#ffe28a', glowBy: 0.9 }), -0.94, 0.6, 0, [0.07, 0.12, 0.12]), mesh(kit.box(0.2, 0.2, 0.62, 0.06), gold, -0.84, 0.22, 0), ...[-0.62, -0.05].map((x) => { const b = mesh(kit.cyl(0.285, 0.285, 0.05, 28), gold, x, 0.56, 0); b.rotation.z = Math.PI / 2; return b; })));
  const engine = new T.Group(), engWheels = [[-0.5, 0.15], [-0.12, 0.15], [0.4, 0.2]].flatMap(([x, r]) => [0.31, -0.31].map((z) => at(wheel(r), x, r, z))), fox = kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f7dff' });
  fox.scale.setScalar(0.47); fox.position.set(0.42, 0.62, 0.02); fox.rotation.y = -0.35; fox.arms('cheer');
  engine.add(eng, ...engWheels, fox);
  const hookM = kit.toy('#3b3446'), wheelOne = wheel(0.13);
  const carriage: TrainSet['carriage'] = (word, wide, n, tail) => {
    const c = tail ? '#e8453c' : COLOURS[n % COLOURS.length], w = wide - 0.1, wheels: T.Object3D[] = [], g = new T.Group(), pale = '#' + new T.Color(c).multiplyScalar(0.62).getHexString();
    g.add(kit.bake(group(mesh(kit.box(w, 0.68, 0.62, 0.09), kit.toy(c), 0, 0.58, 0), mesh(kit.box(w + 0.04, 0.1, 0.7, 0.05), kit.mat(pale, { rough: 0.5, coat: 0.3 }), 0, 0.94, 0), mesh(kit.box(w * 0.96, 0.1, 0.56, 0.04), hookM, 0, 0.23, 0), mesh(kit.box(w - 0.1, 0.6, 0.05, 0.08), kit.mat('#fff8ea', { rough: 0.7, coat: 0.1 }), 0, 0.58, 0.31), mesh(kit.sph, gold, -w / 2 - 0.04, 0.25, 0, 0.06))));
    for (const x of [-1, 1]) for (const z of [0.3, -0.3]) { const q = wheelOne.clone(); q.position.set(x * (w / 2 - 0.2), 0.13, z); g.add(q); wheels.push(q); }
    word.position.set(0, 0.612, 0.345); word.scale.setScalar(0.95); /* The tails of g and y stay on the panel. */ g.add(word); return { g, wheels };
  };
  return {
    engine, wheels: engWheels, driver: fox, master, carriage, ink: '#3a2430', party: 34, smoke: { make: () => new T.Mesh(kit.sph, kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.15, opacity: 0.85 })), size: 1, x: -0.55 }, board: {}, posts: kit.mat('#8a5a34'), shown: ['#fff6e0', '#ffd23e'],
    clock: { rim: kit.toy('#e2574c'), face: kit.mat('#fffaf0', { rough: 0.6 }), ink: kit.mat('#4a3a44'), hand: kit.toy('#e2574c'), pie: ['#ffd9a0', '#ff9d8a'] },
  };
}


function station(stage: Stage, dress: (stage: Stage, yard: Yard) => TrainSet): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), still = api.calm ? 0 : 1, tall = stage.tall;
  // Where the sidings and the main line lie in the frame, and how far back each stands. The main line is the last.
  const RUSH = api.game.settings.rush !== false, P = trainPlan(tall, RUSH), { foot: FOOT, high: HIGH, track: TRACK } = P, MAIN = FOOT.length, DEEP = tall ? [3.9, 2.5, 1.1, -0.3, -1.9] : [3.2, 1.7, 0.2, -1.6];
  const steps = [...FOOT, TRACK].map((y, i) => stage.point(0.5, y, { z: DEEP[i] }).y), set = dress(stage, { steps, deep: DEEP }), back = steps[MAIN] - 0.12;

  // The board, and the clock beside it.
  const BZ = tall ? -2.9 : -1.2, box = (q: { x: number; y: number; w: number; h: number }) => spot(stage, q.x, q.y, q.w, q.h, BZ), place = box(P.board), sign = board(kit, place.w, place.h, set.board);
  sign.position.copy(place.at); scene.add(sign);
  const posts = new T.Group(); for (const s of [-0.42, 0.42]) posts.add(mesh(kit.cyl(0.09, 0.09, 6, 12), set.posts, place.at.x + s * place.w, place.at.y - 3, BZ - 0.16)); scene.add(kit.bake(posts));
  const cs = box(P.clock), clock = new T.Group(), R = cs.h / 2, C = set.clock, hand = group(mesh(kit.box(R * 0.13, R * 0.72, 0.08, 0.03), C.hand, 0, R * 0.3, 0));
  const pie = new T.Mesh<T.BufferGeometry, T.Material>(kit.keep(new T.CircleGeometry(R * 0.74, 4)), kit.keep(new T.MeshBasicMaterial({ color: C.pie[0], toneMapped: false })));
  if (RUSH) {
    const disc = (r: number, d: number, m: T.Material, z: number) => { const c = mesh(kit.cyl(r, r, d, 40), m, 0, 0, z); c.rotation.x = Math.PI / 2; return c; };
    clock.add(disc(R, 0.24, C.rim, 0), disc(R * 0.84, 0.26, C.face, 0.02)); pie.position.z = 0.158; clock.add(pie);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; clock.add(mesh(kit.box(0.05, i % 3 ? 0.08 : 0.16, 0.03, 0.01), C.ink, Math.sin(a) * R * 0.7, Math.cos(a) * R * 0.7, 0.17)).children.at(-1)!.rotation.z = -a; }
    hand.position.z = 0.2; clock.add(hand, disc(R * 0.1, 0.1, C.ink, 0.21)); clock.position.copy(cs.at); scene.add(clock, mesh(kit.cyl(0.08, 0.08, 6, 12), set.posts, cs.at.x, cs.at.y - 3, BZ - 0.16));
  }
  let shownPie = -1;
  const setClock = (left: number) => { const n = Math.ceil(clamp(left, 0, 1) * 60); hand.rotation.z = clamp(left, 0, 1) * 6.283; if (n === shownPie) return; shownPie = n; pie.geometry.dispose(); pie.geometry = new T.CircleGeometry(R * 0.74, Math.max(1, n), Math.PI / 2, (n / 60) * 6.283); (pie.material as T.MeshBasicMaterial).color.set(left < 0.2 ? C.pie[1] : C.pie[0]); };

  const { engine, wheels: engWheels, driver: fox, master, carriage } = set; scene.add(engine);
  const ENGINE = 1.95;
  const puffs = Array.from({ length: 9 }, () => { const p = set.smoke.make(); p.visible = false; scene.add(p); return { p, q: 9, from: new T.Vector3() }; });
  let puffAt = 0, nextPuff = 0;
  // Steam goes up behind the board.
  const puff = (n = 1) => { for (let i = 0; i < n; i++) { const s = puffs[puffAt++ % puffs.length]; s.q = -i * 0.12; s.from.set(engine.position.x + set.smoke.x * unit * fit, engine.position.y + 1.25 * unit * fit, BZ - 0.6); } };
  const confetti = kit.confetti(api.calm ? 0 : set.party); scene.add(confetti);

  // A carriage is one unit high: in its siding, and in the train.
  const unitAt = (row: number) => { const s = spot(stage, 0.5, row === MAIN ? TRACK - HIGH / 2 : FOOT[row] - HIGH / 2, 1, HIGH, DEEP[row] + 0.35); return s.h * UNIT; };
  const units = steps.map((_, i) => unitAt(i)), unit = units[MAIN];
  // The last carriage closes the sentence: a guard’s van with its mark.
  let van = new T.Group();

  let sentence: Line = { cars: [], ways: [] }, cars: Car[] = [], place0 = 0, from = 0, at1 = 0, now = 0, over: '' | 'right' | 'missed' | 'late' = '', since = 0, fit = 1, on = 0, all = new T.Group(), size = 0.4, sad = 0, warned = false;
  scene.add(all);
  const PER = stage.cam.aspect / (HIGH * UNIT); // a width in the frame, in carriage heights
  const inOrder = () => cars.filter((c) => c.inTrain >= 0).sort((a, b) => a.inTrain - b.inTrain);
  const say = () => api.hits(over ? [] : cars.filter((c) => c.inTrain < 0).sort((a, b) => b.row - a.row || a.hit.x - b.hit.x).map((c) => c.hit));
  const write = () => {
    const whole = sentence.ways[0]?.words.join(' ') ?? '', end = endOf(sentence), done = textOf(sentence, place0);
    const pieces: Piece[] = over ? (over === 'right' ? done || whole : whole).split(' ').map((text, i) => ({ text, ink: set.shown[over === 'right' || i < trainOf(sentence, place0).length ? 0 : 1] })) : [...done.split(' ').filter(Boolean).map((text) => ({ text })), { text: '', gap: true }, { text: end, ink: set.shown[0] }];
    sign.write(pieces, whole);
  };
  /** Where each carriage of the train stands: behind the engine. A long train is drawn smaller, then pulls forward
   * (trainAt). The board has all of the sentence as large as ever. */
  const trackY = steps[MAIN], EDGE = spot(stage, 0.5, TRACK, 1, 0.1, DEEP[MAIN]).w / 2, START = -EDGE * 0.96;
  const spots = () => { const one = unit * fit; let x = START - on + ENGINE * one; const out = inOrder().map((c) => { const w = c.wide * one, v = x + w / 2; x += w; return v; }); return { out, tail: x }; };
  const settle = () => { const t = trainAt(ENGINE, inOrder().map((c) => c.wide), (EDGE * 1.92) / unit, over === 'right' ? 0.9 : over ? 0.1 : undefined); return { size: t.size, on: t.on * unit }; };

  const load = (index: number, began: number, mark: MiniMark) => {
    scene.remove(all); all = new T.Group(); scene.add(all); at1 = index; from = began; warned = false;
    sentence = lineIn(api.game, words, index); place0 = mark.p ?? 0; over = mark.r ? 'right' : mark.x ? (mark.o ? 'late' : 'missed') : ''; since = mark.t ?? 0;
    const loose = looseOf(sentence, `${api.seed}:${index}`), laid = layOut(loose.map((i) => sentence.cars[i]), P.room, P.pad, P.type), inIt = trainOf(sentence, place0);
    size = laid.size * PER; cars = [];
    // Fewer rows stand at the front, close to the learner.
    laid.rows.forEach((row, r) => {
      const at0 = laid.rows.length - 1 - r, total = row.reduce((n, i) => n + laid.wide[i], 0), gap = Math.min(0.02, (P.room.w - total) / Math.max(1, row.length)); let x = 0.5 - (total + gap * (row.length - 1)) / 2;
      for (const k of row) {
        const id = loose[k], w = laid.wide[k], cx = x + w / 2, y = FOOT[at0] - HIGH / 2, made = carriage(line(kit, sentence.cars[id], size, w * PER - 0.26, set.ink), w * PER, k * 3 + index), s = spot(stage, cx, y, w, HIGH, DEEP[at0] + 0.35);
        const home = new T.Vector3(s.at.x, steps[at0], DEEP[at0]); x += w + gap;
        made.g.position.copy(home); made.g.scale.setScalar(units[at0]); all.add(made.g);
        cars.push({ id, ...made, wide: w * PER, home, size: units[at0], row: at0, hit: { id: 'c' + id, label: sentence.cars[id], x: cx, y, w, h: HIGH, drag: true, body: made.g }, shake: 9, held: null, q: 9, from: home.clone(), fromSize: units[at0], inTrain: inIt.indexOf(id) });
      }
    });
    van = carriage(line(kit, endOf(sentence), 0.6, 0.6, set.ink), 0.86, 1, true).g; all.add(van); van.visible = false;
    ({ size: fit, on } = settle()); sad = 0; fox.arms('cheer'); master.arms('down'); write(); say(); pose(0);
  };

  const change = (mark: MiniMark, before: MiniMark) => {
    if ((mark.p ?? 0) > place0) {
      const had = trainOf(sentence, place0).length; place0 = mark.p!;
      trainOf(sentence, place0).forEach((id, n) => { const c = cars.find((q) => q.id === id)!; if (c.inTrain < 0) { c.q = 0; c.from.copy(c.g.position); c.fromSize = c.g.scale.x; c.held = null; } c.inTrain = n; });
      if (had !== trainOf(sentence, place0).length) puff(1);
    }
    if ((mark.n ?? 0) > (before.n ?? 0)) {
      const said = mark.w?.at(-1) ?? '', last = said.split(' ').at(-1), c = cars.find((q) => q.inTrain < 0 && q.shake > 8 && sentence.cars[q.id].split(' ').at(-1) === last && said.endsWith(sentence.cars[q.id]));
      if (c) { c.shake = 0; c.held = null; }
      api.sound('wrong'); api.say(`${c ? sentence.cars[c.id] : last ?? ''} is not next.`);
    }
    if (mark.r && !before.r) { over = 'right'; since = mark.t ?? now; api.sound('word'); void api.read(sentenceOf(words[at1].w)); master.arms('up'); fox.arms('up'); puff(3); }
    else if (mark.x && !before.x) { over = mark.o ? 'late' : 'missed'; since = mark.t ?? now; api.sound('lost'); master.arms('down'); if (mark.o) puff(3); else sad = 1; }
    write(); say();
  };

  const v = new T.Vector3(), turnWheels = (list: T.Object3D[], d: number) => list.forEach((w) => { w.rotation.z += d; });
  let lastX = 0;
  const pose = (dt: number) => {
    // The engine comes in from the right, and leaves to the left: with the sentence when it is right, without it when it is late.
    const comes = api.calm ? 0 : (1 - ease((now - from) / 1.4)) * EDGE * 2.4, t = Math.max(0, now - since - (over === 'right' ? 0.55 : 0.25)), goes = over === 'right' || over === 'late' ? (api.calm ? (t > 0.6 && over === 'late' ? EDGE * 4 : 0) : t * t * 2.1 * unit) : 0;
    const to = settle(), soon = clamp(1 - Math.exp(-dt * 5), 0, 1); fit += (to.size - fit) * soon; on += (to.on - on) * soon;
    const hum = still * (over === 'missed' ? 0 : Math.sin(now * 21) * 0.006 * unit), { out, tail } = spots();
    const one = unit * fit, x = START - on + (ENGINE / 2) * one + comes - goes;
    engine.position.set(x, trackY + hum, DEEP[MAIN]); engine.scale.setScalar(one); turnWheels(engWheels, -(x - lastX) / (0.17 * one)); lastX = x; set.turned?.();
    const roll = over === 'right' ? goes : 0;
    inOrder().forEach((c, i) => {
      v.set(out[i] - roll, trackY, DEEP[MAIN]); c.q += dt / (api.calm ? 0.2 : 0.6); const k = ease(c.q);
      c.g.position.lerpVectors(c.from, v, k); c.g.position.y += Math.sin(Math.min(1, k) * Math.PI) * 1.7 * still; c.g.position.z += Math.sin(Math.min(1, k) * Math.PI) * 1.6; c.g.scale.setScalar(c.fromSize + (one - c.fromSize) * k); c.g.rotation.z = Math.sin(Math.min(1, k) * Math.PI) * 0.16 * still;
      if (c.q - dt / 0.6 < 1 && c.q >= 1 && dt && !api.calm) confetti.at(v.x, trackY + one * 0.6, DEEP[MAIN] + 0.8, 0.45);
      turnWheels(c.wheels, roll ? (dt * t * 4.2) / 0.13 : 0);
    });
    van.visible = over === 'right'; van.position.set(tail + 0.43 * one - roll, trackY, DEEP[MAIN]); van.scale.setScalar(one * ease(api.calm ? 1 : (now - since) * 4));
    cars.forEach((c, i) => {
      if (c.inTrain >= 0) return;
      c.shake += dt; const s = c.shake < 0.55 ? Math.sin(c.shake * 38) * 0.14 * (1 - c.shake / 0.55) * c.size : 0;
      if (c.held) { c.g.position.lerp(c.held, Math.min(1, dt * 26)); return; }
      v.copy(c.home); if (over && over !== 'right') v.y -= 0;
      c.g.position.lerp(v, clamp(1 - Math.exp(-dt * 12), 0, 1)); c.g.position.x += s; c.g.rotation.z = s * 0.25 + still * Math.sin(now * 1.4 + i * 1.9) * 0.012; c.g.scale.setScalar(c.size);
    });
    fox.blink(still && now % 3.9 > 3.78 ? 0.1 : 1); master.blink(still && now % 4.7 > 4.58 ? 0.1 : 1); fox.look(sad ? 0 : -1, sad ? -1 : 0); master.look(over === 'late' ? -1 : 0, over && over !== 'right' ? -1 : 0);
    master.position.y = back + (over === 'right' ? Math.abs(Math.sin(now * 7)) * 0.3 * still : 0);
  };

  const press = (id: string) => {
    const c = cars.find((q) => q.hit.id === id); if (!c || over || c.inTrain >= 0) return;
    const p = couple(sentence, place0, c.id);
    if (p === null) { api.wrong(tried(sentence, place0, c.id)); return; }
    api.sound('place'); api.placed(p);
    if (complete(sentence, p) && !over) api.right();
  };
  return {
    load, change, press,
    drag: (id, x, y, done) => {
      const c = cars.find((q) => q.hit.id === id); if (!c || over || c.inTrain >= 0) return;
      if (done) { c.held = null; if (y < TRACK + 0.04 && y > 0) press(id); return; }
      c.held = stage.point(x, y, { z: DEEP[0] + 0.6 }); c.held.y -= c.size * 0.5;
    },
    key: (k) => {
      // The first letter of a word finds its carriage: the one that comes next, if it can be that one.
      if ([...k].length !== 1 || over) return false;
      const like = cars.filter((c) => c.inTrain < 0 && sentence.cars[c.id].toLocaleLowerCase('en').startsWith(k.toLocaleLowerCase('en'))), c = like.find((q) => couple(sentence, place0, q.id) !== null) ?? like[0];
      if (c) { api.keyed(c.hit.id); press(c.hit.id); } return !!c;
    },
    tick: (dt, g) => {
      now = g;
      const waits = trainLeaves(sentence.cars.length), left = 1 - (g - from) / waits;
      if (RUSH) setClock(over ? (over === 'late' ? 0 : 1 - (since - from) / waits) : left);
      if (RUSH && !over && left < 0.2 && !warned && left > 0) { warned = true; puff(2); api.sound('go'); api.say('The train leaves soon.'); }
      clock.rotation.z = still && !over && left < 0.2 && RUSH ? Math.sin(g * 16) * 0.05 : 0;
      if (still && g > nextPuff) { nextPuff = g + (over === 'right' || over === 'late' ? 0.22 : left < 0.2 ? 0.6 : 1.7); puff(1); }
      pose(dt); confetti.tick(dt);
      puffs.forEach((s) => { s.q += dt; const k = s.q / 1.5; s.p.visible = k > 0 && k < 1; if (s.p.visible) { s.p.position.set(s.from.x - k * 0.3, s.from.y + k * 1.5, s.from.z); s.p.scale.setScalar(unit * set.smoke.size * (0.1 + 0.22 * Math.sin(Math.min(1, k * 1.25) * Math.PI))); } });
    },
    dispose: () => pie.geometry.dispose(),
  };
}
