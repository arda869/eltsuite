import * as T from 'three';
import { glowing, lamp, spot } from './adult';
import { faced, fill, haze, painted, speckle, steel } from './surfaces';
import { at, group, mesh, type Kit } from './kit';
import { BELT, PARCEL, sorting, type Plan, type Yard } from './sort';
import type { Stage } from './stage';

// Speed sort for grown-ups: a parcel depot at night, with lorries at the bays. Only the looks: the belt and the lorries
// keep the places and the times of sort.ts.

const PAINT = ['#8c2430', '#1d4f7c', '#1f5f4a', '#b5761d'];
const card = (kit: Kit) => painted(kit, 512, 256, (x, w, h) => { x.fillStyle = '#b98a58'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.globalAlpha = kit.rr(0.02, 0.1); x.fillStyle = i % 2 ? '#7d5630' : '#dcb488'; x.fillRect(kit.r() * w, 0, kit.rr(1, 5), h); } x.globalAlpha = 1; speckle(kit, x, w, h, 500, ['#6e4a28', '#e0bd94'], [0.6, 2], 0.35); });

function depot(stage: Stage, { groups, rows, rowY, wide, base, cab, bed, side, at: place }: Plan): Yard {
  const { kit, scene, api } = stage, mist = haze(kit), low = rowY[rows - 1], kraft = faced(kit, card(kit), 0.85);
  scene.background = new T.Color('#0d1119'); scene.fog = new T.Fog('#141a26', 17, 40);
  stage.light('#fff1de', 1.5, [-5, 10, 11], '#a9b6d6', '#4a4038', 1, 12); fill(stage, '#ffbf85', 0.7, [8, 5, 6]);
  const dark = kit.mat('#1b212c', { rough: 0.7, coat: 0 }), frame = kit.mat('#2b3f58', { rough: 0.55 }), beam = kit.mat('#7a4327', { rough: 0.55 }), hazard = painted(kit, 256, 32, (x, w, h) => { x.fillStyle = '#17181c'; x.fillRect(0, 0, w, h); x.fillStyle = '#e0a92e'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); } }); hazard.repeat.set(30, 1);

  // Racks of parcels up to the roof.
  const rack = new T.Group(), boxes = kit.keep(new T.InstancedMesh(kit.keep(new T.BoxGeometry(1, 1, 1)), kraft, 420)), o = new T.Object3D(), tint = new T.Color(); let n = 0;
  for (let i = -7; i <= 7; i++) rack.add(mesh(kit.box(0.16, 26, 0.16, 0.01), frame, i * 2.6, 4, -6.2), mesh(kit.box(0.16, 26, 0.16, 0.01), frame, i * 2.6, 4, -8));
  for (let r = 0; r < 11; r++) {
    const y = -7.4 + r * 1.95; rack.add(mesh(kit.box(38, 0.2, 0.1, 0.01), beam, 0, y, -6.1), mesh(kit.box(38, 0.06, 2, 0.01), dark, 0, y + 0.08, -7.1));
    for (let i = -7; i < 7; i++) { let x = i * 2.6 + 0.16; const end = x + 2.28; while (x < end - 0.45 && n < 420) { const w = Math.min(end - x, kit.rr(0.55, 1.25)), h = kit.rr(0.5, 1.45); if (kit.r() > 0.12) { o.position.set(x + w / 2, y + 0.11 + h / 2, -6.85 + kit.rr(-0.1, 0.1)); o.scale.set(w - 0.05, h, 1.2); o.updateMatrix(); boxes.setMatrixAt(n, o.matrix); boxes.setColorAt(n++, tint.setScalar(kit.rr(0.2, 0.48)).multiply(new T.Color(['#ffffff', '#ffe9d0', '#e8dccb'][n % 3]))); } x += w; } }
  }
  boxes.count = n; boxes.receiveShadow = true; scene.add(kit.bake(rack), boxes);
  // Lamps under the roof, and the roof itself for a tall phone.
  const shade = kit.mat('#2a2f3a', { rough: 0.5, double: true }), cone = kit.keep(new T.CylinderGeometry(0.16, 0.62, 0.42, 28, 1, true));
  const roof = new T.Group(); for (const y of [15.6]) for (let i = -6; i <= 6; i++) roof.add(mesh(kit.box(0.14, 2.2, 0.14, 0.01), dark, i * 2.4, y, -3.6)); for (const y of [14.6, 16.7]) roof.add(mesh(kit.box(40, 0.26, 0.3, 0.02), dark, 0, y, -3.6)); for (let i = -12; i < 12; i++) { const b = mesh(kit.box(0.1, 2.6, 0.1, 0.01), dark, i * 1.2 + 0.6, 15.6, -3.6); b.rotation.z = i % 2 ? 0.52 : -0.52; roof.add(b); } scene.add(kit.bake(roof));
  for (const [x, y, z] of [[-4.4, 4.75, -3], [0, 4.9, -3.4], [4.4, 4.75, -3], [-2.4, 9.6, -3.4], [2.8, 9.2, -3.4], [0.2, 13, -3.4]]) { const bulb = mesh(kit.sph, glowing(kit, '#ffe3b8', 2.3), x, y - 0.12, z, [0.26, 0.12, 0.26]); bulb.castShadow = false; scene.add(mesh(cone, shade, x, y, z), bulb, mesh(kit.cyl(0.02, 0.02, 6, 5), dark, x, y + 3.2, z), mist('#ffc98a', 0.5, [x, y - 0.3, z + 0.3], 3.4, 2.4, true)); }
  for (const x of [-4.4, 4.4]) lamp(stage, '#ffd9ae', 22, [x, 4.2, -3], 13); lamp(stage, '#ffd9ae', 20, [0, 9, -3], 12); spot(stage, '#fff0da', 100, [0, 8.5, 11], [0, BELT + 1, 0], 0.62, 0.9, false);
  spot(stage, '#ffe9cc', 230, [-3.4, 10.5, 9], [-2.6, low + 1.4, 1], 0.42, 0.85, kit.fine); spot(stage, '#ffe9cc', 230, [3.4, 10.5, 9], [2.6, low + 1.4, 1], 0.42, 0.85, false);

  // The floor, with the bays painted on it. The further row stands on a loading bank.
  const floor = painted(kit, 1024, 1024, (x, w, h) => { x.fillStyle = '#4a4e57'; x.fillRect(0, 0, w, h); speckle(kit, x, w, h, 120, ['#383c44', '#5d626c'], [40, 130], 0.25); speckle(kit, x, w, h, 6000, ['#2f3238', '#7a808b'], [0.8, 2], 0.5); x.strokeStyle = '#2c2f36'; x.lineWidth = 3; for (const k of [0, 512]) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, h); x.moveTo(0, k); x.lineTo(w, k); x.stroke(); } }); floor.repeat.set(6, 3);
  const ground = mesh(kit.keep(new T.PlaneGeometry(60, 30)), faced(kit, floor, 0.42, { metalness: 0.15, envMapIntensity: 2 }), 0, low - 0.02, 6); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const line = kit.mat('#d6a02c', { rough: 0.7, coat: 0 }); for (const x of [-6.1, 0, 6.1]) scene.add(mesh(kit.box(0.12, 0.012, 3.4, 0.002), line, x, low, 1.1)); scene.add(mesh(kit.box(60, 0.012, 0.12, 0.002), line, 0, low, 2.8), mesh(kit.box(60, 0.012, 0.12, 0.002), line, 0, low, 6.6));
  rowY.slice(0, rows - 1).forEach((y, r) => { const z = (r - rows + 1) * 1.6; scene.add(mesh(kit.keep(new T.BoxGeometry(60, 3.2, 1.9)), faced(kit, floor, 0.8), 0, y - 1.6, z), mesh(kit.keep(new T.BoxGeometry(60, 0.2, 0.05)), faced(kit, hazard, 0.6), 0, y - 0.12, z + 0.96)); });
  // In front, for a tall phone: a pallet of parcels, a sack truck, cones.
  const wood = kit.mat('#9c7347', { rough: 0.9, coat: 0 }), pallet = (x: number, z: number, turn: number, tall: number) => {
    const g = new T.Group(); for (let i = 0; i < 5; i++) g.add(mesh(kit.box(1.7, 0.05, 0.2, 0.01), wood, 0, 0.27, -0.5 + i * 0.25)); for (const a of [-0.75, 0, 0.75]) g.add(mesh(kit.box(0.14, 0.2, 1.2, 0.01), wood, a, 0.13, 0)); const b = kit.bake(g);
    for (let r = 0; r < tall; r++) for (let i = 0; i < 2; i++) b.add(mesh(kit.keep(new T.BoxGeometry(0.78, 0.5, 1.05)), kraft, -0.4 + i * 0.8, 0.55 + r * 0.51, 0), mesh(kit.box(0.09, 0.505, 1.056, 0.002), kit.mat('#d9c6a2', { rough: 0.4 }), -0.4 + i * 0.8, 0.55 + r * 0.51, 0)); at(b, x, low, z, turn); scene.add(b);
  };
  pallet(-1.5, 6.5, 0.2, 2); pallet(1.75, 8.6, -0.3, 2);
  for (const [x, z] of [[1.1, 5.6], [1.9, 5.9], [-1.6, 8.6], [-0.7, 9]]) { const c = group(mesh(kit.box(0.5, 0.05, 0.5, 0.02), kit.mat('#c4511d', { rough: 0.6 }), 0, 0.03, 0), mesh(kit.cyl(0.04, 0.19, 0.72, 24), kit.mat('#c4511d', { rough: 0.6 }), 0, 0.4, 0), mesh(kit.cyl(0.088, 0.135, 0.2, 24), kit.mat('#efe9dc', { rough: 0.5 }), 0, 0.46, 0)); at(c, x, low, z); scene.add(c); }

  // The belt: rubber between steel rails, on rollers, hung from the roof.
  const rail = steel(kit, '#8f97a4', 0.5), rubber = kit.mat('#22252c', { rough: 0.85, coat: 0 }), cleat = kit.mat('#3a3f49', { rough: 0.8, coat: 0 }), belt = new T.Group(), ribs = new T.Group();
  belt.add(mesh(kit.box(90, 0.1, 1.36, 0.03), rubber, 0, 0.13, 0), mesh(kit.box(90, 0.34, 0.09, 0.03), rail, 0, 0, 0.76), mesh(kit.box(90, 0.34, 0.09, 0.03), rail, 0, 0, -0.76)); const strip = mesh(kit.keep(new T.BoxGeometry(60, 0.1, 0.02)), faced(kit, hazard, 0.5), 0, 0, 0.81);
  for (let i = -26; i <= 26; i++) { const r = mesh(kit.cyl(0.11, 0.11, 1.44, 14), rail, i * 0.62, -0.03, 0); r.rotation.x = Math.PI / 2; belt.add(r); const b = mesh(kit.cyl(0.05, 0.05, 0.03, 12), dark, i * 0.62, 0.11, 0.82); b.rotation.x = Math.PI / 2; belt.add(b); }
  for (const x of [-7.4, 7.4, -2.5, 2.5]) belt.add(mesh(kit.cyl(0.035, 0.035, 14, 8), rail, x, 7, -0.95), mesh(kit.box(0.1, 0.1, 1.7, 0.02), rail, x, -0.2, 0));
  for (let i = -20; i <= 20; i++) ribs.add(mesh(kit.box(0.07, 0.05, 1.3, 0.015), cleat, i * 1.1, 0.19, 0)); const moving = kit.bake(ribs), frameUp = kit.bake(belt), all = group(frameUp, strip, moving); all.position.set(0, BELT, -0.3); all.traverse((m) => { m.castShadow = false; }); scene.add(all);

  const tyre = kit.mat('#15161a', { rough: 0.9, coat: 0 }), rim = steel(kit, '#c3c8d0', 0.3), glass = kit.keep(new T.MeshStandardMaterial({ color: '#1a2836', roughness: 0.08, metalness: 0.4, envMapIntensity: 5 })), black = kit.mat('#20222a', { rough: 0.55 }), wheelR = 0.36;
  const wheel = kit.bake((() => { const g = new T.Group(), turn = (m: T.Mesh) => { m.rotation.x = Math.PI / 2; return m; }; g.add(mesh(kit.keep(new T.TorusGeometry(wheelR - 0.1, 0.1, 14, 40)), tyre, 0, 0, 0, [1, 1, 1.5]), turn(mesh(kit.cyl(0.235, 0.235, 0.2, 32), black)), turn(mesh(kit.cyl(0.2, 0.225, 0.06, 32), rim, 0, 0, 0.1)), turn(mesh(kit.cyl(0.07, 0.08, 0.1, 20), rim, 0, 0, 0.14))); for (let i = 0; i < 8; i++) g.add(turn(mesh(kit.cyl(0.018, 0.018, 0.05, 6), black, Math.cos(i * 0.785) * 0.135, Math.sin(i * 0.785) * 0.135, 0.13))); return g; })());
  const trucks = groups.map((name, i) => {
    const g = new T.Group(), body = new T.Group(), left = -wide / 2, front = wide / 2, paint = kit.mat(PAINT[i], { rough: 0.3, coat: 1 }), mid = left + bed / 2, ch = side * 1.04, x0 = front - cab;
    // The box, its corner posts, and the name of the group along the side.
    const board = kit.sign({ w: bed - 0.24, h: side - 0.24, wood: '#f8f5ef', edge: PAINT[i], ink: '#1b1a20' }); board.say(name); board.position.set(mid, base + side / 2, 0.6);
    body.add(mesh(kit.box(bed, side, 1.16, 0.04), kit.mat('#d9d6ce', { rough: 0.5 }), mid, base + side / 2, 0)); for (const s of [-1, 1]) body.add(mesh(kit.box(0.09, side + 0.03, 1.2, 0.02), rim, mid + s * (bed / 2 - 0.03), base + side / 2, 0), mesh(kit.box(bed, 0.07, 1.2, 0.02), rim, mid, base + side / 2 + s * (side / 2 - 0.02), 0));
    body.add(mesh(kit.box(wide * 0.96, 0.16, 0.7, 0.03), black, -0.05, base - 0.1, 0), mesh(kit.box(1.1, 0.24, 0.12, 0.03), rim, left + bed * 0.42, base - 0.2, 0.52), mesh(kit.box(0.08, 0.26, 0.9, 0.02), black, left + 0.05, base - 0.22, 0));
    // The cab, seen from the side: a leaning windscreen, a door with its window, a step, a mirror.
    const s = new T.Shape(), slope = 0.3; s.moveTo(0.04, 0); s.lineTo(cab - 0.02, 0); s.lineTo(cab, ch * 0.46); s.lineTo(cab - slope, ch - 0.12); s.quadraticCurveTo(cab - slope - 0.04, ch, cab - slope - 0.2, ch); s.lineTo(0.04, ch); s.closePath();
    const shell = kit.keep(new T.ExtrudeGeometry(s, { depth: 1.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 4 })); shell.translate(0, 0, -0.53); body.add(mesh(shell, paint, x0, base - 0.12, 0));
    const pane = new T.Shape(); pane.moveTo(0.28, ch * 0.5); pane.lineTo(cab - 0.15, ch * 0.5); pane.lineTo(cab - slope - 0.08, ch - 0.22); pane.lineTo(0.28, ch - 0.22); pane.closePath(); const window = kit.keep(new T.ExtrudeGeometry(pane, { depth: 0.03, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.01, bevelSegments: 2 })); body.add(mesh(window, glass, x0, base - 0.12, 0.575));
    for (const x of [0.2, cab - 0.24]) body.add(mesh(kit.box(0.018, ch * 0.78, 0.02, 0.004), black, x0 + x, base + ch * 0.4 - 0.05, 0.585)); body.add(mesh(kit.box(0.2, 0.045, 0.05, 0.015), rim, x0 + 0.36, base + ch * 0.36, 0.6), mesh(kit.box(0.1, 0.36, 0.07, 0.02), black, front - 0.24, base + ch * 0.62, 0.72), mesh(kit.box(0.42, 0.06, 0.2, 0.02), black, x0 + 0.42, base - 0.16, 0.56), mesh(kit.box(0.16, 0.3, 1.16, 0.05), black, front + 0.01, base - 0.02, 0));
    for (const wx of [left + 0.72, left + 1.5, x0 + cab * 0.58]) { const w = wheel.clone(); w.position.set(wx, wheelR, 0.52); const arch = mesh(kit.keep(new T.TorusGeometry(wheelR + 0.05, 0.035, 8, 24, Math.PI)), black, wx, wheelR, 0.5, [1, 1, 3]); body.add(w, arch); }
    const amber = glowing(kit, '#ff9d2e', 1.5); for (let k = 0; k < 4; k++) body.add(mesh(kit.box(0.1, 0.045, 0.03, 0.01), amber, left + 0.4 + k * (bed - 0.8) / 3, base - 0.06, 0.6));
    const head = mesh(kit.box(0.1, 0.17, 0.26, 0.04), glowing(kit, '#fff1d2', 2), front + 0.02, base + 0.2, 0.4), shine = mist('#ffe0ae', 0.5, [front + 0.16, base + 0.2, 0.3], 1.1, 1.1, true); head.castShadow = false;
    g.add(kit.bake(body), board, head, shine); g.position.set(...place[i]); scene.add(g); return { g, shine, on: 0, glad: (yes: boolean) => { trucks[i].on = yes ? 1 : 0; } };
  });

  const label = kit.sign({ w: PARCEL.w - 0.5, h: PARCEL.h - 0.26, wood: '#fbf8f1', edge: '#d9cdb8', ink: '#1b1a20' }), parcel = group(mesh(kit.keep(new T.BoxGeometry(PARCEL.w, PARCEL.h, 1)), kraft), label); label.position.z = 0.44;
  for (const s of [-1, 1]) parcel.add(mesh(kit.box(PARCEL.w + 0.01, 0.012, 0.24, 0.004), kit.mat('#d9c6a2', { rough: 0.35 }), 0, s * PARCEL.h * 0.5, 0), mesh(kit.box(0.014, PARCEL.h, 0.24, 0.004), kit.mat('#d9c6a2', { rough: 0.35 }), s * PARCEL.w * 0.5, 0, 0));
  return {
    trucks, parcel, sign: label, party: ['#e2ab4f', '#f3e7d0', '#c98a2b'], roll: (x) => { moving.position.x = x - Math.round(x / 1.1) * 1.1; },
    // A lorry's lamps come up when it gets a right word.
    tick: (dt) => trucks.forEach((k) => { const want = 1 + k.on * 1.5; k.shine.scale.setScalar(api.calm ? want : k.shine.scale.x + (want - k.shine.scale.x) * Math.min(1, dt * 8)); }),
  };
}
export const depotWorld = (stage: Stage) => sorting(stage, depot);
