import { openWorld, type Engine, type Room } from '../../../minigames/three/open';
import type { GridApi, GridWorld } from './boards';
import { SEAS } from './sea';
import { WALLS } from './canvas';

/** Opens the picture of a game on a grid, in the look of the class. Loaded only when a game is on the screen. */
export const openGrid = (canvas: HTMLCanvasElement, game: 'ships' | 'secretPicture', look: 'young' | 'adult', api: GridApi, room: Room, onLost: () => void): Promise<Engine<GridWorld>> => openWorld(canvas, (game === 'ships' ? SEAS : WALLS)[look], api, room, () => performance.now() / 1000, onLost);
