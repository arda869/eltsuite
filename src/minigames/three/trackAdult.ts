import * as T from 'three';
import type { World } from '../world';
import { glowing } from './adult';
import { face, metal, turned } from './classic';
import { group, mesh, type Kit } from './kit';
import type { Stage } from './stage';
import { rivalBot } from './rivalBot';
import { trackWorld, WIDE, type Dress } from './track';

// Track dash for adults: somebody out for a run beside a river at dusk, as the lamps come on. Three lanes are set into the
// stone with brass. What lies on them has its real shape: roadworks barriers, a height bar, planters.

const LONG = 26, LAMP = 13;

export function riverTrack(stage: Stage): World {
  const { scene, kit } = stage, box = (w: number, h: number, d: number) => kit.keep(new T.BoxGeometry(w, h, d));
  scene.add(kit.sky('#14204a', '#e79a78', '#4a3a5c', { dir: [-0.28, 0.03, -1], color: '#ffb98a', power: 0.55 })); scene.fog = new T.Fog('#8f6a78', 32, 175);
  stage.light('#ffd0b0', 1.5, [5, 9, 7], '#8ea2e0', '#4b3a44', 1.35, 13);

  const pave = ['#575a69', '#4f5262', '#5f6170'].map((c) => kit.mat(c, { rough: 0.78, coat: 0.15 })), joint = kit.mat('#33343f', { rough: 1, coat: 0 }), brass = metal(kit, '#c99a4e', 0.35, 2.4, 0.16), wall = kit.mat('#6e6a72', { rough: 0.9, coat: 0 }), coping = kit.mat('#85808a', { rough: 0.8, coat: 0 }), iron = kit.mat('#1c2127', { rough: 0.45, coat: 0.6 });
  const globe = glowing(kit, '#ffd9a0', 2.4), warm = ['#ffcf8f', '#ffb970', '#ffe2b8'].map((c) => glowing(kit, c, 0.95)), off = kit.mat('#262b3d', { rough: 0.25, coat: 0.6 }), fronts = ['#6d5a5e', '#7b6a62', '#5b5668', '#74625a'].map((c) => kit.mat(c, { rough: 0.95, coat: 0 })), trim = kit.mat('#8c7d78', { rough: 0.9, coat: 0 }), roof = kit.mat('#2f3242', { rough: 0.8, coat: 0 });
  const wood = kit.mat('#7b4f33', { rough: 0.7, coat: 0.2 }), bark = kit.mat('#4b3d38', { rough: 1, coat: 0 }), leafy = ['#3f5a3c', '#4b683f', '#354e3a'].map((c) => kit.mat(c, { rough: 1, coat: 0, flat: true })), soil = kit.mat('#3a3f38', { rough: 1, coat: 0 }), heart = kit.mat('#22301f', { rough: 1, coat: 0 });

  // A lamp on the wall: a fluted post, an arm each side, two round glasses.
  const post = turned(kit, [[0, 0], [0.24, 0], [0.24, 0.1], [0.15, 0.2], [0.13, 0.55], [0.08, 0.66], [0.06, 2.6], [0.1, 2.68], [0.05, 2.8], [0.05, 3.1], [0, 3.16]], 14), arc = kit.keep(new T.TorusGeometry(0.34, 0.03, 8, 16, Math.PI)), cup = turned(kit, [[0, 0], [0.09, 0], [0.12, 0.08], [0.1, 0.1], [0, 0.1]], 14);
  const street = (x: number, z: number) => { const g = group(mesh(post, iron)); for (const s of [-1, 1]) { const a = mesh(arc, iron, s * 0.34, 2.66, 0); a.rotation.z = Math.PI; g.add(a, mesh(cup, iron, s * 0.68, 2.64, 0), mesh(kit.ball, globe, s * 0.68, 2.92, 0, 0.21), mesh(kit.cone(0.1, 0.1, 10), iron, s * 0.68, 3.16, 0)); } g.position.set(x, 1.05, z); g.rotation.y = Math.PI / 2; return g; };
  // Leaves: hundreds of small pointed ones, each turned its own way, over a dark heart that keeps the sky out.
  const leafed = leafy.map((m) => { const c = m.clone(); c.side = T.DoubleSide; c.flatShading = false; return kit.keep(c); });
  const leaves = (n: number, size: number, put: () => [number, number, number]) => {
    const at: number[] = [], up: number[] = [], e = new T.Euler(), v = new T.Vector3(), mid = new T.Vector3();
    const all: [number, number, number][] = Array.from({ length: n }, put); all.forEach((p) => mid.add(v.set(...p))); mid.divideScalar(n);
    for (const p of all) {
      e.set(kit.rr(-1.1, 1.1), kit.r() * 6.28, kit.rr(-1.1, 1.1)); const s = size * kit.rr(0.7, 1.3), q = [[0, 0, -1], [0.45, 0.1, 0], [0, 0, 1], [-0.45, 0.1, 0]].map(([a, b, c]) => v.set(a * s, b * s, c * s).applyEuler(e).clone());
      const o = new T.Vector3(p[0] - mid.x, (p[1] - mid.y) * 1.3 + 0.25, p[2] - mid.z).normalize();
      for (const k of [0, 1, 2, 0, 2, 3]) { at.push(p[0] + q[k].x, p[1] + q[k].y, p[2] + q[k].z); up.push(o.x, o.y, o.z); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(up, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array((at.length / 3) * 2).fill(0), 2)); return kit.keep(g);
  };
  const clump = kit.keep(new T.IcosahedronGeometry(1, 0)), tree = (x: number, z: number, s: number) => {
    const g = group(mesh(kit.cyl(0.13, 0.2, 2.7, 9), bark, 0, 1.3, 0)); for (const [a, b] of [[0.5, 0.4], [-0.55, 2.2], [0.45, 4.1]]) { const l = mesh(kit.cyl(0.05, 0.09, 1.5, 7), bark, Math.cos(b) * 0.35, 3.1, Math.sin(b) * 0.35); l.rotation.set(Math.sin(b) * Math.abs(a), 0, -Math.cos(b) * Math.abs(a)); g.add(l); }
    // Boughs, each a cloud of leaves.
    const boughs = Array.from({ length: 11 }, (_, i): [number, number, number, number] => { const u = -0.55 + (i / 10) * 1.5, b = i * 2.4, r = Math.sqrt(Math.max(0.05, 1 - u * u * 0.8)) * 1.05; return [Math.cos(b) * r, 4.2 + u * 1.05, Math.sin(b) * r, kit.rr(0.62, 0.86)]; });
    for (const [bx, by, bz, r] of boughs) { const o = mesh(clump, heart, bx * 0.8, by, bz * 0.8, [r * 0.66, r * 0.5, r * 0.66]); o.receiveShadow = false; g.add(o); }
    leafed.forEach((m, k) => { const o = mesh(leaves(330, 0.17, () => { const [bx, by, bz, r] = boughs[Math.floor(kit.r() * 11)], u = kit.rr(-0.8, 1), b = kit.r() * 6.283, d = r * kit.rr(0.72, 1.08), s = Math.sqrt(1 - u * u); return [bx + Math.cos(b) * s * d, by + u * d * 0.75, bz + Math.sin(b) * s * d]; }), m); o.receiveShadow = false; o.castShadow = k === 0; g.add(o); });
    g.scale.setScalar(s); g.position.set(x, 0, z); return g;
  };
  const bench = (x: number, z: number) => { const g = new T.Group(); for (const s of [-0.72, 0.72]) g.add(mesh(box(0.07, 0.44, 0.5), iron, 0, 0.22, s).rotateY(Math.PI / 2), mesh(box(0.07, 0.6, 0.06), iron, 0.24, 0.72, s)); for (let i = 0; i < 4; i++) g.add(mesh(kit.box(0.11, 0.045, 1.8, 0.015), wood, -0.2 + i * 0.13, 0.46, 0)); for (let i = 0; i < 3; i++) g.add(mesh(kit.box(0.04, 0.1, 1.8, 0.015), wood, 0.22 + i * 0.02, 0.62 + i * 0.14, 0)); g.position.set(x, 0, z); return g; };
  const house = (z: number, wide: number, high: number, n: number) => {
    const g = new T.Group(), x = 13.5, m = fronts[n % fronts.length], floors = Math.floor((high - 3.4) / 2.3), cols = Math.floor(wide / 1.7);
    g.add(mesh(box(4, high, wide - 0.05), m, x, high / 2, z), mesh(box(4.4, 0.35, wide + 0.05), trim, x, high, z), mesh(box(4.2, 0.18, wide), trim, x, 3.3, z), mesh(box(3.4, 1.1, wide - 0.5), roof, x + 0.1, high + 0.65, z));
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) { const zz = z + (c - (cols - 1) / 2) * 1.62, y = 4.6 + f * 2.3, on = kit.r() > 0.52; g.add(mesh(box(0.06, 1.45, 0.86), on ? warm[Math.floor(kit.r() * 3)] : off, x - 2.02, y, zz), mesh(box(0.2, 0.1, 1.06), trim, x - 2.05, y - 0.78, zz), mesh(box(0.1, 1.45, 0.05), trim, x - 2.04, y, zz), mesh(box(0.1, 0.05, 0.86), trim, x - 2.04, y + 0.2, zz)); }
    for (let c = 0; c < Math.floor(wide / 2.7); c++) { const zz = z + (c - (Math.floor(wide / 2.7) - 1) / 2) * 2.6; g.add(mesh(box(0.08, 2.1, 1.9), warm[(c + n) % 3], x - 2.02, 1.45, zz), mesh(box(0.14, 2.2, 0.08), iron, x - 2.05, 1.45, zz), mesh(box(0.14, 0.08, 1.95), iron, x - 2.05, 1.95, zz)); const aw = mesh(box(0.9, 0.07, 2.05), kit.mat(['#7a2f3a', '#2f5560', '#8a6a35'][(c + n) % 3], { rough: 0.9, coat: 0 }), x - 2.4, 2.72, zz); aw.rotation.z = 0.32; g.add(aw); }
    g.traverse((o) => { o.castShadow = o.receiveShadow = false; }); return g;
  };
  const stretch = (n: number) => {
    const g = new T.Group();
    g.add(mesh(box(8.8, 0.3, LONG), joint, 0, -0.2, -LONG / 2));
    const cut = [-4.35, -WIDE * 1.5, -WIDE * 0.5, WIDE * 0.5, WIDE * 1.5, 4.35];
    for (let c = 0; c < 5; c++) { const a = cut[c] + 0.045, b = cut[c + 1] - 0.045; for (let k = 0; k < 13; k++) { const two = c > 0 && c < 4, half = (b - a) / 2, z = -(k + 0.5) * (LONG / 13); for (let q = 0; q < (two ? 2 : 1); q++) g.add(mesh(box((two ? half : b - a) - 0.025, 0.1, LONG / 13 - 0.03), pave[Math.floor(kit.r() * 3)], two ? a + half * (q + 0.5) : (a + b) / 2, -0.05, two && q ? z + (k % 2 ? 0 : 0.0) : z)); } }
    for (let c = 1; c < 5; c++) g.add(mesh(box(0.07, 0.012, LONG), brass, cut[c], 0.003, -LONG / 2));
    // The wall over the water, with its piers and lamps.
    g.add(mesh(box(0.42, 0.95, LONG), wall, -4.6, 0.42, -LONG / 2), mesh(box(0.6, 0.12, LONG), coping, -4.6, 0.95, -LONG / 2), mesh(box(0.5, 4, LONG), wall, -4.7, -2, -LONG / 2));
    for (let k = 0; k < 4; k++) { const z = -(k + 0.5) * (LONG / 4); g.add(mesh(box(0.68, 1.1, 0.68), wall, -4.6, 0.52, z), mesh(box(0.8, 0.12, 0.8), coping, -4.6, 1.08, z)); }
    // Each lamp stands out over the water, on a pier of its own, so none ever passes in front of an answer.
    for (let k = 0; k < 2; k++) { const z = -(k * 2 + 0.5) * (LONG / 4); g.add(street(-5.95, z), mesh(box(1.9, 1.1, 0.68), wall, -5.35, 0.52, z), mesh(box(2.0, 0.12, 0.8), coping, -5.35, 1.08, z)); }
    // The other side: trees in their beds, a bench, a street and its houses.
    g.add(mesh(box(2.6, 0.2, LONG), soil, 5.75, -0.12, -LONG / 2), mesh(box(0.18, 0.22, LONG), coping, 4.42, -0.02, -LONG / 2), mesh(box(6, 0.1, LONG), kit.mat('#3c3e4c', { rough: 0.7, coat: 0.3 }), 9.6, -0.15, -LONG / 2));
    g.add(tree(6.1, -5 - (n % 2) * 1.5, 0.95 + (n % 3) * 0.08), tree(6.2, -18, 1.08 - (n % 2) * 0.1), bench(5.1, -11.6));
    let z = 0; for (const [w, h] of n % 2 ? [[8, 11.5], [9.5, 14], [8.5, 10.4]] : [[9, 13], [7.5, 10.2], [9.5, 12.4]]) { g.add(house(z - w / 2, w, h, n * 3 + Math.round(w))); z -= w; }
    return kit.bake(g);
  };

  // The river, and the other bank with its lights in the water. They are so far off that they hardly move.
  const river = mesh(kit.keep(new T.PlaneGeometry(260, 330)), kit.mat('#2a3358', { rough: 0.35, coat: 0 }), -134.5, -3, -120); river.rotation.x = -Math.PI / 2; river.castShadow = false; scene.add(river);
  // The last light on the water, broken up by it.
  const dusk = kit.keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying vec3 p;uniform float t;void main(){float d=clamp(-p.z/150.,0.,1.);float a=sin(p.x*.9+p.z*.35+t*.7)*sin(p.z*1.7-t*1.1+sin(p.x*.5)*2.);float b=sin(p.x*2.3-t*.9)*sin(p.z*3.9+t*1.6+p.x);float g=smoothstep(.35,1.,a*.65+b*.45);gl_FragColor=vec4(vec3(.95,.56,.4)*(d*d*.42+g*(.1+.5*d)*(1.-smoothstep(.6,1.,d))),1.);}' }));
  const shimmer = new T.Mesh(kit.keep(new T.PlaneGeometry(120, 190)), dusk); shimmer.rotation.x = -Math.PI / 2; shimmer.position.set(-65, -2.98, -75); scene.add(shimmer);
  const bank = new T.Group(), dim = ['#3a3f5e', '#444664', '#333859'].map((c) => kit.mat(c, { rough: 1, coat: 0 })), dots = warm.map((_, i) => glowing(kit, ['#ffc98a', '#ffe0b0', '#ffb56a'][i], 1.05));
  const lightsOn = (w: number, h: number, put: (a: number, y: number) => T.Vector3, turn: number) => { const n = Math.floor(w * h * 0.055); for (let i = 0; i < n; i++) { const p = put(kit.rr(-w / 2 + 0.6, w / 2 - 0.6), kit.rr(1.2, h - 0.8)), o = mesh(box(0.42, 0.5, 0.42), dots[i % 3], p.x, p.y, p.z); o.rotation.y = turn; bank.add(o); } };
  for (let z = 10, i = 0; z > -190; i++) { const w = kit.rr(7, 15), h = kit.rr(6, 19) * (i % 5 === 3 ? 1.5 : 1), x = -62 - kit.rr(0, 6); bank.add(mesh(box(9, h, w - 0.4), dim[i % 3], x, h / 2 - 2.6, z - w / 2)); const zz = z - w / 2; lightsOn(w, h, (a, y) => new T.Vector3(x + 4.55, y - 2.6, zz + a), 0); z -= w; }
  for (let x = -60, i = 0; x < 70; i++) { const w = kit.rr(6, 13), h = kit.rr(9, 24) * (i % 4 === 1 ? 1.45 : 1); bank.add(mesh(box(w + 0.1, h, 8), dim[(i + 1) % 3], x + w / 2, h / 2 - 2.6, -172)); const xx = x + w / 2; lightsOn(w, h, (a, y) => new T.Vector3(xx + a, y - 2.6, -167.9), 0); x += w; }
  // A bridge a long way up the river.
  for (let k = 0; k < 6; k++) { const x = -8 - k * 11, a = mesh(kit.keep(new T.TorusGeometry(5, 0.55, 6, 20, Math.PI)), dim[1], x, -2.8, -128); bank.add(a); for (const d of [-2.6, 2.6]) bank.add(mesh(kit.ball, dots[1], x + d, 4.6, -127, 0.26)); } bank.add(mesh(box(68, 0.8, 3), dim[1], -36, 2.9, -128));
  bank.traverse((o) => { o.castShadow = o.receiveShadow = false; }); scene.add(kit.bake(bank));

  // What stands on the lanes ------------------------------------------------------------------------
  const white = kit.mat('#f2efe8', { rough: 0.45, coat: 0.4 }), red = kit.mat('#d23b32', { rough: 0.45, coat: 0.4 }), rubber = kit.mat('#22242a', { rough: 0.95, coat: 0 }), amber = glowing(kit, '#ffa62b', 2.2), stoneware = kit.mat('#a79f98', { rough: 0.85, coat: 0 }), steel = metal(kit, '#b9bec8', 0.35, 2, 0.08);
  /** A board with slanting red and white bands, cut to its edges. */
  const banded = (w: number, h: number, d: number) => { const g = group(mesh(box(w, h, d), white)), n = Math.round(w / 0.36), step = w / n; for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * step, s = new T.Shape(), half = step / 2, k = Math.min(0.12, half); s.moveTo(x0, -h / 2); s.lineTo(x0 + half, -h / 2); s.lineTo(Math.min(w / 2, x0 + half + k), h / 2); s.lineTo(x0 + k, h / 2); g.add(mesh(kit.keep(new T.ExtrudeGeometry(s, { depth: d + 0.02, bevelEnabled: false })), red, 0, 0, -d / 2 - 0.01)); } return g; };
  const barrier = () => {
    const g = new T.Group(), a = banded(1.8, 0.27, 0.05), b = banded(1.8, 0.16, 0.05); a.position.y = 0.78; b.position.y = 0.4; g.add(a, b);
    for (const s of [-0.74, 0.74]) { g.add(mesh(box(0.07, 0.95, 0.05), steel, s, 0.52, -0.05), mesh(kit.box(0.24, 0.09, 0.78, 0.03), rubber, s, 0.05, -0.03)); }
    for (const s of [-0.74, 0.74]) { const l = group(mesh(kit.box(0.15, 0.14, 0.08, 0.02), kit.mat('#2b2d33')), mesh(kit.cyl(0.085, 0.085, 0.1, 18), amber, 0, 0.14, 0), mesh(kit.cyl(0.1, 0.1, 0.035, 18), kit.mat('#e8b12c'), 0, 0.14, 0)); l.children[1].rotation.x = l.children[2].rotation.x = Math.PI / 2; l.position.set(s, 1.02, 0); g.add(l); } return kit.bake(g);
  };
  const heightBar = () => {
    const g = new T.Group(); for (const s of [-1, 1]) g.add(mesh(kit.cyl(0.055, 0.055, 2.5, 14), steel, s * 0.97, 1.25, 0), mesh(kit.cyl(0.15, 0.17, 0.08, 18), rubber, s * 0.97, 0.04, 0), mesh(kit.ball, steel, s * 0.97, 2.52, 0, 0.07));
    const top = mesh(kit.cyl(0.045, 0.045, 1.94, 12), steel, 0, 2.38, 0); top.rotation.z = Math.PI / 2; g.add(top); const bar = banded(1.78, 0.3, 0.06); bar.position.y = 1.42; g.add(bar);
    for (const s of [-0.7, 0.7]) g.add(mesh(kit.cap(0.014, 0.8, 5), steel, s, 1.97, 0)); g.add(mesh(kit.box(1.1, 0.5, 0.05, 0.03), kit.mat('#20386b', { rough: 0.5 }), 0, 1.93, 0));
    // An arrow down, to go under.
    const s = new T.Shape(); for (const [i, p] of [[-0.06, 0.17], [0.06, 0.17], [0.06, -0.02], [0.17, -0.02], [0, -0.18], [-0.17, -0.02], [-0.06, -0.02]].entries()) s[i ? 'lineTo' : 'moveTo'](p[0], p[1]); g.add(mesh(kit.keep(new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false })), white, 0, 1.93, 0.012)); return kit.bake(g);
  };
  const planter = (n: number) => {
    const g = group(mesh(turned(kit, [[0, 0], [0.62, 0], [0.64, 0.08], [0.6, 0.12], [0.74, 0.72], [0.82, 0.76], [0.82, 0.88], [0.7, 0.88], [0.68, 0.78], [0, 0.78]], 30), stoneware)); g.add(mesh(kit.cyl(0.68, 0.68, 0.02, 24), soil, 0, 0.8, 0));
    // A clipped bush: a cone, or a ball.
    const cone = n % 2 === 1, wide = (t: number) => (cone ? 0.6 * (1 - t * 0.88) : 0.64 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2))), high = cone ? 1.75 : 1.28; g.add(cone ? mesh(kit.cone(0.52, 1.6, 14), heart, 0, 1.62, 0) : mesh(kit.ball, heart, 0, 1.5, 0, 0.55));
    leafed.forEach((m) => g.add(mesh(leaves(300, 0.085, () => { const t = kit.r(), b = kit.r() * 6.283, r = wide(t) * kit.rr(0.92, 1.05); return [Math.cos(b) * r, 0.86 + t * high, Math.sin(b) * r]; }), m)));
    g.add(mesh(kit.cyl(0.07, 0.09, 1.2, 8), bark, 0, 1.3, 0)); return kit.bake(g);
  };
  // The signs are lit from inside: a street lamp near one never washes its word out.
  const lamp = kit.keep(new T.MeshBasicMaterial({ color: '#f1e4d0', fog: false }));
  const lamps = [0, 1].map(() => { const l = new T.PointLight('#ffc27a', 16, 11, 1.7); scene.add(l); return l; });

  const dress: Dress = {
    runner: personRunner(kit), long: LONG, stretches: [0, 1, 2, 3, 4].map(stretch), size: [2, 0.92], top: 3.0, bot: () => rivalBot(kit, 'adult'), puff: kit.mat('#b9a7a0', { rough: 1, coat: 0, opacity: 0.12 }),
    thing: (k, n) => (k === 'low' ? barrier() : k === 'high' ? heightBar() : planter(n)),
    coin: () => { const g = group(mesh(kit.cyl(0.25, 0.25, 0.05, 32), brass), mesh(kit.keep(new T.TorusGeometry(0.25, 0.028, 8, 32)), brass)), s = kit.star(0.15, '#ffd98a', 0.5); g.children[0].rotation.x = Math.PI / 2; for (const z of [0.03, -0.03]) { const o = s.clone(); o.scale.z = 0.3; o.position.z = z; g.add(o); } return group(kit.bake(g)); },
    // A finish line's arch: two steel posts, a lit beam, and a tape that parts.
    gate: () => {
      const still = new T.Group(); for (const s of [-1, 1]) still.add(mesh(kit.box(0.12, 2.5, 0.16, 0.03), iron, s * 0.98, 1.25, 0), mesh(kit.box(0.4, 0.08, 0.6, 0.03), iron, s * 0.98, 0.04, 0), mesh(box(0.03, 2.3, 0.05), glowing(kit, '#ffe0b0', 1.25), s * 0.9, 1.25, 0.07)); still.add(mesh(kit.box(2.08, 0.14, 0.2, 0.04), iron, 0, 2.48, 0));
      const cloth = kit.mat('#e9e2d4', { rough: 0.8, coat: 0, double: true }), halves = [-1, 1].map((s) => { const g = group(mesh(box(0.9, 0.13, 0.015), cloth, -s * 0.45, 0, 0)); g.position.set(s * 0.9, 1.12, 0); return g; }), closed = new T.Group(); for (const y of [0.45, 0.95, 1.45]) { const b = banded(1.8, 0.24, 0.05); b.position.y = y; closed.add(b); }
      const bars = kit.bake(closed); bars.visible = false; const g = group(kit.bake(still), ...halves, bars);
      return { g, open: (k) => { halves.forEach((h, i) => { h.rotation.y = (i ? 1 : -1) * k * 1.9; h.rotation.z = (i ? 1 : -1) * k * 0.4; h.position.y = 1.12 + k * 0.2; }); }, shut: (on) => { bars.visible = on; halves.forEach((h) => { h.visible = !on; }); } };
    },
    // A lit sign, carried by two small drones until it is over its gate.
    board: (l) => {
      const f = face(stage, 1.86, 0.78, '#1d1b22'), lit = mesh(kit.box(2.16, 1.08, 0.06, 0.05), glowing(kit, '#ffc56b', 1.15), 0, 0, -0.03), ok = mesh(kit.box(2.18, 1.1, 0.06, 0.05), glowing(kit, '#38c172', 0.9), 0, 0, -0.02); f.position.z = 0.075;
      const g = group(mesh(kit.box(2.08, 1, 0.09, 0.04), iron), lit, ok, mesh(kit.box(1.98, 0.9, 0.12, 0.03), lamp, 0, 0, 0.005), f), blades: T.Object3D[] = [], disc = kit.mat('#dfe5f2', { opacity: 0.2, coat: 0 });
      for (const s of [-1, 1]) { const d = group(mesh(kit.box(0.26, 0.07, 0.2, 0.03), iron, 0, 0, 0), mesh(kit.ball, glowing(kit, s < 0 ? '#ff5a4d' : '#59e08a', 2), 0, -0.02, 0.11, 0.022)); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const arm = mesh(kit.cap(0.016, 0.24, 6), iron, x * 0.15, 0.02, z * 0.1); arm.rotation.z = Math.PI / 2; arm.rotation.y = -x * z * 0.55; const r = mesh(kit.cyl(0.13, 0.13, 0.008, 20), disc, x * 0.27, 0.07, z * 0.17); d.add(arm, mesh(kit.cyl(0.025, 0.025, 0.07, 10), iron, x * 0.27, 0.04, z * 0.17), r); blades.push(r); } for (const x of [-0.08, 0.08]) d.add(mesh(kit.cap(0.006, 0.14, 4), steel, x, -0.11, 0)); d.position.set(s * 0.68, 0.7, 0); g.add(d); }
      lit.visible = ok.visible = false; g.traverse((o) => { o.castShadow = false; });
      return { g, say: (t, most) => { if (t) f.set(t, undefined, most); }, look: (h) => { lit.visible = h === 'here'; ok.visible = h === 'right'; }, tick: (n) => blades.forEach((b, i) => { b.scale.x = 0.96 + Math.sin(n * 40 + i + l) * 0.05; }) };
    },
    tick: (_, far, now) => { dusk.uniforms.t.value = stage.api.calm ? 0 : now; lamps.forEach((o, i) => { const first = LONG / 8; let z = (far - first) % LAMP; if (z < 0) z += LAMP; o.position.set(-3.7, 3.7, z + 1 - i * LAMP); }); },
  };
  return trackWorld(stage, dress);
}

/** Somebody running, seen from behind, in the proportions of a real person: 1.78 high, with knees and elbows that bend. */
function personRunner(kit: Kit): Dress['runner'] {
  const jacket = kit.mat('#d8572f', { rough: 0.62, coat: 0.15, sheen: '#ffb08a' }), dark = kit.mat('#1f2536', { rough: 0.75, coat: 0 }), skin = kit.mat('#a86f50', { rough: 0.6, coat: 0.1 }), hair = kit.mat('#2a1c18', { rough: 0.8, coat: 0 }), shoe = kit.mat('#e8ecf3', { rough: 0.5 }), sole = kit.mat('#3b4358', { rough: 0.7, coat: 0 }), shine = glowing(kit, '#eef4ff', 0.75), knit = kit.mat('#23304f', { rough: 1, coat: 0 });
  const limb = (a: number, b: number, h: number, m: T.Material) => { const g = group(mesh(turned(kit, [[0, 0], [a * 0.7, 0.01], [a, -0.05], [a * 1.02, -h * 0.35], [(a + b) / 2, -h * 0.7], [b, -h + 0.02], [b * 0.7, -h - 0.02], [0, -h - 0.03]].map(([r, y]) => [r, y]).reverse() as [number, number][], 16), m)); return g; };
  // The body: hips, waist, ribs and shoulders in one line, wider than it is deep.
  const trunk = mesh(turned(kit, new T.SplineCurve([[0, -0.03], [0.13, -0.02], [0.172, 0.05], [0.158, 0.17], [0.162, 0.28], [0.185, 0.4], [0.188, 0.48], [0.15, 0.55], [0.075, 0.6], [0, 0.61]].map(([x, y]) => new T.Vector2(x, y))).getPoints(40).map((p): [number, number] => [Math.max(0, p.x), p.y]), 30), jacket, 0, 0, 0, [1.12, 1, 0.72]);
  const hips = mesh(kit.sph, dark, 0, 0.0, 0.01, [0.172, 0.12, 0.132]), hood = mesh(kit.keep(new T.TorusGeometry(0.085, 0.036, 10, 24)), jacket, 0, 0.585, 0.025, [1.1, 1, 0.9]); hood.rotation.x = 1.25;
  const stripes = group(mesh(kit.keep(new T.TorusGeometry(0.181, 0.011, 6, 32)), shine, 0, 0.375, 0, [1.13, 0.74, 1])); stripes.children[0].rotation.x = Math.PI / 2;
  const low = mesh(kit.keep(new T.TorusGeometry(0.164, 0.009, 6, 32)), shine, 0, 0.19, 0, [1.13, 0.74, 1]); low.rotation.x = Math.PI / 2; stripes.add(low);
  const neck = mesh(kit.cyl(0.05, 0.058, 0.12, 14), skin, 0, 0.64, -0.005), head = group(mesh(kit.sph, skin, 0, 0, -0.008, [0.082, 0.112, 0.1]), mesh(kit.sph, knit, 0, 0.038, 0.004, [0.094, 0.092, 0.107]), mesh(kit.keep(new T.TorusGeometry(0.09, 0.017, 8, 28)), knit, 0, 0.012, 0.002, [1, 1.14, 1]), mesh(kit.sph, hair, 0, -0.05, 0.055, [0.066, 0.05, 0.05])); head.children[2].rotation.x = Math.PI / 2 + 0.12;
  for (const s of [-1, 1]) head.add(mesh(kit.ball, skin, s * 0.083, -0.012, 0, [0.014, 0.028, 0.018])); head.position.set(0, 0.79, -0.015);
  const arms = [-1, 1].map((s) => { const up = limb(0.056, 0.043, 0.27, jacket), low = limb(0.044, 0.031, 0.23, jacket); low.add(mesh(kit.sph, skin, 0, -0.275, -0.008, [0.03, 0.045, 0.038]), mesh(kit.cyl(0.036, 0.036, 0.018, 12), shine, 0, -0.2, 0)); low.position.y = -0.265; up.add(mesh(kit.sph, jacket, 0, -0.012, 0, 0.064), low); up.position.set(s * 0.2, 0.5, 0); return { up, low }; });
  const print = new T.Shape(); print.moveTo(0, 0.09); print.bezierCurveTo(0.05, 0.09, 0.046, 0, 0.036, -0.05); print.bezierCurveTo(0.062, -0.12, 0.05, -0.21, 0, -0.215); print.bezierCurveTo(-0.05, -0.21, -0.062, -0.12, -0.036, -0.05); print.bezierCurveTo(-0.046, 0, -0.05, 0.09, 0, 0.09);
  const under = kit.keep(new T.ExtrudeGeometry(print, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 }));
  const legs = [-1, 1].map((s) => {
    const up = limb(0.086, 0.057, 0.43, dark), low = limb(0.057, 0.035, 0.42, dark), foot = new T.Group(), o = new T.Shape(); low.children[0].scale.z = 1.12;
    // A running shoe from the side: heel, laces, toe that turns up; and its sole.
    o.moveTo(0.075, 0.0); o.bezierCurveTo(0.1, 0.05, 0.075, 0.1, 0.055, 0.115); o.lineTo(-0.02, 0.1); o.bezierCurveTo(-0.07, 0.07, -0.16, 0.06, -0.19, 0.03); o.quadraticCurveTo(-0.205, 0.01, -0.19, 0.0); o.lineTo(0.075, 0);
    const top = kit.keep(new T.ExtrudeGeometry(o, { depth: 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 10 })); top.translate(0, 0, -0.025); const t = mesh(top, shoe); t.rotation.y = -Math.PI / 2; const u = mesh(under, sole, 0, -0.005, 0); u.rotation.x = Math.PI / 2;
    foot.add(t, u, mesh(kit.box(0.03, 0.05, 0.01, 0.004), shine, 0, 0.06, 0.088)); foot.position.y = -0.475; low.add(foot); low.position.y = -0.42; up.add(mesh(kit.sph, dark, 0, -0.42, 0, 0.06), low); up.position.set(s * 0.09, -0.02, 0); return { up, low, foot };
  });
  const upper = group(trunk, hood, stripes, neck, head, ...arms.map((a) => a.up)), hip = group(hips, upper, ...legs.map((l) => l.up)), all = group(hip), g = group(all); g.scale.setScalar(1.08); g.traverse((o) => { o.receiveShadow = false; });
  const STAND = 0.955;
  return {
    g,
    pose: ({ stride, pace, y, jump, low, lean, hurt, joy, now }) => {
      const a = stride * Math.PI * 2, run = pace * (jump === null ? 1 : 0) * (1 - low), bad = hurt < 0.9 ? Math.sin((hurt / 0.9) * Math.PI) : 0, idle = 1 - pace, glad = joy > 0.15 && joy < 1.1 && jump === null && !low ? Math.sin(((joy - 0.15) / 0.95) * Math.PI) : 0;
      all.position.set(0, y + STAND - 0.045 * run - low * 0.74 + Math.abs(Math.sin(a)) * 0.075 * run - bad * 0.1, low * -0.3); hip.rotation.set(low * 0.72 - bad * 0.25, Math.sin(a) * 0.1 * run, -lean * 0.2 + Math.sin(hurt * 24) * bad * 0.06);
      upper.rotation.set(-0.13 * run - 0.05 * pace - bad * 0.45 - (jump !== null ? 0.22 : 0) + low * -0.12 + Math.sin(now * 1.9) * 0.008 * idle, -Math.sin(a) * 0.24 * run, -lean * 0.08); head.rotation.set(0.1 * run - low * 0.7 + bad * 0.2, Math.sin(a) * 0.13 * run - lean * 0.25, 0);
      legs.forEach((l, i) => {
        const p = a + (i ? Math.PI : 0), s = Math.sin(p), c = Math.cos(p);
        l.up.rotation.x = jump !== null ? (i ? 1.25 : -0.35) : low ? low * (i ? 1.15 : 0.78) : (0.22 + s * 0.8) * run; l.low.rotation.x = jump !== null ? (i ? -1.35 : -1.15) : low ? low * (i ? -0.95 : -0.08) : -(0.24 + 1.5 * Math.max(0, c * 0.85 + 0.2 - s * 0.35)) * run - 0.03; l.foot.rotation.x = jump !== null ? -0.3 : low ? 0 : (-0.35 * Math.max(0, -s) + 0.2 * Math.max(0, s)) * run; l.up.rotation.z = (i ? 1 : -1) * 0.02;
      });
      arms.forEach((m, i) => {
        const s = Math.sin(a + (i ? Math.PI : 0)), k = i ? 1 : -1, hand = i ? glad : 0;
        m.up.rotation.x = jump !== null ? (i ? 0.5 : 0.9) : low ? low * (i ? -1.1 : 0.7) : -s * 0.85 * run - 0.12 + hand * 3; m.low.rotation.x = jump !== null ? 1.1 : low ? 0.5 : (1.55 + s * -0.25) * run * (1 - hand) + 0.12 + hand * 0.35; m.up.rotation.z = k * (0.14 + (jump !== null ? 0.45 : 0) + low * 0.12 + bad * 0.5); m.up.rotation.y = -k * 0.2 * run;
      });
    },
  };
}
