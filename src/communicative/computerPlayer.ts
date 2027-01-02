// Computer players, for any game that takes turns. Pure: the server's engine and a preview both use it.
//
// A game keeps its own rules. From here it takes:
//   computerPlayers(2, names)       who sits at the table, with ordinary names nobody else has
//   isComputer(id)                  whether a seat is one of them
//   chooseOne(moves, score, random) a sensible move, not always the best one
//   remembered(log, turns)          what somebody who listened would still remember
// The rule for every game: give `score` only what that player could know, its own cards and what everyone heard.
// The screen's side is useComputerTurn.ts (one turn at a time, after a moment's thought) and src/lib/sayAloud.ts.

export type ComputerPlayer = { id: string; name: string };
/** Short, ordinary names that learners can say, and that suit anyone. */
export const COMPUTER_NAMES = ['Robin', 'Alex', 'Sam', 'Jo', 'Max', 'Kim'];
export const COMPUTERS = { min: 1, max: 3, standard: 2 } as const;
/** How long a computer player seems to think, in milliseconds. */
export const THINKING = 1000;
/** How long nothing has to happen before the others can carry on without somebody. The same in every game (carryOn.ts). */
export const CARRY_WAIT = 45_000;

export const isComputer = (id: string | undefined) => !!id && /^computer-\d+$/.test(id);
/** 0, 1, 2 for the first, second and third computer player: which voice and which colour it has. */
export const computerNumber = (id: string) => (isComputer(id) ? Number(id.slice(9)) - 1 : 0);
export const computerCount = (wanted: unknown) => Math.max(COMPUTERS.min, Math.min(COMPUTERS.max, Math.round(Number(wanted ?? COMPUTERS.standard)) || COMPUTERS.standard));

/** The computer players at a table: never with the name of a person who is there. */
export function computerPlayers(count: number, people: readonly { name: string }[] = []): ComputerPlayer[] {
  const taken = new Set(people.map(p => p.name.trim().split(/\s+/)[0]?.toLocaleLowerCase()));
  const free = COMPUTER_NAMES.filter(name => !taken.has(name.toLocaleLowerCase()));
  return Array.from({ length: count }, (_, n) => ({ id: `computer-${n + 1}`, name: free[n] ?? `Player ${n + 2}` }));
}

/** The move with the best score, once each score has been nudged a little by chance: sensible, and beatable. */
export function chooseOne<T>(moves: readonly T[], score: (move: T) => number, random: () => number = Math.random, wobble = 1): T | undefined {
  let best: T | undefined, most = -Infinity;
  for (const move of moves) { const now = score(move) + random() * wobble; if (now > most) { most = now; best = move; } }
  return best;
}

/** The last things that were said aloud. Nobody remembers a whole game. */
export const remembered = <T>(log: readonly T[], turns: number): T[] => log.slice(-Math.max(0, turns));
