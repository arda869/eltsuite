import * as T from 'three';
import { complete, couple, echoAt, echoPlan, endOf, layOut, lineIn, looseOf, PLAYS, rowsFor, sentenceOf, textOf, timesHeard, tokensOf, trainOf, tried, type Line } from '../sentences';
import { baseOf, wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { grottoSet } from './adultSentences';
import { clamp, ease, group, mesh, type Pal } from './kit';
import type { How } from '../playPlan';
import { board, bothFrames, line, spot, under, type BoardLook, type Piece } from './sentence';
import type { Stage } from './stage';

// Echo cave: our long-eared friend calls a sentence into the cave. It comes back as words in bubbles, which soon go
// quiet. Touched in the right order, they write the sentence on the stone. A sentence can be heard only so often.
// Where it can't be read aloud, or sound is off, the words light up on the stone one after another instead.

const NEAR = 2.4;
/** About how long the sentence takes to say. */
const long = (words: number) => 0.7 + words * 0.42;
/** Seconds of breath before the call, and between a word and its echo. */
const BREATH = 0.2, ECHO = 0.22;

type Bubble = { id: number; g: T.Group; skin: T.Mesh; text: T.Mesh; mat: T.MeshBasicMaterial; quiet: T.MeshBasicMaterial; home: T.Vector3; hit: Hit; shake: number; order: number; q: number; size: number };

const world = (dress: (stage: Stage, ledge: Ledge) => EchoSet) => (stage: Stage) => bothFrames(stage, (tall) => ({ look: [0, 0, 0], from: [0, 0.1, 1], far: 17, tall }), (s) => cavern(s, dress));
export const echoWorld = world(crystalSet);
export const grottoWorld = world(grottoSet);

/** What the game looks like: the cave, who calls into it, the stone and the bubbles. */
export type EchoSet = {
  pal: Pal; /** How high it stands, when that isn't the ledge. */ feet?: number;
  /** What is pressed to listen: where it stands on the ledge, how much it moves while it waits, and where its sound comes out. */
  shell: T.Group; at: { x: number; y: number; z: number }; beat: number; mouth: { x: number; y: number; z: number };
  board: BoardLook; plate: { wood: string; edge: string; ink: string }; dot: string; waves: string; ripple: string; sparks: string[]; party: number;
  /** The bubbles. */ tone: string; ink: string; bubble: (w: number, h: number, c: string) => { skin: T.Mesh; shine: T.Object3D };
  tick?: (g: number, still: number) => void;
  /** Whoever calls into it: how far they have breathed in, and how wide their mouth is. */ call?: (breath: number, open: number) => void;
};
/** `foot`: how far down the picture the ledge is. */
type Ledge = { seat: T.Vector3; how: How; foot: number };

/** The young look: a cave of deep blue rock with crystals in it, and our long-eared friend with a shell to call into. */
function crystalSet(stage: Stage, { seat, how, foot }: Ledge): EchoSet {
  const { scene, kit, tall } = stage;
  scene.add(kit.sky('#06182c', '#0f4a68', '#0b4a60', { dir: [0, 0.16, -1], color: '#7fe9ff', power: 0.55 }));
  scene.fog = new T.Fog('#0f4560', 20, 62);
  stage.light('#d8ecff', 1.9, [-4, 9, 11], '#8fd2ff', '#1f8f9c', 1.25, 13);

  // The cave: rock all round, teeth of stone above and below, a bright way out at the back and a pool.
  const cave = new T.Group(), rock = (c: string) => kit.mat(c, { flat: true, rough: 0.95, coat: 0 }), dark = ['#24607a', '#2c6c86', '#1f566f', '#357a92'].map(rock), lump = kit.keep(new T.IcosahedronGeometry(1, 1)), tooth = kit.cone(1, 1, 7);
  const put = (x: number, y: number, z: number, s: number, i: number) => { const o = mesh(lump, dark[i % 4], x, y, z, [s * kit.rr(0.9, 1.3), s * kit.rr(0.8, 1.2), s]); o.rotation.set(kit.r() * 3, kit.r() * 3, 0); cave.add(o); };
  for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.283, r = kit.rr(12.5, 17), z = kit.rr(-26, -3), s = kit.rr(2.6, 4.6); if (Math.sin(a) < -0.5 && z > -8) continue; put(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.92 + 1.5, z, s, i); }
  for (let i = 0; i < 40; i++) put(kit.rr(-34, 34) + (i % 2 ? 9 : -9), kit.rr(-12, 24), kit.rr(-34, -24), kit.rr(4, 7), i);
  for (let i = 0; i < 26; i++) { const x = kit.rr(-24, 24), h = kit.rr(1.8, 5.2), z = kit.rr(-14, -5), o = mesh(tooth, dark[i % 4], x, 10.4 - Math.abs(x) * 0.12 - h / 2 + kit.rr(0, 1.4), z, [h * 0.2, -h, h * 0.2]); cave.add(o); }
  for (let i = 0; i < 20; i++) { const x = (i % 2 ? 1 : -1) * kit.rr(6.5, 20), h = kit.rr(1.4, 4), z = kit.rr(-10, -3); cave.add(mesh(tooth, dark[i % 4], x, -4.6 + h / 2, z, [h * 0.26, h, h * 0.26])); }
  // Shores each side of the pool, going on past the frame and down in front.
  for (let i = 0; i < 34; i++) put((i % 2 ? 1 : -1) * kit.rr(9.6, 24), kit.rr(-8.5, -5.4), kit.rr(-8, 7), kit.rr(1.8, 3.2), i);
  for (let i = 0; i < 16; i++) put(kit.rr(-14, 14), kit.rr(-13.5, -10.5), kit.rr(4, 8), kit.rr(2, 3.4), i);
  for (let i = 0; i < 30; i++) { const a = Math.PI + (i / 29) * Math.PI; put(Math.cos(a) * 13.4, -5.6 - kit.rr(0, 0.8), -2 - Math.sin(a) * 7.6, kit.rr(1.1, 1.7), i); }
  const gem = kit.keep(new T.OctahedronGeometry(1, 0)), tones = ['#4fe3ff', '#ff8fb0', '#58a6ff', '#5dffb0', '#ffd15c'], gems = tones.map((c) => kit.mat(c, { rough: 0.15, coat: 0.6, flat: true, glow: c, glowBy: 0.75 }));
  const cluster = (x: number, y: number, z: number, s: number, i: number, down = 1) => { for (let k = 0; k < 5; k++) { const h = s * kit.rr(0.7, 1.5), o = mesh(gem, gems[i % 5], x + (k - 2) * s * 0.36, y + down * h * 0.45, z + kit.rr(-0.2, 0.3), [h * 0.24, h, h * 0.24]); o.rotation.z = -(k - 2) * 0.24 * down; o.castShadow = false; cave.add(o); } };
  // Crystals, clear of where the bubbles float: they are see-through.
  for (const [x, y, z, s, i] of [[-11.2, -1.4, -4, 1.7, 2], [11.4, -1, -4, 1.6, 3], [-14, -4, -3, 2, 1], [14.5, -4, -3, 2.1, 0], [-19, -2, -6, 2.4, 3], [19, -3, -6, 2.4, 2], [-5.4, 1.4, -13, 1.2, 3], [5.6, 1.6, -13, 1.2, 4], [-9.4, -9.4, 5, 1, 1], [8, -9.8, 5.4, 1.2, 0], [0.5, -10.6, 6, 0.9, 2]] as const) cluster(tall ? x * 0.72 : x, y, z, tall ? s * 0.7 : s, i);
  for (const [x, y, z, s, i] of [[-8.6, 7.6, -7, 1.3, 1], [8.8, 7.8, -7, 1.3, 0], [-15, 9.6, -8, 1.8, 2], [15, 9.4, -8, 1.8, 3], [0, 12.5, -10, 1.8, 0], [-6, 15.5, -10, 2, 3], [7, 16, -10, 2, 1]] as const) cluster(x, y, z, s, i, -1);
  scene.add(kit.bake(cave));
  const pool = under(mesh(kit.keep(new T.CircleGeometry(1, 48)), kit.keep(kit.mat('#1398b4', { rough: 0.75, coat: 0, glow: '#0a7f9f', glowBy: 0.25 }).clone()), 0, -4.4, -2, [13, 7.5, 1]), 0.5); pool.rotation.x = -Math.PI / 2; scene.add(pool);

  // Our friend on a rock, with a shell to call into. It is the button that plays the sentence.
  const pal = kit.pal({ body: '#ffffff', belly: '#ffe9d6', ears: 'bunny', scarf: '#ff8a3d' }), shell = new T.Group();
  const ledge = kit.bake(group(mesh(lump, dark[3], 0, -0.75, 0, [2.5, 0.85, 1.3]), mesh(lump, dark[1], -1.6, -1, 0.1, [1.2, 0.8, 1]), mesh(lump, dark[0], 1.7, -1, 0.1, [1.2, 0.8, 1]))); ledge.position.copy(seat); scene.add(ledge);
  // It stands large at the front, on a rock of its own beside the shell: from under the stone with the sentence down to where the words float.
  // On a phone it is as large as the place between that stone and the ledge lets it be.
  const over = stage.api.zones().field, high = Math.min(0.27, foot - over.y - over.h - 0.01), stands = { y: foot - high / 2, h: high };
  const room = { wide: { x: 0.27, y: 0.51, w: 0.2, h: 0.26 }, side: { x: 0.075, w: 0.2, ...stands }, tall: { x: 0.2, w: 0.34, ...stands } }[how], own = spot(stage, room.x, room.y, room.w, room.h, 0.9), big = Math.min(own.h / 1.92, own.w / 1.1), feet = { x: own.at.x, y: own.at.y - own.h / 2, z: 0.9 };
  pal.position.set(feet.x, feet.y, feet.z); pal.rotation.y = 0.42;
  if (how !== 'side') scene.add(kit.bake(group(mesh(lump, dark[2], feet.x - (tall ? big * 0.2 : 0), feet.y - big * 0.52, feet.z, [big * (tall ? 0.7 : 0.95), big * 0.55, big * 0.7]), mesh(lump, dark[0], feet.x - big * 0.6, feet.y - big * 0.8, feet.z - 0.3, [big * 0.8, big * 0.6, big * 0.7]))));
  const gold = kit.toy('#ffc53d', { glow: '#ffb52e', glowBy: 0.2 }), bell = kit.bake(group(
    mesh(kit.keep(new T.CylinderGeometry(0.62, 0.17, 1.05, 36, 1, true)), kit.toy('#ffc53d', { double: true }), 0, 0.42, 0), mesh(kit.keep(new T.CylinderGeometry(0.585, 0.15, 1, 36, 1, true)), kit.mat('#ff7fb8', { double: true, rough: 0.6 }), 0, 0.44, 0),
    (() => { const r = mesh(kit.ring(0.62, 0.055), kit.toy('#ff5f9e'), 0, 0.945, 0); r.rotation.x = Math.PI / 2; return r; })(), mesh(kit.cyl(0.2, 0.2, 0.24, 28), kit.toy('#ff5f9e'), 0, -0.16, 0), mesh(kit.cap(0.07, 0.3), kit.toy('#1f6f8f'), 0.26, -0.02, 0), mesh(kit.sph, gold, 0, -0.32, 0, 0.13)));
  bell.rotation.set(1.02, 0, -0.62); shell.add(bell);
  // Its mouth when it calls.
  const wide = group(mesh(kit.sph, kit.mat('#7d2233', { rough: 0.7, coat: 0 }), 0, 0, 0, [0.1, 0.12, 0.05]), mesh(kit.sph, kit.mat('#ff8d95', { rough: 0.6, coat: 0.2 }), 0, -0.05, 0.03, [0.065, 0.05, 0.03])); wide.position.set(0, 0.7, 0.385); wide.visible = false; pal.add(wide);
  return {
    call: (breath, open) => { pal.scale.set(big * (1 + breath * 0.05), big * (1 + breath * 0.09 - open * 0.03), big); pal.rotation.x = -breath * 0.12 + (open ? 0.1 : 0); wide.visible = open > 0; wide.scale.set(0.8 + open * 0.35, 0.35 + open * 0.75, 1); },
    pal, feet: feet.y, shell, at: { x: 0.1, y: 0.72, z: 1 }, beat: 1, mouth: { x: 0.55, y: 0.95, z: 1.6 }, party: 34, board: { edge: '#e2c48a' }, plate: { wood: '#fff3d6', edge: '#ffb52e', ink: '#123f56' },
    dot: '#ffd23e', waves: '#c9fbff', ripple: '#bdfaff', sparks: ['#fff2b0', '#a8f6ff', '#ffc4ef'], tone: '#1c78cf', ink: '#ffffff',
    bubble: (w, h, c) => {
      const rad = h * 0.41, skin = new T.Mesh(kit.cap(rad, Math.max(0.01, w * 0.97 - rad * 2), 28), kit.mat(c, { rough: 0.2, coat: 0.4, glow: c, glowBy: 0.3, opacity: 0.84 })); skin.rotation.z = Math.PI / 2; skin.scale.z = 0.55; skin.renderOrder = 1;
      const shine = new T.Mesh(kit.sph, kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.8, opacity: 0.75 })); shine.scale.set(rad * 0.2, rad * 0.075, 0.03); shine.position.set(-w * 0.485 + rad * 0.72, rad * 0.76, rad * 0.32); shine.rotation.z = 0.42; shine.renderOrder = 2;
      return { skin, shine };
    },
  };
}

/** Listen, and the words that are right: green on the light card. */
const SAID = '#1f7a45', EMPTY = 'Your sentence goes here';
function cavern(stage: Stage, dress: (stage: Stage, ledge: Ledge) => EchoSet): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), still = api.calm ? 0 : 1, tall = stage.tall, P = echoPlan(api.zones(), rowsFor(words.map((w) => sentenceOf(w.w)))), BIG = P.size, { high: HIGH } = P, HEAR: Hit = { id: 'listen', label: 'Listen', ...P.hear, key: ' ' }, plays = Math.max(1, Math.round(api.game.settings.plays ?? PLAYS));
  const seat = spot(stage, P.seat.x, P.seat.y, P.seat.w, P.seat.h, -0.5), set = dress(stage, { seat: seat.at, how: api.zones().how, foot: P.seat.y }), { pal, shell } = set; scene.add(pal, shell); pal.scale.multiplyScalar(BIG);
  const ripples = [0, 1, 2].map(() => { const r = new T.Mesh(kit.ring(1, 0.02), kit.mat(set.ripple, { rough: 1, coat: 0, glow: set.ripple, glowBy: 0.4, opacity: 0.2 })); r.rotation.x = Math.PI / 2; r.position.set(0, -4.35, -1.4); scene.add(r); return r; });
  const sparks = Array.from({ length: 30 }, (_, i) => { const o = new T.Mesh(kit.ball, kit.mat(set.sparks[i % 3], { glow: set.sparks[i % 3], glowBy: 1.4 })); o.position.set(kit.rr(-13, 13), kit.rr(-8, 13), kit.rr(-9, -1)); o.scale.setScalar(kit.rr(0.035, 0.075)); scene.add(o); return { o, y: o.position.y, a: kit.rr(0, 6) }; });

  // The stone the sentence is written on.
  const place = spot(stage, P.board.x, P.board.y, P.board.w, P.board.h, -0.6), stone = board(kit, place.w, place.h, { face: '#fffaf0', ink: '#2a2622', gap: SAID, ...set.board });
  stone.position.copy(place.at); scene.add(stone);

  const plate = kit.sign({ w: 3.3, h: 0.92, wood: SAID, edge: '#fffaf0', ink: '#ffffff' }); plate.say('Listen'); plate.position.set(seat.at.x, seat.at.y - 0.42, 1.25); scene.add(plate); const low = api.zones().how === 'side'; if (low) { plate.scale.setScalar(0.84); plate.position.x += 0.28; }
  // While every word is quiet: it is not over, and nothing is broken.
  const soon = kit.sign({ w: tall ? 4.1 : 4.6, h: 0.85, ...set.plate }); soon.say('You’ll see the words again soon'); soon.position.copy(plate.position); if (low) { const mid = api.zones().tray; soon.position.copy(spot(stage, mid.x + mid.w / 2, mid.y + mid.h / 2, mid.w, mid.h, 0).at); } scene.add(soon);
  const waves = [0, 1, 2].map(() => { const o = new T.Mesh(kit.ring(1, 0.06), kit.keep(new T.MeshStandardMaterial({ color: set.waves, roughness: 0.25, emissive: set.waves, emissiveIntensity: 0.25, transparent: true, opacity: 0, depthWrite: false }))); o.position.set(seat.at.x + set.mouth.x, seat.at.y + set.mouth.y, seat.at.z + set.mouth.z); scene.add(o); return o; });
  // A dot for each time it can still be heard.
  const dots = Array.from({ length: Math.min(plays, 5) }, (_, i) => { const o = mesh(kit.sph, kit.toy(set.dot, { glow: set.dot, glowBy: 0.9 }), seat.at.x + (i - (Math.min(plays, 5) - 1) / 2) * 0.36, seat.at.y - 1.06, 1.25, 0.12); scene.add(o); return o; });
  const confetti = kit.confetti(api.calm ? 0 : set.party); scene.add(confetti);
  // A word that has gone up to the stone sounds twice more, deeper in the cave: smaller and paler each time.
  const later: { b: Bubble; o: T.Mesh; m: T.MeshBasicMaterial; q: number }[] = [];
  const echoes = (b: Bubble) => { if (api.calm) return; for (const n of [1, 2]) { const m = kit.keep(b.mat.clone()), o = new T.Mesh(b.text.geometry, m); o.scale.copy(b.text.scale); m.opacity = 0; all.add(o); later.push({ b, o, m, q: -ECHO * n }); } };

  let sentence: Line = { cars: [], ways: [] }, bubbles: Bubble[] = [], done = 0, index = 0, over: '' | 'right' | 'missed' = '', heard = 0, from = -1, now = 0, silent = false, all = new T.Group(), wrote = '';
  scene.add(all);
  const W = spot(stage, 0.5, 0.7, 1, HIGH, NEAR).w;
  const back = () => (from < 0 ? -1 : now - from - long(sentence.cars.length));
  const say = () => {
    const list: Hit[] = [];
    if (!over && heard < plays && back() !== undefined && (from < 0 || back() > 0)) list.push({ ...HEAR, label: heard ? `Listen again, ${plays - heard} left` : 'Listen' });
    if (!over && heard && back() > 0) list.push(...bubbles.filter((b) => b.order < 0).map((b) => b.hit));
    api.hits(list);
  };
  const write = () => {
    const whole = sentenceOf(words[baseOf(index)].w), end = endOf(sentence), t = now - from, n = sentence.cars.length, calling = !over && from >= 0 && back() < 0 && silent, lit = calling ? Math.floor((t - 0.5) / 0.42) : -1;
    const so = textOf(sentence, done).split(' ').filter(Boolean), mine = trainOf(sentence, done).length;
    const pieces: Piece[] = over ? (over === 'right' ? textOf(sentence, done) || whole : whole).split(' ').map((text, i) => ({ text, ink: over === 'right' || i < mine ? SAID : '#a8471a' }))
      : calling ? tokensOf(whole).map((text, i) => ({ text, ink: i === lit ? '#a8471a' : 'transparent' }))
        : !heard && !done ? [{ text: EMPTY, ink: '#6d675f' }] : [...so.map((text) => ({ text })), ...(so.length < n ? [{ text: '', gap: true }] : []), { text: end }];
    const key = JSON.stringify(pieces); if (key !== wrote) { wrote = key; stone.write(pieces, !heard && !done && !over ? EMPTY : whole); }
  };

  const load = (i: number, _from: number, mark: MiniMark) => {
    scene.remove(all); all = new T.Group(); all.userData.words = true; scene.add(all); index = i; heard = 0; from = -1; told = false; later.length = 0; silent = false; wrote = '';
    sentence = lineIn(api.game, words, i); done = mark.p ?? 0; over = mark.r ? 'right' : mark.x ? 'missed' : '';
    const loose = looseOf(sentence, `${api.seed}:${i}`), laid = layOut(loose.map((k) => sentence.cars[k]), P.room, P.pad, P.type), inIt = trainOf(sentence, done);
    bubbles = laid.rows.flatMap((row, r) => {
      const total = row.reduce((n, k) => n + laid.wide[k], 0), gap = Math.min(0.03, (P.room.w - total) / Math.max(1, row.length)), n = laid.rows.length, y = P.rowY(r, n); let x = P.cx - (total + gap * (row.length - 1)) / 2;
      return row.map((k) => {
        const w = laid.wide[k], s = spot(stage, x + w / 2, y, w, HIGH, NEAR), id = loose[k]; x += w + gap;
        const { skin, shine } = set.bubble(s.w, s.h, set.tone), z = s.h * 0.246;
        const text = line(kit, sentence.cars[id], laid.size * W, s.w * 0.86, set.ink), quiet = line(kit, '…', laid.size * W, s.w * 0.86, set.ink);
        // In the middle of the bubble as it is seen: the words lie on its front, a little nearer than its middle.
        const eye = stage.cam.position, near = z / (eye.z - s.at.z), em = laid.size * W; text.position.set((eye.x - s.at.x) * near, (eye.y - s.at.y) * near + em * 0.04, z); quiet.position.set(text.position.x, text.position.y + em * 0.24, z);
        const g = group(skin, shine, text, quiet); g.position.copy(s.at); all.add(g);
        const order = inIt.indexOf(id);
        return { id, g, skin, text, mat: text.material as T.MeshBasicMaterial, quiet: quiet.material as T.MeshBasicMaterial, home: s.at, hit: { id: 'b' + id, label: sentence.cars[id], x: x - gap - w / 2, y, w, h: HIGH, body: g }, shake: 9, order, q: order >= 0 ? 9 : 0, size: 1 };
      });
    });
    pal.arms('hold'); say(); write(); tick(0, now);
  };
  const change = (mark: MiniMark, before: MiniMark) => {
    if ((mark.p ?? 0) > done) { done = mark.p!; trainOf(sentence, done).forEach((id, n) => { const b = bubbles.find((q) => q.id === id)!; if (b.order < 0) { b.q = 0; api.sound('pop'); echoes(b); } b.order = n; }); }
    if ((mark.n ?? 0) > (before.n ?? 0)) {
      const last = mark.w?.at(-1) ?? '', b = bubbles.filter((q) => q.order < 0 && last.endsWith(sentence.cars[q.id])).sort((a, c) => sentence.cars[c.id].length - sentence.cars[a.id].length)[0];
      if (b) b.shake = 0; api.sound('wrong'); api.say(`${b ? sentence.cars[b.id] : ''} is not next.`);
    }
    if (mark.r && !before.r) { over = 'right'; api.sound('word'); pal.arms('up'); void api.read(sentenceOf(words[baseOf(index)].w)); }
    else if (mark.x && !before.x) { over = 'missed'; api.sound('lost'); pal.arms('down'); }
    write(); say();
  };

  const tick = (dt: number, g: number) => {
    now = g; const t = from < 0 ? -1 : g - from, n = sentence.cars.length, b0 = back(), calling = t >= 0 && b0 < 0 && !over; let clear = 0;
    bubbles.forEach((b, i) => {
      b.shake += dt; const s = b.shake < 0.5 ? Math.sin(b.shake * 40) * 0.13 * (1 - b.shake * 2) : 0;
      if (b.order >= 0 || over) {
        // It bursts, and its word goes up to the stone.
        b.q += dt / (api.calm ? 0.15 : 0.6); const k = ease(b.q), first = b.q - dt / 0.6 <= 0 && dt > 0; if (first && !api.calm && b.order >= 0) confetti.at(b.home.x, b.home.y, b.home.z, 0.5);
        b.skin.visible = b.g.children[1].visible = b.order < 0 && b.q < 0.4; b.g.visible = b.q < 1; b.quiet.opacity = 0; b.mat.opacity = 1 - k * 0.4; b.g.position.lerpVectors(b.home, new T.Vector3(b.home.x * 0.4, place.at.y, 0), b.order >= 0 ? k : 0); b.g.scale.setScalar(1 - k * 0.45); return;
      }
      const seen = heard ? Math.max(echoAt(b0, i, n), b.shake < 0.9 ? 1 : 0) : 0, comes = heard ? clamp(b0 >= 0 ? b0 * 2.4 - i * 0.12 : heard > 1 ? 1 : 0, 0, 1) : 0, rise = api.calm ? 1 : comes;
      b.g.visible = comes > 0; b.mat.opacity = seen; b.quiet.opacity = clamp(1 - seen * 2.5, 0, 1) * 0.8; clear = Math.max(clear, seen); b.g.scale.setScalar((0.3 + 0.7 * ease(rise)) * (1 + 0.012 * still * Math.sin(g * 2 + i))); b.g.position.set(b.home.x + s, b.home.y + still * Math.sin(g * 1.25 + i * 1.7) * 0.055 - (1 - ease(rise)) * 1.6, b.home.z); b.g.rotation.z = still * Math.sin(g * 0.9 + i * 2.3) * 0.014 + s * 0.3;
      (b.skin.material as T.Material).needsUpdate = false;
    });
    for (let i = later.length - 1; i >= 0; i--) { const e = later[i], n = i % 2, k = clamp(e.q / 0.9, 0, 1); e.q += dt; e.m.opacity = e.q < 0 || k >= 1 ? 0 : (n ? 0.3 : 0.6) * Math.sin(Math.min(1, k * 1.6 + 0.2) * Math.PI * 0.5) * (1 - k); e.o.position.set(e.b.home.x * (0.75 - n * 0.25), e.b.home.y + (n ? 1.7 : 0.9) + k * 0.5, 1 - (n ? 3.4 : 1.6) - k); e.o.scale.copy(e.b.text.scale).multiplyScalar(n ? 0.55 : 0.8); }
    if (later.length && later.every((e) => e.q > 1)) { later.forEach((e) => all.remove(e.o)); later.length = 0; }
    if (told && t >= BREATH) { told = false; aloud(); } if (!over || calling) { const talk = calling && t > BREATH, syl = talk ? (api.calm ? 0.6 : 0.35 + 0.65 * Math.abs(Math.sin((t - BREATH) * 7.4))) : 0; set.call?.(calling && t < BREATH && !api.calm ? ease(t / BREATH) : 0, t < BREATH + n * 0.42 ? syl : 0); }
    waves.forEach((o, i) => { const k = calling ? (t * 1.1 + i / 3) % 1 : 0, m = o.material as T.MeshStandardMaterial; o.scale.setScalar(0.35 + k * 1.5); o.position.z = seat.at.z + set.mouth.z - k * 3; o.rotation.y = 0.5; m.opacity = calling && t > BREATH ? (1 - k) * 0.7 : 0; });
    shell.scale.setScalar(BIG * (1 + set.beat * (calling ? 0.12 + 0.07 * still * Math.sin(g * 18) : heard < plays && !over ? 0.06 * still * Math.sin(g * 3.4) : -0.08))); shell.position.set(seat.at.x + set.at.x, seat.at.y + set.at.y + (heard < plays && !over ? 0.05 * set.beat * still * Math.sin(g * 3.4) : 0), seat.at.z + set.at.z); set.tick?.(g, still);
    dots.forEach((o, i) => { o.visible = plays > 1 && !over && i < plays - heard; });
    plate.visible = !over && heard < plays && !calling; soon.visible = !over && heard >= plays && b0 > 1 && clear < 0.12;
    ripples.forEach((r, i) => { const k = (g * 0.16 + i / 3) % 1; r.scale.setScalar(still ? 1.5 + k * 7 : 2 + i * 2); (r.material as T.Material).visible = true; });
    sparks.forEach((s) => { s.o.position.y = s.y + still * Math.sin(g * 0.6 + s.a) * 0.5; s.o.visible = Math.sin(g * 1.3 * still + s.a * 3) > -0.6; });
    pal.position.y = (set.feet ?? seat.at.y - 0.1) + (over === 'right' ? Math.abs(Math.sin(g * 6)) * 0.35 * still : 0); pal.blink(still && g % 4.3 > 4.18 ? 0.1 : 1); pal.look(calling ? 1 : 0, calling ? 0 : -0.6);
    if (calling || t >= 0) { write(); say(); }
    confetti.tick(dt);
  };

  /** After a breath, the sentence is called into the cave. */
  let told = false;
  const aloud = () => { const i = index; void api.read(sentenceOf(words[baseOf(index)].w)).then((ok) => { if (!ok && i === index && back() < 0) { silent = true; write(); } }); };
  const press = (id: string) => {
    if (over) return;
    if (id === 'listen') { if (heard < plays) api.steer({ heard: heard + 1 }); return; }
    const b = bubbles.find((q) => q.hit.id === id); if (!b || b.order >= 0 || !heard) return;
    const p = couple(sentence, done, b.id);
    if (p === null) { api.wrong(tried(sentence, done, b.id)); return; }
    api.sound('place'); api.placed(p);
    if (complete(sentence, p) && !over) api.right();
  };
  return {
    load, change, tick, press,
    steer: (m) => {
      const n = timesHeard(m?.v); if (!m || !n || n <= heard) return;
      heard = n; from = m.t; silent = false; api.say('Listen.');
      // Somebody who comes back later finds the bubbles, not the call.
      told = now - from < 1.5; if (told) api.sound('breath');
      say(); write();
    },
    key: (k) => {
      if ([...k].length !== 1 || over || !heard || back() < 0) return false;
      const like = bubbles.filter((b) => b.order < 0 && sentence.cars[b.id].toLocaleLowerCase('en').startsWith(k.toLocaleLowerCase('en'))), b = like.find((q) => couple(sentence, done, q.id) !== null) ?? like[0];
      if (b) { api.keyed(b.hit.id); press(b.hit.id); } return !!b;
    },
  };
}
