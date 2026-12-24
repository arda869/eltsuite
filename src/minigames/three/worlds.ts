import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { bugsWorld, glasshouseWorld } from './bugs';
import { echoWorld, grottoWorld } from './echo';
import { trainWorld, yardWorld } from './train';
import { bridgeWorld } from './bridge';
import { mazeWorld } from './maze';
import { popupWorld } from './popup';
import { drumsLook, drumsWorld } from './drums';
import { potatoLook, potatoWorld } from './potato';
import { safariLook, safariWorld } from './safari';

// Every game's world, and its grown-up one where it has one (`adult`). One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile & { adult?: WorldFile }>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2, adult: { make: bridgeWorld, glow: [0.3, 0.5, 1], around: 0.14 } },
  popup: { make: popupWorld, glow: [0.16, 0.5, 0.95], around: 0.2, adult: { make: popupWorld, glow: [0.26, 0.5, 1.1], around: 0.14 } },
  maze: { make: mazeWorld, glow: [0.38, 0.45, 0.95], around: 0.1, adult: { make: mazeWorld, glow: [0.34, 0.45, 0.95], around: 0.12 } },
  safari: { make: safariWorld, ...safariLook },
  drums: { make: drumsWorld, ...drumsLook },
  potato: { make: potatoWorld, ...potatoLook },
  train: { make: trainWorld, glow: [0.15, 0.4, 0.99], around: 0.2, adult: { make: yardWorld, glow: [0.4, 0.55, 1.1], around: 0.14 } },
  bugs: { make: bugsWorld, glow: [0.14, 0.4, 0.99], around: 0.2, adult: { make: glasshouseWorld, glow: [0.12, 0.4, 1.2], around: 0.18 } },
  echo: { make: echoWorld, glow: [0.32, 0.5, 0.9], around: 0.2, adult: { make: grottoWorld, glow: [0.22, 0.5, 1.5], around: 0.1 } },
};
