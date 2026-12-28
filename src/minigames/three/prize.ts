import * as T from 'three';
import { turned } from './classic';
import { group, mesh, type Kit, type Words } from './kit';

// What Top prize (climb.ts) and Double or nothing (money.ts) are made of, in both drawn looks.

/** Brass and gold that stay bright where nothing but the dark is round them. */
export const shine = (kit: Kit, c: string, glow = 0.22) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.6, emissive: c, emissiveIntensity: glow }));
export const text = (kit: Kit, s: string, aspect: number, ink: string, w: number, x: number, y: number, z: number): Words => { const t = kit.words(s, aspect, ink); t.scale.setScalar(w); t.position.set(x, y, z); return t; };

/** A gold cup on its foot, about 1.7 high. */
export function cup(kit: Kit, gold: T.Material, dark: T.Material) {
  const g = group(mesh(turned(kit, [[0, 0], [0.42, 0], [0.42, 0.07], [0.3, 0.14], [0.1, 0.22], [0.075, 0.42], [0.14, 0.5], [0.09, 0.58], [0.2, 0.66], [0.44, 0.86], [0.54, 1.16], [0.56, 1.48], [0.6, 1.52], [0.56, 1.55], [0.5, 1.5], [0.46, 1.15], [0.3, 0.86], [0, 0.78]], 72), gold), mesh(kit.box(0.98, 0.26, 0.98, 0.05), dark, 0, -0.13, 0));
  for (const s of [-1, 1]) { const c = new T.CubicBezierCurve3(new T.Vector3(s * 0.52, 1.38, 0), new T.Vector3(s * 1.02, 1.5, 0), new T.Vector3(s * 0.92, 0.86, 0), new T.Vector3(s * 0.38, 0.86, 0)); g.add(mesh(kit.keep(new T.TubeGeometry(c, 40, 0.05, 14)), gold)); }
  return g;
}

export const T0 = 0.12;
/** A coin lying flat, with a raised edge. */
export const coin = (kit: Kit, r: number) => turned(kit, [[0, 0.012], [r * 0.76, 0.012], [r * 0.8, 0], [r * 0.96, 0], [r, 0.02], [r, T0 - 0.025], [r * 0.96, T0 - 0.005], [r * 0.8, T0 - 0.005], [r * 0.76, T0 - 0.02], [0, T0 - 0.02]], 44);
