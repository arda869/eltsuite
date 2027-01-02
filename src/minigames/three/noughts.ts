import * as T from 'three';
import { computersTurn, matchOf, mayAnswer, boardOf, promptAt, SIDES, type Side } from '../classicRules';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { cutlery, glowing, lamp, spot } from './adult';
import { pictureAt } from '../dress';
import { bounce, crossShape, cupOf, face, glassy, halo, herringbone, grain, metal, stone, surfaced, turned, type Face } from './classic';
import { at, ease, group, mesh, type Pal, type V3 } from './kit';
import type { Stage } from './stage';

// Noughts and crosses. The board stands in a garden, or is set into a stone table in a café. Both are played the same way: a
// square is chosen, what it asks stands over the picture, and a right answer brings the mark down on it. What the marks are
// comes from the play each time (matchOf), so every screen shows the same board.

type Square = { g: T.Group; tile: T.Mesh; face: Face; lit: T.Material; plain: T.Material; mark: T.Object3D | null; side: Side | null; fall: number; up: number };
type Table = {
  /** Everything on the board: x to the right, y up the board, z towards us. */
  board: T.Group; squares: Square[]; w: number;
  make: (side: Side) => T.Object3D;
  /** How far up a mark comes from, how long it takes, and how high it lies. */
  from: number; takes: number; lies: number; bounces: boolean;
  /** A line across the winning squares, one unit long. */
  line: T.Object3D;
  tick?: (dt: number, now: number, s: { side: Side; won: Side | null; over: boolean; calm: boolean }) => void;
};
/** How many letters a square can hold and still be read on a phone. Longer ones, and the squares show their numbers. */
const FITS = { 3: 30, 4: 14 } as Record<number, number>;

/** The board is as high as the frame, less a little. */
const WHOLE = { left: 0, right: 1, top: 0.03, bottom: 0.97 };

function played(stage: Stage, t: Table): World {
  const { api } = stage, all = playable(api.game.items ?? [], 'noughts'), { size } = boardOf(api.game.settings), n = size * size, short = all.every((i) => i.w.length <= FITS[size]);
  const most = short ? stage.kit.oneSize(all.map((i) => (pictureAt(i, 'w') ? '' : i.w)), 0.82 / 0.68) : undefined;
  let game = '', seen = '', side: Side = 0, won: Side | null = null, over = false, now = 0, drawn = 9;
  t.line.visible = false; t.board.add(t.line);
  const read = () => {
    const c = api.now(); if (!c) return null;
    const m = matchOf(c.game, c.play, all.length), turn = c.ended ? m.turns[c.i] ?? null : null;
    return { c, m, turn, board: turn?.board ?? m.board, game: turn?.game ?? m.game, id: `${seedOf(c.play)}:${turn?.game ?? m.game}`, q: c.ended ? undefined : markOf(c.play, c.i).q };
  };
  const show = (jump: boolean) => {
    const s = read(); if (!s) return;
    // A new game, or the same one played again.
    if (s.id !== game) {
      game = s.id; t.line.visible = false; won = null;
      t.squares.forEach((x, q) => { if (x.mark) t.board.remove(x.mark); x.mark = null; x.side = null; x.face.visible = true; const it = all[promptAt(all.length, seedOf(s.c.play), n, s.game, q)]; x.face.set(short ? { w: it.w, p: pictureAt(it, 'w') } : { w: String(q + 1) }, undefined, most); });
    }
    t.squares.forEach((x, q) => {
      const v = s.board[q];
      if (v !== null && x.side !== v) { if (x.mark) t.board.remove(x.mark); x.mark = t.make(v); x.side = v; x.fall = jump ? 1 : 0; t.board.add(x.mark); x.face.visible = false; if (!jump) api.sound('place'); }
      x.tile.material = s.q === q || s.turn?.line?.includes(q) ? x.lit : x.plain;
    });
    side = s.turn?.side ?? s.m.side; over = !!s.turn?.end;
    const line = s.turn?.line; won = s.turn?.winner ?? null;
    if (line && !t.line.visible) {
      const a = t.squares[line[0]].g.position, b = t.squares[line[line.length - 1]].g.position; drawn = jump ? 9 : 0;
      t.line.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, t.lies); t.line.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); t.line.userData.long = Math.hypot(b.x - a.x, b.y - a.y) + t.w * 0.62; t.line.visible = true;
    }
    const can = !s.c.ended && s.q === undefined && !s.m.over && !computersTurn(s.c.play, s.c.people, s.m.side) && mayAnswer(s.c.play, s.c.people, api.me, s.m.side);
    const sig = JSON.stringify([can, s.board, s.game, s.q]); if (sig === seen) return; seen = sig;
    t.board.updateMatrixWorld(true);
    api.hits(!can ? [] : t.squares.flatMap((x, q) => {
      if (s.board[q] !== null) return [];
      const p = (a: number, b: number) => stage.place(new T.Vector3(x.g.position.x + a * t.w * 0.48, x.g.position.y + b * t.w * 0.48, t.lies * 0.5).applyMatrix4(t.board.matrixWorld)), c = [p(-1, -1), p(1, -1), p(-1, 1), p(1, 1)], xs = c.map((v) => v.x), ys = c.map((v) => v.y);
      return [{ id: 'q' + q, label: `Square ${q + 1}: ${all[promptAt(all.length, seedOf(s.c.play), n, s.game, q)].w}`, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), body: x.g, ...(q < 9 ? { key: String(q + 1), ...(short ? {} : { told: true as const }) } : {}) }];
    }));
  };
  let first = true;
  return {
    load: () => { show(first); first = false; },
    change: (m, before) => {
      if ((m.r || m.x) && !(before.r || before.x)) {
        show(false); const s = read();
        if (s?.turn?.end === 'won') api.sound('word'); else if (m.r) api.sound('coin'); else api.sound('wrong');
        if (s?.turn) api.say(s.turn.ok || s.board[s.turn.q] !== null ? `${SIDES[s.board[s.turn.q] ?? 0]} take square ${s.turn.q + 1}.` : 'The square stays open.');
      } else { if (m.q !== before.q) api.sound('pop'); show(false); }
    },
    press: (id) => api.reply('q:' + id.slice(1)),
    tick: (dt, g) => {
      now = g; show(false); const calm = api.calm; drawn += dt;
      for (const x of t.squares) {
        const goal = x.tile.material === x.lit ? 1 : 0; x.up += (goal - x.up) * Math.min(1, dt * 10); x.g.position.z = x.up * t.w * 0.09;
        if (!x.mark) continue;
        x.fall = Math.min(1, x.fall + dt / (calm ? 0.2 : t.takes));
        const h = calm ? 0 : t.bounces ? bounce(x.fall) : 1 - ease(Math.min(1, x.fall * 1.15)), wave = won !== null && x.tile.material === x.lit && !calm ? Math.abs(Math.sin(now * 4 + x.g.position.x)) * t.w * 0.1 : 0;
        x.mark.position.set(x.g.position.x, x.g.position.y, t.lies + x.g.position.z + h * t.from + wave); x.mark.scale.setScalar(calm ? ease(x.fall) || 0.01 : 1);
      }
      if (t.line.visible) t.line.scale.set(Math.max(0.01, ease(drawn / (calm ? 0.1 : 0.5))) * (t.line.userData.long as number), 1, 1);
      t.tick?.(dt, now, { side, won, over, calm });
    },
  };
}
const spots = (size: number, w: number): V3[] => Array.from({ length: size * size }, (_, q) => [((q % size) - (size - 1) / 2) * w, ((size - 1) / 2 - Math.floor(q / size)) * w, 0]);

/** A big wooden board on a hill, with fat toy marks and a friend for each side. */
export function gardenBoardWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { size } = boardOf(api.game.settings), W = 7.05 / size, F = -3.6;
  scene.add(kit.sky('#3f9df2', '#a9e0ff', '#eaf8ff', { dir: [-0.5, 0.45, -0.8], color: '#fff3c4', power: 0.6 })); scene.fog = new T.Fog('#c3e8fb', 30, 110);
  stage.light('#fff0cf', 3.1, [-6, 10, 9], '#d8efff', '#8fb765', 1.2, 13); { const r = 7.05 / 2 + 0.52; stage.frame([[-r, 0.2 - r, 0], [r, 0.2 - r, 0], [-r, 0.2 + r, -0.5], [r, 0.2 + r, -0.5]], [0, 0.1, 1], WHOLE); }
  const set = new T.Group(), grass = kit.mat('#7fcb52', { rough: 0.9, coat: 0, sheen: '#eaffb0' });
  set.add(mesh(kit.sph, grass, 0, F - 9.2, -1, [30, 9.6, 14]), mesh(kit.sph, kit.mat('#6fbd4c', { rough: 0.95, coat: 0 }), -22, F - 5, -26, [24, 11, 12]), mesh(kit.sph, kit.mat('#8ad062', { rough: 0.95, coat: 0 }), 20, F - 6, -30, [28, 13, 12]));
  for (const [x, z, s, c] of [[-8.2, -5, 2.1, '#4fae5a'], [-11.6, -3, 2.5, '#3f9c55'], [8.6, -5.4, 2.3, '#5bb85c'], [12.2, -3.4, 2.7, '#46a552'], [-15.5, -7, 2.8, '#58b35f'], [16.6, -8, 3, '#4fae5a'], [-5.6, -9, 2, '#66bf62'], [5.4, -9.5, 2.1, '#58b35f']] as const) { const o = kit.tree(c, s); o.position.set(x, F - 0.1 - Math.abs(x) * 0.05, z); set.add(o); }
  for (let i = 0; i < 46; i++) { const x = kit.rr(-12, 12), z = kit.rr(0.8, 4.6); const f = kit.flower(['#ff7d9c', '#ffffff', '#ffd24a', '#b18cff'][i % 4], kit.rr(0.8, 1.25)); f.position.set(x, F + 0.32 - (x * x) * 0.006 - (z - 1) * 0.02, z); if (Math.abs(x) > 3.2 || z > 2.8) set.add(f); }
  scene.add(kit.bake(set), kit.grass(900, () => { const x = kit.rr(-13, 13), z = kit.rr(-1, 5); return [x, F + 0.36 - x * x * 0.006 - Math.max(0, z - 1) ** 2 * 0.02, z]; }, '#6cc244'));
  const clouds = [[-9, 5.2, -22, 4.2], [7, 6.4, -26, 5], [15, 3.6, -24, 3.6], [-18, 3, -28, 4.4]].map(([x, y, z, w]) => { const o = kit.cloud(kit.cloudMat('#ffffff', 0.35), w, 9); o.position.set(x, y, z); scene.add(o); return o; });
  // The board: a frame of round logs' colour, held by two posts, and a tile for each square.
  const board = new T.Group(), body = new T.Group(), oak = kit.keep(grain(kit, '#d79a56', '#7a4417', '#ffe0a8')), logs = surfaced(kit, oak, { rough: 0.55, coat: 0.5 }), back = kit.mat('#9a5f30', { rough: 0.7 }), S = W * size;
  body.add(mesh(kit.box(S + 0.5, S + 0.5, 0.42, 0.18), back, 0, 0, -0.36)); board.add(kit.bake(body));
  for (const s of [-1, 1]) { const a = mesh(kit.box(S + 1.0, 0.42, 0.66, 0.2), logs, 0, s * (S / 2 + 0.24), -0.16), b = mesh(kit.box(S + 1.0, 0.42, 0.66, 0.2), logs, s * (S / 2 + 0.24), 0, -0.17); b.rotation.z = Math.PI / 2; board.add(a, b); for (const k of [-1, 1]) board.add(mesh(kit.sph, kit.toy('#ffd23e'), s * (S / 2 + 0.24), k * (S / 2 + 0.24), 0.22, [0.17, 0.17, 0.09])); }
  for (const s of [-1, 1]) { const p = mesh(kit.box(3.2, 0.5, 0.5, 0.2), logs, s * (S / 2 - 0.7), -S / 2 - 0.9, -0.5); p.rotation.z = Math.PI / 2; board.add(p); }
  const plain = ['#ffe9c6', '#fbd9a0'].map((c) => kit.mat(c, { rough: 0.6, coat: 0.35 })), lit = kit.mat('#ffd957', { rough: 0.5, glow: '#ffb400', glowBy: 0.28 }), tile = kit.box(W - 0.12, W - 0.12, 0.3, 0.13);
  const squares = spots(size, W).map((p, q): Square => {
    const base = plain[(q % size + Math.floor(q / size)) % 2], m = mesh(tile, base), f = face(stage, W * 0.82, W * 0.68, '#4a2c1a'), g = group(m, f); f.position.z = 0.16; g.position.set(...p); board.add(g);
    return { g, tile: m, face: f, lit, plain: base, mark: null, side: null, fall: 1, up: 0 };
  });
  board.position.set(0, 0.2, -0.3); board.rotation.x = -0.13; scene.add(board);
  const cross = crossShape(kit, W * 0.4, W * 0.21, W * 0.13, W * 0.06), nought = kit.keep(new T.TorusGeometry(W * 0.285, W * 0.115, 24, 64)), red = kit.toy('#ff4f5e'), blue = kit.toy('#2b86ff');
  const line = mesh(kit.box(1, W * 0.1, W * 0.1, W * 0.04), kit.toy('#ffd23e', { glow: '#ffb000', glowBy: 0.5 })); const bar = group(line); line.position.z = W * 0.3;
  // A friend for each side: the one whose turn it is hops.
  const badge = (side: Side) => { const o = side ? mesh(kit.keep(new T.TorusGeometry(0.115, 0.05, 14, 32)), blue) : mesh(crossShape(kit, 0.17, 0.085, 0.05, 0.022), red); return o; };
  const friends = ([0, 1] as Side[]).map((s) => {
    const pal: Pal = kit.pal(s ? { body: '#5aa9ff', belly: '#e4f2ff', ears: 'bear' } : { body: '#ff8a72', belly: '#ffe9dd', ears: 'cat' }), b = badge(s); b.position.set(0, 0.47, 0.44); pal.add(b);
    const g = group(pal); at(g, s ? 4.85 : -4.85, F + 0.12, 1.1, s ? -0.35 : 0.35); g.scale.setScalar(1.36); scene.add(g); return { pal, y: 0 };
  });
  const fun = kit.confetti(44); scene.add(fun); let party = false;
  return played(stage, {
    board, squares, w: W, from: 5.5, takes: 0.75, lies: 0.3, bounces: true, line: bar, make: (s) => (s ? mesh(nought, blue) : mesh(cross, red)),
    tick: (dt, now, s) => {
      if (s.won !== null && !party && !s.calm) fun.at(0, 0.6, 3, 1.5); party = s.won !== null; fun.tick(dt);
      friends.forEach((f, i) => {
        const mine = s.won !== null ? s.won === i : !s.over && s.side === i; f.y += ((mine ? 1 : 0) - f.y) * Math.min(1, dt * 6);
        f.pal.position.y = s.calm ? 0 : Math.abs(Math.sin(now * (s.won === i ? 7 : 3.6))) * 0.2 * f.y; f.pal.arms(s.won === i ? 'up' : mine ? 'cheer' : 'down');
        f.pal.look(i ? -1 : 1, 0.6); f.pal.blink(!s.calm && (now + i * 1.7) % 4.1 > 3.98 ? 0.1 : 1);
      });
      clouds.forEach((c, i) => { c.position.x += s.calm ? 0 : dt * 0.06 * (i % 2 ? 1 : -1); });
    },
  });
}

/** A café table at night: the board is set into dark stone in brass, the crosses are brass and the noughts pale stone. */
export function cafeBoardWorld(stage: Stage): World {
  const { scene, kit, api } = stage, { size } = boardOf(api.game.settings), W = 6.9 / size, F = -7;
  scene.background = new T.Color('#120d0c'); scene.fog = new T.Fog('#120d0c', 20, 52);
  stage.light('#ffdcb4', 0.62, [-7, 10, 4], '#8f86a8', '#2a1a12', 0.55, 13); { const r = 6.9 / 2 + 0.35; stage.frame([[-r, 0, -r], [r, 0, -r], [-r, 0, r], [r, 0, r]], [0, 4, 1], WHOLE); }
  // The floor below, laid in wood, and two chairs drawn up to the table.
  scene.add(herringbone(kit, ['#5a3a26', '#4d3020', '#654330'], F, 0.9, 34));
  const brass = metal(kit, '#f0bd66', 0.3, 13, 0.34), pale = kit.keep(new T.MeshPhysicalMaterial({ color: '#f3ece0', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 3 })), black = surfaced(kit, stone(kit, '#171b20', '#c9d2dc', '#e0b260'), { rough: 0.22, coat: 0.9 });
  // The table.
  const R = 6.9, top = mesh(kit.keep(new T.CircleGeometry(R, 96)), black, 0, 0, 0); top.rotation.x = -Math.PI / 2; top.castShadow = false;
  const edge = mesh(turned(kit, [[R - 0.02, 0.0], [R + 0.07, -0.02], [R + 0.11, -0.12], [R + 0.07, -0.24], [R - 0.1, -0.28]], 128), brass); scene.add(top, edge);
  const inlaid = mesh(kit.keep(new T.RingGeometry(R - 0.42, R - 0.36, 128)), brass, 0, 0.006, 0); inlaid.rotation.x = -Math.PI / 2; scene.add(inlaid);
  const velvet = kit.mat('#5d1f2a', { rough: 1, coat: 0, sheen: '#ff9c8f' });
  for (const s of [-1, 1]) { const g = new T.Group(); g.add(mesh(kit.cyl(1.75, 1.7, 0.5, 48), velvet, 0, -1.7, 0), mesh(kit.keep(new T.TorusGeometry(1.75, 0.22, 16, 48)), velvet, 0, -1.5, 0)); g.children[1].rotation.x = Math.PI / 2; const b = mesh(kit.keep(new T.TorusGeometry(1.85, 0.16, 16, 40, Math.PI)), kit.mat('#2c1a12', { rough: 0.4, coat: 0.7 }), 0, 0.1, 0); b.rotation.set(Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(b); for (const a of [-0.9, -0.3, 0.3, 0.9]) { const p = mesh(kit.cap(0.05, 1.5, 10), kit.mat('#2c1a12', { rough: 0.4, coat: 0.7 }), Math.cos(a) * 1.85 * s, -0.75, Math.sin(a) * 1.85); g.add(p); } g.position.set(s * 9.2, 0, -1.2); scene.add(g); }
  // Two more tables, further off, each with its candle: what a tall screen sees over ours.
  for (const [x, z, r] of [[-6.4, -14.5, 3.4], [6.6, -17, 3.4], [-1.2, -24, 3.6]] as const) {
    const t = group(mesh(kit.cyl(r, r, 0.16, 72), black, 0, -0.1, 0), mesh(kit.keep(new T.TorusGeometry(r + 0.02, 0.07, 10, 96)), brass, 0, -0.1, 0), mesh(kit.cyl(0.3, 0.36, 0.34, 28), kit.mat('#fbeed2', { rough: 0.6, glow: '#ff9d3c', glowBy: 0.5 }), 0.3, 0.17, 0), mesh(kit.sph, glowing(kit, '#ffcf7a', 3), 0.3, 0.52, 0, [0.06, 0.15, 0.06])); t.children[1].rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const c = cupOf(kit, pale, brass); at(c, s * 1.7, 0, 0.7 * s, s); t.add(c); }
    const pool = mesh(kit.keep(new T.CircleGeometry(r * 0.75, 48)), kit.keep(new T.MeshBasicMaterial({ map: halo(kit), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })), 0.3, 0.012, 0); pool.rotation.x = -Math.PI / 2; pool.castShadow = pool.receiveShadow = false; t.add(pool);
    t.position.set(x, 0, z); scene.add(t);
  }
  // The board lies in the stone: x to the right, y away from us, z up.
  const board = new T.Group(), S = W * size; board.rotation.x = -Math.PI / 2; board.position.set(0, 0.012, 0.05); scene.add(board);
  const strip = (l: number, x: number, y: number, up: boolean, w = 0.045) => { const o = mesh(kit.box(l, w, 0.02, 0.006), brass, x, y, 0); if (up) o.rotation.z = Math.PI / 2; o.castShadow = false; board.add(o); };
  for (let i = 1; i < size; i++) { strip(S - 0.16, 0, (i - size / 2) * W, false, 0.07); strip(S - 0.16, (i - size / 2) * W, 0, true, 0.07); }
  for (const s of [-1, 1]) { strip(S + 0.34, 0, s * (S / 2 + 0.17), false); strip(S + 0.34, s * (S / 2 + 0.17), 0, true); for (const k of [-1, 1]) { const o = mesh(kit.box(0.2, 0.2, 0.03, 0.01), brass, s * (S / 2 + 0.17), k * (S / 2 + 0.17), 0); o.rotation.z = Math.PI / 4; board.add(o); } }
  const none = kit.keep(new T.MeshBasicMaterial({ visible: false })), lit = kit.keep(new T.MeshPhysicalMaterial({ color: '#7a4a16', roughness: 0.6, emissive: '#ff9c2e', emissiveIntensity: 0.1, transparent: true, opacity: 0.85 })), tile = kit.box(W - 0.12, W - 0.12, 0.012, 0.005);
  const squares = spots(size, W).map((p): Square => {
    const m = mesh(tile, none), f = face(stage, W * 0.82, W * 0.66, '#fff3dc'), g = group(m, f); m.castShadow = false; f.position.z = 0.02; g.position.set(...p); board.add(g);
    return { g, tile: m, face: f, lit, plain: none, mark: null, side: null, fall: 1, up: 0 };
  });
  const cross = crossShape(kit, W * 0.36, W * 0.13, W * 0.05, W * 0.035), nought = kit.keep(new T.LatheGeometry(ringOutline(W * 0.2, W * 0.355, W * 0.12), 72)); nought.rotateX(Math.PI / 2);
  const make = (s: Side) => (s ? mesh(nought, pale) : mesh(cross, brass));
  const beam = kit.keep(new T.MeshBasicMaterial({ color: '#ffd48a', transparent: true, opacity: 0.95, toneMapped: false })), bar = group(mesh(kit.box(1, 0.07, 0.03, 0.01), beam, 0, 0, W * 0.16));
  // The spare marks of each side, in a small pile, with a light on whoever's turn it is.
  const side = S / 2 + 0.98, piles = ([0, 1] as Side[]).map((s) => {
    const g = new T.Group(), x = s ? side : -side, k = size === 4 ? 1.1 : 0.82;
    for (let i = 0; i < 4; i++) { const o = make(s); o.rotation.set(-Math.PI / 2, 0, (s ? 0.3 : 0.12) + i * 0.09); o.scale.setScalar(0.8 * k); o.position.set(i * 0.02, W * 0.065 * k + i * W * 0.108 * k, i * 0.015); g.add(o); }
    g.position.set(x, 0, 1.9); scene.add(g);
    const l = spot(stage, '#ffe2b4', 0, [x * 1.1, 6, 3.4], [x, 0, 1.9], 0.2, 0.9, false); return l;
  });
  // Coffee, with a spoon; a candle in its glass.
  const coffee = cupOf(kit, pale, brass); at(coffee, side + 0.28, 0, -2.25, 0.5); coffee.scale.setScalar(1.12); scene.add(coffee);
  const spoon = mesh(kit.keep(cutlery('spoon')), metal(kit, '#dfe3e8', 0.2), side + 0.95, 0.2, -2.0); spoon.rotation.set(0, 0.35, -0.1); spoon.scale.setScalar(0.95); scene.add(spoon);
  const jar = mesh(turned(kit, [[0, 0.02], [0.36, 0.02], [0.42, 0.08], [0.45, 0.5], [0.43, 0.86], [0.41, 0.88], [0.39, 0.84], [0.41, 0.5], [0.38, 0.14], [0, 0.1]], 48), glassy(kit, '#ffd9a8', 0.16)); jar.castShadow = false;
  const wax = mesh(kit.cyl(0.36, 0.36, 0.34, 36), kit.mat('#fbeed2', { rough: 0.6, glow: '#ff9d3c', glowBy: 0.35 }), 0, 0.29, 0), wick = mesh(kit.cap(0.012, 0.08, 6), kit.mat('#2a1a10'), 0, 0.5, 0), flame = mesh(kit.sph, kit.keep(new T.MeshBasicMaterial({ color: new T.Color('#ffe2a0').multiplyScalar(2.2), toneMapped: false })), 0, 0.7, 0, [0.075, 0.2, 0.075]); flame.castShadow = false;
  const candle = group(wax, wick, flame, jar); at(candle, -side - 0.35, 0, -2.3); candle.scale.setScalar(1.15); scene.add(candle);
  const glim = lamp(stage, '#ffa552', 9, [-side - 0.35, 0.62, -2.3], 9);
  const main = spot(stage, '#ffe4c2', 210, [2.4, 11.5, 9], [0, 0, 0], 0.5, 0.8);
  return played(stage, {
    board, squares, w: W, from: 2.6, takes: 0.55, lies: 0.02 + W * 0.055, bounces: false, line: bar, make,
    tick: (dt, now, s) => {
      piles.forEach((l, i) => { const on = !s.over && s.side === i ? 34 : 0; l.intensity += (on - l.intensity) * Math.min(1, dt * 5); });
      main.intensity += ((s.over ? 150 : 210) - main.intensity) * Math.min(1, dt * 3);
      if (!s.calm) { glim.intensity = 9 + Math.sin(now * 7) * 0.7 + Math.sin(now * 11.3) * 0.5; flame.scale.y = 0.2 + Math.sin(now * 9) * 0.018; }
    },
  });
}
/** The outline of a flat ring with soft edges, closed. */
function ringOutline(a: number, b: number, h: number) {
  const m = (a + b) / 2, r = (b - a) / 2, out: T.Vector2[] = [];
  for (let i = 0; i <= 28; i++) { const t = (i / 28) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); out.push(new T.Vector2(m + Math.sign(c) * Math.abs(c) ** 0.6 * r, (Math.sign(s) * Math.abs(s) ** 0.75 * h) / 2)); }
  return out;
}
