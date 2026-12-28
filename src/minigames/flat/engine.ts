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
import { missing } from './missing';
import { noughts } from './noughts';
import { odd } from './odd';
import { openFlat } from './open';
import { popup } from './popup';
import { ladderClimb } from './climb';
import { doubleCoins } from './money';
import { potato } from './potato';
import { safari } from './safari';
import type { Sheet } from './sheet';
import { sort } from './sort';
import { track } from './track';
import { train } from './train';

// The simple look of every minigame. One line each: the function that draws it. The rules, the words and what can be
// pressed are the same as in the other looks (world.ts).
export type Flat = (sheet: Sheet) => World;
const FLAT: Record<MiniKind, Flat> = { bridge, popup, maze, balloon, fruit, sort, safari, drums, potato, train, bugs, echo, noughts, odd, missing, track, ladder: ladderClimb, double: doubleCoins };

export function startFlat(canvas: HTMLCanvasElement, kind: MiniKind, api: WorldApi, room: Room, now: () => number): Promise<Engine> {
  return openFlat(canvas, FLAT[kind], api, room, now);
}
