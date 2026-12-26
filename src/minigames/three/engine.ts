import type { MiniKind, MiniLook } from '../model';
import type { World, WorldApi } from '../world';
import { openWorld, type Engine as Opened, type Room } from './open';
import { WORLDS } from './worlds';

// Draws a minigame: finds its world, and opens it (open.ts).
export type { Room };
export type Engine = Opened<World>;

/** Starts a game's world on this canvas. Fails when the device has no WebGL, and the player shows its plain version. */
export async function startEngine(canvas: HTMLCanvasElement, kind: MiniKind, look: MiniLook, api: WorldApi, room: Room, now: () => number, onLost: () => void): Promise<Engine> {
  const adult = look === 'adult' ? WORLDS[kind]?.adult : undefined, file = adult ?? WORLDS[kind];
  if (!file) throw new Error('No world for this game');
  return openWorld(canvas, { ...file, make: (stage) => { stage.kit.dress = api.dress; return file.make(stage); }, look: adult ? 'adult' : 'young' }, api, room, now, onLost);
}
