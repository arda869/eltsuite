import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { bridgeWorld } from './bridge';
import { cafeLook } from './cafe';
import { drumsLook, drumsWorld } from './drums';
import { potatoLook, potatoWorld } from './potato';
import { safariLook, safariWorld } from './safari';
import { mazeWorld } from './maze';
import { popupWorld } from './popup';
import { streetLook } from './street';
import { studioLook } from './studio';

// Every game's world, and its grown-up one where it has one (`adult`). One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile & { adult?: WorldFile }>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2 },
  popup: { make: popupWorld, glow: [0.16, 0.5, 0.95], around: 0.2 },
  maze: { make: mazeWorld, glow: [0.38, 0.45, 0.95], around: 0.1 },
  safari: { make: safariWorld, ...safariLook, adult: { make: safariWorld, ...streetLook } },
  drums: { make: drumsWorld, ...drumsLook, adult: { make: drumsWorld, ...studioLook } },
  potato: { make: potatoWorld, ...potatoLook, adult: { make: potatoWorld, ...cafeLook } },
};
