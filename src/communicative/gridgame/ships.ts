// Battleships. Each side hides its ships on its own sea, then they take turns to fire at the other's. To fire, you
// choose a square and say its whole sentence; a shot never leaves without the English. One slip gets a quiet hint and
// another try. After a second one both sides see and hear the right sentence, and the turn passes. Then the other side
// answers, always truthfully: the app looks at their sea. The first to sink every ship wins.
import { chooseOne } from '../computerPlayer';
import type { ActivityConfig } from '../model';
import { across, both, gridWords, win, type GridConfig, type GridState, type SideId } from './game';
import { cellAt, cellId, shortAnswer, type GridWords } from './sentences';

/** cell: its left or top end. down: it lies from top to bottom. */
export type Ship = { id: string; cell: string; down: boolean };
export type ShotIs = 'miss' | 'hit' | 'sunk';
export type ShipsState = {
  fleet: Record<SideId, Ship[]>; ready: Record<SideId, boolean>;
  /** Shots that have landed on this side's sea. */ shots: Record<SideId, Record<string, 'miss' | 'hit'>>;
  /** Ships of this side that have gone down. */ sunk: Record<SideId, string[]>;
  /** Waiting for the answer. */ pending: { by: SideId; cell: string } | null;
  last: { by: SideId; cell: string; is: ShotIs; ship?: string; n: number } | null; turns: Record<SideId, number>;
};
export type ShipKind = { id: string; long: number; name: string };
const KINDS = { ferry: 'ferry', cargo: 'cargo ship', yacht: 'sailing boat', trawler: 'fishing boat', tug: 'tug', launch: 'rowing boat' };
const S = (id: keyof typeof KINDS, long: number): ShipKind => ({ id, long, name: KINDS[id] });
const FLEETS: Record<number, ShipKind[]> = {
  5: [S('yacht', 3), S('tug', 2), S('launch', 2), S('trawler', 3)],
  6: [S('cargo', 4), S('yacht', 3), S('tug', 2), S('launch', 2), S('trawler', 3)],
  7: [S('cargo', 4), S('yacht', 3), S('trawler', 3), S('tug', 2), S('launch', 2)],
  8: [S('ferry', 5), S('cargo', 4), S('yacht', 3), S('trawler', 3), S('tug', 2)],
};
export const mostShips = (squares: number) => FLEETS[squares]?.length ?? 4;
export const usualShips = (squares: number) => (squares <= 5 ? 3 : squares === 6 ? 4 : 5);
/** The ships each side has, the longest first. */
export function fleetOf(c: GridConfig): ShipKind[] {
  const size = c.settings.gridSquares ?? 6, n = Math.max(2, Math.min(mostShips(size), Math.round(Number(c.settings.gridShips ?? usualShips(size))) || 3));
  return FLEETS[size].slice(0, n).sort((a, b) => b.long - a.long);
}
export const shipCells = (ship: Ship, long: number): string[] => { const [r, c] = cellAt(ship.cell); return Array.from({ length: long }, (_, i) => cellId(r + (ship.down ? i : 0), c + (ship.down ? 0 : i))); };
const free = (w: GridWords, cell: string) => { const [r, c] = cellAt(cell); return r >= 0 && c >= 0 && r < w.side.length && c < w.top.length && !w.not.includes(cell); };
/** Why these ships can't lie like this, or null when they can. */
export function badFleet(c: GridConfig, ships: readonly Ship[]): string | null {
  const w = gridWords(c), kinds = fleetOf(c), used = new Set<string>();
  if (ships.length !== kinds.length || kinds.some((k) => ships.filter((s) => s.id === k.id).length !== 1)) return 'Put all your ships on the sea first.';
  for (const s of ships) for (const cell of shipCells(s, kinds.find((k) => k.id === s.id)!.long)) {
    if (!free(w, cell)) return 'A ship can’t lie there. Move it to free squares.';
    if (used.has(cell)) return 'Two ships are on the same square. Move one of them.';
    used.add(cell);
  }
  return null;
}
/** Everywhere a ship could lie with these others already there. */
export function placesFor(c: GridConfig, long: number, taken: ReadonlySet<string>): Omit<Ship, 'id'>[] {
  const w = gridWords(c), out: Omit<Ship, 'id'>[] = [];
  for (const down of [false, true]) w.side.forEach((_, r) => w.top.forEach((_, k) => { const p = { cell: cellId(r, k), down }; if (shipCells({ id: '', ...p }, long).every((x) => free(w, x) && !taken.has(x))) out.push(p); }));
  return out;
}
/** Ships put down by chance, with some water between them when there is room. Null: they don't fit at all. */
export function randomFleet(c: GridConfig, random: () => number = Math.random): Ship[] | null {
  const kinds = fleetOf(c);
  for (let tries = 0; tries < 160; tries++) {
    const taken = new Set<string>(), near = new Set<string>(), out: Ship[] = [];
    for (const k of kinds) {
      const all = placesFor(c, k.long, taken), clear = tries < 120 ? all.filter((p) => shipCells({ id: '', ...p }, k.long).every((x) => !near.has(x))) : all;
      if (!clear.length) break;
      const p = clear[Math.floor(random() * clear.length)]; out.push({ id: k.id, ...p });
      for (const x of shipCells({ id: '', ...p }, k.long)) { taken.add(x); const [r, q] = cellAt(x); for (const [dr, dq] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) near.add(cellId(r + dr, q + dq)); }
    }
    if (out.length === kinds.length) return out;
  }
  return null;
}

export const newShips = (): ShipsState => ({ fleet: both(() => []), ready: both(() => false), shots: both(() => ({})), sunk: both(() => []), pending: null, last: null, turns: both(() => 0) });

/** The true answer for a square of this side's sea. */
export function shotAt(c: GridConfig, s: ShipsState, side: SideId, cell: string): { is: ShotIs; ship?: Ship } {
  const kinds = fleetOf(c), ship = s.fleet[side].find((x) => shipCells(x, kinds.find((k) => k.id === x.id)?.long ?? 0).includes(cell));
  if (!ship) return { is: 'miss' };
  const rest = shipCells(ship, kinds.find((k) => k.id === ship.id)!.long).filter((x) => x !== cell && s.shots[side][x] !== 'hit');
  return { is: rest.length ? 'hit' : 'sunk', ship };
}
export const SHOT_WORDS: Record<ShotIs, string> = { miss: 'Miss.', hit: 'Hit.', sunk: 'You sank it.' };
/** What the other side says: “Miss”, or in question mode the real short answer. */
export function answerFor(w: GridWords, cell: string, is: ShotIs): string {
  const [r, c] = cellAt(cell), short = shortAnswer(w, r, c, is !== 'miss');
  return short ? (is === 'sunk' ? `${short} You sank it.` : short) : SHOT_WORDS[is];
}

export function placeFleet(c: ActivityConfig, g: GridState, side: SideId, ships: Ship[], now: number) {
  const s = g.ships!, bad = badFleet(c, ships); if (bad) throw new Error(bad);
  s.fleet = { ...s.fleet, [side]: ships.map((x) => ({ id: x.id, cell: x.cell, down: x.down === true })) }; s.ready = { ...s.ready, [side]: true };
  if (s.ready.a && s.ready.b) { g.step = 'fire'; if (c.settings.gridMinutes) g.ends = now + c.settings.gridMinutes * 60_000; }
}
/** The turn is over: the other side's, or the end when everyone has had their turns. */
export function nextTurn(c: ActivityConfig, g: GridState) {
  const s = g.ships!, by = g.turn;
  s.turns = { ...s.turns, [by]: s.turns[by] + 1 }; g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 };
  g.slip = null; g.tries = 0; g.step = 'fire'; g.turn = across(by);
  const most = c.settings.gridTurns ?? 0; if (most && s.turns.a >= most && s.turns.b >= most) endShips(g);
}
/** Out of time or turns: whoever has sunk more, then hit more, wins. */
export function endShips(g: GridState) {
  const s = g.ships!, score = (id: SideId) => s.sunk[across(id)].length * 100 + Object.values(s.shots[across(id)]).filter((x) => x === 'hit').length;
  win(g, score('a') === score('b') ? 'none' : score('a') > score('b') ? 'a' : 'b');
}
export function fireAt(g: GridState, cell: string) { g.ships!.pending = { by: g.turn, cell }; g.step = 'answer'; g.slip = null; }
export function landed(c: ActivityConfig, g: GridState) {
  const s = g.ships!, { by, cell } = s.pending!, at = across(by), { is, ship } = shotAt(c, s, at, cell);
  s.shots = { ...s.shots, [at]: { ...s.shots[at], [cell]: is === 'miss' ? 'miss' : 'hit' } };
  if (is === 'sunk') s.sunk = { ...s.sunk, [at]: [...s.sunk[at], ship!.id] };
  s.last = { by, cell, is, n: g.n + 1, ...(is === 'sunk' ? { ship: ship!.id } : {}) }; s.pending = null;
  if (is !== 'miss') g.log = g.log.map((x, i) => (i === g.log.length - 1 && x.cell === cell ? { ...x, hit: true } : x));
  if (s.sunk[at].length === s.fleet[at].length) { win(g, by); return; }
  if (is !== 'miss' && c.settings.gridAgain) { g.step = 'fire'; g.slip = null; g.tries = 0; g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 }; } else nextTurn(c, g);
}

/** Where a computer player fires: next to a hit that isn't sunk yet, usually; otherwise somewhere it hasn't tried. */
export function computerShot(c: ActivityConfig, g: GridState, random: () => number): string {
  const w = gridWords(c), s = g.ships!, at = across(g.turn), shots = s.shots[at], kinds = fleetOf(c);
  const down = new Set(s.fleet[at].filter((x) => s.sunk[at].includes(x.id)).flatMap((x) => shipCells(x, kinds.find((k) => k.id === x.id)!.long)));
  const open = w.side.flatMap((_, r) => w.top.map((_, k) => cellId(r, k))).filter((x) => free(w, x) && !shots[x]);
  // It only knows what it has been told: its hits, and which ships are down.
  const hit = (r: number, k: number) => shots[cellId(r, k)] === 'hit' && !down.has(cellId(r, k)), careless = random() < 0.6;
  return chooseOne(open, (x) => {
    if (careless) return 0;
    const [r, k] = cellAt(x); let score = (r + k) % 2 ? 0 : 0.4;
    for (const [dr, dk] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (hit(r + dr, k + dk)) score += hit(r + 2 * dr, k + 2 * dk) ? 4 : 2;
    return score;
  }, random)!;
}

/** Another side's ships leave this copy, except the ones that have gone down. At the end everyone sees both seas. */
export function shipsForLearner(g: GridState, out: GridState, mine: SideId | null) {
  if (!g.ships || !out.ships || g.step === 'won') return;
  for (const id of ['a', 'b'] as const) if (id !== mine) out.ships.fleet = { ...out.ships.fleet, [id]: g.ships.fleet[id].filter((x) => g.ships!.sunk[id].includes(x.id)) };
}
export function startShips(g: GridState) { g.ships = newShips(); g.step = 'place'; g.turn = g.round % 2 ? 'b' : 'a'; }
