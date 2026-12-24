import type { MiniKind } from '../model';
import type { World } from '../world';
import type { Stage } from './stage';
import { bridgeWorld } from './bridge';
import { drumsLook, drumsWorld } from './drums';
import { cafeBoardWorld, gardenBoardWorld } from './noughts';
import { hotelDeskWorld, magicTableWorld } from './missing';
import { galleryWorld, toyShelfWorld } from './odd';
import { potatoLook, potatoWorld } from './potato';
import { safariLook, safariWorld } from './safari';
import { mazeWorld } from './maze';
import { popupWorld } from './popup';
import { riverTrack } from './trackAdult';
import { islandsTrack } from './trackYoung';

// Every game's world, and its grown-up one where it has one (`adult`). One line each: the function that builds it, how strongly bright things glow (strength, spread,
// from how bright), and how much light comes from all round.
export type WorldFile = { make: (stage: Stage) => World; glow: [number, number, number]; around: number };
export const WORLDS: Partial<Record<MiniKind, WorldFile & { adult?: WorldFile }>> = {
  bridge: { make: bridgeWorld, glow: [0.16, 0.45, 0.98], around: 0.2 },
  popup: { make: popupWorld, glow: [0.16, 0.5, 0.95], around: 0.2 },
  maze: { make: mazeWorld, glow: [0.38, 0.45, 0.95], around: 0.1 },
  safari: { make: safariWorld, ...safariLook },
  drums: { make: drumsWorld, ...drumsLook },
  noughts: { make: gardenBoardWorld, glow: [0.16, 0.45, 1.2], around: 0.2, adult: { make: cafeBoardWorld, glow: [0.35, 0.5, 1.6], around: 0.1 } },
  missing: { make: magicTableWorld, glow: [0.16, 0.45, 1.2], around: 0.2, adult: { make: hotelDeskWorld, glow: [0.35, 0.5, 1.4], around: 0.1 } },
  odd: { make: toyShelfWorld, glow: [0.16, 0.45, 1.2], around: 0.2, adult: { make: galleryWorld, glow: [0.35, 0.5, 1.4], around: 0.1 } },
  track: { make: islandsTrack, glow: [0.16, 0.45, 1.2], around: 0.2, adult: { make: riverTrack, glow: [0.42, 0.55, 1.5], around: 0.12 } },
  potato: { make: potatoWorld, ...potatoLook },
};
