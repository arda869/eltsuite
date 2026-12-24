import * as T from 'three';
import { wordsOf, type MiniMark, type MiniSteer } from '../rules';
import { beatsOf, rhythm, tapOnto, tapsIn, tapsSaid, verdict, type Beat, type Tap } from '../soundRules';
import { drumHit, DRUMS, drumsPlan } from '../places';
import type { Hit, World } from '../world';
import { at, COLOURS, ease, group, mesh, type V3 } from './kit';
import type { Stage } from './stage';
import { studio } from './studio';

// Stress drums: a word is tapped out on two drums, a small one for its light beats and a big one for the strong beat.
// Then the band plays it as it should go, with each syllable lighting up as it is heard. The taps are shared as they
// are made (`steer`), so everyone sees and hears them.

const FLOOR = DRUMS.floor;
type Place = { x: number; z: number; r: number; h: number };
/** Who plays a drum: one of the band behind it, or only a stick. */
type Player = { stand: (q: Place) => void; say: (how: 'up' | 'cheer') => void; tick: (t: { now: number; hit: number; sad: boolean; calm: boolean }) => void };
type Rim = { thick: number; y: number; out: number; spread: number; bright: number };
/** What differs between the game's two looks: the place, the drums, who plays them, and how beats and syllables look. */
export type DrumSet = {
  /** The lamps over everything, hung 4.05 high. */
  string: T.Group; lamps: T.Object3D[];
  /** rim: where the light that says "ready" runs round the drum, and how far a hit sends it out. */
  drum: (big: boolean) => { parts: T.Group; skin: T.Mesh; glow: string; rim: Rim }; player: (big: boolean) => Player; label: (big: boolean) => T.Group;
  beat: (big: boolean) => T.Mesh; block: (big: boolean) => { colour: string; round: number }; confetti?: string[]; tick: (now: number) => void;
};

/** The young look: a round stage under the stars, with two of our creatures. */
function night(stage: Stage): DrumSet {
  const { scene, kit, api } = stage;
  scene.add(kit.sky('#131a4f', '#4a3aa0', '#7d4bb5', { dir: [0.4, 0.34, -0.86], color: '#ffd9f0', power: 0.32 }));
  scene.fog = new T.Fog('#4a3aa0', 26, 90);
  stage.light('#ffe9d2', 2.5, [4, 10, 11], '#b8b4ff', '#6a4a8a', 1.25, 12);

  // A round stage under the stars, with lanterns over it.
  const set = new T.Group(), wood = kit.mat('#c9814f', { rough: 0.7, coat: 0.3 }), rim = kit.toy('#ffb52e');
  set.add(mesh(kit.cyl(7.4, 7.7, 0.7, 64), wood, 0, FLOOR - 0.35, -0.6), mesh(kit.cyl(7.75, 7.75, 0.2, 64), rim, 0, FLOOR - 0.62, -0.6), mesh(kit.cyl(9.6, 10.2, 0.8, 64), kit.mat('#5a3f9a', { rough: 0.8 }), 0, FLOOR - 1.2, -0.6));
  for (let i = -5; i <= 5; i++) set.add(mesh(kit.box(0.03, 0.02, 13.6, 0.005), kit.mat('#a9673c', { rough: 1, coat: 0 }), i * 1.25, FLOOR + 0.005, -0.6));
  const hill = kit.mat('#3f7f6a', { rough: 0.9, coat: 0, sheen: '#a8ffd8' }), dark = kit.mat('#2f5f78', { rough: 1, coat: 0 });
  set.add(mesh(kit.sph, hill, 0, FLOOR - 9.6, -10, [60, 9.3, 14]), mesh(kit.sph, dark, -18, FLOOR - 5, -26, [24, 9, 10]), mesh(kit.sph, dark, 17, FLOOR - 5.5, -28, [28, 10, 10]), mesh(kit.sph, kit.mat('#33498a', { rough: 1, coat: 0 }), 0, FLOOR - 6, -40, [60, 11, 10]));
  for (const [x, z, s, c, p] of [[-7.9, -4.5, 1.7, '#3fa08a', 1], [-10.6, -6, 2, '#5a8fd0', 0], [8.3, -5, 1.9, '#4f9fc0', 0], [11, -6.4, 1.8, '#3fa08a', 1], [-14.5, -7, 2.2, '#4fae9a', 1], [15.5, -8, 2.3, '#5a8fd0', 0], [-5.6, -8.5, 1.5, '#5aa8b8', 0], [6, -9, 1.6, '#4fae9a', 1]] as const) set.add(at(p ? kit.pine(c, s) : kit.tree(c, s), x, FLOOR - 0.4 - Math.abs(x) * 0.03, z, x));
  scene.add(kit.bake(set));
  scene.add(kit.grass(kit.fine ? 1600 : 700, () => { const x = kit.rr(-18, 18), z = kit.rr(-9, -4); return [x, FLOOR - 0.5 - Math.abs(x) * 0.02, z]; }, '#4f9f84'));
  // Stars, a moon, and small lights that drift.
  const stars = kit.keep(new T.InstancedMesh(kit.ball, kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#fff3d0', glowBy: 2 }), 130)), o = new T.Object3D();
  for (let i = 0; i < 130; i++) { o.position.set(kit.rr(-60, 60), kit.rr(3, 44), kit.rr(-75, -60)); o.scale.setScalar(kit.rr(0.05, 0.2)); o.updateMatrix(); stars.setMatrixAt(i, o.matrix); }
  const moon = mesh(kit.sph, kit.mat('#fff4d6', { rough: 1, coat: 0, glow: '#ffe9b0', glowBy: 0.85 }), 13.5, 15.5, -52, 3); moon.castShadow = moon.receiveShadow = false; for (const m of [moon.material, stars.material]) (m as T.MeshStandardMaterial).fog = false;
  scene.add(stars, moon);
  const flies = Array.from({ length: api.calm ? 0 : 16 }, (_, i) => { const f = mesh(kit.ball, kit.mat('#ffef9a', { glow: '#ffe45a', glowBy: 2.4 }), 0, 0, 0, 0.055); f.castShadow = false; f.userData.at = [kit.rr(-9, 9), kit.rr(-2, 3), kit.rr(-6, -2), i * 1.7]; scene.add(f); return f; });
  const line = new T.Group(), lamps: T.Mesh[] = [], string = new T.Group();
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 1.62, y = 4.05 - Math.abs(Math.sin((i / 14) * Math.PI * 3)) * 0.55, c = COLOURS[i % COLOURS.length], l = mesh(kit.sph, kit.mat(c, { rough: 0.6, glow: c, glowBy: 0.75 }), x, y, -2.4, [0.27, 0.33, 0.27]);
    l.castShadow = false; lamps.push(l); string.add(l); line.add(mesh(kit.cyl(0.1, 0.1, 0.09, 12), kit.mat('#5a4030'), x, y + 0.34, -2.4));
    if (i) { const px = (i - 8) * 1.62, py = 4.05 - Math.abs(Math.sin(((i - 1) / 14) * Math.PI * 3)) * 0.55, w = Math.hypot(x - px, y - py), s = mesh(kit.cap(0.022, w, 6), kit.mat('#4a3550'), (x + px) / 2, (y + py) / 2 + 0.38, -2.4); s.rotation.z = Math.atan2(y - py, x - px) + Math.PI / 2; line.add(s); }
  }
  string.add(kit.bake(line)); scene.add(string);

  const drum = (big: boolean) => {
    const { r, h } = big ? DRUMS.wide.big : DRUMS.wide.small, col = big ? '#ff5f6d' : '#22b8c8', shell = kit.toy(col), gold = kit.toy('#ffc53d'), parts = new T.Group();
    parts.add(mesh(kit.cyl(r, r * 0.86, h, 48), shell, 0, h / 2, 0));
    for (const y of [0.14, h - 0.14]) { const b = mesh(kit.ring(y > 1 ? r * 0.985 : r * 0.875, 0.1), gold, 0, y, 0); b.rotation.x = Math.PI / 2; parts.add(b); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 0.5) / 12) * 6.283, m = kit.mat('#fff1d6', { rough: 0.7 }); for (const c of [a, b]) { const d = mesh(kit.cap(0.035, h * 0.8, 6), m, Math.cos(c) * r * 0.95, h / 2, Math.sin(c) * r * 0.95); d.rotation.set(0, -c, 0); d.rotateX(c === a ? 0.26 : -0.26); parts.add(d); } }
    const skin = mesh(kit.cyl(r * 0.97, r * 0.97, 0.1, 48), kit.mat('#fff4e0', { rough: 0.55, sheen: '#ffffff' }), 0, h + 0.03, 0), face = kit.star(big ? 0.62 : 0.36, big ? '#ff9f3e' : '#ffd23e', 0.2);
    face.rotation.x = -Math.PI / 2; face.scale.z = 0.12; skin.add(face); face.position.y = 0.07;
    return { parts: kit.bake(parts), skin, glow: big ? '#ffd98a' : '#a8f6ff', rim: { thick: 0.09, y: h + 0.1, out: 0, spread: big ? 0.5 : 0.6, bright: 1 } };
  };
  const player = (big: boolean): Player => {
    const pal = big ? kit.pal({ body: '#8a6be0', belly: '#e3d8ff', ears: 'bear', scarf: '#ffb52e' }) : kit.pal({ body: '#ffd0dc', belly: '#ffffff', ears: 'bunny', scarf: '#22b8c8' }), i = big ? 1 : 0; let home = 0;
    pal.scale.setScalar(big ? 1.95 : 1.5); pal.arms('up'); scene.add(pal);
    return {
      stand: (q) => { home = FLOOR + (big ? 1.32 : 0.62) + q.h - (big ? DRUMS.wide.big : DRUMS.wide.small).h; pal.position.set(q.x, home, q.z - q.r - (big ? 0.7 : 0.67)); }, say: (how) => pal.arms(how),
      tick: ({ now, hit, sad, calm }) => {
        const bob = calm ? 0 : Math.abs(Math.sin(now * 2.4 + i * 1.57)) * 0.08; pal.position.y = home + bob + (calm ? 0 : Math.sin(Math.min(1, hit / 0.35) * Math.PI) * 0.4) - (sad ? 0.12 : 0);
        pal.look((big ? -1 : 1) * 0.8, sad ? -1 : -0.2); pal.blink(!calm && (now + i * 1.3) % 3.9 > 3.78 ? 0.1 : 1); pal.rotation.y = big ? -0.12 : 0.12;
      },
    };
  };
  const pearl = kit.toy('#a8f6ff', { glow: '#5fe0f0', glowBy: 0.5 }), ember = kit.toy('#ffb08a', { glow: '#ff7a4a', glowBy: 0.55 });
  return {
    string, lamps, drum, player,
    label: (big) => { const s = kit.sign({ w: big ? 1.9 : 1.6, h: 0.52, wood: big ? '#ffd6d0' : '#c9f5f2', edge: big ? '#d63e52' : '#158a9a', ink: big ? '#8a1f35' : '#0d5560' }); s.say(big ? 'strong' : 'light'); return s; },
    beat: (big) => mesh(kit.sph, big ? ember : pearl), block: (big) => ({ colour: big ? '#ff5f6d' : '#22b8c8', round: 0.16 }),
    tick: (now) => flies.forEach((f) => { const [x, y, z, p] = f.userData.at as number[]; f.position.set(x + Math.sin(now * 0.5 + p) * 1.2, y + Math.sin(now * 0.8 + p * 2) * 0.6, z); }),
  };
}

export function drumsWorld(stage: Stage): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), set = kit.look === 'adult' ? studio(stage) : night(stage), { string, lamps } = set;
  // The two drums, and who plays them.
  type Drum = { g: T.Group; skin: T.Mesh; ring: T.Mesh; glow: T.MeshBasicMaterial; player: Player; hit: number; big: boolean; wide: number; high: number; spread: number; bright: number };
  const drum = (big: boolean): Drum => {
    const { r } = big ? DRUMS.wide.big : DRUMS.wide.small, { parts, skin, glow: shine, rim } = set.drum(big), glow = kit.keep(new T.MeshBasicMaterial({ color: shine, transparent: true, opacity: 0, fog: false, depthWrite: false })), ring = new T.Mesh(kit.ring(r + rim.out, rim.thick), glow);
    ring.rotation.x = -Math.PI / 2; ring.position.y = rim.y; const g = group(parts, skin, ring); scene.add(g);
    return { g, skin, ring, glow, player: set.player(big), hit: 99, big, wide: 1, high: 1, spread: rim.spread, bright: rim.bright };
  };
  const drums = [drum(false), drum(true)];
  const labels = [set.label(false), set.label(true)]; scene.add(...labels);
  const hits: Hit[] = [{ id: 'small', label: 'Small drum: a light beat', x: 0, y: 0, w: 0, h: 0, key: '1' }, { id: 'big', label: 'Big drum: the strong beat', x: 0, y: 0, w: 0, h: 0, key: '2' }];
  /** Everything where it belongs in this frame: side by side, and larger on a phone held upright. */
  let plan = drumsPlan(stage.tall);
  const stand = () => {
    plan = drumsPlan(stage.tall); stage.see(plan.cam);
    drums.forEach((d, i) => {
      const q = d.big ? plan.big : plan.small, was = d.big ? DRUMS.wide.big : DRUMS.wide.small;
      d.wide = q.r / was.r; d.high = q.h / was.h; d.g.position.set(q.x, FLOOR, q.z); d.player.stand(q);
      const z = q.z + q.r + 0.08; labels[i].position.set(stage.point(stage.place(new T.Vector3(q.x, FLOOR, q.z)).x, 0.5, { z }).x, FLOOR + q.h * 0.45, z); Object.assign(hits[i], drumHit(d.big, stage.tall));
    });
    string.position.y = stage.point(0.5, plan.lamps, { z: -2.4 }).y - 4.05;
  };
  stand();

  // The beats: a ball for each tap, and a block for each syllable when the word is played.
  const beads = new T.Group(), blocks = new T.Group(), confetti = kit.confetti(api.calm ? 0 : 40, set.confetti); scene.add(beads, blocks, confetti);
  type Block = { g: T.Group; strong: boolean; home: V3; lit: number };
  let beats: Beat[] = [], mark: MiniMark = {}, over: '' | 'right' | 'missed' = '', taps: Tap[] = [], steer: MiniSteer | null = null, shown = 0, by = '', told = -1, now = 0, laid: Block[] = [], play: { q: number; at: number[]; n: number } | null = null, wait = 0, sad = 0;

  const strike = (big: boolean, quiet = false) => { const d = drums[big ? 1 : 0]; d.hit = 0; if (!quiet) api.sound(big ? 'boom' : 'tok'); };
  const showTaps = () => {
    beads.clear();
    const n = taps.length, step = Math.min(1.25, (plan.most * 0.78) / Math.max(1, n));
    taps.forEach((t, i) => { const b = set.beat(t.big); b.position.set((i - (n - 1) / 2) * step, plan.row, 0.4); b.scale.setScalar(t.big ? 0.46 : 0.26); beads.add(b); });
  };
  /** The syllables in a row, the strong one larger. */
  const lay = () => {
    blocks.clear(); laid = []; beads.clear();
    const wide = beats.map((b) => Math.max(1.15, 0.42 * b.s.length + 0.5) * (b.strong ? 1.3 : 1)), all = wide.reduce((a, b) => a + b, 0) + (beats.length - 1) * 0.16, k = Math.min(1, plan.most / all);
    let x = (-all * k) / 2;
    beats.forEach((b, i) => {
      const w = wide[i] * k, h = (b.strong ? 1.5 : 1.02) * Math.min(1, k + 0.15), { colour: c, round } = set.block(b.strong), g = group(mesh(kit.box(w, h, 0.5, round), kit.toy(c, { glow: c, glowBy: 0.12 }))), t = kit.words(b.s, w / h, '#ffffff');
      t.scale.setScalar(w * 0.96); t.position.z = 0.27; g.add(t); g.position.set(x + w / 2, plan.row, 0.6); blocks.add(g);
      laid.push({ g, strong: b.strong, home: [x + w / 2, plan.row, 0.6], lit: 9 }); x += w + 0.16 * k;
    });
  };
  const perform = (after: number) => { play = { q: -after, at: rhythm(beats).at, n: 0 }; };
  const load = (i: number, _from: number, m: MiniMark) => {
    beats = beatsOf(words[i].c); mark = m; over = m.r ? 'right' : m.x ? 'missed' : ''; taps = []; steer = null; shown = 0; told = -1; play = null; wait = 0; sad = 0; blocks.clear(); laid = []; beads.clear();
    if (over) lay();
    api.hits(over ? [] : hits); drums.forEach((d) => d.player.say('up'));
  };
  const settle = () => {
    const k = mark.n ?? 0;
    if (over || told === k) return;
    const r = verdict(steer, api.me, k, beats, now);
    if (r.state === 'going') return;
    told = k;
    if (r.state === 'right') api.right(); else api.wrong(tapsSaid(taps));
  };
  const tap = (big: boolean) => {
    if (over || told === (mark.n ?? 0)) return;
    const more = tapOnto(steer, api.me, mark.n ?? 0, beats, big, now);
    if (more) api.steer(more);
  };
  return {
    shape: () => { stand(); if (over) lay(); else showTaps(); api.hits(over ? [] : hits); },
    load,
    steer: (m: MiniSteer | null) => {
      const next = tapsIn(m, mark.n ?? 0);
      if (over || !m || !next.length) return;
      // Two people began at once: the one that is kept is played from its start.
      if (m.u !== by) shown = 0;
      steer = m; by = m.u; taps = next;
      for (let i = shown; i < taps.length; i++) strike(taps[i].big);
      if (taps.length !== shown) { shown = taps.length; showTaps(); }
    },
    change: (m, before) => {
      mark = m;
      if ((m.n ?? 0) > (before.n ?? 0)) { sad = 0.01; taps = []; shown = 0; if (!m.x) { api.sound('wrong'); wait = 1; } }
      if (m.r && !before.r) { over = 'right'; api.sound('word'); lay(); perform(0.45); drums.forEach((d) => d.player.say('cheer')); }
      else if (m.x && !before.x) { over = 'missed'; api.sound('lost'); lay(); perform(0.6); }
      if (over) api.hits([]);
    },
    press: (id) => tap(id === 'big'),
    move: (to) => { if (to === 'left') tap(false); if (to === 'right') tap(true); },
    tick: (dt, g) => {
      now = g; const calm = api.calm;
      settle();
      if (wait > 0 && (wait -= dt) <= 0 && !over) { beads.clear(); api.listen(); }
      if (sad && (sad += dt) > 0.9) sad = 0;
      if (play) {
        play.q += dt;
        while (play.n < play.at.length && play.q >= play.at[play.n]) { const b = laid[play.n]; if (b) b.lit = 0; strike(!!b?.strong); play.n++; }
        if (play.n >= play.at.length && play.q > play.at[play.at.length - 1] + 0.55) { play = null; api.listen(); if (over === 'right') confetti.at(0, plan.row - 0.4, 1.5, 1.2); }
      }
      beads.children.forEach((b, i) => { const age = Math.max(0, now - (taps[i]?.t ?? 0)), s = taps[i]?.big ? 0.46 : 0.26, k = calm ? 1 : Math.min(1, age / 0.12) * (1 + Math.max(0, 0.35 - age) * 1.2); if (taps[i]) b.scale.setScalar(s * k); b.position.x += sad && !calm ? Math.sin(sad * 45) * 0.03 : 0; b.position.y = plan.row - (sad ? ease(sad / 0.9) * 0.5 : 0); });
      laid.forEach((b, i) => { b.lit += dt; const k = b.lit < 0.5 ? Math.sin((b.lit / 0.5) * Math.PI) : 0; b.g.scale.setScalar(1 + k * (calm ? 0.06 : 0.2)); b.g.position.y = b.home[1] + (calm ? 0 : k * 0.35 + Math.sin(now * 2 + i) * 0.03); });
      drums.forEach((d, i) => {
        d.hit += dt; const k = d.hit < 0.3 ? 1 - d.hit / 0.3 : 0;
        d.skin.position.y = (d.big ? 2.18 : 1.48) - k * 0.09; d.g.scale.set(d.wide * (1 + k * 0.04), d.high * (1 - k * 0.05), d.wide * (1 + k * 0.04));
        const q = Math.min(1, d.hit / 0.55); d.ring.scale.setScalar(1 + q * d.spread); d.glow.opacity = d.hit < 0.55 ? (1 - q) * 0.9 : over ? 0 : d.bright * (0.25 + (calm ? 0 : 0.15 * Math.sin(now * 2.4 + i))); if (d.hit >= 0.55) d.ring.scale.setScalar(d.spread > 0.1 ? 1.02 : 1);
        d.player.tick({ now, hit: d.hit, sad: !!sad, calm });
      });
      lamps.forEach((l, i) => { l.position.y += calm ? 0 : Math.sin(now * 1.4 + i) * 0.0006; });
      set.tick(now);
      confetti.tick(dt);
    },
  };
}
export const drumsLook = { glow: [0.32, 0.6, 0.88] as V3, around: 0.24 };
