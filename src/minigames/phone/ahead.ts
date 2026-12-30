import { quietly } from '../../lib/quietly';
import type { MiniKind, MiniLook } from '../model';
import { pictureOf } from '../worlds';
import { onGamePhone } from './phone';

// The game most likely played next, fetched while somebody looks at a list or a result, so that Play answers at once. Only
// what isn't there yet is fetched, after everything the page itself needs. Never on a connection that is slow or saves data.

/** The game offered after this one. */
export type Next = { name: string; game: MiniKind; look: MiniLook; go: () => void };

type Line = { saveData?: boolean; effectiveType?: string };
/** Whether this connection has room for something nobody has asked for yet. */
export const roomAhead = (c: Line | undefined = (navigator as { connection?: Line }).connection, online = navigator.onLine) => online && !c?.saveData && !/(^|-)2g$|^3g$/.test(c?.effectiveType ?? '');

const had = new Set<string>();
/** Fetches a game's code and its picture in a quiet moment. Called again for the same game it does nothing. */
export function gameAhead(game: MiniKind, look: MiniLook, still = 800): () => void {
  if (!onGamePhone() || had.has(`${look}/${game}`)) return () => {};
  const t = window.setTimeout(() => {
    const go = () => {
      if (!roomAhead()) return;
      had.add(`${look}/${game}`);
      new Image().src = pictureOf(game, look);
      quietly(async () => { await import('../MiniPlayer'); await (look === 'simple' ? import('../flat/engine') : import('../three/engine')); });
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 3000 }); else go();
  }, still);
  return () => window.clearTimeout(t);
}
