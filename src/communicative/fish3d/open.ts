import { openWorld, type Engine, type Room } from '../../minigames/three/open';
import { TABLES, type TableApi, type TableWorld } from './table';

/** Opens the card table on this canvas, in the look of the class. Loaded only when a game is on the screen. */
export const openTable = (canvas: HTMLCanvasElement, look: 'young' | 'adult', api: TableApi, room: Room, onLost: () => void): Promise<Engine<TableWorld>> => openWorld(canvas, TABLES[look], api, room, () => performance.now() / 1000, onLost);
