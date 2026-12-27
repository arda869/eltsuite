import * as T from 'three';
import { group, mesh, type Kit, type V3, type Words } from './kit';
import type { Stage } from './stage';

// What the worlds of the three classroom games share: a face with a word or a picture on it, turned things (cups, bowls,
// lamps), and surfaces with a grain.

/** A thing's face, `w` wide and `h` high: its word, or its picture once that has come. */
export type Face = T.Group & { set: (t: { w: string; p?: string }, ink?: string, /** One size for all that stand together (Kit.oneSize). */ most?: number) => void; dim: (by: number) => void };
export function face(stage: Stage, w: number, h: number, ink: string): Face {
  const { kit, api } = stage, words: Words = kit.words('', w / h, ink), m = kit.keep(new T.MeshBasicMaterial({ transparent: true, toneMapped: false, fog: false })), pic = new T.Mesh(kit.keep(new T.PlaneGeometry(1, 1)), m), g = group(words, pic) as Face;
  words.scale.setScalar(w); pic.visible = false; pic.position.z = 0.002;
  let latest = 0;
  g.set = (t, i, most) => {
    const n = ++latest; pic.visible = false; words.visible = true; words.set(t.w, i ?? ink, null, most);
    if (!t.p) return; const d = kit.dress?.look.any(t.w), both = d && !d.only;
    void api.picture(t.p).then((url) => (url ? load(url) : null)).then((img) => {
      if (!img || n !== latest) return;
      // The teacher wants its word with it.
      if (both) { words.set(t.w, i ?? ink, img, most); return; }
      // As large as fits, all of it.
      const k = Math.min(w / img.width, h / img.height), s = Math.min(1, 512 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s)); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      m.map?.dispose(); m.map = kit.keep(new T.CanvasTexture(c)); m.map.colorSpace = T.SRGBColorSpace; m.map.anisotropy = 4; m.needsUpdate = true;
      pic.scale.set(img.width * k, img.height * k, 1); pic.visible = true; words.visible = false;
    }).catch(() => {});
  };
  g.dim = (by) => { m.color.setScalar(by); ((words.children[0] as T.Mesh).material as T.MeshBasicMaterial).opacity = by; };
  return g;
}
const load = (url: string) => new Promise<HTMLImageElement>((yes, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => yes(i); i.onerror = no; i.src = url; });

/** Turned on a wheel or a lathe, from its outline: how far out, and how high. */
export const turned = (kit: Kit, outline: [number, number][], n = 48) => kit.keep(new T.LatheGeometry(outline.map(([x, y]) => new T.Vector2(x, y)), n));

/** A cross with soft edges, `r` from its middle to the end of an arm. It lies in x and y, and is `deep` thick. */
export function crossShape(kit: Kit, r: number, arm: number, deep: number, soft: number) {
  const s = new T.Shape(), a = arm / 2, turn = (x: number, y: number): [number, number] => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2], round = Math.min(a * 0.7, arm * 0.35);
  const p: [number, number][] = [[a, a], [r, a], [r, -a], [a, -a], [a, -r], [-a, -r], [-a, -a], [-r, -a], [-r, a], [-a, a], [-a, r], [a, r]];
  p.forEach((c, i) => {
    const b = p[(i + 11) % 12], d = p[(i + 1) % 12], inner = i % 3 === 0, q = inner ? round * 0.3 : round, to = (e: [number, number]): [number, number] => { const l = Math.hypot(e[0] - c[0], e[1] - c[1]); return [c[0] + ((e[0] - c[0]) / l) * q, c[1] + ((e[1] - c[1]) / l) * q]; };
    const one = turn(...to(b)), two = turn(...to(d));
    if (i) s.lineTo(...one); else s.moveTo(...one);
    s.quadraticCurveTo(...turn(...c), ...two);
  });
  const g = kit.keep(new T.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelThickness: soft, bevelSize: soft * 0.9, bevelSegments: 6, curveSegments: 8 }));
  g.translate(0, 0, -deep / 2); return g;
}

const drawn = (kit: Kit, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, colour = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = kit.keep(new T.CanvasTexture(c)); if (colour) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
};
/** Polished stone with veins. */
export const stone = (kit: Kit, base: string, vein: string, fleck: string, size = 1024) => drawn(kit, size, size, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) { const r = kit.rr(0.05, 0.24) * size, a = kit.r() * size, b = kit.r() * size, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, vein + '0d'); g.addColorStop(1, vein + '00'); x.fillStyle = g; x.fillRect(0, 0, size, size); }
  for (let i = 0; i < 16; i++) {
    let a = kit.r() * size, b = kit.r() * size, d = kit.rr(0.5, 1.1); x.strokeStyle = vein + ['59', '2e', '40'][i % 3]; x.lineWidth = kit.rr(0.6, 2.4);
    x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 60; k++) { d += kit.rr(-0.28, 0.28); a += Math.cos(d) * size * 0.022; b += Math.sin(d) * size * 0.022; x.lineTo(a, b); } x.stroke();
  }
  for (let i = 0; i < 500; i++) { x.fillStyle = fleck + (i % 3 ? '30' : '70'); x.fillRect(kit.r() * size, kit.r() * size, kit.rr(0.8, 2), kit.rr(0.8, 2)); }
});
/** Wood, its grain along x. */
export const grain = (kit: Kit, base: string, dark: string, light: string, w = 1024, h = 256) => drawn(kit, w, h, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { const y = kit.r() * h, bend = kit.rr(-8, 8); x.strokeStyle = (i % 3 ? dark : light) + ['1f', '33', '14', '26'][i % 4]; x.lineWidth = kit.rr(0.6, 4); x.beginPath(); x.moveTo(-10, y); x.bezierCurveTo(w * 0.3, y + bend, w * 0.7, y - bend, w + 10, y + kit.rr(-3, 3)); x.stroke(); }
});
/** A flat or boxed thing with one of those on it. `repeat`: how often it is laid across. */
export function surfaced(kit: Kit, map: T.Texture, { rough = 0.4, coat = 0.5, metal = 0, repeat = [1, 1] as [number, number], glow = 0, /** How much of the room it mirrors. */ around = 1 } = {}) {
  const t = kit.keep(map.clone()); t.repeat.set(...repeat); t.needsUpdate = true;
  return kit.keep(new T.MeshPhysicalMaterial({ map: t, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.12, envMapIntensity: around, ...(glow ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: glow } : {}) }));
}
/** Metal. `own`: a little light of its own, for a face with nothing but dark over it to reflect. */
export const metal = (kit: Kit, c: string, rough: number, around = 4, own = 0) => kit.keep(new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: rough, envMapIntensity: around, emissive: c, emissiveIntensity: own }));
export const glassy = (kit: Kit, c = '#ffffff', opacity = 0.24) => kit.keep(new T.MeshPhysicalMaterial({ color: c, transparent: true, opacity, roughness: 0.03, clearcoat: 1, envMapIntensity: 6, side: T.DoubleSide, depthWrite: false }));

/** A cup of coffee on its saucer: hollow, with a handle. About 1 across. */
export function cupOf(kit: Kit, china: T.Material, line: T.Material, drink = '#4a2413', crema = '#a8683a') {
  const g = new T.Group(), saucer = turned(kit, [[0, 0.03], [0.3, 0.03], [0.34, 0.0], [0.4, 0.02], [0.62, 0.09], [0.8, 0.17], [0.82, 0.19], [0.79, 0.2], [0.6, 0.13], [0.4, 0.075], [0.32, 0.07], [0, 0.07]], 64);
  const cup = turned(kit, [[0, 0.09], [0.22, 0.09], [0.25, 0.11], [0.3, 0.16], [0.44, 0.34], [0.49, 0.56], [0.5, 0.7], [0.485, 0.715], [0.465, 0.7], [0.45, 0.55], [0.4, 0.36], [0.26, 0.19], [0, 0.16]], 64);
  const ear = mesh(kit.keep(new T.TorusGeometry(0.17, 0.042, 14, 32, Math.PI * 1.25)), china, 0.53, 0.45, 0); ear.rotation.z = -Math.PI * 0.62;
  const top = mesh(kit.cyl(0.452, 0.44, 0.012, 48), kit.mat(drink, { rough: 0.15, coat: 1 }), 0, 0.59, 0), foam = mesh(kit.ring(0.4, 0.042), kit.mat(crema, { rough: 0.4 }), 0, 0.59, 0, [1, 1, 0.25]); foam.rotation.x = Math.PI / 2;
  const rim = mesh(kit.ring(0.805, 0.011), line, 0, 0.196, 0); rim.rotation.x = Math.PI / 2;
  g.add(mesh(saucer, china), mesh(cup, china), ear, top, foam, rim); return g;
}
/** A pool of warm light, brightest in the middle. */
export const halo = (kit: Kit, c = '255,166,82') => drawn(kit, 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${c},0.55)`); g.addColorStop(0.4, `rgba(${c},0.18)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
/** A drop that bounces: how far it still is, 1 to 0, at this moment of its fall. */
export const bounce = (k: number) => (k >= 1 ? 0 : k < 0.5 ? 1 - (k / 0.5) ** 2 : k < 0.8 ? 0.16 * (1 - ((k - 0.65) / 0.15) ** 2) : 0.04 * (1 - ((k - 0.9) / 0.1) ** 2));
export const lie = (o: T.Object3D, r: V3) => { o.rotation.set(...r); return o; };
/** A wooden floor laid in a herringbone, at this height. `w`: how wide one piece is; each is four times as long. */
export function herringbone(kit: Kit, colours: string[], y: number, w: number, far = 16, coat = 0.4) {
  const g = new T.Group(), L = w * 4, box = kit.box(L - 0.03, 0.1, w - 0.03, 0.015), o = new T.Object3D(), put: T.Matrix4[][] = colours.map(() => []);
  let n = 0;
  for (let j = -Math.ceil(far / w) * 1.5; j < Math.ceil(far / w) * 1.5; j++) for (let m = -6; m <= 6; m++) for (const up of [false, true]) {
    o.position.set((up ? (j - 0.5) * w : j * w + L / 2) + m * 2 * L, 0, up ? j * w + L / 2 : (j + 0.5) * w); o.rotation.set(0, up ? Math.PI / 2 : 0, 0);
    const p = o.position.clone().applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 4); if (Math.abs(p.x) > far * 1.5 || Math.abs(p.z) > far) continue;
    o.updateMatrix(); put[(n = (n * 7 + 3) % 11) % colours.length].push(o.matrix.clone());
  }
  put.forEach((all, i) => { const m = kit.keep(new T.InstancedMesh(box, surfaced(kit, grain(kit, colours[i], '#1d0f08', '#b98358', 512, 128), { rough: coat ? 0.5 : 0.75, coat, around: coat ? 1 : 0.15 }), all.length)); all.forEach((x, k) => m.setMatrixAt(k, x)); m.receiveShadow = true; m.frustumCulled = false; g.add(m); });
  g.position.y = y; g.rotation.y = Math.PI / 4; return g;
}
