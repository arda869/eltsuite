import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { balloonWorld } from './balloon';
import { bridgeWorld } from './bridge';
import { drumsLook, drumsWorld } from './drums';
import { potatoLook, potatoWorld } from './potato';
import { safariLook, safariWorld } from './safari';
import { mazeWorld } from './maze';
import { popupWorld } from './popup';
import { fruitWorld } from './fruit';
import { dawnWorld } from './dawn';
import { terraceWorld } from './terrace';
import { depotWorld } from './depot';
import { sortWorld } from './sort';

// Every game's world, and its grown-up one where it has one (`adult`). One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile & { adult?: WorldFile }>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2, adult: { make: bridgeWorld, glow: [0.3, 0.5, 1], around: 0.14 } },
  popup: { make: popupWorld, glow: [0.16, 0.5, 0.95], around: 0.2, adult: { make: popupWorld, glow: [0.26, 0.5, 1.1], around: 0.14 } },
  maze: { make: mazeWorld, glow: [0.38, 0.45, 0.95], around: 0.1, adult: { make: mazeWorld, glow: [0.34, 0.45, 0.95], around: 0.12 } },
  balloon: { make: balloonWorld, glow: [0.08, 0.4, 1], around: 0.2, adult: { make: dawnWorld, glow: [0.22, 0.45, 1.5], around: 0.12 } },
  fruit: { make: fruitWorld, glow: [0.08, 0.45, 1], around: 0.2, adult: { make: terraceWorld, glow: [0.22, 0.45, 1.5], around: 0.12 } },
  sort: { make: sortWorld, glow: [0.08, 0.45, 1], around: 0.2, adult: { make: depotWorld, glow: [0.22, 0.45, 1.5], around: 0.12 } },
  safari: { make: safariWorld, ...safariLook },
  drums: { make: drumsWorld, ...drumsLook },
  potato: { make: potatoWorld, ...potatoLook },
};
