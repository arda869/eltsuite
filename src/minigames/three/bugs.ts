import * as T from 'three';
import { allMended, bare, bugOn, bugRowsFor, bugsPlan, chose, crawl, crawlers, huntOf, layOut, mends, sentenceOf, wordsNow, type Crawler, type Hunt } from '../sentences';
import { mix } from '../spell';
import { baseOf, wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { glasshouseSet } from './adultSentences';
import { at, clamp, ease, group, mesh, type Pal } from './kit';
import { bothFrames, line, near, spot } from './sentence';
import type { Stage } from './stage';

// Bug hunt: a sentence stands on a big page in our garden, and bugs crawl about on it. Some sit on mistakes and some
// don't. Caught on a mistake, a bug waits while the right words are chosen, then flies away; anywhere else it wakes up
// and settles on another word.

const PAGE_Z = 0, PICK_Z = 5.5;

type Leaf = { id: string; g: T.Group; text: T.Mesh; to: T.Vector3; w: number; hit: Hit; shake: number; was: number; card: T.Mesh; gone: number; fresh: boolean };
type Insect = { id: string; g: T.Group; wings: T.Object3D[]; legs: T.Object3D[]; word: number; from: T.Vector3; q: number; away: number; mistake: number; wake: number };

const world = (dress: (stage: Stage, ground: Ground) => BugsSet) => (stage: Stage) => bothFrames(stage, (tall) => ({ look: [0, 0, 0], from: [0, 0.1, 1], far: 17, tall }), (s) => hunting(s, dress));
export const bugsWorld = world(gardenSet);
export const glasshouseWorld = world(glasshouseSet);

/** What the game looks like: the page, its words' cards, the bugs and the choices. */
export type BugsSet = {
  page: (w: number, h: number) => T.Group; keeper: Pal; paints: string[]; party: number; ink: string;
  /** One bug, seen from above on the page, its head to the right. About 1.2 long. */
  makeBug: (c: string) => { g: T.Group; legs: T.Object3D[]; wings: T.Object3D[] };
  cards: { plain: T.Material; lit: T.Material; good: T.Material; shown: T.Material };
  pick: (w: number, h: number) => T.Group;
};
/** floor: how high the ground is. near: what grows beside the page stands closer in a narrow frame. */
type Ground = { floor: number; near: number };

/** The young look: our garden. */
function gardenSet(stage: Stage, { floor, near }: Ground): BugsSet {
  const { scene, kit, tall } = stage;
  scene.add(kit.sky('#3aa0ea', '#b4e6ff', '#e4f4cf', { dir: [0.6, 0.35, -0.7], color: '#fff0b8', power: 0.8 }));
  scene.fog = new T.Fog('#c6ecd9', 26, 90);
  stage.light('#fff3d8', 3, [5, 11, 10], '#d8f1ff', '#7fae5a', 1.15, 13);

  // The garden: grass, giant flowers, mushrooms and a fence, going on past the frame on every side.
  const yard = new T.Group(), lawn = kit.mat('#7ccb52', { rough: 0.95, coat: 0, sheen: '#e9ffb0' });
  yard.add(mesh(kit.box(90, 6, 46, 0.4), lawn, 0, floor - 3, -8));
  for (const [x, z, r, c] of [[-13, -17, 7, '#7fcf6a'], [12, -19, 8, '#74c67a'], [0, -26, 9, '#8fd4a0'], [-29, -22, 10, '#8fd4a0'], [29, -22, 11, '#86cf8a']] as const) yard.add(mesh(kit.sph, kit.mat(c, { rough: 1, coat: 0 }), x, floor - 1.5, z, [r * 1.4, r * 0.75, r]));
  const big = (c: string, h: number, s: number) => {
    const g = new T.Group(), green = kit.mat('#4fa548', { rough: 0.8, coat: 0 }), petal = kit.mat(c, { rough: 0.55, sheen: '#ffffff' });
    g.add(mesh(kit.cyl(0.1, 0.14, h, 12), green, 0, h / 2, 0));
    for (const q of [-1, 1]) { const l = mesh(kit.sph, green, q * 0.55, h * 0.42 + q * 0.2, 0.05, [0.62, 0.1, 0.26]); l.rotation.z = q * 0.5; g.add(l); }
    const head = new T.Group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, p = mesh(kit.sph, petal, Math.cos(a) * s * 0.72, Math.sin(a) * s * 0.72, 0, [s * 0.46, s * 0.3, s * 0.13]); p.rotation.z = a; head.add(p); }
    head.add(mesh(kit.sph, kit.mat('#ffb52e', { rough: 0.8 }), 0, 0, s * 0.1, [s * 0.46, s * 0.46, s * 0.24])); head.position.y = h; head.rotation.x = -0.1; g.add(head); return g;
  };
  const shroom = (c: string, s: number) => { const g = group(mesh(kit.cyl(0.24, 0.32, 0.9, 20), kit.mat('#fff4e2', { rough: 0.8 }), 0, 0.42, 0), mesh(kit.keep(new T.SphereGeometry(0.8, 28, 16, 0, 6.3, 0, 1.65)), kit.toy(c), 0, 0.72, 0, [1, 0.82, 1])); for (const [a, b] of [[0, 0.5], [1.1, 0.8], [2.3, 0.62], [3.6, 0.8], [5, 0.75], [4.2, 0.35]]) { const q = Math.sin(b * 1.5) * 0.8; g.add(mesh(kit.ball, kit.mat('#fff8ec', { rough: 0.7 }), Math.cos(a) * q, 0.72 + Math.cos(b * 1.5) * 0.66, Math.sin(a) * q, [0.13, 0.07, 0.13])); } g.scale.setScalar(s); return g; };
  for (const [x, z, c, h, s] of [[-7.9, -1.2, '#ff7aa8', 6.4, 1.15], [8.1, -1.4, '#a98bff', 5.8, 1.1], [-10.6, -2.8, '#ffd23e', 8, 1.3], [10.9, -2.6, '#ff8a4c', 8.4, 1.35], [-13.6, -3, '#ffffff', 6, 1.2], [14, -3.4, '#ff7aa8', 6.6, 1.2], [-4.6, -5, '#ffffff', 9.8, 1.2], [4.4, -5.4, '#ff9fc4', 10.4, 1.3], [0.4, -6, '#ffd23e', 11.6, 1.3], [-17.5, -4, '#a98bff', 8, 1.3], [18, -4, '#ffd23e', 7.6, 1.3]] as const) yard.add(at(big(c, tall ? h * 0.62 : h, tall ? s * 0.8 : s), x * near, floor, z, -x * 0.02));
  for (const [x, z, c, s] of [[-6.9, 2.6, '#ef5350', 1.15], [-5.7, 3.4, '#ff8a4c', 0.7], [7, 2.4, '#ef5350', 1], [-12, 0.5, '#7f8cff', 1.4], [12.2, 0.8, '#ff8a4c', 1.5], [16.5, 0, '#ef5350', 1.8], [-17, 0, '#ef5350', 1.8]] as const) yard.add(at(shroom(c, s), x * near, floor, z));
  for (let i = 0; i < 60; i++) yard.add(mesh(kit.box(0.5, 2.6, 0.14, 0.12), kit.mat(i % 2 ? '#ffffff' : '#fff3e0', { rough: 0.8 }), (i - 30) * 0.86, floor + 1.2, -8.5));
  yard.add(mesh(kit.box(56, 0.2, 0.12, 0.04), kit.mat('#fff3e0', { rough: 0.8 }), 0, floor + 0.8, -8.4), mesh(kit.box(56, 0.2, 0.12, 0.04), kit.mat('#fff3e0', { rough: 0.8 }), 0, floor + 1.8, -8.4));
  for (let i = 0; i < 70; i++) yard.add(at(kit.flower(['#ff7aa8', '#ffffff', '#ffd23e', '#a98bff', '#ff8a4c'][i % 5], kit.rr(1.2, 2.3)), kit.rr(-20, 20), floor, kit.rr(0.6, 4.4)));
  for (let i = 0; i < 12; i++) yard.add(at(kit.tree(['#4fb75a', '#7ccf4a', '#ff9fbd'][i % 3], kit.rr(2.4, 3.4)), (i - 5.5) * 5 + kit.rr(-1, 1), floor, kit.rr(-14, -11)));
  const white = kit.cloudMat(); for (const [x, y, z, w] of [[-13, 11, -34, 3.2], [10, 15, -38, 3.8], [25, 12, -36, 3.2], [-28, 17, -40, 4.4], [0, 23, -40, 4.6], [16, 27, -40, 4]] as const) yard.add(at(kit.cloud(white, w, 8), x, y, z));
  // In front, for a tall screen.
  yard.add(mesh(kit.sph, kit.mat('#8ad65f', { rough: 0.95, coat: 0 }), -5, floor - 3.2, 10, [9, 3, 5]), mesh(kit.sph, kit.mat('#7fcf58', { rough: 0.95, coat: 0 }), 6, floor - 3.6, 10.6, [9, 3, 5]));
  scene.add(kit.bake(yard));
  scene.add(kit.grass(1100, () => [kit.rr(-17, 17), floor, kit.rr(-3, 4.8)], '#6cc04a'));

  // The page, on two posts with vines.
  const paperM = kit.mat('#fffaec', { rough: 0.9, coat: 0 }), page = (w: number, h: number) => {
    const pg = new T.Group(); pg.add(mesh(kit.box(w, h, 0.22, 0.1), kit.mat('#c98d56', { rough: 0.8 }), 0, 0, -0.2), mesh(kit.box(w - 0.18, h - 0.18, 0.16, 0.1), paperM, 0, 0, -0.1));
    for (const s of [-1, 1]) { pg.add(mesh(kit.cyl(0.16, 0.18, 12, 16), kit.mat('#b27a48', { rough: 0.9 }), s * (w / 2 - 0.9), -h / 2 - 4, -0.5)); for (let i = 0; i < 9; i++) { const l = mesh(kit.sph, kit.mat(i % 2 ? '#58b84e' : '#6fca55', { rough: 0.8, coat: 0 }), s * (w / 2 - 0.9) + (i % 2 ? 0.24 : -0.24), -h / 2 - 0.2 - i * 0.42, -0.35, [0.27, 0.13, 0.1]); l.rotation.z = i % 2 ? 0.6 : -0.6; pg.add(l); } }
    return pg;
  };

  // Our bear, who keeps the garden and waves the bugs off.
  const bear = kit.pal({ body: '#b9794a', belly: '#ffe3c0', ears: 'bear', scarf: '#35c26b' }), hat = kit.bake(group(mesh(kit.cyl(0.62, 0.66, 0.06, 32), kit.mat('#ffd97a', { rough: 0.9 }), 0, 0, 0), mesh(kit.sph, kit.mat('#ffd97a', { rough: 0.9 }), 0, 0.06, 0, [0.38, 0.3, 0.38]), mesh(kit.cyl(0.385, 0.385, 0.09, 32), kit.toy('#ef5350'), 0, 0.09, 0)));
  hat.position.set(0, 1.2, 0); hat.rotation.z = 0.08; bear.add(hat);

  const dark = kit.toy('#2b2533'), eye = kit.mat('#ffffff', { rough: 0.3 }), glass = kit.mat('#eaf7ff', { rough: 0.2, opacity: 0.6, double: true });
  const makeBug = (c: string) => {
    const g = new T.Group(), shell = kit.toy(c);
    const body = kit.bake(group(mesh(kit.sph, shell, -0.06, 0, 0.1, [0.44, 0.36, 0.26]), mesh(kit.box(0.8, 0.03, 0.02, 0.01), dark, -0.08, 0, 0.352), mesh(kit.sph, dark, 0.38, 0, 0.1, [0.2, 0.23, 0.18]), ...[[-0.24, 0.17], [0.06, 0.2], [-0.24, -0.17], [0.06, -0.2]].map(([x, y]) => mesh(kit.ball, dark, x, y, 0.27, [0.075, 0.075, 0.045])),
      ...[-1, 1].flatMap((s) => [mesh(kit.sph, eye, 0.44, s * 0.13, 0.21, [0.115, 0.115, 0.1]), mesh(kit.ball, dark, 0.49, s * 0.125, 0.285, [0.056, 0.056, 0.04]), at(mesh(kit.cap(0.018, 0.2, 6), dark), 0.6, s * 0.17, 0.16), mesh(kit.ball, kit.toy('#ffd23e'), 0.72, s * 0.24, 0.16, 0.045)])));
    g.add(body);
    const legs = [-1, 1].flatMap((s) => [-0.24, 0, 0.22].map((x) => { const l = mesh(kit.cap(0.028, 0.18, 6), dark, x, s * 0.36, 0.03); g.add(l); return l as T.Object3D; }));
    const wings = [-1, 1].map((s) => { const w = group(mesh(kit.sph, glass, -0.3, s * 0.34, 0, [0.44, 0.24, 0.03])); w.position.set(0.05, s * 0.08, 0.32); w.visible = false; g.add(w); return w as T.Object3D; });
    return { g, legs, wings };
  };
  return {
    page, keeper: bear, paints: ['#ff5f6d', '#ffa62b', '#35b8c2', '#a066ff', '#ff6fb5', '#4f8dff', '#57c04a'], party: 34, ink: '#3a2430', makeBug,
    cards: { plain: kit.mat('#fff0cc', { rough: 0.9, coat: 0 }), lit: kit.mat('#ffd76a', { rough: 0.6, coat: 0.2 }), good: kit.mat('#c9efb4', { rough: 0.8, coat: 0 }), shown: kit.mat('#ffe39a', { rough: 0.8, coat: 0 }) },
    pick: (w, h) => group(mesh(kit.box(w, h, 0.3, 0.14), kit.toy('#2f9d57')), mesh(kit.box(w - 0.24, h - 0.24, 0.32, 0.1), kit.mat('#3bb067', { rough: 0.6, coat: 0.2 }))),
  };
}


function hunting(stage: Stage, dress: (stage: Stage, ground: Ground) => BugsSet): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), still = api.calm ? 0 : 1, tall = stage.tall;
  const P = bugsPlan(api.zones(), bugRowsFor(words.map((w) => sentenceOf(w.w)))), { top: TOP, h: PAGE } = P.page, PICK = P.pick;
  const floor = stage.point(0.5, 0.84, { z: 0 }).y, set = dress(stage, { floor, near: tall ? 0.46 : 1 }), { makeBug } = set, { plain, lit, good, shown } = set.cards, PAINT = mix(set.paints, api.seed);
  const page = spot(stage, 0.5, TOP + PAGE / 2, P.page.w, PAGE, PAGE_Z), sheet = set.page(page.w, page.h); sheet.position.copy(page.at); scene.add(kit.bake(sheet));
  const bear = set.keeper, home = stage.point(0.5, tall ? 0.95 : 0.965, { z: 1.6 }); bear.scale.setScalar(tall ? 1.9 : 1.55); scene.add(bear);
  const confetti = kit.confetti(api.calm ? 0 : set.party); scene.add(confetti);

  let hunt: Hunt = { words: [], bugs: [] }, leaves: Leaf[] = [], bugs: Insect[] = [], picks: { g: T.Group; hit: Hit; ok: boolean; text: string; to: T.Vector3; shake: number; off: boolean }[] = [];
  let index = 0, mended = 0, said: string[] = [], over: '' | 'right' | 'missed' = '', opened = -1, now = 0, size = 0.05, all = new T.Group(), top = new T.Group(), paint = new Map<string, string>(), since = 0;
  scene.add(all, top);
  const W = spot(stage, 0.5, 0.3, 1, 1, PAGE_Z).w, H = spot(stage, 0.5, 0.3, 1, 1, PAGE_Z).h, rowH = P.high;

  /** Every word where it stands now. A word that stays moves there; a new one lands. */
  const lay = (first = false) => {
    const list = wordsNow(hunt, over ? (1 << hunt.bugs.length) - 1 : mended), l = layOut(list.map((w) => w.text), P.room, P.pad, [size]), old = new Map(leaves.map((q) => [q.id, q]));
    leaves = l.rows.flatMap((row, r) => {
      const total = row.reduce((n, i) => n + l.wide[i], 0), y = TOP + PAGE / 2 + (r - (l.rows.length - 1) / 2) * rowH; let x = 0.5 - total / 2;
      return row.map((i) => {
        const w = l.wide[i], cx = x + w / 2, s = spot(stage, cx, y, w, rowH, PAGE_Z), it = list[i], had = old.get(it.id); x += w;
        const hit: Hit = { id: it.id, label: bare(it.text), x: cx, y, w, h: rowH };
        if (had && had.w === w && (had.g.userData.text as string) === it.text) { had.to = s.at; had.hit = hit; old.delete(it.id); return had; }
        const card = mesh(kit.box(s.w * 0.95, s.h * 0.9, 0.1, 0.05), plain, 0, 0, 0.02), text = line(kit, it.text, size * W, s.w * 0.9, set.ink); text.position.set(0, -s.h * 0.1, 0.09);
        const g = group(card, text); g.userData.text = it.text; g.position.copy(had ? had.g.position : s.at); if (!had && !first) g.position.z += 1.4; all.add(g);
        return { id: it.id, g, text, card, to: s.at, w, hit, shake: 9, was: it.was, gone: 0, fresh: it.was < 0 };
      });
    });
    old.forEach((q) => all.remove(q.g));
  };
  const leafOf = (word: number) => leaves.find((q) => q.was === word);
  const say = () => api.hits(over ? [] : [...leaves.map((q) => q.hit), ...picks.filter((p) => !p.off).map((p) => p.hit)]);
  const settle = (list: Crawler[], first = false) => {
    for (const c of list) {
      const b = bugs.find((q) => q.id === c.id);
      if (b) { if (b.word !== c.word) { b.word = c.word; b.from.copy(b.g.position); b.q = 0; } b.mistake = c.mistake; continue; }
      const made = makeBug(paint.get(c.id) ?? '#ff5f6d'), k = Math.min(W * (tall ? 0.092 : 0.068), H * rowH * 0.45) / 1.2; made.g.scale.setScalar(k); all.add(made.g);
      bugs.push({ id: c.id, ...made, word: c.word, from: new T.Vector3(0, 0, 0), q: first ? 9 : 0, away: 0, mistake: c.mistake, wake: 0 });
    }
    for (const b of bugs) if (!b.away && !list.some((c) => c.id === b.id)) { b.away = 0.001; b.from.copy(b.g.position); }
  };
  const open = (k: number) => {
    if (k === opened) return;
    opened = k; picks.forEach((p) => top.remove(p.g)); picks = [];
    if (k >= 0) mends(hunt, k, `${api.seed}:${index}`).forEach((m, i) => {
      const x = 0.5 + (i % 2 ? PICK.dx : -PICK.dx), y = PICK.y[Math.floor(i / 2)], s = spot(stage, x, y, PICK.w, PICK.h, PICK_Z), h = s.h * 0.86;
      const text = line(kit, m.text, s.w * PICK.type, s.w * 0.9, '#ffffff'), leafy = kit.bake(set.pick(s.w, h));
      text.position.z = 0.19; const g = group(leafy, text); g.position.copy(s.at); g.position.y -= api.calm ? 0 : 4 + i * 0.4; top.add(g);
      const off = said.includes(chose(hunt, k, m.text)); g.visible = !off;
      picks.push({ g, ok: m.ok, text: m.text, to: s.at, shake: 9, off, hit: { id: 'o' + i, label: m.text, x, y, w: PICK.w, h: PICK.h, key: String(i + 1), body: g } });
    });
    if (k >= 0) api.say(`Choose the right words: ${picks.filter((p) => !p.off).map((p) => p.text).join(', ')}.`);
    say();
  };

  const load = (i: number, _from: number, mark: MiniMark) => {
    scene.remove(all, top); all = new T.Group(); top = new T.Group(); scene.add(all, top); leaves = []; bugs = []; picks = []; opened = -1;
    index = i; hunt = huntOf(words[baseOf(i)]); mended = mark.d ?? 0; said = mark.w ?? []; over = mark.r ? 'right' : mark.x ? 'missed' : ''; since = mark.t ?? 0;
    // One size of letter for the whole hunt, whatever is put in or taken out.
    size = Math.min(...Array.from({ length: 1 << hunt.bugs.length }, (_, m) => layOut(wordsNow(hunt, m).map((w) => w.text), P.room, P.pad, P.type).size));
    paint = new Map(crawlers(hunt, 0, [], `${api.seed}:${i}`).map((c, n) => [c.id, PAINT[n % PAINT.length]]));
    lay(true); settle(over ? [] : crawlers(hunt, mended, said, `${api.seed}:${i}`), true); say(); bear.arms('cheer'); tick(0, now);
  };
  const change = (mark: MiniMark, before: MiniMark) => {
    mended = mark.d ?? 0; said = mark.w ?? [];
    if ((mark.n ?? 0) > (before.n ?? 0)) {
      const last = said.at(-1) ?? '', p = picks.find((q) => opened >= 0 && chose(hunt, opened, q.text) === last), leaf = p ? null : leaves.find((q) => q.shake > 8 && bare(q.g.userData.text as string) === last);
      if (p) { p.shake = 0; p.off = true; } if (leaf) leaf.shake = 0;
      api.sound('wrong'); api.say(p ? `Not ${p.text}. Try another.` : `${last} is right. Look at the other words.`);
    }
    if (mended !== (before.d ?? 0)) { if (opened >= 0 && mended & (1 << opened)) open(-1); lay(); api.sound('place'); if (allMended(hunt, mended) && !mark.r) { api.right(); return; } }
    if (mark.r && !before.r) { over = 'right'; since = mark.t ?? now; open(-1); api.sound('word'); bear.arms('up'); confetti.at(0, 1.5, 3, 1.7); void api.read(sentenceOf(words[baseOf(index)].w)); }
    else if (mark.x && !before.x) { over = 'missed'; since = mark.t ?? now; open(-1); lay(); api.sound('lost'); bear.arms('down'); }
    settle(over ? [] : crawlers(hunt, mended, said, `${api.seed}:${index}`)); say();
  };

  const aim = new T.Vector3();
  let duck = 0;
  const tick = (dt: number, g: number) => {
    now = g;
    leaves.forEach((q, i) => {
      near(q.g.position, q.to, dt || 1, 9); q.shake += dt;
      const s = q.shake < 0.5 ? Math.sin(q.shake * 40) * 0.12 * (1 - q.shake * 2) : 0, wave = over === 'right' && !api.calm ? Math.max(0, Math.sin(clamp((g - since) * 5 - i * 0.5, 0, Math.PI))) * 0.35 : 0, k = q.was < 0 ? -1 : bugOn(hunt, q.was, mended), up = opened >= 0 && k === opened;
      q.g.position.x += s; q.g.position.z += (up ? 0.35 : 0) * Math.min(1, dt * 9); q.g.position.y += wave * 0.2; q.card.material = up ? lit : q.fresh ? (over === 'missed' ? shown : good) : plain;
      q.g.scale.setScalar(1 + (up ? 0.04 + 0.015 * Math.sin(g * 5) * still : 0));
    });
    bugs.forEach((b) => {
      if (b.away) {
        b.away += dt / (api.calm ? 0.4 : 1.5); const k = b.away; b.wings.forEach((w, n) => { w.visible = true; w.rotation.x = (n ? 1 : -1) * (0.5 + Math.sin(g * 60) * 0.5) * still; });
        b.g.position.set(b.from.x + Math.sin(k * 5) * 1.4 * still + k * 3 * (b.from.x < 0 ? -1 : 1), b.from.y + k * k * 13, b.from.z + k * 4); b.g.rotation.z = 1.3; b.g.visible = k < 1; return;
      }
      const leaf = leafOf(b.word); if (!leaf) return;
      const c = crawl(b.id, api.seed, still ? g : 0), run = leaf.w * W * 0.5 - W * (tall ? 0.049 : 0.036), held = opened >= 0 && b.mistake === opened, x = held ? 0 : c.x * Math.max(0, run) * 0.9;
      aim.set(leaf.to.x + x, leaf.to.y + H * rowH * (0.36 + 0.03 * c.y), leaf.to.z + (held ? 0.62 : 0.16));
      b.q += dt / (api.calm ? 0.25 : 0.95); const k = ease(b.q), up = Math.sin(clamp(k, 0, 1) * Math.PI), fly = b.q < 1;
      b.g.position.lerpVectors(b.from, aim, k); b.g.position.y += up * 0.9 * still; b.g.position.z += up * 1.4;
      const way = c.turn >= 0 ? 0 : Math.PI, d = way - b.g.rotation.z; b.g.rotation.z += (fly ? way : d * Math.min(1, dt * 7 || 1)) - (fly ? b.g.rotation.z : 0) ; b.g.rotation.x = held ? Math.sin(g * 22) * 0.12 * still : 0;
      b.wings.forEach((w, n) => { w.visible = fly && b.q > 0; w.rotation.x = (n ? 1 : -1) * (0.4 + Math.sin(g * 60) * 0.5) * still; });
      b.legs.forEach((l, n) => { l.rotation.z = Math.sin(g * 14 + n * 2.1) * 0.4 * still * (held ? 2 : 1); });
    });
    picks.forEach((p) => { near(p.g.position, p.to, dt || 1, 10); p.shake += dt; if (p.shake < 0.5) p.g.position.x += Math.sin(p.shake * 40) * 0.12 * (1 - p.shake * 2); else if (p.off && p.g.visible) { const k = 1 - (p.shake - 0.5) * 3; p.g.scale.setScalar(Math.max(0.01, k)); p.g.visible = still > 0 && k > 0; } });
    const hop = over === 'right' ? Math.abs(Math.sin(g * 6)) * 0.35 * still : 0; bear.position.copy(home); duck += ((picks.length ? 4 : 0) - duck) * clamp(dt * 7 || 1, 0, 1); bear.position.y += hop - duck; bear.look(Math.sin(g * 0.7) * still, 0.8); bear.blink(still && g % 4.1 > 3.98 ? 0.1 : 1);
    confetti.tick(dt);
  };

  const press = (id: string) => {
    if (over) return;
    const p = picks.find((q) => q.hit.id === id && !q.off);
    if (p) { if (p.ok) api.mended(opened); else api.wrong(chose(hunt, opened, p.text)); return; }
    const leaf = leaves.find((q) => q.id === id); if (!leaf) return;
    const k = leaf.was < 0 ? -1 : bugOn(hunt, leaf.was, mended);
    if (k >= 0) { api.sound('tap'); api.steer({ open: k === opened ? -1 : k }); return; }
    // Only a word with a bug on it can be a wrong catch.
    if (leaf.was >= 0 && bugs.some((b) => !b.away && b.word === leaf.was)) api.wrong(bare(leaf.g.userData.text as string));
    else { api.sound('tap'); api.say(`No bug on ${leaf.hit.label}.`); }
  };
  return {
    load, change, tick, press,
    steer: (m) => { const k = (m?.v as { open?: number } | null)?.open ?? -1; if (!over && !(k >= 0 && (mended & (1 << k) || !hunt.bugs[k]))) open(k); },
  };
}
