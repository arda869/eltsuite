import * as T from 'three';
import { SAFARI } from '../places';
import { glowing, lamp, metal, wet } from './adult';
import { group, mesh, type Kit, type Sign, type V3 } from './kit';
import type { Beast, SafariSet } from './safari';
import type { Stage } from './stage';

// Sound safari's grown-up look: a city at night, trams with a word on the board on their roof, and a camera on its
// tripod. Everything stands and moves where the animals do.

const F = SAFARI.ground, COATS = [['#8f2a33', '#f1e2c6'], ['#1f5f4e', '#f1e2c6'], ['#23406b', '#e9e4d8'], ['#b3782a', '#f6ecd6'], ['#5b3560', '#f1e2c6'], ['#2b6470', '#f1e2c6']];

/** A short old tram, 3.5 long and 2.6 high, the same from both sides, going along x. */
function tram(kit: Kit, coat: string, trim: string): Beast {
  const body = kit.mat(coat, { rough: 0.3, coat: 1 }), cream = kit.mat(trim, { rough: 0.45, coat: 0.7 }), dark = kit.mat('#1d2030', { rough: 0.6 }), warm = glowing(kit, '#ffd49a', 0.75), brass = metal(kit, '#d8a552', 0.3), still = new T.Group(), L = 3.3;
  still.add(mesh(kit.box(L, 0.86, 1.5, 0.12), body, 0, 0.86, 0), mesh(kit.box(L + 0.04, 0.1, 1.54, 0.04), cream, 0, 1.31, 0), mesh(kit.box(L - 0.06, 0.86, 1.42, 0.06), body, 0, 1.76, 0), mesh(kit.box(L + 0.24, 0.14, 1.66, 0.07), cream, 0, 2.25, 0), mesh(kit.box(L - 0.7, 0.2, 0.86, 0.06), cream, 0, 2.4, 0), mesh(kit.box(L - 0.76, 0.09, 0.9, 0.02), warm, 0, 2.39, 0), mesh(kit.box(2.1, 0.26, 1.2, 0.05), dark, 0, 0.36, 0));
  for (const s of [-1, 1]) {
    // Windows with people behind them, a line along the side, and steps at each end.
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.6; still.add(mesh(kit.box(0.5, 0.64, 0.05, 0.05), warm, x, 1.77, s * 0.715)); if ((i + (s > 0 ? 0 : 1)) % 2 === 0) still.add(mesh(kit.sph, dark, x + 0.03, 1.72, s * 0.742, [0.085, 0.105, 0.012]), mesh(kit.box(0.28, 0.17, 0.02, 0.008), dark, x + 0.03, 1.54, s * 0.742)); }
    still.add(mesh(kit.box(L - 0.5, 0.025, 0.02, 0.005), brass, 0, 1.12, s * 0.755), mesh(kit.box(L - 0.5, 0.025, 0.02, 0.005), brass, 0, 0.62, s * 0.755), mesh(kit.box(0.42, 0.07, 1.3, 0.02), dark, s * (L / 2 - 0.1), 0.4, 0), mesh(kit.box(0.04, 0.6, 1, 0.02), warm, s * (L / 2 - 0.035), 1.77, 0), mesh(kit.cap(0.05, 1.1, 8), dark, s * (L / 2 + 0.1), 0.46, 0));
    still.children[still.children.length - 1].rotation.x = Math.PI / 2;
  }
  const pole = mesh(kit.cap(0.022, 0.9, 6), dark, -0.35, 2.72, 0); pole.rotation.z = 0.9; still.add(pole);
  const shell = group(kit.bake(still), mesh(kit.sph, glowing(kit, '#fff3d8', 2.4), L / 2 + 0.03, 0.9, 0, [0.07, 0.13, 0.13]), mesh(kit.sph, glowing(kit, '#ff5a4a', 1.2), -L / 2 - 0.02, 0.75, 0.4, 0.06));
  shell.children[1].castShadow = shell.children[2].castShadow = false;
  const iron = metal(kit, '#8d93a6', 0.35), tyre = kit.ring(0.27, 0.05), spoke = kit.box(0.5, 0.06, 0.05, 0.01);
  const wheels = [-0.72, 0.72].flatMap((x) => [-0.6, 0.6].map((z) => { const g = group(mesh(tyre, iron), mesh(spoke, iron), mesh(spoke, iron), mesh(kit.sph, iron, 0, 0, 0, [0.08, 0.08, 0.05])); g.children[2].rotation.z = Math.PI / 2; g.position.set(x, 0.32, z); return g; }));
  const out = group(shell, ...wheels) as Beast;
  out.turn = (to) => { out.rotation.y = to === 1 ? 0 : Math.PI; };
  out.nod = (v) => { shell.rotation.x = v * 0.09; };
  out.step = (t, still) => { wheels.forEach((w) => { w.rotation.z = -t * 3.2; }); shell.position.y = still ? 0 : Math.sin(t * 8) * 0.006; };
  return out;
}

export function street(stage: Stage): SafariSet {
  const { scene, kit } = stage; stage.cam.layers.enable(1);
  // Just after sunset, with a pale sky and warm brick, not a blue and purple night.
  scene.add(kit.sky('#5f8fb0', '#a9c4cc', '#ffd2a0', { dir: [0.2, 0.02, -1], color: '#ffc68a', power: 0.5 })); scene.fog = new T.Fog('#d9c3a8', 26, 90);
  stage.light('#ffe9cf', 2.1, [-5, 9, 9], '#dfe9ee', '#7a6a58', 1.25, 14);
  wet(stage, 90, 26, F, 4, '#4a4f55', 0.35);
  const far = new T.Group(), pave = kit.mat('#9a9286', { rough: 0.85, coat: 0 }), frame = kit.mat('#20223a', { rough: 0.7 }), rail = kit.mat('#a9b6d8', { rough: 0.25 });
  far.add(mesh(kit.box(90, 0.3, 5, 0.05), pave, 0, F + 0.1, -6.8));
  for (const z of [-0.6, 0.6]) far.add(mesh(kit.box(90, 0.02, 0.08, 0.005), rail, 0, F + 0.03, z));
  // Houses with shops under them, some windows lit.
  const walls = ['#a8684e', '#c9a27a', '#8f5a48', '#b98a64', '#d3b48c', '#9c7a62'], lit = ['#ffc98a', '#ffdca8', '#ffb06a'].map((c) => glowing(kit, c, 0.4)), off = kit.mat('#1c2340', { rough: 0.2, coat: 0.8 }), win = kit.box(0.62, 0.95, 0.06, 0.01), sill = kit.box(0.78, 0.07, 0.16, 0.01);
  for (let i = 0, x = -24; x < 24; i++) {
    const w = kit.rr(3.4, 4.8), h = kit.rr(9, 14.5), z = -10.4 + kit.rr(-0.4, 0.4), cx = x + w / 2, front = z + 1.52, n = Math.floor((w - 0.5) / 1.02);
    far.add(mesh(kit.box(w - 0.06, h, 3, 0.04), kit.mat(walls[i % walls.length], { rough: 0.95, coat: 0 }), cx, F + h / 2, z), mesh(kit.box(w + 0.1, 0.22, 3.3, 0.03), frame, cx, F + h, z));
    for (let r = 0; r < Math.floor((h - 3.4) / 1.6); r++) for (let k = 0; k < n; k++) { const px = cx + (k - (n - 1) / 2) * 1.02, py = F + 3.75 + r * 1.6; far.add(mesh(win, kit.r() > 0.6 ? lit[Math.floor(kit.r() * 3)] : off, px, py, front), mesh(sill, frame, px, py - 0.53, front + 0.05)); }
    far.add(mesh(kit.box(w - 0.7, 1.75, 0.08, 0.02), glowing(kit, ['#ffb870', '#ffe0b0', '#8fd8e0', '#ff9c86'][i % 4], 0.5), cx, F + 1.25, front + 0.02), mesh(kit.box(w - 0.45, 0.16, 0.9, 0.04), kit.mat(['#8c2f39', '#1f5a5e', '#c08a3a', '#3a3f7a'][i % 4]), cx, F + 2.35, front + 0.45));
    for (let k = 1; k < 4; k++) far.add(mesh(kit.box(0.07, 1.8, 0.12, 0.01), frame, cx + (k / 4 - 0.5) * (w - 0.7), F + 1.25, front + 0.05));
    x += w;
  }
  for (const x of [-10.5, -3.4, 3.7, 10.8]) { far.add(mesh(kit.cyl(0.05, 0.08, 6.2, 12), frame, x, F + 3.1, -5.2)); const b = mesh(kit.sph, glowing(kit, '#ffe2b0', 1.5), x, F + 6.35, -5.2, 0.2); b.castShadow = false; scene.add(b); if (Math.abs(x) < 5) lamp(stage, '#ffc583', 20, [x, F + 6, -4.6], 11); }
  scene.add(kit.bake(far));
  // On a phone held upright, half of the trams cross a bridge of arches behind the others.
  const lane = SAFARI.tall.lanes[1], top = F + lane.up, bridge = new T.Group(), brick = kit.mat('#5a4350', { rough: 0.95, coat: 0 }), stone = kit.mat('#8a7a86', { rough: 0.9, coat: 0 });
  bridge.add(mesh(kit.box(70, 0.5, 2.6, 0.03), brick, 0, top - 0.32, lane.z), mesh(kit.box(70, 0.12, 2.8, 0.03), stone, 0, top - 0.06, lane.z));
  for (let i = -9; i <= 9; i++) { const x = i * 3.1; bridge.add(mesh(kit.box(0.62, lane.up, 2.4, 0.03), brick, x, F + lane.up / 2 - 0.3, lane.z), mesh(kit.box(0.76, 0.12, 2.6, 0.03), stone, x, F + 1, lane.z)); const a = mesh(kit.ring(1.24, 0.09, Math.PI), stone, x + 1.55, F + 1, lane.z + 1.22, [1, 1.08, 0.6]); bridge.add(a); }
  for (const z of [-0.55, 0.55]) bridge.add(mesh(kit.box(70, 0.03, 0.08, 0.005), rail, 0, top + 0.01, lane.z + z));
  const arches = kit.bake(bridge); scene.add(arches);
  // A camera on its tripod, seen from behind as it looks at the trams.
  const guide = new T.Group(), cam = new T.Group(), black = kit.mat('#23262f', { rough: 0.5, coat: 0.3 }), grey = metal(kit, '#9aa0ad', 0.3), strap = kit.mat('#8a5a3a', { rough: 0.8 });
  const lens = mesh(kit.cyl(0.17, 0.19, 0.42, 28), black, 0.02, 0, -0.32), hood = mesh(kit.ring(0.18, 0.022), grey, 0.02, 0, -0.52), wheel = mesh(kit.cyl(0.075, 0.075, 0.07, 20), grey, 0.27, 0.27, 0); lens.rotation.x = Math.PI / 2;
  cam.add(kit.bake(group(mesh(kit.box(0.82, 0.5, 0.3, 0.07), black), mesh(kit.box(0.3, 0.17, 0.27, 0.05), black, 0, 0.31, 0), mesh(kit.box(0.83, 0.05, 0.305, 0.02), grey, 0, 0.2, 0), mesh(kit.box(0.14, 0.36, 0.1, 0.04), strap, 0.33, -0.03, 0.14), mesh(kit.cyl(0.05, 0.05, 0.05, 16), grey, -0.28, 0.27, 0), lens, hood, wheel)), mesh(kit.box(0.46, 0.31, 0.02, 0.01), glowing(kit, '#7fb4d8', 0.35), -0.08, -0.03, 0.155)); cam.position.y = 1.12;
  guide.add(cam, mesh(kit.cyl(0.05, 0.06, 0.3, 14), grey, 0, 0.75, 0));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.52, l = mesh(kit.cap(0.03, 0.72, 8), black, Math.cos(a) * 0.17, 0.33, Math.sin(a) * 0.17); l.rotation.set(Math.sin(a) * -0.42, 0, Math.cos(a) * 0.42); guide.add(l); }
  scene.add(guide);
  let way = 0, turn = 0;
  const post = kit.cyl(0.045, 0.045, 1.5, 10), wood = kit.box(SAFARI.sign.w + 0.12, SAFARI.sign.h + 0.12, 0.14, 0.05), face = kit.box(SAFARI.sign.w - 0.08, SAFARI.sign.h - 0.08, 0.05, 0.03);
  return {
    beasts: COATS.map(([a, b]) => tram(kit, a, b)), size: (_i, tall) => (tall ? 0.98 : 1.12),
    // The board on the roof: a lit face in a dark frame. The wet street doesn't show it: a word upside down would be in the way.
    sign: () => { const word = kit.words('', SAFARI.sign.w / SAFARI.sign.h, '#1d1a26'), sign = group(mesh(wood, kit.mat('#2a2433', { rough: 0.5 })), mesh(face, glowing(kit, '#fff0d2', 0.32), 0, 0, 0.06), word) as Sign; word.scale.setScalar(SAFARI.sign.w); word.position.z = 0.1; word.renderOrder = 2; sign.say = (s, i, most) => word.set(s, i, undefined, most); sign.size = [SAFARI.sign.w, SAFARI.sign.h]; sign.traverse((o) => o.layers.set(1)); return group(sign, mesh(post, grey, -0.95, -0.9, -0.12), mesh(post, grey, 0.95, -0.9, -0.12)); },
    faded: '#a99e8f', yaw: -0.5, confetti: ['#f0c27c', '#f3e2c4', '#d98f63', '#6fb0b8'],
    photo: { paper: '#faf7f0', back: '#2c3a72', ground: '#3b4260', light: '#ffd9a0', ink: '#241f1c' },
    stand: () => { const { tall } = stage, f = stage.point(tall ? 0.15 : 0.075, 0.95, { z: 3.4 }); arches.visible = tall; guide.position.copy(f); guide.scale.setScalar(tall ? 0.95 : 0.95); },
    face: (to) => { way = to; },
    tick: (now, calm) => { turn += ((-way * 0.32) - turn) * (calm ? 1 : 0.06); cam.rotation.y = turn + (calm ? 0 : Math.sin(now * 0.7) * 0.03); },
  };
}
export const streetLook = { glow: [0.3, 0.45, 1.25] as V3, around: 0.18 };
