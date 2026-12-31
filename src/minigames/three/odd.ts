import * as T from 'three';
import { shownSet, votesOf } from '../classicRules';
import { playable } from '../model';
import { baseOf, markOf, seedOf } from '../rules';
import type { World } from '../world';
import { glowing, spot } from './adult';
import { face, grain, herringbone, metal, surfaced, turned, type Face } from './classic';
import { clamp, ease, group, mesh, type Pal, type V3 } from './kit';
import type { Stage } from './stage';
import { cellsOf, type Zones } from '../playPlan';

// Odd one out. Three to five things stand together and look alike, so nothing but the words tells them apart. The one that
// doesn't belong comes away from the others: it hops to the edge of a toy shelf, or it is lit more than the rest on a gallery wall.

type State = 'idle' | 'wrong' | 'odd' | 'rest';
/** A card, as large as its place in the plan (playPlan.ts): `half` is what can be pressed of it round its middle, `mid` how high that is. */
type Stand = { g: T.Group; face: Face; state: State; /** Seconds since it became that. */ q: number; home: T.Vector3; half: [number, number]; mid: number };
/** The cards before they have their places: `lay` puts them together. */
const blanks = (stage: Stage) => Array.from({ length: 5 }, (): Stand => { const g = new T.Group(); stage.scene.add(g); return { g, face: face(stage, 1, 1, '#241f1c'), state: 'idle', q: 9, home: new T.Vector3(), half: [1, 1], mid: 0 }; });
type Now = { n: number; won: boolean; calm: boolean; fresh: boolean };
type Place = { stands: Stand[]; /** The cards fill the place under the question, in one row while a reason is chosen. */ lay: (n: number, i: number, z: Zones) => { p: V3; s: number }[]; /** How wide a word's place is for its height. */ aspect: number; tick: (dt: number, now: number, s: Now) => void };

function shown(stage: Stage, r: Place): World {
  const { api } = stage, all = playable(api.game.items ?? [], 'odd');
  let n = 0, seen = '', words = '', fresh = true;
  const show = () => {
    const c = api.now(); if (!c || !all[baseOf(c.i)]) return null;
    const k = markOf(c.play, c.i), set = shownSet(all[baseOf(c.i)], c.i, seedOf(c.play)), list = JSON.stringify([c.i, set, api.zones().tray]);
    if (list !== words) {
      words = list; n = set.length; const places = r.lay(n, c.i, api.zones()), size = stage.kit.oneSize(set.map((t) => t.w), r.aspect);
      r.stands.forEach((s, x) => { s.g.visible = x < n; if (x >= n) return; s.home.set(...places[x].p); s.g.position.copy(s.home); s.g.scale.setScalar(places[x].s); s.face.set(set[x], undefined, size); s.state = 'idle'; s.q = 9; });
    }
    const found = !!k.p || !!k.r;
    set.forEach((t, x) => {
      const s = r.stands[x], odd = found ? (k.q !== undefined ? k.q === x : t.odd) : c.ended && t.odd, next: State = odd ? 'odd' : found || c.ended ? (k.w?.includes(t.w) ? 'wrong' : 'rest') : k.w?.includes(t.w) ? 'wrong' : 'idle';
      if (next !== s.state) { s.state = next; s.q = fresh ? 9 : 0; }
    });
    const votes = c.people.length > 1 && !found && !c.ended ? votesOf(k, c.people) : [], open = !found && !c.ended, sig = JSON.stringify([open, votes, words, r.stands.map((s) => s.state)]);
    if (sig !== seen) {
      seen = sig; const v = new T.Vector3();
      api.hits(!open ? [] : set.flatMap((t, x) => {
        const s = r.stands[x]; if (s.state === 'wrong') return [];
        const k2 = s.g.scale.x, p = (a: number, b: number) => stage.place(v.set(s.home.x + a * s.half[0] * k2, s.home.y + (s.mid + b * s.half[1]) * k2, s.home.z)), a = p(-1, 1), b = p(1, -1);
        return [{ id: 't' + x, label: t.w, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y, key: String(x + 1), body: s.g, votes: votes.filter((y) => y.c === 't:' + x).map((y) => y.name) }];
      }));
    }
    return { n, won: !!k.r, calm: api.calm, fresh } satisfies Now;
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

/** A toy shelf in a child's room. No two toys on it are alike, so none of them stands out: only the words tell them apart. */
export function toyShelfWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -4.5;
  scene.background = new T.Color('#ffd9c2'); scene.fog = new T.Fog('#ffd9c2', 30, 70);
  stage.light('#fff0d6', 2.6, [-6, 9, 10], '#fff1e6', '#d99a7a', 1.25, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.1, 1], 13.9);
  const wood = surfaced(kit, grain(kit, '#e0a565', '#8a5222', '#ffe2b0'), { rough: 0.5, coat: 0.5 }), wall = new T.Group();
  // The room: a papered wall with soft stripes, boards, a window with the sky in it.
  wall.add(mesh(kit.box(70, 22, 0.3, 0.02), kit.mat('#8fd3d6', { rough: 0.95, coat: 0 }), 0, 4, -3.2));
  for (let x = -30; x <= 30; x += 1.6) wall.add(mesh(kit.box(0.7, 22, 0.04, 0.01), kit.mat('#a3dedd', { rough: 0.95, coat: 0 }), x, 4, -3.03));
  const ground = new T.Group(); ground.add(mesh(kit.box(70, 0.9, 0.24, 0.08), kit.mat('#fff6e6', { rough: 0.5 }), 0, F + 0.45, -2.95), mesh(kit.box(70, 0.4, 16, 0.05), kit.mat('#e9b483', { rough: 0.6 }), 0, F - 0.2, 4.5));
  scene.add(kit.bake(wall)); const floor = kit.bake(ground); scene.add(floor);
  for (const x of [-10.6, 10.6]) {
    const w = new T.Group(); w.add(mesh(kit.box(4.1, 4.9, 0.1, 0.05), kit.mat('#a8e2ff', { rough: 1, coat: 0, glow: '#9bdcff', glowBy: 0.55 }), 0, 0, 0), mesh(kit.sph, kit.mat('#7fcf66', { rough: 1, coat: 0, glow: '#7fcf66', glowBy: 0.25 }), 0, -1.75, 0.06, [2, 0.7, 0.02]));
    for (const [a, b, c, d] of [[4.5, 0.3, 0, 2.5], [4.7, 0.4, 0, -2.5], [4.3, 0.18, 0, 0]] as const) w.add(mesh(kit.box(a, b, 0.32, 0.08), kit.mat('#ffffff', { rough: 0.4 }), c, d, 0.12)); for (const c of [-2.1, 0, 2.1]) w.add(mesh(kit.box(c ? 0.3 : 0.18, 5, 0.32, 0.08), kit.mat('#ffffff', { rough: 0.4 }), c, 0, 0.12));
    const cloud = kit.cloud(kit.cloudMat('#ffffff', 0.5), 0.8, 7); cloud.position.set(-0.9, 1.2, 0.1); cloud.scale.z = 0.06; w.add(cloud); w.position.set(x, 1.6, -2.9); scene.add(w);
  }
  // Toys with nothing to say, on the floor beside it.
  const box = new T.Group();
  for (const [x, y, c] of [[-7.6, 0.55, '#ff7a86'], [-8.8, 0.55, '#ffc53d'], [-8.2, 1.65, '#58b7ff'], [8.8, 0.55, '#5ccf8a']] as const) { const o = mesh(kit.box(1.1, 1.1, 1.1, 0.18), kit.toy(c), x, F + y, 0.2); o.rotation.y = x * 0.7; box.add(o); }
  ['#ff6f7d', '#ffa14a', '#ffd23e', '#5ccf8a', '#4aa8f0'].forEach((c, k) => { const o = mesh(kit.keep(new T.TorusGeometry((1 - k * 0.14) * 0.62, 0.21, 16, 40)), kit.toy(c), 7.4, F + 0.21 + k * 0.36, 1.1); o.rotation.x = Math.PI / 2; box.add(o); });
  box.add(mesh(kit.sph, kit.toy('#ffd23e'), 7.4, F + 2.05, 1.1, 0.22), mesh(kit.sph, kit.toy('#b18cff'), -6.9, F + 0.6, 2, 0.6)); scene.add(box);
  // The toys: five friends, who change places from one set to the next.
  const KINDS = [{ body: '#ffb3c4', belly: '#fff2f5', ears: 'lop' }, { body: '#ffb45e', belly: '#fff0d6', ears: 'cat' }, { body: '#b79cf2', belly: '#f1eaff', ears: 'bear' }, { body: '#7fd6b4', belly: '#e9fbf3', ears: 'horn' }, { body: '#8cc4ff', belly: '#eaf5ff', ears: 'bear' }] as const;
  const stands = blanks(stage);
  // Large signs on one thin shelf for each row, with only the friends' heads over them.
  const planks = [0, 1, 2, 3].map(() => { const o = mesh(kit.box(1, 1, 1, 0.02), wood); o.visible = false; scene.add(o); return o; }), signs = new Map<string, { g: T.Group; f: Face }>(); let small = false;
  const lay: Place['lay'] = (n, i, z) => {
    apart = []; const cells = cellsOf(n, z), high = new Set<number>(); small = z.tray.h < 0.32; planks.forEach((o) => { o.visible = false; });
    // The floor is under the lowest shelf, however far down that one is.
    floor.position.y = box.position.y = Math.min(0, Math.min(...cells.map((c) => stage.point(c.x, c.y + c.h / 2, { z: 0 }).y)) - 0.3 - F);
    const out = cells.map((c, x) => {
      const a = stage.point(c.x - c.w / 2, c.y - c.h / 2, { z: 0 }), b = stage.point(c.x + c.w / 2, c.y + c.h / 2, { z: 0 }), H = a.y - b.y, w = b.x - a.x - 0.16, h = H * (small ? 0.94 : 0.75), key = `${w.toFixed(2)}|${h.toFixed(2)}|${x}`, s = stands[x];
      let sign = signs.get(key); if (!sign) { const f = face(stage, w * 0.93, h * 0.84, '#4a2c1a'), g = group(mesh(kit.box(w, h, 0.16, 0.12), kit.mat('#d98d4d', { rough: 0.6 })), mesh(kit.box(w - 0.18, h - 0.18, 0.2, 0.1), kit.mat('#ffedcc', { rough: 0.75, coat: 0.1 }), 0, 0, 0.02), f); f.position.z = 0.125; g.position.y = h / 2; signs.set(key, sign = { g, f }); }
      s.g.clear(); s.g.add(sign.g); s.face = sign.f; s.half = [w / 2, H / 2]; s.mid = H / 2; place.aspect = (w * 0.93) / (h * 0.84);
      const p = friends[(x * 2 + i) % friends.length]; on[x] = p; if (!small) { s.g.add(p); p.scale.setScalar(H * 0.42); p.userData.y = H * 0.99 - 1.4 * H * 0.42; }
      if (!high.has(Math.round(b.y * 50))) { const o = planks[high.size]; high.add(Math.round(b.y * 50)); const l = stage.point(z.tray.x, c.y, { z: 0 }), r = stage.point(z.tray.x + z.tray.w, c.y, { z: 0 }); o.visible = true; o.scale.set(r.x - l.x + 0.5, 0.16, 1.5); o.position.set((l.x + r.x) / 2, b.y - 0.08, -0.45); }
      return { p: [(a.x + b.x) / 2, b.y, 0] as V3, s: 1 };
    });
    return out;
  };
  const friends = KINDS.map((k): Pal => { const p = kit.pal(k); for (const x of [-1, 1]) p.add(mesh(kit.sph, kit.mat(k.body, { rough: 0.55, sheen: '#ffffff', coat: 0.15 }), x * 0.5, 0.762, 0.62, [0.12, 0.1, 0.11])); p.scale.setScalar(1.66); return p; }), on: Pal[] = [];
  /** The one that doesn't belong goes away from those beside it, and they close up. How far each goes, and which way. */
  let apart: number[] = [];
  const fun = kit.confetti(40); scene.add(fun); let party = false;
  const place: Place = {
    stands, lay, aspect: 1.6,
    tick: (dt, now, s) => {
      if (s.won && !party && !s.calm && !s.fresh) fun.at(0, 1.4, 3, 1.4); party = s.won; fun.tick(dt);
      const at = stands.slice(0, s.n), odd = at.findIndex((x) => x.state === 'odd');
      if (odd < 0) apart = []; else if (!apart.length) apart = at.map(() => 0);
      at.forEach((x, k) => {
        const p = on[k], b = (now + k * 1.37) % 4.4, y = s.calm ? 0 : Math.abs(Math.sin(now * 2 + k * 0.9)) * 0.03, wrong = x.state === 'wrong' ? ease(clamp(x.q / (s.calm ? 0.2 : 0.45), 0, 1)) : 0, to = (from: number, long: number) => ease(clamp(((at[odd]?.q ?? 0) - from) / (s.calm ? 0.2 : long), 0, 1)) * (apart[k] ?? 0);
        p.position.set(0, y * (1 - wrong) + (p.userData.y as number ?? 0) - 0.5 * wrong, -0.64); p.rotation.set(0, 0, 0); p.blink(wrong ? 0.45 : !s.calm && b > 4.28 ? 0.1 : 1); p.arms('hold');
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
  };
  return shown(stage, place);
}

/** A gallery in the evening: frames on a dark wall, each under its own lamp. */
export function galleryWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -4.05;
  scene.background = new T.Color('#141a1c'); scene.fog = new T.Fog('#141a1c', 24, 50);
  stage.light('#ffe6c8', 0.5, [-6, 9, 9], '#b8c6d8', '#4a3524', 0.95, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.06, 1], 13.9);
  // The wall, panelled below the rail, and the floor.
  const wall = new T.Group(), paint = kit.mat('#5f8f86', { rough: 0.95, coat: 0 }), rail = kit.mat('#47756d', { rough: 0.7, coat: 0.1 });
  const G = F - 3;
  wall.add(mesh(kit.box(60, 20, 0.3, 0.02), paint, 0, F + 4, -1.2), mesh(kit.box(60, 0.5, 0.2, 0.05), rail, 0, G + 0.25, -0.95), mesh(kit.box(60, 0.07, 0.26, 0.03), rail, 0, G + 0.54, -0.95), mesh(kit.box(60, 0.34, 0.34, 0.08), rail, 0, F + 9.9, -0.95), mesh(kit.box(60, 0.1, 0.46, 0.04), rail, 0, F + 9.7, -0.9));
  scene.add(kit.bake(wall)); const floor = herringbone(kit, ['#5c3c27', '#4f3221', '#694632'], G, 0.62, 14, 0); floor.position.z = 6; scene.add(floor);
  const gold = metal(kit, '#e6b461', 0.34, 9, 0.22), brass = metal(kit, '#d9a550', 0.28, 9, 0.16), dark = kit.mat('#15110f', { rough: 0.5 }), linen = kit.mat('#f3ead8', { rough: 0.95, coat: 0, glow: '#f3ead8', glowBy: 0.05 });
  // A frame: a deep gilded edge, a groove, a thin inner edge, mitred at the corners.
  const side = (l: number) => { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0.05, 0.16); s.quadraticCurveTo(0.1, 0.21, 0.15, 0.13); s.lineTo(0.18, 0.09); s.quadraticCurveTo(0.21, 0.13, 0.24, 0.08); s.lineTo(0.26, 0); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const inw = p.getX(i), z = p.getZ(i); p.setZ(i, z < l / 2 ? inw : l - inw); } g.translate(0, 0, -l / 2); g.computeVertexNormals(); return kit.keep(g); };
  const build = (W: number, H: number, lamp: boolean): { parts: T.Object3D[]; f: Face } => {
    const long = side(W + 0.52), tall = side(H + 0.52);
    const still = new T.Group();
    for (const s of [0, 1, 2, 3]) { const o = mesh(s % 2 ? tall : long, gold), hold = group(o); o.rotation.set(0, Math.PI / 2, Math.PI / 2, 'ZYX'); o.rotation.set(0, 0, 0); o.matrixAutoUpdate = false;
      // Its length lies along the side, its inside faces the picture, its height comes towards us.
      const along = [[1, 0], [0, 1], [-1, 0], [0, -1]][s], inw = [[0, 1], [-1, 0], [0, -1], [1, 0]][s]; o.matrix.makeBasis(new T.Vector3(inw[0], inw[1], 0), new T.Vector3(0, 0, 1), new T.Vector3(along[0], along[1], 0)); o.matrix.setPosition(-inw[0] * ((W + 0.52) / 2), -inw[1] * ((H + 0.52) / 2), 0); still.add(hold); }
    still.updateMatrixWorld(true);
    const frame = kit.bake(still), f = face(stage, W * 0.86, H * 0.78, '#241f1c'), parts: T.Object3D[] = [frame, mesh(kit.box(W + 0.06, H + 0.06, 0.05, 0.01), linen, 0, 0, 0.02), f]; f.position.z = 0.055; if (!lamp) return { parts, f };
    // Its lamp: a half-round shade on a curved arm.
    const shade = mesh(kit.keep(new T.CylinderGeometry(0.11, 0.11, 1.15, 24, 1, true, 0, Math.PI)), kit.keep(new T.MeshPhysicalMaterial({ color: '#d9a550', metalness: 1, roughness: 0.3, envMapIntensity: 9, emissive: '#d9a550', emissiveIntensity: 0.14, side: T.DoubleSide })), 0, H / 2 + 0.66, 0.62); shade.rotation.set(-0.5, 0, Math.PI / 2); shade.rotation.order = 'YXZ';
    const arm = mesh(kit.keep(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0, H / 2 + 0.2, 0.05), new T.Vector3(0, H / 2 + 0.8, 0.1), new T.Vector3(0, H / 2 + 0.72, 0.6)), 20, 0.026, 8)), brass), tubeLight = mesh(kit.cap(0.035, 1, 10), glowing(kit, '#ffe6bd', 1.5), 0, H / 2 + 0.62, 0.62); tubeLight.rotation.z = Math.PI / 2; tubeLight.castShadow = shade.castShadow = false; parts.push(shade, arm, tubeLight); return { parts, f };
  };
  const stands = blanks(stage);
  // Each frame as large as its place, with its lamp, and no lamp in the row over the reasons.
  const made = new Map<string, ReturnType<typeof build>>();
  const lay: Place['lay'] = (n, _, z) => cellsOf(n, z).map((c, x) => {
    const Z = -0.9, a = stage.point(c.x - c.w / 2, c.y - c.h / 2, { z: Z }), b = stage.point(c.x + c.w / 2, c.y + c.h / 2, { z: Z }), small = z.tray.h < 0.32, k = small ? 2.4 : 1, up = small ? 0 : 0.42, w = (b.x - a.x) * k - 0.5, h = (a.y - b.y) * k - 0.46 - up, key = `${w.toFixed(2)}|${h.toFixed(2)}|${x}`, s = stands[x];
    let one = made.get(key); if (!one) made.set(key, one = build(w, h, !small)); s.g.clear(); s.g.add(...one.parts); s.face = one.f; s.half = [w / 2 + 0.26, h / 2 + 0.26]; s.mid = 0; place.aspect = (w * 0.86) / (h * 0.78);
    return { p: [(a.x + b.x) / 2, (a.y + b.y) / 2 - up / 2, Z] as V3, s: 1 / k };
  });
  const beams = stands.map(() => { const s = spot(stage, '#ffdcae', 0, [0, 3, 3], [0, 0, 0], 0.62, 0.85, false); return s; });
  // A rope on brass posts keeps us a step away.
  const post = turned(kit, [[0, 0], [0.42, 0], [0.42, 0.05], [0.36, 0.09], [0.1, 0.15], [0.055, 0.24], [0.05, 1.5], [0.075, 1.56], [0.075, 1.66], [0.05, 1.7], [0.07, 1.78], [0.1, 1.86], [0.07, 1.95], [0, 1.98]], 40), velvet = kit.mat('#7a2230', { rough: 1, coat: 0, sheen: '#ff9c8f' }), posts = [-10.8, -6.6, 6.6, 10.8];
  posts.forEach((x) => scene.add(mesh(post, brass, x, G, 2.4))); for (const [a, b] of [[-10.8, -6.6], [6.6, 10.8], [-15, -10.8], [10.8, 15]]) { const pts = Array.from({ length: 13 }, (_, k) => { const t = k / 12; return new T.Vector3(a + (b - a) * t, G + 1.6 - Math.sin(t * Math.PI) * 0.62, 2.4); }); scene.add(mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.06, 10)), velvet)); }
  // A leather bench to sit on.
  const bench = new T.Group(), hide = kit.mat('#5a3423', { rough: 0.5, coat: 0.4, sheen: '#d99a6a' }); for (let k = -2; k <= 2; k++) bench.add(mesh(kit.box(1.02, 0.34, 1.3, 0.12), hide, k * 1.0, 0.98, 0)); bench.add(mesh(kit.box(5, 0.12, 1.2, 0.03), dark, 0, 0.76, 0)); for (const x of [-2.2, 2.2]) for (const z of [-0.45, 0.45]) { const l = mesh(kit.cyl(0.05, 0.035, 0.76, 12), brass, x, 0.38, z); l.rotation.z = -x * 0.03; bench.add(l); } bench.position.set(0, G - 0.05, 3.6); scene.add(bench);
  const place: Place = {
    stands, lay, aspect: 1.6,
    tick: (dt, _, s) => {
      const step = (from: number, to: number, how: number) => from + (to - from) * (s.calm ? 1 : Math.min(1, dt * how));
      stands.forEach((x, k) => {
        const b = beams[k], on = x.g.visible, goal = !on ? 0 : x.state === 'odd' ? 46 : x.state === 'wrong' ? 1.5 : x.state === 'rest' ? 3 : 30;
        b.position.set(x.home.x, x.home.y + 3.1, 2.6); b.target.position.set(x.home.x, x.home.y - 0.1, -1); b.intensity = step(b.intensity, goal, 5);
        x.face.dim(x.state === 'wrong' ? 0.5 : x.state === 'rest' ? 0.78 : 1);
        // The wrong one hangs crooked.
        x.g.rotation.z = x.state === 'wrong' ? -0.05 * (s.calm ? 1 : ease(x.q / 0.3)) + (s.calm || x.q > 1.2 ? 0 : Math.sin(x.q * 16) * 0.06 * (1.2 - x.q)) : 0; x.g.position.copy(x.home);
      });
    },
  };
  return shown(stage, place);
}
