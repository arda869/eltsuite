import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Kit, V3 } from './kit';
import type { Stage as OneStage } from './stage';
/** Any game's stage: the lights and the wet ground only need its scene and its parts. */
type Stage = Pick<OneStage, 'kit' | 'scene'>;

// What the grown-up worlds share: things that shine, lamps, metal, wet ground and real cutlery. Looks only.
export const glowing = (kit: Kit, c: string, by: number) => kit.mat(c, { rough: 1, coat: 0, glow: c, glowBy: by });
export const spot = (stage: Stage, c: string, power: number, from: V3, to: V3, angle: number, soft = 0.6, shadow = true) => {
  const s = new T.SpotLight(c, power, 60, angle, soft, 1.6); s.position.set(...from); s.target.position.set(...to); s.castShadow = shadow; s.shadow.mapSize.setScalar(stage.kit.fine ? 2048 : 1024); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.radius = 6;
  stage.scene.add(s, s.target); return s;
};
export const lamp = (stage: Stage, c: string, power: number, p: V3, far = 14) => { const l = new T.PointLight(c, power, far, 1.7); l.position.set(...p); stage.scene.add(l); return l; };
export const metal = (kit: Kit, c: string, rough: number) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: 4.5 }));
/** Wet ground that shows what stands on it. A light device has plain dark ground. */
export const wet = (stage: Stage, w: number, d: number, y: number, z: number, tint: string, cover: number) => {
  const { kit, scene } = stage, flat = () => kit.keep(new T.PlaneGeometry(w, d));
  if (kit.fine) { const m = kit.keep(new Reflector(flat(), { textureWidth: 1600, textureHeight: 1200, color: 0xb8b8b8, clipBias: 0.003 })); m.rotation.x = -Math.PI / 2; m.position.set(0, y, z); scene.add(m); }
  const over = new T.Mesh(flat(), kit.keep(new T.MeshStandardMaterial({ color: tint, roughness: 0.55, metalness: 0.1, transparent: kit.fine, opacity: kit.fine ? cover : 1 }))); over.rotation.x = -Math.PI / 2; over.position.set(0, y + 0.012, z); over.receiveShadow = true; scene.add(over);
};
/** One solid piece from its cross-sections, from one end to the other: how far it reaches to each side, how high its
 * middle is, how thick it is, and how much it is hollowed. Everything lies along y and is smooth all round. */
type Slice = { y: number; l: number; r: number; up: number; thick: number; hollow?: number };
function solid(slices: Slice[], round = 18): T.BufferGeometry {
  const at: number[] = [], faces: number[] = [];
  for (const { y, l, r, up, thick, hollow = 0 } of slices) for (let k = 0; k < round; k++) {
    const a = (k / round) * Math.PI * 2, c = Math.cos(a), u = Math.sign(c) * Math.abs(c) ** 0.8;
    at.push((r - l) / 2 + ((r + l) / 2) * u, up + thick * Math.sin(a) - hollow * (1 - u * u), -y);
  }
  for (let i = 0; i + 1 < slices.length; i++) for (let k = 0; k < round; k++) { const a = i * round + k, b = i * round + ((k + 1) % round), c = a + round, d = b + round; faces.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(faces); g.computeVertexNormals(); return g;
}
const between = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** A real fork, knife or spoon, lying flat with its handle towards the person: 1.2 long. The handle widens to a round
 * end, the neck rises, and the head comes down again; a fork has four tines that curve up, and a spoon a hollow bowl. */
export function cutlery(kind: 'fork' | 'knife' | 'spoon'): T.BufferGeometry {
  const H = 0.6, even = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  // More slices at the round end of the handle, and at the tip.
  const rows = (from: number, to: number, n: number) => (from === -H ? [...Array.from({ length: 8 }, (_, i) => -H + 0.055 * (i / 8) ** 2), ...even(-H + 0.055, to - 0.05, n), ...Array.from({ length: 8 }, (_, i) => to - 0.05 * (1 - (i + 1) / 8) ** 2)] : even(from, to, n));
  const end = (y: number) => Math.sqrt(Math.max(0.0004, 1 - (1 - Math.min(1, (y + H) / 0.055)) ** 2)), handle = (y: number) => (0.023 + 0.033 * between(-0.02, -0.5, y)) * end(y), neck = (y: number) => 0.02 + 0.042 * Math.exp(-((y - 0.13) ** 2) / 0.022);
  if (kind === 'knife') return solid(rows(-H, 0.7, 72).map((y) => {
    const blade = between(0.02, 0.09, y), tip = Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (y - 0.46) / 0.24) ** 2.4)), w = handle(y);
    return { y, l: w + (0.074 * tip - w) * blade, r: w + (0.034 * (y > 0.62 ? Math.max(0.02, (0.7 - y) / 0.08) ** 0.5 : 1) - w) * blade, up: 0.02, thick: 0.014 - 0.007 * blade };
  }));
  if (kind === 'spoon') return solid(rows(-H, 0.62, 84).map((y) => {
    const q = Math.min(1, Math.max(0, (y - 0.17) / 0.45)), bowl = 0.13 * Math.sqrt(Math.max(0, 1 - ((q - 0.56) / (q < 0.56 ? 0.58 : 0.44)) ** 2)), w = y < 0.4 ? Math.hypot(handle(y) * (1 - between(0.2, 0.36, y)), bowl) : Math.max(0.002, bowl);
    // The bottom of the bowl rests on the table, and its rim stands clear of it.
    return { y, l: w, r: w, up: neck(y) + 0.05 * between(0.16, 0.34, y), thick: 0.012 - 0.005 * between(0.15, 0.3, y), hollow: 0.055 * Math.sin(Math.PI * q) ** 0.9 };
  }), 26);
  const lift = (y: number) => neck(y) + (y > 0.3 ? 0.62 * (y - 0.3) ** 2 : 0), parts = [solid(rows(-H, 0.355, 70).map((y) => {
    const w = handle(y) + (0.1 - 0.023) * between(0.09, 0.27, y); return { y, l: w, r: w, up: lift(y), thick: (0.012 - 0.003 * between(0.1, 0.3, y)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (y - 0.335) / 0.02) ** 2)), hollow: 0.012 * between(0.12, 0.28, y) };
  }), 26)];
  for (const x of [-0.0825, -0.0275, 0.0275, 0.0825]) parts.push(solid(rows(0.32, 0.625, 26).map((y) => { const w = 0.0168 * (1 - 0.42 * between(0.42, 0.625, y)) * Math.sqrt(Math.max(0.01, 1 - Math.max(0, (y - 0.6) / 0.026) ** 2)); return { y, l: w - x, r: w + x, up: lift(y) - 0.012 * (1 - (x / 0.1) ** 2) * (1 - between(0.33, 0.5, y)), thick: 0.0085 }; }), 12));
  return mergeGeometries(parts)!;
}
