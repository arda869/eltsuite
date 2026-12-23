import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { bridgeWorld } from './bridge';

// Every game's world. One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2 },
};
