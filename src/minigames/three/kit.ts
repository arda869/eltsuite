import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import type { Dresser } from '../dressDraw';
import { HANDS } from '../hands';

// The parts every minigame world is made of: clouds, islands, trees, our own creatures, letter blocks and signs.
// Nothing here is loaded until a game starts (engine.ts). What the kit makes, the kit gives back.

export type V3 = [number, number, number];
type Look = { rough?: number; coat?: number; sheen?: string; flat?: boolean; glow?: string; glowBy?: number; opacity?: number; double?: boolean };

export class Kit {
  private seed = 7;
  private mats = new Map<string, T.MeshStandardMaterial>();
  private made = new Set<{ dispose: () => void }>();
  private raisedOnes = new Map<string, T.BufferGeometry>();
  private block?: T.BufferGeometry;
  private edge?: T.BufferGeometry;
  readonly sph = this.keep(new T.SphereGeometry(1, 28, 20));
  /** The same ball with fewer sides, for small and far things. */
  readonly ball = this.keep(new T.SphereGeometry(1, 16, 12));
  /** Draws words that have formatting or a picture, in a game that has some. */
  dress?: Dresser | null;
  constructor(readonly font: Font, readonly fine: boolean, readonly look: 'young' | 'adult' = 'young') {}
  /** Give this back when the game closes. */
  keep<O extends { dispose: () => void }>(o: O): O { this.made.add(o); return o; }
  private drop(o: { dispose: () => void } | null) { if (o) { this.made.delete(o); o.dispose(); } }
  dispose() { this.made.forEach((o) => o.dispose()); this.mats.forEach((m) => m.dispose()); this.made.clear(); this.mats.clear(); }

  r = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  rr = (a: number, b: number) => a + this.r() * (b - a);

  mat(c: string, { rough = 0.62, coat = 0.25, sheen, flat = false, glow, glowBy = 0, opacity = 1, double = false }: Look = {}): T.MeshStandardMaterial {
    const k = [c, rough, coat, sheen, flat, glow, glowBy, opacity, double].join('|'), had = this.mats.get(k);
    if (had) return had;
    const base = { color: c, roughness: rough, flatShading: flat, ...(glow ? { emissive: glow, emissiveIntensity: glowBy } : {}), ...(opacity < 1 ? { transparent: true, opacity } : {}), ...(double ? { side: T.DoubleSide } : {}) };
    // The softer light on plush and polished things is only for devices that can afford it.
    const m = this.fine && (coat || sheen) ? new T.MeshPhysicalMaterial({ ...base, clearcoat: coat, clearcoatRoughness: coat > 0.5 ? 0.18 : 0.5, ...(sheen ? { sheen: 1, sheenColor: new T.Color(sheen), sheenRoughness: 0.45 } : {}) }) : new T.MeshStandardMaterial(base);
    this.mats.set(k, m);
    return m;
  }
  toy = (c: string, o: Look = {}) => this.mat(c, { rough: 0.32, coat: 0.9, ...o });
  // A box has 12 × (2n + 1)² triangles, n pieces to a corner. A thin edge looks as round with one or two as with four, and a
  // floor of planks is then a hundred thousand triangles, not two million: a phone draws every one of them for every picture.
  box = (w: number, h: number, d: number, r = 0.1) => this.keep(new RoundedBoxGeometry(w, h, d, r <= 0.03 ? 1 : r <= 0.08 ? 2 : 4, r));
  cyl = (a: number, b: number, h: number, n = 24) => this.keep(new T.CylinderGeometry(a, b, h, n));
  cone = (r: number, h: number, n = 24) => this.keep(new T.ConeGeometry(r, h, n));
  cap = (r: number, l: number, n = 20) => this.keep(new T.CapsuleGeometry(r, l, 8, n));
  ring = (r: number, t: number, arc = Math.PI * 2) => this.keep(new T.TorusGeometry(r, t, 14, 40, arc));

  /** Many still things drawn as few: every mesh in the group with the same material becomes one. */
  bake(g: T.Object3D): T.Group {
    g.updateMatrixWorld(true);
    const by = new Map<T.Material, { geo: T.BufferGeometry[]; cast: boolean; take: boolean }>(), back = g.matrixWorld.clone().invert();
    g.traverse((o) => {
      if (!(o instanceof T.Mesh) || Array.isArray(o.material)) return;
      const geo: T.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
      geo.applyMatrix4(back.clone().multiply(o.matrixWorld));
      const e = by.get(o.material) ?? { geo: [], cast: false, take: false };
      e.geo.push(geo); e.cast ||= o.castShadow; e.take ||= o.receiveShadow; by.set(o.material, e);
    });
    const out = new T.Group();
    out.position.copy(g.position); out.quaternion.copy(g.quaternion); out.scale.copy(g.scale);
    by.forEach((e, m) => { const all = mergeGeometries(e.geo); e.geo.forEach((x) => x.dispose()); if (!all) return; const o = new T.Mesh(this.keep(all), m); o.castShadow = e.cast; o.receiveShadow = e.take; out.add(o); });
    return out;
  }

  sky(top: string, mid: string, low: string, sun: { dir: V3; color: string; power: number }) {
    const m = this.keep(new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new T.Color(top) }, b: { value: new T.Color(mid) }, c: { value: new T.Color(low) }, s: { value: new T.Vector3(...sun.dir).normalize() }, k: { value: new T.Color(sun.color) }, p: { value: sun.power } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 d;uniform vec3 a,b,c,s,k;uniform float p;void main(){vec3 n=normalize(d);float h=n.y;vec3 o=h>0.?mix(b,a,smoothstep(0.,.55,h)):mix(b,c,smoothstep(0.,-.35,h));float q=max(dot(n,s),0.);o+=k*(pow(q,350.)*p*2.+pow(q,24.)*.35*p+pow(q,5.)*.16*p);gl_FragColor=vec4(o,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    return new T.Mesh(this.keep(new T.SphereGeometry(180, 32, 20)), m);
  }
  cloudMat = (c = '#ffffff', glow = 0.1) => this.mat(c, { rough: 1, coat: 0, glow: c, glowBy: glow });
  cloud(m: T.Material, w = 3, n = 9) {
    const g = new T.Group();
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * 2 - 1, s = (1 - t * t * 0.75) * w * 0.34 * this.rr(0.8, 1.15);
      const o = mesh(this.sph, m, t * w, s * 0.55 + this.rr(-0.05, 0.1), this.rr(-0.4, 0.4) * w * 0.4, [s * 1.15, s, s]);
      o.receiveShadow = o.castShadow = false; g.add(o);
    }
    return this.bake(g);
  }
  /** Ground with grass on top and rock below. */
  island(r: number, h: number, grass = '#79c94f', rock = '#b98261') {
    const top = new T.SphereGeometry(1, 56, 28), p = top.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), n = 1 + 0.05 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 9); p.setXYZ(i, v.x * r * n, v.y > 0 ? Math.pow(v.y, 0.8) * r * 0.22 : v.y * r * 0.13, v.z * r * n); }
    top.computeVertexNormals();
    const rk = new T.CylinderGeometry(r * 0.93, r * 0.12, h, 24, 8), q = rk.attributes.position;
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const a = Math.atan2(v.z, v.x), t = (h / 2 - v.y) / h, n = 1 + 0.16 * Math.sin(a * 6 + t * 5) * (0.4 + t) + 0.1 * Math.sin(a * 13 + t * 9), k = 1 + 0.25 * Math.sin(t * 3.1); q.setXYZ(i, v.x * n * k, v.y, v.z * n * k); }
    const flat = rk.toNonIndexed(); flat.computeVertexNormals(); rk.dispose();
    return group(mesh(this.keep(top), this.mat(grass, { sheen: '#e9ffb0', rough: 0.85, coat: 0 })), mesh(this.keep(flat), this.mat(rock, { flat: true, rough: 0.9, coat: 0 }), 0, -h / 2, 0));
  }
  tree(c = '#4fae5a', s = 1) {
    const m = this.mat(c, { rough: 0.8, coat: 0, sheen: '#eaffc4' });
    const g = group(mesh(this.cyl(0.09, 0.15, 0.9, 12), this.mat('#94623f'), 0, 0.45, 0), mesh(this.sph, m, 0, 1.25, 0, [0.62, 0.58, 0.62]), mesh(this.sph, m, 0.34, 1.02, 0.16, 0.4), mesh(this.sph, m, -0.36, 1.06, 0.1, 0.42), mesh(this.sph, m, 0.05, 1.65, -0.05, 0.4));
    g.scale.setScalar(s); return g;
  }
  pine(c = '#2f8f6a', s = 1) {
    const m = this.mat(c, { rough: 0.8 }), g = group(mesh(this.cyl(0.08, 0.12, 0.5, 10), this.mat('#7c5138'), 0, 0.25, 0));
    for (const [r, h, y] of [[0.62, 0.75, 0.75], [0.48, 0.65, 1.15], [0.33, 0.55, 1.52]]) g.add(mesh(this.cone(r, h, 20), m, 0, y, 0));
    g.scale.setScalar(s); return g;
  }
  flower(c: string, s = 1) {
    const g = group(mesh(this.cyl(0.018, 0.024, 0.34, 6), this.mat('#4c9a43'), 0, 0.17, 0)), m = this.mat(c, { rough: 0.6 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; g.add(mesh(this.ball, m, Math.cos(a) * 0.085, 0.36, Math.sin(a) * 0.085, [0.06, 0.03, 0.06])); }
    g.add(mesh(this.ball, this.mat('#ffcf4a'), 0, 0.375, 0, [0.05, 0.04, 0.05]));
    g.scale.setScalar(s); g.rotation.x = 0.35; return g;
  }
  grass(n: number, place: () => V3, c = '#63b843') {
    const g = this.cone(0.035, 0.26, 4); g.translate(0, 0.12, 0);
    const m = this.keep(new T.InstancedMesh(g, this.mat(c, { rough: 0.9, coat: 0 }), n)), o = new T.Object3D(), k = new T.Color();
    for (let i = 0; i < n; i++) {
      o.position.set(...place()); o.rotation.set(this.rr(-0.35, 0.35), this.rr(0, 6), this.rr(-0.35, 0.35)); o.scale.setScalar(this.rr(0.6, 1.3)); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.setScalar(this.rr(0.55, 1)));
    }
    m.receiveShadow = true; return m;
  }
  star(size = 0.33, c = '#ffd23e', glowBy = 0.7) {
    const s = new T.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, r = i % 2 ? size * 0.46 : size; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const g = this.keep(new T.ExtrudeGeometry(s, { depth: size * 0.3, bevelSize: size * 0.1, bevelThickness: size * 0.1, bevelSegments: 3 })); g.translate(0, 0, -size * 0.15);
    return mesh(g, this.toy(c, { glow: '#ffb000', glowBy }));
  }

  /** One of our own small creatures: a soft bean with big eyes, and ears that tell them apart. About 1.4 high. */
  pal({ body = '#ff8a5c', belly = '#ffe3cc', ears = 'cat', scarf, mood = 'happy', glow, feet = true }: PalLook = {}): Pal {
    const b = this.mat(body, { rough: 0.55, sheen: '#ffffff', coat: 0.15, ...(glow ? { glow: body, glowBy: glow } : {}) });
    const still = new T.Group(), black = this.toy('#1d1a22', { rough: 0.08 }), white = this.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.8 });
    still.add(mesh(this.cap(0.42, 0.36, 32), b, 0, 0.62, 0, [1, 1, 0.92]), mesh(this.sph, this.mat(belly, { rough: 0.7 }), 0, 0.47, 0.17, [0.3, 0.34, 0.25]));
    const eyeParts = new T.Group(), arms: T.Mesh[] = [];
    for (const s of [-1, 1]) {
      const e = group(mesh(this.sph, black, 0, 0, 0, [0.088, mood === 'grump' ? 0.08 : 0.112, 0.05]), mesh(this.ball, white, 0.028, 0.042, 0.043, 0.03), mesh(this.ball, white, -0.026, -0.034, 0.044, 0.014));
      e.traverse((c) => { c.castShadow = false; }); e.position.set(s * 0.165, 0, 0); e.rotation.y = s * 0.3; eyeParts.add(e);
      if (mood === 'grump') { const w = mesh(this.box(0.2, 0.045, 0.05, 0.02), black, s * 0.16, 0.985, 0.37); w.rotation.z = s * 0.42; still.add(w); }
      else { const blush = mesh(this.ball, this.mat('#ff7d86', { opacity: 0.6 }), s * 0.28, 0.7, 0.3, [0.075, 0.045, 0.03]); blush.castShadow = false; still.add(blush); }
      if (ears === 'cat') { const o = mesh(this.cone(0.16, 0.3), b, s * 0.25, 1.24, 0), i = mesh(this.cone(0.09, 0.2), this.mat('#ffb5a8'), s * 0.245, 1.23, 0.07); o.rotation.z = i.rotation.z = -s * 0.28; still.add(o, i); }
      if (ears === 'bunny') { const o = mesh(this.cap(0.1, 0.42), b, s * 0.17, 1.5, -0.02), i = mesh(this.cap(0.05, 0.34, 12), this.mat('#ffb9b4'), s * 0.17, 1.5, 0.06); o.rotation.z = i.rotation.z = -s * (s > 0 ? 0.5 : 0.12); still.add(o, i); }
      // Ears that hang down its sides, for places with something close above.
      if (ears === 'lop') { const o = mesh(this.cap(0.1, 0.36), b, s * 0.44, 1, 0.08), i = mesh(this.cap(0.05, 0.28, 12), this.mat('#ffb9b4'), s * 0.455, 0.99, 0.15); o.rotation.z = i.rotation.z = s * 0.42; still.add(o, i); }
      if (ears === 'bear') still.add(mesh(this.sph, b, s * 0.3, 1.17, 0, 0.15), mesh(this.sph, this.mat(belly), s * 0.3, 1.17, 0.09, [0.085, 0.085, 0.07]));
      if (ears === 'horn') { const o = mesh(this.cone(0.08, 0.24, 16), this.toy('#ffd9a0'), s * 0.24, 1.2, 0.02); o.rotation.z = -s * 0.45; still.add(o); }
      arms.push(mesh(this.cap(0.085, 0.2, 14), b));
      if (feet) still.add(mesh(this.sph, b, s * 0.19, 0.1, 0.1, [0.16, 0.1, 0.21]));
    }
    const smile = mood === 'grump' ? mesh(this.ring(0.055, 0.014, Math.PI), black, 0, 0.69, 0.395) : mesh(this.keep(new T.SphereGeometry(0.07, 20, 12, 0, 6.3, 1.57, 1.57)), this.mat('#8b2f3c', { double: true }), 0, 0.765, 0.365, [1, 0.9, 0.45]);
    smile.castShadow = false; still.add(smile, mesh(this.ball, black, 0, 0.8, 0.4, [0.034, 0.024, 0.02]));
    if (scarf) { const m = this.mat(scarf, { rough: 0.85, coat: 0 }), s = mesh(this.ring(0.375, 0.075), m, 0, 0.585, 0.01, [1, 0.93, 1]), t = mesh(this.box(0.13, 0.3, 0.07, 0.03), m, 0.2, 0.43, 0.4); s.rotation.x = Math.PI / 2; t.rotation.z = 0.2; still.add(s, t); }
    const eyes = this.bake(eyeParts); eyes.position.set(0, 0.84, 0.355);
    const g = group(this.bake(still), eyes, ...arms) as Pal;
    g.arms = (how) => arms.forEach((arm, i) => {
      arm.visible = how !== 'hide';
      const s = i ? 1 : -1, up = how === 'up' || (how === 'cheer' && s > 0);
      arm.position.set(s * (up ? 0.52 : how === 'hold' ? 0.36 : 0.44), up ? 0.86 : how === 'hold' ? 0.52 : 0.62, up ? 0.04 : how === 'hold' ? 0.34 : 0.08);
      if (how === 'hold') arm.rotation.set(-1.2, 0, s * -0.2); else arm.rotation.set(0, 0, s * (up ? 2.4 : 0.55));
    });
    g.look = (x, y) => { eyes.position.x = x * 0.03; eyes.position.y = 0.84 + y * 0.03; };
    g.blink = (open) => { eyes.scale.y = open; };
    g.arms('down');
    return g;
  }

  /** A letter in our own typeface with some depth, or null when the typeface has no such letter. */
  private raised(l: string, size: number, depth: number) {
    const had = this.raisedOnes.get(l);
    if (had) return had;
    if (!(this.font.data.glyphs as Record<string, unknown>)[l]) return null;
    const g = this.keep(new TextGeometry(l, { font: this.font, size, depth, curveSegments: 6, bevelEnabled: true, bevelThickness: size * 0.03, bevelSize: size * 0.012, bevelSegments: 2 }));
    g.computeBoundingBox(); const b = g.boundingBox!; g.translate(-(b.max.x + b.min.x) / 2, 0, 0); g.computeBoundingBox();
    this.raisedOnes.set(l, g);
    return g;
  }
  /** A toy block with a letter on its face, 1.12 wide. */
  letterBlock(l: string, c: string) {
    if (this.look === 'adult') {
      // Enamel with a brass edge, and the letter in the quiet type of this look.
      const o = group(mesh((this.block ??= this.box(1.12, 1.12, 1, 0.07)), this.mat(c, { rough: 0.35, coat: 0.8 }))), t = this.words(l, 1, '#fff6e2'), brass = this.mat('#d2a052', { rough: 0.3, coat: 1 });
      this.edge ??= this.box(1, 0.035, 0.03, 0.01);
      for (const k of [-1, 1]) { const side = mesh(this.edge, brass, k * 0.48, 0, 0.5); side.rotation.z = Math.PI / 2; o.add(mesh(this.edge, brass, 0, k * 0.48, 0.5), side); }
      t.scale.setScalar(1.02); t.position.z = 0.512; o.add(t); return o;
    }
    const s = 1.12, g = group(mesh((this.block ??= this.box(s, s, s, 0.2)), this.toy(c))), geo = this.raised(l, s * 0.7, 0.07);
    if (geo) {
      const b = geo.boundingBox!, w = b.max.x - b.min.x, h = b.max.y - b.min.y, k = Math.min(1, (s * 0.8) / w, (s * 0.8) / h);
      const t = new T.Mesh(geo, [this.toy('#ffffff', { glow: '#ffffff', glowBy: 0.2 }), this.mat('#' + new T.Color(c).multiplyScalar(0.55).getHexString())]);
      t.position.set(0, (-(b.max.y + b.min.y) / 2) * k, s / 2 - 0.015); t.scale.set(k, k, 1); g.add(t);
    } else { const t = this.words(l, 1, '#ffffff'); t.scale.setScalar(s * 0.86); t.position.z = s / 2 + 0.012; g.add(t); }
    return g;
  }
  /** Words painted flat, always readable: as large as fits, on two lines when that is larger. One unit wide. */
  words(text: string, aspect: number, ink: string): Words {
    const m = this.keep(new T.MeshBasicMaterial({ transparent: true, fog: false, toneMapped: false, depthWrite: false })), o = new T.Mesh(this.keep(new T.PlaneGeometry(1, 1 / aspect)), m), g = group(o) as Words;
    g.set = (s, i = ink, pic, most) => {
      // Words with formatting or a picture are drawn by the one place that knows how. Another ink than the sign's own is a sign out of the game.
      const board = aspect > 1.5, d = this.dress, dressed = s && d && ((x: CanvasRenderingContext2D, w: number, h: number) => d.draw(x, s, w / 2, h / 2, w * (board ? 0.88 : 0.93), h * (board ? 0.82 : 0.86), { hand: HANDS[this.look], ink: i, flat: i !== ink, lines: aspect < 2.4 ? 3 : 2 }, pic));
      this.drop(m.map); m.map = this.keep((dressed && drawn(aspect, dressed)) || paint(s, aspect, i, this.look === 'adult' ? ADULT : YOUNG, most)); m.needsUpdate = true;
    };
    g.set(text);
    return g;
  }
  /** The largest letters that fit every one of these on a face of this shape: words that stand together are written in one size. */
  oneSize(all: string[], aspect: number) { const x = document.createElement('canvas').getContext('2d')!; return Math.min(...all.filter(Boolean).map((s) => fitted(x, s, aspect, this.look === 'adult' ? ADULT : YOUNG).size)); }
  /** A board with a word on it, facing the front. */
  sign({ w = 1.95, h = 0.66, wood = '#f3c98b', edge = '#b87a45', ink = '#4a2c1a' } = {}): Sign {
    const face = this.words('', w / h, ink), g = group(mesh(this.box(w + 0.12, h + 0.12, 0.12, 0.05), this.mat(edge)), mesh(this.box(w, h, 0.16, 0.07), this.mat(wood, { rough: 0.75 }), 0, 0, 0.02), face) as Sign;
    face.scale.setScalar(w); face.position.z = 0.112; face.renderOrder = 2;
    g.say = (s, i, most) => face.set(s, i, undefined, most); g.size = [w, h];
    return g;
  }
  confetti(n = 34, colours = this.look === 'adult' ? GOLD : COLOURS): Burst {
    const geo = this.box(0.12, 0.12, 0.05, 0.02), g = new T.Group() as Burst, v: V3[] = [];
    for (let i = 0; i < n; i++) { const o = mesh(geo, this.toy(colours[i % colours.length])); o.castShadow = false; o.visible = false; g.add(o); v.push([this.rr(-3, 3), this.rr(3, 7), this.rr(-0.5, 3)]); }
    let q = 9;
    g.at = (x, y, z, size = 1) => { g.position.set(x, y, z); g.scale.setScalar(size); q = 0; };
    g.tick = (dt) => { if (q > 1.6) return; q += dt; g.children.forEach((o, i) => { o.visible = q < 1.5; const [a, b, c] = v[i]; o.position.set(a * q, b * q - 5.5 * q * q, c * q * 0.6); o.rotation.set(q * 7 + a, q * 5, b); }); };
    return g;
  }
}
export type PalLook = { body?: string; belly?: string; ears?: 'cat' | 'bunny' | 'lop' | 'bear' | 'horn'; scarf?: string; mood?: 'happy' | 'grump'; glow?: number; /** Without them it can be given legs of its own. */ feet?: boolean };
export type Pal = T.Group & { arms: (how: 'down' | 'up' | 'cheer' | 'hold' | 'hide') => void; look: (x: number, y: number) => void; blink: (open: number) => void };
export type Words = T.Group & { set: (text: string, ink?: string, /** Its picture, where the game says when it is seen. */ pic?: HTMLImageElement | null, /** No larger than this (oneSize). */ most?: number) => void };
export type Sign = T.Group & { say: (text: string, ink?: string, most?: number) => void; size: [number, number] };
export type Burst = T.Group & { at: (x: number, y: number, z: number, size?: number) => void; tick: (dt: number) => void };
const GOLD = ['#f0c27c', '#fff1d6', '#d98f63', '#c9ccd4', '#e0ab57'];
export const COLOURS = ['#ff5f6d', '#ffa62b', '#35c26b', '#2f9bff', '#a066ff', '#ff6fb5', '#16c2c2'];

export function mesh(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, s?: number | V3) {
  const o = new T.Mesh(g, m); o.position.set(x, y, z);
  if (Array.isArray(s)) o.scale.set(...s); else if (s) o.scale.setScalar(s);
  o.castShadow = o.receiveShadow = true; return o;
}
export function group(...c: T.Object3D[]) { const g = new T.Group(); if (c.length) g.add(...c); return g; }
export const at = <O extends T.Object3D>(o: O, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
export const ease = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How high the top of an island is, this far from its middle. */
export const onIsland = (d: number, r: number) => Math.sqrt(Math.max(0, 1 - (d / r) ** 2)) ** 0.8 * r * 0.22;

const YOUNG = (n: number) => `${n}px "Lilita One", Karla, sans-serif`, ADULT = (n: number) => `700 ${n}px Karla, sans-serif`;
/** What this draws, 1024 wide, or nothing when it drew nothing. */
function drawn(aspect: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => boolean) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 / aspect); if (!draw(c.getContext('2d')!, c.width, c.height)) return null;
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** A word on a face `aspect` times as wide as it is high: its lines, and how large they can be. */
function fitted(x: CanvasRenderingContext2D, text: string, aspect: number, font: (n: number) => string) {
  const w = 768, h = Math.round(w / aspect), parts = text.split(' ');
  // On a board, room at the sides and for the tails of g, p and y.
  const board = aspect > 1.5;
  const fit = (lines: string[]) => { x.font = font(100); const wide = Math.max(1, ...lines.map((l) => x.measureText(l).width)); return Math.min(((w * (board ? 0.85 : 0.93)) / wide) * 100, (h * (board ? 0.72 : 0.78)) / lines.length); };
  let best = [text], size = fit(best);
  // Of the breaks that are written nearly as large as each other, the most even one: “waiting for / a late bus”.
  const broken = (all: string[][]) => { let most: string[] = [], good = 0; for (const l of all) { const n = l.map((q) => q.length), v = fit(l) - (Math.max(...n) - Math.min(...n)) * 0.4; if (v > good) { most = l; good = v; } } return most; };
  const cut = (...at: number[]) => [0, ...at].map((a, i) => parts.slice(a, at[i]).join(' '));
  const wider = (lines: string[]) => { const s = lines.length ? fit(lines) : 0; if (s > size * 1.12) { best = lines; size = s; } };
  if (parts.length < 24) wider(broken(parts.slice(1).map((_, i) => cut(i + 1))));
  // Three lines only where the face is not much wider than it is high.
  if (aspect < 2.8 && parts.length > 2 && parts.length < 16) wider(broken(parts.slice(2).flatMap((_, k) => parts.slice(1, k + 2).map((_, i) => cut(i + 1, k + 2)))));
  return { best, size, w, h, board };
}
function paint(text: string, aspect: number, ink: string, font: (n: number) => string, most = Infinity) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, f = fitted(x, text, aspect, font), { best, w, h, board } = f, size = Math.min(f.size, most); c.width = w; c.height = h;
  x.font = font(size); x.fillStyle = ink; x.textAlign = 'center';
  // A word with a tail (cup, big) sits a little higher, so that the tail keeps clear of the edge below it.
  const tail = /[gjpqyQ,;]/.test(best[best.length - 1]) ? 0.075 : 0;
  best.forEach((l, i) => x.fillText(l, w / 2, h / 2 + size * (board ? 0.3 : 0.34 - tail) + (i - (best.length - 1) / 2) * size * 1.05));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
