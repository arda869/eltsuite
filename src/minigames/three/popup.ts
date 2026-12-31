import * as T from 'three';
import { kindOf } from '../kinds';
import { popAt, popRise, popTimes, popWords } from '../more';
import { baseOf, choicesFor, mix, orderOf, wordsOf, type MiniMark } from '../rules';
import type { World } from '../world';
import { whole } from '../playPlan';
import { LANDS, machine, mole } from './arcade';
import { at, clamp, ease, group, mesh, type Pal, type PalLook, type Sign } from './kit';
import type { Stage } from './stage';

// Pop-ups: five burrows in a garden. A few of our friends come up at a time, each with a word, and duck away again.

type Holes = [number, number][];
/** Three behind and two in front, so no sign covers another. On a phone held upright two, one and two. */
const WIDE: Holes = [[-2.92, -1.95], [0, -1.95], [2.92, -1.95], [-1.5, 2.05], [1.5, 2.05]], TALL: Holes = [[-1.38, -4.7], [1.38, -4.7], [0, 0], [-1.38, 4.7], [1.38, 4.7]];
const LOOKS: PalLook[] = [{ body: '#5a8dff', belly: '#e6eeff', ears: 'bear' }, { body: '#ff7f50', belly: '#fff0dc', ears: 'cat' }, { body: '#b07bff', belly: '#f3e8ff', ears: 'bunny' }, { body: '#2fbf8f', belly: '#e0fff1', ears: 'bear' }, { body: '#ffb52e', belly: '#fff6dc', ears: 'cat' }];
const SIGN = { w: 2.5, h: 1 };
type Den = { g: T.Group; pal: Pal; sign: Sign; /** Which of its lot it is: they come up one after another. */ turn: number; word: string; y: number; up: number; shake: number; gone: boolean; /** Seconds since it was tapped for the right answer; -1: it wasn't. */ hit: number };

/** How high the garden's ground is here. */
const hill = (x: number, z: number) => 0.2 * Math.sin(x * 0.32 + 0.6) * Math.cos(z * 0.3) + Math.max(0, -z - 6) * 0.13;
/** The garden with its burrows. */
function garden(stage: Stage, holes: Holes) {
  const { scene, kit } = stage, high = hill;
  scene.add(kit.sky('#2f8fe6', '#a9e0ff', '#dff3ff', { dir: [-0.5, 0.45, -0.8], color: '#fff3cc', power: 0.7 }));
  scene.fog = new T.Fog('#bfe8f7', 46, 110);
  stage.light('#fff0cc', 3.3, [-6, 11, 7], '#cfeaff', '#8dbb5a', 1.05, 12);
  const lawn = kit.keep(new T.PlaneGeometry(90, 70, 110, 90)); lawn.rotateX(-Math.PI / 2);
  const p = lawn.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, high(p.getX(i), p.getZ(i))); lawn.computeVertexNormals();
  const ground = mesh(lawn, kit.mat('#68b946', { rough: 0.92, coat: 0, sheen: '#efffa8' })); ground.castShadow = false; scene.add(ground);
  const clear = (x: number, z: number, r: number) => holes.every(([a, b]) => Math.hypot(a - x, b - z) > r);
  const still = new T.Group(), soil = kit.mat('#8a5535', { rough: 1, coat: 0 }), stone = kit.keep(new T.DodecahedronGeometry(1, 0)), pit = kit.mat('#2a150c', { rough: 1, coat: 0 });
  for (const [x, z, r, c] of [[-13, -22, 9, '#6cbf55'], [9, -26, 12, '#58b06a'], [0, -32, 14, '#7cc889'], [-30, -26, 14, '#63b86a'], [30, -24, 13, '#74c25c']] as const) still.add(mesh(kit.sph, kit.mat(c, { rough: 1, coat: 0 }), x, -3, z, [r, r * 0.62, r * 0.6]));
  holes.forEach(([x, z]) => {
    const y = high(x, z), rim = mesh(kit.ring(0.98, 0.27), soil, x, y + 0.03, z, [1, 1, 0.85]); rim.rotation.x = Math.PI / 2; still.add(rim);
    const dark = mesh(kit.cyl(0.98, 0.98, 0.04, 36), pit, x, y + 0.05, z); dark.castShadow = false; still.add(dark);
    for (let k = 0; k < 10; k++) { const a = kit.rr(0, 6.28); still.add(mesh(stone, soil, x + Math.cos(a) * kit.rr(1.1, 1.35), y + 0.07, z + Math.sin(a) * kit.rr(1.05, 1.3), kit.rr(0.07, 0.15))); }
  });
  for (let i = 0; i < 90; i++) { const x = kit.rr(-11, 11), z = kit.rr(-8, 7); if (clear(x, z, 1.5) && Math.abs(x) > (holes === TALL ? 3 : 4.6)) still.add(at(kit.flower(['#ff6f9f', '#ffffff', '#ffd23e', '#9d86ff', '#ff9152'][i % 5], kit.rr(0.9, 1.5)), x, high(x, z), z, kit.rr(0, 6))); }
  const post = kit.box(0.34, 1.25, 0.14, 0.06), paint = kit.mat('#fff8ec');
  for (let i = -20; i <= 20; i++) { const x = i * 1.1, z = -5.6 - Math.cos(i * 0.2) * 0.4, o = mesh(post, paint, x, high(x, z) + 0.5, z); o.rotation.z = kit.rr(-0.05, 0.05); still.add(o); }
  for (const h of [0.35, 0.8]) still.add(mesh(kit.box(46, 0.15, 0.1, 0.04), kit.mat('#fff3e0'), 0, h + 0.15, -5.98));
  for (const [x, z, s, c] of [[-6.6, -4.6, 1.9, '#57b94e'], [6.8, -4.4, 2, '#49a862'], [-4.6, -8, 1.9, '#8bd05a'], [4.4, -8.4, 1.8, '#ffa9c4'], [-9.6, -8.4, 2.4, '#3f9c5a'], [10, -9, 2.5, '#6cc25a'], [0.6, -9.5, 1.7, '#ffc3d6'], [-14, -7, 2.4, '#6cc25a'], [15, -7.4, 2.3, '#57b94e'], [-7.4, 6.8, 1.5, '#49a862'], [7.8, 7, 1.6, '#8bd05a']] as const) still.add(at(kit.tree(c, s), x, high(x, z) - 0.1, z, x));
  scene.add(kit.bake(still));
  scene.add(kit.grass(kit.fine ? 3600 : 1800, () => { let x = 0, z = 0; do { x = kit.rr(-11, 11); z = kit.rr(-8, 7.5); } while (!clear(x, z, 1.32)); return [x, high(x, z) - 0.02, z]; }, '#5aae3c'));
  const cm = kit.cloudMat('#fffaf0'); for (const [x, y, z, w] of [[-9, 9, -40, 3.5], [8, 11, -42, 4], [0, 14, -46, 3], [-22, 14, -46, 5], [22, 15, -46, 5]]) { const c = kit.cloud(cm, w); c.position.set(x, y, z); scene.add(c); }
}

/** A phone that is turned has its burrows in other places: then the same garden is built again round them. */
export function popupWorld(stage: Stage): World {
  let upright = false, inner: World & { stand: () => void };
  const build = () => { upright = stage.api.zones().how === 'tall'; stage.scene.clear(); inner = burrows(stage, upright); inner.stand(); };
  build();
  return {
    load: (i, from, mark) => inner.load(i, from, mark), change: (mark, before) => inner.change(mark, before), press: (id) => inner.press(id), tick: (dt, now) => inner.tick(dt, now),
    resize: () => { if (upright === (stage.api.zones().how === 'tall')) { inner.stand(); return; } build(); const c = stage.api.now(); if (c) inner.load(c.i, c.from, c.play.a[c.i] ?? {}); },
  };
}

function burrows(stage: Stage, upright: boolean): World & { stand: () => void } {
  const { scene, kit, api } = stage, words = wordsOf(api.game), kind = kindOf(api.game.game), grown = kit.look === 'adult', high = grown ? () => 0 : hill, holes = upright ? TALL : WIDE;
  // Seen from far off, so the words at the back are nearly as large as those in front.
  stage.cam.fov = 17;
  const hammer = grown ? machine(stage, holes, api.calm, upright ? { half: 3, back: -6.6, front: 6.6 } : { half: 4.75, back: -3.7, front: 3.9 }) : null;
  if (!grown) garden(stage, holes);

  const dens: Den[] = holes.map(([x, z], i) => {
    const pal = grown ? mole(kit, i) : kit.pal(LOOKS[i]), sign = kit.sign({ ...SIGN, ...(grown ? { wood: '#f3e7cd', edge: '#b98a3e', ink: '#241f1c' } : {}) }), y = high(x, z) - 0.08, g = group(pal, sign);
    pal.scale.setScalar(1.36); pal.arms('hold'); pal.look(x > 0.1 ? -0.6 : x < -0.1 ? 0.6 : 0, 0);
    sign.position.set(0, 0.7, 0.86); sign.rotation.x = -0.3;
    g.position.set(x, y - 3.2, z + 0.05); g.rotation.x = -0.14; g.rotation.y = -x * 0.04; g.visible = false; scene.add(g);
    return { g, pal, sign, turn: 0, word: '', y, up: 0, shake: 9, gone: true, hit: -1 };
  });
  dens.forEach((d) => d.sign.traverse((o) => { o.castShadow = false; }));
  // The camera, where all five fit their place on the screen; and every sign as large as the others there, however far off it comes up.
  let large = holes.map(() => 1), told = '', answer = '';
  const stand = () => {
    const { field: f } = api.zones(), X = upright ? 2.62 : 4.2, N = upright ? X : 2.95, back = holes[0][1], front = holes[4][1] + (grown ? 1.35 : 1.1);
    stage.frame([[-X, 2.15, back], [X, 2.15, back], [-N, 0.1, front], [N, 0.1, front]], [0, 0.74, 1], { left: f.x, right: f.x + f.w, top: f.y, bottom: f.y + f.h });
    const across = (x: number, z: number) => stage.place(new T.Vector3(x + 1, 0.7, z + 0.8)).x - stage.place(new T.Vector3(x, 0.7, z + 0.8)).x;
    large = holes.map(([x, z]) => across(0, 0) / across(x, z)); dens.forEach((d, i) => d.g.scale.setScalar(large[i])); told = ''; if (answer) hits();
  };
  /** What came of it, on the sign: a tick or a cross, as in the Simple look. */
  const marks = dens.map((d) => { const of = (c: string, bars: [number, number, number, number][]) => { const g = group(mesh(kit.cyl(0.3, 0.3, 0.08, 36), kit.mat(c, { rough: 0.5, coat: 0.2 })), ...bars.map(([x, y, l, t]) => { const b = mesh(kit.box(l, 0.09, 0.06, 0.03), kit.mat('#ffffff', { rough: 0.7, coat: 0, glow: '#ffffff', glowBy: 0.4 }), x, y, 0.07); b.rotation.z = t; return b; })); g.children[0].rotation.x = Math.PI / 2; g.position.set(1.2, 0.46, 0.2); g.visible = false; d.sign.add(g); return g; }; return { yes: of('#1e7b45', [[-0.09, -0.04, 0.17, -0.8], [0.05, 0.01, 0.31, 0.86]]), no: of('#b3261e', [[0, 0, 0.36, 0.78], [0, 0, 0.36, -0.78]]) }; });
  const leaving = new Set<(typeof dens)[number]>();
  const confetti = kit.confetti(api.calm ? 0 : 34); scene.add(confetti);

  // The hammer on the mole that was tapped, and which one is under it.
  let under: Den | null = null;
  const knock = (d: Den) => { if (d.up < 0.4) return; under = d; hammer?.hit(d.g.position.x, d.y + 2.05, d.g.position.z + 0.1); };
  let burst: { x: number; y: number; z: number; q: number } | null = null;
  let index = 0, from = 0, wave = -1, now = 0, others: string[] = [], over = false, long = { up: 4.5, wave: 5.75 };
  const hits = () => {
    const list = over ? [] : dens.map((d, i) => ({ d, i })).filter(({ d }) => !d.gone && d.up > 0.45);
    const key = list.map(({ d, i }) => i + d.word).join('|'); if (key === told) return; told = key;
    api.hits(list.map(({ d, i }) => {
      const [x, z] = holes[i], a = stage.place(new T.Vector3(x - 1.31 * large[i], d.y + 0.8, z + 0.8)), b = stage.place(new T.Vector3(x + 1.31 * large[i], d.y + 0.8, z + 0.8)), top = stage.place(new T.Vector3(x, d.y + 1.75, z)), foot = stage.place(new T.Vector3(x, d.y + 0.05, z + 0.9));
      return { id: 'h' + (i + 1), label: d.word, x: (a.x + b.x) / 2, y: (top.y + foot.y) / 2, w: b.x - a.x, h: foot.y - top.y, key: String(i + 1), body: d.g };
    }));
  };
  /** Who comes up this time: the right word and two others, each in a burrow of its own. Words already tried stay away. */
  const send = (tried: string[]) => {
    const seed = `${api.seed}:${index}:${wave}`, show = popWords(answer, others, tried, mix, seed), where = mix([0, 1, 2, 3, 4], seed + 'h');
    dens.forEach((d) => { d.gone = true; d.hit = -1; d.pal.arms('hold'); }); leaving.clear(); marks.forEach((m) => { m.no.visible = false; });
    show.forEach((w, k) => { const d = dens[where[k]]; d.turn = k; write(d, w, show); d.gone = tried.includes(w); d.shake = 9; });
  };
  let tried: string[] = [];
  /** All that come up together are written as large as each other. */
  const write = (d: Den, w: string, lot = [w]) => { d.word = w; d.sign.say(whole(w), undefined, kit.oneSize(lot.map(whole), SIGN.w / SIGN.h)); };
  const press = (id: string) => {
    const d = dens[Number(id.slice(1)) - 1]; if (!d || d.gone || over) return;
    if (d.word === answer) api.right(); else api.wrong(d.word);
  };
  return {
    stand,
    load: (i, start, mark) => {
      index = i; from = start; wave = -1; over = !!(mark.r || mark.x); tried = mark.w ?? [];
      answer = kind.answer(words[baseOf(i)]); others = choicesFor(api.game, i, 8, api.seed).filter((w) => w !== answer);
      { const c = api.now(), order = c ? orderOf(c.game, c.play) : words.map((_, k) => k); long = popTimes(order.indexOf(baseOf(i)), order.length, [answer, ...[...others].sort((a, b) => b.length - a.length).slice(0, 2)]); }
      leaving.clear(); dens.forEach((d) => { d.gone = true; d.hit = -1; }); marks.forEach((m) => { m.yes.visible = m.no.visible = false; });
      if (over) { const d = dens[2]; write(d, answer); marks.forEach((m, k) => { m.yes.visible = k === 2; }); d.gone = false; d.hit = mark.r ? 9 : -1; }
      hits();
    },
    change: (mark: MiniMark, before: MiniMark) => {
      tried = mark.w ?? [];
      if ((mark.n ?? 0) > (before.n ?? 0)) {
        const said = tried[tried.length - 1]; api.sound('wrong'); api.say(`Not ${said}.`);
        const d = dens.find((x) => !x.gone && x.word === said); if (d) { d.shake = 0; leaving.add(d); knock(d); marks[dens.indexOf(d)].no.visible = true; }
      }
      if (mark.r && !before.r) {
        over = true; api.sound('word');
        let d = dens.find((x) => !x.gone && x.word === answer); if (!d) { d = dens[2]; write(d, answer); }
        d.gone = false; d.hit = 0; knock(d); { const m = marks[dens.indexOf(d)]; m.no.visible = false; m.yes.visible = true; } // it goes down its burrow and leaves its word standing; the others stay a moment
        burst = { x: d.g.position.x, y: d.y + 1.6, z: d.g.position.z + 0.6, q: api.calm || !hammer ? 0 : LANDS };
      } else if (mark.x && !before.x) {
        over = true; api.sound('lost'); dens.forEach((x) => { x.gone = true; });
        const d = dens[2]; write(d, answer); d.gone = false; d.pal.arms('hold');
      }
      hits();
    },
    press,
    tick: (dt, g) => {
      now = g; if (burst && (burst.q -= dt) <= 0) { confetti.at(burst.x, burst.y, burst.z, 1); burst = null; } const down = hammer?.tick(dt) ?? 0;
      const t = Math.max(0, g - from - 0.35), n = Math.floor(t / long.wave), into = t - n * long.wave;
      if (!over && g - from > 0.35 && n !== wave) { wave = n; send(tried); }
      const won = dens.find((d) => d.hit >= 0);
      dens.forEach((d, i) => {
        if (d.hit >= 0) d.hit += dt; else if (won && won.hit > 1.1) d.gone = true;
        const aim = d.gone ? 0 : over ? 1 : popAt(into, d.turn, long.up, api.calm), want = aim > d.up ? 1 : 0, speed = api.calm ? 5 : d.shake < 0.45 ? 0 : want ? (aim < 1 ? 1.6 : 4.5) : 6;
        if (aim === 1 && d.up <= 0.21 && d.up + dt * speed > 0.21 && !over && !api.calm) api.sound('pop');
        d.shake += dt; if (leaving.has(d) && d.shake > 1) { leaving.delete(d); d.gone = true; } if (d.up < 0.01) marks[i].no.visible = false; d.up = want ? Math.min(aim, d.up + dt * speed) : Math.max(aim, d.up - dt * speed);
        const e = aim ? popRise(d.up, api.calm) : ease(d.up), shake = d.shake < 0.45 ? Math.sin(d.shake * 42) * 0.12 * (1 - d.shake / 0.45) : 0;
        d.g.visible = d.up > 0.01;
        d.g.position.y = d.y - (1 - e) * 2.75 + (api.calm ? 0 : Math.sin(now * 2.2 + i) * 0.035 * d.up);
        d.g.position.x = holes[i][0] + shake; d.g.rotation.z = (api.calm ? 0 : Math.sin(now * 1.8 + i * 2) * 0.015) + shake * 0.4;
        // Tapped: flat for a moment under the blow, then down the burrow. Its word stays, with a small jump.
        const drop = d.hit < 0 ? 0 : clamp((d.hit - (api.calm ? 0 : 0.2)) / 0.22, 0, 1), jump = api.calm || d.hit < 0 || d.hit > 0.6 ? 0 : Math.sin((d.hit / 0.6) * Math.PI);
        d.pal.position.set(d.pal.position.x, -drop * drop * 2.6, -drop * 0.4); d.pal.visible = drop < 1; d.sign.position.y = 0.7 + jump * 0.22;
        { const k = Math.max(hammer && d === under ? down : 0, api.calm || d.hit < 0 || drop >= 1 ? 0 : hammer ? 0 : clamp((d.hit - 0.03) / 0.04, 0, 1)); d.pal.scale.set(1.36 * (1 + k * 0.2), 1.36 * (1 - k * 0.45), 1.36 * (1 - k * 0.15)); }
        d.pal.blink(!api.calm && (now + i * 1.1) % 3.9 > 3.78 ? 0.1 : 1);
      });
      hits(); confetti.tick(dt);
    },
  };
}
