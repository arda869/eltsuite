import type { MiniKind } from '../model';
import type { World, WorldApi } from '../world';
import type { Engine } from '../three/engine';
import { bridge } from './bridge';
import { balloon } from './balloon';
import { noughts } from './noughts';
import { openFlat, type Paper } from './open';
import type { Sheet } from './sheet';

// The simple look of every minigame. One line each: the function that draws it. The rules, the words and what can be
// pressed are the same as in the other looks (world.ts).
export type Flat = (sheet: Sheet) => World;
const FLAT: Partial<Record<MiniKind, Flat>> = { bridge, balloon, noughts };

export function startFlat(canvas: HTMLCanvasElement, kind: MiniKind, api: WorldApi, room: Paper, now: () => number): Promise<Engine> {
  const make = FLAT[kind]; if (!make) throw new Error('No simple look for this game');
  return openFlat(canvas, make, api, room, now);
}
