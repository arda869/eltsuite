import * as T from 'three';
import { coinsMove, STACKS, tableOf, TABLES, type Named, type Table } from '../coinsPlan';
import type { PrizeShape } from '../prizePlan';
import { full } from '../prizeRules';
import type { World } from '../world';
import { lamp, spot } from './adult';
import { metal } from './classic';
import { group, mesh, type Kit, type V3 } from './kit';
import { coin, shine, T0, text } from './prize';
import type { Stage } from './stage';

// Double or nothing: the coins on a table seen from the front (prizePlan.ts, coinsPlan.ts).

const Y0 = -1.9, G = Y0 + 0.3, R = 0.36, THIN = 0.085, none = { load: () => { /* The moment says it all. */ }, change: () => { /* The same. */ }, press: () => { /* Nothing here is pressed. */ } };
type Sign = T.Object3D & { say: (s: string) => void };
type Look = { gold: T.Material; ghost: T.Material; mine: Sign; more: Sign; kept: Sign; by: T.Object3D; chest: T.Object3D; full: T.Object3D; back: T.Object3D };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function table(stage: Stage, l: Look) {
  const { scene, kit, api } = stage, { v, tick } = coinsMove(api), one = coin(kit, R), poses = new Map<string, { p: T.Vector3; q: T.Quaternion }>(); let p: PrizeShape | null = null, t: Table = TABLES.all, x0 = 0, cam: { p: T.Vector3; q: T.Quaternion } | null = null, was = '';
  const pile = (n: number, m: T.Material) => { const g = new T.Group(); for (const [x, z, high] of STACKS[n]) for (let i = 0; i < high; i++) { const o = mesh(one, m, x * R * 2.15 + kit.rr(-1, 1) * 0.018, i * THIN, z * 0.8 + kit.rr(-1, 1) * 0.018); o.scale.y = THIN / T0; g.add(o); } const b = kit.bake(g); scene.add(b); return b; };
  const top = STACKS.length - 1, solid = [0, 1, 2].map(() => STACKS.map((_, n) => pile(n, l.gold))), pale = STACKS.map((_, n) => pile(n, l.ghost)); pale.forEach((g) => g.traverse((o) => { o.castShadow = false; }));
  const loose = Array.from({ length: 14 }, (_, i) => { const o = mesh(one, l.gold); o.scale.y = THIN / T0; o.visible = false; scene.add(o); return { o, x: (kit.r() - 0.5) * 2.4, z: 0.25 + kit.r() * 0.75, a: kit.rr(0, 6), b: i % 4 ? 0 : 0.5, d: kit.r() * 0.18 }; });
  scene.add(l.mine, l.more, l.kept, l.by, l.chest, l.full, l.back); const fun = kit.confetti(44, ['#ffc42e', '#ffe27a', '#f2b843']); scene.add(fun);
  const high = (n: number) => Math.max(...STACKS[Math.min(top, n)].map(([, , k]) => k)) * THIN;
  return { v, x0: () => x0, resize: (r: unknown) => { const n = r as PrizeShape; if (n.spots?.stand) p = n; }, tick: (dt: number, now: number) => {
    const name: Named = tableOf(p); tick(dt, name === 'all'); const s = p?.spots.stand, f = p?.frame; t = TABLES[name]; x0 = -t.w / 2;
    // The camera: the table's piece of the scene fills its place in the frame.
    const high0 = f && s && name !== 'all' ? Math.min(1, s.h / f.h) : 0, box = name === 'all' ? { left: 0.05, right: 0.95, top: 0.42, bottom: 1.0 } : { left: 0, right: 1, top: 0.5 - high0 / 2, bottom: 0.5 + high0 / 2 }, key = name + Math.round(high0 * 50);
    if (!poses.has(key)) { const pts: V3[] = [[x0, Y0, 0.9], [x0 + t.w, Y0 + (name === 'all' ? 2.2 : t.h), 0.9]]; stage.frame(pts, [0, 0.14, 1], box); poses.set(key, { p: stage.cam.position.clone(), q: stage.cam.quaternion.clone() }); }
    const to = poses.get(key)!, k = !cam || api.calm ? 1 : 1 - Math.exp(-dt * 8); cam = cam ? { p: cam.p.lerp(to.p, k), q: cam.q.slerp(to.q, k) } : { p: to.p.clone(), q: to.q.clone() }; stage.cam.position.copy(cam.p); stage.cam.quaternion.copy(cam.q); stage.cam.updateMatrixWorld();
    const X = (x: number) => x0 + x, put = (g: T.Object3D, x: number, size = 1, tall = 1) => { g.visible = size > 0.02; g.position.set(x, G, size < 1 ? -0.5 : 0); g.scale.set(size, size * tall, size); };
    solid.flat().forEach((g) => { g.visible = false; }); pale.forEach((g) => { g.visible = false; });
    const L = v.level, at = (n: number) => Math.min(top, n), e = v.away * v.away * (3 - 2 * v.away);
    put(solid[0][at(L)], lerp(X(t.main), X(t.next), e), 1, v.away > 0.99 ? Math.max(0.05, v.fill) : 1);
    // The piles before it, smaller each time. While the new one is still beside it, the one before is in its old place.
    if (L > 0) { const x = lerp(X(t.old[0]), X(t.main), e); put(solid[1][at(L - 1)], x, lerp(0.6, 1, e)); } if (L > 1) put(solid[2][at(L - 2)], lerp(X(t.old[1]), X(t.old[0]), e), lerp(0.48, 0.6, e));
    if (v.away < 0.05 || v.fill < 1) put(pale[at(L + (v.away > 0.5 ? 0 : 1))], X(t.next));
    // Lost: it falls over the cloth. Kept: it goes up, or into the chest.
    loose.forEach(({ o, x, z, a, b, d }, i) => { const n = Math.min(14, 2 ** Math.min(4, v.gone) + 2), q = api.calm ? 9 : v.lost; o.visible = v.lost < 90 && i < n; const u = Math.min(1, Math.max(0, (q - d) / 0.42)); o.position.set(X(t.main) + x * u, G + 0.02 + b * 0.1 + Math.sin(u * Math.PI) * 0.45 + (1 - u) * 0.3, z * u); o.rotation.set(b * 0.5 + (1 - u) * a, a, b * 0.4); });
    if (v.put < 0.7 && !api.calm) { const u = v.put / 0.7, g = solid[0][at(v.gone)], cx = t.chest === undefined ? X(t.main) + 1.2 * u : lerp(X(t.main), X(t.chest), u); g.visible = true; g.position.set(cx, G + Math.sin(Math.min(1, u) * (t.chest === undefined ? 1.57 : 3.1)) * 1.5, 0); g.scale.setScalar(1 - u * 0.65); }
    const word = [name, L, v.pile, v.kept].join(); if (word !== was) { was = word; l.mine.say(full(v.pile)); l.more.say(full(v.pile * 2)); l.kept.say(v.kept ? full(v.kept) : 'Kept: 0'); }
    const sign = (o: T.Object3D, q?: [number, number], lift = 0) => { o.visible = !!q; if (q) o.position.set(X(q[0]), G + q[1] + lift, 0.35); };
    const settled = v.away < 0.05; sign(l.mine, t.mine); if (t.mine && t.mine[1] > 1) l.mine.position.y = G + high(L) + 0.48; sign(l.more, settled || t.more[1] < 1 ? t.more : undefined); if (t.more[1] > 1) l.more.position.y = G + high(L + 1) + 0.48;
    if (!settled && t.mine && t.mine[1] > 1) l.mine.position.x = lerp(X(t.main), X(t.next), e);
    sign(l.kept, t.kept); l.chest.visible = l.full.visible = t.chest !== undefined; if (t.chest !== undefined) { l.chest.position.set(X(t.chest), G, -0.25); l.full.position.copy(l.chest.position); l.full.visible = v.kept > 0 || v.demo; }
    l.by.visible = settled; l.by.position.set(X(t.by), G + 0.36, 0.45); if (!api.calm) l.by.scale.setScalar(1 + Math.sin(now * 3) * 0.04);
    if (v.just) fun.at(X(t.next), G + high(L), 0.9, 0.9); fun.tick(dt);
  } };
}
const levelled = (kit: Kit, m: T.Material, w: number) => { const g = new T.Group(), c = coin(kit, 0.2); for (let i = 0; i < 34; i++) { const a = kit.rr(0, 6.28), d = Math.sqrt(kit.r()), o = mesh(c, m, Math.cos(a) * d * w * 0.4, (1 - d) * 0.2, Math.sin(a) * d * 0.28); o.rotation.set(kit.rr(-0.5, 0.5), 0, kit.rr(-0.5, 0.5)); g.add(o); } return kit.bake(g); };

/** Young learner: the coins lie on warm sand by the sea, and a friend minds them. */
export function youngCoins(stage: Stage): World {
  const { scene, kit, api } = stage;
  scene.add(kit.sky('#2a93e8', '#9fe0ff', '#fff0cf', { dir: [0.5, 0.35, -0.8], color: '#fff0c0', power: 0.7 })); scene.fog = new T.Fog('#c9efff', 40, 110); stage.light('#ffeec6', 3.1, [-6, 11, 8], '#cfeaff', '#e8c78a', 1.05, 12);
  const sea = mesh(kit.box(140, 0.4, 60, 0.05), kit.mat('#27b7d6', { rough: 0.25, coat: 1 }), 0, G - 0.32, -32), foam = mesh(kit.box(140, 0.1, 0.34, 0.05), kit.mat('#ffffff', { rough: 0.9, coat: 0 }), 0, G - 0.06, -2.1), sand = mesh(kit.box(90, 24, 5.4, 0.35), kit.mat('#ffdf9e', { rough: 1, coat: 0, sheen: '#fff6d8' }), 0, G - 12, 0); sea.castShadow = foam.castShadow = false; scene.add(sea, foam, sand);
  const cm = kit.cloudMat('#ffffff', 0.2); for (const [x, y, z, w] of [[-11, 5.6, -30, 3], [9, 6.6, -32, 3.4], [-1, 8, -34, 2.6]]) { const c = kit.cloud(cm, w); c.position.set(x, y, z); scene.add(c); }
  const still = new T.Group(), bark = kit.mat('#b07a48', { rough: 0.9, coat: 0 }), leaf = kit.mat('#3fb35e', { rough: 0.7, coat: 0.1, sheen: '#e2ffb0' }), frond = kit.keep(new T.SphereGeometry(1, 24, 10)); { const p = frond.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + 1) / 2; p.setXYZ(i, t * 2, p.getY(i) * 0.05 + Math.sin(t * 2.4) * 0.45 - t * t * 0.75, p.getZ(i) * 0.3 * Math.sin(Math.min(1, t * 1.15) * 3)); } frond.computeVertexNormals(); }
  for (const [x, z, s, lean] of [[-7.2, -1.9, 1.05, 0.1], [6.9, -1.9, 0.95, -0.1]]) { const g = new T.Group(); let X = 0; for (let k = 0; k < 11; k++) { X += lean * (0.2 + k * 0.06); g.add(mesh(kit.cyl(0.2 - k * 0.007, 0.25 - k * 0.008, 0.4, 16), bark, X, k * 0.36, 0)); } for (let k = 0; k < 9; k++) { const f = mesh(frond, leaf, X, 4.05, 0); f.rotation.y = (k / 9) * 6.283; g.add(f); } g.position.set(x, G - 0.1, z); g.scale.setScalar(s); still.add(g); } scene.add(kit.bake(still));
  const wood = kit.mat('#a8602f', { rough: 0.6 }), band = kit.toy('#ffc53d'), gold = shine(kit, '#ffc026', 0.2), chest = new T.Group(); chest.add(mesh(kit.box(1.36, 0.66, 0.8, 0.07), wood, 0, 0.33, 0)); for (const x of [-0.5, 0.5]) chest.add(mesh(kit.box(0.13, 0.7, 0.86, 0.03), band, x, 0.34, 0)); chest.add(mesh(kit.box(0.24, 0.26, 0.08, 0.04), band, 0, 0.44, 0.42)); const lid = mesh(kit.box(1.36, 0.12, 0.8, 0.05), wood, 0, 0.98, -0.52); lid.rotation.x = -1.2; chest.add(lid);
  const coinsIn = levelled(kit, gold, 1.36), heap = group(coinsIn); coinsIn.position.y = 0.64;
  const sign = (w: number, edge: string) => kit.sign({ w, h: 0.58, wood: '#fff4dc', edge, ink: '#43264a' }) as unknown as Sign;
  const by = group(mesh(kit.cyl(0.3, 0.3, 0.12, 40), kit.toy('#7a4bd6')), text(kit, '×2', 1, '#ffffff', 0.44, 0, 0, 0.07)); by.children[0].rotation.x = Math.PI / 2;
  const t = table(stage, { gold, ghost: kit.keep(new T.MeshPhysicalMaterial({ color: '#fff3c4', transparent: true, opacity: 0.42, roughness: 0.4, emissive: '#ffd34a', emissiveIntensity: 0.12, depthWrite: false })), mine: sign(1.45, '#ff8a3c'), more: sign(1.85, '#c9a878'), kept: sign(1.3, '#35b26b'), by, chest: kit.bake(chest), full: heap, back: new T.Group() });
  const hero = kit.pal({ body: '#3cc48d', belly: '#eafff2', ears: 'horn', scarf: '#ff5f6d' }); hero.scale.setScalar(0.62); scene.add(hero);
  let seen: PrizeShape | null = null;
  return { ...none, resize: (r) => { t.resize(r); if ((r as PrizeShape).spots?.stand) seen = r as PrizeShape; }, tick: (dt, now) => {
    t.tick(dt, now); const v = t.v, n = tableOf(seen), T1: Table = TABLES[n]; hero.visible = n === 'one' || n === 'all'; hero.position.set(t.x0() + (n === 'one' ? 0.42 : T1.old[1] - (n === 'all' ? 0.85 : 0)), G + (api.calm ? 0 : Math.abs(Math.sin(now * 3)) * (v.lost < 90 ? 0.01 : 0.05)), -0.35); hero.rotation.y = 0.45;
    hero.arms(v.won < 1.6 ? 'up' : v.lost < 90 ? 'down' : 'cheer'); hero.look(0.6, v.lost < 90 ? -0.6 : 0.2);
  } };
}

/** Adult: a green cloth in a bank, with the vault's door behind it and a small safe for what is kept. */
export function adultCoins(stage: Stage): World {
  const { scene, kit } = stage; scene.background = new T.Color('#0c1a1b'); stage.light('#ffe9cc', 0.85, [-5, 10, 9], '#a9c6c8', '#33271c', 0.9, 13);
  const steel = metal(kit, '#5f7072', 0.4, 4, 0.04), brass = metal(kit, '#d9a550', 0.26, 6, 0.14), gold = metal(kit, '#f2b843', 0.24, 6, 0.24), wall = new T.Group(), door = new T.Group();
  wall.add(mesh(kit.box(60, 34, 0.3, 0.02), kit.mat('#16393a', { rough: 0.8, coat: 0.1 }), 0, 6, -4.6)); for (let i = -6; i <= 6; i++) { if (Math.abs(i) < 2) continue; wall.add(mesh(kit.box(0.1, 30, 0.08, 0.02), kit.mat('#1f4d4d', { rough: 0.6, coat: 0.3 }), i * 2.1, 6, -4.4)); for (let k = 0; k < 9; k++) wall.add(mesh(kit.ball, brass, i * 2.1, G + 0.3 + k * 0.9, -4.34, 0.055)); }
  const disc = (r: number, d: number, m: T.Material, z: number) => { const x = mesh(kit.cyl(r, r, d, 72), m, 0.4, G + 3.1, z); x.rotation.x = Math.PI / 2; door.add(x); }; disc(3.1, 0.4, steel, -4.3); disc(2.75, 0.2, kit.mat('#24494a', { rough: 0.5, coat: 0.5 }), -4.05); disc(1.7, 0.14, steel, -3.95); disc(0.42, 0.3, brass, -3.85); door.add(mesh(kit.ring(3.1, 0.07), brass, 0.4, G + 3.1, -4.08), mesh(kit.ring(1.05, 0.06), brass, 0.4, G + 3.1, -3.7));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; door.add(mesh(kit.ball, brass, 0.4 + Math.cos(a) * 2.25, G + 3.1 + Math.sin(a) * 2.25, -3.93, 0.09)); } for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3, s = mesh(kit.cap(0.06, 1, 14), brass, 0.4 + Math.cos(a) * 0.6, G + 3.1 + Math.sin(a) * 0.6, -3.7); s.rotation.z = a - Math.PI / 2; door.add(s); }
  wall.add(mesh(kit.box(60, 20, 4.4, 0.06), kit.mat('#3b2417', { rough: 0.35, coat: 0.7 }), 0, G - 10.06, 0), mesh(kit.box(60, 0.08, 4.36, 0.02), kit.mat('#257058', { rough: 0.85, coat: 0, sheen: '#a6e6c4' }), 0, G - 0.04, 0), mesh(kit.box(60, 0.05, 0.06, 0.02), brass, 0, G - 0.02, 2.2)); scene.add(kit.bake(wall)); const vault = kit.bake(door); scene.add(vault);
  lamp(stage, '#57d6ca', 9, [0.4, G + 6.4, -2], 10); spot(stage, '#ffe2b4', 130, [0.5, 9, 6], [0.5, G, 0], 0.5, 0.9);
  const plate = (w: number, face: string, ink: string) => { const g = group(mesh(kit.box(w + 0.08, 0.62, 0.1, 0.03), brass), mesh(kit.box(w, 0.54, 0.13, 0.02), kit.mat(face, { rough: 0.45, coat: 0.4, glow: face, glowBy: 0.45 }))), t = text(kit, '', w / 0.5, ink, w * 0.94, 0, 0, 0.075); g.add(t); return Object.assign(g, { say: (s: string) => t.set(s) }) as Sign; };
  const safe = new T.Group(), dark = kit.mat('#2b4a4b', { rough: 0.45, coat: 0.6 }); safe.add(mesh(kit.box(1.3, 1.1, 0.9, 0.06), dark, 0, 0.57, 0), mesh(kit.box(1.08, 0.88, 0.08, 0.03), steel, 0, 0.57, 0.46), mesh(kit.ring(0.24, 0.035), brass, -0.12, 0.57, 0.56), mesh(kit.ball, brass, -0.12, 0.57, 0.55, 0.09), mesh(kit.box(0.06, 0.3, 0.1, 0.02), brass, 0.36, 0.57, 0.54)); for (const a of [0.4, 2.5, 4.6]) { const s = mesh(kit.cap(0.025, 0.42, 8), brass, -0.12, 0.57, 0.56); s.rotation.z = a; safe.add(s); }
  const heap = new T.Group(); { const c = coin(kit, 0.2); for (let i = 0; i < 9; i++) { const o = mesh(c, gold, -0.4 + (i % 5) * 0.2 + kit.rr(-0.03, 0.03), 0.02 + Math.floor(i / 5) * 0.09, 0.78 + (i % 2) * 0.12); o.scale.y = 0.7; heap.add(o); } }
  const by = group(mesh(kit.cyl(0.3, 0.3, 0.1, 48), shine(kit, '#d9a34a')), text(kit, '×2', 1, '#1d1410', 0.44, 0, 0, 0.06)); by.children[0].rotation.x = Math.PI / 2;
  const t = table(stage, { gold, ghost: kit.keep(new T.MeshPhysicalMaterial({ color: '#ffe6a8', transparent: true, opacity: 0.24, roughness: 0.1, emissive: '#ffc24a', emissiveIntensity: 0.4, depthWrite: false })), mine: plate(1.45, '#ffdf9e', '#241606'), more: plate(1.85, '#12302f', '#fff0d2'), kept: plate(1.3, '#1f5c49', '#fff0d2'), by, chest: kit.bake(safe), full: kit.bake(heap), back: new T.Group() });
  return { ...none, resize: (r) => { t.resize(r); vault.visible = (r as PrizeShape).open !== false; }, tick: t.tick };
}

