import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js';
import { FontLoader, type Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Kit } from './kit';
import { Stage } from './stage';
import { bend, going, HELD, type Struck } from '../impact';
import { APART, whenSeen } from '../seen';
import { lookOf } from './lookOf';
import { DEEP, Pace } from '../pace';
import { onGamePhone } from '../phone/phone';

// Draws a world. The world decides what is in the picture; the engine owns the drawing: its size, how fine it is
// on this device, when to draw at all, and giving everything back at the end.

let fontOnce: Promise<Font> | null = null;
const loadFont = () => (fontOnce ??= Promise.all([
  new TTFLoader().loadAsync('/fonts/lilita/LilitaOne-Regular.ttf').then((d) => new FontLoader().parse(d as unknown as FontData)),
  document.fonts?.load('40px "Lilita One"').catch(() => null), document.fonts?.load('700 40px Karla').catch(() => null), document.fonts?.load('500 40px Fraunces').catch(() => null),
]).then(([f]) => f).catch((e) => { fontOnce = null; throw e; }));
// The letters come while the rest of the game's code is still on its way, not after it.
void loadFont().catch(() => {});

/** The canvas, and where the frame stands in it, in pixels. */
export type Room = { w: number; h: number; frame: { x: number; y: number; w: number; h: number } };
/** What the engine needs of a world. */
export type Drawn = { tick: (dt: number, now: number) => void; /** The frame changed between wide and upright. */ shape?: () => void; resize?: (room: Room) => void; dispose?: () => void };
/** How a world is lit: how strongly bright things glow (strength, spread, from how bright), and how much light comes from all round. */
export type Light = { glow: [number, number, number]; around: number };
export type Engine<W extends Drawn> = { world: W; resize: (room: Room) => void; run: (on: boolean) => void; dispose: () => void;
  /** Things are touched, or come in (impact.ts). Only how they are drawn. */ strike: (list: Struck[]) => void };

/** How fine the drawing starts on this device: 2 the whole look, 1 lighter, 0 the plainest. */
type Level = 0 | 1 | 2;
const asked = () => (window as { __miniQuality?: Level }).__miniQuality;
function firstLevel(): Level {
  const set = asked();
  if (set !== undefined) return set;
  const cores = navigator.hardwareConcurrency || 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  if (cores <= 2 || memory <= 2) return 0;
  return window.matchMedia('(pointer: coarse)').matches || cores <= 4 || memory <= 4 ? 1 : 2;
}

/** Starts a world on this canvas. Fails when the device has no WebGL, and the game shows its plain version. */
export async function openWorld<A extends { calm: boolean; /** Asked between the long parts of the start; false: stop, nobody waits for it any more. */ rest?: () => Promise<boolean> }, W extends Drawn>(canvas: HTMLCanvasElement, file: Light & { make: (stage: Stage<A>) => W; look: 'young' | 'adult' }, api: A, room: Room, now: () => number, onLost: () => void): Promise<Engine<W>> {
  const font = await loadFont();
  let level = firstLevel();
  // A phone goes down in small steps, by how long its pictures take (pace.ts).
  const pace = asked() === undefined && onGamePhone() ? new Pace(DEEP, level ? undefined : DEEP.findIndex((x) => !x.shadow)) : null;
  if (pace) level = pace.step.shadow ? 1 : 0;
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = level > 0; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.NeutralToneMapping;
  const rest = async () => { if (!api.rest || (await api.rest())) return; gl.dispose(); gl.forceContextLoss(); throw new Error('Not wanted any more'); };
  await rest();
  const kit = new Kit(font, level === 2, file.look), stage = new Stage(kit, api);
  const pm = new T.PMREMGenerator(gl), around = new RoomEnvironment(), env = pm.fromScene(around, 0.04);
  around.dispose(); pm.dispose();
  stage.scene.environment = env.texture; stage.scene.environmentIntensity = file.around;
  await rest();
  const upright = (r: Room) => r.frame.h > r.frame.w;
  stage.tall = upright(room);
  const world = file.make(stage);
  // The card is still pressed while the scene behind it is made ready (cover.ts): the shaders come on their own time.
  if (api.rest) { await rest(); await gl.compileAsync(stage.scene, stage.cam); await rest(); }
  // The frame's camera, opened out to the whole canvas.
  const lens = stage.cam.clone();
  let at = room, on = false, sized = false;
  let comp: EffectComposer | null = null;
  const dropComposer = () => { comp?.passes.forEach((p) => p.dispose()); comp?.dispose(); comp = null; };
  const size = () => {
    const { w, h } = at, ratio = Math.min(window.devicePixelRatio || 1, pace?.step.ratio ?? [1, 1.75, 2][level]);
    gl.setPixelRatio(ratio); gl.setSize(w, h, false);
    dropComposer();
    if (level === 2) {
      comp = new EffectComposer(gl, new T.WebGLRenderTarget(w * ratio, h * ratio, { type: T.HalfFloatType, samples: 4 }));
      comp.setPixelRatio(1); comp.setSize(w * ratio, h * ratio);
      comp.addPass(new RenderPass(stage.scene, lens)); comp.addPass(new UnrealBloomPass(new T.Vector2((w * ratio) / 2, (h * ratio) / 2), ...file.glow)); comp.addPass(new OutputPass());
    }
    canvas.dataset.quality = String(level); if (pace) canvas.dataset.step = String(pace.at);
  };
  // Where the frame stands now. It goes to its place in a moment when only that changes (answers opened under it).
  let box = { ...room.frame };
  const setRoom = (r: Room) => {
    if (r.w < 2 || r.h < 2 || r.frame.w < 2) return;
    const turned = upright(r) !== stage.tall, same = !!sized && !turned && r.w === at.w && r.h === at.h; at = r;
    if (turned) { stage.tall = upright(r); world.shape?.(); }
    world.resize?.(r);
    if (same) { if (!on || (api as { calm?: boolean }).calm) box = { ...r.frame }; return; }
    box = { ...r.frame }; sized = true; size();
  };
  const lighter = () => {
    level = (level - 1) as Level;
    if (!level) { gl.shadowMap.enabled = false; stage.scene.traverse((o) => { if (o instanceof T.Mesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); }); }
    size();
  };
  // The shadows are drawn for every second picture, and at last fade away.
  let turn = 0, dark = 1;
  const shade = (gap: number) => {
    if (!pace || !gl.shadowMap.enabled) return;
    const how = pace.step.shadow, map = gl.shadowMap; map.autoUpdate = how === 1; if (how === 2) map.needsUpdate = turn++ % 2 === 0;
    if (!how && dark > 0) { dark = Math.max(0, dark - gap * 1.5); map.needsUpdate = turn++ % 2 === 0; stage.scene.traverse((o) => { if (o instanceof T.DirectionalLight) o.shadow.intensity = dark; }); }
  };
  let raf = 0, last = 0, slow = 0, seen = 0, gone = false;
  // What was struck is drawn squashed or pushed, and put back as its world had it.
  let struck: Struck[] = [], held = 0;
  const bent = (ms: number) => {
    if (!struck.length) return null;
    struck = going(struck, [], ms); const side = new T.Vector3().setFromMatrixColumn(stage.cam.matrixWorld, 0), back: (() => void)[] = [];
    for (const { hit, how, at: t, side: s } of struck) {
      const o = hit.body as T.Object3D | undefined, b = o && bend(how, (ms - t) / 1000, s); if (!o || !b) continue;
      const p = o.position.clone(), z = o.scale.clone(), r = o.rotation.z, wide = Math.max(1, hit.w * 6);
      o.scale.set(z.x * b.sx, z.y * b.sy, z.z * b.sx); o.position.addScaledVector(side, b.dx * wide); o.rotation.z = r - b.turn;
      back.push(() => { o.position.copy(p); o.scale.copy(z); o.rotation.z = r; });
    }
    return back.length ? () => back.reverse().forEach((f) => f()) : null;
  };
  const draw = (ms = 0) => {
    const { w, h } = at, f = box;
    lens.position.copy(stage.cam.position); lens.quaternion.copy(stage.cam.quaternion); lens.fov = stage.cam.fov; lens.aspect = f.w / f.h;
    lens.setViewOffset(f.w, f.h, -f.x, -f.y, w, h);
    const undo = ms ? bent(ms) : null;
    if (comp) comp.render(); else gl.render(stage.scene, lens);
    undo?.();
  };
  let shown = 0, drawn = 0;
  const asNew = (ms: number) => { const k = lookOf(stage.scene, [box.x, box.y, box.w, box.h, at.w, at.h, stage.cam.fov, ...stage.cam.matrix.elements]); if (k === shown && ms - drawn < 250) return false; shown = k; drawn = ms; return true; };
  const step = (ms: number) => {
    if (!on || gone) return;
    raf = requestAnimationFrame(step);
    if (last && ms - last < APART) return;
    // At the moment of contact the drawn scene stands still for a few hundredths of a second.
    if (ms < held) { last = ms; return; }
    const gap = last ? (ms - last) / 1000 : 0.016; last = ms;
    // A device that can't keep up gets a lighter picture, one level at a time. The first pictures are always slow.
    if (pace) { if (pace.frame(gap)) size(); shade(gap); }
    else if (asked() === undefined && level && ++seen > 8) {
      slow = gap > 0.034 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 24 || (gap > 0.15 && slow > 4)) { slow = seen = 0; lighter(); }
    }
    const k = 1 - Math.exp(-Math.min(gap, 0.1) * 9); for (const x of ['x', 'y', 'w', 'h'] as const) box[x] = Math.abs(at.frame[x] - box[x]) < 0.5 ? at.frame[x] : box[x] + (at.frame[x] - box[x]) * k;
    world.tick(Math.min(gap, 0.1), now());
    // With less motion most pictures are the same as the one before: only a new one is drawn, or one every quarter of a second.
    if (!gone && (!api.calm || struck.length || asNew(ms))) draw(ms);
  };
  const lost = (e: Event) => { e.preventDefault(); if (!gone) onLost(); };
  // It runs when the game asks for it and somebody can see it.
  let wanted = false, seenNow = true;
  const go = () => { const v = wanted && seenNow; if (v === on || gone) return; on = v; last = 0; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(step); };
  const unseen = whenSeen(canvas, (v) => { seenNow = v; go(); });
  canvas.addEventListener('webglcontextlost', lost);
  setRoom(room);
  return {
    world,
    // A screen that is turned is drawn again at once, so what can be pressed is never where it was before.
    resize: (r) => { if (gone) return; const other = r.w !== at.w || r.h !== at.h; setRoom(r); if (!on || other) { world.tick(0, now()); if (!gone) draw(); } },
    run: (v) => { wanted = v; go(); },
    strike: (list) => { const ms = performance.now(); struck = going(struck, list, ms); const long = Math.max(0, ...list.map((s) => HELD[s.how] ?? 0)); if (long && on) { world.tick(0, now()); if (!gone) draw(ms); held = ms + long * 1000; struck.forEach((s) => { s.at += long * 1000; }); } },
    dispose: () => {
      gone = true; on = false; unseen(); cancelAnimationFrame(raf); canvas.removeEventListener('webglcontextlost', lost);
      world.dispose?.(); dropComposer(); kit.dispose(); env.dispose();
      stage.scene.traverse((o) => { if (o instanceof T.DirectionalLight) o.shadow.map?.dispose(); });
      // Every sprite of three.js shares one shape, and that shape remembers each renderer that drew it: without this, a game that
      // was left stayed in memory with its whole page. A game drawn at the same moment simply sends the shape again.
      new T.Sprite().geometry.dispose();
      gl.dispose(); gl.forceContextLoss();
    },
  };
}
