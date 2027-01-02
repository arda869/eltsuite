// Nobody waits for somebody who has gone. In a game where the others wait for one person (a turn, an answer about a move,
// a line of a story), whoever has waited a while can carry on without them, once: from then on nobody waits for that
// person, until they open the game again, press “I’m back” or do something. Battleships, Secret picture and Go fish have
// computer players, so there the computer plays for them (gridgame/play.ts, goFish.ts). Pure: the server runs this too.
import type { ActivityConfig } from './model';
import { currentPerson, nextRoller, type ActivityState } from './state';
import { tilesJoin } from './sameCard';
import { passWriteFinished } from './passWrite';
import { acceptedBy, counterVoters, type CounterMove } from './counters';

export type CarryAction = { type: 'carryOn' | 'back' };

/** The games where this happens, and that have no computer players. Taboo and the timer pass a turn on by themselves. */
export const waitsInTurn = (c: ActivityConfig) => !c.settings.playTeams && (['board', 'memory', 'snap', 'counters', 'passWrite'].includes(c.kind) || (c.kind === 'dominoes' && ['hands', 'team'].includes(c.settings.dominoPlay ?? '')));
/** In dominoes their tiles are needed for the line, so the computer plays them. In the other games their turns are missed. */
export const playsTheirs = (c: ActivityConfig) => c.kind === 'dominoes';

/** Who hasn't said yet whether a move counts, when it is the group who decides. */
export const votersLeft = (c: ActivityConfig, s: ActivityState, move: CounterMove) => (acceptedBy(c, s) === 'teacher' ? [] : counterVoters(s, move.by).filter(id => move.votes[id] === undefined));
/** Who hasn't passed their story on in this round. A learner's device gets only this list (`waits`). */
export const writersLeft = (s: ActivityState) => s.waits ?? (s.passOrder ?? []).filter(id => !s.passed?.includes(id) && !s.gone?.includes(id));
/** A tile of this person's that fits the line now, and at which end. */
export function fittingTile(c: ActivityConfig, s: ActivityState, id: string): { tileId: string; end: 'start' | 'end' } | undefined {
  const line = s.line ?? [];
  for (const tileId of s.hands?.[id] ?? []) {
    if (!line.length || tilesJoin(c.items, line[line.length - 1], tileId)) return { tileId, end: 'end' };
    if (tilesJoin(c.items, tileId, line[0])) return { tileId, end: 'start' };
  }
}

/** Who everyone is waiting for now. Nobody while the teacher is the one to act, or when nobody has to wait. */
export function waitsOn(c: ActivityConfig, s: ActivityState): string[] {
  if (s.phase !== 'running' || !waitsInTurn(c)) return [];
  if (c.kind === 'passWrite') return passWriteFinished(c, s) ? [] : writersLeft(s);
  if (c.kind === 'counters' && s.counterMove) return votersLeft(c, s, s.counterMove);
  // As a team there are no turns: the line waits for whoever has a tile that fits.
  if (c.kind === 'dominoes' && c.settings.dominoPlay === 'team') return s.waits ?? s.people.map(p => p.id).filter(id => fittingTile(c, s, id));
  const id = c.kind === 'board' ? nextRoller(c, s) : currentPerson(s)?.id;
  return id ? [id] : [];
}
