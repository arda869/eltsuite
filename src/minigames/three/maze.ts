import * as T from 'three';
import { kindOf } from '../kinds';
import { baseOf, chasers, choicesFor, DOORS, MAZE, mix, runFrom, runner, runTo, runWay, SAFE, START, touching, wordsOf, type Cell, type MiniMark, type MiniSteer, type Run } from '../rules';
import type { World } from '../world';
import { car, streets } from './grown';
import { at, group, mesh, type Sign } from './kit';
import { bothFrames } from './sentence';
import type { Stage } from './stage';

// Maze run: a garden maze at night with a word at each corner. Our fox runs to the one that fits the clue, and two
// grumpy neighbours go round to catch it. In a shared copy there is one fox, and whoever steered last steers it.

const BRIGHT = ['#ff6f91', '#36c5ff', '#ffab2e', '#8ee04e'], DUSK = ['#d8627c', '#4f9fc9', '#d39336', '#7fae58'], P = (c: { x: number; y: number }): [number, number] => [c.x - 5, c.y - 3];
/** The way round to this heading, a little at a time. */
const turn = (o: T.Object3D, to: number, dt: number) => { const d = Math.atan2(Math.sin(to - o.rotation.y), Math.cos(to - o.rotation.y)); return o.rotation.y + d * Math.min(1, dt * 14); };
/** They stop at the gate, before the board with the answer: it can still be read. */
const atGate = (c: Cell): Cell => ({ x: c.x, y: Math.min(6.55, Math.max(-0.3, c.y)) });
const LATE = 1.6; // seconds before another screen says what the steering one should have said

/** The garden, its hedges and the sky round it. The doors go into what comes back before it is drawn. */
function garden(stage: Stage) {
  const { scene, kit } = stage;
  scene.add(kit.sky('#2f97d0', '#c8ecf6', '#79c4e6', { dir: [-0.4, 0.5, -0.7], color: '#fff3cf', power: 0.5 }));
  scene.fog = new T.Fog('#8fd0ea', 90, 130);
  stage.light('#fff3dc', 2.1, [-5, 13, 5], '#dff2ff', '#7fae7a', 1.25, 11);
  const still = new T.Group();
  still.add(mesh(kit.box(12.4, 1.1, 11.6, 0.4), kit.mat('#b4814f'), 0, -0.62, 0), mesh(kit.box(11.5, 0.3, 7.5, 0.12), kit.mat('#d9bd86', { rough: 0.8 }), 0, -0.16, 0));
  const tile = kit.box(0.94, 0.1, 0.94, 0.08), light = kit.mat('#f8edd0', { rough: 0.75 }), dark = kit.mat('#ecdab0', { rough: 0.75 }), hedge = kit.box(1, 0.46, 1, 0.2);
  const green = kit.mat('#4fa646', { rough: 0.85, coat: 0, sheen: '#d2f7b0' }), top = kit.mat('#6cc257', { rough: 0.9, coat: 0, sheen: '#e4ffc8' });
  // The hedges are low enough that the fox above one is never hidden.
  MAZE.forEach((row, y) => [...row].forEach((c, x) => {
    const [X, Z] = P({ x, y });
    if (c !== '#') { const o = mesh(tile, (x + y) % 2 ? light : dark, X, -0.02, Z); o.castShadow = false; still.add(o); return; }
    still.add(mesh(hedge, green, X, 0.23, Z), mesh(kit.ball, top, X + kit.rr(-0.1, 0.1), 0.4, Z + kit.rr(0, 0.1), [0.44, 0.18, 0.4]));
    if (kit.r() > 0.5) still.add(mesh(kit.ball, kit.mat('#ffd9f0', { glow: ['#ff72c0', '#ffd24a', '#6fe3ff'][x % 3], glowBy: 1.8 }), X + kit.rr(-0.25, 0.25), 0.56, Z + kit.rr(0, 0.3), 0.075));
  }));
  // Clouds and crystals in the sky round it.
  const cloudy = kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#cfeaf7', glowBy: 0.25 }), puffs = [0, 1, 2].map(() => kit.cloud(cloudy, kit.rr(2, 4), 7));
  for (let i = 0; i < 34; i++) { const c = puffs[i % 3].clone(), a = (i / 34) * 6.28; c.position.set(Math.cos(a) * kit.rr(9, 13), -3.4 + kit.rr(-0.6, 0.8), Math.sin(a) * kit.rr(8, 14)); scene.add(c); }
  for (const [x, z, c, s] of [[-7.4, 1.6, '#7af0ff', 1.2], [7.4, -1, '#ff8ae0', 1.3], [-7.5, -3, '#ffc14d', 1.4], [7.4, 3, '#7af0ff', 1.1], [-3, -8, '#ff8ae0', 1.6], [4, 8, '#ffc14d', 1.4]] as const) for (let i = 0; i < 5; i++) {
    const o = mesh(kit.cone(0.2 * s, kit.rr(0.8, 1.5) * s, 6), kit.mat(c, { rough: 0.1, flat: true, glow: c, glowBy: 0.75 }), x + kit.rr(-0.4, 0.4) * s, -0.3, z + kit.rr(-0.3, 0.3) * s); o.rotation.set(kit.rr(-0.4, 0.4), kit.rr(0, 3), kit.rr(-0.45, 0.45)); still.add(o);
  }
  const dust = kit.keep(new T.BufferGeometry()), pts: number[] = []; for (let i = 0; i < 700; i++) pts.push(kit.rr(-45, 45), kit.rr(-30, -6), kit.rr(-48, 40)); dust.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  scene.add(new T.Points(dust, kit.keep(new T.PointsMaterial({ color: '#ffffff', size: 0.14, fog: false }))));
  return still;
}

/** Wide signs, and the maze seen from lower where its place is low. */
const SIGNS = { wide: { w: 8.3, h: 1.6, up: 1.12 }, side: { w: 6.3, h: 1.75, up: 1.6 }, tall: { w: 5.6, h: 1.9, up: 3.4 } };
const planOf = (stage: Stage) => { const { how } = stage.api.zones(), SIGN = SIGNS[how]; return { how, SIGN, SX: SIGN.w / 2 + 0.16, SZ: SIGN.h * 0.33 + 0.44 }; };
export const mazeWorld = (stage: Stage) => bothFrames(stage, () => {
  const { how, SIGN, SX, SZ } = planOf(stage), x = SX + SIGN.w / 2 + 0.06, z = 4 + SZ + SIGN.h * 0.46, up = SIGN.h * 0.3; stage.cam.fov = 11;
  stage.frame([[-x, 0.75 + up, -z], [x, 0.75 + up, -z], [-x, 0.35 - up, z], [x, 0.35 - up, z]], [0, SIGN.up, 1], how === 'wide' ? { left: 0.02, right: 0.98, top: 0.36, bottom: 0.98 } : how === 'side' ? { left: 0.01, right: 0.99, top: 0.03, bottom: 0.97 } : { left: 0.015, right: 0.985, top: -0.8, bottom: 1.8 });
}, running);
function running(stage: Stage): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), kind = kindOf(api.game.game), grown = kit.look === 'adult', EDGES = grown ? DUSK : BRIGHT, INK = grown ? '#241f1c' : '#3f2a22';
  const { SIGN, SX, SZ } = planOf(stage);
  const still = grown ? new T.Group() : garden(stage), tile = kit.box(0.94, 0.1, 0.94, 0.08);
  if (grown) { const cells = MAZE.flatMap((row, y) => [...row].map((c, x) => ({ wall: c === '#', at: P({ x, y }) }))); streets(stage, cells.filter((c) => c.wall).map((c) => c.at), cells.filter((c) => !c.wall).map((c) => c.at)); }
  // The doors: a lit step and two posts, and a board with the word.
  const boards: Sign[] = [], bars: T.Object3D[] = [];
  DOORS.forEach((d, i) => {
    const [X, Z] = P(d), up = d.y < 0, c = EDGES[i], step = mesh(tile, kit.mat('#fff2c8', { glow: c, glowBy: 0.9 }), X, -0.01, Z); step.castShadow = false; still.add(step);
    for (const k of [-1, 1]) still.add(mesh(kit.cyl(0.1, 0.13, 0.75, 16), kit.toy(c), X + k * 0.58, 0.3, Z), mesh(kit.ball, kit.mat('#ffffff', { glow: c, glowBy: 2 }), X + k * 0.58, 0.76, Z, 0.13));
    const b = kit.sign({ ...SIGN, wood: '#fffaf0', edge: c, ink: INK }); b.position.set(X < 0 ? -SX : SX, up ? 0.75 : 0.35, Z + (up ? -SZ : SZ)); b.rotation.x = -1; scene.add(b); boards.push(b);
    const bar = kit.bake(group(...[-0.3, 0, 0.3].map((q) => mesh(kit.box(0.1, 0.8, 0.1, 0.04), kit.mat('#5b3d28'), q, 0.38, 0)), mesh(kit.box(1, 0.1, 0.12, 0.04), kit.mat('#5b3d28'), 0, 0.55, 0))); bar.position.set(X, 0, Z - (up ? -0.45 : 0.45)); bar.visible = false; scene.add(bar); bars.push(bar);
  });
  scene.add(kit.bake(still));
  if (kit.fine) DOORS.forEach((d, i) => { const g = new T.PointLight(EDGES[i], 1.6, 4, 1.8), [X, Z] = P(d); g.position.set(X, 1.3, Z); scene.add(g); });

  const fox = grown ? car(kit) : kit.pal({ body: '#ff9350', belly: '#fff2e0', ears: 'cat', scarf: '#36c5ff' }), lamp = new T.PointLight('#ffb65c', 5, 5.5, 1.6); fox.scale.setScalar((grown ? 0.86 : 0.94) * 1.15); scene.add(fox, lamp);
  const grumps = [0, 1].map(() => { const g = grown ? car(kit, true) : kit.pal({ body: '#ff3f62', belly: '#ff9aa9', ears: 'horn', mood: 'grump', glow: 0.12 }); g.scale.setScalar(0.88); scene.add(g); return g; });
  // The way the fox is going, in small lights.
  const spark = kit.mat('#fff4c4', { glow: '#ffc93a', glowBy: 1.7 }), trail = Array.from({ length: 30 }, () => { const o = mesh(kit.ball, spark, 0, 0.16, 0, 0.1); o.castShadow = false; o.visible = false; scene.add(o); return o; });
  const confetti = kit.confetti(api.calm ? 0 : 34); scene.add(confetti);

  let from = 0, now = 0, seen = 0, answer = '', signs: string[] = [], shut: number[] = [], flip = false, over = false, joy = false;
  let run: Run = runFrom([START]), sent = 0, home = 0, done = false, owed: { at: number; what: 'caught' | 'door' } | null = null, dizzy = 9, sentKey = '';
  const doorAt = (c: Cell) => DOORS.findIndex((d) => d.x === c.x && d.y === c.y);
  const hits = () => api.hits(over ? [] : signs.flatMap((w, i) => {
    if (!w || shut.includes(i)) return [];
    const X = boards[i].position.x, Z = P(DOORS[i])[1], up = Z < 0, a = stage.place(new T.Vector3(X - SIGN.w / 2, 0.4, Z + (up ? -1.6 : -0.85) * (SIGN.h / 1.42))), b = stage.place(new T.Vector3(X + SIGN.w / 2, 0.4, Z + (up ? 0.85 : 1.6) * (SIGN.h / 1.42)));
    return [{ id: 'd' + (i + 1), label: w, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y, key: String(i + 1), body: boards[i] }];
  }));
  const dress = (w: string[]) => {
    shut = signs.flatMap((s, i) => (!s || w.includes(s) ? [i] : []));
    boards.forEach((b, i) => { b.visible = !!signs[i]; bars[i].visible = shut.includes(i); if (signs[i] && w.includes(signs[i])) b.say(signs[i], '#a89a88'); });
  };
  const send = (r: Run | null) => { if (!r || over || owed) return; api.sound('tap'); api.steer(r); };
  /** What came of the running: said by the screen that steered, or a moment later by any other. */
  const settle = (what: 'caught' | 'door') => {
    owed = null; const d = doorAt(runner(run, now - sent).next);
    if (what === 'door' && signs[d] === answer) { api.right(); return; }
    if (what === 'door') api.wrong(signs[d] ?? ''); else api.caught();
    if (!over) api.steer({ ...runFrom([START]), home: 1 });
  };
  return {
    load: (i, start, mark) => {
      from = start; now = seen = start; over = !!(mark.r || mark.x); joy = !!mark.r; done = false; owed = null; dizzy = 9; sentKey = '';
      answer = kind.answer(words[baseOf(i)]); signs = ['', '', '', '']; choicesFor(api.game, i, 4, api.seed).forEach((w, k) => { signs[k] = w; });
      flip = mix([0, 1], `${api.seed}:${i}:way`)[0] === 1; run = runFrom([START]); sent = home = start;
      { const one = kit.oneSize(signs, SIGN.w / SIGN.h); boards.forEach((b, k) => { if (signs[k]) b.say(signs[k], INK, one); }); } dress(mark.w ?? []); fox.arms('down'); hits();
    },
    change: (mark: MiniMark, before: MiniMark) => {
      if ((mark.n ?? 0) > (before.n ?? 0)) { api.sound('wrong'); api.say(`Not ${mark.w?.[mark.w.length - 1] ?? ''}.`); dress(mark.w ?? []); dizzy = 0; }
      if ((mark.h ?? 0) > (before.h ?? 0)) { api.sound('caught'); api.say('Caught. Back to the start.'); dizzy = 0; }
      if (mark.r && !before.r) { over = joy = true; api.sound('word'); fox.arms('up'); const [X, Z] = P(DOORS[Math.max(0, signs.indexOf(answer))]); confetti.at(X, 0.8, Z, 1.1); }
      if (mark.x && !before.x) { over = true; api.sound('lost'); signs.forEach((w, i) => { if (w && w !== answer) boards[i].say(w, '#c9bda9'); }); }
      hits();
    },
    steer: (m: MiniSteer | null) => {
      if (!m) return;
      const key = `${m.t}:${m.u}`, v = m.v as Run & { home?: 1 }; if (key === sentKey || !Array.isArray(v?.c) || !v.c.length) return;
      sentKey = key; run = v; sent = m.t; done = false; owed = null; if (v.home) home = m.t;
    },
    press: (id) => { const d = Number(id.slice(1)) - 1; if (DOORS[d]) send(runTo(run, now - sent, DOORS[d], shut)); },
    move: (to) => send(runWay(run, now - sent, to, shut)),
    where: () => stage.place(fox.position),
    tap: (x, y) => {
      const p = stage.point(x, y, { y: 0 }), all: Cell[] = MAZE.flatMap((row, j) => [...row].flatMap((c, i) => (c === '.' ? [{ x: i, y: j }] : [])));
      const near = all.map((c) => ({ c, d: Math.hypot(c.x - 5 - p.x, c.y - 3 - p.z) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 1.6) send(runTo(run, now - sent, near.c, shut));
    },
    tick: (dt, g) => {
      now = g; dizzy += dt;
      // Every moment since the last picture is looked at, so a slow device misses nothing.
      if (!over && !owed) for (let t = Math.max(seen, g - 6); t <= g && !owed; t += 0.05) {
        const r = runner(run, t - sent);
        if (r.there && !done && run.c.length > 1) { done = true; if (doorAt(r.next) >= 0) { owed = { at: t, what: 'door' }; break; } }
        // Until it sets off nothing can happen to it: there is time to read the clue.
        if (run.c.length > 1 && t - home > SAFE && doorAt(r.at) < 0 && chasers(t - from, flip).some((c) => touching(c, r))) owed = { at: t, what: 'caught' };
      }
      seen = g;
      if (owed && !over && (api.mine() || g - owed.at > LATE)) settle(owed.what);
      const at0 = owed ? owed.at : g, r = runner(run, at0 - sent), [X, Z] = P(atGate(r)), going = !r.there && !over;
      fox.position.set(X, 0.04 + (api.calm ? 0 : Math.abs(Math.sin(now * (going ? 11 : joy ? 7 : 3))) * (going ? 0.13 : joy ? 0.3 : 0.05)), Z);
      fox.rotation.x = -0.55; fox.rotation.y = going ? Math.max(-0.9, Math.min(0.9, (r.next.x - r.at.x) * 0.9)) : 0; fox.rotation.z = dizzy < 0.8 && !api.calm ? Math.sin(dizzy * 26) * 0.25 * (1 - dizzy / 0.8) : 0;
      if (grown) { fox.position.y = 0.04; fox.rotation.set(0, turn(fox, going ? Math.atan2(r.next.x - r.at.x, r.next.y - r.at.y) : run.c.length > 1 ? fox.rotation.y : 0, dt), fox.rotation.z); }
      // At peace for a moment: it shows by coming and going.
      fox.visible = over || api.calm || !(run.c.length > 1 ? g - home <= SAFE && home !== from : chasers(g - from, flip).some((c) => Math.hypot(c.x - r.x, c.y - r.y) < 1.4)) || Math.floor(g * 6) % 3 > 0; fox.blink(!api.calm && now % 3.7 > 3.58 ? 0.1 : 1);
      lamp.position.set(X, 1.9, Z + 0.7);
      chasers(at0 - from, flip).forEach((c, i) => {
        const o = grumps[i], [x, z] = P(c), side = x - o.position.x, deep = z - o.position.z, was = o.rotation.y; at(o, x, 0.04 + (api.calm ? 0 : Math.abs(Math.sin(now * 7 + i)) * 0.07), z, Math.max(-0.8, Math.min(0.8, side * 14))); o.rotation.x = -0.55; o.rotation.z = api.calm ? 0 : Math.sin(now * 6 + i * 2) * 0.08;
        if (grown) { o.position.y = 0.04; o.rotation.set(0, was, 0); if (Math.abs(side) + Math.abs(deep) > 0.0005) o.rotation.y = turn(o, Math.atan2(side, deep), dt); }
        o.visible = !over;
      });
      const way = going ? r.rest : [];
      trail.forEach((o, i) => { const c = way[i]; o.visible = !!c; if (c) { const [x, z] = P(c); o.position.set(x, 0.16 + (api.calm ? 0 : Math.sin(now * 4 + i) * 0.03), z); } });
      confetti.tick(dt);
    },
  };
}
