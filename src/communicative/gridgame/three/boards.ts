import * as T from 'three';
import { ease } from '../../../minigames/three/kit';
import type { Stage } from '../../../minigames/three/stage';
import type { Sound } from '../../../minigames/sound';
import { cellAt } from '../sentences';
import type { BoardBox, GridLayout } from '../layout';
import { WHICH, type Corners, type GridView, type Which } from './view';

// Two boards in one picture, one large and one small, which change places. Battleships has them lying as seas, Secret
// picture standing as windows or pictures. This knows where they are on the screen and in the world; what is on them
// is each game's own. A board is as many units wide as it has squares, with its middle at 0.
export * from './view';
export type GridApi = { calm: boolean; sound: (s: Sound) => void; /** Every crossing of the lines of both boards, on the screen, row by row. */ placed: (at: Corners) => void };
export type GridWorld = { lay: (l: GridLayout) => void; show: (v: GridView) => void; tick: (dt: number, now: number) => void; dispose?: () => void };

export class Boards {
  readonly at: Record<Which, T.Group> = { mine: new T.Group(), theirs: new T.Group() };
  readonly root = new T.Group();
  l: GridLayout | null = null; v: GridView | null = null;
  private from: Record<Which, [T.Vector3, number]> | null = null; private to: Record<Which, [T.Vector3, number]> | null = null; private k = 1; private far = 52.6;
  constructor(readonly stage: Stage<GridApi>, /** Lying, seen from above and a little in front; or standing. */ readonly lying: boolean, readonly tilt: number) {
    if (!lying) this.root.rotation.x = Math.PI / 2;
    this.root.add(this.at.mine, this.at.theirs); stage.scene.add(this.root); this.root.updateMatrixWorld(true);
  }
  /** Where a place on the screen is on the plane of the boards, or this much in front of it. */
  point(x: number, y: number, up = 0) {
    const { cam } = this.stage, l = this.l!, ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2((x / l.w) * 2 - 1, 1 - (y / l.h) * 2), cam);
    const n = this.lying ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1);
    return ray.ray.intersectPlane(new T.Plane(n, -up), new T.Vector3()) ?? new T.Vector3();
  }
  /** How much of the world one pixel is, at the middle of the boards. */
  get unit() { return (2 * this.far * Math.tan((this.stage.cam.fov * Math.PI) / 360)) / this.l!.h; }
  px(p: T.Vector3) { const s = this.stage.place(p); return { x: s.x * this.l!.w, y: s.y * this.l!.h }; }
  lay(l: GridLayout) {
    const { cam } = this.stage; this.l = l; cam.fov = 15; cam.aspect = l.w / l.h; cam.updateProjectionMatrix();
    /* A long lens from far away: the squares stay nearly square. */ const a = this.tilt; this.stage.aim(new T.Vector3(), this.lying ? [0, Math.cos(a), Math.sin(a)] : [0, Math.sin(a), Math.cos(a)], this.far);
    this.seat(true);
  }
  /** Finds where a board stands so that it fills its place on the screen. */
  private solve(b: BoardBox): [T.Vector3, number] {
    const { cols } = this.v!, p = this.point(b.x + b.w / 2, b.y + b.h / 2); let s = b.cell * this.unit;
    for (let i = 0; i < 8; i++) {
      const c = this.corners(p, s), x = c.map((q) => q.x), y = c.map((q) => q.y), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
      const fit = Math.min(b.w / (x1 - x0), b.h / (y1 - y0)), a = this.point((x0 + x1) / 2, (y0 + y1) / 2), want = this.point(b.x + b.w / 2, b.y + b.h / 2); p.add(want.sub(a)); s *= fit;
    }
    void cols; return [p, s];
  }
  private world(p: T.Vector3, s: number, u: number, w: number) { const v = new T.Vector3(u * s, 0, w * s); if (!this.lying) v.applyAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2); return v.add(p); }
  private corners(p: T.Vector3, s: number) { const { rows, cols } = this.v!; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.px(this.world(p, s, (a * cols) / 2, (b * rows) / 2))); }
  /** The boards go to their places: at once, or across the picture when they change places. */
  seat(now: boolean) {
    if (!this.l || !this.v) return;
    const small: Which = this.v.big === 'mine' ? 'theirs' : 'mine', to = { [this.v.big]: this.solve(this.l.big), [small]: this.solve(this.l.small) } as Record<Which, [T.Vector3, number]>;
    this.from = now || this.stage.api.calm || !this.to ? to : { mine: [this.spot('mine'), this.at.mine.scale.x], theirs: [this.spot('theirs'), this.at.theirs.scale.x] };
    this.to = to; this.k = this.from === to ? 1 : 0; this.move();
    const all = {} as Corners;
    for (const w of WHICH) { const [p, s] = to[w], { rows, cols } = this.v; all[w] = Array.from({ length: (rows + 1) * (cols + 1) }, (_, i) => this.px(this.world(p, s, (i % (cols + 1)) - cols / 2, Math.floor(i / (cols + 1)) - rows / 2))); }
    this.stage.api.placed(all);
  }
  private spot(w: Which) { return this.at[w].getWorldPosition(new T.Vector3()); }
  private move() {
    const e = ease(this.k), down = this.root.quaternion.clone().invert();
    for (const w of WHICH) {
      const [a, s] = this.from![w], [b, t] = this.to![w], p = a.clone().lerp(b, e), g = this.at[w], lift = Math.sin(e * Math.PI) * (w === this.v!.big ? 1.6 : 0.5);
      p[this.lying ? 'y' : 'z'] += lift; g.position.copy(p.applyQuaternion(down)); g.scale.setScalar(s + (t - s) * e);
    }
  }
  tick(dt: number) { if (this.k < 1 && this.from) { this.k = Math.min(1, this.k + dt / 0.55); this.move(); } }
  /** The middle of a square, on its board. */
  cell(id: string): [number, number] { const [r, c] = cellAt(id), { rows, cols, foot } = this.v!; return [c + 0.5 - cols / 2, (foot ? rows - 1 - r : r) + 0.5 - rows / 2]; }
}
/** Something that happens once and is over: a splash, a flight. Returns true when it is done. */
export type Act = (dt: number) => boolean;
export class Acts { private all: Act[] = []; add(a: Act) { this.all.push(a); } tick(dt: number) { this.all = this.all.filter((a) => !a(dt)); } }
/** Runs from 0 to 1 in this many seconds, after a wait. */
export const over = (long: number, step: (k: number) => void, end?: () => void, wait = 0): Act => { let t = -wait; return (dt) => { t += dt; if (t < 0) return false; step(Math.min(1, t / long)); if (t < long) return false; end?.(); return true; }; };
