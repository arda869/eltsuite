import * as T from 'three';
import { asksFrom, DARK, rowsFor } from '../classicRules';
import { trayNow } from '../classicKinds';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { glowing, lamp, spot } from './adult';
import { face, glassy, grain, metal, surfaced, turned, type Face } from './classic';
import { at, clamp, ease, group, mesh, type Kit } from './kit';
import type { Stage } from './stage';

// What’s missing. A few things stand on a table for a while. Then a magician's cloth comes down over them, or the lamp on a
// hotel's desk goes out, and when they can be seen again something has changed. What it was is asked under the picture; at the
// end it comes back to where it stood.

type Card = { g: T.Group; face: Face; body: T.Mesh; plain: T.Material; lit: T.Material; thing: number | null; /** Seconds since it came or went. */ q: number; back: boolean };
type Seen = { phase: 'see' | 'dark' | 'ask' | 'end'; /** How much is hidden, 0 to 1. */ hidden: number; won: boolean; calm: boolean; rows: number };
type Table = {
  cards: Card[]; /** How large a card's face is at scale 1. */ size: [number, number];
  /** Where the rows stand, for this many of them: back row first. */
  row: (r: number, rows: number) => { y: number; z: number }; set: (rows: number) => void;
  tick: (dt: number, now: number, s: Seen) => void;
};
const MOST = 13;

function hiding(stage: Stage, t: Table): World {
  const { api } = stage, all = playable(api.game.items ?? [], 'missing');
  let round = '', phase: Seen['phase'] = 'see', rows = 2, fresh = true;
  const show = () => {
    const c = api.now(); if (!c) return null;
    const tray = trayNow(c.game, seedOf(c.play), c.i), k = markOf(c.play, c.i), g = c.g - c.from, id = `${seedOf(c.play)}:${c.i}`, n = tray.before.length;
    if (id !== round) {
      round = id; const list = rowsFor(n); rows = list.length; t.set(rows);
      const wide = Math.max(...list), w = Math.min(rows > 2 ? 2.95 : 3.3, 11 / wide - 0.22), s = w / t.size[0]; let q = 0;
      list.forEach((many, r) => { const p = t.row(r, rows); for (let x = 0; x < many; x++, q++) { const card = t.cards[q]; card.g.position.set((x - (many - 1) / 2) * (w + 0.24), p.y, p.z); card.g.userData.home = card.g.position.clone(); card.g.scale.setScalar(s); card.g.userData.size = s; card.thing = -1 as number | null; } });
      t.cards.forEach((x, i) => { x.g.visible = i < n; x.back = false; });
    }
    const now: Seen['phase'] = c.ended ? 'end' : g < tray.see ? 'see' : g < asksFrom(tray) ? 'dark' : 'ask', part = clamp((g - tray.see) / DARK, 0, 1), hidden = now === 'dark' ? Math.min(ease(part / 0.3), ease((1 - part) / 0.3)) : 0;
    // The change is made while nothing can be seen.
    const list = now === 'end' ? tray.before : now === 'see' || (now === 'dark' && part < 0.5) ? tray.before : tray.after;
    list.forEach((x, q) => {
      const card = t.cards[q], back = now === 'end' && tray.places.includes(q);
      if (card.thing !== x) { const first = card.thing === -1; card.thing = x; card.q = first || now === 'dark' || fresh ? 9 : 0; if (x !== null) card.face.set({ w: all[x].w, p: all[x].p?.[0] }); }
      if (back !== card.back) { card.back = back; card.q = fresh ? 9 : 0; }
      card.body.material = back ? card.lit : card.plain;
    });
    if (now !== phase) { if (!fresh && now === 'dark') { api.sound('go'); api.say('Something is changing.'); } if (now === 'ask' && !k.n && !k.p && !k.r) api.say('What is different?'); phase = now; }
    return { phase: now, hidden, won: !!k.r, calm: api.calm, rows } satisfies Seen;
  };
  return {
    load: () => {
      const c = api.now(); show(); fresh = false; api.hits([]);
      // What stands there is told to somebody who can't see it, as it is shown to the others.
      if (c && !c.ended) { const tray = trayNow(c.game, seedOf(c.play), c.i); if (c.g - c.from < tray.see) api.say('On the table: ' + tray.before.flatMap((x) => (x === null ? [] : [all[x].w])).join(', ') + '.'); }
    },
    change: (m, before) => {
      show();
      if (m.r && !before.r) api.sound('word'); else if (m.x && !before.x) api.sound('lost'); else if ((m.p ?? 0) > (before.p ?? 0)) api.sound('coin'); else if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong');
    },
    press: () => {},
    tick: (dt, now) => {
      const s = show(); if (!s) return;
      t.cards.forEach((x) => {
        if (!x.g.visible) return;
        x.q += dt; const here = x.thing !== null, home = x.g.userData.home as T.Vector3, k = s.calm ? 1 : clamp(x.q / 0.5, 0, 1), size = x.g.userData.size as number;
        x.g.children.forEach((o) => { if (!o.userData.stays) o.visible = here; });
        x.g.scale.setScalar(size * (x.back ? 1 + 0.1 * Math.sin(k * Math.PI) + 0.05 : 1)); x.g.position.copy(home); if (x.back) x.g.position.z += 0.35 * ease(k); if (x.back && !s.calm) x.g.position.y += Math.abs(Math.sin(now * 4)) * 0.05;
      });
      t.tick(dt, now, s);
    },
  };
}

/** Gold stars on velvet. */
function starry(kit: Kit, base: string, star: string) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; x.fillStyle = base; x.fillRect(0, 0, 512, 512); x.fillStyle = star;
  for (let i = 0; i < 18; i++) { const px = ((i * 197) % 512), py = ((i * 311 + (i % 3) * 60) % 512), r = 8 + (i % 4) * 6; for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { x.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283 - 1.57, q = k % 2 ? r * 0.45 : r; x[k ? 'lineTo' : 'moveTo'](px + dx + Math.cos(a) * q, py + dy + Math.sin(a) * q); } x.fill(); } }
  const t = kit.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
/** Hanging cloth in folds: `w` wide, `h` high from its top, gathered as deep as `deep`. */
function drape(kit: Kit, w: number, h: number, folds: number, deep: number, tied?: { y: number; side: number }) {
  const g = kit.keep(new T.PlaneGeometry(w, h, folds * 10, tied ? 60 : 6)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = (p.getX(i) / w + 0.5) * folds * 6.283, d = 0.8 + 0.2 * (0.5 - p.getY(i) / h); p.setZ(i, (Math.sin(a) + 0.3 * Math.sin(a * 2.3 + 1)) * deep * d); }
  // Tied back: the cloth is drawn in to the outer side where the tie holds it, and falls wider below it.
  if (tied) for (let i = 0; i < p.count; i++) { const d = p.getY(i) - tied.y, k = 1 - TIED * Math.exp(-((d / (d > 0 ? 6 : 2.6)) ** 2)), edge = tied.side * w * 0.36; p.setX(i, edge + (p.getX(i) - edge) * k); p.setZ(i, p.getZ(i) * (0.7 + 0.3 * k)); }
  g.computeVertexNormals(); return g;
}
const TIED = 0.55;

/** A small stage: a rabbit in a top hat behind a stepped table, and a cloth of stars. */
export function magicTableWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -4.6;
  scene.background = new T.Color('#174450'); scene.fog = new T.Fog('#174450', 26, 60);
  stage.light('#fff0d8', 2.3, [-4, 9, 11], '#e9d7ff', '#7a4a8a', 1.15, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.16, 1], 13.9);
  const red = kit.mat('#d8324a', { rough: 0.85, coat: 0, sheen: '#ffb0a8', double: true }), deepRed = kit.mat('#a81f3c', { rough: 0.9, coat: 0, sheen: '#ff9a9a', double: true }), gold = kit.toy('#ffc53d'), satin = kit.mat('#ffc53d', { rough: 0.8, coat: 0 }), set = new T.Group();
  // The stage: boards, a night backcloth, curtains drawn to the sides and a short one across the top.
  set.add(mesh(kit.box(60, 0.4, 18, 0.05), surfaced(kit, grain(kit, '#c98a52', '#6d3d1c', '#f3c48c'), { rough: 0.45, coat: 0.5, repeat: [1, 1] }), 0, F - 0.2, 0));
  const night = mesh(kit.box(60, 30, 0.2, 0.02), kit.mat('#4b2a7a', { rough: 1, coat: 0, glow: '#4b2a7a', glowBy: 0.35 }), 0, 4, -7); night.receiveShadow = false; set.add(night);
  for (let i = 0; i < 26; i++) { const s = kit.star(kit.rr(0.1, 0.26), '#ffe08a', 0.8); s.position.set(kit.rr(-15, 15), kit.rr(-1, 12), -6.8); s.castShadow = false; set.add(s); }
  for (const s of [-1, 1]) { set.add(mesh(drape(kit, 6, 26, 7, 0.28, { y: -7.4, side: s }), red, s * 10.6, 7, -1.5), mesh(drape(kit, 9, 26, 9, 0.3), deepRed, s * 14.5, 7, -2.4)); const at = s * (10.6 + 6 * 0.36 * TIED); for (const [dy, r] of [[0, 1], [0.24, 0.97], [-0.24, 0.98]]) { const tie = mesh(kit.keep(new T.TorusGeometry(1, 0.15, 12, 40)), gold, at, -0.4 + dy, -1.5, [1.42 * r, 0.5, 1]); tie.rotation.set(Math.PI / 2, s * 0.07, 0); set.add(tie); } }
  const top = mesh(drape(kit, 44, 5.2, 34, 0.24), red, 0, 8.6, 0.2); set.add(top); for (let i = -17; i <= 17; i++) set.add(mesh(kit.sph, gold, i * 1.29, 5.98, 0.3, 0.13)); scene.add(set);
  // The table: steps in violet with a gold edge, and stars along the front.
  const violet = kit.mat('#7a45c9', { rough: 0.6, coat: 0.4, sheen: '#e6ccff' }), deepViolet = kit.mat('#5c2fa3', { rough: 0.7, coat: 0.3 }), sets = [2, 3].map((n) => {
    const g = new T.Group(); for (let r = 0; r < n; r++) { const p = place(r, n), h = p.y - 0.2 - F; g.add(mesh(kit.box(12.1, h, 1.7, 0.1), r % 2 ? deepViolet : violet, 0, F + h / 2, p.z - 0.25), mesh(kit.box(12.3, 0.2, 1.9, 0.09), satin, 0, p.y - 0.14, p.z - 0.25)); }
    const front = place(n - 1, n); for (let i = -4; i <= 4; i++) { const s = kit.star(0.2, '#ffd23e', 0.3); s.position.set(i * 1.3, (front.y - 0.3 + F) / 2 + 0.1, front.z + 0.62); g.add(s); } scene.add(g); return { n, g };
  });
  function place(r: number, n: number) { return n > 2 ? { y: [1.05, -1.2, -3.4][r], z: [-1.6, 0, 1.6][r] } : { y: [0.15, -2.75][r], z: [-1.1, 1][r] }; }
  // The rabbit, its hat and its wand.
  const pal = kit.pal({ body: '#ffffff', belly: '#fff1f4', ears: 'bunny' }), hat = group(mesh(kit.cyl(0.52, 0.52, 0.06, 40), kit.toy('#1c2a33'), 0, 0, 0), mesh(turned(kit, [[0, 0.62], [0.36, 0.62], [0.39, 0.58], [0.33, 0.02], [0, 0.02]], 40), kit.toy('#1c2a33')), mesh(kit.cyl(0.345, 0.338, 0.12, 40), kit.mat('#d8324a', { rough: 0.6 }), 0, 0.09, 0)); hat.position.set(0.02, 1.21, 0.08); hat.scale.setScalar(0.62); hat.rotation.set(0.1, 0, -0.12); pal.add(hat); pal.traverse((o) => { o.receiveShadow = false; });
  const bow = group(...[-1, 1].map((s) => { const o = mesh(kit.cone(0.1, 0.2, 18), kit.toy('#d8324a'), s * 0.1, 0, 0); o.rotation.z = s * Math.PI / 2; return o; }), mesh(kit.ball, kit.toy('#d8324a'), 0, 0, 0, 0.05)); bow.position.set(0, 0.62, 0.42); pal.add(bow);
  const wand = group(mesh(kit.cap(0.03, 0.6, 10), kit.toy('#1c2a33')), mesh(kit.cap(0.033, 0.1, 10), kit.toy('#ffffff'), 0, 0.34, 0)); wand.position.set(0.64, 1.12, 0.12); wand.rotation.z = -0.5; pal.add(wand); pal.scale.setScalar(1.75); pal.arms('cheer'); scene.add(pal);
  // The things: a toy board each, on two feet.
  const W = 2.6, H = 1.5, frame = kit.mat('#ffb53d', { rough: 0.45, coat: 0.6 }), lit = kit.toy('#35c26b', { glow: '#35c26b', glowBy: 0.35 }), cards = Array.from({ length: MOST }, (): Card => {
    const f = face(stage, W * 0.88, H * 0.76, '#43264a'), body = mesh(kit.box(W, H, 0.2, 0.1), frame, 0, H / 2, 0), g = group(body, mesh(kit.box(W - 0.18, H - 0.18, 0.2, 0.09), kit.mat('#fff0d4', { rough: 0.75, coat: 0.1 }), 0, H / 2, 0.03), f), mat = mesh(kit.cyl(0.62, 0.62, 0.04, 40), deepViolet, 0, 0.0, 0); f.position.set(0, H / 2, 0.14);
    for (const s of [-1, 1]) g.add(mesh(kit.box(0.28, 0.14, 0.5, 0.06), frame, s * W * 0.3, 0.02, 0)); mat.userData.stays = true; g.add(mat); scene.add(g);
    return { g, face: f, body, plain: frame, lit, thing: null, q: 9, back: false };
  });
  // The cloth: it comes down in front of the table from over it.
  const cg = kit.keep(new T.PlaneGeometry(13.4, 9.6, 64, 30)), flat = (cg.attributes.position.array as Float32Array).slice(), map = starry(kit, '#4b22a8', '#ffd95e'); map.repeat.set(2.6, 1.9);
  const cloth = new T.Mesh(cg, kit.keep(new T.MeshStandardMaterial({ map, roughness: 0.7, side: T.DoubleSide }))); cloth.castShadow = true; cloth.position.set(0, 5.2, 3.1); scene.add(cloth);
  const fun = kit.confetti(40); scene.add(fun); let party = false, calmOnce = true;
  return hiding(stage, {
    cards, size: [W, H], row: place, set: (n) => { sets.forEach((s) => { s.g.visible = s.n === n; }); at(pal, 0, n > 2 ? 1.45 : 0.75, -2.7); pal.scale.setScalar(n > 2 ? 1.6 : 2); },
    tick: (dt, now, s) => {
      if (s.won && !party && !s.calm && !calmOnce) fun.at(0, 1, 4, 1.4); party = s.won; calmOnce = false; fun.tick(dt);
      cloth.visible = s.hidden > 0.005;
      if (cloth.visible) {
        const p = cg.attributes.position, wave = s.calm ? 0 : now * 6;
        for (let i = 0; i < p.count; i++) { const x = flat[i * 3], y = flat[i * 3 + 1] - 4.8, d = -y / 9.6; p.setXYZ(i, x * (1 - 0.04 * d * Math.sin(now * 3)), y * s.hidden + 0.1 * Math.sin(x * 1.5 + wave * 0.4) * d, Math.sin(x * 2.3 + d * 2) * 0.16 + Math.sin(y * 1.1 + wave) * 0.16 * d * (1 - s.hidden * 0.5)); }
        p.needsUpdate = true; cg.computeVertexNormals();
      }
      const busy = s.phase === 'dark', b = now % 4.6; pal.blink(!s.calm && b > 4.48 ? 0.1 : 1); pal.arms(s.won ? 'up' : 'cheer'); pal.look(s.calm ? 0 : Math.sin(now * 0.7), busy ? -0.6 : 0.1);
      wand.rotation.z = -0.5 + (busy && !s.calm ? Math.sin(now * 16) * 0.35 : 0); pal.rotation.z = s.won && !s.calm ? Math.sin(now * 7) * 0.08 : 0;
    },
  });
}

/** A key with a round bow and two teeth, on a leather tag. About 1 long. */
function keyShape(kit: Kit, brass: T.Material, tag: T.Material) {
  const g = new T.Group(); g.add(mesh(kit.keep(new T.TorusGeometry(0.12, 0.032, 10, 28)), brass, 0, 0, 0), mesh(kit.cyl(0.028, 0.028, 0.46, 12), brass, 0, -0.35, 0), mesh(kit.box(0.13, 0.05, 0.03, 0.008), brass, 0.07, -0.5, 0), mesh(kit.box(0.1, 0.05, 0.03, 0.008), brass, 0.06, -0.41, 0), mesh(kit.cyl(0.045, 0.045, 0.03, 14), brass, 0, -0.14, 0));
  const s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.07, -0.02, 0.17, -0.3, 0.14, -0.44); s.quadraticCurveTo(0, -0.56, -0.14, -0.44); s.bezierCurveTo(-0.17, -0.3, -0.07, -0.02, 0, 0);
  const t = mesh(kit.keep(new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 })), tag, 0.03, -0.1, 0.05); t.rotation.z = 0.12; g.add(t); return g;
}
/** The desk of a small hotel at night, under one lamp, with the keys of its rooms behind it. */
export function hotelDeskWorld(stage: Stage): World {
  const { scene, kit } = stage, F = -5.4;
  scene.background = new T.Color('#100c0b'); scene.fog = new T.Fog('#100c0b', 22, 44);
  const moon = stage.light('#8fa6e8', 0.22, [8, 9, 8], '#6f7fb0', '#1c120c', 0.3, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.17, 1], 13.9);
  const walnut = surfaced(kit, grain(kit, '#5b3622', '#1f0e07', '#9a6541'), { rough: 0.45, coat: 0.5, around: 0.1 }), dark = surfaced(kit, grain(kit, '#3b2216', '#140905', '#6b432b'), { rough: 0.6, coat: 0.2, around: 0.1 }), brass = metal(kit, '#e6b461', 0.28, 10, 0.2), tags = ['#7a2f2a', '#2f5a50', '#8a6a34'].map((c) => kit.mat(c, { rough: 0.7, sheen: '#ffd0a0' }));
  // The rack behind the desk: a pigeonhole for every room, some with a key on its hook, some with a letter.
  const rack = new T.Group(), CW = 1.7, CH = 1.75, cols = 28, rowsUp = 8, back = kit.mat('#2a1810', { rough: 0.9, coat: 0 });
  rack.add(mesh(kit.box(cols * CW, rowsUp * CH, 0.1, 0.01), back, 0, 0, -0.45)); for (let i = 0; i <= cols; i++) rack.add(mesh(kit.box(0.1, rowsUp * CH, 0.9, 0.02), dark, (i - cols / 2) * CW, 0, 0)); for (let i = 0; i <= rowsUp; i++) rack.add(mesh(kit.box(cols * CW, 0.1, 0.9, 0.02), dark, 0, (i - rowsUp / 2) * CH, 0));
  const things = new T.Group(), paper = kit.mat('#e9dfca', { rough: 0.9, coat: 0 });
  for (let i = 0; i < cols; i++) for (let k = 0; k < rowsUp; k++) {
    const x = (i - (cols - 1) / 2) * CW, y = (k - (rowsUp - 1) / 2) * CH, r = kit.r();
    things.add(mesh(kit.cyl(0.03, 0.03, 0.2, 10), brass, x, y + 0.55, -0.3)); (things.children.at(-1) as T.Mesh).rotation.x = Math.PI / 2;
    if (r < 0.62) { const key = keyShape(kit, brass, tags[Math.floor(kit.r() * 3)]); key.position.set(x, y + 0.45, -0.24); key.scale.setScalar(1.45); key.rotation.set(0, kit.rr(-0.4, 0.4), kit.rr(-0.06, 0.06)); things.add(key); }
    else if (r < 0.85) { const l = mesh(kit.box(0.95, 0.62, 0.02, 0.005), paper, x + 0.1, y - 0.42, -0.1); l.rotation.set(-0.1, 0, kit.rr(0.1, 0.35)); things.add(l); }
  }
  for (const g of [rack, kit.bake(things)]) { g.position.set(0, F + 1.4 + (rowsUp * CH) / 2, -5.2); scene.add(g); }
  scene.add(mesh(kit.box(60, 3.4, 0.3, 0.02), dark, 0, F + 0.2, -4.9));
  // Two small lamps on the rack, so that the keys shine.
  const glow = [-6.2, 6.2].map((x) => lamp(stage, '#ffb066', 16, [x, 3.4, -2.6], 9));
  // The desk, and steps of green leather on it with a brass edge.
  scene.add(mesh(kit.box(44, 0.5, 7, 0.08), walnut, 0, -4.35, 0.6), mesh(kit.box(44, 0.12, 0.14, 0.03), brass, 0, -4.2, 4.12), mesh(kit.box(43, 4, 6.4, 0.05), dark, 0, -6.5, 0.6));
  const leather = kit.mat('#1f4a3d', { rough: 0.6, coat: 0.2, sheen: '#8fd0b0' }), place = (r: number, n: number) => (n > 2 ? { y: [1.0, -1.15, -3.35][r], z: [-1.5, 0.1, 1.7][r] } : { y: [0.05, -2.75][r], z: [-1.1, 0.9][r] });
  const sets = [2, 3].map((n) => { const g = new T.Group(); for (let r = 0; r < n; r++) { const p = place(r, n), h = p.y + 4.1; if (h > 0.1) g.add(mesh(kit.box(12.2, h, 1.75, 0.04), walnut, 0, p.y - h / 2 - 0.06, p.z - 0.2)); g.add(mesh(kit.box(11.9, 0.06, 1.55, 0.02), leather, 0, p.y - 0.04, p.z - 0.2), mesh(kit.box(12.24, 0.07, 0.05, 0.015), brass, 0, p.y - 0.05, p.z + 0.68)); } scene.add(g); return { n, g }; });
  // The things: a thick card each, in a small brass stand.
  const W = 2.6, H = 1.45, ivory = kit.mat('#f0e6d2', { rough: 0.85, coat: 0 }), lit = kit.mat('#ffdf9e', { rough: 0.7, coat: 0, glow: '#ffb347', glowBy: 0.22 }), foot = turned(kit, [[0, 0], [0.3, 0], [0.3, 0.05], [0.22, 0.1], [0.07, 0.13], [0.05, 0.2], [0, 0.2]], 36);
  const cards = Array.from({ length: MOST }, (): Card => {
    const f = face(stage, W * 0.88, H * 0.74, '#241f1c'), body = mesh(kit.box(W, H, 0.045, 0.012), ivory, 0, H / 2 + 0.14, 0), g = group(body, f); f.position.set(0, H / 2 + 0.14, 0.03);
    const line = mesh(kit.box(W - 0.16, H - 0.16, 0.047, 0.01), kit.mat('#b98a3c', { rough: 0.5 }), 0, H / 2 + 0.14, 0), inner = mesh(kit.box(W - 0.19, H - 0.19, 0.05, 0.01), ivory, 0, H / 2 + 0.14, 0); g.add(line, inner);
    // The stand stays where it is when its card has gone.
    for (const s of [-0.62, 0.62]) for (const o of [mesh(foot, brass, s, 0, 0.02), mesh(kit.box(0.34, 0.13, 0.03, 0.01), brass, s, 0.2, 0.045), mesh(kit.box(0.34, 0.13, 0.03, 0.01), brass, s, 0.2, -0.045)]) { o.userData.stays = true; g.add(o); }
    g.rotation.x = -0.06; scene.add(g); return { g, face: f, body, plain: ivory, lit, thing: null, q: 9, back: false };
  });
  // The lamp over it: a green glass shade, white inside, on a brass rod.
  const shadeOut = kit.keep(new T.MeshPhysicalMaterial({ color: '#1f7a55', roughness: 0.12, clearcoat: 1, envMapIntensity: 5, emissive: '#1fa06a', emissiveIntensity: 0.35, side: T.DoubleSide })), inside = kit.keep(new T.MeshBasicMaterial({ color: '#ffe9c4', side: T.BackSide })), curve: [number, number][] = [[0.16, 0.78], [0.5, 0.72], [0.95, 0.52], [1.3, 0.24], [1.45, 0]];
  const pend = group(mesh(turned(kit, curve, 72), shadeOut), mesh(turned(kit, curve.map(([x, y]) => [x - 0.02, y - 0.02] as [number, number]), 72), inside), mesh(kit.keep(new T.TorusGeometry(1.45, 0.03, 10, 72)), brass), mesh(turned(kit, [[0, 1.12], [0.05, 1.1], [0.08, 0.98], [0.17, 0.9], [0.19, 0.76], [0.14, 0.72]], 32), brass), mesh(kit.cyl(0.026, 0.026, 9, 10), brass, 0, 5.6, 0)); pend.children[2].rotation.x = Math.PI / 2; const bulb = mesh(kit.sph, glowing(kit, '#ffe2ae', 1.6), 0, 0.22, 0, 0.2); bulb.castShadow = false; pend.add(bulb); pend.children.forEach((o) => { o.castShadow = false; }); pend.position.set(0, 3.75, 0.9); scene.add(pend);
  const main = spot(stage, '#ffdcab', 330, [0, 9.4, 7.4], [0, -1.6, 0], 0.62, 0.75), under = lamp(stage, '#ffd49a', 13, [0, 4.2, 3], 13);
  // A bell to ring, at the end of the desk, and a key somebody left.
  const bell = group(mesh(turned(kit, [[0, 0], [0.62, 0], [0.64, 0.05], [0.58, 0.12], [0.2, 0.14], [0, 0.14]], 48), kit.mat('#1a1210', { rough: 0.35, coat: 0.8 })), mesh(turned(kit, [[0.55, 0.2], [0.57, 0.24], [0.5, 0.45], [0.33, 0.62], [0.1, 0.69], [0, 0.69]], 56), brass), mesh(turned(kit, [[0, 0.86], [0.09, 0.85], [0.1, 0.81], [0.035, 0.78], [0.035, 0.68], [0, 0.68]], 24), brass)); at(bell, 7.5, -4.1, 2.4); scene.add(bell);
  const left = keyShape(kit, brass, tags[0]); left.rotation.set(-Math.PI / 2, 0, 0.9); left.position.set(-7.6, -4.02, 2.5); left.scale.setScalar(1.7); scene.add(left);
  const vase = mesh(turned(kit, new T.SplineCurve([[0, 0], [0.3, 0], [0.44, 0.12], [0.5, 0.45], [0.4, 0.85], [0.22, 1.15], [0.2, 1.4], [0.31, 1.62], [0.27, 1.6], [0.17, 1.4], [0.19, 1.15], [0.37, 0.83], [0.46, 0.45], [0.38, 0.14], [0, 0.08]].map(([x, y]) => new T.Vector2(x, y))).getPoints(70).map((p): [number, number] => [Math.max(0, p.x), p.y]), 64), glassy(kit, '#bfe3d6', 0.3)); at(vase, 9.6, -4.1, 0.6); scene.add(vase);
  let light = 1;
  return hiding(stage, {
    cards, size: [W, H], row: place, set: (n) => sets.forEach((s) => { s.g.visible = s.n === n; }),
    tick: (_, now, s) => {
      // The lamp goes out with a flicker, and comes on again.
      const goal = 1 - s.hidden, flick = s.phase === 'dark' && !s.calm && s.hidden > 0 && s.hidden < 1 ? 0.55 + 0.45 * Math.sign(Math.sin(now * 46)) : 1; light = goal * flick;
      main.intensity = 330 * light + 0.5; under.intensity = 13 * light; glow.forEach((l) => { l.intensity = 16 * (0.06 + 0.94 * light); }); moon.intensity = 0.22 + 0.2 * (1 - light); scene.environmentIntensity = 0.1 * (0.15 + 0.85 * light);
      (bulb.material as T.MeshStandardMaterial).emissiveIntensity = 1.6 * light; inside.color.set('#ffe9c4').multiplyScalar(0.06 + 0.94 * light); shadeOut.emissiveIntensity = 0.35 * light;
      cards.forEach((c) => c.face.dim(Math.max(0.02, light))); pend.rotation.z = s.calm ? 0 : Math.sin(now * 0.9) * 0.012;
    },
  });
}
