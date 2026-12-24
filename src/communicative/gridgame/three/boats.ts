import * as T from 'three';
import { group, mesh, type Kit, type V3 } from '../../../minigames/three/kit';
import { metal } from '../../../minigames/three/adult';

// The boats of Battleships, our own: a ferry, a cargo ship, a sailing boat, a fishing boat, a tug and a rowing boat.
// Each lies along x with its bow to the left, one square to a unit, on water at y 0. The bright look has plump toys;
// the grown-up one has slim models in enamel and brass, as they would stand on a chart.
type Paint = { hull: string; line: string; deck: string; house: string; trim: string };

/** A hull with a real shape: round below, a sharp or a bluff bow, and a deck that rises towards the ends. */
function hull(kit: Kit, long: number, wide: number, high: number, deep: number, bow: number, stern: number, sheer = 0.28) {
  const N = 30, M = 9, half = wide / 2, beam = (t: number) => { const a = Math.min(1, t / bow), b = Math.min(1, (1 - t) / 0.24); return half * Math.pow(Math.sin((a * Math.PI) / 2), 0.72) * (stern + (1 - stern) * Math.sin((b * Math.PI) / 2)); };
  const top = (t: number) => high * (1 + sheer * Math.pow(Math.max(0, 1 - t / 0.42), 2) + sheer * 0.35 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2));
  const make = (from: number, to: number) => {
    const p: number[] = [], ix: number[] = [], row = 2 * M + 1;
    for (let i = 0; i <= N; i++) {
      const t = i / N, b = Math.max(0.004, beam(t)), y1 = top(t), y0 = -deep * Math.sin(Math.PI * Math.min(1, Math.max(0.02, t * 1.05))) ** 0.4;
      for (let j = -M; j <= M; j++) {
        const s = Math.sign(j) || 1, k = from + (to - from) * (Math.abs(j) / M), z = b * Math.sin((Math.min(1, k * 1.5) * Math.PI) / 2) * (1 + 0.07 * k), rake = (1 - t) ** 3 * k * 0.22 * high;
        p.push(-long / 2 + t * long - rake, y0 + (y1 - y0) * Math.pow(k, 1.15), s * z);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < 2 * M; j++) { const a = i * row + j, b = a + row; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const base = (N * row); for (let j = 0; j < 2 * M - 1; j++) ix.push(base, base + j + 1, base + j + 2);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return kit.keep(g);
  };
  const deck = (y: number, inside = 0.94) => {
    const s = new T.Shape(), pts: [number, number][] = []; for (let i = 0; i <= N; i++) { const t = i / N; pts.push([-long / 2 + t * long, Math.max(0.002, beam(t) * inside)]); }
    pts.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](x, z)); [...pts].reverse().forEach(([x, z]) => s.lineTo(x, -z));
    const g = new T.ShapeGeometry(s); g.rotateX(-Math.PI / 2); const v = g.attributes.position; for (let i = 0; i < v.count; i++) v.setY(i, y * top((v.getX(i) + long / 2) / long) / high); g.computeVertexNormals(); return kit.keep(g);
  };
  /** A rail or a stripe along the top edge. */
  const rail = (r: number, y = 1) => { const pts: T.Vector3[] = []; for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new T.Vector3(-long / 2 + t * long - (1 - t) ** 3 * 0.22 * high, top(t) * y, beam(t) * 1.07)); } for (let i = N; i >= 0; i--) { const t = i / N; pts.push(new T.Vector3(-long / 2 + t * long - (1 - t) ** 3 * 0.22 * high, top(t) * y, -beam(t) * 1.07)); } return kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'catmullrom', 0.1), 120, r, 6, true)); };
  return { lower: make(0, 0.42), upper: make(0.42, 1), deck, rail, beam, top };
}
const TOY: Record<string, Paint> = {
  ferry: { hull: '#ffffff', line: '#2f7de0', deck: '#bfe3ff', house: '#fff7e6', trim: '#ff9f2e' }, cargo: { hull: '#ef4f4a', line: '#7e2440', deck: '#ffd9a0', house: '#fff7e6', trim: '#35b7a6' },
  yacht: { hull: '#ffd23e', line: '#f2843a', deck: '#e9b678', house: '#fffaf0', trim: '#ff5f8a' }, trawler: { hull: '#2fb574', line: '#176b57', deck: '#f3cf97', house: '#fff7e6', trim: '#ff6b4a' },
  tug: { hull: '#ff7a3c', line: '#33415f', deck: '#ffe0ad', house: '#fff7e6', trim: '#3a8fe8' }, launch: { hull: '#9a6bf0', line: '#5c3aa8', deck: '#e8b173', house: '#fff7e6', trim: '#ffd23e' },
};
const ENAMEL: Record<string, Paint> = {
  ferry: { hull: '#f1e8d6', line: '#1c3152', deck: '#b98654', house: '#efe6d4', trim: '#b98a3e' }, cargo: { hull: '#9c2a2a', line: '#1b1a1f', deck: '#96683f', house: '#efe6d4', trim: '#b98a3e' },
  yacht: { hull: '#1f4a78', line: '#a7762c', deck: '#c08a55', house: '#f3ecdd', trim: '#b98a3e' }, trawler: { hull: '#23684f', line: '#6a1f1f', deck: '#a87646', house: '#efe6d4', trim: '#b98a3e' },
  tug: { hull: '#33363f', line: '#8d2a20', deck: '#96683f', house: '#c9762f', trim: '#b98a3e' }, launch: { hull: '#8a4f28', line: '#5a3018', deck: '#a5693a', house: '#efe6d4', trim: '#b98a3e' },
};
export function boat(kit: Kit, id: string, squares: number): T.Group {
  const young = kit.look === 'young', c = (young ? TOY : ENAMEL)[id] ?? TOY.tug, L = squares - (young ? 0.16 : 0.24), row = id === 'launch';
  const W = (young ? 0.72 : 0.54) * (row ? 0.82 : 1), H = (young ? 0.3 : 0.2) * (row ? 0.75 : 1), coat = (x: string) => (young ? kit.toy(x) : kit.mat(x, { rough: 0.22, coat: 1 })), brass = young ? kit.toy(c.trim) : metal(kit, '#c9974a', 0.24), wood = kit.mat(c.deck, { rough: 0.6, coat: young ? 0.2 : 0.5 });
  const h = hull(kit, L, W, H, H * 0.55, id === 'cargo' || id === 'ferry' ? 0.24 : 0.42, id === 'launch' ? 0.55 : 0.78), g = group(mesh(h.lower, coat(c.line)), mesh(h.upper, coat(c.hull)), ...(young || row ? [mesh(h.deck(H * (row ? 0.42 : 0.9), row ? 0.86 : 0.98), wood)] : [mesh(h.deck(H * 0.9, 0.98), coat(c.hull)), mesh(h.deck(H * 0.98, 0.74), wood)]), mesh(h.rail(young ? 0.032 : 0.014), brass));
  for (const m of g.children as T.Mesh[]) (m.material as T.Material).side = T.DoubleSide;
  const house = coat(c.house), glass = young ? kit.toy('#2b4a78', { rough: 0.1 }) : kit.mat('#ffcf87', { rough: 0.2, coat: 1, glow: '#ff9c3c', glowBy: 0.85 }), put = (geo: T.BufferGeometry, m: T.Material, p: V3, r?: V3) => { const o = mesh(geo, m, ...p); if (r) o.rotation.set(...r); g.add(o); return o; };
  const round = young ? 0.08 : 0.025, windows = (x: number, y: number, w: number, d: number, n: number) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) put(kit.box(Math.min(0.12, (w / n) * 0.55), young ? 0.1 : 0.06, 0.03, 0.01), glass, [x - w / 2 + ((i + 0.5) * w) / n, y, (s * d) / 2]); };
  const funnel = (x: number, y: number, r: number, t: number, lean = 0.12) => { const f = group(mesh(kit.cyl(r * 0.92, r, t, 20), coat(c.trim), 0, t / 2, 0), mesh(kit.cyl(r * 0.96, r * 0.98, t * 0.26, 20), coat(young ? '#ffffff' : c.line), 0, t * 0.62, 0), mesh(kit.cyl(r * 0.7, r * 0.7, 0.02, 20), kit.mat('#1c1a20', { coat: 0 }), 0, t + 0.001, 0)); f.position.set(x, y, 0); f.rotation.z = -lean; g.add(f); };
  const D = H * 0.9;
  if (id === 'ferry') {
    put(kit.box(L * 0.7, 0.2, W * 0.78, round), house, [0.12, D + 0.1, 0]); windows(0.12, D + 0.11, L * 0.62, W * 0.79, 11);
    put(kit.box(L * 0.48, 0.18, W * 0.6, round), house, [0.06, D + 0.28, 0]); windows(0.06, D + 0.29, L * 0.42, W * 0.61, 7);
    put(kit.box(0.42, 0.17, W * 0.66, round), house, [-L * 0.17, D + 0.44, 0]); put(kit.box(0.03, 0.08, W * 0.56, 0.01), glass, [-L * 0.17 - 0.215, D + 0.46, 0]);
    funnel(0.42, D + 0.36, young ? 0.13 : 0.09, 0.32); funnel(0.86, D + 0.36, young ? 0.13 : 0.09, 0.32);
    for (const x of [-0.2, 0.3, 0.9, 1.5]) for (const s of [-1, 1]) put(kit.cap(0.035, 0.16, 8), brass, [x, D + 0.24, s * W * 0.34], [0, 0, Math.PI / 2]); // lifeboats
  } else if (id === 'cargo') {
    const boxes = young ? ['#ffb02e', '#3a8fe8', '#35b7a6', '#ff7fae', '#8fd14f'] : ['#8d5a2b', '#22405f', '#5b2430', '#8a7a4a', '#2f5146']; let n = 0;
    const wide = W * 0.27, len = (L * 0.6) / 4;
    for (let i = 0; i < 4; i++) for (const z of [-1, 0, 1]) for (let y = 0; y < ((i * 2 + z + 3) % 3 ? 2 : 1); y++) put(kit.box(len * 0.92, 0.15, wide * 0.94, young ? 0.03 : 0.012), coat(boxes[(n++ * 3 + i) % 5]), [-L * 0.31 + i * len + len / 2 - 0.02, D + 0.08 + y * 0.155, z * wide]);
    put(kit.box(0.42, 0.42, W * 0.74, round), house, [L * 0.35, D + 0.2, 0]); put(kit.box(0.03, 0.09, W * 0.62, 0.01), glass, [L * 0.35 - 0.215, D + 0.32, 0]); put(kit.box(0.3, 0.08, W * 0.9, 0.03), house, [L * 0.35, D + 0.42, 0]); funnel(L * 0.4, D + 0.42, 0.09, 0.24);
  } else if (id === 'yacht') {
    put(kit.box(L * 0.34, 0.11, W * 0.5, round), house, [L * 0.08, D + 0.05, 0]); windows(L * 0.08, D + 0.05, L * 0.28, W * 0.51, 4);
    const tilt = group(), sail = (pts: [number, number][], m: T.Material) => { const s = new T.Shape(); s.moveTo(...pts[0]); s.quadraticCurveTo(...pts[1], ...pts[2]); s.lineTo(...pts[3]); s.closePath(); const geo = new T.ShapeGeometry(s, 14), v = geo.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, 0.22 * Math.sin(Math.min(1, Math.max(0, v.getY(i) / 1.5)) * Math.PI) * Math.min(1, Math.abs(v.getX(i)) * 1.6)); geo.computeVertexNormals(); return mesh(kit.keep(geo), m); };
    const cloth = kit.mat(young ? '#fff6e2' : '#efe6d2', { rough: 0.85, coat: 0, double: true, ...(young ? { glow: '#fff1d0', glowBy: 0.12 } : {}) }), jib = kit.mat(c.trim, { rough: 0.8, coat: 0, double: true });
    tilt.add(mesh(kit.cyl(0.022, 0.034, 1.62, 10), brass, 0, 0.8, 0), sail([[0.05, 1.52], [0.42, 0.75], [L * 0.38, 0.16], [0.05, 0.14]], cloth), sail([[-0.05, 1.36], [-0.34, 0.7], [-L * 0.4, 0.12], [-0.05, 0.2]], young ? jib : cloth));
    // The wind leans her over, so her sails are seen from above.
    tilt.position.set(-L * 0.08, D, 0.02); tilt.rotation.x = -0.92; g.add(tilt);
  } else if (id === 'trawler') {
    put(kit.box(0.52, 0.34, W * 0.6, round), house, [-L * 0.16, D + 0.17, 0]); put(kit.box(0.03, 0.12, W * 0.48, 0.01), glass, [-L * 0.16 - 0.265, D + 0.22, 0]); windows(-L * 0.16, D + 0.22, 0.44, W * 0.61, 3); put(kit.box(0.62, 0.05, W * 0.7, 0.02), coat(c.trim), [-L * 0.16, D + 0.36, 0]);
    put(kit.cyl(0.02, 0.03, 0.9, 8), brass, [0.3, D + 0.42, 0], [0.5, 0, -0.3]); put(kit.cyl(0.018, 0.018, 1, 8), brass, [0.72, D + 0.5, 0.1], [0, 0, 1.1]);
    put(kit.cyl(0.11, 0.11, W * 0.56, 16), kit.mat(young ? '#3fc3d8' : '#28524f', { rough: 0.95, coat: 0 }), [L * 0.33, D + 0.12, 0], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) put(kit.cyl(0.15, 0.15, 0.03, 18), brass, [L * 0.33, D + 0.12, s * W * 0.29], [Math.PI / 2, 0, 0]);
    for (const [x, z] of [[0.36, -0.15], [0.36, 0.13], [0.62, 0]] as const) { put(kit.box(0.18, 0.09, 0.2, 0.02), kit.mat(young ? '#ffcf6b' : '#94632f', { rough: 0.7 }), [x, D + 0.05, z]); put(kit.ball, kit.mat(young ? '#9ad7ee' : '#b9c6cc', { rough: 0.25 }), [x, D + 0.1, z]).scale.set(0.075, 0.03, 0.07); }
  } else if (id === 'tug') {
    put(kit.box(0.62, 0.24, W * 0.62, round), house, [-0.12, D + 0.12, 0]); windows(-0.12, D + 0.14, 0.52, W * 0.63, 3); put(kit.box(0.36, 0.2, W * 0.5, round), house, [-0.2, D + 0.33, 0]); put(kit.box(0.03, 0.1, W * 0.4, 0.01), glass, [-0.39, D + 0.35, 0]); put(kit.box(0.44, 0.05, W * 0.6, 0.02), coat(c.trim), [-0.2, D + 0.45, 0]); funnel(0.18, D + 0.22, young ? 0.13 : 0.1, 0.34, 0.06);
    for (const x of [-0.45, 0, 0.45]) for (const s of [-1, 1]) put(kit.ring(0.075, 0.03), kit.mat('#23222a', { rough: 0.9, coat: 0 }), [x, H * 0.55, s * h.beam((x + L / 2) / L) * 1.1]);
  } else {
    for (const x of [-0.42, 0.02, 0.44]) put(kit.box(0.16, 0.04, h.beam((x + L / 2) / L) * 1.95, 0.015), wood, [x, H * 0.86, 0]);
    // The oars rest in their locks, with their blades on the water, swept back.
    for (const s of [-1, 1]) { const oar = group(mesh(kit.cyl(0.02, 0.02, 0.54, 8), wood, 0, 0, 0.02).rotateX(Math.PI / 2), mesh(kit.box(0.1, 0.02, 0.2, 0.01), young ? brass : wood, 0, 0, 0.36), mesh(kit.cap(0.028, 0.08, 8), brass, 0, 0, 0).rotateX(Math.PI / 2)); oar.position.set(0.12, H + 0.04, s * W * 0.46); oar.rotation.set(s * 0.3, s > 0 ? 0.45 : Math.PI - 0.45, 0, 'YXZ'); if (s < 0) oar.rotation.x = 0.3; g.add(oar); }
  }
  const out = kit.bake(g); out.traverse((o) => { o.castShadow = o.receiveShadow = true; }); return group(out);
}
