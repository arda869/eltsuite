import * as T from 'three';
import { clamp, group, mesh, type Kit, type V3 } from '../../../minigames/three/kit';
import { lamp, metal, spot } from '../../../minigames/three/adult';
import type { Light } from '../../../minigames/three/open';
import type { Stage } from '../../../minigames/three/stage';
import type { GridLayout } from '../layout';
import { cellAt, cellId } from '../sentences';
import { Acts, Boards, over, WHICH, type GridApi, type GridView, type GridWorld, type Which } from './boards';
import { boat } from './boats';
import { makeWater, type Water } from './water';

// Battleships in 3D. The bright look is a warm lagoon with toy boats, water balloons and our own creatures as captains
// on their islands. The grown-up look is an old chart table at night: dark moving water framed in brass, models in
// enamel, and a lamp. The rules are elsewhere; this only shows how things stand (`show`).
type Setting = {
  water: (w: Water) => T.Material; /** The frame and the lines of a board this many squares large. */ frame: (rows: number, cols: number) => T.Object3D;
  miss: () => T.Object3D; hit: () => T.Object3D; shut: () => T.Object3D; shot: () => T.Object3D; pick: () => T.Object3D;
  /** Drops of water, or light. */ drops: { colour: string; burst: string[] }; lay: (b: Boards, l: GridLayout) => void; mood: (who: Which, is: 'happy' | 'oh' | 'still') => void; tick: (dt: number, now: number) => void; high: number;
};
export const SEAS: Record<'young' | 'adult', Light & { look: 'young' | 'adult'; make: (s: Stage<GridApi>) => GridWorld }> = {
  young: { look: 'young', glow: [0.12, 0.5, 0.98], around: 0.35, make: (s) => sea(s, lagoon) }, adult: { look: 'adult', glow: [0.34, 0.6, 0.95], around: 0.16, make: (s) => sea(s, chartTable) },
};
/** Thin lines between the squares, drawn as one. */
function lines(kit: Kit, rows: number, cols: number, thick: number, m: T.Material, y: number) {
  const g = new T.Group(); for (let i = 1; i < cols; i++) g.add(mesh(kit.box(thick, 0.012, rows, 0.004), m, i - cols / 2, y, 0)); for (let i = 1; i < rows; i++) g.add(mesh(kit.box(cols, 0.012, thick, 0.004), m, 0, y, i - rows / 2));
  g.traverse((o) => { o.castShadow = o.receiveShadow = false; }); const b = kit.bake(g); b.traverse((o) => { o.castShadow = false; }); return b;
}

function sea(stage: Stage<GridApi>, make: (stage: Stage<GridApi>, water: Water) => Setting): GridWorld {
  const { kit, api, scene } = stage, water = makeWater(kit), set = make(stage, water), boards = new Boards(stage, true, 0.3), acts = new Acts(), surface = set.water(water);
  const parts = { mine: new T.Group(), theirs: new T.Group() }, floor = { mine: new T.Group(), theirs: new T.Group() }, boats = new Map<string, { o: T.Group; in: T.Object3D; key: string; to: V3; turn: number; sunk: boolean; dip: number; rock: number; low: number; tip: number }>(), marks = new Map<string, T.Object3D>();
  for (const w of WHICH) boards.at[w].add(floor[w], parts[w]);
  const pick = set.pick(); pick.visible = false; scene.add(pick); let size = '', news = '', t = 0, first = true;
  const flying: Record<Which, { o: T.Object3D; cell: string; k: number } | null> = { mine: null, theirs: null };
  const drop = kit.keep(new T.SphereGeometry(0.06, 8, 6)), wet = kit.mat(set.drops.colour, { rough: 0.08, coat: 1, glow: set.drops.colour, glowBy: 0.25 });
  const ringGeo = kit.keep(new T.RingGeometry(0.82, 1, 48)); ringGeo.rotateX(-Math.PI / 2);
  const ripple = (g: T.Object3D, x: number, z: number, wait: number, big: number) => {
    const m = new T.MeshBasicMaterial({ color: set.drops.colour, transparent: true, opacity: 0, depthWrite: false }), o = new T.Mesh(ringGeo, m); o.position.set(x, 0.05, z); g.add(o);
    acts.add(over(1.1, (k) => { o.scale.setScalar(0.12 + big * k); m.opacity = 0.75 * (1 - k); }, () => { g.remove(o); m.dispose(); }, wait));
  };
  const splash = (g: T.Object3D, x: number, z: number, burst: boolean) => {
    for (let i = 0; i < 3; i++) ripple(g, x, z, i * 0.16, 0.95 - i * 0.12);
    if (api.calm) return;
    const n = 26, all = Array.from({ length: n }, (_, i) => { const o = mesh(drop, burst && i % 2 ? kit.toy(set.drops.burst[i % set.drops.burst.length]) : wet, x, 0.1, z, kit.rr(0.5, 1.5)); o.castShadow = false; g.add(o); const a = kit.rr(0, 6.28), s = kit.rr(0.2, 1.15); return { o, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: kit.rr(1.6, 3.8) }; });
    acts.add(over(1.1, (k) => { const q = k * 1.1; for (const p of all) { p.o.position.set(x + p.vx * q, Math.max(-0.1, 0.1 + p.vy * q - 4.6 * q * q), z + p.vz * q); p.o.visible = p.o.position.y > 0; } }, () => all.forEach((p) => g.remove(p.o))));
  };
  const build = (v: GridView) => {
    for (const w of WHICH) { floor[w].clear(); const s = mesh(kit.keep(new T.PlaneGeometry(v.cols, v.rows).rotateX(-Math.PI / 2)), surface); s.castShadow = false; floor[w].add(s, set.frame(v.rows, v.cols)); }
  };
  const place = (id: string, cell: string, down: boolean, long: number): V3 => { void id; const [r, c] = cellAt(cell), { rows, cols } = boards.v!; return [c + (down ? 0.5 : long / 2) - cols / 2, 0, r + (down ? long / 2 : 0.5) - rows / 2]; };
  const show = (v: GridView) => {
    const was = boards.v; boards.v = v;
    if (size !== `${v.rows}x${v.cols}`) { size = `${v.rows}x${v.cols}`; build(v); boards.seat(true); } else if (was?.big !== v.big) boards.seat(false);
    const seen = new Set<string>();
    for (const w of WHICH) {
      const s = v.seas![w], g = parts[w];
      for (const x of s.ships) {
        const key = `${w}:${x.id}`; seen.add(key); let b = boats.get(key);
        if (!b) { const o = boat(kit, x.id, x.long); b = { o, in: g, key, to: [0, 0, 0], turn: 0, sunk: false, dip: 0, rock: kit.rr(0, 6), low: x.long < 3 ? 0.03 : 0.13, tip: x.long < 3 ? 0.1 : 0.62 / x.long }; boats.set(key, b); g.add(o); const p = place(x.id, x.cell, x.down, x.long); o.position.set(...p); o.rotation.y = x.down ? -Math.PI / 2 : 0; b.turn = o.rotation.y; if (x.sunk) b.dip = 1; }
        b.to = place(x.id, x.cell, x.down, x.long); if (x.held) b.to = [b.to[0], 0.45, b.to[2]]; b.turn = x.down ? -Math.PI / 2 : 0; b.sunk = x.sunk;
      }
      const old = new Set([...marks.keys()].filter((k) => k.startsWith(w + ':')));
      for (const [cell, is] of [...Object.entries(s.shots), ...s.shut.map((c) => [c, 'shut'] as const)]) {
        const key = `${w}:${cell}:${is}`; old.delete(key); if (marks.has(key)) continue;
        const o = is === 'miss' ? set.miss() : is === 'hit' ? set.hit() : set.shut(), [x, z] = boards.cell(cell); o.position.x = x; o.position.z = z; o.position.y = 0.03; marks.set(key, o); g.add(o);
        if (!first && is !== 'shut') { o.scale.setScalar(0.001); acts.add(over(0.35, (k) => o.scale.setScalar(Math.max(0.001, 1 + 0.35 * Math.sin(k * Math.PI)) * k), undefined, 0.3)); }
      }
      // A hit stands on the ship, when the ship can be seen.
      // It is smaller there, most of all on a small boat, which would be hidden by it.
      const decks = new Map(s.ships.flatMap((x) => { const [r, c] = cellAt(x.cell); return Array.from({ length: x.long }, (_, i) => [x.down ? cellId(r + i, c) : cellId(r, c + i), x.long] as const); }));
      for (const [cell, is] of Object.entries(s.shots)) if (is === 'hit') { const m = marks.get(`${w}:${cell}:hit`)!, long = decks.get(cell); m.position.y = !long ? 0.05 : long < 3 ? set.high * 0.5 : set.high; m.children.forEach((o) => { o.userData.full ??= o.scale.x; o.scale.setScalar(o.userData.full * (!long ? 1 : long < 3 ? 0.58 : 0.74)); }); }
      for (const key of old) { g.remove(marks.get(key)!); marks.delete(key); }
      const f = flying[w];
      if (s.air && f?.cell !== s.air) { if (f) g.remove(f.o); const o = set.shot(), [x, z] = boards.cell(s.air); o.position.set(x, 2, z); g.add(o); flying[w] = { o, cell: s.air, k: api.calm || first ? 1 : 0 }; if (!first) api.sound('hop'); }
      else if (!s.air && f) { const { o } = f; flying[w] = null; const y = o.position.y; acts.add(over(0.22, (k) => { o.position.y = y * (1 - k * k); }, () => g.remove(o))); }
    }
    for (const [key, b] of boats) if (!seen.has(key)) { b.in.remove(b.o); boats.delete(key); }
    if (v.news && v.news.key !== news) {
      news = v.news.key; const n = v.news, quiet = first;
      if (n.cell && !quiet && n.is !== 'place') {
        const [x, z] = boards.cell(n.cell), g = parts[n.on]; acts.add(over(0.01, () => {}, () => { splash(g, x, z, n.is !== 'miss'); api.sound(n.is === 'miss' ? 'splash' : 'boom'); if (n.is === 'sunk') api.sound('word'); }, 0.2));
        set.mood(n.on === 'mine' ? 'theirs' : 'mine', n.is === 'miss' ? 'still' : 'happy'); set.mood(n.on, n.is === 'miss' ? 'still' : 'oh');
      }
      if (n.is === 'win' || n.is === 'lost') { set.mood(n.is === 'win' ? 'mine' : 'theirs', 'happy'); if (!quiet) api.sound('end'); }
    }
    pick.visible = !!v.pick; if (v.pick) { const [x, z] = boards.cell(v.pick); boards.at[v.big].add(pick); pick.position.set(x, 0.06, z); }
    first = false;
  };
  return {
    show,
    lay: (l) => { boards.l = l; if (boards.v) boards.lay(l); else { boards.v = { rows: 6, cols: 6, foot: false, big: 'theirs', pick: null, turn: null, news: null }; boards.lay(l); boards.v = null; } set.lay(boards, l); },
    tick: (dt, now) => {
      t += dt; if (!api.calm) water.time.value += dt; boards.tick(dt); acts.tick(dt); set.tick(dt, now);
      for (const b of boats.values()) {
        const k = Math.min(1, dt * (api.calm ? 99 : 12)), p = b.o.position; p.x += (b.to[0] - p.x) * k; p.z += (b.to[2] - p.z) * k; b.o.rotation.y += (b.turn - b.o.rotation.y) * k;
        b.dip += ((b.sunk ? 1 : 0) - b.dip) * Math.min(1, dt * 1.4); const bob = api.calm ? 0 : Math.sin(t * 1.5 + b.rock) * 0.02;
        p.y += (b.to[1] + bob - b.dip * b.low - p.y) * k; b.o.rotation.z = (api.calm ? 0 : Math.sin(t * 1.1 + b.rock) * 0.018) + b.dip * b.tip; b.o.rotation.x = (api.calm ? 0 : Math.cos(t * 1.3 + b.rock) * 0.03) + b.dip * 0.42;
      }
      for (const w of WHICH) { const f = flying[w]; if (!f) continue; const [x, z] = boards.cell(f.cell); f.k = Math.min(1, f.k + dt / 0.8); const e = f.k, far = 5 * (1 - e); f.o.position.set(x - far * 0.4, 1.15 + Math.sin(e * Math.PI) * 1.6 + (api.calm ? 0 : Math.sin(t * 3) * 0.08), z + far); f.o.rotation.y = t; }
      if (pick.visible) { const s = api.calm ? 1 : 1 + Math.sin(t * 4) * 0.03; pick.scale.set(s, 1, s); }
    },
  };
}

// The bright look: a lagoon ------------------------------------------------------------------------------------
function lagoon(stage: Stage<GridApi>, water: Water): Setting {
  const { kit, scene } = stage, out = new T.Mesh(kit.keep(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2)), water.mat({ deep: '#19b8cf', pale: '#5fe3d6', net: 0.42, netColour: '#e9fffb', size: 0.62, wave: 0.7 })); out.position.y = -0.28; out.receiveShadow = true; scene.add(out);
  stage.light('#fff3d6', 2.5, [-7, 16, 8], '#eafcff', '#7fd8cf', 1.25, 17);
  const float = [kit.toy('#ff5f6d'), kit.toy('#fffaf0')], rope = kit.mat('#ffe2a6', { rough: 0.9, coat: 0 }), chalk = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.35, opacity: 0.55 });
  const island = (palm: boolean, look: Parameters<Kit['pal']>[0]) => {
    const sand = group(mesh(kit.sph, kit.mat('#ffe3a3', { rough: 1, coat: 0 }), 0, -0.1, 0, [1.55, 0.42, 1.3]), mesh(kit.sph, kit.mat('#7ccf5b', { rough: 0.9, coat: 0, sheen: '#e9ffb0' }), -0.1, 0.12, -0.2, [1.08, 0.32, 0.82])), pal = kit.pal(look), hat = group(mesh(kit.cyl(0.3, 0.33, 0.14), kit.toy('#fffaf0')), mesh(kit.cyl(0.35, 0.33, 0.07), kit.toy('#2f5fbf'), 0, -0.06, 0), mesh(kit.ball, kit.toy('#ffd23e'), 0, -0.05, 0.33, 0.055));
    hat.position.set(0, 1.18, 0.02); hat.rotation.x = -0.1; pal.add(hat); pal.position.set(0.1, 0.34, 0.12); const g = group(sand, pal);
    if (palm) { const trunk = new T.CatmullRomCurve3([new T.Vector3(-0.55, 0.3, -0.35), new T.Vector3(-0.62, 0.95, -0.4), new T.Vector3(-0.95, 1.6, -0.5)]); g.add(mesh(kit.keep(new T.TubeGeometry(trunk, 16, 0.085, 10)), kit.mat('#b27a48', { rough: 0.9, coat: 0 }))); for (let i = 0; i < 9; i++) { const o = mesh(frond(kit), kit.mat(i % 2 ? '#34a862' : '#4cc474', { rough: 0.75, coat: 0, sheen: '#e4ffb8', double: true }), -0.95, 1.6 + (i % 2) * 0.05, -0.5); o.rotation.y = (i / 9) * 6.283 + (i % 2) * 0.1; o.scale.setScalar(i % 2 ? 1 : 0.88); g.add(o); } g.add(mesh(kit.ball, kit.toy('#8a5630'), -0.85, 1.5, -0.38, 0.11)); }
    pal.arms('down'); return { g, pal, t: 9, is: 'still' as 'happy' | 'oh' | 'still' };
  };
  const mine = island(false, { body: '#ff8a5c', belly: '#ffe3cc', ears: 'cat', scarf: '#2f9bff' }), theirs = island(true, { body: '#8f7bf2', belly: '#e9e2ff', ears: 'bunny', scarf: '#ffd23e' }), who = { mine, theirs };
  // The picture is seen from above, so they lean back to look up at the person playing.
  for (const x of [mine, theirs]) { x.pal.rotation.x = -0.92; x.pal.position.z = 0.42; scene.add(x.g); }
  const ducks = [0, 1, 2].map((i) => { const d = kit.bake(group(mesh(kit.sph, kit.toy('#ffd23e'), 0, 0.16, 0, [0.34, 0.24, 0.26]), mesh(kit.sph, kit.toy('#ffd23e'), -0.2, 0.46, 0, 0.19), mesh(kit.cone(0.07, 0.16, 12), kit.toy('#ff8a2b'), -0.42, 0.44, 0).rotateZ(Math.PI / 2), mesh(kit.ball, kit.mat('#1d1a22'), -0.33, 0.52, 0.1, 0.03), mesh(kit.ball, kit.mat('#1d1a22'), -0.33, 0.52, -0.1, 0.03))); scene.add(d); return { d, x: 0, z: 0, i }; });
  let t = 0;
  return {
    high: 0.62, drops: { colour: '#e8fdff', burst: ['#ff5f8a', '#ffd23e', '#ffffff'] },
    water: (w) => w.mat({ deep: '#0f8fd0', pale: '#35bdea', net: 0.2, netColour: '#c9f6ff', size: 0.9, wave: 0.8 }),
    frame: (rows, cols) => {
      const g = group(), a = cols / 2 + 0.06, b = rows / 2 + 0.06;
      for (const s of [-1, 1]) { const x = mesh(kit.cap(0.045, cols, 8), rope, 0, 0.02, s * b), z = mesh(kit.cap(0.045, rows, 8), rope, s * a, 0.02, 0); x.rotation.z = Math.PI / 2; z.rotation.x = Math.PI / 2; g.add(x, z); }
      let n = 0; const put = (x: number, z: number) => g.add(mesh(kit.sph, float[n++ % 2], x, 0.03, z, 0.12)); for (let i = 0; i < cols * 2; i++) { put(-a + (i * 2 * a) / (cols * 2), -b); put(a - (i * 2 * a) / (cols * 2), b); } for (let i = 0; i < rows * 2; i++) { put(a, -b + (i * 2 * b) / (rows * 2)); put(-a, b - (i * 2 * b) / (rows * 2)); }
      return group(kit.bake(g), lines(kit, rows, cols, 0.035, chalk, 0.02));
    },
    miss: () => { const o = mesh(kit.ring(0.21, 0.075), kit.toy('#ffffff')); o.rotation.x = Math.PI / 2; return group(o, ...[0, 1, 2, 3].map((i) => { const b = mesh(kit.box(0.09, 0.165, 0.165, 0.03), kit.toy('#58b7f2'), Math.cos((i * Math.PI) / 2) * 0.21, 0, Math.sin((i * Math.PI) / 2) * 0.21); b.rotation.y = -(i * Math.PI) / 2 + Math.PI / 2; return b; })); },
    hit: () => { const o = kit.star(0.4, '#ff4f6d', 0.25), m = o.material; void m; o.material = kit.toy('#ff3f63', { glow: '#ff1f4f', glowBy: 0.25 }); o.rotation.x = -Math.PI / 2; const c = kit.star(0.19, '#ffd23e', 0.5); c.rotation.x = -Math.PI / 2; c.position.y = 0.09; return group(o, c); },
    shut: () => { const m = kit.mat('#ffffff', { rough: 1, coat: 0, opacity: 0.75 }), a = mesh(kit.box(0.6, 0.03, 0.09, 0.012), m), b = mesh(kit.box(0.6, 0.03, 0.09, 0.012), m); a.rotation.y = 0.785; b.rotation.y = -0.785; a.castShadow = b.castShadow = false; return group(a, b); },
    shot: () => { const m = kit.keep(new T.MeshPhysicalMaterial({ color: '#ff5f8a', roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.86 })); return group(mesh(kit.sph, m, 0, 0, 0, [0.34, 0.38, 0.34]), mesh(kit.cone(0.07, 0.1, 12), kit.toy('#ff3f73'), 0, 0.4, 0).rotateX(Math.PI), mesh(kit.ball, kit.mat('#ffffff', { glow: '#ffffff', glowBy: 0.8 }), -0.14, 0.14, 0.24, [0.07, 0.1, 0.05])); },
    pick: () => frameOf(kit, kit.mat('#ffd23e', { rough: 0.4, coat: 0.6, glow: '#ffb000', glowBy: 0.45 }), 0.09),
    mood: (w, is) => { who[w].is = is; who[w].t = 0; who[w].pal.arms(is === 'happy' ? 'up' : is === 'oh' ? 'hold' : 'down'); },
    lay: (b, l) => {
      // The captains stand in the corners that the boards and the controls leave free.
      const u = b.unit, wide = l.how === 'wide', size = u * (wide ? 58 : 34), put = (o: T.Object3D, x: number, y: number, s = size) => { const p = b.point(x, y); o.position.set(p.x, -0.2, p.z); o.scale.setScalar(s); };
      const s = l.small, right = s.x + s.w, room = wide ? l.w - right : 0; void room;
      if (wide) { put(mine.g, l.side.x + 20 > 96 ? (l.side.x - 4) / 2 + 6 : 40, l.h - 74); put(theirs.g, l.big.x + l.big.w + 62, l.plate.y + l.plate.h + 58); theirs.g.visible = l.w - l.big.x - l.big.w > 120; mine.g.visible = l.side.x > 84; }
      else { put(mine.g, 40, l.h - 30, u * 30); put(theirs.g, l.w - 62, l.acts.y + 44, u * 40); mine.g.visible = false; theirs.g.visible = l.how === 'tall' && l.acts.h > 250; }
      ducks.forEach((d, i) => { const p = b.point(l.w * [0.05, 0.96, 0.6][i], l.h * [0.42, 0.62, 0.985][i]); d.x = p.x; d.z = p.z; d.d.scale.setScalar(u * (wide ? 40 : 24)); d.d.visible = wide || i < 1; });
    },
    tick: (dt, now) => {
      t += dt; const calm = stage.api.calm; if (calm) return;
      for (const x of [mine, theirs]) { x.t += dt; const jump = x.is === 'happy' && x.t < 2 ? Math.abs(Math.sin(x.t * 6)) * 0.35 : 0; x.pal.position.y = 0.34 + jump; x.pal.scale.y = 1 + Math.sin(t * 2.2 + (x === mine ? 0 : 1)) * 0.015; x.pal.rotation.z = x.is === 'oh' && x.t < 1.4 ? Math.sin(x.t * 22) * 0.07 : 0; x.pal.blink(Math.sin(t * 0.9 + (x === mine ? 0 : 2)) > 0.985 ? 0.12 : 1); if (x.t > 2.6 && x.is !== 'still') { x.is = 'still'; x.pal.arms('down'); } }
      ducks.forEach((d) => { d.d.position.set(d.x + Math.sin(now * 0.3 + d.i * 2) * 0.2, -0.24 + Math.sin(now * 1.6 + d.i) * 0.03, d.z + Math.cos(now * 0.24 + d.i) * 0.15); d.d.rotation.y = Math.sin(now * 0.2 + d.i * 3) * 0.6 + d.i; d.d.rotation.z = Math.sin(now * 1.4 + d.i) * 0.06; });
    },
  };
}
/** One leaf of a palm: long, with a notched edge, folded along its middle and hanging down at the end. */
function frond(kit: Kit) {
  const s = new T.Shape(), n = 7, long = 1.1; s.moveTo(0, 0);
  for (let i = 1; i <= n; i++) { const u = i / n, w = 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) + 0.015; s.lineTo(u * long, w); if (i < n) s.lineTo(u * long - 0.05, w * 0.62); }
  s.lineTo(long * 1.06, 0); for (let i = n; i >= 1; i--) { const u = i / n, w = 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) + 0.015; if (i < n) s.lineTo(u * long - 0.05, -w * 0.62); s.lineTo(u * long, -w); }
  const g = new T.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, steps: 1 }); g.rotateX(-Math.PI / 2); const v = g.attributes.position;
  for (let i = 0; i < v.count; i++) { const x = v.getX(i) / long; v.setY(i, v.getY(i) + 0.32 * x - 0.62 * x * x - Math.abs(v.getZ(i)) * 0.55); } g.computeVertexNormals(); return kit.keep(g);
}
/** Four corners round a square. */
function frameOf(kit: Kit, m: T.Material, thick: number) {
  const g = group(); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(kit.box(0.34, 0.05, thick, 0.02), m, x * 0.34, 0, z * 0.48), mesh(kit.box(thick, 0.05, 0.34, 0.02), m, x * 0.48, 0, z * 0.34));
  const b = kit.bake(g); b.traverse((o) => { o.castShadow = false; }); return group(b);
}

// The grown-up look: a chart table at night --------------------------------------------------------------------
function chartTable(stage: Stage<GridApi>, water: Water): Setting {
  void water; const { kit, scene } = stage, brass = metal(kit, '#c79a4e', 0.3), dull = metal(kit, '#8e6a35', 0.45);
  const top = new T.Mesh(kit.keep(new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2)), kit.keep(new T.MeshStandardMaterial({ map: woodgrain(kit), roughness: 0.42, envMapIntensity: 0.9 }))); top.position.y = -0.3; top.receiveShadow = true; scene.add(top);
  scene.add(new T.HemisphereLight('#8fa6c8', '#2a1b12', 0.5));
  const light = spot(stage, '#ffd9a0', 500, [-6, 17, -5], [0, 0, 0], 0.72, 0.9), glow = lamp(stage, '#9cc4ff', 30, [9, 9, 9], 34);
  // What lies on the table: a pair of compasses, a rule, a compass and a rolled chart.
  const compass = kit.bake(group(mesh(kit.cyl(1, 1.06, 0.26, 48), brass, 0, 0.13, 0), mesh(kit.cyl(0.86, 0.86, 0.02, 48), kit.mat('#efe4cc', { rough: 0.8, coat: 0 }), 0, 0.262, 0), mesh(kit.ring(0.9, 0.05), brass, 0, 0.28, 0).rotateX(Math.PI / 2), ...Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.283, o = mesh(kit.box(i % 4 ? 0.08 : 0.16, 0.01, 0.022, 0.003), kit.mat('#3a2a1c'), Math.cos(a) * 0.72, 0.278, Math.sin(a) * 0.72); o.rotation.y = -a; return o; })));
  const needle = group(mesh(kit.cone(0.07, 0.6, 4), kit.mat('#a02a22', { rough: 0.3 }), 0, 0, -0.3, [1, 1, 0.3]).rotateX(-Math.PI / 2), mesh(kit.cone(0.07, 0.6, 4), kit.mat('#23262e', { rough: 0.3 }), 0, 0, 0.3, [1, 1, 0.3]).rotateX(Math.PI / 2), mesh(kit.ball, brass, 0, 0.02, 0, 0.06)); needle.position.y = 0.32; const dial = group(compass, needle); scene.add(dial);
  const leg = (s: number) => { const o = group(mesh(kit.cyl(0.055, 0.02, 2.5, 12), brass, 0, -1.25, 0), mesh(kit.cone(0.02, 0.2, 10), kit.mat('#c9ced6', { rough: 0.2 }), 0, -2.58, 0).rotateX(Math.PI)); o.rotation.z = s * 0.24; return o; }, dividers = kit.bake(group(leg(-1), leg(1), mesh(kit.cyl(0.14, 0.14, 0.16, 24), brass).rotateX(Math.PI / 2), mesh(kit.cap(0.05, 0.2, 10), brass, 0, 0.24, 0))); dividers.rotation.set(-Math.PI / 2, 0, 0.6); const pair = group(dividers); scene.add(pair);
  const paper = kit.mat('#e6d8b8', { rough: 0.95, coat: 0 }), roll = kit.bake(group(mesh(kit.cyl(0.3, 0.3, 5, 32), paper), mesh(kit.cyl(0.31, 0.31, 0.14, 32), kit.mat('#7c1f22', { rough: 0.7 })), mesh(kit.ring(0.2, 0.012), kit.mat('#b7a47c'), 0, 2.5, 0).rotateX(Math.PI / 2), mesh(kit.ring(0.12, 0.012), kit.mat('#b7a47c'), 0, 2.5, 0).rotateX(Math.PI / 2))); roll.rotation.z = Math.PI / 2; const chart = group(roll); scene.add(chart);
  let t = 0, swing = 0;
  return {
    high: 0.5, drops: { colour: '#bfe0f0', burst: ['#ffb45e', '#ff8a3c', '#ffe0a8'] },
    water: (w) => w.mat({ deep: '#052334', pale: '#12566f', size: 0.8, wave: 1.9, crisp: 0, glint: 0.12, rough: 0.36 }),
    frame: (rows, cols) => {
      const g = group(), a = cols / 2, b = rows / 2;
      for (const s of [-1, 1]) g.add(mesh(kit.box(cols + 0.44, 0.3, 0.2, 0.05), brass, 0, 0.02, s * (b + 0.12)), mesh(kit.box(0.2, 0.3, rows + 0.44, 0.05), brass, s * (a + 0.12), 0.02, 0), mesh(kit.box(cols + 0.8, 0.12, 0.14, 0.04), dull, 0, -0.12, s * (b + 0.28)), mesh(kit.box(0.14, 0.12, rows + 0.8, 0.04), dull, s * (a + 0.28), -0.12, 0));
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(kit.sph, brass, x * (a + 0.12), 0.18, z * (b + 0.12), 0.09));
      return group(kit.bake(g), lines(kit, rows, cols, 0.018, kit.mat('#d8b06a', { rough: 0.5, coat: 0, glow: '#c08a3a', glowBy: 0.35, opacity: 0.62 }), 0.025));
    },
    miss: () => { const o = mesh(kit.ring(0.2, 0.035), kit.mat('#dfe9ee', { rough: 0.3, coat: 0.6, glow: '#9fc6d8', glowBy: 0.3 })); o.rotation.x = Math.PI / 2; return group(o, mesh(kit.ball, kit.mat('#dfe9ee', { rough: 0.3, glow: '#9fc6d8', glowBy: 0.3 }), 0, 0, 0, 0.05)); },
    hit: () => { const e = mesh(kit.sph, kit.mat('#ff8a34', { rough: 0.5, coat: 0, glow: '#ff5a10', glowBy: 1.15 }), 0, 0.1, 0, 0.13); e.castShadow = false; const c = mesh(kit.ring(0.2, 0.045), brass, 0, 0.03, 0); c.rotation.x = Math.PI / 2; const r = [0.785, -0.785].map((a) => { const b = mesh(kit.box(0.52, 0.03, 0.05, 0.012), kit.mat('#ffcf8a', { rough: 0.5, coat: 0, glow: '#ff8a2c', glowBy: 1 }), 0, 0.02, 0); b.rotation.y = a; b.castShadow = false; return b; }); return group(e, c, ...r); },
    shut: () => { const o = mesh(kit.box(0.86, 0.02, 0.86, 0.01), kit.mat('#3a2517', { rough: 0.6, coat: 0.3 })), s = mesh(kit.box(0.84, 0.024, 0.03, 0.008), dull); s.rotation.y = 0.785; return group(o, s); },
    shot: () => { const e = mesh(kit.sph, kit.mat('#fff0cf', { rough: 1, coat: 0, glow: '#ffb35a', glowBy: 2.6 }), 0, 0, 0, 0.15); e.castShadow = false; const l = new T.PointLight('#ffb765', 9, 6, 1.6); return group(e, l); },
    pick: () => frameOf(kit, kit.mat('#ffdf9c', { rough: 0.4, coat: 0, glow: '#ffbe55', glowBy: 1.2 }), 0.055),
    mood: () => { swing = 1; },
    lay: (b, l) => {
      const u = b.unit, put = (o: T.Object3D, x: number, y: number, s: number, turn: number) => { const p = b.point(x, y); o.position.set(p.x, -0.29, p.z); o.scale.setScalar(s); o.rotation.y = turn; }, wide = l.how === 'wide';
      put(dial, wide ? l.big.x + l.big.w + 62 : l.w - 30, wide ? l.h - 78 : l.h * 0.5, u * (wide ? 58 : 26), 0.3); dial.visible = wide && l.acts.x - l.big.x - l.big.w > 130;
      if (l.how === 'tall' && l.acts.h > 250) { put(dial, l.w - 62, l.acts.y + 56, u * 44, 0.3); dial.visible = true; }
      put(pair, wide ? l.side.x - 60 : 0, l.h * 0.62, u * 46, 0.5); pair.visible = wide && l.side.x > 120; put(chart, l.w * 0.78, 10, u * 64, -0.12); chart.visible = wide;
      const mid = b.point(l.big.x + l.big.w / 2, l.big.y + l.big.h * 0.45), wideOf = (l.big.w * u) / 2; light.intensity = l.how === 'tall' ? 280 : 500; light.target.position.copy(mid); light.position.set(mid.x - wideOf * 0.35, 17, mid.z - wideOf * 1.1); light.angle = clamp(Math.atan((wideOf * 1.9) / 17), 0.3, 1.1); light.target.updateMatrixWorld(); glow.position.set(mid.x + wideOf * 1.6, 8, mid.z + wideOf);
    },
    tick: (dt) => { t += dt; swing = Math.max(0, swing - dt * 0.6); if (!stage.api.calm) needle.rotation.y = -0.4 + Math.sin(t * 0.7) * 0.05 + Math.sin(t * 9) * 0.12 * swing; },
  };
}
function woodgrain(kit: Kit) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d')!, r = kit.r; x.fillStyle = '#4a2b1a'; x.fillRect(0, 0, 1024, 1024);
  for (let p = 0; p < 4; p++) { const y0 = p * 256; x.save(); x.beginPath(); x.rect(0, y0, 1024, 256); x.clip(); x.fillStyle = ['#4d2d1b', '#452717', '#523020', '#482a19'][p]; x.fillRect(0, y0, 1024, 256); for (let i = 0; i < 150; i++) { const y = y0 + r() * 256, a = 2 + r() * 9, f = 1 + Math.floor(r() * 2), o = r() * 6.28; x.strokeStyle = r() < 0.6 ? `rgba(24,11,5,${0.08 + r() * 0.2})` : `rgba(170,108,62,${0.04 + r() * 0.1})`; x.lineWidth = 0.6 + r() * 2.2; x.beginPath(); for (let k = 0; k <= 32; k++) { const u = k / 32; x.lineTo(u * 1024, y + Math.sin(u * 6.283 * f + o) * a); } x.stroke(); } x.restore(); x.fillStyle = 'rgba(12,5,2,.7)'; x.fillRect(0, y0, 1024, 2); }
  const t = kit.keep(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 5); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
