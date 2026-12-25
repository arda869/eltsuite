import { openFlat, type FlatWorld } from '../../minigames/flat/open';
import { clamp, ease, type Sheet } from '../../minigames/flat/sheet';
import type { Engine, Room } from '../../minigames/three/open';
import { flatAt, type GridLayout } from '../gridgame/layout';
import { cellAt } from '../gridgame/sentences';
import type { GridApi, GridWorld } from '../gridgame/three/boards';
import { WHICH, type Corners, type GridView, type Which } from '../gridgame/three/view';
import { seaOfPaper } from './sea';
import { wallOfPaper } from './pictures';

// The games on a grid in the simple look: two boards of cut paper, one large and one small, that change places. Where they are on the
// screen is layout.ts, as in the other looks; what is on them is each game's own (sea.ts, pictures.ts). All in the pixels of the room.

export type PaperBoard = { x: number; y: number; w: number; h: number; /** A square. */ cw: number; ch: number; /** How large the board's pieces are cut, and how much they are stretched on its way to another place. */ full: number; size: number };
export type PaperGrid = GridWorld & FlatWorld;
export class PaperBoards {
  l: GridLayout | null = null; v: GridView | null = null;
  private from: Record<Which, number[]> | null = null; private to: Record<Which, number[]> | null = null; private k = 1;
  constructor(private api: GridApi) {}
  lay(l: GridLayout) { this.l = l; this.seat(true); }
  /** The boards go to their places: at once, or across the page when they change places. */
  seat(now: boolean) {
    const { l, v } = this; if (!l || !v) return; const of = (w: Which) => { const b = v.big === w ? l.big : l.small; return [b.x, b.y, b.w, b.h]; }, to = { mine: of('mine'), theirs: of('theirs') };
    this.from = now || this.api.calm || !this.to ? to : { mine: this.now('mine'), theirs: this.now('theirs') }; this.k = this.from === to ? 1 : 0; this.to = to;
    this.api.placed(Object.fromEntries(WHICH.map((w) => { const [x, y, W, h] = to[w]; return [w, Array.from({ length: (v.rows + 1) * (v.cols + 1) }, (_, i) => flatAt({ x, y, w: W, h }, v.rows, v.cols, Math.floor(i / (v.cols + 1)), i % (v.cols + 1)))]; })) as Corners);
  }
  private now(w: Which) { const e = ease(this.k); return this.from![w].map((a, i) => a + (this.to![w][i] - a) * e); }
  tick(dt: number) { this.k = Math.min(1, this.k + dt / 0.5); }
  board(w: Which): PaperBoard { const [x, y, W, h] = this.now(w), { rows, cols } = this.v!, full = Math.max(this.from![w][2], this.to![w][2]); return { x, y, w: W, h, cw: full / cols, ch: (full / W) * (h / rows), full, size: W / full }; }
  /** The middle of a square on the screen. */
  cell(id: string, b: PaperBoard): [number, number] { const { rows, foot } = this.v!, [r, c] = cellAt(id); return [b.x + (c + 0.5) * b.cw * b.size, b.y + ((foot ? rows - 1 - r : r) + 0.5) * b.ch * b.size]; }
}
/** Something that happened, and how long ago. */
export class Since<T extends object> { all: (T & { q: number })[] = []; add(x: T, wait = 0) { this.all.push({ ...x, q: -wait }); } tick(dt: number, long: number) { for (const x of this.all) x.q += dt; this.all = this.all.filter((x) => x.q < long); } }
/** From nothing to its full size with a small bounce, q seconds after it came. */
export const drop = (q: number, calm: boolean, long = 0.35) => { const k = clamp(q / long, 0, 1); return calm ? (q >= 0 ? 1 : 0) : (1 + 0.35 * Math.sin(k * Math.PI)) * k; };

/** Opens the paper boards on this canvas. */
export const openPaperGrid = (canvas: HTMLCanvasElement, game: 'ships' | 'secretPicture', api: GridApi, room: Room): Promise<Engine<GridWorld>> => openFlat(canvas, (s: Sheet<GridApi>): PaperGrid => (game === 'ships' ? seaOfPaper : wallOfPaper)(s), api, room, () => performance.now() / 1000, true);
