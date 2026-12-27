import * as T from 'three';
import { clamp, ease, group, mesh, type Kit, type Pal } from './kit';
import type { Stage } from './stage';

// Pop-ups in its grown-up look: an old arcade machine, red outside and green inside, in a dark room. Moles come up
// through its holes, each holding a word, and a soft hammer comes down on the one that is tapped. Only what is seen:
// who comes up and when is in popup.ts, the same for both looks.

const HALF = 4.05, BACK = -3.5, FRONT = 3.75, REST = [3.55, 0.42, 0] as const;
const metal = (kit: Kit) => kit.keep(new T.MeshPhysicalMaterial({ color: '#e0ab57', metalness: 1, roughness: 0.24, envMapIntensity: 4 }));

/** The machine and the room behind it. Its hammer. */
export function machine(stage: Stage, holes: [number, number][], calm: boolean) {
  const { scene, kit } = stage, still = new T.Group(), wide = HALF * 2, deep = FRONT - BACK, mid = (FRONT + BACK) / 2;
  scene.background = new T.Color('#100a10');
  stage.light('#ffe6c4', 2.3, [-4, 12, 7], '#b9a2c8', '#3b2418', 0.95, 12);
  room(stage); playfield(stage, holes);
  const red = kit.mat('#8c1f2f', { rough: 0.25, coat: 1 }), brass = metal(kit), rubber = kit.mat('#1a1517', { rough: 0.6, coat: 0.3 }), pit = kit.mat('#080607', { rough: 1, coat: 0 });
  holes.forEach(([x, z], i) => {
    const pad = mesh(kit.ring(1.07, 0.12), rubber, x, 0.05, z), trim = mesh(kit.ring(0.95, 0.06), brass, x, 0.07, z), dark = mesh(kit.cyl(1.05, 1.05, 0.03, 48), pit, x, 0.014, z);
    pad.rotation.x = trim.rotation.x = Math.PI / 2; dark.castShadow = false; still.add(pad, trim, dark);
    // Its number, for the keyboard.
    still.add(mesh(kit.cyl(0.25, 0.27, 0.08, 32), brass, x + 1.14, 0.04, z + 0.78));
    const n = kit.words(String(i + 1), 1, '#2a1a10'); n.scale.setScalar(0.36); n.position.set(x + 1.14, 0.09, z + 0.78); n.rotation.x = -Math.PI / 2; scene.add(n);
  });
  for (const s of [-1, 1]) still.add(mesh(kit.box(0.5, 1.5, deep + 0.5, 0.16), red, s * (HALF + 0.24), -0.36, mid), mesh(kit.box(0.1, 0.06, deep + 0.4, 0.03), brass, s * (HALF + 0.24), 0.41, mid));
  still.add(mesh(kit.box(wide + 0.98, 1.6, 0.6, 0.18), red, 0, -0.42, FRONT + 0.3), mesh(kit.box(wide + 0.9, 0.06, 0.1, 0.03), brass, 0, 0.4, FRONT + 0.3));
  // The back of it, low enough that a word in the back row stands out against it.
  still.add(mesh(kit.box(wide + 0.98, 2.5, 0.5, 0.2), red, 0, 0.45, BACK - 0.26));
  for (const y of [0.28, 1.3]) still.add(mesh(kit.box(wide + 0.2, 0.09, 0.12, 0.04), brass, 0, y, BACK + 0.02));
  scene.add(kit.bake(still));
  for (const s of [-1, 1]) { const l = new T.PointLight('#ffb070', 26, 13, 1.7); l.position.set(s * 6, 4, -1); scene.add(l); }
  return hammer(stage, brass, calm);
}

/** The green top, painted: rays from the middle, and a cream ring round every hole. */
function playfield({ kit, scene }: Stage, holes: [number, number][]) {
  const w = kit.fine ? 2048 : 1024, u = w / (HALF * 2), h = Math.round((FRONT - BACK) * u), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, X = (x: number) => (x + HALF) * u, Z = (z: number) => (z - BACK) * u;
  g.fillStyle = '#1f5a55'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(X(0), Z(0.05)); g.fillStyle = '#2a6d66';
  for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(u * 9, -u * 1.18); g.lineTo(u * 9, u * 1.18); g.closePath(); g.fill(); g.rotate(Math.PI / 6); }
  g.restore();
  for (const [x, z] of holes) { g.beginPath(); g.arc(X(x), Z(z), u * 1.42, 0, 7); g.fillStyle = '#f1dfbd'; g.fill(); g.beginPath(); g.arc(X(x), Z(z), u * 1.33, 0, 7); g.lineWidth = u * 0.05; g.strokeStyle = '#8c1f2f'; g.stroke(); }
  g.strokeStyle = '#e8c078'; g.lineWidth = u * 0.05; g.strokeRect(u * 0.22, u * 0.22, w - u * 0.44, h - u * 0.44);
  const map = kit.keep(new T.CanvasTexture(c)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const top = mesh(kit.keep(new T.PlaneGeometry(HALF * 2, FRONT - BACK)), kit.keep(new T.MeshPhysicalMaterial({ map, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.6 })), 0, 0.005, (FRONT + BACK) / 2);
  top.rotation.x = -Math.PI / 2; top.castShadow = false; scene.add(top);
}

/** Soft lights far behind the machine, as in a busy room at night. */
function room({ kit, scene }: Stage) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#120b12'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 46; i++) { const x = kit.rr(0, 1024), y = kit.rr(0, 512), r = kit.rr(16, 58), k = g.createRadialGradient(x, y, 0, x, y, r), col = ['#ff9a4a', '#e0506a', '#4a9fb0', '#f0c27c'][i % 4]; k.addColorStop(0, col + '66'); k.addColorStop(0.75, col + '3a'); k.addColorStop(1, col + '00'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const map = kit.keep(new T.CanvasTexture(c)); map.colorSpace = T.SRGBColorSpace;
  const o = new T.Mesh(kit.keep(new T.PlaneGeometry(56, 28)), kit.keep(new T.MeshBasicMaterial({ map, fog: false }))); o.position.set(0, -9, -13); o.rotation.x = -0.63; scene.add(o);
}

/** Seconds until the hammer is on the mole: the sound, the sparks and the flat mole all come then. */
export const LANDS = 0.07;
/** The soft hammer. It lies on the machine, comes down on a mole and goes back. */
function hammer({ kit, scene }: Stage, brass: T.Material, calm: boolean) {
  const g = new T.Group(), head = mesh(kit.cap(0.36, 0.5, 28), kit.mat('#2b2326', { rough: 0.7, coat: 0.2 })), stick = mesh(kit.cap(0.085, 1.9, 16), kit.mat('#a8713f', { rough: 0.45, coat: 0.7 }), 0, 0, 1.2);
  head.rotation.z = Math.PI / 2; stick.rotation.x = Math.PI / 2; g.add(head, stick);
  for (const s of [-1, 1]) { const b = mesh(kit.ring(0.365, 0.035), brass, s * 0.25, 0, 0); b.rotation.y = Math.PI / 2; g.add(b); }
  g.scale.setScalar(0.72); scene.add(g);
  const to = new T.Vector3(), rest = new T.Vector3(...REST), lie = () => { g.position.copy(rest); g.rotation.set(0, 0.24, 0); };
  let q = 9; lie();
  return {
    /** Down on the mole whose head is here. */
    hit: (x: number, y: number, z: number) => { if (calm) return; to.set(x, y, z); q = 0; },
    /** How far down it presses the mole under it now, 0 to 1. */
    tick: (dt: number) => {
      if (q > 0.7) return 0;
      q += dt; if (q > 0.7) { lie(); return 0; }
      // It is over the mole at once, down after LANDS, a moment there, and back.
      const over = Math.min(1, 0.55 + q / 0.05), back = ease((q - 0.24) / 0.42), high = q < LANDS ? 1 - (q / LANDS) ** 2 : 0;
      g.position.lerpVectors(rest, to, over * (1 - back)); g.position.y += high * 1.1 + Math.sin(back * Math.PI) * 0.9;
      g.rotation.set(high * 1.1, 0.24 * (1 - over * (1 - back)), 0);
      return q < LANDS - 0.02 ? 0 : clamp(1 - (q - LANDS) / 0.24, 0, 1);
    },
  };
}

/** The mole that comes up: moulded and shiny, its hands on top of its board. About 1.5 high, as our friends are. */
export function mole(kit: Kit, i: number): Pal {
  const g = new T.Group(), fur = kit.mat(['#7a4b30', '#6b4029', '#86563a', '#744630', '#7f5035'][i % 5], { rough: 0.24, coat: 1 }), face = kit.mat('#e2b994', { rough: 0.4, coat: 0.7 }), black = kit.toy('#17131a', { rough: 0.08 }), white = kit.mat('#fffaf0', { rough: 0.4, coat: 0.6 });
  g.add(mesh(kit.cap(0.47, 0.62, 36), fur, 0, 0.68, 0, [1, 1, 0.92]), mesh(kit.sph, face, 0, 0.98, 0.33, [0.27, 0.2, 0.2]), mesh(kit.sph, kit.toy('#e0657a', { rough: 0.15 }), 0, 1.07, 0.54, [0.095, 0.075, 0.07]));
  for (const s of [-1, 1]) {
    g.add(mesh(kit.sph, white, s * 0.165, 1.245, 0.335, [0.1, 0.115, 0.06]), mesh(kit.sph, black, s * 0.15, 1.235, 0.385, [0.05, 0.062, 0.03]), mesh(kit.ball, white, s * 0.15 + 0.018, 1.262, 0.413, 0.014));
    g.add(mesh(kit.sph, fur, s * 0.42, 1.27, -0.04, [0.11, 0.11, 0.07]), mesh(kit.ball, face, s * 0.43, 1.27, 0.02, [0.06, 0.06, 0.03]));
    const brow = mesh(kit.cap(0.022, 0.13, 8), black, s * 0.17, 1.42, 0.34); brow.rotation.z = Math.PI / 2 - s * 0.2; g.add(brow);
    for (const k of [-1, 0, 1]) { const w = mesh(kit.cap(0.007, 0.24, 6), black, s * 0.33, 0.98 + k * 0.045, 0.42); w.rotation.set(0, -s * 0.4, Math.PI / 2 + s * k * 0.2); w.castShadow = false; g.add(w); }
    // Its hands, at the corners of the board, clear of the word.
    g.add(mesh(kit.sph, face, s * 0.8, 0.845, 0.56, [0.115, 0.075, 0.1])); for (const k of [-1, 0, 1]) g.add(mesh(kit.cap(0.032, 0.05, 8), face, s * 0.8 + k * 0.066, 0.815, 0.655));
    g.add(mesh(kit.box(0.075, 0.12, 0.04, 0.015), white, s * 0.042, 0.83, 0.475));
  }
  // It answers the same calls as our friends in the other look.
  return Object.assign(group(kit.bake(g)), { arms: () => {}, look: () => {}, blink: () => {} }) as Pal;
}
