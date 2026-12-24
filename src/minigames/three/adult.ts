import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { Kit, V3 } from './kit';
import type { Stage } from './stage';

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
// A real fork, knife or spoon: one silhouette with rounded edges, lying flat with its handle towards the person,
// and bent as metal is (the neck rises, the end comes down again; a spoon's bowl is hollow).
export function cutlery(kind: 'fork' | 'knife' | 'spoon') {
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
