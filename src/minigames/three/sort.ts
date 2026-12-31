import * as T from 'three';
import { beltSeconds, beltX, FIELD, groupAt, groupsOf } from '../more';
import { baseOf, mix, wordsOf } from '../rules';
import type { Hit, World } from '../world';
import { at, clamp, COLOURS, ease, group, mesh, type Sign, type V3 } from './kit';
import { hitOf, stand, teller } from './pick';
import type { Stage } from './stage';

// Speed sort: a parcel with a word comes along the belt, and goes to the truck of its group. The belt runs the same in
// every dress (depot.ts is the grown-up one).

const TRUCK = [COLOURS[0], COLOURS[3], COLOURS[2], COLOURS[1]], BELT = 2.36, PARCEL = { w: 6.2, h: 1.84 };

/** Where the trucks stand, and how large they are: one or two rows, the nearer one lower. */
export type Plan = { groups: string[]; rows: number; rowY: number[]; wide: number; base: number; cab: number; bed: number; side: number; at: V3[] };
/** What the yard looks like. Nothing here moves a word. */
export type Yard = {
  /** Each truck in its place, with the name of its group on it. glad: it has just got a right word. */
  trucks: { g: T.Group; glad: (yes: boolean) => void }[];
  parcel: T.Group; sign: Sign; party?: string[];
  /** The belt has moved this far. */
  roll: (x: number) => void; tick: (dt: number, t: number) => void;
};
export { BELT, PARCEL };

function street(stage: Stage, { groups, rows, rowY, wide, base, cab, bed, side, at: place }: Plan): Yard {
  const { kit, scene, api } = stage;
  scene.add(kit.sky('#3f8df0', '#ffe3c4', '#ffd3b5', { dir: [0.45, 0.3, -0.85], color: '#fff0c0', power: 0.7 }));
  scene.fog = new T.Fog('#ffe2cc', 26, 90);
  // The town behind, with lit windows.
  const wall = ['#ffb7a8', '#ffd98f', '#a9dfc4', '#a8cdfa', '#d3bcf7', '#ffc3dc'], lit = kit.mat('#fff6d8', { glow: '#ffd98a', glowBy: 0.35 });
  for (const [z, y, s] of [[-14, -5, 1.15], [-23, -4.4, 1.6]]) for (let i = -8; i <= 8; i++) {
    const h = kit.rr(6, 10.5) * s, w = kit.rr(2, 2.7) * s, c = wall[(i + 18 + (z < -15 ? 3 : 0)) % 6], b = group(mesh(kit.box(w, h, 2, 0.28), kit.mat(c, { rough: 0.8 }), 0, h / 2, 0));
    if (i % 3 === 0) { const roof = mesh(kit.cone(w * 0.74, 1.3 * s, 4), kit.mat('#ff7d6b'), 0, h + 0.6 * s, 0); roof.rotation.y = Math.PI / 4; b.add(roof); }
    else if (i % 3 === 1) b.add(mesh(kit.ball, kit.mat('#5fb6c9'), 0, h - 0.05, 0, w * 0.42));
    for (let a = 0; a < Math.floor(h / 1.5) - 1; a++) for (const q of [-1, 1]) b.add(mesh(kit.box(w * 0.22, 0.6, 0.08, 0.06), lit, q * w * 0.22, h - 1 - a * 1.45, 1));
    scene.add(at(kit.bake(b), i * 2.9 * s + (z < -15 ? 1.6 : 0), y, z));
  }
  const cm = kit.cloudMat('#fffaf4'), clouds = ([[-9, 9, -40, 3.4], [9, 12, -44, 4], [0, 18, -46, 3], [-13, 22, -48, 4]] as [number, number, number, number][]).map(([x, y, z, w]) => at(kit.cloud(cm, w, 7), x, y, z)); scene.add(...clouds);
  stage.light('#fff0d8', 3, [-5, 11, 11], '#d9ecff', '#d7b98f', 1.1, 12);

  // The yard the trucks stand in.
  const grass = kit.mat('#8fcf7a', { rough: 1, coat: 0 }), road = kit.mat('#737893', { rough: 0.9, coat: 0 }), line = kit.mat('#fff2d8', { rough: 1, coat: 0 });
  rowY.forEach((y, r) => {
    const z = r - rows + 1, near = r === rows - 1;
    scene.add(near ? mesh(kit.box(90, 1, 20, 0.05), grass, 0, y - 0.52, 8.2) : mesh(kit.box(90, 3.2, 3, 0.08), grass, 0, y - 1.62, z * 1.6 - 0.5), mesh(kit.box(90, 0.1, 1.9, 0.04), road, 0, y, z * 1.6 + 0.02));
    for (let i = -14; i <= 14; i++) scene.add(mesh(kit.box(0.9, 0.03, 0.1, 0.01), line, i * 2.2, y + 0.055, z * 1.6 + 0.82));
  });
  for (let i = -9; i <= 9; i++) { const b = kit.bake(i % 2 ? kit.tree('#58b95a', 1) : kit.pine('#3da577', 1)); b.scale.setScalar(1.7); scene.add(at(b, i * 2.5, rowY[0] - 0.1, -3.4)); }

  scene.add(kit.grass(kit.fine ? 900 : 400, () => { const z = kit.rr(1.4, 9.4); return [kit.rr(-14, 14), rowY[rows - 1], z < 5.4 ? z : z + 2.3]; }, '#79bf63'));
  for (let i = 0; i < 40; i++) scene.add(at(kit.bake(kit.flower(['#ff6f9f', '#ffffff', '#ffd23e', '#9d86ff'][i % 4], 1.3)), i % 2 ? kit.rr(-10, 10) : kit.rr(-3, 3), rowY[rows - 1], i % 2 ? kit.rr(1.6, 5.2) : kit.rr(8, 10.5)));
  // What a tall phone shows above and below the frame: balloons and clouds, and a street with small cars.
  for (let i = 0; i < 7; i++) { const c = at(kit.cloud(cm, kit.rr(2.8, 4.6), 7), [-11, 12, 2, -16, 15, -5, 9][i], 25 + i * 4, -46); clouds.push(c); scene.add(c); }
  for (const [x, y, z, s, c] of [[-7, 13.5, -34, 1.5, '#ff5f6d'], [9, 19, -40, 1.7, '#ffa62b'], [-9, 30, -44, 1.6, '#a066ff'], [5, 38, -46, 1.5, '#35c26b']] as [number, number, number, number, string][]) { const b = group(mesh(kit.sph, kit.toy(c), 0, 0, 0, [1.15, 1.35, 1.15]), mesh(kit.cone(0.34, 0.5), kit.toy(c), 0, -1.35, 0), mesh(kit.box(0.5, 0.4, 0.5, 0.1), kit.mat('#a86c3e'), 0, -2, 0)); b.children[1].rotation.x = Math.PI; b.scale.setScalar(s); at(b, x, y, z); clouds.push(b); scene.add(b); }
  const low = rowY[rows - 1]; scene.add(mesh(kit.box(90, 0.06, 1.9, 0.02), road, 0, low + 0.02, 6.6)); for (let i = -14; i <= 14; i++) scene.add(mesh(kit.box(0.6, 0.02, 0.07, 0.01), line, i * 1.6, low + 0.06, 6.6));
  // Two who wait to cross, and bushes.
  const near = (['bunny', 'cat'] as const).map((ears, i) => { const p = kit.pal({ ears, body: ['#ffd34f', '#ff8a5c'][i], belly: '#fff6ea', scarf: ['#2f9bff', '#35c26b'][i] }); p.scale.setScalar(0.72); p.arms(i ? 'cheer' : 'up'); scene.add(at(p, [-1.35, 0.95][i], low, 8.1)); return p; });
  const leaf = kit.mat('#5fb95c', { rough: 0.8, coat: 0, sheen: '#eaffc4' }); for (const [x, z, s] of [[-2.3, 8.6, 0.5], [2.2, 8.4, 0.55], [-0.4, 9.9, 0.4], [1.9, 5, 0.5], [-2.6, 4.7, 0.55], [6, 5, 0.6], [-6.4, 5.2, 0.6]]) scene.add(kit.bake(group(mesh(kit.sph, leaf, x, low + s * 0.5, z, s), mesh(kit.sph, leaf, x + s * 0.8, low + s * 0.35, z, s * 0.7), mesh(kit.sph, leaf, x - s * 0.8, low + s * 0.4, z + 0.05, s * 0.75))));
  const cars = ([['#ff6fb5', 1, 6.15], ['#ffa62b', 1, 6.15], ['#16c2c2', -1, 7.05], ['#a066ff', -1, 7.05]] as [string, number, number][]).map(([c, dir, z], i) => {
    const g = group(mesh(kit.box(1.25, 0.34, 0.62, 0.12), kit.toy(c), 0, 0.33, 0), mesh(kit.box(0.68, 0.34, 0.54, 0.13), kit.mat('#d6f1ff', { rough: 0.15 }), -0.06, 0.6, 0), mesh(kit.box(0.6, 0.07, 0.5, 0.03), kit.toy(c), -0.06, 0.79, 0));
    for (const x of [-0.38, 0.38]) { const w = mesh(kit.cyl(0.16, 0.16, 0.7, 18), kit.mat('#2f3146'), x, 0.17, 0); w.rotation.x = Math.PI / 2; g.add(w); }
    const b = kit.bake(g); b.rotation.y = dir > 0 ? 0 : Math.PI; at(b, [-1.2, 0.9, 5, -4.4][i], low + 0.05, z, b.rotation.y); scene.add(b); return { b, dir, x: [-1.2, 0.9, 5, -4.4][i] };
  });
  // The belt goes on past the edges of the picture.
  const grey = kit.mat('#4b4f66', { rough: 0.7 }), rib = kit.mat('#7c82a3'), belt = group(mesh(kit.box(90, 0.42, 1.5, 0.18), grey), mesh(kit.box(90, 0.24, 1.62, 0.1), kit.toy('#ffc94a'), 0, -0.3, 0)), ribs = new T.Group();
  for (let i = -30; i <= 30; i++) ribs.add(mesh(kit.box(0.1, 0.1, 1.42, 0.03), rib, i * 1.1, 0.19, 0));
  belt.add(ribs); belt.position.set(0, BELT, -0.3); scene.add(belt);
  for (const x of [-21, -7.2, 7.2, 21]) scene.add(mesh(kit.box(0.5, 6, 0.5, 0.1), kit.mat('#ff8f5c'), x, BELT - 3.2, -1.5));

  const trucks = groups.map((name, i) => {
    const col = TRUCK[i], wheel = 0.36;
    const g = group(), left = -wide / 2, board = kit.sign({ w: bed - 0.12, h: side - 0.12, wood: '#fffaf0', edge: col, ink: '#1d1440' }); board.say(name); board.position.set(left + bed / 2, base + side / 2, 0.62);
    g.add(mesh(kit.box(wide * 0.98, 0.24, 1.1, 0.08), kit.mat('#3b3e55'), 0, base - 0.05, 0), board, mesh(kit.box(bed, side * 0.94, 0.12, 0.05), kit.toy(col), left + bed / 2, base + side / 2, -0.55), mesh(kit.box(0.12, side * 0.94, 1.15, 0.05), kit.toy(col), left + 0.06, base + side / 2, 0));
    const ch = side * 1.04, cx = wide / 2 - cab / 2, glass = 0.92, driver = kit.pal({ body: ['#ffb35c', '#ff8fb8', '#7a8dff', '#ffd34f'][i], belly: '#fff3e2', ears: (['cat', 'bunny', 'bear', 'horn'] as const)[i] });
    g.add(mesh(kit.box(cab, ch, 1.2, 0.26), kit.toy(col), cx, base + ch / 2, 0), mesh(kit.box(cab * 0.78, glass, 0.1, 0.05), kit.mat('#d6f1ff', { rough: 0.15 }), cx, base + ch * 0.66, 0.59), mesh(kit.sph, kit.mat('#fff7cf', { glow: '#ffe28a', glowBy: 1.2 }), wide / 2 - 0.05, base + 0.34, 0.36, 0.15));
    driver.scale.set(0.62, 0.62, 0.3); driver.position.set(cx, base + ch * 0.66 - 0.6, 0.6); g.add(driver, mesh(kit.box(cab * 0.86, ch * 0.4, 0.34, 0.08), kit.toy(col), cx, base + ch * 0.22, 0.6));
    [left + 0.75, left + bed * 0.6, cx].forEach((wx) => { const w = group(mesh(kit.cyl(wheel, wheel, 0.28, 28), kit.mat('#2f3146')), mesh(kit.cyl(wheel * 0.5, wheel * 0.5, 0.3, 20), kit.toy('#fff2d8'))); w.rotation.x = Math.PI / 2; w.position.set(wx, wheel, 0.66); g.add(w); });
    g.position.set(...place[i]); scene.add(g);
    return { g, driver, glad: (yes: boolean) => driver.arms(yes ? 'up' : 'down') };
  });
  const sign = kit.sign({ w: PARCEL.w - 0.12, h: PARCEL.h - 0.12, wood: '#fffaf0', edge: '#8b5cf0', ink: '#1d1440' }), parcel = group(mesh(kit.box(PARCEL.w, PARCEL.h, 1, 0.12), kit.mat('#dba468', { rough: 0.85 })), sign); sign.position.z = 0.5;
  for (const s of [-1, 1]) parcel.add(mesh(kit.box(0.42, PARCEL.h * 1.03, 0.8, 0.05), kit.toy('#ff6f91'), s * PARCEL.w * 0.38, 0, -0.15));

  return {
    trucks, parcel, sign, roll: (x) => { ribs.position.x = x - Math.round(x / 1.1) * 1.1; },
    tick: (dt, t) => {
      trucks.forEach((k, i) => k.driver.blink((t + i * 1.3) % 4.1 < 0.13 ? 0.12 : 1));
      if (api.calm) return;
      near.forEach((p, i) => { p.rotation.z = Math.sin(t * 1.6 + i * 2) * 0.07; });
      cars.forEach((c) => { const w = 13, x = c.x + c.dir * t * 1.1 + w / 2; c.b.position.x = (((x % w) + w) % w) - w / 2; });
      clouds.forEach((o, i) => { o.position.x += dt * 0.06 * (i % 2 ? 1 : -1); });
    },
  };
}
export const sortWorld = (stage: Stage) => sorting(stage, street);

/** The words, the belt and the trucks, in this dress. */
export function sorting(stage: Stage, dress: (stage: Stage, plan: Plan) => Yard): World {
  const { kit, scene, api } = stage, words = wordsOf(api.game), groups = groupsOf(api.game.items).slice(0, 4), n = groups.length;
  const rows = Math.ceil(n / 2), rowY = rows === 1 ? [-4.1] : [-1.5, -4.45], tall = rows === 1 ? 3.6 : 2.7, wide = 5.66, base = 0.54, cab = 1.45, bed = wide - cab - 0.12, side = Math.max(1.84, tall - 0.95);
  const place = groups.map((_, i): V3 => { const r = Math.floor(i / 2), alone = r === rows - 1 && n % 2 === 1; return [alone ? 0 : (i % 2 ? 1 : -1) * 3.08, rowY[r] + 0.06, (r - rows + 1) * 1.6]; });
  const yard = dress(stage, { groups, rows, rowY, wide, base, cab, bed, side, at: place }), { parcel, sign } = yard; parcel.visible = false; scene.add(parcel);
  const trucks = place.map(([x, y, z], i) => ({ ...yard.trucks[i], name: groups[i], x, y, z, load: new T.Vector3(x - cab / 2, y - 0.06 + base + side * 0.95, z - 0.1), mid: base + side / 2, h: side + 0.5, bump: 0, shake: 0 }));
  const confetti = kit.confetti(24, yard.party); scene.add(confetti);

  // How many words came before this one, the same on every screen: it is what the belt's speed comes from.
  const places = words.map((_, i) => i), order = api.game.settings.shuffle ? mix(places, api.seed) : places;
  let index = -1, since = 0, now = 0, seconds = 11, held: V3 | null = null;
  let trip: { to: number; from: V3; q: number; ok: boolean } | null = null;
  const tell = teller(stage);
  stand(stage);
  const onBelt = (): V3 => [api.calm ? 0 : beltX(now - since, seconds, (FIELD.w + PARCEL.w) / 2 + 0.4), BELT + 0.21 + PARCEL.h / 2, 0];
  const right = () => groupAt(groups, words[baseOf(index)].c);
  const send = (to: number, ok: boolean) => { if (trucks[to]) { trip = { to, from: parcel.position.toArray() as V3, q: 0, ok }; held = null; api.sound('hop'); } };
  const hits = () => {
    const out: Hit[] = [];
    if (index >= 0 && !trip) {
      const p = parcel.position, at = held ? null : hitOf(stage, new T.Vector3(p.x, p.y, 0.6), PARCEL.w, PARCEL.h);
      if (at || held) out.push({ id: 'parcel', label: words[baseOf(index)].w, drag: true, ...(at ?? { ...stage.place(new T.Vector3(p.x, p.y, p.z)), w: 0.45, h: 0.184 }) });
      trucks.forEach((t, i) => { const h = hitOf(stage, new T.Vector3(t.x, t.y + t.mid, t.z + 0.6), wide, t.h); if (h) out.push({ id: `group${i}`, label: t.name, key: String(i + 1), ...h, body: t.g }); });
    }
    tell(out);
  };
  // A second tap before the first has come back is the same answer: the word is on its way.
  let wait = 0;
  const choose = (i: number) => { if (index >= 0 && !trip && wait <= 0 && trucks[i]) { wait = 1.5; if (i === right()) api.right(); else api.wrong(trucks[i].name); } };
  return {
    load: (i, from, mark) => {
      wait = 0; index = i; since = from; seconds = beltSeconds(order.indexOf(baseOf(i)), words[baseOf(i)].w); trip = null; held = null;
      sign.say(words[baseOf(i)].w); parcel.visible = true; parcel.scale.setScalar(1); parcel.rotation.set(0, 0, 0); parcel.position.set(99, BELT + 1, 0); trucks.forEach((t) => t.glad(false));
      if (mark.r || mark.x) send(right(), true);
    },
    change: (mark, before) => {
      wait = 0;
      if (mark.r || mark.x) { if (!trip?.ok) send(right(), true); }
      else if ((mark.n ?? 0) > (before.n ?? 0)) send(groupAt(groups, mark.w?.[mark.w.length - 1] ?? ''), false);
      hits(); // At once, not with the next picture: a truck that can't be chosen now takes no press.
    },
    press: (id) => { if (id.startsWith('group')) choose(Number(id.slice(5))); },
    drag: (id, x, y, done) => {
      if (id !== 'parcel' || trip) return;
      const w = stage.point(x, y, { z: 1.2 }), on = trucks.findIndex((t) => Math.abs(w.x - t.x) < wide / 2 && Math.abs(w.y - t.y - t.mid) < t.h / 2 + 0.2);
      trucks.forEach((t, i) => { t.bump = i === on && !done ? 0.15 : 0; });
      if (!done) { held = [w.x, w.y, 1.2]; return; }
      held = null; if (on >= 0) { parcel.position.set(w.x, w.y, 1.2); choose(on); }
    },
    tick: (dt, t) => {
      now = t; wait -= dt; confetti.tick(dt);
      if (index >= 0) {
        const move = !api.calm;
        if (trip) {
          trip.q += dt; const go = trucks[trip.to], long = move ? 0.42 : 0.3, k = clamp(trip.q / long, 0, 1), e = ease(k), [x, y, z] = trip.from, L = go.load;
          if (trip.ok) {
            parcel.position.set(x + (L.x - x) * e, y + (L.y - y) * e + (move ? Math.sin(k * Math.PI) * 1.1 : 0), z + (L.z - z) * e + Math.sin(k * Math.PI) * 1.6); parcel.scale.setScalar(1 - e * 0.42); parcel.rotation.z = move ? Math.sin(k * Math.PI) * -0.12 : 0;
            if (k >= 1 && !go.shake && trip.q - dt < long) { go.bump = 1; go.glad(true); api.sound('word'); if (move) confetti.at(L.x, L.y + 0.5, 1.4, 0.8); }
          } else {
            // To the truck, and back to the belt.
            const back = clamp((trip.q - long) / 0.45, 0, 1), h = back > 0 ? 1 - ease(back) : e, B = onBelt(), a = back > 0 ? new T.Vector3(...B) : new T.Vector3(x, y, z);
            parcel.position.set(a.x + (L.x - a.x) * h, a.y + (L.y + 0.7 - a.y) * h, a.z + (1.3 - a.z) * h); parcel.scale.setScalar(1 - h * 0.35);
            if (k >= 1 && trip.q - dt < long) { go.shake = 0.5; api.sound('wrong'); }
            if (back >= 1) trip = null;
          }
        } else { const [x, y, z] = held ?? onBelt(), s = held ? 1 : Math.min(1, dt * 14); parcel.position.x = held ? x : Math.abs(parcel.position.x - x) > 6 ? x : parcel.position.x + (x - parcel.position.x) * s; parcel.position.y += (y - parcel.position.y) * s; parcel.position.z += (z - parcel.position.z) * s; parcel.scale.setScalar(held ? 0.86 : 1); parcel.rotation.z = held && move ? Math.sin(t * 9) * 0.02 : 0; }
        if (move) { const x = beltX(now - since, seconds, (FIELD.w + PARCEL.w) / 2 + 0.4); yard.roll(x); }
      }
      trucks.forEach((k, i) => {
        k.shake = Math.max(0, k.shake - dt); if (k.bump > 0.15) k.bump = Math.max(0, k.bump - dt * 1.6);
        if (api.calm) return;
        k.g.position.set(k.x + Math.sin(k.shake * 40) * k.shake * 0.22, k.y + (k.bump > 0.15 ? Math.abs(Math.sin(k.bump * 9)) * 0.22 * k.bump : k.bump * 0.5) + Math.sin(t * 13 + i) * 0.008, k.z);
      });
      yard.tick(dt, t);
      hits();
    },
  };
}
