import * as T from 'three';
import { mesh, type Kit, type V3 } from './kit';
import type { Stage } from './stage';

// Parts the grown-up worlds of Balloon pop, Fruit catch and Speed sort share: painted surfaces, hills far off, mist,
// leaves and wicker.

/** A picture drawn here, for the face of a thing. */
export function painted(kit: Kit, w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = kit.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
/** A painted surface. */
export const faced = (kit: Kit, map: T.Texture, rough = 0.8, more: T.MeshStandardMaterialParameters = {}) => kit.keep(new T.MeshStandardMaterial({ map, roughness: rough, ...more }));
export const steel = (kit: Kit, c: string, rough: number) => kit.keep(new T.MeshStandardMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: 4 }));

/** A line of hills, darker along the top and lost in mist below. pines: how high the trees along it are. */
export function hills(kit: Kit, { y, z, wide, high, top, low, deep = 8, pines = 0 }: { y: number; z: number; wide: number; high: number; top: string; low: string; deep?: number; pines?: number }) {
  const a = kit.rr(0, 6), b = kit.rr(0, 6), c = kit.rr(0, 6), n = pines ? Math.min(1400, Math.ceil((wide * 2) / (pines * 0.13))) : 160, p: number[] = [], dye: number[] = [], at: number[] = [], A = new T.Color(top), B = new T.Color(low), M = A.clone().lerp(B, 0.6);
  let tree = 0, tall = 0, half = 1;
  for (let i = 0; i <= n; i++) {
    const x = -wide + (i / n) * wide * 2, k = (x / wide) * 9;
    let h = y + high * (0.55 * Math.sin(k * 0.9 + a) + 0.3 * Math.sin(k * 2.3 + b) + 0.15 * Math.sin(k * 5.7 + c));
    const foot = h; if (pines) { if (i >= tree + half * 2) { tree = i; half = 1 + Math.floor(kit.r() * 2.4); tall = pines * kit.rr(0.55, 1.25); } h += tall * Math.max(0, 1 - Math.abs(i - tree - half) / half); }
    p.push(x, h, z, x, foot - deep * 0.35, z, x, foot - deep, z); for (const q of [A, M, B]) dye.push(q.r, q.g, q.b);
    if (i < n) { const o = i * 3; at.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
  }
  const g = kit.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(dye, 3)); g.setIndex(at);
  return new T.Mesh(g, kit.keep(new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })));
}

/** Soft patches of mist, or the light round a lamp (bright). */
export function haze(kit: Kit) {
  const soft = painted(kit, 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(255,255,255,${((1 - i / 10) ** 2.4).toFixed(3)})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  return (c: string, power: number, [x, y, z]: V3, w: number, h: number, bright = false) => {
    const s = new T.Sprite(kit.keep(new T.SpriteMaterial({ map: soft, color: c, opacity: power, transparent: true, depthWrite: false, fog: false, blending: bright ? T.AdditiveBlending : T.NormalBlending })));
    s.position.set(x, y, z); s.scale.set(w, h, 1); return s;
  };
}

/** One leaf, a little folded, its stalk at 0. */
export function leafShape(kit: Kit, long: number, wide: number) {
  const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(wide * 0.75, long * 0.4, 0, long); s.quadraticCurveTo(-wide * 0.75, long * 0.4, 0, 0);
  const g = kit.keep(new T.ShapeGeometry(s, 5)), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.5 - (p.getY(i) / long) ** 2 * long * 0.18);
  g.computeVertexNormals(); return g;
}
/** Leaves that fill these balls: each is where it is, and how large. */
export function leaves(kit: Kit, balls: [number, number, number, number][], n: number, colours: string[], long = 0.5) {
  const m = kit.keep(new T.InstancedMesh(leafShape(kit, long, long * 0.42), kit.mat('#ffffff', { rough: 0.6, coat: 0, double: true }), n)), o = new T.Object3D(), k = new T.Color();
  for (let i = 0; i < n; i++) {
    const [x, y, z, r] = balls[i % balls.length], a = kit.rr(0, 6.283), u = kit.rr(-1, 1), q = Math.sqrt(1 - u * u), d = r * (0.45 + 0.55 * Math.sqrt(kit.r()));
    o.position.set(x + Math.cos(a) * q * d, y + u * d * 0.85, z + Math.sin(a) * q * d); o.rotation.set(kit.rr(-2.4, 0.4), kit.rr(0, 6.28), kit.rr(-0.8, 0.8)); o.scale.setScalar(kit.rr(0.65, 1.25)); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.set(colours[i % colours.length]).multiplyScalar((0.55 + 0.45 * (d / r)) * (0.8 + 0.2 * u)));
  }
  m.castShadow = kit.fine; m.receiveShadow = true; return m;
}

/** Marks that keep a surface from being all one colour. */
export function speckle(kit: Kit, x: CanvasRenderingContext2D, w: number, h: number, n: number, colours: string[], size: [number, number], power = 0.2) {
  for (let i = 0; i < n; i++) { x.globalAlpha = power * kit.r(); x.fillStyle = colours[i % colours.length]; const s = kit.rr(...size); x.beginPath(); x.ellipse(kit.r() * w, kit.r() * h, s, s * kit.rr(0.6, 1.2), 0, 0, 6.3); x.fill(); }
  x.globalAlpha = 1;
}
/** Planks, with their grain along x. */
export const planks = (kit: Kit, base: string, dark: string, rows: number) => painted(kit, 1024, 512, (x, w, h) => {
  const d = h / rows; x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) {
    x.globalAlpha = kit.rr(0, 0.35); x.fillStyle = dark; x.fillRect(0, r * d, w, d);
    x.strokeStyle = dark; for (let i = 0; i < 26; i++) { x.globalAlpha = kit.rr(0.08, 0.35); x.lineWidth = kit.rr(0.6, 2.2); const y = r * d + kit.r() * d, a = kit.rr(-3, 3); x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + a, w * 0.6, y - a, w, y); x.stroke(); }
    x.globalAlpha = 0.85; x.fillStyle = '#140c08'; x.fillRect(0, r * d - 1.5, w, 3);
  }
  x.globalAlpha = 1;
});

/** A woven basket, open at the top, its foot at 0. deep: from front to back, for its width. */
export function wicker(kit: Kit, { top, foot, high, deep = 1, rows = 11, c = '#b98549', dark = '#8a5a2c' }: { top: number; foot: number; high: number; deep?: number; rows?: number; c?: string; dark?: string }) {
  const g = new T.Group(), a = kit.mat(c, { rough: 0.75, coat: 0.1 }), b = kit.mat(dark, { rough: 0.8, coat: 0 }), n = 30, wide = (k: number) => foot + (top - foot) * Math.sin((k * Math.PI) / 2);
  const ring = (pts: T.Vector3[], along: number, r: number, m: T.Material) => mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), along, r, 6, true)), m);
  // The withies go in and out round the stakes.
  for (let r = 0; r < rows; r++) {
    const k = (r + 0.5) / rows, R = wide(k);
    g.add(ring(Array.from({ length: n * 2 }, (_, i) => { const u = (i / (n * 2)) * 6.2832, q = R + (((i >> 1) + r) % 2 ? 1 : -1) * 0.03 * top; return new T.Vector3(Math.cos(u) * q, k * high, Math.sin(u) * q); }), n * 4, (high / rows) * 0.56, r % 4 === 2 ? b : a));
  }
  g.add(mesh(kit.cyl(foot * 0.98, foot * 0.98, 0.05, 32), b, 0, 0.03, 0), mesh(kit.cyl(wide(0.8) * 0.94, foot * 0.94, high * 0.8, 36), kit.mat('#3a2413', { rough: 1, coat: 0 }), 0, high * 0.41, 0));
  // The rim is two withies wound round each other.
  for (const s of [0, 1]) g.add(ring(Array.from({ length: 72 }, (_, i) => { const u = (i / 72) * 6.2832, v = u * 18 + s * Math.PI, q = top * (1 + Math.cos(v) * 0.03); return new T.Vector3(Math.cos(u) * q, high + Math.sin(v) * 0.03 * top, Math.sin(u) * q); }), 288, 0.05 * top, s ? a : b));
  const out = kit.bake(g); out.scale.z = deep; return out;
}
/** Light from one side, without shadows. */
export const fill = (stage: Stage, c: string, power: number, from: V3) => { const d = new T.DirectionalLight(c, power); d.position.set(...from); stage.scene.add(d); return d; };
