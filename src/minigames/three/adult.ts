import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { wordsOf } from '../rules';
import type { World } from '../world';
import { at, group, mesh, type Kit, type V3 } from './kit';
import type { Stage } from './stage';

// A trial of grown-up worlds for three games. Looks only.
const glowing = (kit: Kit, c: string, by: number) => kit.mat(c, { rough: 1, coat: 0, glow: c, glowBy: by });
const spot = (stage: Stage, c: string, power: number, from: V3, to: V3, angle: number, soft = 0.6, shadow = true) => {
  const s = new T.SpotLight(c, power, 60, angle, soft, 1.6); s.position.set(...from); s.target.position.set(...to); s.castShadow = shadow; s.shadow.mapSize.setScalar(2048); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.radius = 6;
  stage.scene.add(s, s.target); return s;
};
const lamp = (stage: Stage, c: string, power: number, p: V3, far = 14) => { const l = new T.PointLight(c, power, far, 1.7); l.position.set(...p); stage.scene.add(l); return l; };
/** Glass that shows what stands on it. */
const wet = (stage: Stage, w: number, d: number, y: number, z: number, tint: string, cover: number) => {
  const m = new Reflector(new T.PlaneGeometry(w, d), { textureWidth: 1600, textureHeight: 1200, color: 0xb8b8b8, clipBias: 0.003 }); m.rotation.x = -Math.PI / 2; m.position.set(0, y, z);
  const over = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ color: tint, roughness: 0.55, metalness: 0.1, transparent: true, opacity: cover })); over.rotation.x = -Math.PI / 2; over.position.set(0, y + 0.012, z); over.receiveShadow = true;
  stage.scene.add(m, over);
};

export function streetWorld(stage: Stage): World {
  const { scene, kit, api } = stage, words = wordsOf(api.game), F = -3.3;
  scene.add(kit.sky('#0a1030', '#27356e', '#e08a63', { dir: [0.2, 0.02, -1], color: '#ff9a62', power: 0.5 })); scene.fog = new T.Fog('#2a3360', 24, 85);
  stage.light('#9fb4ff', 0.75, [-6, 9, 8], '#7c8fe0', '#2a2440', 0.75, 16); stage.aim(new T.Vector3(0, 0, 0), [0.03, 0.09, 1], 13.6);
  wet(stage, 90, 26, F, 4, '#141a2c', 0.62);
  const far = new T.Group(), pave = kit.mat('#3b4260', { rough: 0.85, coat: 0 });
  far.add(mesh(kit.box(90, 0.3, 5, 0.05), pave, 0, F + 0.1, -6.2));
  for (const x of [-0.5, 1.2]) far.add(mesh(kit.box(90, 0.02, 0.09, 0.005), kit.mat('#a9b6d8', { rough: 0.25 }), 0, F + 0.03, x));
  // Houses with shops under them, some windows lit.
  const walls = ['#4a3f5e', '#39496b', '#5b4152', '#2f4a5c', '#544a68', '#3c3f63'], lit = ['#ffc98a', '#ffdca8', '#ffb06a'].map((c) => glowing(kit, c, 0.55)), off = kit.mat('#1c2340', { rough: 0.2, coat: 0.8 }), frame = kit.mat('#20223a', { rough: 0.7 }), win = kit.box(0.62, 0.95, 0.06, 0.01), sill = kit.box(0.78, 0.07, 0.16, 0.01);
  let x = -23;
  for (let i = 0; x < 23; i++) {
    const w = kit.rr(3.4, 4.8), h = kit.rr(8.5, 14), z = -9.6 + kit.rr(-0.4, 0.4), cx = x + w / 2, front = z + 1.52;
    far.add(mesh(kit.box(w - 0.06, h, 3, 0.04), kit.mat(walls[i % walls.length], { rough: 0.95, coat: 0 }), cx, F + h / 2, z), mesh(kit.box(w + 0.1, 0.22, 3.3, 0.03), frame, cx, F + h, z));
    const n = Math.floor((w - 0.5) / 1.02);
    for (let r = 0; r < Math.floor((h - 3.4) / 1.6); r++) for (let k = 0; k < n; k++) { const px = cx + (k - (n - 1) / 2) * 1.02, py = F + 3.75 + r * 1.6; far.add(mesh(win, kit.r() > 0.56 ? lit[Math.floor(kit.r() * 3)] : off, px, py, front), mesh(sill, frame, px, py - 0.53, front + 0.05)); }
    // The shop: a bright window, an awning.
    far.add(mesh(kit.box(w - 0.7, 1.75, 0.08, 0.02), glowing(kit, ['#ffb870', '#ffe0b0', '#8fd8e0', '#ff9c86'][i % 4], 0.75), cx, F + 1.25, front + 0.02), mesh(kit.box(w - 0.45, 0.16, 0.9, 0.04), kit.mat(['#8c2f39', '#1f5a5e', '#c08a3a', '#3a3f7a'][i % 4]), cx, F + 2.35, front + 0.45));
    for (let k = 1; k < 4; k++) far.add(mesh(kit.box(0.07, 1.8, 0.12, 0.01), frame, cx + (k / 4 - 0.5) * (w - 0.7), F + 1.25, front + 0.05));
    x += w;
  }
  scene.add(kit.bake(far));
  // Neon with no words: only the word on a tram is there to read.
  const tube = (c: string, ...m: T.Mesh[]) => { const g = group(...m); g.traverse((o) => { if (o instanceof T.Mesh) { o.material = glowing(kit, c, 2.1); o.castShadow = false; } }); return g; }, any = kit.mat('#fff');
  const ring = (r: number) => mesh(kit.ring(r, 0.045), any), bar = (w: number, y: number) => { const b = mesh(kit.cap(0.045, w, 8), any, 0, y, 0); b.rotation.z = Math.PI / 2; return b; };
  scene.add(at(tube('#ff4f86', ring(0.62), ring(0.42)), -8.4, 2.3, -7.4), at(tube('#46e0e6', bar(1, 0.35), bar(1, 0), bar(0.6, -0.35)), 7.9, 1.7, -7.4), at(tube('#ffb23e', ring(0.5), bar(1.5, -0.75)), 3.4, 3.0, -7.4), at(tube('#a884ff', ring(0.45), bar(0.9, 0)), 13.6, 2.6, -7.4), at(tube('#46e0e6', ring(0.5)), -13.4, 1.6, -7.4));
  for (const px of [-10.5, 0.1, 10.8]) { scene.add(mesh(kit.cyl(0.06, 0.09, 6.2, 12), frame, px, F + 3.1, -4.4), mesh(kit.sph, glowing(kit, '#ffe2b0', 1.7), px, F + 6.35, -4.4, 0.24)); lamp(stage, '#ffc583', 22, [px, F + 6, -3.9], 11); }
  for (const wy of [4.25, 4.45]) { const wire = mesh(kit.cap(0.014, 90, 4), frame, 0, wy, 0.2); wire.rotation.z = Math.PI / 2; wire.castShadow = false; scene.add(wire); }
  // A tall narrow tram, with the word on a lit board between its decks.
  const tram = (c: string, trim: string, px: number, pz: number) => {
    const g = new T.Group(), b = new T.Group(), body = kit.mat(c, { rough: 0.28, coat: 1 }), cream = kit.mat(trim, { rough: 0.4, coat: 0.8 }), warm = glowing(kit, '#ffd49a', 0.8), W = 4.75;
    b.add(mesh(kit.box(W, 1.75, 2, 0.16), body, 0, 1.25, 0), mesh(kit.box(W - 0.06, 1.62, 1.94, 0.14), body, 0, 3.72, 0), mesh(kit.box(W + 0.1, 1.06, 2.06, 0.07), cream, 0, 2.5, 0), mesh(kit.box(W - 0.1, 0.2, 1.9, 0.09), cream, 0, 4.6, 0), mesh(kit.box(W - 0.3, 0.3, 1.7, 0.05), frame, 0, 0.3, 0));
    for (let i = 0; i < 5; i++) { const wx = (i - 2) * 0.88; b.add(mesh(kit.box(0.72, 0.82, 0.06, 0.06), warm, wx, 1.5, 1), mesh(kit.box(0.72, 0.86, 0.06, 0.06), warm, wx, 3.78, 0.97)); }
    for (const s of [-1, 1]) { const wheel = mesh(kit.cyl(0.36, 0.36, 0.2, 28), kit.mat('#23253a', { rough: 0.4 }), s * 1.45, 0.3, 0.85); wheel.rotation.x = Math.PI / 2; b.add(wheel); }
    // People inside, as shapes against the light.
    for (const [hx, hy] of [[-1.76, 1.38], [0.04, 1.38], [1.76, 1.38], [-0.88, 3.64], [0.88, 3.64]]) b.add(mesh(kit.sph, frame, hx, hy, 1.035, [0.1, 0.125, 0.02]), mesh(kit.box(0.34, 0.17, 0.02, 0.008), frame, hx, hy - 0.19, 1.035));
    g.add(kit.bake(b));
    const board = mesh(kit.box(W - 0.42, 0.86, 0.05, 0.03), glowing(kit, '#fff0d2', 0.42), 0, 2.5, 1.05), word = kit.words('', (W - 0.5) / 0.86, '#241a2e'); word.scale.setScalar(W - 0.5); word.position.set(0, 2.5, 1.09); g.add(board, word);
    const front = mesh(kit.sph, glowing(kit, '#fff3d8', 2.6), -W / 2 - 0.02, 0.85, 0.7, 0.13); g.add(front);
    const pole = mesh(kit.cap(0.025, 0.7, 6), frame, 0.5, 5, 0.2); pole.rotation.z = 0.5; g.add(pole); g.position.set(px, F, pz); scene.add(g);
    return { g, word };
  };
  const trams = [tram('#a62f3a', '#f3e2c4', -3.0, 0), tram('#1f6b58', '#f3e2c4', 3.15, -0.3)];
  // Rain, very light.
  if (!api.calm) { const g = kit.cap(0.006, 0.34, 3), r = kit.keep(new T.InstancedMesh(g, kit.mat('#cfe0ff', { opacity: 0.32, rough: 1, coat: 0 }), 260)), o = new T.Object3D(); for (let i = 0; i < 260; i++) { o.position.set(kit.rr(-12, 12), kit.rr(-3, 6), kit.rr(-3, 6)); o.rotation.z = 0.07; o.updateMatrix(); r.setMatrixAt(i, o.matrix); } scene.add(r); }
  return {
    load: (i) => { const o = words[i]; trams.forEach((t, k) => t.word.set(k ? o.w.split(',')[0] : o.c)); api.hits(trams.map((_, k) => ({ id: 't' + k, label: 'tram ' + (k + 1), x: k ? 0.76 : 0.25, y: 0.55, w: 0.38, h: 0.5 }))); },
    change: () => {}, press: () => {}, tick: (_d, n) => trams.forEach((t, k) => { t.g.position.y = F + (api.calm ? 0 : Math.sin(n * 9 + k) * 0.004); }),
  };
}

export function studioWorld(stage: Stage): World {
  const { scene, kit, api } = stage, F = -3.2;
  scene.background = new T.Color('#0d0a0c'); scene.fog = new T.Fog('#120d10', 18, 42);
  stage.light('#8f9cff', 0.28, [-7, 8, 6], '#6a5a78', '#2a1a14', 0.42, 12); stage.aim(new T.Vector3(0, -0.15, 0), [0, 0.27, 1], 13.85);
  spot(stage, '#ffd2a0', 260, [-3, 9.5, 7.5], [-0.4, F + 1, 0.6], 0.42, 0.75); spot(stage, '#ffb27a', 120, [8, 7.5, 1], [2.2, F + 1.4, 1], 0.4, 0.8); spot(stage, '#7f8cff', 90, [-10, 6, -3], [-2.6, F + 1, 1], 0.42, 0.9, false);
  // Boards, a rug, and a wall of wooden slats lit from behind.
  const set = new T.Group(), slat = ['#6b4128', '#7a4b2e', '#5d3822'].map((c) => kit.mat(c, { rough: 0.55, coat: 0.35 })), dark = kit.mat('#17110f', { rough: 0.95, coat: 0 });
  for (let i = 0; i < 40; i++) set.add(mesh(kit.box(0.78, 0.1, 22, 0.015), kit.mat(['#3c241a', '#452a1d', '#341f17'][i % 3], { rough: 0.38, coat: 0.6 }), (i - 20) * 0.8, F - 0.05, -1));
  set.add(mesh(kit.box(60, 16, 0.2, 0.01), dark, 0, F + 7, -6.4));
  for (let i = 0; i < 84; i++) { const gap = Math.abs(i - 41.5) > 20 && Math.abs(i - 41.5) < 23; if (!gap) set.add(mesh(kit.box(0.2, 14, 0.42, 0.02), slat[(i * 7) % 3], (i - 41.5) * 0.36, F + 6.6, -6)); }
  scene.add(kit.bake(set));
  for (const s of [-1, 1]) { scene.add(mesh(kit.box(0.1, 11, 0.08, 0.02), glowing(kit, '#ff9a4a', 2.2), s * 7.75, F + 5.6, -6.1)); lamp(stage, '#ff8f3e', 34, [s * 7.75, F + 3.2, -5], 10); lamp(stage, '#ff8f3e', 20, [s * 7.75, F + 7, -5], 9); }
  const rug = mesh(kit.cyl(5.7, 5.7, 0.05, 72), kit.mat('#5b1f28', { rough: 1, coat: 0, sheen: '#ff9f8a' }), 0, F + 0.03, 0.6); scene.add(rug);
  for (const [r, c, t] of [[5.35, '#c99a4e', 0.035], [4.9, '#c99a4e', 0.018], [3.2, '#21394a', 0.05]] as const) { const o = mesh(kit.ring(r, t), kit.mat(c, { rough: 0.9, coat: 0 }), 0, F + 0.05, 0.6, [1, 1, 0.3]); o.rotation.x = Math.PI / 2; scene.add(o); }
  const metal = (c: string, rough: number) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: 4.5 })), chrome = metal('#dfe3ea', 0.16), brass = metal('#e2ab4f', 0.26), black = metal('#2c2c33', 0.45);
  type Drum = { g: T.Group; skin: T.Mesh; hit: number; halo: T.MeshBasicMaterial; y: number };
  const drum = (r: number, h: number, up: number, x: number, z: number, c: string): Drum => {
    const g = new T.Group(), p = new T.Group(), shell = kit.keep(new T.MeshPhysicalMaterial({ color: c, roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 3 }));
    p.add(mesh(kit.cyl(r, r, h, 72), shell, 0, up + h / 2, 0));
    for (const y of [up + 0.05, up + h - 0.05]) { const o = mesh(kit.ring(r + 0.045, 0.055), chrome, 0, y, 0); o.rotation.x = Math.PI / 2; p.add(o); }
    const seam = mesh(kit.ring(r + 0.004, 0.02), brass, 0, up + h * 0.5, 0); seam.rotation.x = Math.PI / 2; p.add(seam);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.3, cx = Math.cos(a) * (r + 0.09), cz = Math.sin(a) * (r + 0.09); p.add(mesh(kit.cap(0.022, h - 0.1, 8), chrome, cx, up + h / 2, cz), mesh(kit.cap(0.058, 0.16, 12), chrome, cx, up + h * 0.72, cz), mesh(kit.cap(0.058, 0.16, 12), chrome, cx, up + h * 0.28, cz)); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.52, l = mesh(kit.cap(0.05, up + h * 0.4, 10), chrome, Math.cos(a) * (r + 0.02), (up + h * 0.4) / 2, Math.sin(a) * (r + 0.02)); p.add(l, mesh(kit.sph, black, Math.cos(a) * (r + 0.02), 0.07, Math.sin(a) * (r + 0.02), 0.1)); }
    const skin = mesh(kit.cyl(r - 0.02, r - 0.02, 0.05, 72), kit.mat('#f3eee4', { rough: 0.8, coat: 0 }), 0, up + h, 0), halo = kit.keep(new T.MeshBasicMaterial({ color: '#ffc27a', transparent: true, opacity: 0.0, depthWrite: false, fog: false })), ho = new T.Mesh(kit.ring(r * 0.72, 0.03), halo); ho.rotation.x = Math.PI / 2; ho.position.y = up + h + 0.04;
    g.add(kit.bake(p), skin, ho); g.position.set(x, F + 0.06, z); scene.add(g); return { g, skin, hit: 9, halo, y: up + h };
  };
  const drums = [drum(1.22, 0.78, 1.0, -2.75, 1.0, '#1c6f7a'), drum(1.95, 1.9, 0.55, 2.05, 0.7, '#8a1f2b')];
  const plate = (t: string, w: number, x: number, y: number, z: number) => { const g = group(mesh(kit.box(w + 0.08, 0.5, 0.05, 0.03), brass), mesh(kit.box(w, 0.42, 0.07, 0.02), kit.mat('#17120f', { rough: 0.5 }))), s = kit.words(t, w / 0.42, '#ffe3b3'); s.scale.setScalar(w); s.position.z = 0.04; g.add(s); at(g, x, y, z); scene.add(g); };
  plate('light', 1.15, -2.75, F + 1.42, 2.36); plate('strong', 1.4, 2.05, F + 1.45, 2.79);
  // Sticks, a cymbal, and a microphone on its stand.
  for (const [x, r] of [[2.0, 0.5], [2.5, 0.62]]) { const s = mesh(kit.cap(0.05, 2.1, 10), kit.mat('#e3b981', { rough: 0.5 }), x, F + 2.6, 0.9); s.rotation.set(Math.PI / 2, 0, r); scene.add(s); }
  const cym = mesh(kit.cyl(0.25, 1.55, 0.13, 72), brass, -5.15, 0.55, -1.2); cym.rotation.set(0.24, 0, 0.16); scene.add(cym, mesh(kit.sph, brass, -5.16, 0.63, -1.18, [0.28, 0.16, 0.28]), mesh(kit.cap(0.045, 4, 10), chrome, -5.1, F + 1.9, -1.25)); for (let i = 0; i < 3; i++) { const a = i * 2.1, l = mesh(kit.cap(0.035, 1.3, 8), chrome, -5.1 + Math.cos(a) * 0.45, F + 0.45, -1.25 + Math.sin(a) * 0.45); l.rotation.set(Math.sin(a) * -0.8, 0, Math.cos(a) * 0.8); scene.add(l); }
  const mic = group(mesh(kit.cap(0.27, 0.42, 28), metal('#c9ccd4', 0.42)), mesh(kit.ring(0.275, 0.028), black, 0, 0.02, 0), mesh(kit.cyl(0.2, 0.15, 0.55, 28), black, 0, -0.6, 0)); mic.children[1].rotation.x = Math.PI / 2; mic.rotation.z = -0.5; mic.position.set(5.0, 1.15, 0); const boom = mesh(kit.cap(0.035, 2.6, 8), black, 6.0, 0.62, -0.3); boom.rotation.z = -1.12; scene.add(mic, boom, mesh(kit.cap(0.045, 4.3, 8), black, 6.35, F + 2.15, -0.35), mesh(kit.cyl(0.62, 0.68, 0.1, 40), black, 6.35, F + 0.1, -0.35));
  // Two bare bulbs.
  for (const [x, y] of [[-1.35, 3.7], [1.0, 4.05]]) scene.add(mesh(kit.sph, glowing(kit, '#ffc27a', 1.7), x, y, -3.4, [0.16, 0.21, 0.16]), mesh(kit.cyl(0.07, 0.07, 0.17, 12), brass, x, y + 0.27, -3.4), mesh(kit.cap(0.012, 4, 4), black, x, y + 2.4, -3.4));
  // Each beat is a bar of light, like the picture of a recording.
  const bars = new T.Group(); scene.add(bars); let taps: { big: boolean; t: number }[] = [], now = 0;
  const show = () => { bars.clear(); taps.forEach((t, i) => bars.add(mesh(kit.cap(0.11, t.big ? 1.15 : 0.36, 14), glowing(kit, t.big ? '#ff8f4f' : '#6fdbe6', 1.35), (i - (taps.length - 1) / 2) * 0.62, 2.15, 0.4))); bars.traverse((o) => { o.castShadow = false; }); };
  return {
    load: () => { taps = []; show(); api.hits([{ id: 'small', label: 'Small drum: a light beat', x: 0.27, y: 0.68, w: 0.26, h: 0.36, key: '1' }, { id: 'big', label: 'Big drum: the strong beat', x: 0.68, y: 0.7, w: 0.38, h: 0.5, key: '2' }]); },
    change: () => {}, press: (id) => { const big = id === 'big'; drums[big ? 1 : 0].hit = 0; taps.push({ big, t: now }); show(); api.sound(big ? 'boom' : 'tok'); },
    tick: (dt, n) => { now = n; drums.forEach((d) => { d.hit += dt; const k = Math.max(0, 1 - d.hit / 0.6); d.halo.opacity = 0.18 + k * 0.8; d.skin.position.y = d.y - k * 0.03; }); },
  };
}

// A real fork, knife or spoon: one silhouette with rounded edges, lying flat with its handle towards the person,
// and bent as metal is (the neck rises, the end comes down again; a spoon's bowl is hollow).
/** A real fork, knife or spoon, lying flat, about 1.2 long. */
function cutlery(kind: 'fork' | 'knife' | 'spoon') {
  const o = new T.Shape(), H = 0.6; // from the end of the handle (-H) to the tip
  const side = (sx: number, back: boolean) => {
    const pts: [number, number, number, number, number, number][] = [[0.05, -H, 0.062, -H + 0.05, 0.056, -H + 0.16], [0.045, -0.2, 0.026, -0.02, 0.026, 0.1]];
    if (!back) for (const q of pts) o.bezierCurveTo(sx * q[0], q[1], sx * q[2], q[3], sx * q[4], q[5]);
    else { o.bezierCurveTo(sx * 0.026, -0.02, sx * 0.045, -0.2, sx * 0.056, -H + 0.16); o.bezierCurveTo(sx * 0.062, -H + 0.05, sx * 0.05, -H, 0, -H); }
  };
  o.moveTo(0, -H); side(1, false);
  if (kind === 'fork') {
    const w = 0.105, root = 0.33, tip = 0.62, n = 4, gap = 0.024, tw = (2 * w - gap * (n - 1)) / n;
    o.bezierCurveTo(0.03, 0.17, w, 0.17, w, 0.29); let x = w;
    for (let t = 0; t < n; t++) { o.lineTo(x - tw * 0.12, tip - 0.03); o.quadraticCurveTo(x - tw / 2, tip + 0.03, x - tw * 0.88, tip - 0.03); x -= tw; if (t < n - 1) { o.lineTo(x, root + 0.015); o.quadraticCurveTo(x - gap / 2, root - 0.015, x - gap, root + 0.015); x -= gap; } }
    o.lineTo(-w, 0.29); o.bezierCurveTo(-w, 0.17, -0.03, 0.17, -0.026, 0.1);
  } else if (kind === 'knife') {
    o.lineTo(0.04, 0.12); o.lineTo(0.05, 0.55); o.quadraticCurveTo(0.05, 0.69, 0.0, 0.71); o.bezierCurveTo(-0.075, 0.62, -0.085, 0.4, -0.072, 0.15); o.quadraticCurveTo(-0.06, 0.11, -0.026, 0.1);
  } else {
    o.bezierCurveTo(0.03, 0.16, 0.125, 0.2, 0.13, 0.38); o.bezierCurveTo(0.13, 0.52, 0.07, 0.61, 0, 0.61); o.bezierCurveTo(-0.07, 0.61, -0.13, 0.52, -0.13, 0.38); o.bezierCurveTo(-0.125, 0.2, -0.03, 0.16, -0.026, 0.1);
  }
  side(-1, true);
  let g: T.BufferGeometry;
  if (kind === 'spoon') {
    // The handle and rim, with the bowl pressed into it.
    const rim = new T.Path(); rim.absellipse(0, 0.385, 0.108, 0.195, 0, Math.PI * 2, true); o.holes.push(rim);
    const flat = new T.ExtrudeGeometry(o, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 20 });
    const bowl = new T.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2); bowl.rotateX(-Math.PI / 2); bowl.scale(0.112, 0.2, 0.05); bowl.translate(0, 0.385, 0.02);
    // Seen from above, a bowl shows its inside: turn the faces in.
    const f = bowl.index!.array as Uint16Array; for (let i = 0; i < f.length; i += 3) { const t = f[i]; f[i] = f[i + 2]; f[i + 2] = t; } const nn = bowl.attributes.normal.array as Float32Array; for (let i = 0; i < nn.length; i++) nn[i] = -nn[i];
    const a = flat, b = bowl.toNonIndexed(), join = (name: 'position' | 'normal') => { const x = a.attributes[name].array, y = b.attributes[name].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); return new T.BufferAttribute(z, 3); };
    g = new T.BufferGeometry(); g.setAttribute('position', join('position')); g.setAttribute('normal', join('normal')); flat.dispose(); bowl.dispose(); b.dispose();
  } else g = new T.ExtrudeGeometry(o, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.006, bevelSegments: 3, curveSegments: 14 });
  if (kind !== 'knife') { const v = g.attributes.position; for (let i = 0; i < v.count; i++) { const y = v.getY(i); v.setZ(i, v.getZ(i) + 0.05 * Math.exp(-((y - 0.14) ** 2) / 0.03) + (kind === 'fork' && y > 0.3 ? 0.35 * (y - 0.3) ** 2 : 0)); } if (kind === 'fork') g.computeVertexNormals(); }
  g.rotateX(-Math.PI / 2); return g;
}

export function billWorld(stage: Stage): World {
  const { scene, kit, api } = stage, F = -4.2, TOP = -1.35, R = 4.35;
  scene.background = new T.Color('#1a2c2a'); scene.fog = new T.Fog('#20332f', 22, 48);
  stage.light('#ffd9b0', 0.7, [-6, 9, 5], '#ffe2c0', '#5a3a26', 0.95, 12); stage.aim(new T.Vector3(0, -0.55, -0.1), [0, 0.72, 1], 13.9);
  const metal = (c: string, rough: number) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: 4 })), brass = metal('#e0ab57', 0.25), silver = metal('#dfe3e8', 0.2), glass = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.24, roughness: 0.03, clearcoat: 1, envMapIntensity: 6 })), water = kit.keep(new T.MeshPhysicalMaterial({ color: '#cfe6ea', transparent: true, opacity: 0.4, roughness: 0.05 })), china = kit.mat('#f7f3ea', { rough: 0.25, coat: 0.9 }), linen = kit.mat('#ece5d6', { rough: 0.95, coat: 0, sheen: '#ffffff' }), velvet = kit.mat('#c26a45', { rough: 0.9, coat: 0, sheen: '#ffc7a0' }), wood = kit.mat('#4a2c1c', { rough: 0.45, coat: 0.5 });
  const room = new T.Group();
  for (let i = -16; i < 16; i++) for (let k = -10; k < 7; k++) room.add(mesh(kit.box(0.98, 0.05, 0.98, 0.01), kit.mat((i + k) % 2 ? '#7a4d33' : '#86573a', { rough: 0.5, coat: 0.3 }), i + 0.5, F, k));
  // The far side of the room: a panelled wall, a shelf of bottles against the light.
  room.add(mesh(kit.box(44, 10, 0.3, 0.02), kit.mat('#2f5d57', { rough: 0.85, coat: 0 }), 0, F + 5, -9.6)); for (let i = -9; i <= 9; i++) room.add(mesh(kit.box(0.09, 4, 0.12, 0.01), kit.mat('#274f4a', { rough: 0.8, coat: 0 }), i * 1.5, F + 2, -9.4));
  room.add(mesh(kit.box(14, 0.12, 0.7, 0.02), wood, 0, F + 4.7, -9.1), mesh(kit.box(14, 0.12, 0.7, 0.02), wood, 0, F + 6.3, -9.1));
  for (let k = 0; k < 2; k++) for (let i = 0; i < 17; i++) {
    const bx = (i - 8) * 0.78, y = F + 4.78 + k * 1.6, pick = Math.floor(kit.r() * 4);
    if (pick < 2) for (let n = 0; n < 2 + pick; n++) room.add(mesh(kit.cyl(0.21, 0.15, 0.24, 20), kit.mat(['#f1e8d8', '#c9784f', '#6f8f86'][(i + n) % 3], { rough: 0.35, coat: 0.7 }), bx, y + 0.12 + n * 0.2, -9.0));
    else if (pick === 2) { room.add(mesh(kit.cyl(0.2, 0.15, 0.3, 18), kit.mat('#b8694a', { rough: 0.9, coat: 0 }), bx, y + 0.15, -9)); for (let n = 0; n < 9; n++) { const a = n * 0.7, l = mesh(kit.sph, kit.mat(n % 2 ? '#4f8a5e' : '#3a7050', { rough: 0.7, coat: 0.2 }), bx + Math.cos(a) * 0.17, y + 0.5 + (n % 3) * 0.12, -9 + Math.sin(a) * 0.14, [0.07, 0.19, 0.04]); l.rotation.z = -Math.cos(a) * 0.7; room.add(l); } }
    else for (let n = 0; n < 4; n++) { const h = kit.rr(0.55, 0.78); room.add(mesh(kit.box(0.12, h, 0.4, 0.01), kit.mat(['#8a4a3a', '#d8b46a', '#3f6470', '#e6dcc8'][(i + n) % 4], { rough: 0.8, coat: 0 }), bx + (n - 1.5) * 0.14, y + h / 2, -9)); }
  }
  scene.add(kit.bake(room)); for (const y of [4.62, 6.22]) scene.add(mesh(kit.box(13.6, 0.04, 0.06, 0.01), glowing(kit, '#ffb566', 1.7), 0, F + y + 0.16, -9.35));
  for (const x of [-5, 0, 5]) lamp(stage, '#ffc080', 30, [x, F + 6.6, -6.8], 9);
  // The table and what is on it.
  const table = new T.Group(); table.add(mesh(kit.cyl(R, R, 0.12, 96), linen, 0, TOP - 0.06, 0), mesh(kit.cyl(R, R + 0.16, 1.5, 96), linen, 0, TOP - 0.85, 0), mesh(kit.cyl(1.3, 1.6, 1.2, 40), wood, 0, F + 0.6, 0)); scene.add(kit.bake(table));
  const forkShape = kit.keep(cutlery('fork')), knifeShape = kit.keep(cutlery('knife')), spoonShape = kit.keep(cutlery('spoon'));
  const people = (api.people().length > 1 ? api.people().map((p) => p.name) : ['Ana', 'Leo', 'Mia', 'Ken', 'Zoe']).slice(0, 6), N = people.length;
  people.forEach((name, i) => {
    const a = Math.PI / 2 + (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), seat = new T.Group();
    // Chairs only where they do not stand in front of the table.
    if (s < 0.6) { const ch = new T.Group(), back = mesh(kit.box(1.75, 1.75, 0.34, 0.16), velvet, 0, 0.75, 0.62); back.rotation.x = 0.1; ch.add(back, mesh(kit.box(1.7, 0.34, 1.4, 0.15), velvet, 0, -0.3, 0)); for (const lx of [-0.68, 0.68]) ch.add(mesh(kit.cyl(0.06, 0.045, 1.9, 10), wood, lx, -1.35, 0.5)); const b = kit.bake(ch); b.position.set(c * (R + 0.85), TOP - 0.45, s * (R + 0.85)); b.rotation.y = Math.atan2(c, s); scene.add(b); }
    seat.add(mesh(kit.cyl(0.72, 0.5, 0.07, 56), china, 0, 0.05, 0), mesh(kit.ring(0.66, 0.012), brass, 0, 0.095, 0), mesh(kit.cyl(0.44, 0.42, 0.02, 48), kit.mat('#efe9dc', { rough: 0.3 }), 0, 0.09, 0)); seat.children[1].rotation.x = Math.PI / 2;
    // A fork on its napkin, then the knife and the spoon, as a table is laid.
    const napkin = mesh(kit.box(0.44, 0.025, 1.2, 0.01), kit.mat('#8f3f36', { rough: 0.95, coat: 0 }), -1.06, 0.015, 0); seat.add(napkin, mesh(kit.box(0.4, 0.02, 1.16, 0.01), kit.mat('#a04a3f', { rough: 0.95, coat: 0 }), -1.05, 0.035, 0.01));
    for (const [what, x, y] of [[forkShape, -1.06, 0.07], [knifeShape, 0.94, 0.03], [spoonShape, 1.17, 0.03]] as const) { const m = new T.Mesh(what, silver); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true; seat.add(m); }
    const g = group(mesh(kit.cyl(0.25, 0.2, 0.72, 28), glass, 0, 0.38, 0), mesh(kit.cyl(0.215, 0.185, 0.46, 28), water, 0, 0.27, 0), mesh(kit.cyl(0.12, 0.12, 0.03, 20), kit.mat('#f2cf4a', { rough: 0.4 }), 0.03, 0.51, 0.02)); g.children.forEach((o) => { o.castShadow = false; }); g.position.set(1.12, 0, -0.95); seat.add(g);
    seat.position.set(c * (R - 0.98), TOP, s * (R - 0.98)); seat.rotation.y = Math.atan2(c, s); scene.add(seat);
    // The name card always faces us, clear of the plate.
    const w = Math.max(1.25, name.length * 0.33), card = group(mesh(kit.box(w, 0.6, 0.05, 0.015), kit.mat('#fffaf0', { rough: 0.8, coat: 0 }))), word = kit.words(name, w / 0.6, i ? '#2a2320' : '#8a1f2b'); word.scale.setScalar(w); word.position.z = 0.03; card.add(word, mesh(kit.box(w, 0.035, 0.07, 0.01), brass, 0, -0.29, 0.01));
    const cr = i ? 1.9 : 0.0; if (i) card.position.set(c * (R - cr), TOP + 0.32, s * (R - cr) + (s > 0 ? 0.1 : 0.05)); else card.position.set(0, TOP + 0.31, R - 0.42); card.rotation.x = -0.38; scene.add(card);
  });
  // Candles, and a low bowl of green.
  const flames: T.Mesh[] = [];
  for (const [x, z, h] of [[-0.62, -0.15, 0.95], [0.02, -0.5, 1.25], [0.62, -0.1, 0.75]]) { scene.add(mesh(kit.cyl(0.24, 0.3, 0.08, 28), brass, x, TOP + 0.04, z), mesh(kit.cyl(0.075, 0.08, h, 18), kit.mat('#fbf4e4', { rough: 0.5, glow: '#ffb566', glowBy: 0.16 }), x, TOP + 0.08 + h / 2, z)); const f = mesh(kit.sph, glowing(kit, '#ffcf7a', 3), x, TOP + 0.25 + h, z, [0.055, 0.13, 0.055]); f.castShadow = false; flames.push(f); scene.add(f); }
  const glim = lamp(stage, '#ffa552', 26, [0, TOP + 1.7, 0], 11);
  spot(stage, '#ffe6c8', 150, [0, 9.5, 1.2], [0, TOP, 0.2], 0.47, 0.85);
  // The lamp over the table.
  scene.add(mesh(kit.cap(0.02, 5, 6), brass, 0, 6.5, -1.6));
  // The bill, on its tray, in front of whoever has it.
  const bill = new T.Group(), tray = mesh(kit.cyl(0.98, 0.86, 0.07, 64), silver, 0, 0.05, 0), rim = mesh(kit.ring(0.97, 0.035), silver, 0, 0.09, 0); rim.rotation.x = Math.PI / 2;
  const page = mesh(kit.box(0.92, 0.012, 1.3, 0.004), kit.mat('#fffdf6', { rough: 0.9, coat: 0, glow: '#fff2d6', glowBy: 0.12 }), 0, 0.13, 0); page.rotation.y = 0.16; const ink = kit.mat('#4a4038', { rough: 1, coat: 0 });
  for (let i = 0; i < 6; i++) { const last = i === 5, l = mesh(kit.box(last ? 0.3 : 0.38 - (i % 3) * 0.06, 0.006, last ? 0.07 : 0.035, 0.002), last ? kit.mat('#b3283f', { rough: 1, coat: 0 }) : ink, -0.17, 0.009, -0.42 + i * 0.16), n = mesh(kit.box(0.14, 0.006, last ? 0.07 : 0.035, 0.002), last ? kit.mat('#b3283f', { rough: 1, coat: 0 }) : ink, 0.28, 0.009, -0.42 + i * 0.16); page.add(l, n); }
  bill.add(tray, rim, page, mesh(kit.cyl(0.1, 0.1, 0.03, 24), brass, 0.52, 0.12, 0.42), mesh(kit.cyl(0.1, 0.1, 0.03, 24), brass, 0.62, 0.12, 0.3)); bill.position.set(0, TOP + 0.62, R - 1.75); bill.rotation.x = 0.16; scene.add(bill); spot(stage, '#fff0d2', 60, [0, 5.5, 6.5], [0, TOP, R - 1.7], 0.15, 0.7, false);
  return {
    load: () => api.hits([{ id: 'pass', label: 'Pass', x: 0.5, y: 0.75, w: 0.3, h: 0.3 }]), change: () => {}, press: () => {},
    tick: (_d, n) => { if (api.calm) return; glim.intensity = 25 + Math.sin(n * 7) * 1.2 + Math.sin(n * 11.3); flames.forEach((f, i) => { f.scale.y = 0.13 + Math.sin(n * 9 + i * 2) * 0.012; }); bill.position.y = TOP + 0.62 + Math.sin(n * 2) * 0.05; },
  };
}
