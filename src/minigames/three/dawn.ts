import * as T from 'three';
import { glowing, lamp } from './adult';
import { balloons, type BalloonDress } from './balloon';
import { faced, fill, haze, hills, painted, wicker } from './surfaces';
import { ease, group, mesh, type Kit } from './kit';
import type { Stage } from './stage';

// Balloon pop for grown-ups: hot-air balloons over the hills at first light. Only the looks: they fly as in balloon.ts.

const DYES = ['#9c2f3a', '#1f5f6b', '#c98a2b', '#39406f'], CREAM = '#f3e7d0';

/** A real balloon: 24 gores, widest near the top, narrow at the mouth. */
function envelope(kit: Kit) {
  const line: T.Vector2[] = [];
  for (let k = 0; k <= 26; k++) { const u = k / 26; line.push(new T.Vector2(0.3 + 0.86 * (0.3 * u + 0.7 * Math.sin((u * Math.PI) / 2)), -1.22 + u * 1.4)); }
  for (let k = 1; k <= 18; k++) { const u = (k / 18) * (Math.PI / 2); line.push(new T.Vector2(Math.max(0.002, 1.16 * Math.cos(u)), 0.18 + 1.09 * Math.sin(u))); }
  const g = kit.keep(new T.LatheGeometry(line, 144)), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const turn = Math.atan2(p.getZ(k), p.getX(k)), puff = 1 + 0.03 * Math.sqrt(Math.abs(Math.sin(turn * 12))); p.setX(k, p.getX(k) * puff); p.setZ(k, p.getZ(k) * puff); }
  g.computeVertexNormals(); return g;
}
/** Its cloth: the pattern, and the burner's light through the lower part. */
function cloth(kit: Kit, dye: string, i: number) {
  const dark = '#' + new T.Color(dye).multiplyScalar(0.55).getHexString();
  const face = (light: boolean) => painted(kit, 1536, 768, (x, w, h) => {
    const gore = w / 24, band = (X: number, y: number, a: number, high: number) => { x.moveTo(X, h * y); x.lineTo(X + gore, h * a); x.lineTo(X + gore, h * (a + high)); x.lineTo(X, h * (y + high)); x.closePath(); };
    x.fillStyle = dye; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 24; k++) {
      const X = k * gore, s = k % 2 ? 0.05 : -0.05; x.fillStyle = CREAM; x.beginPath();
      if (i === 0 && k % 4 < 2) x.rect(X, 0, gore, h);
      if (i === 1) { band(X, 0.33 + s, 0.33 - s, 0.08); band(X, 0.5 + s, 0.5 - s, 0.08); }
      if (i === 2) { x.rect(X, h * 0.62, gore, h * 0.02); x.rect(X, h * 0.375, gore, h * 0.02); if (k % 2) x.rect(X, h * 0.42, gore, h * 0.17); }
      if (i === 3) for (const o of [0, 8, 16]) for (const up of [0, -1]) band(X, ((k + o) % 24) / 24 + up, ((k + o) % 24) / 24 + up + 1 / 24, 0.13);
      x.fill();
      if (i === 2 && !(k % 2)) { x.fillStyle = dark; x.fillRect(X, h * 0.42, gore, h * 0.17); }
      const e = x.createLinearGradient(X, 0, X + gore, 0); e.addColorStop(0, '#00000050'); e.addColorStop(0.18, '#00000000'); e.addColorStop(0.82, '#00000000'); e.addColorStop(1, '#00000050'); x.fillStyle = e; x.fillRect(X, 0, gore, h);
    }
    x.fillStyle = '#00000022'; for (let k = 1; k < 18; k++) x.fillRect(0, (k / 18) * h, w, 1.5);
    x.fillStyle = dark; x.fillRect(0, h * 0.965, w, h);
    if (light) { x.globalCompositeOperation = 'multiply'; const e = x.createLinearGradient(0, h, 0, 0); e.addColorStop(0, '#ffcf94'); e.addColorStop(0.35, '#b06a3c'); e.addColorStop(0.8, '#35201a'); e.addColorStop(1, '#1c1418'); x.fillStyle = e; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; }
  });
  return faced(kit, face(false), 0.72, { emissiveMap: face(true), emissive: '#ffffff', emissiveIntensity: 0.75, side: T.DoubleSide });
}

function morning(stage: Stage): BalloonDress {
  const { kit, scene, api } = stage, mist = haze(kit), shape = envelope(kit), cloths = DYES.map((d, i) => cloth(kit, d, i));
  scene.add(kit.sky('#15234d', '#f0a878', '#4a4666', { dir: [0.34, 0.09, -1], color: '#ffd7a0', power: 0.75 }));
  scene.fog = new T.Fog('#b98d92', 40, 150);
  stage.light('#ffe6cc', 2.7, [-7, 7, 11], '#a9b6e6', '#5a4660', 0.95, 11); fill(stage, '#ffb37c', 1.1, [9, 3, -4]);
  // Hills behind hills, the far ones nearly the colour of the sky.
  scene.add(
    hills(kit, { y: 1.6, z: -78, wide: 90, high: 5, top: '#b98797', low: '#e9ab8c', deep: 14 }), hills(kit, { y: -3.2, z: -60, wide: 76, high: 4, top: '#8d6d8b', low: '#d59a8c', deep: 12 }),
    hills(kit, { y: -5.6, z: -44, wide: 60, high: 2.6, top: '#645a7e', low: '#ac7f8c', deep: 11, pines: 0.9 }), hills(kit, { y: -6.1, z: -30, wide: 44, high: 1.7, top: '#424868', low: '#85708a', deep: 10, pines: 1.3 }), hills(kit, { y: -5.7, z: -17, wide: 32, high: 0.9, top: '#262f4b', low: '#575a7d', deep: 9, pines: 1.7 }),
  );
  for (const [x, y, z, w, h, p] of [[-24, -3, -70, 70, 9, 0.5], [22, -7, -52, 64, 9, 0.55], [-14, -9, -37, 54, 8, 0.5], [13, -8.6, -23, 40, 6, 0.4], [0, -8.4, -12, 60, 5, 0.35]]) scene.add(mist('#ffd3b4', p, [x, y, z], w, h));
  // Thin cloud high up, and the last stars, which a tall phone shows.
  for (const [x, y, w, h, c] of [[-16, 15, 60, 3, '#ffc9a6'], [18, 21, 70, 2.6, '#e8a9a4'], [-6, 27, 80, 3, '#a489ae'], [24, 9, 50, 2, '#ffd9b4']] as [number, number, number, number, string][]) scene.add(mist(c, 0.55, [x, y, -90], w, h));
  const stars = group(), star = glowing(kit, '#fff2dc', 0.8); for (let i = 0; i < 60; i++) { const o = mesh(kit.ball, star, kit.rr(-40, 40), kit.rr(38, 80), -100, kit.rr(0.06, 0.17)); o.castShadow = false; stars.add(o); } scene.add(kit.bake(stars));
  // Others, far away.
  const far = ([[-12.5, 4.4, -46, 1.35, 1], [10.5, 8.6, -52, 1.3, 2], [18, 1.5, -44, 1.2, 0], [-20, 11, -60, 1.5, 3], [3, 19, -56, 1.6, 0], [-9, 27, -58, 1.5, 2], [11, 33, -60, 1.6, 1]] as const).map(([x, y, z, s, i]) => { const g = group(mesh(shape, cloths[i]), mesh(kit.box(0.42, 0.3, 0.36, 0.05), kit.mat('#5d3d24', { rough: 0.9 }), 0, -1.78, 0)); g.position.set(x, y, z); g.scale.setScalar(s); scene.add(g); return g; });
  // The wood they come up from behind, and the valley below it that a tall phone shows.
  ([['#1a233b', '#4d5272'], ['#182036', '#444a69'], ['#151c31', '#3b415f'], ['#13192c', '#333854'], ['#101628', '#2b304a'], ['#0e1323', '#242840'], ['#0c101e', '#1e2137']] as const).forEach(([top, low], r) => {
    scene.add(hills(kit, { y: -6.7 - r * 1.75, z: 1.4 + r * 0.42, wide: 26, high: 0.32, top, low, deep: 5, pines: 0.95 + r * 0.1 })); if (r) scene.add(mist('#c9a5b0', 0.2, [r % 2 ? -5 : 5, -7.2 - r * 1.75, 1.2 + r * 0.42], 18, 1.8));
  });
  // A few windows down there.
  for (const [x, y, z] of [[-1.6, -9.35, 2.2], [-1.35, -9.4, 2.2], [2.2, -11.2, 2.6], [0.4, -13, 3], [0.62, -13.05, 3]]) { const w = mesh(kit.box(0.09, 0.11, 0.02, 0.01), glowing(kit, '#ffc277', 1.6), x, y, z + 0.1); w.castShadow = false; scene.add(w, mist('#ffb867', 0.5, [x, y, z + 0.12], 0.8, 0.8, true)); }

  // A timber lookout, where the word comes down.
  const wood = kit.mat('#6d4a31', { rough: 0.85, coat: 0 }), dark = kit.mat('#4a3223', { rough: 0.9, coat: 0 }), tower = new T.Group(), deck = -2.35, Z = -2.6;
  for (let i = 0; i < 7; i++) tower.add(mesh(kit.box(2.3, 0.1, 0.27, 0.02), i % 2 ? wood : dark, 0, deck, Z - 0.9 + i * 0.3));
  for (const z of [Z - 0.8, Z + 0.8]) {
    for (const x of [-0.95, 0.95]) tower.add(mesh(kit.box(0.17, 12, 0.17, 0.02), wood, x, deck - 6, z), mesh(kit.box(0.11, 0.95, 0.11, 0.02), wood, x, deck + 0.5, z));
    tower.add(mesh(kit.box(2.1, 0.16, 0.12, 0.02), dark, 0, deck - 0.16, z)); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const b = mesh(kit.box(0.09, 2.75, 0.07, 0.01), dark, 0, deck - 1.4 - i * 2, z + s * 0.05); b.rotation.z = s * 0.77; tower.add(b); }
  }
  tower.add(mesh(kit.box(2.15, 0.09, 0.13, 0.02), wood, 0, deck + 0.95, Z - 0.8)); for (const x of [-0.95, 0.95]) tower.add(mesh(kit.box(0.13, 0.09, 1.7, 0.02), wood, x, deck + 0.95, Z)); scene.add(kit.bake(tower));
  const black = kit.mat('#23232c', { rough: 0.5 }), lights = [-0.95, 0.95].map((x) => {
    const z = Z + 0.8, l = group(mesh(kit.cyl(0.13, 0.15, 0.05, 16), black), mesh(kit.cyl(0.04, 0.14, 0.1, 16), black, 0, 0.36, 0)); for (let i = 0; i < 4; i++) l.add(mesh(kit.cyl(0.012, 0.012, 0.32, 6), black, Math.cos(i * 1.57 + 0.78) * 0.12, 0.17, Math.sin(i * 1.57 + 0.78) * 0.12));
    l.position.set(x, deck + 1.03, z); const f = mesh(kit.sph, glowing(kit, '#ffc777', 2.6), x, deck + 1.19, z, [0.055, 0.1, 0.055]), shine = mist('#ffa552', 0.6, [x, deck + 1.2, z + 0.1], 1.7, 1.7, true); f.castShadow = false; scene.add(l, f, shine); return { f, shine };
  });
  const glim = lamp(stage, '#ffab5c', 5, [0, deck + 1.5, Z + 1], 6);

  const rope = kit.mat('#2b2320', { rough: 0.8 }), iron = kit.mat('#8d8f98', { rough: 0.35, coat: 0.6 }), fire: T.Object3D[] = [], woven = wicker(kit, { top: 0.62, foot: 0.54, high: 0.56, rows: 7, deep: 0.8 });
  return {
    dyes: DYES, pale: CREAM, party: [CREAM, '#e2ab4f', '#c98a2b', '#f6d9a0'], sign: (dye) => ({ wood: '#fffaf0', edge: dye, ink: '#231a18' }), bag: (i) => mesh(shape, cloths[i]),
    basket: () => {
      const g = new T.Group(), b = woven.clone(); b.position.set(0, 1.02, -0.75); const rim = mesh(kit.ring(0.63, 0.06), kit.mat('#4a2a1a', { rough: 0.6 }), 0, 1.6, -0.75, [1, 0.8, 1]); rim.rotation.x = Math.PI / 2; g.add(b, rim);
      for (const s of [-1, 1]) for (const d of [-1, 1]) { const o = mesh(kit.cyl(0.014, 0.014, 0.52, 5), rope, s * 0.45, 1.84, -0.75 + d * 0.33); o.rotation.set(d * 0.04, 0, s * 0.05); g.add(o); }
      const flame = group(mesh(kit.sph, glowing(kit, '#ffd08a', 3), 0, 0, 0, [0.075, 0.2, 0.075]), mist('#ff9d4a', 0.75, [0, 0.05, 0.1], 1.5, 1.5, true)); flame.children[0].castShadow = false; flame.position.set(0, 2.06, -0.75); fire.push(flame);
      g.add(mesh(kit.box(0.4, 0.05, 0.3, 0.02), iron, 0, 1.82, -0.75), mesh(kit.cyl(0.08, 0.06, 0.1, 14), iron, 0, 1.88, -0.75), flame); return g;
    },
    look: () => {},
    tick: (dt, t, cheer, sad, up) => {
      glim.intensity += ((up ? 14 : sad ? 5 : 8) - glim.intensity) * Math.min(1, dt * 5); lights.forEach(({ f, shine }, i) => { shine.scale.setScalar(1.2 + glim.intensity * 0.09 + ease(cheer) * 0.7); if (!api.calm) f.scale.y = 0.1 + Math.sin(t * 9 + i * 2) * 0.01; });
      if (api.calm) return;
      fire.forEach((f, i) => f.scale.set(1, 0.75 + 0.25 * Math.sin(t * 1.3 + i * 2.1) + 0.06 * Math.sin(t * 23 + i), 1));
      far.forEach((o, i) => { o.position.x += dt * 0.07 * (i % 2 ? 1 : -1); });
    },
  };
}
export const dawnWorld = (stage: Stage) => balloons(stage, morning(stage));
