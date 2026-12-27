import * as T from 'three';
import type { MiniMark, MiniSteer } from '../rules';
import { FRIENDS, heatAt, HUSH, THROW, holder, nextHolder, passedTo, seats, type Passed, type Person } from '../soundRules';
import { meadow, picnic, PICNIC, seatAt, seatBoxes, type Cam, type Spot } from '../places';
import type { Hit, World } from '../world';
import { at, COLOURS, ease, group, mesh, type Pal, type V3 } from './kit';
import { cafe } from './cafe';
import type { Stage } from './stage';

// Hot potato: whoever has the potato says something that fits, then passes it on, before it goes off. Everyone in the
// copy sits round the same picnic on a hillside, up to eight of them, and the one with the potato is always in the middle
// at the front. Nobody hides anybody else's name (places.ts, picnic). Nothing here listens to anyone
// or checks what they say. When it goes off everybody gets mash on their head, and nobody has lost.

/** Real steam: one soft white spot, with no edge. */
function mistOf(kit: Stage['kit'], opacity: number) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#ffffff66'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return kit.keep(new T.SpriteMaterial({ map: kit.keep(new T.CanvasTexture(c)), transparent: true, depthWrite: false, opacity }));
}
// Everyone sits on a cushion this high, so their name stands clear of the ground.
const FLOOR = PICNIC.floor, DEEP = 0.46;
const LOOKS = [['#ff8a4c', '#fff0dc', 'cat'], ['#8a6be0', '#e3d8ff', 'bear'], ['#ffc2d2', '#ffffff', 'bunny'], ['#3fbf8f', '#dff8e8', 'horn'], ['#4aa8f0', '#dff1ff', 'cat'], ['#ffc83d', '#fff4cf', 'bear'], ['#ff7f8f', '#ffe6e6', 'horn'], ['#b8a0f5', '#f2ecff', 'bunny']] as const;

/** Where somebody is: p: the place, s: how large, r: which way they look, w: how wide the sign is. */
type Pose = { p: T.Vector3; s: number; r: number; w: number };
/** Somebody at the table. figure: what turns and looks (a creature, or their plate). mash: what lands on it. */
export type Guest = { g: T.Group; figure: Pick<Pal, 'arms' | 'look' | 'blink'> & T.Object3D; mash: T.Group; board: T.Group };
/** What differs between the game's two looks: the place, who sits there, and the potato. */
export type PotatoSet = {
  cam: (tall: boolean) => Cam; seat: (q: Spot, tall: boolean) => { at: V3; size: number; wide: number };
  /** The frame changed. */
  stand: () => void; guest: (p: Person) => Guest; board: (o: T.Group, w: number) => void;
  /** Where the potato is held, for somebody 1 unit large. */
  hands: (w: number) => V3;
  /** Everybody has their place now. */
  placed: (goals: Pose[]) => void;
  potato: T.Object3D; size: number; /** Its steam: how thick, and how large. */ steam: [number, number]; cream: T.Material; puff: string;
  /** It turns over in the air, and people hop. */
  lively: boolean; tick: (now: number, calm: boolean) => void;
};

/** The young look: a picnic of our creatures on a hillside. */
function hillside(stage: Stage): PotatoSet {
  const { scene, kit, api } = stage;
  scene.add(kit.sky('#ff8fb0', '#ffd9b8', '#fff0c8', { dir: [0.45, 0.28, -0.85], color: '#fff0c0', power: 0.7 }));
  scene.fog = new T.Fog('#ffdcc0', 26, 95);
  stage.light('#ffeed6', 3, [-5, 11, 9], '#ffe0e6', '#9fae6a', 1.2, 13);

  // A picnic on a hillside: a checked cloth at its foot, and on top a hedge with flowers and bunting between two trees.
  const flag = kit.keep(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.3, 0), new T.Vector2(0.3, 0), new T.Vector2(0, -0.62)]), { depth: 0.04, bevelEnabled: false }));
  const grass = kit.mat('#8fd05a', { rough: 0.9, coat: 0, sheen: '#efffb8' }), petals = ['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'];
  let lunch: T.Group | null = null;
  const scenery = (tall: boolean) => {
    const set = new T.Group(), rise = meadow(tall), high = (x: number, z: number) => rise(x, z) - DEEP, out = new T.Group(), TOP = tall ? -8.6 : -7;
    // The ground, finer where the picnic is.
    const land = kit.keep(new T.PlaneGeometry(1, 1, 60, 90)), p = land.attributes.position, wide = (v: number) => v * (14 + Math.abs(v) * 180);
    for (let i = 0; i < p.count; i++) { const x = wide(p.getX(i)), z = -8 - p.getY(i) * 36; p.setXYZ(i, x, high(x, z), z); }
    land.computeVertexNormals(); const ground = mesh(land, grass); ground.castShadow = false; out.add(ground);
    set.add(mesh(kit.sph, kit.mat('#6fc07a', { rough: 1, coat: 0 }), -20, FLOOR - 2, -34, [28, 10, 12]), mesh(kit.sph, kit.mat('#7ccf8a', { rough: 1, coat: 0 }), 18, FLOOR - 2.5, -36, [32, 11, 12]), mesh(kit.sph, kit.mat('#9fb8ee', { rough: 1, coat: 0 }), 0, FLOOR - 3, -52, [70, 13, 10]));
    const cloth = new T.Group(), red = kit.mat('#ff7a86', { rough: 0.9, coat: 0 }), pale = kit.mat('#fff6ee', { rough: 0.9, coat: 0 }), pink = kit.mat('#ffc0c4', { rough: 0.9, coat: 0 }), tile = kit.box(1.02, 0.05, 1.02, 0.02), far = tall ? 3 : 5;
    for (let i = -far; i <= far; i++) for (let j = -1; j <= 2; j++) cloth.add(mesh(tile, (i + 9) % 2 && (j + 9) % 2 ? red : (i + 9) % 2 || (j + 9) % 2 ? pink : pale, i, FLOOR - 0.14 - DEEP, j + 0.15));
    cloth.children.forEach((c) => { c.castShadow = false; }); set.add(cloth);
    const leaf = kit.mat('#4fae5a', { rough: 0.85, coat: 0, sheen: '#dcffb0' });
    for (let i = -14; i <= 14; i++) { const x = i * 1.35, z = TOP - 0.4, y = high(x, z); set.add(mesh(kit.sph, leaf, x, y + 0.3, z, [1, kit.rr(0.8, 1.1), 0.8])); if (i % 2) set.add(mesh(kit.ball, kit.mat(COLOURS[(i + 14) % 7]), x + kit.rr(-0.4, 0.4), y + kit.rr(0.5, 1), z + 0.76, 0.15), mesh(kit.ball, kit.mat('#ffffff'), x + kit.rr(-0.5, 0.5), y + kit.rr(0.3, 0.9), z + 0.78, 0.11)); }
    for (const [x, z, s, c] of [[tall ? -5.2 : -9.4, -1.4, 2.2, '#5fbf62'], [tall ? 5.3 : 9.5, -1.6, 2.2, '#ffa8c0'], [-14.5, -2.5, 2.6, '#ffc1d3'], [14.8, -3, 2.7, '#5fbf62'], [-20, -4, 3, '#7ccf4a'], [20.5, -4, 3, '#ff9fbd'], [2.4, -6, 1.8, '#7ccf4a']] as const) set.add(at(kit.tree(c, s), x, high(x, TOP + z) - 0.25, TOP + z, x));
    if (!tall) {
      // A basket, apples, a jug, between those at the front. With only two there is no room for it.
      const straw = kit.mat('#d99a55', { rough: 0.8 }), basket = group(mesh(kit.cyl(0.62, 0.5, 0.62, 20), straw, 0, 0.3, 0), mesh(kit.ring(0.6, 0.07), kit.mat('#b87a3c'), 0, 0.6, 0), mesh(kit.ring(0.55, 0.055, Math.PI), kit.mat('#b87a3c'), 0, 0.6, 0));
      basket.children[1].rotation.x = Math.PI / 2; for (const [x, z, c] of [[-0.2, 0.1, '#ff5f6d'], [0.22, 0.05, '#8fd04a'], [0, -0.2, '#ff5f6d']] as const) basket.add(mesh(kit.sph, kit.toy(c), x, 0.68, z, 0.24));
      const food = new T.Group(); food.add(at(basket, -2.1, FLOOR - 0.1 - DEEP, -0.7, 0.4), mesh(kit.sph, kit.toy('#ff5f6d'), 2.5, FLOOR + 0.1 - DEEP, -0.4, 0.22), mesh(kit.sph, kit.toy('#ffa62b'), 2.1, FLOOR + 0.1 - DEEP, 0.1, 0.22), mesh(kit.cyl(0.24, 0.3, 0.7, 20), kit.toy('#7fd3ff'), 1.9, FLOOR + 0.24 - DEEP, -0.8), mesh(kit.cyl(0.18, 0.15, 0.3, 16), kit.toy('#ffd23e'), 2.35, FLOOR + 0.04 - DEEP, -1)); lunch = kit.bake(food); out.add(lunch);
    }
    for (let i = 0; i < 46; i++) { const x = kit.rr(-14, 14), z = Math.abs(x) > 5.8 ? kit.rr(TOP, 3) : i % 3 ? kit.rr(TOP, -1.6) : kit.rr(3.2, 8); set.add(at(kit.flower(petals[i % 4], kit.rr(1, 1.5)), x, high(x, z) - 0.04, z)); }
    const Y = stage.point(0.5, tall ? 0.03 : 0.05, { z: TOP }).y, sag = (x: number) => Y - Math.cos((x / 8) * 1.2) * 0.5;
    for (let i = -18; i <= 18; i++) { const x = i * 0.86, f = mesh(flag, kit.mat(COLOURS[(i + 21) % 7], { rough: 0.8 }), x, sag(x), TOP); f.rotation.z = Math.sin((x / 8) * 1.2) * 0.08; set.add(f); const s = mesh(kit.cap(0.02, 0.86, 6), kit.mat('#ffffff'), x + 0.43, (sag(x) + sag(x + 0.86)) / 2, TOP); s.rotation.z = Math.PI / 2 + Math.atan2(sag(x + 0.86) - sag(x), 0.86); set.add(s); }
    out.add(kit.bake(set), kit.grass(kit.fine ? 4200 : 1500, () => { let x = 0, z = 0; do { x = kit.rr(-14, 14); z = kit.rr(TOP - 0.5, 8); } while (Math.abs(x) < far + 0.7 && z > -1.5 && z < 2.9); return [x, high(x, z) - 0.04, z]; }, '#9bdc62'));
    scene.add(out); return out;
  };
  const places: Record<string, T.Group> = {};
  const stand = () => { const k = String(stage.tall); places[k] ??= scenery(stage.tall); for (const id in places) places[id].visible = id === k; };
  // A cushion each, and up the hill a grassy step of their own.
  const steps = Array.from({ length: 8 }, (_, i) => { const c = mesh(kit.cyl(0.47, 0.49, 0.2, 40), kit.mat(COLOURS[i % COLOURS.length], { rough: 0.85, coat: 0 }), 0, -0.1, -0.06), g = group(c, mesh(kit.sph, grass, 0, -0.84, -0.32, [1, 0.75, 0.74])); g.visible = false; scene.add(g); return g; });
  const white = kit.cloudMat('#fff4ee', 0.25), clouds = new T.Group();
  for (const [x, y, z, w] of [[-7, 4.9, -36, 2.4], [8.5, 5.6, -38, 2.8], [-10, 14, -34, 4], [8, 15, -38, 5], [21, 9, -36, 4], [-24, 13, -42, 5], [0, 18, -46, 5]] as const) clouds.add(at(kit.cloud(white, w, 8), x, y, z));
  scene.add(clouds);

  const cream = kit.mat('#fff0b8', { rough: 0.75, coat: 0.3, sheen: '#ffffff' }), butter = kit.toy('#ffcf3e'), everyone = () => (api.people().length < 2 ? FRIENDS : api.people());
  const lookOf = (id: string) => LOOKS[everyone().findIndex((p) => p.id === id) % LOOKS.length] ?? LOOKS[0];
  const guest = (p: Person): Guest => {
    const [body, belly, ears] = lookOf(p.id), pal = kit.pal({ body, belly, ears }), mash = new T.Group();
    for (const [x, y, z, r] of [[0, 1.2, 0.02, 0.32], [-0.22, 1.14, 0.12, 0.2], [0.24, 1.13, 0.08, 0.2], [0.06, 1.42, 0, 0.19], [-0.3, 0.98, 0.22, 0.1], [0.33, 0.94, 0.2, 0.09]]) mash.add(mesh(kit.ball, cream, x, y, z, [r, r * 0.72, r]));
    mash.add(mesh(kit.box(0.16, 0.08, 0.16, 0.025), butter, 0.05, 1.56, 0.02));
    const name = kit.words(p.name, 3.6, '#5a3320'), board = group(mesh(kit.box(1.2, 0.36, 0.07, 0.05), kit.mat('#fff3df', { rough: 0.7 })), mesh(kit.box(1.27, 0.43, 0.05, 0.05), kit.mat('#e0a468'), 0, 0, -0.03), name);
    name.scale.setScalar(1.14); name.position.z = 0.05; board.rotation.x = -0.1;
    return { g: group(pal, mash, board), figure: pal, mash, board };
  };

  // The potato, with a face of its own and a curl of steam.
  const skin = kit.mat('#c98a4a', { rough: 0.6, coat: 0.25, sheen: '#ffe3b0' }), body = group(mesh(kit.sph, skin, 0, 0, 0, [0.62, 0.78, 0.56]), mesh(kit.sph, skin, 0.1, 0.3, 0, [0.46, 0.46, 0.44]));
  for (const [x, y, z, r] of [[-0.38, 0.32, 0.36, 0.07], [0.42, -0.24, 0.36, 0.08], [-0.3, -0.42, 0.38, 0.06], [0.34, 0.46, 0.28, 0.05]]) body.add(mesh(kit.ball, kit.mat('#a56b34'), x, y, z, [r, r * 0.7, 0.03]));
  const ink = kit.toy('#2a1a20', { rough: 0.08 }), glint = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.8 });
  for (const s of [-1, 1]) body.add(mesh(kit.sph, ink, s * 0.2, 0.12, 0.52, [0.085, 0.115, 0.05]), mesh(kit.ball, glint, s * 0.2 + 0.03, 0.165, 0.565, 0.03), mesh(kit.ball, kit.mat('#ff6a5a', { opacity: 0.7 }), s * 0.36, -0.06, 0.45, [0.1, 0.06, 0.04]));
  const mouth = mesh(kit.ball, kit.mat('#7a2a30'), 0, -0.1, 0.545, [0.09, 0.11, 0.03]); body.add(mouth);
  return {
    cam: PICNIC.cam, seat: seatAt, stand, guest, hands: () => [0, 0.67, 0.8], potato: kit.bake(body), size: 0.39, steam: [0.55, 1], cream, puff: '#fff6dc', lively: true,
    board: (o, w) => o.position.set(0, PICNIC.board.top - (PICNIC.board.h * w) / 2, PICNIC.board.on),
    placed: (goals) => {
      if (lunch) lunch.visible = goals.length !== 2;
      steps.forEach((o, i) => { const q = goals[i]; o.visible = !!q; if (q) { o.position.copy(q.p); o.scale.setScalar(q.s); o.children[1].visible = q.p.z < -1.5; } });
    },
    tick: (now, calm) => { clouds.position.x = calm ? 0 : Math.sin(now * 0.03) * 2; },
  };
}

export function potatoWorld(stage: Stage): World {
  const { scene, kit, api } = stage, set = kit.look === 'adult' ? cafe(stage) : hillside(stage), { cream } = set;
  const stand = () => { stage.see(set.cam(stage.tall)); set.stand(); };
  stand();
  // Whoever is there, each with their name.
  type Seat = Guest & { id: string; now: Pose; from: Pose; to: Pose; q: number; gone: boolean };
  const sitting = new Map<string, Seat>(), spare = new Map<string, Seat>();
  const makeSeat = (p: Person): Seat => {
    const o = set.guest(p), pose = (): Pose => ({ p: new T.Vector3(), s: 1, r: 0, w: 1 }); o.board.visible = !!p.name; o.mash.visible = false; scene.add(o.g);
    return { ...o, id: p.id, now: pose(), from: pose(), to: pose(), q: 1, gone: false };
  };
  // The potato, with a curl of steam.
  const glow = kit.keep(new T.SpriteMaterial({ map: mistOf(kit, 1).map, transparent: true, depthWrite: false, opacity: 0, blending: T.AdditiveBlending })), halo = new T.Sprite(glow); halo.scale.setScalar(3.4); halo.position.z = -0.4;
  const potato = new T.Group(), hot = set.potato, mist = set.lively ? null : mistOf(kit, set.steam[0]), steam = Array.from({ length: 6 }, (): T.Object3D => { if (mist) return new T.Sprite(mist); const o = mesh(kit.ball, kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.4, opacity: set.steam[0] }), 0, 0, 0, 0.1); o.castShadow = false; return o; });
  potato.add(halo, hot, ...steam); potato.scale.setScalar(0.86); scene.add(potato);
  const lumps = Array.from({ length: 22 }, (_, i) => { const o = mesh(kit.ball, cream, 0, 0, 0, kit.rr(0.12, 0.34)); o.visible = false; o.userData.v = [kit.rr(-5, 5), kit.rr(3, 8.5), kit.rr(-3, 3), i]; scene.add(o); return o; });
  const puff = kit.cloud(kit.cloudMat(set.puff, 0.4), 1.6, 9); puff.visible = false; scene.add(puff);

  let index = 0, now = 0, over = false, done = 9, to: string | null = null, n = 0, holding = '', who = '', fly = 9, was = new T.Vector3(), ticked = 0, start = 0, beat = 9, caught = true, warm = 0, boom = false;
  // One screen for everyone: the potato goes round friends with no names, and any press passes it on.
  const alone = () => api.people().length < 2, everyone = () => (alone() ? FRIENDS : api.people());
  const hit: Hit = { id: 'potato', label: 'Pass the potato', x: 0.5, y: 0.6, w: 0.3, h: 0.5, key: ' ' };
  const hands = (s: Seat) => new T.Vector3(...set.hands(s.now.w)).multiplyScalar(s.now.s).applyEuler(new T.Euler(0, s.now.r, 0)).add(s.g.position);
  const put = (s: Seat, a: Pose) => { s.now = a; s.g.position.copy(a.p); s.g.scale.setScalar(a.s); s.figure.rotation.y = s.mash.rotation.y = a.r; s.board.scale.setScalar(a.w); set.board(s.board, a.w); };
  /** Everyone moves up one: whoever has the potato comes to the middle. */
  const seat = (jump: boolean) => {
    const all = everyone(), next = holder(all, api.seed, index, to), list = seats(all, api.seed, next), spots = picnic(list.length, stage.tall);
    const goals = spots.map((q): Pose => { const { at: [x, y, z], size, wide } = set.seat(q, stage.tall); return { p: new T.Vector3(x, y, z), s: size, r: -x * 0.09, w: wide }; });
    for (const { p, place } of list) {
      let s = sitting.get(p.id); const goal = goals[place];
      if (!s) { s = spare.get(p.id) ?? makeSeat(p); spare.delete(p.id); s.g.visible = true; sitting.set(p.id, s); put(s, { ...goal, s: goal.s * 0.1 }); }
      if (jump) put(s, goal);
      if (!s.to.p.equals(goal.p) || s.to.s !== goal.s || s.gone) { s.from = { ...s.now, p: s.g.position.clone() }; s.to = goal; s.q = jump ? 1 : 0; s.gone = false; }
      s.figure.arms(place === 0 ? 'hold' : 'down');
    }
    for (const [id, s] of sitting) if (!list.some((x) => x.p.id === id) && !s.gone) { s.from = { ...s.now, p: s.g.position.clone() }; s.to = { ...s.from, s: 0.02 }; s.q = 0; s.gone = true; s.figure.arms('down'); }
    set.placed(goals);
    const { body, name } = seatBoxes(spots[0], stage.tall), mid = (body.l + body.r) / 2; Object.assign(hit, { x: mid, y: (body.t + name.b) / 2, w: body.r - body.l, h: name.b - body.t });
    if (next !== holding) { was = potato.position.clone(); fly = jump ? 9 : 0; holding = next; }
  };
  const say = () => {
    const mine = alone() || holding === api.me;
    api.hits(over || !mine ? [] : [hit]);
  };
  const names = () => everyone().map((p) => p.id + p.name).join('|');
  const bang = (fresh: boolean) => {
    over = true; done = fresh ? (api.calm ? 0 : -HUSH) : 2; api.hits([]); if (!fresh || api.calm) burst(fresh); else boom = true;
  };
  const burst = (fresh: boolean) => {
    boom = false; potato.visible = false; if (fresh) api.sound('splat');
    for (const s of sitting.values()) { s.mash.visible = !s.gone; s.figure.arms('up'); }
    if (fresh) lumps.forEach((l) => { l.position.copy(potato.position); });
  };
  const load = (i: number, from: number, m: MiniMark) => {
    index = i; start = from; ticked = heatAt(api.seed, i, Math.max(0, now - from)).tick; boom = false; over = !!(m.r || m.x); n = m.p ?? 0; to = null; done = 9;
    for (const s of sitting.values()) s.mash.visible = false;
    potato.visible = true; puff.visible = false; lumps.forEach((l) => { l.visible = false; });
    who = names(); seat(sitting.size === 0); say(); if (over) bang(false);
  };
  return {
    shape: () => { stand(); seat(true); say(); const h = sitting.get(holding); if (h) potato.position.copy(hands(h)); },
    load,
    steer: (m: MiniSteer | null) => {
      const next = passedTo(m), k = Number((m?.v as Passed | undefined)?.n) || 0;
      if (next === null || over || (next === to && k <= n)) return;
      to = next; n = Math.max(n, k); api.sound('throw'); caught = false; seat(false); say();
    },
    change: (m, before) => {
      n = Math.max(n, m.p ?? 0);
      if ((m.r || m.x) && !(before.r || before.x)) { bang(true); api.say(`The potato went off after ${n === 1 ? '1 pass' : `${n} passes`}.`); }
    },
    press: () => {
      // It has to land before it can be passed on.
      if (over || fly < 0.7 || !(alone() || holding === api.me)) return;
      const next = nextHolder(everyone(), api.seed, holding), k = n + 1;
      api.steer({ to: next, n: k } satisfies Passed); api.placed(k);
    },
    tick: (dt, g) => {
      now = g; const calm = api.calm, list = names();
      if (!over && list !== who) { who = list; for (const [id, s] of sitting) if (!everyone().some((p) => p.id === id)) s.gone = false; seat(false); say(); }
      // How hot it is comes and goes, and is no sign of the end (heatAt).
      const { heat, tick } = heatAt(api.seed, index, Math.max(0, now - start)); if (!over && tick !== ticked) { ticked = tick; api.sound('tock'); beat = 0; } beat += dt; warm += (heat / 2 - warm) * Math.min(1, dt * 3);
      fly += dt / (calm ? 0.25 : THROW); if (fly >= 1 && !caught) { caught = true; api.sound('catch'); }
      if (boom && done + dt >= 0) burst(true);
      for (const [id, s] of sitting) {
        s.q = Math.min(1, s.q + dt / (calm ? 0.3 : 0.55)); const k = ease(s.q), hop = calm || s.q >= 1 ? 0 : Math.sin(k * Math.PI) * (set.lively ? 0.45 : 0.12);
        const mix = (a: number, b: number) => a + (b - a) * k; put(s, { p: s.from.p.clone().lerp(s.to.p, k), s: mix(s.from.s, s.to.s), r: mix(s.from.r, s.to.r), w: mix(s.from.w, s.to.w) }); s.g.position.y += hop;
        if (s.gone && s.q >= 1) { sitting.delete(id); spare.set(id, s); s.g.visible = false; continue; }
        const i = id.length + id.charCodeAt(id.length - 1), b = calm || !set.lively ? 0 : Math.abs(Math.sin(now * (over ? 6 : 2.4) + i)) * (over ? 0.12 : 0.05);
        s.figure.position.y = b; s.mash.position.y = b; const d = potato.position.x - s.g.position.x;
        s.figure.look(over ? 0 : Math.max(-1, Math.min(1, d)), over ? 1 : 0.2); s.figure.blink((over && done < 0.7) || (!calm && (now + i * 0.7) % 4.3 > 4.18) ? 0.1 : 1);
      }
      const h = sitting.get(holding);
      if (h && !over) {
        const goal = hands(h), k = ease(fly), up = fly < 1 ? Math.sin(k * Math.PI) * (calm ? 0.4 : 2.1) : 0;
        potato.position.lerpVectors(was, goal, k); potato.position.y += up + (calm || fly < 1 ? 0 : Math.abs(Math.sin(now * 5.2)) * (set.lively ? 0.1 : 0.04));
        potato.scale.setScalar(set.size * h.g.scale.x * (1 + (calm ? 0 : 0.1 * Math.max(0, 1 - beat / 0.22)))); glow.color.setRGB(1, 0.35, 0.1); glow.opacity = warm * 0.5; potato.rotation.z = calm || !set.lively ? 0 : fly < 1 ? k * 6.283 : Math.sin(now * 5.2) * 0.12;
        steam.forEach((o, i) => { const q = (now * 0.7 + i / steam.length) % 1; o.visible = i < 2 + warm * 4.2; const side = i % 2 ? 1 : -1; o.position.set(side * (0.5 + q * 0.75) + Math.sin(i * 2.4 + q * 6) * 0.1, 0.35 + q * 1.35, 0.1); o.scale.setScalar((0.05 + q * 0.11 * (1 - q) * 4) * set.steam[1]); });
      }
      if (over && done < 0) { done += dt; if (!calm) potato.scale.setScalar(potato.scale.x * (1 + dt * 1.4)); }
      else if (over) {
        done += dt; const k = Math.min(1, done / 0.8);
        puff.visible = done < 0.8; puff.position.copy(potato.position); puff.scale.setScalar(0.5 + k * 1.6 * (calm ? 0.5 : 1)); if (done > 0.45) puff.scale.multiplyScalar(Math.max(0.01, 1 - (done - 0.45) / 0.35));
        lumps.forEach((l) => { const [a, b, c] = l.userData.v as number[]; l.visible = !calm && done < 1.4; l.position.set(potato.position.x + a * done, potato.position.y + b * done - 6.5 * done * done, potato.position.z + c * done); });
      }
      set.tick(now, calm);
    },
  };
}
export const potatoLook = { glow: [0.18, 0.5, 0.93] as V3, around: 0.22 };
