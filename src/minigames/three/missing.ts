import * as T from 'three';
import { asksFrom, DARK } from '../classicRules';
import { trayNow } from '../classicKinds';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { glowing, lamp, spot } from './adult';
import { face, grain, metal, surfaced, turned, type Face } from './classic';
import { at, clamp, ease, group, mesh, type Kit } from './kit';
import type { Stage } from './stage';
import { cellsOf, type Zones } from '../playPlan';

// What’s missing. A few things stand on a table for a while. Then a magician's cloth comes down over them, or the lamp on a
// hotel's desk goes out, and when they can be seen again something has changed. What it was is asked under the picture; at the
// end it comes back to where it stood.

type Card = { g: T.Group; face: Face; body: T.Mesh; plain: T.Material; lit: T.Material; thing: number | null; /** Seconds since it came or went. */ q: number; back: boolean };
type Seen = { phase: 'see' | 'dark' | 'ask' | 'end'; /** How much is hidden, 0 to 1. */ hidden: number; won: boolean; calm: boolean };
type Table = {
  cards: Card[];
  tick: (dt: number, now: number, s: Seen) => void;
  /** Each card as large as its place (playPlan.ts), with a place that shows when one has gone. How wide its words may be for their height. */
  fit: (cells: { x: number; y: number; w: number; h: number }[], z: Zones) => number;
};
const MOST = 13;
/** What the cards of each size are made of, kept for when the screen has that size again. */
type Made = Map<string, { parts: T.Object3D[]; f: Face; body: T.Mesh }>;
/** The cards before they have their places: `fit` puts them together. */
const blanks = (stage: Stage, plain: T.Material, lit: T.Material) => Array.from({ length: MOST }, (): Card => { const g = new T.Group(); stage.scene.add(g); return { g, face: face(stage, 1, 1, '#241f1c'), body: mesh(stage.kit.box(1, 1, 0.1, 0.02), plain), plain, lit, thing: null, q: 9, back: false }; });

function hiding(stage: Stage, t: Table): World {
  const { api } = stage, all = playable(api.game.items ?? [], 'missing');
  let round = '', phase: Seen['phase'] = 'see', fresh = true, most: number | undefined;
  const show = () => {
    const c = api.now(); if (!c) return null;
    const tray = trayNow(c.game, seedOf(c.play), c.i), k = markOf(c.play, c.i), g = c.g - c.from, id = `${seedOf(c.play)}:${c.i}`, n = tray.before.length, z = api.zones(), same = id + JSON.stringify(z.tray);
    if (same !== round) {
      round = same; const cells = cellsOf(n, z, z.tray, 0.03), aspect = t.fit(cells.map((q) => { const a = stage.point(q.x - q.w / 2, q.y - q.h / 2, { z: 0 }), b = stage.point(q.x + q.w / 2, q.y + q.h / 2, { z: 0 }); return { x: (a.x + b.x) / 2, y: b.y, w: b.x - a.x, h: a.y - b.y }; }), z);
      t.cards.forEach((card, i) => { card.g.visible = i < n; card.back = false; card.thing = -1 as number | null; card.g.userData.home = card.g.position.clone(); });
      most = stage.kit.oneSize([...new Set([...tray.before, ...tray.after])].flatMap((x) => (x === null || all[x].p?.length ? [] : [all[x].w])).concat('a set'), aspect);
    }
    const now: Seen['phase'] = c.ended ? 'end' : g < tray.see ? 'see' : g < asksFrom(tray) ? 'dark' : 'ask', part = clamp((g - tray.see) / DARK, 0, 1), hidden = now === 'dark' ? Math.min(ease(part / 0.3), ease((1 - part) / 0.3)) : 0;
    // The change is made while nothing can be seen.
    const list = now === 'end' ? tray.before : now === 'see' || (now === 'dark' && part < 0.5) ? tray.before : tray.after;
    list.forEach((x, q) => {
      const card = t.cards[q], back = now === 'end' && tray.places.includes(q);
      if (card.thing !== x) { const first = card.thing === -1; card.thing = x; card.q = first || now === 'dark' || fresh ? 9 : 0; if (x !== null) card.face.set({ w: all[x].w, p: all[x].p?.[0] }, undefined, most); }
      if (back !== card.back) { card.back = back; card.q = fresh ? 9 : 0; }
      card.body.material = back ? card.lit : card.plain;
    });
    if (now !== phase) { if (!fresh && now === 'dark') { api.sound('go'); api.say('Something is changing.'); } if (now === 'ask' && !k.n && !k.p && !k.r) api.say('What is different?'); phase = now; }
    return { phase: now, hidden, won: !!k.r, calm: api.calm } satisfies Seen;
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
        x.q += dt; const here = x.thing !== null, home = x.g.userData.home as T.Vector3, k = s.calm ? 1 : clamp(x.q / 0.5, 0, 1);
        x.g.children.forEach((o) => { if (o.userData.hole) o.visible = !here && s.phase === 'ask'; else if (!o.userData.stays) o.visible = here; });
        x.g.scale.setScalar(x.back ? 1.05 + 0.1 * Math.sin(k * Math.PI) : 1); x.g.position.copy(home); if (x.back) x.g.position.z += 0.35 * ease(k); if (x.back && !s.calm) x.g.position.y += Math.abs(Math.sin(now * 4)) * 0.05;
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
  scene.background = new T.Color('#9fd4ea'); scene.fog = new T.Fog('#9fd4ea', 26, 60);
  stage.light('#fff0d8', 2.3, [-4, 9, 11], '#e9d7ff', '#7a4a8a', 1.15, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.16, 1], 13.9);
  const red = kit.mat('#d8324a', { rough: 0.85, coat: 0, sheen: '#ffb0a8', double: true }), deepRed = kit.mat('#a81f3c', { rough: 0.9, coat: 0, sheen: '#ff9a9a', double: true }), gold = kit.toy('#ffc53d'), satin = kit.mat('#ffc53d', { rough: 0.8, coat: 0 }), set = new T.Group();
  // The stage: boards, a night backcloth, curtains drawn to the sides and a short one across the top.
  set.add(mesh(kit.box(60, 0.4, 18, 0.05), surfaced(kit, grain(kit, '#c98a52', '#6d3d1c', '#f3c48c'), { rough: 0.45, coat: 0.5, repeat: [1, 1] }), 0, F - 0.2, 0));
  const night = mesh(kit.box(60, 30, 0.2, 0.02), kit.mat('#8fcbe4', { rough: 1, coat: 0, glow: '#8fcbe4', glowBy: 0.35 }), 0, 4, -7); night.receiveShadow = false; set.add(night);
  for (let i = 0; i < 26; i++) { const s = kit.star(kit.rr(0.1, 0.26), '#fff6d0', 0.3); s.position.set(kit.rr(-15, 15), kit.rr(-1, 12), -6.8); s.castShadow = false; set.add(s); }
  for (const s of [-1, 1]) { set.add(mesh(drape(kit, 6, 26, 7, 0.28, { y: -7.4, side: s }), red, s * 10.6, 7, -1.5), mesh(drape(kit, 9, 26, 9, 0.3), deepRed, s * 14.5, 7, -2.4)); const at = s * (10.6 + 6 * 0.36 * TIED); for (const [dy, r] of [[0, 1], [0.24, 0.97], [-0.24, 0.98]]) { const tie = mesh(kit.keep(new T.TorusGeometry(1, 0.15, 12, 40)), gold, at, -0.4 + dy, -1.5, [1.42 * r, 0.5, 1]); tie.rotation.set(Math.PI / 2, s * 0.07, 0); set.add(tie); } }
  const top = mesh(drape(kit, 44, 5.2, 34, 0.24), red, 0, 8.6, 0.2); set.add(top); for (let i = -17; i <= 17; i++) set.add(mesh(kit.sph, gold, i * 1.29, 5.98, 0.3, 0.13)); scene.add(set);
  const violet = kit.mat('#7a45c9', { rough: 0.6, coat: 0.4, sheen: '#e6ccff' });
  // The rabbit, its hat and its wand.
  const pal = kit.pal({ body: '#ffffff', belly: '#fff1f4', ears: 'bunny' }), hat = group(mesh(kit.cyl(0.52, 0.52, 0.06, 40), kit.toy('#1c2a33'), 0, 0, 0), mesh(turned(kit, [[0, 0.62], [0.36, 0.62], [0.39, 0.58], [0.33, 0.02], [0, 0.02]], 40), kit.toy('#1c2a33')), mesh(kit.cyl(0.345, 0.338, 0.12, 40), kit.mat('#d8324a', { rough: 0.6 }), 0, 0.09, 0)); hat.position.set(0.02, 1.21, 0.08); hat.scale.setScalar(0.62); hat.rotation.set(0.1, 0, -0.12); pal.add(hat); pal.traverse((o) => { o.receiveShadow = false; });
  const bow = group(...[-1, 1].map((s) => { const o = mesh(kit.cone(0.1, 0.2, 18), kit.toy('#d8324a'), s * 0.1, 0, 0); o.rotation.z = s * Math.PI / 2; return o; }), mesh(kit.ball, kit.toy('#d8324a'), 0, 0, 0, 0.05)); bow.position.set(0, 0.62, 0.42); pal.add(bow);
  const wand = group(mesh(kit.cap(0.03, 0.6, 10), kit.toy('#1c2a33')), mesh(kit.cap(0.033, 0.1, 10), kit.toy('#ffffff'), 0, 0.34, 0)); wand.position.set(0.64, 1.12, 0.12); wand.rotation.z = -0.5; pal.add(wand); pal.scale.setScalar(1.75); pal.arms('cheer'); scene.add(pal);
  // The things: a toy board each, on two feet.
  const frame = kit.mat('#ffb53d', { rough: 0.45, coat: 0.6 }), lit = kit.toy('#35c26b', { glow: '#35c26b', glowBy: 0.35 }), cards = blanks(stage, frame, lit);
  // The cloth: it comes down in front of the table from over it.
  const cg = kit.keep(new T.PlaneGeometry(13.4, 9.6, 64, 30)), flat = (cg.attributes.position.array as Float32Array).slice(), map = starry(kit, '#4b22a8', '#ffd95e'); map.repeat.set(2.6, 1.9);
  const cloth = new T.Mesh(cg, kit.keep(new T.MeshStandardMaterial({ map, roughness: 0.7, side: T.DoubleSide }))); cloth.castShadow = true; cloth.position.set(0, 5.2, 3.1); scene.add(cloth);
  const fun = kit.confetti(40); scene.add(fun); let party = false, calmOnce = true;
  // Thin violet steps with a gold edge, a card in each place, and the rabbit under them until the answers come.
  const planks = [0, 1, 2, 3].map(() => { const g = group(mesh(kit.box(1, 1, 1, 0.02), violet), mesh(kit.box(1, 1, 1, 0.02), satin)); g.visible = false; scene.add(g); return g; }), made: Made = new Map(); let low = 0, high = 1;
  const fit: Table['fit'] = (cells, z) => {
    planks.forEach((o) => { o.visible = false; }); let aspect = 1.6; const ys = [...new Set(cells.map((c) => Math.round(c.y * 50)))], a = stage.point(z.tray.x, z.tray.y, { z: 1.4 }), b = stage.point(z.tray.x + z.tray.w, z.tray.y + z.tray.h, { z: 1.4 });
    cells.forEach((c, x) => {
      const w = c.w, h = c.h * 0.96, key = `${w.toFixed(2)}|${h.toFixed(2)}|${x}`; let o = made.get(key); aspect = (w * 0.92) / (h * 0.82);
      if (!o) { const f = face(stage, w * 0.92, h * 0.82, '#43264a'), body = mesh(kit.box(w, h, 0.2, 0.12), frame, 0, h / 2, 0), hole = mesh(kit.box(w * 0.97, h * 0.95, 0.06, 0.12), kit.mat('#6fa9c4', { rough: 0.9, coat: 0 }), 0, h / 2, -0.12), q = face(stage, w * 0.92, h * 0.8, '#17334a'); q.set({ w: '?' }); q.position.set(0, h / 2, 0); hole.userData.hole = q.userData.hole = true; f.position.set(0, h / 2, 0.14); made.set(key, o = { parts: [body, mesh(kit.box(w - 0.2, h - 0.2, 0.2, 0.1), kit.mat('#fff0d4', { rough: 0.75, coat: 0.1 }), 0, h / 2, 0.03), f, hole, q], f, body }); }
      const s = cards[x]; s.g.clear(); s.g.add(...o.parts); s.face = o.f; s.body = o.body; s.g.position.set(c.x, c.y, 0); s.g.scale.setScalar(1);
    });
    ys.forEach((y, i) => { const g = planks[i], c = cells.find((q) => Math.round(q.y * 50) === y)!; g.visible = true; const wide = b.x - a.x + 0.9; g.position.set((a.x + b.x) / 2, c.y, 0); g.children[0].scale.set(wide, 0.22, 1.5); g.children[0].position.set(0, -0.13, -0.3); g.children[1].scale.set(wide + 0.1, 0.09, 1.6); g.children[1].position.set(0, -0.02, -0.3); });
    cloth.position.set((a.x + b.x) / 2, a.y + 0.35, 1.4); cloth.scale.set((b.x - a.x + 0.7) / 13.4, (a.y - b.y + 0.7) / 9.6, 1); cloth.renderOrder = 2;
    const side = z.how === 'side', foot = stage.point(side ? 0.83 : 0.5, side ? 0.74 : 0.985, { z: 0.6 }), head = stage.point(0.5, z.tray.y + z.tray.h, { z: 0.6 }); low = foot.y; high = side ? 3.6 : Math.max(1, head.y - foot.y - 0.4); at(pal, foot.x, foot.y, 0.6); pal.scale.setScalar(Math.min(high / 2.15, 1.9)); return aspect;
  };
  return hiding(stage, { cards, fit,
    tick: (dt, now, s) => {
      const want = s.phase === 'ask' ? low - high * 1.6 - 1 : low; pal.position.y = s.calm ? want : pal.position.y + (want - pal.position.y) * Math.min(1, dt * 6);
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
  scene.background = new T.Color('#7a5a42'); scene.fog = new T.Fog('#7a5a42', 22, 44);
  const MOON = 1.5, moon = stage.light('#ffe9cc', MOON, [8, 9, 8], '#ffe6c8', '#6b4a35', 0.9, 13); stage.aim(new T.Vector3(0, 0, 0), [0, 0.17, 1], 13.9);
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
  // The desk, with a brass edge.
  const deskTop = mesh(kit.box(44, 0.5, 7, 0.08), walnut, 0, -4.35, 0.6), deskEdge = mesh(kit.box(44, 0.12, 0.14, 0.03), brass, 0, -4.2, 4.12), deskFoot = mesh(kit.box(43, 4, 6.4, 0.05), dark, 0, -6.5, 0.6); scene.add(deskTop, deskEdge, deskFoot);
  // The things: a thick card each.
  const ivory = kit.mat('#f0e6d2', { rough: 0.85, coat: 0 }), lit = kit.mat('#ffdf9e', { rough: 0.7, coat: 0, glow: '#ffb347', glowBy: 0.22 }), cards = blanks(stage, ivory, lit);
  // The lamp: a green glass shade, white inside, on a brass rod.
  const shadeOut = kit.keep(new T.MeshPhysicalMaterial({ color: '#1f7a55', roughness: 0.12, clearcoat: 1, envMapIntensity: 5, emissive: '#1fa06a', emissiveIntensity: 0.35, side: T.DoubleSide })), inside = kit.keep(new T.MeshBasicMaterial({ color: '#ffe9c4', side: T.BackSide })), curve: [number, number][] = [[0.16, 0.78], [0.5, 0.72], [0.95, 0.52], [1.3, 0.24], [1.45, 0]];
  const pend = group(mesh(turned(kit, curve, 72), shadeOut), mesh(turned(kit, curve.map(([x, y]) => [x - 0.02, y - 0.02] as [number, number]), 72), inside), mesh(kit.keep(new T.TorusGeometry(1.45, 0.03, 10, 72)), brass), mesh(turned(kit, [[0, 1.12], [0.05, 1.1], [0.08, 0.98], [0.17, 0.9], [0.19, 0.76], [0.14, 0.72]], 32), brass)); pend.children[2].rotation.x = Math.PI / 2; const bulb = mesh(kit.sph, glowing(kit, '#ffe2ae', 1.6), 0, 0.22, 0, 0.2); bulb.castShadow = false; pend.add(bulb); pend.children.forEach((o) => { o.castShadow = false; });
  const main = spot(stage, '#ffdcab', 330, [0, 9.4, 7.4], [0, -1.6, 0], 0.62, 0.75), under = lamp(stage, '#ffd49a', 13, [0, 4.2, 3], 13);
  // A bell to ring, at the end of the desk, and a key somebody left.
  const bell = group(mesh(turned(kit, [[0, 0], [0.62, 0], [0.64, 0.05], [0.58, 0.12], [0.2, 0.14], [0, 0.14]], 48), kit.mat('#1a1210', { rough: 0.35, coat: 0.8 })), mesh(turned(kit, [[0.55, 0.2], [0.57, 0.24], [0.5, 0.45], [0.33, 0.62], [0.1, 0.69], [0, 0.69]], 56), brass), mesh(turned(kit, [[0, 0.86], [0.09, 0.85], [0.1, 0.81], [0.035, 0.78], [0.035, 0.68], [0, 0.68]], 24), brass)); 
  const left = keyShape(kit, brass, tags[0]); left.rotation.set(-Math.PI / 2, 0, 0.9); left.scale.setScalar(1.7);
  let light = 1;
  // Cards on walnut shelves with a brass edge, and the green lamp on the desk under them until the answers come.
  const planks = [0, 1, 2, 3].map(() => { const g = group(mesh(kit.box(1, 1, 1, 0.01), walnut), mesh(kit.box(1, 1, 1, 0.01), brass)); g.visible = false; scene.add(g); return g; }), made: Made = new Map(), desk = new T.Group();
  const base = mesh(turned(kit, [[0, 0], [0.75, 0], [0.75, 0.08], [0.3, 0.16], [0.09, 0.24], [0.07, 2.2], [0, 2.2]], 40), brass);
  bell.position.set(3.4, 0, 0.3); left.position.set(-3.4, 0.05, 0.6); pend.position.set(0, 2, 0); pend.scale.setScalar(0.95); desk.add(base, pend, bell, left); scene.add(desk);
  const fit: Table['fit'] = (cells, z) => {
    const a = stage.point(z.tray.x, z.tray.y, { z: 0 }), b = stage.point(z.tray.x + z.tray.w, z.tray.y + z.tray.h, { z: 0 }); let aspect = 1.6;
    planks.forEach((o) => { o.visible = false; });
    cells.forEach((c, x) => {
      const w = c.w, h = c.h * 0.95, key = `${w.toFixed(2)}|${h.toFixed(2)}|${x}`; let o = made.get(key); aspect = (w * 0.92) / (h * 0.82);
      if (!o) { const f = face(stage, w * 0.92, h * 0.82, '#241f1c'), body = mesh(kit.box(w, h, 0.045, 0.012), ivory, 0, h / 2, 0), hole = mesh(kit.box(w * 0.98, h * 0.96, 0.03, 0.01), kit.mat('#4a3324', { rough: 0.9, coat: 0 }), 0, h / 2, -0.06), q = face(stage, w * 0.92, h * 0.8, '#f0c27c'); q.set({ w: '?' }); q.position.set(0, h / 2, 0); hole.userData.hole = q.userData.hole = true; f.position.set(0, h / 2, 0.035); made.set(key, o = { parts: [body, mesh(kit.box(w - 0.16, h - 0.16, 0.047, 0.01), kit.mat('#b98a3c', { rough: 0.5 }), 0, h / 2, 0), mesh(kit.box(w - 0.2, h - 0.2, 0.05, 0.01), ivory, 0, h / 2, 0), f, hole, q], f, body }); }
      const s = cards[x]; s.g.clear(); s.g.rotation.x = 0; s.g.add(...o.parts); s.face = o.f; s.body = o.body; s.g.position.set(c.x, c.y, 0); s.g.scale.setScalar(1);
    });
    [...new Set(cells.map((c) => Math.round(c.y * 50)))].forEach((y, i) => { const g = planks[i], c = cells.find((q) => Math.round(q.y * 50) === y)!, wide = b.x - a.x + 0.8; g.visible = true; g.position.set((a.x + b.x) / 2, c.y, 0); g.children[0].scale.set(wide, 0.16, 1.2); g.children[0].position.set(0, -0.09, -0.35); g.children[1].scale.set(wide, 0.05, 0.04); g.children[1].position.set(0, -0.05, 0.26); });
    const side = z.how === 'side', foot = stage.point(side ? 0.83 : 0.5, side ? 0.815 : 0.975, { z: 0.6 }), head = stage.point(0.5, z.tray.y + z.tray.h, { z: 0.6 }); desk.position.set(foot.x, foot.y, 0.6); desk.scale.setScalar(side ? 0.95 : Math.min(1.1, (head.y - foot.y - 0.35) / 3)); deskTop.position.y = foot.y - 0.25; deskEdge.position.y = foot.y - 0.1; deskFoot.position.y = foot.y - 2.4; return aspect;
  };
  return hiding(stage, { cards, fit,
    tick: (_, now, s) => {
      // The lamp goes out with a flicker, and comes on again.
      const goal = 1 - s.hidden, flick = s.phase === 'dark' && !s.calm && s.hidden > 0 && s.hidden < 1 ? 0.55 + 0.45 * Math.sign(Math.sin(now * 46)) : 1; light = goal * flick;
      main.intensity = 330 * light + 0.5; under.intensity = 13 * light; glow.forEach((l) => { l.intensity = 16 * (0.06 + 0.94 * light); }); moon.intensity = MOON * light; scene.environmentIntensity = 0.1 * (0.15 + 0.85 * light);
      (bulb.material as T.MeshStandardMaterial).emissiveIntensity = 1.6 * light; inside.color.set('#ffe9c4').multiplyScalar(0.06 + 0.94 * light); shadeOut.emissiveIntensity = 0.35 * light;
      desk.visible = s.phase !== 'ask';
      cards.forEach((c) => c.face.dim(Math.max(0.02, light))); pend.rotation.z = s.calm ? 0 : Math.sin(now * 0.9) * 0.012;
    },
  });
}
