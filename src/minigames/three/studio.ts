import * as T from 'three';
import { DRUMS } from '../places';
import { glowing, lamp, metal, spot } from './adult';
import type { DrumSet } from './drums';
import { ease, group, mesh, type V3 } from './kit';
import type { Stage } from './stage';

// Stress drums' grown-up look: a recording studio with a snare and a floor tom, sticks, a cymbal and a microphone.
// The drums stand where the young ones do and are as large.

const F = DRUMS.floor;
export function studio(stage: Stage): DrumSet {
  const { scene, kit } = stage;
  scene.background = new T.Color('#0d0a0c'); scene.fog = new T.Fog('#120d10', 20, 46);
  stage.light('#aab4ff', 0.55, [-7, 9, 8], '#8a7a9a', '#2a1a14', 0.6, 12);
  spot(stage, '#ffd2a0', 250, [-3.5, 9.5, 8], [-0.6, F + 1, 0.6], 0.5, 0.75); spot(stage, '#ffb27a', 120, [8, 8, 2], [1.8, F + 1.4, 1], 0.45, 0.8, kit.fine); if (kit.fine) spot(stage, '#7f8cff', 80, [-10, 6, -3], [-2.4, F + 1, 1], 0.42, 0.9, false);
  // Boards, a rug, and a wall of wooden slats lit from behind.
  const room = new T.Group(), slat = ['#6b4128', '#7a4b2e', '#5d3822'].map((c) => kit.mat(c, { rough: 0.55, coat: 0.35 })), dark = kit.mat('#17110f', { rough: 0.95, coat: 0 }), plank = kit.box(0.78, 0.1, 26, 0.015), strip = kit.box(0.2, 22, 0.42, 0.02);
  for (let i = 0; i < 40; i++) room.add(mesh(plank, kit.mat(['#3c241a', '#452a1d', '#341f17'][i % 3], { rough: 0.38, coat: 0.6 }), (i - 20) * 0.8, F - 0.05, 1));
  room.add(mesh(kit.box(60, 24, 0.2, 0.01), dark, 0, F + 11, -6.4));
  for (let i = 0; i < 84; i++) { const x = Math.abs(i - 41.5); if (x <= 20 || x >= 23) room.add(mesh(strip, slat[(i * 7) % 3], (i - 41.5) * 0.36, F + 10.6, -6)); }
  scene.add(kit.bake(room));
  for (const s of [-1, 1]) { const tube = mesh(kit.box(0.1, 20, 0.08, 0.02), glowing(kit, '#ff9a4a', 1.5), s * 7.75, F + 10, -6.1); tube.castShadow = false; scene.add(tube); lamp(stage, '#ff8f3e', 24, [s * 7.75, F + 3.2, -5], 10); if (kit.fine) lamp(stage, '#ff8f3e', 14, [s * 7.75, F + 7.5, -5], 9); }
  scene.add(mesh(kit.cyl(5.7, 5.7, 0.05, 72), kit.mat('#5b1f28', { rough: 1, coat: 0, sheen: '#ff9f8a' }), 0, F + 0.03, 0.8));
  for (const [r, c, t] of [[5.35, '#c99a4e', 0.035], [4.9, '#c99a4e', 0.018], [3.2, '#21394a', 0.05]] as const) { const o = mesh(kit.ring(r, t), kit.mat(c, { rough: 0.9, coat: 0 }), 0, F + 0.05, 0.8, [1, 1, 0.3]); o.rotation.x = Math.PI / 2; scene.add(o); }
  const chrome = metal(kit, '#dfe3ea', 0.16), brass = metal(kit, '#e2ab4f', 0.26), black = metal(kit, '#3a3a44', 0.45), wood = kit.mat('#e3b981', { rough: 0.5 });
  const cym = mesh(kit.cyl(0.25, 1.55, 0.13, 72), brass, -5.25, 0.75, -1.8); cym.rotation.set(0.24, 0, 0.16);
  scene.add(cym, mesh(kit.sph, brass, -5.26, 0.83, -1.78, [0.28, 0.16, 0.28]), mesh(kit.cap(0.045, 4.1, 10), chrome, -5.2, F + 2, -1.85));
  for (let i = 0; i < 3; i++) { const a = i * 2.1, l = mesh(kit.cap(0.035, 1.3, 8), chrome, -5.2 + Math.cos(a) * 0.45, F + 0.45, -1.85 + Math.sin(a) * 0.45); l.rotation.set(Math.sin(a) * -0.8, 0, Math.cos(a) * 0.8); scene.add(l); }
  // The microphone: a stand with an arm on it, and a clip at the end of the arm that holds the microphone by its body.
  const top = new T.Vector3(6.35, 1.45, -0.6), tip = new T.Vector3(5.3, 0.86, -0.35), along = tip.clone().sub(top).normalize(), tail = top.clone().addScaledVector(along, -0.95), up = new T.Vector3(0, 1, 0);
  const rod = (a: T.Vector3, b: T.Vector3, r: number, m: T.Material) => { const o = mesh(kit.cap(r, a.distanceTo(b), 12), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); return o; };
  const foot = new T.Vector3(top.x, F + 0.1, top.z), knob = mesh(kit.cyl(0.11, 0.11, 0.2, 24), black, top.x, top.y, top.z + 0.06), stand = new T.Group(); knob.rotation.x = Math.PI / 2;
  const mic = group(mesh(kit.cyl(0.17, 0.115, 0.95, 32), black, 0, -0.5, 0), mesh(kit.cyl(0.215, 0.17, 0.12, 32), black, 0, 0.02, 0), mesh(kit.ring(0.216, 0.025), chrome, 0, 0.09, 0), mesh(kit.sph, metal(kit, '#b9bdc6', 0.5), 0, 0.26, 0, [0.235, 0.25, 0.235]), mesh(kit.ring(0.237, 0.016), chrome, 0, 0.26, 0), mesh(kit.cyl(0.19, 0.18, 0.24, 28), kit.mat('#141217', { rough: 0.85, coat: 0 }), 0, -0.42, 0), mesh(kit.cyl(0.06, 0.06, 0.16, 16), chrome, 0, -1.02, 0));
  for (const i of [2, 4]) mic.children[i].rotation.x = Math.PI / 2;
  // It points down at the drums, and its clip (0.42 behind the head) is where the arm ends.
  const aim = new T.Vector3(-0.8, -0.5, 0.42).normalize(); mic.quaternion.setFromUnitVectors(up, aim); mic.position.copy(tip).addScaledVector(aim, 0.42).add(new T.Vector3(0, -0.24, 0));
  const lead = mic.position.clone().addScaledVector(aim, -1.08), cable = new T.CatmullRomCurve3([lead, lead.clone().add(new T.Vector3(0.3, -0.12, 0)), new T.Vector3(top.x - 0.1, 0.1, top.z + 0.12), new T.Vector3(top.x + 0.07, -0.9, top.z + 0.07), new T.Vector3(top.x + 0.06, F + 0.4, top.z + 0.08), new T.Vector3(top.x + 0.5, F + 0.05, top.z + 0.75), new T.Vector3(top.x + 2.4, F + 0.05, top.z + 0.5)]);
  stand.add(rod(foot, top, 0.045, black), rod(tail, tip, 0.035, black), mesh(kit.sph, black, tip.x, tip.y - 0.03, tip.z, 0.075), rod(tip, tip.clone().add(new T.Vector3(0, -0.14, 0)), 0.04, black), rod(tail, tail.clone().addScaledVector(along, 0.3), 0.1, black), knob, mesh(kit.cyl(0.62, 0.68, 0.1, 48), black, top.x, F + 0.1, top.z), mesh(kit.keep(new T.TubeGeometry(cable, 90, 0.026, 8)), kit.mat('#141217', { rough: 0.7, coat: 0 })), mic); scene.add(kit.bake(stand));
  // Glass lamps on long wires over everything: a clear bulb with its wire glowing in it, in a brass holder.
  const string = new T.Group(), lamps: T.Object3D[] = [], wire = glowing(kit, '#ffb14a', 3.2), pear = kit.keep(new T.LatheGeometry([[0.14, 0], [0.15, 0.06], [0.2, 0.15], [0.3, 0.27], [0.355, 0.42], [0.345, 0.55], [0.28, 0.67], [0.17, 0.745], [0.07, 0.775], [0, 0.78]].map(([x, y]) => new T.Vector2(x, y)), 40));
  const clear = kit.keep(new T.MeshPhysicalMaterial({ color: '#ffe2b4', transparent: true, opacity: 0.22, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3, depthWrite: false, side: T.DoubleSide })), holder = new T.Group(), post = kit.mat('#4a3a2a', { rough: 0.4, coat: 0.6 });
  const zig = kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => new T.Vector3(-0.17 + (k / 8) * 0.34, k % 2 ? 0.52 : 0.31, 0)), false, 'catmullrom', 0.35), 80, 0.02, 8));
  holder.add(mesh(kit.cyl(0.16, 0.19, 0.2, 28), brass, 0, -0.06, 0), mesh(kit.cyl(0.19, 0.12, 0.2, 28), brass, 0, -0.26, 0), mesh(kit.cyl(0.05, 0.05, 0.12, 14), brass, 0, -0.4, 0), mesh(kit.cap(0.018, 14, 6), black, 0, -7.4, 0), mesh(kit.cyl(0.035, 0.06, 0.2, 12), post, 0, 0.09, 0));
  for (const y of [-0.12, -0.06, 0]) { const r = mesh(kit.ring(0.178, 0.018), brass, 0, y, 0); r.rotation.x = Math.PI / 2; holder.add(r); }
  for (const s of [-1, 1]) { const p = mesh(kit.cap(0.011, 0.24, 6), post, s * 0.105, 0.2, 0); p.rotation.z = -s * 0.5; holder.add(p); }
  const held = kit.bake(holder);
  for (const [x, y] of [[-6.4, 3.95], [-3.6, 4.35], [-1.3, 3.85], [1.1, 4.25], [3.6, 3.8], [6.3, 4.25]]) {
    const glass = mesh(pear, clear), glow = mesh(zig, wire), one = group(held.clone(), glow, glass); glass.castShadow = glow.castShadow = false; glass.renderOrder = 1;
    // It hangs, so it is upside down.
    one.rotation.set(Math.PI, 0.55 * Math.sin(x * 2), 0); one.scale.setScalar(0.72); one.position.set(x, y + 0.3, -2.4); lamps.push(one); string.add(one);
  }
  scene.add(string);
  const strong = kit.cap(0.3, 1.9, 14), light = kit.cap(0.42, 0.75, 14);
  return {
    string, lamps,
    // A shell with its hoops, rods and legs, its skin as high as the young drum's.
    drum: (big) => {
      const { r, h } = big ? DRUMS.wide.big : DRUMS.wide.small, low = big ? 0.32 : 0.62, p = new T.Group(), tall = h - low, shell = kit.keep(new T.MeshPhysicalMaterial({ color: big ? '#8a1f2b' : '#1c6f7a', roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 3 }));
      p.add(mesh(kit.cyl(r, r, tall - 0.14, 72), shell, 0, low + tall / 2 - 0.07, 0));
      for (const y of [low + 0.05, h - 0.05]) { const o = mesh(kit.ring(r + 0.045, 0.055), chrome, 0, y, 0); o.rotation.x = Math.PI / 2; p.add(o); }
      const seam = mesh(kit.ring(r + 0.004, 0.02), brass, 0, low + tall / 2, 0); seam.rotation.x = Math.PI / 2; p.add(seam);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.3, x = Math.cos(a) * (r + 0.09), z = Math.sin(a) * (r + 0.09); p.add(mesh(kit.cap(0.022, tall - 0.1, 8), chrome, x, low + tall / 2, z), mesh(kit.cap(0.055, 0.15, 12), chrome, x, low + tall * 0.74, z), mesh(kit.cap(0.055, 0.15, 12), chrome, x, low + tall * 0.26, z)); }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.52, x = Math.cos(a) * (r + 0.02), z = Math.sin(a) * (r + 0.02), l = low + tall * 0.4; p.add(mesh(kit.cap(0.05, l - 0.1, 10), chrome, x, l / 2, z), mesh(kit.sph, black, x, 0.08, z, 0.1)); }
      return { parts: kit.bake(p), skin: mesh(kit.cyl(r * 0.985, r * 0.985, 0.06, 72), kit.mat('#f3eee4', { rough: 0.8, coat: 0 }), 0, h + 0.03, 0), glow: big ? '#ffb27a' : '#8fe6ee', rim: { thick: 0.026, y: h + 0.005, out: 0.06, spread: 0.04, bright: 2.2 } };
    },
    // A stick over each drum, which comes down on it.
    player: (big) => {
      const L = 2.3, stick = group(mesh(kit.cap(0.05, L - 0.2, 12), wood, 0, 0, -L / 2 + 0.05), mesh(kit.sph, wood, 0, 0, 0, [0.075, 0.075, 0.12])), grip = new T.Vector3(), rest = new T.Vector3(), tip = new T.Vector3(), way = new T.Vector3(); stick.children[0].rotation.x = Math.PI / 2; scene.add(stick);
      return {
        stand: (q) => { const s = big ? 1 : -1; rest.set(q.x + s * q.r * 0.12, F + q.h + 0.1, q.z - q.r * 0.05); grip.set(q.x + s * (q.r * 0.55 + 0.9), F + q.h + 1.15, q.z - q.r * 0.5 - 0.7); },
        say: () => {}, tick: ({ now, hit, calm }) => { const up = hit > 90 ? 1 : ease((hit - 0.07) / 0.3); tip.copy(rest); tip.y += up * (0.62 + (calm ? 0 : Math.sin(now * 2.4 + (big ? 1.6 : 0)) * 0.05)); way.copy(tip).sub(grip).normalize(); stick.position.copy(tip); stick.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), way); },
      };
    },
    // A brass plate with the drum's name.
    label: (big) => { const w = big ? 1.9 : 1.6, s = kit.words(big ? 'strong' : 'light', w / 0.52, '#ffe3b3'), g = group(mesh(kit.box(w + 0.1, 0.62, 0.06, 0.03), brass), mesh(kit.box(w, 0.52, 0.09, 0.02), kit.mat('#17120f', { rough: 0.5 })), s); s.scale.setScalar(w); s.position.z = 0.055; g.children.forEach((o) => { o.position.z += 0.14; }); return group(g); },
    // Each beat is a bar of light, like the picture of a recording.
    beat: (big) => { const b = mesh(big ? strong : light, glowing(kit, big ? '#e8703c' : '#4fb9c4', 0.55)); b.castShadow = false; return b; },
    block: (big) => ({ colour: big ? '#b5482a' : '#1f6872', round: 0.08 }), confetti: ['#e2ab4f', '#f3eee4', '#d9683c', '#4fb9c4'], tick: () => {},
  };
}
export const studioLook = { glow: [0.26, 0.45, 1.3] as V3, around: 0.14 };
