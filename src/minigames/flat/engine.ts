import type { MiniKind } from '../model';
import type { World, WorldApi } from '../world';
import type { Engine } from '../three/engine';
import type { Room } from '../three/open';
import { bridge } from './bridge';
import { balloon } from './balloon';
import { bugs } from './bugs';
import { drums } from './drums';
import { echo } from './echo';
import { fruit } from './fruit';
import { maze } from './maze';
import { noughts } from './noughts';
import { openFlat } from './open';
import { popup } from './popup';
import { potato } from './potato';
import { safari } from './safari';
import type { Sheet } from './sheet';
import { sort } from './sort';
import { train } from './train';

// The simple look of every minigame. One line each: the function that draws it. The rules, the words and what can be
// pressed are the same as in the other looks (world.ts).
export type Flat = (sheet: Sheet) => World;
const FLAT: Partial<Record<MiniKind, Flat>> = { bridge, balloon, bugs, drums, echo, fruit, maze, noughts, popup, potato, safari, sort, train };

export function startFlat(canvas: HTMLCanvasElement, kind: MiniKind, api: WorldApi, room: Room, now: () => number): Promise<Engine> {
  const make = FLAT[kind]; if (!make) throw new Error('No simple look for this game');
  return openFlat(canvas, make, api, room, now);
}
