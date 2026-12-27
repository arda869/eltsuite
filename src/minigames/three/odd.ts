import * as T from 'three';
import { shownSet, votesOf } from '../classicRules';
import { playable } from '../model';
import { markOf, rushEnds, seedOf } from '../rules';
import type { World } from '../world';
import { glowing, spot } from './adult';
import { face, grain, herringbone, metal, surfaced, turned, type Face } from './classic';
import { clamp, ease, group, mesh, type Kit, type Pal, type V3 } from './kit';
import type { Stage } from './stage';

// Odd one out. Three to five things stand together and look alike, so nothing but the words tells them apart. The one that
// doesn't belong comes away from the others: it hops to the edge of a toy shelf, or it is lit more than the rest on a gallery wall.

type State = 'idle' | 'wrong' | 'odd' | 'rest';
type Stand = { g: T.Group; face: Face; state: State; /** Seconds since it became that. */ q: number; home: T.Vector3 };
type Now = { n: number; i: number; found: boolean; over: boolean; won: boolean; /** How much of the time is left, 1 to 0. null: no hurry. */ left: number | null; calm: boolean; fresh: boolean };
type Place = { stands: Stand[]; lay: (n: number, i: number) => { p: V3; s: number }[]; /** What can be pressed of each, round its middle. */ half: [number, number]; mid: number; /** How wide a word's place is for its height. */ aspect: number; tick: (dt: number, now: number, s: Now) => void };

/** Two rows: the longer one on top. */
const rows = (n: number, wide: number, narrow: number, top: number, low: number): V3[] => { const a = Math.ceil(n / 2), b = n - a, line = (k: number, y: number): V3[] => Array.from({ length: k }, (_, x) => [(x - (k - 1) / 2) * (k > 2 ? narrow : wide), y, 0]); return [...line(a, top), ...line(b, low)]; };

function shown(stage: Stage, r: Place): World {
  const { api } = stage, all = playable(api.game.items ?? [], 'odd');
  let i = -1, n = 0, seen = '', words = '', from = 0, fresh = true;
  const show = () => {
    const c = api.now(); if (!c || !all[c.i]) return null;
    const k = markOf(c.play, c.i), set = shownSet(all[c.i], c.i, seedOf(c.play)), list = JSON.stringify([c.i, set]);
    if (list !== words) {
      words = list; i = c.i; n = set.length; const places = r.lay(n, i), size = stage.kit.oneSize(set.map((t) => t.w), r.aspect);
      r.stands.forEach((s, x) => { s.g.visible = x < n; if (x >= n) return; s.home.set(...places[x].p); s.g.position.copy(s.home); s.g.scale.setScalar(places[x].s); s.face.set(set[x], undefined, size); s.state = 'idle'; s.q = 9; });
    }
    const found = !!k.p || !!k.r;
    set.forEach((t, x) => {
      const s = r.stands[x], odd = found ? (k.q !== undefined ? k.q === x : t.odd) : c.ended && t.odd, next: State = odd ? 'odd' : found || c.ended ? (k.w?.includes(t.w) ? 'wrong' : 'rest') : k.w?.includes(t.w) ? 'wrong' : 'idle';
      if (next !== s.state) { s.state = next; s.q = fresh ? 9 : 0; }
    });
    const ends = c.ended ? null : rushEnds(c.game, c.play, c.i); from = c.from;
    const votes = c.people.length > 1 && !found && !c.ended ? votesOf(k, c.people) : [], open = !found && !c.ended, sig = JSON.stringify([open, votes, words, r.stands.map((s) => s.state)]);
    if (sig !== seen) {
      seen = sig; const v = new T.Vector3();
      api.hits(!open ? [] : set.flatMap((t, x) => {
        const s = r.stands[x]; if (s.state === 'wrong') return [];
        const k2 = s.g.scale.x, p = (a: number, b: number) => stage.place(v.set(s.home.x + a * r.half[0] * k2, s.home.y + (r.mid + b * r.half[1]) * k2, s.home.z)), a = p(-1, 1), b = p(1, -1);
        return [{ id: 't' + x, label: t.w, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y, key: String(x + 1), body: s.g, votes: votes.filter((y) => y.c === 't:' + x).map((y) => y.name) }];
      }));
    }
    return { n, i, found, over: c.ended, won: !!k.r, left: ends === null ? null : clamp(1 - (c.g - from) / ends, 0, 1), calm: api.calm, fresh } satisfies Now;
  };
  return {
    load: () => { show(); fresh = false; },
    change: (m, before) => {
      show();
      if (m.r && !before.r) { api.sound('word'); api.say('Yes, that is the odd one out.'); } else if (m.x && !before.x) api.sound('lost'); else if (m.p && !before.p) api.sound('coin'); else if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong'); else if (m.v !== before.v) api.sound('tap');
    },
    press: (id) => api.reply('t:' + id.slice(1)),
    tick: (dt, now) => { const s = show(); if (!s) return; r.stands.forEach((x) => { x.q += dt; }); r.tick(dt, now, s); },
  };
}

/** A clock's face whose coloured part shrinks as the time goes. `r` across; it hides itself where there is no hurry. */
function timer(kit: Kit, r: number, colour: string, hurry: string) {
  const disc = kit.keep(new T.CircleGeometry(r, 96, Math.PI / 2, -Math.PI * 2)), m = kit.keep(new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide, toneMapped: false })), o = new T.Mesh(disc, m), a = new T.Color(colour), b = new T.Color(hurry);
  return { o, set: (left: number) => { disc.setDrawRange(Math.round((1 - left) * 96) * 3, Math.round(left * 96) * 3); m.color.copy(left < 0.25 ? b : a); } };
}

/** A toy shelf in a child's room. No two toys on it are alike, so none of them stands out: only the words tell them apart. */
export function toyShelfWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -4.5;
  scene.background = new T.Color('#ffd9c2'); scene.fog = new T.Fog('#ffd9c2', 30, 70);
  stage.light('#fff0d6', 2.6, [-6, 9, 10], '#fff1e6', '#d99a7a', 1.25, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.1, 1], 13.9);
  const wood = surfaced(kit, grain(kit, '#e0a565', '#8a5222', '#ffe2b0'), { rough: 0.5, coat: 0.5 }), wall = new T.Group();
  // The room: a papered wall with soft stripes, boards, a window with the sky in it.
  wall.add(mesh(kit.box(70, 22, 0.3, 0.02), kit.mat('#8fd3d6', { rough: 0.95, coat: 0 }), 0, 4, -3.2));
  for (let x = -30; x <= 30; x += 1.6) wall.add(mesh(kit.box(0.7, 22, 0.04, 0.01), kit.mat('#a3dedd', { rough: 0.95, coat: 0 }), x, 4, -3.03));
  wall.add(mesh(kit.box(70, 0.9, 0.24, 0.08), kit.mat('#fff6e6', { rough: 0.5 }), 0, F + 0.45, -2.95), mesh(kit.box(70, 0.4, 16, 0.05), kit.mat('#e9b483', { rough: 0.6 }), 0, F - 0.2, 4.5));
  scene.add(kit.bake(wall));
  for (const x of [-10.6, 10.6]) {
    const w = new T.Group(); w.add(mesh(kit.box(4.1, 4.9, 0.1, 0.05), kit.mat('#a8e2ff', { rough: 1, coat: 0, glow: '#9bdcff', glowBy: 0.55 }), 0, 0, 0), mesh(kit.sph, kit.mat('#7fcf66', { rough: 1, coat: 0, glow: '#7fcf66', glowBy: 0.25 }), 0, -1.75, 0.06, [2, 0.7, 0.02]));
    for (const [a, b, c, d] of [[4.5, 0.3, 0, 2.5], [4.7, 0.4, 0, -2.5], [4.3, 0.18, 0, 0]] as const) w.add(mesh(kit.box(a, b, 0.32, 0.08), kit.mat('#ffffff', { rough: 0.4 }), c, d, 0.12)); for (const c of [-2.1, 0, 2.1]) w.add(mesh(kit.box(c ? 0.3 : 0.18, 5, 0.32, 0.08), kit.mat('#ffffff', { rough: 0.4 }), c, 0, 0.12));
    const cloud = kit.cloud(kit.cloudMat('#ffffff', 0.5), 0.8, 7); cloud.position.set(-0.9, 1.2, 0.1); cloud.scale.z = 0.06; w.add(cloud); w.position.set(x, 1.6, -2.9); scene.add(w);
  }
  // The shelf: two boards between two sides, with a rounded top.
  const TOP = -0.62, LOW = -3.95, W = 11.7, shelf = new T.Group();
  for (const y of [LOW - 0.16, TOP - 0.16, 2.62]) shelf.add(mesh(kit.box(W, 0.32, 2.5, 0.12), wood, 0, y, -1.2)); for (const s of [-1, 1]) { const o = mesh(kit.box(7.6, 0.34, 2.6, 0.13), wood, s * (W / 2), -0.92, -1.2); o.rotation.z = Math.PI / 2; shelf.add(o); }
  shelf.add(mesh(kit.box(W, 6.7, 0.12, 0.05), kit.mat('#ffe6bf', { rough: 0.8, coat: 0, glow: '#ffd9a0', glowBy: 0.3 }), 0, -0.7, -2.4)); scene.add(shelf);
  for (const s of [-1, 1]) for (const [y, c] of [[2.62, '#ff6f7d'], [TOP - 0.16, '#ffc53d'], [LOW - 0.16, '#4aa8f0']] as const) shelf.add(mesh(kit.sph, kit.toy(c), s * (W / 2), y, 0.12, [0.17, 0.17, 0.1]));
  // Toys with nothing to say, on the floor beside it.
  const box = new T.Group();
  for (const [x, y, c] of [[-7.6, 0.55, '#ff7a86'], [-8.8, 0.55, '#ffc53d'], [-8.2, 1.65, '#58b7ff'], [8.8, 0.55, '#5ccf8a']] as const) { const o = mesh(kit.box(1.1, 1.1, 1.1, 0.18), kit.toy(c), x, F + y, 0.2); o.rotation.y = x * 0.7; box.add(o); }
  ['#ff6f7d', '#ffa14a', '#ffd23e', '#5ccf8a', '#4aa8f0'].forEach((c, k) => { const o = mesh(kit.keep(new T.TorusGeometry((1 - k * 0.14) * 0.62, 0.21, 16, 40)), kit.toy(c), 7.4, F + 0.21 + k * 0.36, 1.1); o.rotation.x = Math.PI / 2; box.add(o); });
  box.add(mesh(kit.sph, kit.toy('#ffd23e'), 7.4, F + 2.05, 1.1, 0.22), mesh(kit.sph, kit.toy('#b18cff'), -6.9, F + 0.6, 2, 0.6)); scene.add(box);
  // A clock on top: what is left of the time.
  const watch = new T.Group(), dial = timer(kit, 0.5, '#2fb573', '#ff4f5e'), hand = mesh(kit.box(0.06, 0.5, 0.04, 0.02), kit.mat('#43264a'), 0, 0.2, 0), hands = group(hand);
  watch.add(mesh(kit.cyl(0.74, 0.74, 0.34, 48), kit.toy('#ff6f7d')), mesh(kit.cyl(0.6, 0.6, 0.36, 48), kit.mat('#fffaf0', { rough: 0.5 }))); watch.children.forEach((o) => { o.rotation.x = Math.PI / 2; });
  dial.o.position.z = 0.19; hands.position.z = 0.22; watch.add(dial.o, hands, mesh(kit.sph, kit.mat('#43264a'), 0, 0, 0.23, 0.07));
  for (const s of [-1, 1]) { const bell = mesh(kit.keep(new T.SphereGeometry(0.27, 24, 12, 0, 6.3, 0, 1.6)), kit.toy('#ffc53d'), s * 0.5, 0.66, 0); bell.rotation.z = -s * 0.65; const leg = mesh(kit.cap(0.07, 0.22, 10), kit.toy('#ffc53d'), s * 0.45, -0.72, 0); leg.rotation.z = s * 0.5; watch.add(bell, leg); }
  watch.position.set(0, 3.42, -0.3); watch.scale.setScalar(0.72); scene.add(watch);
  // The toys: five friends, who change places from one set to the next.
  const KINDS = [{ body: '#ffb3c4', belly: '#fff2f5', ears: 'bunny' }, { body: '#ffb45e', belly: '#fff0d6', ears: 'cat' }, { body: '#b79cf2', belly: '#f1eaff', ears: 'bear' }, { body: '#7fd6b4', belly: '#e9fbf3', ears: 'horn' }, { body: '#8cc4ff', belly: '#eaf5ff', ears: 'bear' }] as const;
  const stands = Array.from({ length: 5 }, (): Stand => {
    const board = new T.Group(), f = face(stage, 2.72, 1.08, '#4a2c1a'); board.add(mesh(kit.box(3.02, 1.36, 0.16, 0.12), kit.mat('#d98d4d', { rough: 0.6 })), mesh(kit.box(2.86, 1.2, 0.2, 0.1), kit.mat('#ffedcc', { rough: 0.75, coat: 0.1 }), 0, 0, 0.02), f); f.position.z = 0.125; board.position.set(0, 0.68, 0.98);
    const g = group(board); scene.add(g); return { g, face: f, state: 'idle', q: 9, home: new T.Vector3() };
  });
  const friends = KINDS.map((k): Pal => { const p = kit.pal(k); for (const x of [-1, 1]) p.add(mesh(kit.sph, kit.mat(k.body, { rough: 0.55, sheen: '#ffffff', coat: 0.15 }), x * 0.5, 0.762, 0.62, [0.12, 0.1, 0.11])); p.scale.setScalar(1.66); return p; }), on: Pal[] = [];
  /** The one that doesn't belong goes away from those beside it, and they close up. How far each goes, and which way. */
  let apart: number[] = [];
  const fun = kit.confetti(40); scene.add(fun); let party = false;
  return shown(stage, {
    stands, half: [1.52, 1.18], mid: 1.02, aspect: 2.72 / 1.08,
    lay: (n, i) => {
      apart = []; stands.forEach((s, x) => { const p = friends[(x * 2 + i) % friends.length]; on[x] = p; s.g.add(p); });
      return rows(n, 4.6, 3.72, TOP, LOW).map((p) => ({ p: [p[0], p[1], -0.9] as V3, s: n > 4 ? 1.12 : 1.2 }));
    },
    tick: (dt, now, s) => {
      watch.visible = s.left !== null || s.found || s.over; if (s.left !== null) { dial.set(s.left); hands.rotation.z = -(1 - s.left) * Math.PI * 2; watch.rotation.z = !s.calm && s.left < 0.25 ? Math.sin(now * 30) * 0.06 : 0; }
      if (s.won && !party && !s.calm && !s.fresh) fun.at(0, 1.4, 3, 1.4); party = s.won; fun.tick(dt);
      const at = stands.slice(0, s.n), odd = at.findIndex((x) => x.state === 'odd');
      if (odd < 0) apart = []; else if (!apart.length) apart = at.map((x) => {
        const row = at.filter((y) => y.home.y === x.home.y), mates = row.filter((y) => y.state !== 'odd'), mid = mates.reduce((t, y) => t + y.home.x, 0) / (mates.length || 1), last = x.home.x === Math.max(...row.map((y) => y.home.x)) || x.home.x === Math.min(...row.map((y) => y.home.x)), wide = 3.08 * x.g.scale.x;
        if (x.state === 'odd') return row.length > 1 && last ? Math.sign(x.home.x) * (W / 2 - 0.2 - wide / 2 - Math.abs(x.home.x)) : 0;
        const order = mates.map((y) => y.home.x).sort((p, q) => p - q), here = order.indexOf(x.home.x) - (mates.length - 1) / 2, together = mates.every((_, k) => !k || order[k] - order[k - 1] < 5);
        return together ? mid + here * (wide + 0.04) - x.home.x : 0;
      });
      at.forEach((x, k) => {
        const p = on[k], b = (now + k * 1.37) % 4.4, y = s.calm ? 0 : Math.abs(Math.sin(now * 2 + k * 0.9)) * 0.03, wrong = x.state === 'wrong' ? ease(clamp(x.q / (s.calm ? 0.2 : 0.45), 0, 1)) : 0, to = (from: number, long: number) => ease(clamp(((at[odd]?.q ?? 0) - from) / (s.calm ? 0.2 : long), 0, 1)) * (apart[k] ?? 0);
        p.position.set(0, y * (1 - wrong) + 0.13, 0); p.rotation.set(0, 0, 0); p.blink(wrong ? 0.45 : !s.calm && b > 4.28 ? 0.1 : 1); p.arms('hold');
        p.look(x.state === 'rest' && odd >= 0 ? clamp(stands[odd].home.x - x.home.x, -1, 1) : 0, wrong ? -0.8 : x.state === 'odd' ? 0.6 : 0.1);
        x.g.position.copy(x.home); x.g.rotation.set(0, 0, 0);
        if (x.state === 'odd') {
          // Forward from the others, at the edge of its shelf. They all stay in sight: the reason is in how it differs from them.
          const t = ease(clamp(x.q / (s.calm ? 0.2 : 0.7), 0, 1)); x.g.position.set(x.home.x + (apart[k] ?? 0) * t, x.home.y + (s.calm ? 0 : Math.sin(t * Math.PI) * 0.8), x.home.z + 0.9 * t); if (t >= 1 && !s.calm) x.g.position.y += Math.abs(Math.sin(now * 5)) * 0.14;
        } else if (wrong) {
          // The friend and its sign are one thing: they step back into the shelf together, and turn away a little.
          x.g.position.z -= 0.55 * wrong; x.g.rotation.y = (x.home.x > 0.1 ? -1 : 1) * 0.3 * wrong; x.g.rotation.x = -0.07 * wrong; x.g.position.x += to(0, 0.5);
        } else if (x.state === 'rest') x.g.position.x += to(0.25, 0.5);
        x.face.dim(x.state === 'wrong' ? 0.5 : x.state === 'rest' ? 0.88 : 1);
      });
    },
  });
}

/** A gallery in the evening: frames on a dark wall, each under its own lamp. */
export function galleryWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -4.05;
  scene.background = new T.Color('#141a1c'); scene.fog = new T.Fog('#141a1c', 24, 50);
  stage.light('#ffe6c8', 0.5, [-6, 9, 9], '#b8c6d8', '#4a3524', 0.95, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.06, 1], 13.9);
  // The wall, panelled below the rail, and the floor.
  const wall = new T.Group(), paint = kit.mat('#2f625c', { rough: 0.95, coat: 0 }), rail = kit.mat('#234c48', { rough: 0.7, coat: 0.1 });
  wall.add(mesh(kit.box(60, 14, 0.3, 0.02), paint, 0, F + 7, -1.2), mesh(kit.box(60, 0.5, 0.2, 0.05), rail, 0, F + 0.25, -0.95), mesh(kit.box(60, 0.07, 0.26, 0.03), rail, 0, F + 0.54, -0.95), mesh(kit.box(60, 0.34, 0.34, 0.08), rail, 0, F + 9.9, -0.95), mesh(kit.box(60, 0.1, 0.46, 0.04), rail, 0, F + 9.7, -0.9));
  scene.add(kit.bake(wall)); const floor = herringbone(kit, ['#5c3c27', '#4f3221', '#694632'], F, 0.62, 14, 0); floor.position.z = 6; scene.add(floor);
  const gold = metal(kit, '#e6b461', 0.34, 9, 0.22), brass = metal(kit, '#d9a550', 0.28, 9, 0.16), dark = kit.mat('#15110f', { rough: 0.5 }), linen = kit.mat('#f3ead8', { rough: 0.95, coat: 0, glow: '#f3ead8', glowBy: 0.05 }), W = 3.1, H = 1.72;
  // A frame: a deep gilded edge, a groove, a thin inner edge, mitred at the corners.
  const side = (l: number) => { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0.05, 0.16); s.quadraticCurveTo(0.1, 0.21, 0.15, 0.13); s.lineTo(0.18, 0.09); s.quadraticCurveTo(0.21, 0.13, 0.24, 0.08); s.lineTo(0.26, 0); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const inw = p.getX(i), z = p.getZ(i); p.setZ(i, z < l / 2 ? inw : l - inw); } g.translate(0, 0, -l / 2); g.computeVertexNormals(); return kit.keep(g); };
  const long = side(W + 0.52), tall = side(H + 0.52);
  const stands = Array.from({ length: 5 }, (): Stand => {
    const still = new T.Group();
    for (const s of [0, 1, 2, 3]) { const o = mesh(s % 2 ? tall : long, gold), hold = group(o); o.rotation.set(0, Math.PI / 2, Math.PI / 2, 'ZYX'); o.rotation.set(0, 0, 0); o.matrixAutoUpdate = false;
      // Its length lies along the side, its inside faces the picture, its height comes towards us.
      const along = [[1, 0], [0, 1], [-1, 0], [0, -1]][s], inw = [[0, 1], [-1, 0], [0, -1], [1, 0]][s]; o.matrix.makeBasis(new T.Vector3(inw[0], inw[1], 0), new T.Vector3(0, 0, 1), new T.Vector3(along[0], along[1], 0)); o.matrix.setPosition(-inw[0] * ((W + 0.52) / 2), -inw[1] * ((H + 0.52) / 2), 0); still.add(hold); }
    still.updateMatrixWorld(true);
    const frame = kit.bake(still), f = face(stage, W * 0.86, H * 0.78, '#241f1c'), g = group(frame, mesh(kit.box(W + 0.06, H + 0.06, 0.05, 0.01), linen, 0, 0, 0.02), f); f.position.z = 0.055;
    // Its lamp: a half-round shade on a curved arm.
    const shade = mesh(kit.keep(new T.CylinderGeometry(0.11, 0.11, 1.15, 24, 1, true, 0, Math.PI)), kit.keep(new T.MeshPhysicalMaterial({ color: '#d9a550', metalness: 1, roughness: 0.3, envMapIntensity: 9, emissive: '#d9a550', emissiveIntensity: 0.14, side: T.DoubleSide })), 0, H / 2 + 0.66, 0.62); shade.rotation.set(-0.5, 0, Math.PI / 2); shade.rotation.order = 'YXZ';
    const arm = mesh(kit.keep(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0, H / 2 + 0.2, 0.05), new T.Vector3(0, H / 2 + 0.8, 0.1), new T.Vector3(0, H / 2 + 0.72, 0.6)), 20, 0.026, 8)), brass), tubeLight = mesh(kit.cap(0.035, 1, 10), glowing(kit, '#ffe6bd', 1.5), 0, H / 2 + 0.62, 0.62); tubeLight.rotation.z = Math.PI / 2; tubeLight.castShadow = shade.castShadow = false; g.add(shade, arm, tubeLight);
    scene.add(g); return { g, face: f, state: 'idle', q: 9, home: new T.Vector3() };
  });
  const beams = stands.map(() => { const s = spot(stage, '#ffdcae', 0, [0, 3, 3], [0, 0, 0], 0.62, 0.85, false); return s; });
  // A clock over them: what is left before the gallery closes.
  const watch = new T.Group(), dial = timer(kit, 0.3, '#c8893a', '#c23a32'), hand = mesh(kit.box(0.028, 0.32, 0.015, 0.005), dark, 0, 0.13, 0), hands = group(hand), caseOf = mesh(turned(kit, [[0, 0], [0.5, 0], [0.54, 0.06], [0.52, 0.13], [0.46, 0.16], [0.43, 0.13], [0.42, 0.08], [0, 0.08]], 64), brass); caseOf.rotation.x = Math.PI / 2;
  const plate = mesh(kit.cyl(0.42, 0.42, 0.01, 64), linen, 0, 0, 0.09); plate.rotation.x = Math.PI / 2; watch.add(caseOf, plate); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283, o = mesh(kit.box(0.014, k % 3 ? 0.035 : 0.06, 0.006, 0.002), dark, Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0.098); o.rotation.z = -a; watch.add(o); }
  dial.o.position.z = 0.1; hands.position.z = 0.115; watch.add(dial.o, hands, mesh(kit.sph, brass, 0, 0, 0.12, 0.03)); watch.scale.setScalar(1.15); scene.add(watch);
  // A rope on brass posts keeps us a step away.
  const post = turned(kit, [[0, 0], [0.42, 0], [0.42, 0.05], [0.36, 0.09], [0.1, 0.15], [0.055, 0.24], [0.05, 1.5], [0.075, 1.56], [0.075, 1.66], [0.05, 1.7], [0.07, 1.78], [0.1, 1.86], [0.07, 1.95], [0, 1.98]], 40), velvet = kit.mat('#7a2230', { rough: 1, coat: 0, sheen: '#ff9c8f' }), posts = [-10.8, -6.6, 6.6, 10.8];
  posts.forEach((x) => scene.add(mesh(post, brass, x, F, 2.4))); for (const [a, b] of [[-10.8, -6.6], [6.6, 10.8], [-15, -10.8], [10.8, 15]]) { const pts = Array.from({ length: 13 }, (_, k) => { const t = k / 12; return new T.Vector3(a + (b - a) * t, F + 1.6 - Math.sin(t * Math.PI) * 0.62, 2.4); }); scene.add(mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.06, 10)), velvet)); }
  // A leather bench to sit on.
  const bench = new T.Group(), hide = kit.mat('#5a3423', { rough: 0.5, coat: 0.4, sheen: '#d99a6a' }); for (let k = -2; k <= 2; k++) bench.add(mesh(kit.box(1.02, 0.34, 1.3, 0.12), hide, k * 1.0, 0.98, 0)); bench.add(mesh(kit.box(5, 0.12, 1.2, 0.03), dark, 0, 0.76, 0)); for (const x of [-2.2, 2.2]) for (const z of [-0.45, 0.45]) { const l = mesh(kit.cyl(0.05, 0.035, 0.76, 12), brass, x, 0.38, z); l.rotation.z = -x * 0.03; bench.add(l); } bench.position.set(0, F - 0.05, 3.6); scene.add(bench);
  return shown(stage, {
    stands, half: [W / 2 + 0.26, H / 2 + 0.26], mid: 0, aspect: (W * 0.86) / (H * 0.78),
    lay: (n) => { watch.position.set(n > 4 ? 5.5 : 0, n > 4 ? 3.85 : 3.6, -0.98); return rows(n, 5.1, 3.84, 1.72, -1.62).map((p) => ({ p: [p[0], p[1], -1] as V3, s: n > 4 ? 0.98 : 1.24 })); },
    tick: (dt, _, s) => {
      watch.visible = s.left !== null || s.found || s.over; if (s.left !== null) { dial.set(s.left); hands.rotation.z = -(1 - s.left) * Math.PI * 2; }
      const step = (from: number, to: number, how: number) => from + (to - from) * (s.calm ? 1 : Math.min(1, dt * how));
      stands.forEach((x, k) => {
        const b = beams[k], on = x.g.visible, goal = !on ? 0 : x.state === 'odd' ? 46 : x.state === 'wrong' ? 1.5 : x.state === 'rest' ? 3 : 20;
        b.position.set(x.home.x, x.home.y + 3.1, 2.6); b.target.position.set(x.home.x, x.home.y - 0.1, -1); b.intensity = step(b.intensity, goal, 5);
        x.face.dim(x.state === 'wrong' ? 0.5 : x.state === 'rest' ? 0.78 : 1);
        // The wrong one hangs crooked.
        x.g.rotation.z = x.state === 'wrong' ? -0.05 * (s.calm ? 1 : ease(x.q / 0.3)) + (s.calm || x.q > 1.2 ? 0 : Math.sin(x.q * 16) * 0.06 * (1.2 - x.q)) : 0; x.g.position.copy(x.home);
      });
    },
  });
}
