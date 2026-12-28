import * as T from 'three';
import { crumbled, nextSlot, rowsOfSlots, slotsOf, tileForKey, traysOf, usedTiles, wordsOf, type MiniMark, type Slot } from '../rules';
import type { Hit, World } from '../world';
import { car, DEEP, river } from './grown';
import { at, clamp, COLOURS, ease, group, mesh, onIsland, type V3 } from './kit';
import type { Stage } from './stage';

// Word bridge: the letters of the word make a bridge between two islands in the sky. A letter pressed in the right
// order flies into the next place, and our fox walks as far as the bridge goes.

const STEP = 1.24, FOX = 1.9, ROW = 2.35; // one block to the next; room over a row for the fox; one row to the next
const LOW = 0.955; // how far down the frame the loose letters may come: all of each one is seen, its lower edge too
const TILE = 0.1385; // the smallest loose letter, across the frame: 44 px when it is 320 wide

type Tile = { ch: string; g: T.Group; block: T.Group; cloud: T.Object3D; home: T.Vector3; size: number; hit: Hit; used: boolean; shake: number; held: T.Vector3 | null };
type Fly = { g: T.Group; from: T.Vector3; to: T.Vector3; size: number; q: number; long: number; spin: boolean };

/** Two islands in the sky, their gate and the clouds round them. */
function islands(stage: Stage) {
  const { scene, kit } = stage;
  scene.add(kit.sky('#1c7fe0', '#8fd8ff', '#cfe6ff', { dir: [0.55, 0.42, -0.8], color: '#fff0c0', power: 0.8 }));
  scene.fog = new T.Fog('#a9dfff', 34, 130);
  stage.light('#fff1d6', 3.1, [7, 11, 9], '#bfe6ff', '#8fb27a', 1.15, 13);

  // The two shores.
  const shore = (r: number, h: number, things: (put: (o: T.Object3D, x: number, z: number, ry?: number) => void) => void) => {
    const g = group(kit.island(r, h)), put = (o: T.Object3D, x: number, z: number, ry = 0) => g.add(at(o, x, onIsland(Math.hypot(x, z), r) - 0.03, z, ry));
    things(put);
    const out = kit.bake(g);
    out.add(kit.grass(240, () => { const a = kit.rr(0, 6.28), q = Math.sqrt(kit.r()) * r * 0.9; return [Math.cos(a) * q, onIsland(q, r) - 0.04, Math.sin(a) * q]; }));
    scene.add(out);
    return out;
  };
  const flowers = (put: (o: T.Object3D, x: number, z: number) => void) => { for (let i = 0; i < 6; i++) put(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff'][i % 4], kit.rr(1, 1.5)), kit.rr(-2, 2), kit.rr(0.7, 2)); };
  const near = shore(3.1, 4.6, (put) => { put(kit.tree('#4fb75a', 1.25), -1.2, -0.9); put(kit.tree('#7ccf4a', 0.95), 0.5, -1.7); put(kit.pine('#2fa07a', 1), -2.1, 0.4); flowers(put); });
  const far = shore(3.3, 5, (put) => { put(kit.tree('#ff9fbd', 1.35), 1.3, -1); put(kit.tree('#ffc1d3', 0.95), 0.75, -2); flowers(put); });
  // The way on: a gate with a star.
  const post = kit.cyl(0.09, 0.11, 1.7, 18), gate = kit.bake(group(mesh(post, kit.toy('#fff6e6'), -0.62, 0.85, 0), mesh(post, kit.toy('#fff6e6'), 0.62, 0.85, 0), mesh(kit.ring(0.62, 0.1, Math.PI), kit.toy('#ffb52e'), 0, 1.68, 0)));
  const star = kit.star(); star.position.set(0, 1.78, 0); gate.add(star);
  at(gate, -1.35, onIsland(1.4, 3.3) - 0.05, 0.35, -0.35); far.add(gate);

  // The sky all round, wide enough for any shape of screen.
  const white = kit.cloudMat(), low = new T.Group(), high = new T.Group();
  const banks = [0, 1, 2, 3, 4].map(() => kit.cloud(white, kit.rr(2.6, 5.4), 8));
  for (let i = 0; i < 46; i++) { const c = banks[i % 5].clone(), z = kit.rr(-46, -5); c.position.set(kit.rr(-34, 34), kit.rr(-1.2, 1.3) - z * 0.05, z); c.scale.setScalar(kit.rr(0.8, 1.3)); low.add(c); }
  for (let i = 0; i < 24; i++) { const c = banks[i % 5].clone(); c.position.set(kit.rr(-22, 22), kit.rr(-9, -3.5), kit.rr(-12, -2)); low.add(c); }
  for (const [x, y, z, k] of [[-13, 7.4, -22, 0.8], [10, 8.8, -26, 0.9], [1, 6, -34, 0.8], [-6, 13, -30, 1.1], [16, 15, -34, 1.2], [-20, 17, -40, 1.3], [5, 20, -40, 1.2]] as const) { const c = banks[(Math.abs(x) | 0) % 5].clone(); c.position.set(x, y, z); c.scale.setScalar(k); high.add(c); }
  const small = kit.bake(group(kit.island(3, 4, '#8ad66a', '#c79a86'), at(kit.tree('#58b86a', 1.6), 0, 0.5, 0)));
  for (const [x, y, z, s] of [[-8, 4.4, -22, 0.45], [6.5, 3.2, -26, 0.55], [15, 5.6, -28, 0.7], [-17, 9, -34, 0.7], [1.5, 12, -40, 0.6]] as const) { const o = small.clone(); o.position.set(x, y, z); o.scale.setScalar(s); high.add(o); }
  scene.add(low, high);
  // What a loose letter lies on: a cloud of its own.
  return { near, far, gate, star, low, high, base: (i: number): T.Object3D => { const c = banks[i % 5].clone(); c.scale.setScalar(0.17); return c; }, rack: undefined, cable: undefined };
}

export function bridgeWorld(stage: Stage): World {
  // Grown-up, the same bridge stands over a river in a city, and a small car goes over it.
  const { scene, kit, api } = stage, words = wordsOf(api.game), grown = kit.look === 'adult', TINT = grown ? DEEP : COLOURS;
  const { near, far, gate, star, low, high, base, rack, cable } = grown ? river(stage) : islands(stage);
  const fox = grown ? car(kit) : kit.pal({ body: '#ff8a4c', belly: '#fff0dc', ears: 'cat', scarf: '#2f7dff' }), confetti = kit.confetti(api.calm ? 0 : 34);
  scene.add(fox, confetti);
  // An empty place: the edges of a block, and the same in gold for the next one.
  const bars = (() => { const g = new T.Group(), s = 1.06, bar = kit.cap(grown ? 0.035 : 0.05, s - 0.1, 8), m = kit.mat('#ffffff'); for (const a of [-1, 1]) for (const b of [-1, 1]) { const v = mesh(bar, m, (a * s) / 2, 0, (b * s) / 2), h = mesh(bar, m, 0, (a * s) / 2, (b * s) / 2), d = mesh(bar, m, (a * s) / 2, (b * s) / 2, 0); h.rotation.z = Math.PI / 2; d.rotation.x = Math.PI / 2; g.add(v, h, d); } return (kit.bake(g).children[0] as T.Mesh).geometry; })();
  // White and gold by night; by day, against the clouds, blue and orange.
  const empty = grown ? kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.35, opacity: 0.75 }) : kit.mat('#2f78d8', { rough: 0.5, glow: '#2f78d8', glowBy: 0.25 });
  const gold = grown ? kit.mat('#fff2b0', { rough: 1, coat: 0, glow: '#ffd44a', glowBy: 2.2 }) : kit.mat('#ff9a1f', { rough: 0.5, glow: '#ff8a00', glowBy: 0.6 });

  let item = words[0], word = new T.Group(), slots: Slot[] = [], trays: string[][] = [], places: (T.Vector3 | null)[] = [], frames: (T.Mesh | null)[] = [], tiles: Tile[] = [], racks: T.Object3D[] = [], flying: Fly[] = [];
  // What has been built, by place, and how far it has fallen away behind the fox.
  let built = new Map<number, T.Object3D>(), rush = false, began = 0, fell = -1, warned = false;
  let placed = 0, part = 0, over: '' | 'right' | 'missed' = '', size = 1, now = 0, colour = 0, topOfTray = 0.6;
  // Where the fox can stand: the near shore, over each place, the gate.
  let path: { at: V3; row: number }[] = [], foxAt = 0, foxGoal = 0, foxPace = 3.4, sad = 0;
  const partStart = (n: number) => trays.slice(0, n).reduce((s, t) => s + t.length, 0);
  scene.add(word);

  const say = () => api.hits(over ? [] : tiles.filter((t) => !t.used).map((t) => t.hit));
  const show = (i: number) => { const s = nextSlot(slots, i); frames.forEach((f, k) => { if (f) f.material = k === s ? gold : empty; }); };
  const block = (slot: number, ch: string, pale = false) => {
    const b = kit.letterBlock(ch, pale ? (grown ? '#4d5468' : '#647aa5') : TINT[(slot * 3 + colour) % TINT.length]);
    word.add(b); built.set(slot, b); return b;
  };
  const drop = (slot: number) => { const f = frames[slot]; if (f) { word.remove(f); frames[slot] = null; } };

  /** The loose letters of this part, in one or two rows at the foot of the frame, each on its own little cloud. */
  const layTray = () => {
    tiles.forEach((t) => word.remove(t.g)); tiles = []; racks.forEach((r) => word.remove(r)); racks = [];
    const tray = trays[part] ?? [], n = tray.length;
    if (!n || over) return say();
    const rows = n > 7 ? 2 : 1, most = Math.ceil(n / rows), w = clamp(0.94 / most, TILE, rows > 1 ? TILE : 0.17), h = w * (4 / 3), used = usedTiles(tray, slots.filter((s) => !s.given).slice(partStart(part)), placed - partStart(part));
    tray.forEach((ch, i) => {
      const row = Math.floor(i / most), inRow = row ? n - most : most, x = 0.5 + ((i % most) - (inRow - 1) / 2) * w, y = LOW - h * (rows - row - 0.5);
      const home = stage.point(x, y, { z: 2.4 }), next = stage.point(x + w, y, { z: 2.4 }), wide = next.x - home.x, k = (wide * 0.8) / 1.12;
      const b = kit.letterBlock(ch, TINT[(i * 2 + colour + 1) % TINT.length]), cloud = base?.(i) ?? new T.Group();
      cloud.position.set(0, -0.86, 0.05);
      const g = group(b, cloud); g.position.copy(home); g.scale.setScalar(k); g.rotation.y = (0.5 - x) * 0.35; g.visible = !used.has(i); word.add(g);
      if (rack && i % most === 0) { const r = rack(wide * (inRow + 0.35), k); r.position.set(stage.point(0.5, y, { z: 2.4 }).x, home.y, 2.4); word.add(r); racks.push(r); }
      tiles.push({ ch, g, block: b, cloud, home, size: k, used: used.has(i), shake: 9, held: null, hit: { id: 't' + i, label: ch, x, y, w, h, drag: true, body: g } });
    });
    say();
  };
  const topOf = () => { const n = trays[part]?.length ?? 0; return LOW - (n > 7 ? 2 * TILE : clamp(0.94 / Math.max(1, n), TILE, 0.17)) * (4 / 3); };

  const load = (index: number, from: number, mark: MiniMark) => {
    scene.remove(word); word = new T.Group(); scene.add(word); flying = []; tiles = []; racks = []; built = new Map(); began = from; fell = -1; warned = false; rush = api.game.settings.rush !== false; item = words[index];
    const w = words[index].w; slots = slotsOf(w); trays = traysOf(w, `${api.seed}:${index}`); placed = mark.p ?? 0; colour = index; over = mark.r ? 'right' : mark.x ? 'missed' : '';
    part = 0; while (part < trays.length - 1 && placed >= partStart(part + 1)) part++;
    // The most room is kept for the bridge whichever part of the letters is showing.
    const most = Math.max(0, ...trays.map((t) => t.length)), foot = LOW - (most > 7 ? 2 * TILE : clamp(0.94 / Math.max(1, most), TILE, 0.17)) * (4 / 3) - 0.02;
    topOfTray = foot;
    // One row while its letters are easy to read on a small phone, then as few rows as make them so.
    let best: number[][] = [], pitch = 0;
    for (let n = slots.length; n >= Math.min(4, slots.length); n--) {
      const rows = rowsOfSlots(slots, n), wide = Math.max(...rows.map((r) => r.length)), high = FOX + 1.15 + (rows.length - 1) * ROW;
      const p = Math.min(0.8 / wide, ((foot * 0.75) / high) * STEP, 0.118);
      if (Math.min(p, 0.078) > Math.min(pitch, 0.078) * 1.04) { pitch = p; best = rows; }
    }
    // The camera stands where one place of the bridge is `pitch` of the frame wide.
    const wideWorld = STEP / pitch, highWorld = wideWorld * 0.75, d = highWorld / 2 / Math.tan((18 * Math.PI) / 180), down = (best.length - 1) * ROW;
    const topRow = highWorld / 2 - (foot * highWorld - (FOX + 1.15 + down)) / 2 - FOX - 0.55;
    stage.aim(new T.Vector3(0, -topRow, 0), [0, 0.15, 1], d);
    size = d / 17;
    // The river is as high as the foot of the frame, where the letters are; the clouds lie a little under the bridge.
    low.position.y = grown ? stage.point(0.5, 1, { z: 2.4 }).y : -topRow - highWorld * 0.42; low.scale.setScalar(Math.max(1, size)); high.scale.setScalar(Math.max(1, size)); high.position.y = -topRow * 0.6;
    places = slots.map(() => null); frames = slots.map(() => null); path = [];
    const widest = Math.max(...best.map((r) => r.length)), edge = (best[0].length / 2) * STEP, endRow = best[best.length - 1], endY = -(best.length - 1) * ROW;
    near.position.set(-edge - 2.75, 0, -0.5); far.position.set(Math.max((endRow.length / 2) * STEP, best.length > 1 ? (widest / 2) * STEP : 0) + 2.95, endY, -0.6);
    if (cable) { near.userData.wall(best.length > 1 ? 1.7 : 16); far.userData.wall(16); best.forEach((row, r) => { const c = cable(row.length, STEP); c.position.y = -r * ROW; word.add(c); }); }
    path.push({ at: [-edge - 0.75, onIsland(2, 3.1) + 0.02, 0.25], row: 0 });
    best.forEach((row, r) => row.forEach((s, i) => { const v = new T.Vector3((i - (row.length - 1) / 2) * STEP, -r * ROW, 0); places[s] = v; path.push({ at: [v.x, v.y + 0.56, 0], row: r }); }));
    path.push({ at: [far.position.x - 1.35, endY + onIsland(1.4, 3.3), 0.5], row: best.length - 1 });
    const have = new Set<number>(); let k = 0;
    slots.forEach((s, i) => { if (!s.given && k++ < placed) have.add(i); });
    slots.forEach((s, i) => {
      const p = places[i]; if (!p) return;
      if (s.given) {
        // A space is a plank; a hyphen or an apostrophe stands on one.
        const plank = mesh(kit.box(1.1, 0.16, 0.9, 0.06), kit.mat(grown ? '#7a5a40' : '#d9a066', { rough: 0.8 }), p.x, p.y + 0.46, 0); word.add(plank); built.set(i, plank);
        if (s.ch !== ' ') { const t = kit.words(s.ch, 1, '#ffffff'); t.scale.setScalar(1); t.position.set(p.x, p.y - 0.05, 0.5); word.add(t); }
      } else if (have.has(i) || over) { const b = block(i, s.ch, !have.has(i)); b.position.copy(p); }
      else { const f = new T.Mesh(bars, empty); f.position.copy(p); word.add(f); frames[i] = f; }
    });
    show(placed); foxGoal = foxAt = over ? path.length - 1 : reached(); foxPace = 3.4; sad = 0; if (over === 'missed') foxAt = foxGoal = reached();
    fox.arms('cheer'); fox.look(1, 0); moveFox(0);
    layTray();
    topOfTray = topOf();
  };
  /** How far along the path the fox can go: as far as the letters do. */
  const reached = () => { const s = nextSlot(slots, placed), stops = slots.map((_, i) => i).filter((i) => places[i]); if (s < 0) return stops.length; let n = 0; for (const i of stops) { if (i >= s) break; n++; } return placed ? n : 0; };

  const change = (mark: MiniMark, before: MiniMark) => {
    const p = mark.p ?? 0;
    while (placed < p) {
      const s = nextSlot(slots, placed); if (s < 0) break;
      const ch = slots[s].ch, t = tiles.find((x) => !x.used && x.ch === ch), to = places[s]!, b = block(s, ch);
      drop(s);
      if (t) { t.used = true; t.held = null; t.g.visible = false; flying.push({ g: b, from: t.g.position.clone(), to, size: t.size, q: 0, long: api.calm ? 0.2 : 0.55, spin: !api.calm }); b.position.copy(t.g.position); b.scale.setScalar(t.size); }
      else b.position.copy(to);
      placed++;
    }
    if (p > (before.p ?? 0)) { show(placed); foxGoal = reached(); }
    if ((mark.n ?? 0) > (before.n ?? 0)) { const said = mark.w?.[mark.w.length - 1], t = tiles.find((x) => !x.used && x.ch === said); if (t) { t.shake = 0; t.held = null; } api.sound('wrong'); api.say(`${said ?? ''} is not next.`); }
    if (mark.r && !before.r) { over = 'right'; foxPace = Math.max(3.4, (path.length - 1 - foxAt) / 1.25); foxGoal = path.length - 1; api.sound('word'); }
    else if (mark.x && !before.x) {
      over = 'missed'; sad = 0.01; fox.arms('down'); fox.look(0, -1); api.sound('lost'); if (mark.o) api.say('The bridge has fallen.');
      // The answer stands in its places at once, so there is time to read it, and settles there.
      slots.forEach((s, i) => { const to = places[i]; if (s.given || !to || !frames[i]) return; drop(i); const b = block(i, s.ch, true); b.position.set(to.x, to.y - 0.25, 0); b.scale.setScalar(0.85); flying.push({ g: b, from: b.position.clone(), to, size: 0.85, q: 0, long: api.calm ? 0.2 : 0.35, spin: false }); });
      tiles.forEach((t) => { t.g.visible = false; });
    }
    if (!over && part < trays.length - 1 && placed >= partStart(part + 1)) { part++; layTray(); topOfTray = topOf(); } else say();
  };

  const moveFox = (dt: number) => {
    if (foxAt < foxGoal) foxAt = Math.min(foxGoal, foxAt + dt * foxPace); else if (foxAt > foxGoal) foxAt = foxGoal;
    const i = Math.floor(foxAt), k = foxAt - i, a = path[i] ?? path[0], b = path[Math.min(path.length - 1, i + 1)] ?? a, e = ease(k);
    if (!a) return;
    const jump = a.row !== b.row, moving = k > 0;
    // From the end of one row to the start of the next: through a puff of cloud.
    const pos = jump ? (k < 0.5 ? a.at : b.at) : ([0, 1, 2].map((n) => a.at[n] + (b.at[n] - a.at[n]) * e) as V3), s = jump && moving ? Math.max(0.05, Math.abs(1 - 2 * k)) : 1;
    const bob = grown || api.calm || moving || sad ? 0 : Math.abs(Math.sin(now * 3));
    fox.position.set(pos[0], pos[1] + (jump ? 0 : (grown ? 0 : Math.sin(k * Math.PI) * (api.calm ? 0.2 : 0.85))) + bob * 0.14, pos[2]);
    fox.scale.set(1.08 * s * (1 + bob * -0.06), 1.08 * s * (1 + bob * 0.07 - (sad ? 0.1 : 0)), 1.08 * s);
    if (grown) { fox.scale.setScalar(1.2 * s); fox.rotation.y = 1.25; return; }
    fox.rotation.y = sad ? 0 : over === 'right' && foxAt >= foxGoal ? 0.15 : 0.5;
    if (over === 'right' && foxAt >= foxGoal) fox.arms('up');
  };

  /** The bridge falls away behind the fox, a place at a time. What has fallen can still be read: it hangs lower, on its
   * side. The one that goes next shakes. */
  const crumble = () => {
    if (!rush || over) return;
    const n = crumbled(item, now - began), near = placed - n < 0.75;
    if (near && !warned) { warned = true; api.sound('tick'); api.say('Be quick. The bridge is falling.'); } else if (!near) warned = false;
    let k = 0;
    slots.forEach((s, i) => {
      const o = built.get(i), p = places[i], at = s.given ? k - 0.5 : k++;
      if (!o || !p || flying.some((f) => f.g === o)) return;
      const gone = clamp((n - at - 1) * 3, 0, 1), soon = clamp(n - at, 0, 1), shake = gone ? 0 : soon * 0.05;
      const base = s.given ? p.y + 0.46 : p.y, e = ease(gone);
      o.position.set(p.x + (api.calm ? 0 : Math.sin(now * 38 + i) * shake), base - e * 0.62 - soon * 0.04, e * 0.35);
      o.rotation.z = (i % 2 ? 1 : -1) * (e * 0.3 + (api.calm ? 0 : Math.sin(now * 31 + i) * shake * 0.8)); o.rotation.x = e * 0.25;
    });
    const done = Math.floor(n);
    if (done > fell && done >= 0) { fell = done; if (done > 0) api.sound('hop'); }
  };

  const press = (id: string) => {
    const t = tiles.find((x) => x.hit.id === id), s = nextSlot(slots, placed);
    if (!t || t.used || over || s < 0) return;
    if (t.ch !== slots[s].ch) { api.wrong(t.ch); return; }
    api.sound('place'); api.placed(placed + 1);
    if (nextSlot(slots, placed) < 0 && !over) api.right();
  };
  return {
    load, change, press,
    drag: (id, x, y, done) => {
      const t = tiles.find((q) => q.hit.id === id); if (!t || t.used || over) return;
      t.held = done ? null : stage.point(x, y, { z: 2.4 });
      if (done && y < topOfTray) press(id);
    },
    key: (key) => {
      if ([...key].length !== 1 || over || !/[\p{L}\p{N}]/u.test(key)) return false;
      const s = nextSlot(slots, placed), used = new Set(tiles.map((t, i) => (t.used ? i : -1)).filter((i) => i >= 0)), i = s < 0 ? -1 : tileForKey(tiles.map((t) => t.ch), used, slots[s].ch, key);
      if (i >= 0) { api.keyed(tiles[i].hit.id); press(tiles[i].hit.id); } else if (s >= 0) api.sound('tap');
      return true;
    },
    tick: (dt, g) => {
      now = g;
      const still = api.calm ? 0 : 1;
      flying = flying.filter((f) => {
        f.q += dt / f.long; const k = ease(f.q); if (f.q < 0) return true;
        f.g.position.set(f.from.x + (f.to.x - f.from.x) * k, f.from.y + (f.to.y - f.from.y) * k + Math.sin(k * Math.PI) * (f.spin ? 1.6 : 0), f.from.z + (f.to.z - f.from.z) * k);
        f.g.rotation.x = f.spin ? -k * 6.283 : 0; f.g.scale.setScalar(f.size + (1 - f.size) * k);
        if (f.q < 1) return true;
        f.g.position.copy(f.to); f.g.rotation.set(0, 0, 0); f.g.scale.setScalar(1);
        if (f.spin) confetti.at(f.to.x, f.to.y + 0.5, 0.5, 0.75);
        return false;
      });
      tiles.forEach((t, i) => {
        if (t.used) return;
        t.shake += dt;
        const w = t.shake < 0.5 ? Math.sin(t.shake * 40) * 0.13 * (1 - t.shake * 2) : 0, to = t.held ?? t.home;
        t.g.position.set(t.g.position.x + (to.x - t.g.position.x) * Math.min(1, dt * (t.held ? 30 : 12)) + 0, t.g.position.y + (to.y + (t.held || grown ? 0 : still * Math.sin(now * 1.7 + i * 1.3) * 0.05) - t.g.position.y) * Math.min(1, dt * (t.held ? 30 : 12)), t.held ? 2.8 : 2.4);
        t.block.position.x = w; t.block.rotation.z = (grown ? 0 : still * Math.sin(now * 1.3 + i) * 0.045) + w; t.cloud.visible = !t.held;
      });
      const next = frames[nextSlot(slots, placed)]; if (next) next.scale.setScalar(1 + still * 0.04 * Math.sin(now * 4));
      if (over === 'right' && !api.calm) { const t = foxAt >= foxGoal; star.rotation.y += dt * (t ? 9 : 2); if (t && !star.userData.done) { star.userData.done = true; confetti.at(gate.position.x + far.position.x, far.position.y + 2.2, 1, 1.3); } } else { star.userData.done = false; star.rotation.y = still * Math.sin(now * 1.3) * 0.6; }
      if (!grown) high.position.x = still * Math.sin(now * 0.05) * 1.5;
      fox.blink(still && now % 3.7 > 3.58 ? 0.1 : 1);
      crumble(); moveFox(dt); confetti.tick(dt);
    },
  };
}
