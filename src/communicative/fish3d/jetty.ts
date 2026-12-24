import * as T from 'three';
import { at, clamp, COLOURS, ease, group, mesh } from '../../minigames/three/kit';
import type { Stage } from '../../minigames/three/stage';
import type { Setting, TableApi } from './table';

// Young learner: a round table at the end of a jetty, on a bright morning by the sea. The middle of the table is a pool
// under glass, with fish swimming in it. Our own small friends sit round it, each with a real fan of cards.

const FRIENDS = [['#ff8a4c', '#fff0dc', 'cat', '#2f9bff'], ['#8a6be0', '#e3d8ff', 'bear', '#ffd23e'], ['#3fbf8f', '#dff8e8', 'horn', '#ff6fb5'], ['#ffb3c8', '#ffffff', 'bunny', '#16b8b8'], ['#ffc83d', '#fff4cf', 'bear', '#ff5f6d'], ['#4aa8f0', '#dff1ff', 'cat', '#ffa62b']] as const;
const DECK = -1.55;

export function jettySetting(stage: Stage<TableApi>): Setting {
  const { scene, kit, api } = stage;
  scene.add(kit.sky('#2f8fe6', '#9fdcff', '#d8f4ff', { dir: [-0.4, 0.5, -0.8], color: '#fff3c4', power: 0.5 }));
  scene.fog = new T.Fog('#b9e8ff', 38, 130);
  const sun = stage.light('#fff1d2', 2.7, [-6, 11, 7], '#d9f3ff', '#c9a26a', 1.15, 11); sun.shadow.camera.far = 60;

  // The sea: clear and green near the jetty, blue far away, with slow bright lines where the light bends.
  const wave = { value: 0 }, sea = kit.keep(new T.ShaderMaterial({
    fog: false, uniforms: { t: wave }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w;uniform float t;
      float net(vec2 p){float a=0.;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<3;i++){p=m*p*1.35+vec2(t*.11,t*.07*float(i+1));vec2 q=abs(fract(p+.35*sin(p.yx*1.7+t*.35))-.5);a+=pow(1.-min(1.,abs(q.x+q.y-.5)*5.5),3.)*.5;}return a;}
      void main(){float d=length(w.xz-vec2(0.,-1.)),f=smoothstep(8.,46.,d);vec3 c=mix(vec3(.12,.70,.70),vec3(.03,.36,.66),f);c=mix(vec3(.38,.86,.78),c,smoothstep(5.,17.,d));
      float n=net(w.xz*.42);c+=vec3(.75,.95,.85)*n*.34*(1.-smoothstep(10.,40.,d));float s=sin(w.x*.9+t*.8+sin(w.z*1.3+t*.5)*1.4)*sin(w.z*2.1-t*.9);c+=vec3(1.)*smoothstep(.86,1.,s)*.25*smoothstep(12.,34.,d);
      c=mix(c,vec3(.66,.88,.97),smoothstep(46.,130.,d));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  const water = new T.Mesh(kit.keep(new T.PlaneGeometry(320, 320)), sea); water.rotation.x = -Math.PI / 2; water.position.y = DECK - 0.75; scene.add(water);

  // The end of the jetty: a round deck of planks on posts, with a rope round it.
  const still = new T.Group(), wood = ['#e2ad72', '#d9a064', '#e8b67e', '#d2985c'].map((c) => kit.mat(c, { rough: 0.85, coat: 0 })), post = kit.mat('#a9713f', { rough: 0.85, coat: 0 }), rope = kit.mat('#f6e6c2', { rough: 0.95, coat: 0 }), D = 7.1;
  for (let i = -14; i <= 14; i++) { const x = i * 0.5, half = Math.sqrt(Math.max(0, D * D - x * x)); if (half > 0.6) still.add(mesh(kit.box(0.47, 0.16, half * 2, 0.035), wood[(i + 28) % 4], x, DECK - 0.08, 0)); }
  for (let i = 0; i < 19; i++) {
    const a = -Math.PI * 0.97 + (i / 18) * Math.PI * 0.94, x = Math.cos(a) * (D - 0.15), z = Math.sin(a) * (D - 0.15);
    if (i % 2 === 0) { still.add(mesh(kit.cyl(0.13, 0.15, 1.75, 14), post, x, DECK + 0.05, z), mesh(kit.ball, kit.mat('#fff4e0', { rough: 0.6 }), x, DECK + 0.98, z, [0.18, 0.12, 0.18])); }
    if (i < 18) { const b = a + (Math.PI * 0.94) / 18, x2 = Math.cos(b) * (D - 0.15), z2 = Math.sin(b) * (D - 0.15), high = (k: number) => DECK + (k % 2 ? 0.5 : 0.78), p = new T.Vector3(x, high(i), z), q = new T.Vector3(x2, high(i + 1), z2), s = mesh(kit.cap(0.045, p.distanceTo(q), 8), rope); s.position.copy(p).lerp(q, 0.5); s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize()); still.add(s); }
  }
  // Two islands with palms, a hill far off, and sailing boats.
  const sand = kit.mat('#ffe6b0', { rough: 1, coat: 0 }), bark = kit.mat('#b98452', { rough: 0.9, coat: 0 });
  // One palm leaf: long, pointed, folded along its middle and hanging down at its end.
  const frond = (() => { const g = new T.PlaneGeometry(2.1, 1, 14, 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = (q.getX(i) + 1.05) / 2.1, side = q.getY(i) * 2, w = 0.3 * Math.sin(Math.PI * Math.min(1, k * 0.94 + 0.06)) ** 0.7 * (1 - k * 0.35); q.setXYZ(i, k * 1.85, 0.42 * Math.sin(k * 2.2) - k * k * 1.15 - Math.abs(side) * 0.09, side * w); } g.computeVertexNormals(); return kit.keep(g); })(), green = kit.mat('#3fae68', { rough: 0.6, coat: 0.15, sheen: '#e4ffb8', double: true });
  const palm = (h: number, lean: number) => {
    const g = new T.Group(); let x = 0, y = 0;
    for (let i = 0; i < 7; i++) { const s = mesh(kit.cyl(0.13 - i * 0.008, 0.17 - i * 0.008, h / 6.4, 10), bark, x, y + h / 14, 0); s.rotation.z = -lean * i * 0.05; g.add(s); x += Math.sin(lean * i * 0.05) * (h / 7); y += h / 7; }
    for (let i = 0; i < 9; i++) { const o = mesh(frond, green, x, y, 0, [1, i % 2 ? 1 : 0.7, 1]); o.rotation.y = (i / 9) * Math.PI * 2 + (i % 2) * 0.2; g.add(o); }
    for (const a of [0.4, 2.4, 4.4]) g.add(mesh(kit.ball, kit.mat('#8f5a34'), x + Math.cos(a) * 0.17, y - 0.14, Math.sin(a) * 0.17, 0.14));
    return g;
  };
  for (const [x, z, s, trees] of [[-15.5, -21, 1.25, 3], [16.5, -24, 1.5, 3], [1.5, -52, 2.2, 2]] as const) {
    const isle = new T.Group(); isle.add(mesh(kit.sph, sand, 0, 0, 0, [5, 0.75, 2.6]), mesh(kit.sph, kit.mat('#8fd05a', { rough: 0.9, coat: 0, sheen: '#efffb8' }), 0.3, 0.35, -0.4, [3.4, 0.85, 1.7]));
    for (let i = 0; i < trees; i++) isle.add(at(palm(3.2 + i * 0.55, i % 2 ? -1.6 : 1.5), -1.6 + i * 1.7, 0.75, -0.3 - (i % 2) * 0.4)); isle.add(mesh(kit.sph, kit.mat('#c9b79c', { rough: 1, coat: 0, flat: true }), 3.1, 0.35, 0.9, [0.7, 0.5, 0.5]));
    isle.position.set(x, DECK - 0.95, z); isle.scale.setScalar(s); still.add(isle);
  }
  still.add(mesh(kit.sph, kit.mat('#8fc7dc', { rough: 1, coat: 0 }), -26, DECK - 3, -92, [30, 9, 6]), mesh(kit.sph, kit.mat('#a3d3e4', { rough: 1, coat: 0 }), 26, DECK - 3, -100, [38, 12, 6]));

  // The table: a thick wooden ring, and the pool in the middle of it.
  const R = 3.55, r = 2.32, ring = new T.Shape(); ring.absarc(0, 0, R, 0, Math.PI * 2, false); const hole = new T.Path(); hole.absarc(0, 0, r, 0, Math.PI * 2, true); ring.holes.push(hole);
  const top = kit.keep(new T.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 72 })); top.rotateX(-Math.PI / 2); top.translate(0, -0.22, 0);
  const table = new T.Group(); table.add(mesh(top, kit.mat('#f0c187', { rough: 0.55, coat: 0.4 })), mesh(kit.cyl(R - 0.1, R - 0.5, 1.2, 60), kit.mat('#c98d53', { rough: 0.8, coat: 0 }), 0, -0.86, 0));
  for (const q of [r + 0.13, R - 0.12]) { const o = mesh(kit.keep(new T.TorusGeometry(q, 0.022, 8, 90)), kit.mat(q < 3 ? '#ffffff' : '#c98d53', { rough: 0.6 }), 0, 0.005, 0); o.rotation.x = Math.PI / 2; table.add(o); }
  // Marks in the wood, all round.
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, o = mesh(kit.box(0.02, 0.012, R - r - 0.36, 0.005), kit.mat('#dca567', { rough: 0.8, coat: 0 }), Math.sin(a) * (R + r) / 2, 0.002, Math.cos(a) * (R + r) / 2); o.rotation.y = a; o.castShadow = false; table.add(o); }
  still.add(table); scene.add(kit.bake(still));
  const pool = new T.Group(), floor = new T.Mesh(kit.keep(new T.CircleGeometry(r, 60)), kit.mat('#7fe0d6', { rough: 0.9, coat: 0, glow: '#4fd0cc', glowBy: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.24; floor.receiveShadow = true;
  const light = kit.keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: wave }, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform float t;float net(vec2 p){float a=0.;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<3;i++){p=m*p*1.3+vec2(t*.13,t*.08*float(i+1));vec2 q=abs(fract(p+.35*sin(p.yx*1.7+t*.4))-.5);a+=pow(1.-min(1.,abs(q.x+q.y-.5)*6.),3.)*.5;}return a;}void main(){float e=smoothstep(2.32,1.5,length(u));gl_FragColor=vec4(mix(vec3(.05,.45,.55),vec3(1.),step(.02,net(u*.95))),max(net(u*.95)*.5,(1.-e)*.42));}` }));
  const lines = new T.Mesh(kit.keep(new T.CircleGeometry(r, 60)), light); lines.rotation.x = -Math.PI / 2; lines.position.y = -0.225; pool.add(floor, lines);
  for (const [x, z, c] of [[-1.5, -1.1, '#ff8fb0'], [1.55, -0.95, '#ffd23e'], [1.2, 1.4, '#ff9a5a'], [-1.35, 1.35, '#a98bff']] as const) { const g = new T.Group(); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, p = mesh(kit.ball, kit.mat(c, { rough: 0.7 }), Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12, [0.07, 0.035, 0.12]); p.rotation.y = a; g.add(p); } g.position.set(x, -0.2, z); pool.add(g); }
  // Fish, each on its own way round.
  const swim = [['#ff8a3c', '#fff2dc', 1.55, 0.34, 0], ['#ffd23e', '#ffffff', 1.05, -0.42, 2], ['#ff6f91', '#ffe3ea', 1.75, 0.27, 3.6], ['#4f7df0', '#dfe9ff', 0.7, 0.5, 5], ['#ff8a3c', '#fff2dc', 1.9, -0.23, 1.3]].map(([c, b, far, pace, from]) => {
    const g = new T.Group(), body = kit.mat(c as string, { rough: 0.4, coat: 0.6 }), tail = group(mesh(kit.ball, body, 0, 0, -0.13, [0.1, 0.022, 0.13])); g.add(mesh(kit.sph, body, 0, 0, 0.03, [0.13, 0.07, 0.27]), mesh(kit.ball, kit.mat(b as string), 0, 0.045, 0.08, [0.07, 0.04, 0.1]), tail); for (const s of [-1, 1]) g.add(mesh(kit.ball, kit.toy('#1d1a22'), s * 0.095, 0.035, 0.18, 0.026), mesh(kit.ball, body, s * 0.15, -0.01, 0.02, [0.09, 0.015, 0.05]));
    tail.position.z = -0.22; g.traverse((o) => { o.castShadow = false; }); pool.add(g); return { g, tail, far: far as number, pace: pace as number, from: from as number };
  });
  const glass = new T.Mesh(kit.keep(new T.CircleGeometry(r + 0.02, 60)), kit.keep(new T.MeshPhysicalMaterial({ color: '#e9ffff', transparent: true, opacity: 0.13, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }))); glass.rotation.x = -Math.PI / 2; glass.position.y = -0.005; glass.receiveShadow = true; pool.add(glass); scene.add(pool);

  const white = kit.cloudMat('#ffffff', 0.18), clouds = new T.Group(); for (const [x, y, z, w] of [[-19, 9, -60, 5], [16, 11, -64, 6], [0, 15, -66, 6], [-40, 14, -70, 7], [42, 10, -66, 6]] as const) clouds.add(at(kit.cloud(white, w, 9), x, y, z)); scene.add(clouds);
  const boats = [['#ff6f61', -7.5, -31, 0.9], ['#ffffff', 9, -40, 1.1]].map(([c, x, z, s]) => { const g = new T.Group(), hull = mesh(kit.sph, kit.toy(c === '#ffffff' ? '#2f7fd6' : '#ffffff'), 0, 0.1, 0, [1.25, 0.42, 0.5]), sail = kit.keep(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(0, 0), new T.Vector2(1.15, 0), new T.Vector2(0, 2.5)]), { depth: 0.05, bevelEnabled: false })); g.add(hull, mesh(kit.cyl(0.05, 0.05, 2.9, 8), post, 0, 1.6, 0), mesh(sail, kit.mat(c as string, { rough: 0.8, double: true }), 0.1, 0.55, 0)); const o = mesh(sail, kit.mat('#fff3d6', { rough: 0.8, double: true }), -0.1, 0.6, 0, [-0.72, 0.85, 1]); g.add(o); g.position.set(x as number, DECK - 0.7, z as number); g.scale.setScalar(s as number); scene.add(g); return g; });
  // A string of flags from post to post behind everyone.
  const flags = new T.Group(), flag = kit.keep(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.2, 0), new T.Vector2(0.2, 0), new T.Vector2(0, -0.42)]), { depth: 0.03, bevelEnabled: false }));
  for (const s of [-1, 1]) flags.add(mesh(kit.cyl(0.08, 0.1, 5.6, 12), post, s * 6.1, DECK + 2.8, -4.6), mesh(kit.ball, kit.toy('#ffd23e'), s * 6.1, DECK + 5.7, -4.6, 0.17));
  const sag = (x: number) => DECK + 4.45 + (x / 6.1) ** 2 * 1.05; for (let i = -11; i <= 11; i++) { const x = i * 0.53, f = mesh(flag, kit.mat(COLOURS[(i + 14) % 7], { rough: 0.8 }), x, sag(x), -4.6); f.rotation.z = Math.atan((2 * 1.05 * x) / 37); flags.add(f); if (i < 11) { const p = new T.Vector3(x, sag(x), -4.6), q = new T.Vector3(x + 0.53, sag(x + 0.53), -4.6), o = mesh(kit.cap(0.014, p.distanceTo(q), 5), rope); o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); flags.add(o); } }
  scene.add(kit.bake(flags));
  const party = kit.confetti(90); scene.add(party);

  return {
    ring: 4.35, face: 1.28, top: 2.45, wide: 1.25, bend: 0.16, lit: 0.2,
    fan: { y: 0.36, z: 1.24, tilt: 0.3, size: 0.56 }, tag: { z: 1.95, tilt: 0.42, board: (w, h) => group(mesh(kit.box(w + 0.05, h + 0.05, 0.05, 0.022), kit.mat('#c98d53', { rough: 0.7 })), mesh(kit.box(w, h, 0.05, 0.02), kit.mat('#fff4da', { rough: 0.7 }), 0, 0, 0.008)) },
    sitter: (n) => {
      const [body, belly, ears, scarf] = FRIENDS[n % FRIENDS.length], pal = kit.pal({ body, belly, ears, scarf }), g = new T.Group(), SIZE = 1.95, LOW = -0.5; pal.scale.setScalar(SIZE); pal.position.y = LOW; pal.arms('hold');
      const seat = group(mesh(kit.cyl(0.72, 0.62, 0.26, 28), kit.mat(scarf, { rough: 0.8, coat: 0 }), 0, LOW - 0.1, 0), mesh(kit.cyl(0.5, 0.56, 0.8, 20), post, 0, LOW - 0.6, 0)); g.add(pal, seat);
      let to = 0, turn = 0, eye = 0, up = 0, mood: 'yes' | 'no' | 'win' | 'still' = 'still', q = 9;
      return { g, look: (aim, here, was) => { if (!aim) { to = 0; up = 0; return; } let a = Math.atan2(aim.x - here.x, aim.z - here.z) - was; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; to = clamp(a, -1.1, 1.1); up = 0.3; },
        mood: (m) => { mood = m; q = 0; if (m === 'win') pal.arms('cheer'); else if (m === 'still') pal.arms('hold'); },
        tick: (dt, now) => {
          q += dt; const calm = api.calm, s = calm ? 1 : Math.min(1, dt * 5); turn += (to * 0.55 - turn) * s; eye += (to - eye) * Math.min(1, dt * 9 + (calm ? 1 : 0)); pal.look(clamp(eye * 1.6, -1.4, 1.4), up);
          const beat = calm ? 0 : Math.max(0, 1 - q / 1.3); pal.rotation.set(mood === 'yes' ? Math.max(0, Math.sin(q * 9)) * 0.24 * beat : 0, turn + (mood === 'no' ? Math.sin(q * 11) * 0.34 * beat : 0), 0);
          pal.position.y = LOW + (calm ? 0 : mood === 'win' && q < 4 ? Math.abs(Math.sin(q * 6)) * 0.32 : Math.sin(now * 1.7 + n * 2) * 0.018); if (mood === 'win' && q > 5) { mood = 'still'; pal.arms('hold'); }
          const b = (now + n * 1.37) % 4.3; pal.blink(calm ? 1 : b < 0.16 ? 1 - ease(b < 0.08 ? b / 0.08 : (0.16 - b) / 0.08) * 0.9 : 1);
        } };
    },
    cheer: (p) => { party.at(p.x, p.y, p.z, 1.15); api.sound('end'); },
    tick: (dt, now) => {
      party.tick(dt); if (api.calm) { if (wave.value) return; wave.value = 3; now = 3; } else wave.value = now;
      for (const f of swim) { const a = f.from + now * f.pace, far = f.far + Math.sin(now * 0.4 + f.from) * 0.16; f.g.position.set(Math.cos(a) * far, -0.14, Math.sin(a) * far); f.g.rotation.y = -a + (f.pace > 0 ? 0 : Math.PI); f.tail.rotation.y = Math.sin(now * 7 + f.from) * 0.5; }
      boats.forEach((b, i) => { b.position.y = DECK - 0.7 + Math.sin(now * 0.9 + i * 2) * 0.07; b.rotation.z = Math.sin(now * 0.7 + i) * 0.05; }); clouds.position.x = Math.sin(now * 0.02) * 4;
    },
  };
}
