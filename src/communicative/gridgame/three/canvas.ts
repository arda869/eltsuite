import * as T from 'three';
import { at, clamp, ease, group, mesh, type Kit } from '../../../minigames/three/kit';
import { lamp, metal, spot } from '../../../minigames/three/adult';
import type { Light } from '../../../minigames/three/open';
import type { Stage } from '../../../minigames/three/stage';
import type { GridLayout } from '../layout';
import { Acts, Boards, over, WHICH, type GridApi, type GridView, type GridWorld, type LineView, type Which } from './boards';

// Secret picture in 3D: two boards of points, standing, and the line that grows from point to point. In the bright look
// they are windows on a night sky, and the line makes a constellation while our creatures watch by their telescope.
// In the grown-up look they hang on a dark gallery wall: brass pins, and thread between them, under a warm lamp.
type Setting = {
  back: (rows: number, cols: number) => T.Object3D; dot: T.BufferGeometry; dotMat: T.Material; /** A point that has been said, and the newest of them. */ knot: (w: Which) => T.Object3D; glowDot: () => T.Object3D;
  thread: (w: Which) => T.Material; faint: T.Material; thick: number; more: T.Material; wrong: () => T.Object3D; pick: () => T.Object3D;
  lay: (b: Boards, l: GridLayout) => void; cheer: (who: Which) => void; tick: (dt: number, now: number) => void;
};
export const WALLS: Record<'young' | 'adult', Light & { look: 'young' | 'adult'; make: (s: Stage<GridApi>) => GridWorld }> = {
  young: { look: 'young', glow: [0.42, 0.7, 0.86], around: 0.2, make: (s) => wall(s, night) }, adult: { look: 'adult', glow: [0.2, 0.6, 1.05], around: 0.22, make: (s) => wall(s, gallery) },
};

function wall(stage: Stage<GridApi>, make: (stage: Stage<GridApi>) => Setting): GridWorld {
  const { kit, api } = stage, set = make(stage), boards = new Boards(stage, false, 0.02), acts = new Acts();
  // On a standing board x goes across, z goes down and y comes towards you, as on a lying one.
  const floor = { mine: new T.Group(), theirs: new T.Group() }, art = { mine: new T.Group(), theirs: new T.Group() }, done: Record<Which, number> = { mine: -1, theirs: -1 }, drawn: Record<Which, string> = { mine: '', theirs: '' };
  for (const w of WHICH) boards.at[w].add(floor[w], art[w]);
  const pick = set.pick(), bad = set.wrong(); pick.visible = bad.visible = false; let size = '', news = '', t = 0, first = true; const pulse: T.Object3D[] = [];
  const stick = kit.keep(new T.CylinderGeometry(1, 1, 1, 10).rotateZ(Math.PI / 2));
  const line = (a: [number, number], b: [number, number], m: T.Material, thick: number, y: number) => { const o = mesh(stick, m, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, [Math.hypot(b[0] - a[0], b[1] - a[1]), thick, thick]); o.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); return o; };
  const build = (v: GridView) => {
    for (const w of WHICH) {
      floor[w].clear(); const dots = new T.InstancedMesh(set.dot, set.dotMat, v.rows * v.cols), m = new T.Matrix4(); dots.castShadow = dots.receiveShadow = false;
      for (let i = 0; i < v.rows * v.cols; i++) dots.setMatrixAt(i, m.makeTranslation((i % v.cols) + 0.5 - v.cols / 2, 0.05, Math.floor(i / v.cols) + 0.5 - v.rows / 2));
      floor[w].add(set.back(v.rows, v.cols), dots);
    }
  };
  const draw = (w: Which, l: LineView, grow: boolean) => {
    const g = art[w]; g.clear(); const at = l.cells.map((c) => boards.cell(c)), rest = l.guide.map((c) => boards.cell(c)), y = 0.13;
    for (let i = 1; i < rest.length; i++) if (i >= at.length) g.add(...dashes(rest[i - 1], rest[i]));
    if (rest.length > at.length) for (const [x, z] of rest.slice(at.length)) { const o = mesh(kit.ball, set.faint, x, y, z, 0.1); o.castShadow = false; g.add(o); }
    for (let i = 1; i < at.length; i++) {
      const o = line(at[i - 1], at[i], set.thread(w), set.thick, y); g.add(o);
      if (grow && i === at.length - 1 && !api.calm) { const [a, b] = [at[i - 1], at[i]], full = o.scale.x; o.scale.x = 0.001; acts.add(over(0.5, (k) => { const e = ease(k); o.scale.x = Math.max(0.001, full * e); o.position.set(a[0] + ((b[0] - a[0]) * e) / 2, y, a[1] + ((b[1] - a[1]) * e) / 2); })); }
    }
    const seen = new Set<string>(); l.cells.forEach((c, i) => { if (seen.has(c)) return; seen.add(c); const o = set.knot(w), [x, z] = at[i]; o.position.set(x, 0, z); g.add(o); if (grow && i === at.length - 1 && !api.calm) acts.add(over(0.4, (k) => o.scale.setScalar(Math.max(0.01, k * (1 + 0.6 * Math.sin(k * Math.PI)))), undefined, 0.15)); });
    if (l.done) for (const s of l.more) { const p = s.split(' ').map((q) => { const [a, b] = q.split(',').map(Number), { rows, cols, foot } = boards.v!; return [a + 0.5 - cols / 2, (foot ? rows - 1 - b : b) + 0.5 - rows / 2] as [number, number]; }); for (let i = 1; i < p.length; i++) g.add(line(p[i - 1], p[i], set.more, set.thick * 0.7, y)); }
  };
  const dashes = (a: [number, number], b: [number, number]) => { const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2.4)); return Array.from({ length: n }, (_, i) => { const p = (k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; const o = line(p((i + 0.2) / n), p((i + 0.72) / n), set.faint, set.thick * 0.55, 0.09); o.castShadow = false; return o; }); };
  return {
    lay: (l) => { boards.l = l; const had = boards.v; if (!had) boards.v = { rows: 8, cols: 8, foot: true, big: 'theirs', pick: null, turn: null, news: null }; boards.lay(l); if (!had) boards.v = null; set.lay(boards, l); },
    show: (v) => {
      const was = boards.v; boards.v = v; const s = `${v.rows}x${v.cols}`;
      if (size !== s) { size = s; build(v); drawn.mine = drawn.theirs = ''; boards.seat(true); } else if (was?.big !== v.big) boards.seat(false);
      pulse.length = 0;
      for (const w of WHICH) {
        const l = v.lines![w], key = JSON.stringify(l); if (l.done && done[w] < 0) done[w] = first ? 9 : 0; if (!l.done) { done[w] = -1; art[w].position.y = 0; art[w].scale.setScalar(1); }
        if (drawn[w] !== key) { const more = l.cells.length > (was?.lines?.[w].cells.length ?? 0); drawn[w] = key; draw(w, l, more && !first); }
        if (l.next) { const o = set.glowDot(), [x, z] = boards.cell(l.next); o.position.set(x, 0.1, z); art[w].add(o); drawn[w] = key + '+'; pulse.push(o); }
        if (l.wrong) { const [x, z] = boards.cell(l.wrong); boards.at[w].add(bad); bad.position.set(x, 0.16, z); }
      }
      bad.visible = !!(v.lines!.mine.wrong || v.lines!.theirs.wrong);
      pick.visible = !!v.pick; if (v.pick) { const [x, z] = boards.cell(v.pick); boards.at[v.big].add(pick); pick.position.set(x, 0.14, z); }
      if (v.news && v.news.key !== news) { news = v.news.key; const n = v.news; if (!first) { api.sound(n.is === 'mark' ? 'coin' : n.is === 'wrong' ? 'wrong' : n.is === 'win' || n.is === 'lost' ? 'end' : 'tap'); if (n.is === 'win' || n.is === 'lost') { set.cheer('mine'); set.cheer('theirs'); } else if (n.is === 'mark') set.cheer(n.on === 'mine' ? 'theirs' : 'mine'); } }
      first = false;
    },
    tick: (dt, now) => {
      t += dt; boards.tick(dt); acts.tick(dt); set.tick(dt, now);
      if (api.calm) return;
      for (const o of pulse) o.scale.setScalar(1 + 0.25 * Math.sin(t * 5));
      if (pick.visible) pick.scale.setScalar(1 + 0.06 * Math.sin(t * 4)); if (bad.visible) bad.rotation.y = Math.sin(t * 9) * 0.12;
      // A finished picture comes alive: it lifts off its board and breathes.
      for (const w of WHICH) if (done[w] >= 0) { done[w] += dt; const k = clamp(done[w] / 0.8, 0, 1); art[w].position.y = ease(k) * 0.35 + Math.sin(t * 1.7) * 0.08 * k; art[w].scale.setScalar(1 + 0.04 * Math.sin(ease(k) * Math.PI) + 0.012 * Math.sin(t * 2.1) * k); art[w].rotation.y = Math.sin(t * 1.1) * 0.025 * k; }
    },
  };
}

// The bright look: a night sky ---------------------------------------------------------------------------------
function night(stage: Stage<GridApi>): Setting {
  const { kit, scene } = stage;
  const sky = new T.Mesh(kit.keep(new T.PlaneGeometry(1, 1)), kit.keep(new T.ShaderMaterial({ depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float m(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
void main(){vec3 c=mix(vec3(.36,.68,.92),vec3(.10,.33,.68),smoothstep(.05,.95,v.y));c=mix(c,vec3(1.,.72,.55),smoothstep(.42,.0,v.y)*.75);float b=smoothstep(.45,.85,m(v*vec2(5.,3.)+vec2(t*.006,0.))*(1.25-abs(v.y-v.x*.35-.38)*1.5));c+=b*vec3(.10,.16,.20);
for(int i=0;i<3;i++){float s=34.+float(i)*28.;vec2 g=v*vec2(s*1.6,s),q=floor(g),f=fract(g)-.5;float r=h(q+float(i)*7.);if(r>.9){vec2 o=(vec2(h(q+3.),h(q+9.))-.5)*.7;float d=length(f-o);c+=smoothstep(.13,.0,d)*(.5+.5*sin(t*(.8+r*2.)+r*90.))*vec3(1.,.95,.82)*(1.1-float(i)*.25);}}
gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }))); sky.position.z = -9; scene.add(sky);
  stage.light('#cfd8ff', 1.5, [-4, 9, 12], '#8f9cff', '#3a2a66', 1.15, 17); lamp(stage, '#ffc98a', 60, [0, -5, 7], 26);
  const hill = (c: string, z: number, h: number, seed: number) => { const s = new T.Shape(); s.moveTo(-40, -30); for (let i = 0; i <= 80; i++) { const x = i - 40; s.lineTo(x, h + Math.sin(x * 0.23 + seed) * 0.9 + Math.sin(x * 0.51 + seed * 2) * 0.35); } s.lineTo(40, -30); const o = mesh(kit.keep(new T.ExtrudeGeometry(s, { depth: 2, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 4 })), kit.mat(c, { rough: 0.95, coat: 0, sheen: '#8fb8ff' }), 0, 0, z); o.castShadow = false; scene.add(o); return o; };
  const hills = [hill('#4f9a86', -6, 0, 1), hill('#3a7f6c', -4, -0.9, 4)];
  const pals = [kit.pal({ body: '#ff8a5c', belly: '#ffe3cc', ears: 'cat', scarf: '#ffd23e' }), kit.pal({ body: '#8f7bf2', belly: '#e9e2ff', ears: 'bunny', scarf: '#5fe3d6' })], spots = pals.map((p) => { const g = group(p); scene.add(g); return { g, p, t: 9 }; });
  const scope = group(), tube = kit.bake(group(mesh(kit.cyl(0.2, 0.26, 1.1), kit.toy('#ff5f8a')), mesh(kit.cyl(0.29, 0.29, 0.16), kit.toy('#ffd23e'), 0, -0.55, 0), mesh(kit.cyl(0.13, 0.13, 0.4), kit.toy('#ffd23e'), 0, 0.7, 0), mesh(kit.cyl(0.24, 0.24, 0.02), kit.mat('#a9e6ff', { rough: 0.05, glow: '#7fd0ff', glowBy: 0.5 }), 0, -0.64, 0))); tube.rotation.z = 2.3; tube.position.y = 1.2; scope.add(tube); for (const a of [0, 2.1, 4.2]) { const l = mesh(kit.cap(0.045, 1.05, 8), kit.toy('#f3c98b'), Math.cos(a) * 0.3, 0.55, Math.sin(a) * 0.3); l.rotation.set(Math.sin(a) * -0.45, 0, Math.cos(a) * 0.45); scope.add(l); } scene.add(scope);
  const gold = kit.mat('#ffe58a', { rough: 0.4, coat: 0, glow: '#ffc93c', glowBy: 1.5 }), mint = kit.mat('#a8fff0', { rough: 0.4, coat: 0, glow: '#3fe0d0', glowBy: 1.2 }), beam = { mine: kit.mat('#a8fff0', { rough: 0.5, coat: 0, glow: '#46d8d0', glowBy: 0.95 }), theirs: kit.mat('#ffe58a', { rough: 0.5, coat: 0, glow: '#ffbe3c', glowBy: 1.05 }) };
  const starGeo = (kit.star(0.24, '#ffe58a', 1).geometry as T.BufferGeometry).clone(); kit.keep(starGeo); starGeo.rotateX(-Math.PI / 2);
  let t = 0;
  return {
    dot: kit.keep(new T.SphereGeometry(0.055, 10, 8)), dotMat: kit.mat('#c4cdff', { rough: 1, coat: 0, glow: '#a9b6ff', glowBy: 0.75 }), thick: 0.055, faint: kit.mat('#9fb0ff', { rough: 1, coat: 0, glow: '#8fa2ff', glowBy: 0.4, opacity: 0.75 }), more: kit.mat('#ffffff', { rough: 1, coat: 0, glow: '#ffffff', glowBy: 0.9 }), thread: (w) => beam[w],
    back: (rows, cols) => {
      const s = new T.Shape(), a = cols / 2 + 0.12, b = rows / 2 + 0.12, r = 0.5; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
      const glass = new T.Mesh(kit.keep(new T.ShapeGeometry(s, 10).rotateX(-Math.PI / 2)), kit.mat('#111a55', { rough: 0.9, coat: 0, opacity: 0.86 })), edge = new T.Mesh(kit.keep(new T.TubeGeometry(new T.CatmullRomCurve3(s.getPoints(10).slice(0, -1).map((p) => new T.Vector3(p.x, 0, p.y)), true, 'catmullrom', 0), 160, 0.05, 8, true)), kit.mat('#8fa2ff', { rough: 0.4, coat: 0.6, glow: '#6f86ff', glowBy: 0.55 })); return group(glass, edge);
    },
    knot: (w) => { const o = new T.Mesh(starGeo, w === 'theirs' ? gold : mint); o.position.y = 0.16; return group(o); }, glowDot: () => { const o = mesh(kit.ring(0.27, 0.035), kit.mat('#ffffff', { coat: 0, glow: '#ffffff', glowBy: 1.1 })); o.rotation.x = Math.PI / 2; o.castShadow = false; return group(o); },
    wrong: () => { const m = kit.mat('#ff7d9a', { rough: 0.5, coat: 0, glow: '#ff4f7a', glowBy: 0.9 }), a = mesh(kit.box(0.5, 0.05, 0.1, 0.02), m), b = mesh(kit.box(0.5, 0.05, 0.1, 0.02), m); a.rotation.y = 0.785; b.rotation.y = -0.785; return group(a, b); },
    pick: () => { const o = mesh(kit.ring(0.34, 0.045), kit.mat('#ffd23e', { coat: 0, glow: '#ffc020', glowBy: 1.1 })); o.rotation.x = Math.PI / 2; o.castShadow = false; return group(o); },
    lay: (b, l) => {
      const u = b.unit, wide = l.how === 'wide'; sky.scale.set(l.w * u * 1.5, l.h * u * 1.5, 1);
      const foot = b.point(l.w / 2, l.h); hills[0].position.y = foot.y + (wide ? 2.6 : 1.9); hills[1].position.y = foot.y + (wide ? 2.2 : 1.6);
      const put = (o: T.Object3D, x: number, y: number, s: number) => { const p = b.point(x, y, 0.6); o.position.copy(p); o.scale.setScalar(s * u); };
      // They stand where the board and the controls leave room: on a class board.
      const room = wide && l.side.x > 150, k = l.h / 540; spots[0].g.visible = scope.visible = room; if (room) { put(spots[0].g, l.side.x * 0.42, l.h - 40 * k, 62 * k); put(scope, l.side.x * 0.42 + 50 * k, l.h - 38 * k, 46 * k); }
      put(spots[1].g, l.big.x + l.big.w + 40, l.h - 10, wide ? 52 : 24); spots[1].g.visible = room && l.acts.x - l.big.x - l.big.w > 80;
    },
    cheer: (w) => { const s = spots[w === 'mine' ? 0 : 1]; s.t = 0; s.p.arms('up'); },
    tick: (dt, now) => { void now; t += dt; if (stage.api.calm) return; (sky.material as T.ShaderMaterial).uniforms.t.value = t; spots.forEach((s, i) => { s.t += dt; if (s.t > 1.6 && s.t - dt <= 1.6) s.p.arms('down'); s.p.position.y = s.t < 1.6 ? Math.abs(Math.sin(s.t * 6)) * 0.3 : 0; s.p.look(i ? -0.8 : 0.8, 0.9); s.p.blink(Math.sin(t * 0.8 + i * 2) > 0.985 ? 0.12 : 1); }); },
  };
}

// The grown-up look: a gallery wall ----------------------------------------------------------------------------
function gallery(stage: Stage<GridApi>): Setting {
  const { kit, scene } = stage, brass = metal(kit, '#c99b4c', 0.26);
  const plaster = new T.Mesh(kit.keep(new T.PlaneGeometry(90, 60)), kit.keep(new T.MeshStandardMaterial({ color: '#7f918f', roughness: 0.96, bumpMap: speckle(kit, 0.5), bumpScale: 0.6 }))); plaster.position.z = -0.35; plaster.receiveShadow = true; scene.add(plaster);
  scene.add(new T.HemisphereLight('#c3d2dc', '#4a3a2e', 1.9)); const light = spot(stage, '#ffe2ba', 560, [-5, 11, 9], [0, 0, 0], 0.7, 0.85), low = lamp(stage, '#ffc489', 90, [8, -4, 6], 30);
  const cloth = kit.keep(new T.MeshStandardMaterial({ color: '#29414f', roughness: 0.97, bumpMap: weave(kit), bumpScale: 0.5 })), walnut = kit.mat('#3b2416', { rough: 0.4, coat: 0.5 });
  const wool = { mine: kit.mat('#f4ead2', { rough: 0.9, coat: 0, glow: '#f4ead2', glowBy: 0.22 }), theirs: kit.mat('#ec7f52', { rough: 0.9, coat: 0, glow: '#ec7f52', glowBy: 0.25 }) }, head = kit.keep(new T.SphereGeometry(0.11, 20, 12)), shaft = kit.cyl(0.03, 0.03, 0.16, 10);
  const picture = group(mesh(kit.cyl(0.07, 0.07, 0.4, 16), brass, 0, 0, 0.2).rotateX(Math.PI / 2), mesh(kit.cap(0.13, 2.1, 18), brass, 0, 0, 0.5).rotateZ(Math.PI / 2)); const bar = kit.bake(picture); scene.add(bar);
  // A narrow shelf beside the canvases, with the thread they are made of and a glass of pins.
  const beech = kit.mat('#a9784a', { rough: 0.55, coat: 0.2 }), wound = ridges(kit);
  const spool = (c: string, x: number, h: number, wide: number) => group(mesh(kit.cyl(wide, wide, 0.09, 28), beech, x, 0.045, 0), mesh(kit.cyl(wide * 0.86, wide * 0.86, h, 28), kit.keep(new T.MeshStandardMaterial({ color: c, roughness: 0.9, bumpMap: wound, bumpScale: 1.4 })), x, 0.09 + h / 2, 0), mesh(kit.cyl(wide, wide, 0.09, 28), beech, x, 0.135 + h, 0), mesh(kit.cyl(wide * 0.24, wide * 0.24, 0.012, 16), kit.mat('#2a1a10', { rough: 0.9 }), x, 0.186 + h, 0));
  const pins = group(...Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, k = 0.05 + i * 0.012, o = group(mesh(kit.cyl(0.012, 0.012, 0.5, 6), brass, 0, 0.25, 0), mesh(head, brass, 0, 0.5, 0, [0.55, 0.4, 0.55])); o.position.set(1.42 + Math.cos(a) * k, 0.1, Math.sin(a) * k); o.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32); return o; }));
  const shelf = kit.bake(group(mesh(kit.box(3.9, 0.12, 0.8, 0.03), walnut, 0, -0.06, 0), ...[-1.4, 1.4].map((x) => mesh(kit.box(0.07, 0.34, 0.5, 0.02), brass, x, -0.28, -0.12)), spool('#f0e4c6', -1.45, 0.72, 0.36), spool('#d9683c', -0.55, 0.56, 0.36), spool('#2f6f7a', 0.36, 0.72, 0.36), pins, mesh(kit.cyl(0.25, 0.2, 0.4, 24), brass, 1.42, 0.2, 0))); shelf.rotation.x = 0.16; scene.add(shelf);
  return {
    dot: kit.keep(new T.SphereGeometry(0.05, 12, 8)), dotMat: kit.mat('#d3a95c', { rough: 0.4, coat: 0.3, glow: '#d3a95c', glowBy: 0.3 }), thick: 0.042, faint: kit.mat('#a9b7bb', { rough: 1, coat: 0, glow: '#a9b7bb', glowBy: 0.2 }), more: kit.mat('#e6d9b8', { rough: 0.95, coat: 0, glow: '#e6d9b8', glowBy: 0.2 }), thread: (w) => wool[w],
    back: (rows, cols) => { const g = group(), a = cols / 2 + 0.1, b = rows / 2 + 0.1; for (const s of [-1, 1]) g.add(mesh(kit.box(cols + 0.6, 0.42, 0.24, 0.04), walnut, 0, 0, s * (b + 0.1)), mesh(kit.box(0.24, 0.42, rows + 0.6, 0.04), walnut, s * (a + 0.1), 0, 0), mesh(kit.box(cols + 0.24, 0.05, 0.05, 0.015), brass, 0, 0.19, s * (b - 0.02)), mesh(kit.box(0.05, 0.05, rows + 0.24, 0.015), brass, s * (a - 0.02), 0.19, 0)); const c = new T.Mesh(kit.keep(new T.PlaneGeometry(cols + 0.2, rows + 0.2).rotateX(-Math.PI / 2)), cloth); c.receiveShadow = true; return group(c, kit.bake(g)); },
    knot: () => group(mesh(shaft, brass, 0, 0.09, 0), mesh(head, brass, 0, 0.19, 0, [1, 0.6, 1])), glowDot: () => { const o = mesh(kit.ring(0.25, 0.025), kit.mat('#ffd98a', { rough: 0.5, coat: 0, glow: '#ffc65a', glowBy: 0.9 })); o.rotation.x = Math.PI / 2; o.castShadow = false; return group(o); },
    wrong: () => { const m = kit.mat('#ff7a5c', { rough: 0.6, coat: 0, glow: '#ff5a3a', glowBy: 0.7 }), a = mesh(kit.box(0.46, 0.03, 0.06, 0.012), m), b = mesh(kit.box(0.46, 0.03, 0.06, 0.012), m); a.rotation.y = 0.785; b.rotation.y = -0.785; return group(a, b); },
    pick: () => { const o = mesh(kit.ring(0.32, 0.03), brass); o.rotation.x = Math.PI / 2; return group(o); },
    lay: (b, l) => { const u = b.unit, even = l.small.cell === l.big.cell, wide2 = even ? l.small.x + l.small.w - l.big.x : l.big.w, mid = b.point(l.big.x + wide2 / 2, l.big.y + l.big.h / 2), half = (wide2 * u) / 2, high = b.point(l.big.x + l.big.w / 2, l.big.y - l.top.h * (l.foot ? 0 : 1) - 8); light.target.position.copy(mid); light.target.updateMatrixWorld(); light.position.set(mid.x - half * 0.5, mid.y + half * 1.5, 12); light.angle = clamp(Math.atan((half * 2) / 12), 0.35, 1.05); low.position.set(mid.x + half * 2, mid.y - half, 6); at(bar, high.x, high.y + 0.1, 0.2); bar.scale.setScalar(clamp(half * 0.3, 0.3, 1.1)); { const wide = l.how === 'wide', top = l.small.y + l.small.h, p = b.point(l.small.x + l.small.w / 2, top + Math.min(200, l.h - 150 - top) * 0.72, 0.1); at(shelf, p.x, p.y, 0.1); shelf.scale.setScalar(u * 62); shelf.visible = wide && l.h - 130 - top > 130; } bar.visible = l.foot && !even && l.how === 'wide' && l.big.y - l.plate.y - l.plate.h > 16; },
    cheer: () => {}, tick: () => {},
  };
}
function speckle(kit: Kit, by: number) { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!, d = x.createImageData(512, 512); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (kit.r() - 0.5) * 255 * by; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); x.globalAlpha = 0.5; x.filter = 'blur(3px)'; x.drawImage(c, 0, 0); const t = kit.keep(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(14, 10); return t; }
function weave(kit: Kit) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { const v = ((i + j) % 2 ? 150 : 95) + kit.r() * 30; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 4, j * 4, 4, 4); } const t = kit.keep(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(9, 9); return t; }
/** Thread wound round and round a spool. */
function ridges(kit: Kit) { const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d')!; for (let i = 0; i < 32; i++) { const g = x.createLinearGradient(0, i * 8, 0, i * 8 + 8); g.addColorStop(0, '#333'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, '#333'); x.fillStyle = g; x.fillRect(0, i * 8, 8, 8); } return kit.keep(new T.CanvasTexture(c)); }
