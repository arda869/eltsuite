import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { bridgeWorld } from './bridge';
import { drumsLook, drumsWorld } from './drums';
import { potatoLook, potatoWorld } from './potato';
import { safariLook, safariWorld } from './safari';
import { mazeWorld } from './maze';
import { popupWorld } from './popup';
import { billWorld, streetWorld, studioWorld } from './adult';

// Every game's world. One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2 },
  safari: { make: streetWorld, glow: [0.5, 0.65, 0.82], around: 0.16 },
  drums: { make: studioWorld, glow: [0.42, 0.6, 0.85], around: 0.1 },
  potato: { make: billWorld, glow: [0.36, 0.6, 0.86], around: 0.12 },
  popup: { make: popupWorld, glow: [0.16, 0.5, 0.95], around: 0.2 },
  maze: { make: mazeWorld, glow: [0.38, 0.45, 0.95], around: 0.1 },
};
