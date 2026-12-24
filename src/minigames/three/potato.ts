import * as T from 'three';
import type { MiniMark, MiniSteer } from '../rules';
import { FRIENDS, holder, nextHolder, passedTo, seats, type Passed, type Person } from '../soundRules';
import type { Hit, World } from '../world';
import { at, COLOURS, ease, group, mesh, type Pal, type V3, type Words } from './kit';
import type { Stage } from './stage';

// Hot potato: whoever has the potato says something that fits, then passes it on, before it goes off. Everyone in the
// copy sits round the same picnic, and the one with the potato is always in the middle. Nothing here listens to anyone
// or checks what they say. When it goes off everybody gets mash on their head, and nobody has lost.

const FLOOR = -3.1;
const PLACES: Record<string, { at: V3; size: number; turn: number }> = {
  '-2': { at: [-2.55, FLOOR + 0.42, -3.3], size: 1.75, turn: 0.35 }, '-1': { at: [-3.95, FLOOR + 0.1, -0.1], size: 1.95, turn: 0.55 },
  0: { at: [0, FLOOR + 0.12, 1.3], size: 2.35, turn: 0 }, 1: { at: [3.95, FLOOR + 0.1, -0.1], size: 1.95, turn: -0.55 }, 2: { at: [2.55, FLOOR + 0.42, -3.3], size: 1.75, turn: -0.35 },
};
const LOOKS = [['#ff8a4c', '#fff0dc', 'cat'], ['#8a6be0', '#e3d8ff', 'bear'], ['#ffc2d2', '#ffffff', 'bunny'], ['#3fbf8f', '#dff8e8', 'horn'], ['#4aa8f0', '#dff1ff', 'cat'], ['#ffc83d', '#fff4cf', 'bear'], ['#ff7f8f', '#ffe6e6', 'horn'], ['#b8a0f5', '#f2ecff', 'bunny']] as const;

export function potatoWorld(stage: Stage): World {
  const { scene, kit, api } = stage;
  scene.add(kit.sky('#ff8fb0', '#ffd9b8', '#fff0c8', { dir: [0.45, 0.28, -0.85], color: '#fff0c0', power: 0.7 }));
  scene.fog = new T.Fog('#ffdcc0', 26, 95);
  stage.light('#ffeed6', 3, [-5, 11, 9], '#ffe0e6', '#9fae6a', 1.2, 13);
  stage.aim(new T.Vector3(0, 0, 0), [0, 0.24, 1], 13.85);

  // A picnic on a hill: a checked cloth, a hedge with flowers, bunting between two trees.
  const set = new T.Group(), grass = kit.mat('#8fd05a', { rough: 0.9, coat: 0, sheen: '#efffb8' });
  set.add(mesh(kit.sph, grass, 0, FLOOR - 9.75, -0.5, [46, 9.6, 24]), mesh(kit.sph, kit.mat('#6fc07a', { rough: 1, coat: 0 }), -20, FLOOR - 5, -30, [28, 9.5, 12]), mesh(kit.sph, kit.mat('#7ccf8a', { rough: 1, coat: 0 }), 18, FLOOR - 5.5, -32, [32, 10.5, 12]), mesh(kit.sph, kit.mat('#9fb8ee', { rough: 1, coat: 0 }), 0, FLOOR - 6, -48, [70, 12, 10]));
  const cloth = new T.Group(), red = kit.mat('#ff7a86', { rough: 0.9, coat: 0 }), pale = kit.mat('#fff6ee', { rough: 0.9, coat: 0 }), pink = kit.mat('#ffc0c4', { rough: 0.9, coat: 0 }), tile = kit.box(1.02, 0.05, 1.02, 0.02);
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 2; j++) cloth.add(mesh(tile, (i + 9) % 2 && (j + 9) % 2 ? red : (i + 9) % 2 || (j + 9) % 2 ? pink : pale, i, FLOOR - 0.1, j - 0.1));
  cloth.children.forEach((c) => { c.castShadow = false; }); set.add(cloth);
  const leaf = kit.mat('#4fae5a', { rough: 0.85, coat: 0, sheen: '#dcffb0' });
  for (let i = -14; i <= 14; i++) { const x = i * 1.35, z = -5.6 - Math.abs(i) * 0.06; set.add(mesh(kit.sph, leaf, x, FLOOR + 0.35, z, [1, kit.rr(0.9, 1.25), 0.8])); if (i % 2) set.add(mesh(kit.ball, kit.mat(COLOURS[(i + 14) % 7]), x + kit.rr(-0.4, 0.4), FLOOR + kit.rr(0.6, 1.2), z + 0.76, 0.15), mesh(kit.ball, kit.mat('#ffffff'), x + kit.rr(-0.5, 0.5), FLOOR + kit.rr(0.3, 1), z + 0.78, 0.11)); }
  for (const [x, z, s, c] of [[-7.3, -4.4, 2.3, '#5fbf62'], [7.4, -4.6, 2.3, '#ffa8c0'], [-12.5, -6.5, 2.6, '#ffc1d3'], [12.8, -7, 2.7, '#5fbf62'], [-18, -9, 3, '#7ccf4a'], [18.5, -9, 3, '#ff9fbd'], [2.4, -14, 2, '#7ccf4a']] as const) set.add(at(kit.tree(c, s), x, FLOOR - 0.35, z, x));
  // A basket, apples, a jug.
  const straw = kit.mat('#d99a55', { rough: 0.8 }), basket = group(mesh(kit.cyl(0.62, 0.5, 0.62, 20), straw, 0, 0.3, 0), mesh(kit.ring(0.6, 0.07), kit.mat('#b87a3c'), 0, 0.6, 0), mesh(kit.ring(0.55, 0.055, Math.PI), kit.mat('#b87a3c'), 0, 0.6, 0));
  basket.children[1].rotation.x = Math.PI / 2; for (const [x, z, c] of [[-0.2, 0.1, '#ff5f6d'], [0.22, 0.05, '#8fd04a'], [0, -0.2, '#ff5f6d']] as const) basket.add(mesh(kit.sph, kit.toy(c), x, 0.68, z, 0.24));
  set.add(at(basket, -0.75, FLOOR - 0.08, -3, 0.4), mesh(kit.sph, kit.toy('#ff5f6d'), 1.25, FLOOR + 0.12, -1.6, 0.22), mesh(kit.sph, kit.toy('#ffa62b'), 1.72, FLOOR + 0.12, -1.35, 0.22), mesh(kit.cyl(0.24, 0.3, 0.7, 20), kit.toy('#7fd3ff'), 0.45, FLOOR + 0.28, -2.2), mesh(kit.cyl(0.18, 0.15, 0.3, 16), kit.toy('#ffd23e'), 0.98, FLOOR + 0.08, -2.35));
  for (let i = 0; i < 18; i++) { const x = kit.rr(-14, 14); set.add(at(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'][i % 4], kit.rr(1, 1.5)), x, FLOOR - 0.15 - x * x * 0.011, Math.abs(x) > 5.4 ? kit.rr(-3, 2) : kit.rr(-4.6, -4))); }
  // A tall phone sees the grass in front too.
  const front = (x: number, z: number) => FLOOR - 9.75 + 9.6 * Math.sqrt(Math.max(0, 1 - (x / 46) ** 2 - ((z + 0.5) / 24) ** 2));
  for (let i = 0; i < 22; i++) { const x = kit.rr(-6, 6), z = kit.rr(4, 8.5); set.add(at(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'][i % 4], kit.rr(1, 1.4)), x, front(x, z) - 0.04, z)); }
  scene.add(kit.grass(kit.fine ? 900 : 420, () => { const x = kit.rr(-7, 7), z = kit.rr(3.4, 9); return [x, front(x, z) - 0.05, z]; }, '#9bdc62'));
  const flag = kit.keep(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.3, 0), new T.Vector2(0.3, 0), new T.Vector2(0, -0.62)]), { depth: 0.04, bevelEnabled: false }));
  const sag = (x: number) => 3.75 - Math.cos((x / 8) * 1.2) * 0.9;
  for (let i = -12; i <= 12; i++) { const x = i * 0.86, f = mesh(flag, kit.mat(COLOURS[(i + 14) % 7], { rough: 0.8 }), x, sag(x) + 1.05, -4); f.rotation.z = Math.sin(x / 8 * 1.2) * 0.13; set.add(f); const s = mesh(kit.cap(0.02, 0.86, 6), kit.mat('#ffffff'), x + 0.43, (sag(x) + sag(x + 0.86)) / 2 + 1.05, -4); s.rotation.z = Math.PI / 2 + Math.atan2(sag(x + 0.86) - sag(x), 0.86); set.add(s); }
  scene.add(kit.bake(set));
  scene.add(kit.grass(kit.fine ? 2600 : 900, () => { let x = 0, z = 0; do { x = kit.rr(-14, 14); z = kit.rr(-4.8, 3.4); } while (Math.abs(x) < 4.6 && z > -3.7 && z < 2.7); return [x, FLOOR - 0.17 - x * x * 0.011, z]; }, '#9bdc62'));
  const white = kit.cloudMat('#fff4ee', 0.25), clouds = new T.Group();
  for (const [x, y, z, w] of [[-7, 4.9, -36, 2.4], [8.5, 5.6, -38, 2.8], [-10, 14, -34, 4], [8, 15, -38, 5], [21, 9, -36, 4], [-24, 13, -42, 5], [0, 18, -46, 5]] as const) clouds.add(at(kit.cloud(white, w, 8), x, y, z));
  scene.add(clouds);

  // Whoever is there: up to five at a time, each with a name on a little sign.
  type Seat = { id: string; g: T.Group; pal: Pal; mash: T.Group; name: Words; board: T.Group; from: { p: T.Vector3; s: number; r: number }; to: { p: T.Vector3; s: number; r: number }; q: number; gone: boolean };
  const sitting = new Map<string, Seat>(), spare = new Map<string, Seat>(), cream = kit.mat('#fff0b8', { rough: 0.75, coat: 0.3, sheen: '#ffffff' }), butter = kit.toy('#ffcf3e');
  const lookOf = (id: string) => LOOKS[everyone().findIndex((p) => p.id === id) % LOOKS.length] ?? LOOKS[0];
  const makeSeat = (p: Person): Seat => {
    const [body, belly, ears] = lookOf(p.id), pal = kit.pal({ body, belly, ears }), mash = new T.Group();
    for (const [x, y, z, r] of [[0, 1.2, 0.02, 0.32], [-0.22, 1.14, 0.12, 0.2], [0.24, 1.13, 0.08, 0.2], [0.06, 1.42, 0, 0.19], [-0.3, 0.98, 0.22, 0.1], [0.33, 0.94, 0.2, 0.09]]) mash.add(mesh(kit.ball, cream, x, y, z, [r, r * 0.72, r]));
    mash.add(mesh(kit.box(0.16, 0.08, 0.16, 0.025), butter, 0.05, 1.56, 0.02)); mash.visible = false;
    const name = kit.words(p.name, 3.6, '#5a3320'), board = group(mesh(kit.box(1.2, 0.36, 0.07, 0.05), kit.mat('#fff3df', { rough: 0.7 })), mesh(kit.box(1.27, 0.43, 0.05, 0.05), kit.mat('#e0a468'), 0, 0, -0.03), name);
    name.scale.setScalar(1.14); name.position.z = 0.05; board.position.set(0, 0.1, 0.62); board.rotation.x = -0.2; board.visible = !!p.name;
    const g = group(pal, mash, board); scene.add(g);
    return { id: p.id, g, pal, mash, name, board, from: { p: new T.Vector3(), s: 1, r: 0 }, to: { p: new T.Vector3(), s: 1, r: 0 }, q: 1, gone: false };
  };

  // The potato, with a face of its own and a curl of steam.
  const skin = kit.mat('#c98a4a', { rough: 0.6, coat: 0.25, sheen: '#ffe3b0' }), potato = new T.Group(), body = group(mesh(kit.sph, skin, 0, 0, 0, [0.62, 0.78, 0.56]), mesh(kit.sph, skin, 0.1, 0.3, 0, [0.46, 0.46, 0.44]));
  for (const [x, y, z, r] of [[-0.38, 0.32, 0.36, 0.07], [0.42, -0.24, 0.36, 0.08], [-0.3, -0.42, 0.38, 0.06], [0.34, 0.46, 0.28, 0.05]]) body.add(mesh(kit.ball, kit.mat('#a56b34'), x, y, z, [r, r * 0.7, 0.03]));
  const ink = kit.toy('#2a1a20', { rough: 0.08 }), glint = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.8 });
  for (const s of [-1, 1]) body.add(mesh(kit.sph, ink, s * 0.2, 0.12, 0.52, [0.085, 0.115, 0.05]), mesh(kit.ball, glint, s * 0.2 + 0.03, 0.165, 0.565, 0.03), mesh(kit.ball, kit.mat('#ff6a5a', { opacity: 0.7 }), s * 0.36, -0.06, 0.45, [0.1, 0.06, 0.04]));
  const mouth = mesh(kit.ball, kit.mat('#7a2a30'), 0, -0.1, 0.545, [0.09, 0.11, 0.03]); body.add(mouth);
  const hot = kit.bake(body), steam = Array.from({ length: 6 }, () => { const o = mesh(kit.ball, kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.4, opacity: 0.55 }), 0, 0, 0, 0.1); o.castShadow = false; return o; });
  potato.add(hot, ...steam); potato.scale.setScalar(0.86); scene.add(potato);
  const lumps = Array.from({ length: 22 }, (_, i) => { const o = mesh(kit.ball, cream, 0, 0, 0, kit.rr(0.12, 0.34)); o.visible = false; o.userData.v = [kit.rr(-5, 5), kit.rr(3, 8.5), kit.rr(-3, 3), i]; scene.add(o); return o; });
  const puff = kit.cloud(kit.cloudMat('#fff6dc', 0.4), 1.6, 9); puff.visible = false; scene.add(puff);
  const total = kit.sign({ w: 4.6, h: 1.1, wood: '#fff3df', edge: '#e0a468', ink: '#5a3320' }); total.position.set(0, 2.75, 0.5); total.visible = false; scene.add(total);

  let index = 0, now = 0, over = false, done = 9, to: string | null = null, n = 0, holding = '', who = '', fly = 9, was = new T.Vector3(), second = 0;
  // One screen for everyone: the potato goes round friends with no names, and any press passes it on.
  const alone = () => api.people().length < 2, everyone = () => (alone() ? FRIENDS : api.people());
  const hit: Hit = { id: 'potato', label: 'Pass the potato', x: 0.5, y: 0.66, w: 0.4, h: 0.58, key: ' ' };
  const hands = (s: Seat) => new T.Vector3(0, 0.67, 0.8).multiplyScalar(s.g.scale.x).applyEuler(new T.Euler(0, s.g.rotation.y, 0)).add(s.g.position);
  const pose = (place: number) => { const q = PLACES[place]; return { p: new T.Vector3(...q.at), s: q.size, r: q.turn }; };
  /** Everyone moves up one: whoever has the potato comes to the middle. */
  const seat = (jump: boolean) => {
    const all = everyone(), next = holder(all, api.seed, index, to), list = seats(all, api.seed, next);
    for (const { p, place } of list) {
      let s = sitting.get(p.id); const goal = pose(place);
      if (!s) { s = spare.get(p.id) ?? makeSeat(p); spare.delete(p.id); s.g.visible = true; sitting.set(p.id, s); const x = pose(Math.sign(place) * 2 || 2); s.g.position.copy(x.p).add(new T.Vector3(Math.sign(place || 1) * 3, 0, -1)); s.g.scale.setScalar(x.s); s.g.rotation.y = x.r; }
      if (jump) { s.g.position.copy(goal.p); s.g.scale.setScalar(goal.s); s.g.rotation.y = goal.r; }
      if (!s.to.p.equals(goal.p) || s.gone) { s.from = { p: s.g.position.clone(), s: s.g.scale.x, r: s.g.rotation.y }; s.to = goal; s.q = jump ? 1 : 0; s.gone = false; }
      s.pal.arms(place === 0 ? 'hold' : 'down');
    }
    for (const [id, s] of sitting) if (!list.some((x) => x.p.id === id) && !s.gone) { const side = Math.sign(s.g.position.x) || -1; s.from = { p: s.g.position.clone(), s: s.g.scale.x, r: s.g.rotation.y }; s.to = { p: new T.Vector3(side * 8, FLOOR + 0.9, -3.4), s: 1.15, r: s.g.rotation.y }; s.q = 0; s.gone = true; s.pal.arms('down'); }
    if (next !== holding) { was = potato.position.clone(); fly = jump ? 9 : 0; holding = next; }
  };
  const say = () => {
    const mine = alone() || holding === api.me;
    api.hits(over || !mine ? [] : [hit]);
  };
  const names = () => everyone().map((p) => p.id + p.name).join('|');
  const bang = (fresh: boolean) => {
    over = true; done = fresh ? 0 : 2; potato.visible = false; api.hits([]);
    for (const s of sitting.values()) { s.mash.visible = !s.gone; s.pal.arms('up'); }
    if (fresh) lumps.forEach((l) => { l.position.copy(potato.position); });
    total.say(n === 1 ? '1 pass' : `${n} passes`);
  };
  const load = (i: number, _from: number, m: MiniMark) => {
    index = i; over = !!(m.r || m.x); n = m.p ?? 0; to = null; done = 9;
    for (const s of sitting.values()) s.mash.visible = false;
    potato.visible = true; total.visible = puff.visible = false; lumps.forEach((l) => { l.visible = false; });
    who = names(); seat(sitting.size === 0); say(); if (over) bang(false);
  };
  return {
    load,
    steer: (m: MiniSteer | null) => {
      const next = passedTo(m), k = Number((m?.v as Passed | undefined)?.n) || 0;
      if (next === null || over || (next === to && k <= n)) return;
      to = next; n = Math.max(n, k); api.sound('hop'); seat(false); say();
    },
    change: (m, before) => {
      n = Math.max(n, m.p ?? 0);
      if ((m.r || m.x) && !(before.r || before.x)) { bang(true); api.sound('splat'); api.say(`The potato went off after ${n === 1 ? '1 pass' : `${n} passes`}.`); }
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
      // The same beat from the start of the round to its end, so it gives nothing away.
      if (!over && Math.floor(now) !== second) { second = Math.floor(now); api.sound('tock'); }
      fly += dt / (calm ? 0.25 : 0.55);
      for (const [id, s] of sitting) {
        s.q = Math.min(1, s.q + dt / (calm ? 0.3 : 0.55)); const k = ease(s.q), hop = calm || s.q >= 1 ? 0 : Math.sin(k * Math.PI) * 0.45;
        s.g.position.lerpVectors(s.from.p, s.to.p, k); s.g.position.y += hop; s.g.scale.setScalar(s.from.s + (s.to.s - s.from.s) * k); s.g.rotation.y = s.from.r + (s.to.r - s.from.r) * k;
        if (s.gone && s.q >= 1) { sitting.delete(id); spare.set(id, s); s.g.visible = false; continue; }
        const i = id.length + id.charCodeAt(id.length - 1), b = calm ? 0 : Math.abs(Math.sin(now * (over ? 6 : 2.4) + i)) * (over ? 0.12 : 0.05);
        s.pal.position.y = b; s.mash.position.y = b; const d = potato.position.x - s.g.position.x;
        s.pal.look(over ? 0 : Math.max(-1, Math.min(1, d)), over ? 1 : 0.2); s.pal.blink((over && done < 0.7) || (!calm && (now + i * 0.7) % 4.3 > 4.18) ? 0.1 : 1);
      }
      const h = sitting.get(holding);
      if (h && !over) {
        const goal = hands(h), k = ease(fly), up = fly < 1 ? Math.sin(k * Math.PI) * (calm ? 0.4 : 2.1) : 0;
        potato.position.lerpVectors(was, goal, k); potato.position.y += up + (calm || fly < 1 ? 0 : Math.abs(Math.sin(now * 5.2)) * 0.1);
        potato.scale.setScalar(0.55 * h.g.scale.x * 0.82); potato.rotation.z = fly < 1 && !calm ? k * 6.283 : calm ? 0 : Math.sin(now * 5.2) * 0.12;
        steam.forEach((o, i) => { const q = (now * 0.7 + i / steam.length) % 1; const side = i % 2 ? 1 : -1; o.position.set(side * (0.5 + q * 0.75) + Math.sin(i * 2.4 + q * 6) * 0.1, 0.35 + q * 1.35, 0.1); o.scale.setScalar(0.05 + q * 0.11 * (1 - q) * 4); });
      }
      if (over) {
        done += dt; const k = Math.min(1, done / 0.8);
        puff.visible = done < 0.8; puff.position.copy(potato.position); puff.scale.setScalar(0.5 + k * 1.6 * (calm ? 0.5 : 1)); if (done > 0.45) puff.scale.multiplyScalar(Math.max(0.01, 1 - (done - 0.45) / 0.35));
        lumps.forEach((l) => { const [a, b, c] = l.userData.v as number[]; l.visible = !calm && done < 1.4; l.position.set(potato.position.x + a * done, potato.position.y + b * done - 6.5 * done * done, potato.position.z + c * done); });
        total.visible = done > 0.35; const p = ease((done - 0.35) / 0.4); total.scale.setScalar(calm ? 1 : Math.max(0.01, p * (1 + Math.sin(p * Math.PI) * 0.12)));
      }
      clouds.position.x = calm ? 0 : Math.sin(now * 0.03) * 2;
    },
  };
}
export const potatoLook = { glow: [0.18, 0.5, 0.93] as V3, around: 0.22 };
