// One step of a game on a grid, for Battleships and Secret picture alike. Pure: the server runs it.
import type { ActivityConfig, Participant } from '../model';
import type { ActivityState } from '../state';
import { across, both, carryOn, comeBack, follow, GRID_WAIT, gridSides, longEnough, moverOf, newGrid, note, sameWords, SIDES, sideOf, speakerOf, waitsFor, win, isGrid, type GridState, type SideId } from './game';
import { hearSquare, judge } from './hear';
import { sentenceAt, shortAnswer, cellAt } from './sentences';
import { badFleet, computerShot, endShips, fireAt, landed, nextTurn, placeFleet, randomFleet, shipsForLearner, shotAt, startShips, type Ship, type ShotIs } from './ships';
import { badDrawing, computerGuess, endSecret, guess, markAt, nextPoint, picturesFor, secretForLearner, setPicture, startSecret } from './secret';

export type GridAction =
  | { type: 'gridPlace'; ships: Ship[] } | { type: 'gridDraw'; name: string; cells: string[] }
  | { type: 'gridSay'; cell?: string; said: string[] } | { type: 'gridAnswer'; is: ShotIs } | { type: 'gridMark'; cell: string } | { type: 'gridGuess'; said: string[] }
  | { type: 'gridComputer'; n: number } | { type: 'gridHelp'; n: number } | { type: 'gridBack' } | { type: 'gridTime' } | { type: 'gridNext' };

/** A new round: the sides take turns to begin. */
export function startGrid(c: ActivityConfig, s: ActivityState, now: number, random: () => number = Math.random) {
  if (!isGrid(c.kind)) return;
  const was = s.grid ??= newGrid(), g: GridState = { ...newGrid(), round: was.round, n: was.n + 1, wins: was.wins, log: was.log, sides: gridSides(s.people), at: now, ...(was.secret ? { secret: was.secret } : {}) };
  s.grid = g;
  // Somebody who has gone is still gone in the next game.
  for (const id of SIDES) for (const x of was.sides[id].gone ?? []) { const side = sideOf(g, x); if (side) carryOn(g, side, x); }
  if (c.kind === 'ships') {
    startShips(g);
    for (const id of SIDES) if (g.sides[id].computer) { const ships = randomFleet(c, random); if (!ships) throw new Error('The ships don’t fit on this sea. Choose fewer ships or a larger sea.'); placeFleet(c, g, id, ships, now); }
  } else startSecret(c, g, random, now);
  g.round++; follow(s);
}
/** Somebody joins while it is running: a person takes the computer's place; otherwise they join the smaller side. */
export function joinGrid(c: ActivityConfig, s: ActivityState, person: Participant, now: number, random: () => number = Math.random) {
  const g = s.grid; if (!isGrid(c.kind) || !g || s.phase !== 'running' || sideOf(g, person.id)) return;
  // The computer was playing for somebody who has gone: the new one plays that side from here, and nothing starts again.
  const empty = SIDES.find((id) => g.sides[id].computer && g.sides[id].gone);
  if (empty) { const { computer: _, ...side } = g.sides[empty]; g.sides = { ...g.sides, [empty]: { ...side, who: [...side.who, person.id] } }; if (g.secret && g.turn === empty) g.secret.told = null; g.n++; g.at = now; follow(s); return; }
  if (SIDES.some((id) => g.sides[id].computer || !g.sides[id].who.length)) { s.grid = { ...g, log: [], wins: both(() => 0) }; startGrid(c, s, now, random); return; }
  const id: SideId = g.sides.a.who.length <= g.sides.b.who.length ? 'a' : 'b', side = g.sides[id];
  g.sides = { ...g.sides, [id]: { ...side, who: [...side.who, person.id], name: side.who.length === 1 ? `Team ${id === 'a' ? 1 : 2}` : side.name } };
  follow(s);
}
const strings = (v: unknown) => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 8).map((x) => x.slice(0, 240));
function tellPoint(c: ActivityConfig, g: GridState, cell: string) {
  const first = g.tries === 0, from = g.turn, who = speakerOf(g, from), to = speakerOf(g, across(from)), want = nextPoint(g.secret!, from)!;
  const ok = markAt(c, g, cell);
  if (!g.sides[from].computer) note(g, { side: from, who, cell: want, ok, first });
  if (!g.sides[across(from)].computer) note(g, { side: across(from), who: to, cell: want, ok, first, heard: true });
}
function computerMove(c: ActivityConfig, g: GridState, random: () => number) {
  const me = moverOf(g)!;
  if (g.step === 'answer') return landed(c, g);
  if (g.step === 'fire') { const cell = computerShot(c, g, random); g.shown = null; if (!g.sides[me].gone) note(g, { side: me, who: speakerOf(g, me), cell, ok: true, first: true }); return fireAt(g, cell); }
  // Secret picture: it guesses when it thinks it knows, and otherwise says its next point.
  const s = g.secret!, idea = c.settings.gridWhole ? null : computerGuess(c, g, me, random);
  if (idea) { guess(c, g, me, [idea]); if (g.winner) return; }
  s.told = { cell: nextPoint(s, me)!, n: g.n + 1 };
}
/** One step. Returns false when the action isn't one of these games'. */
export function gridTransition(c: ActivityConfig, s: ActivityState, a: { type: string }, actor: { id: string; teacher: boolean }, now: number, random: () => number = Math.random): boolean {
  if (!a.type.startsWith('grid')) return false;
  if (!isGrid(c.kind) || !s.grid) throw new Error('Use the controls for this activity.');
  if (s.phase !== 'running') throw new Error('Wait for your teacher to start.');
  const act = a as GridAction, g = s.grid, w = sameWords(c), mover = moverOf(g), mine = sideOf(g, actor.id), secret = c.kind === 'secretPicture';
  if (g.ends && now >= g.ends && g.step !== 'won') { if (secret) endSecret(g); else endShips(g); g.n++; g.at = now; follow(s); return true; }
  // Whoever does something is here again, whatever the others thought.
  if (act.type === 'gridBack' || (mine && !['gridComputer', 'gridTime'].includes(act.type))) { const back = comeBack(g, actor.id); if (act.type === 'gridBack') { if (back) { g.n++; g.at = now; follow(s); } return true; } }
  // Only the person whose turn it is speaks for a team. The teacher can do anything for anyone.
  const turn = (side: SideId) => { if (g.sides[side].computer) throw new Error(`Wait for ${g.sides[side].name}.`); if (!actor.teacher && actor.id !== speakerOf(g, side)) throw new Error(mine === side ? 'It’s somebody else’s turn in your team.' : 'Wait for your turn.'); };
  const at = (...steps: GridState['step'][]) => { if (!steps.includes(g.step)) throw new Error('Wait for the next step.'); };
  switch (act.type) {
    case 'gridPlace': case 'gridDraw': {
      at('place');
      const side = mine ?? (actor.teacher ? SIDES.find((id) => !(secret ? g.secret!.pictures[id] : g.ships!.ready[id])) : null);
      if (!side) throw new Error('Wait for your turn.');
      if (act.type === 'gridPlace') { if (secret) throw new Error('Use the controls for this activity.'); if (g.ships!.ready[side]) throw new Error('Your ships are already on the sea.'); placeFleet(c, g, side, Array.isArray(act.ships) ? act.ships : [], now); break; }
      if (!secret) throw new Error('Use the controls for this activity.');
      if (g.secret!.pictures[side]) throw new Error('Your picture is ready.');
      const cells = strings2(act.cells), name = String(act.name ?? '').trim().slice(0, 40), bad = badDrawing(c, cells, name); if (bad) throw new Error(bad);
      setPicture(c, g, side, { name, names: [name, name.replace(/^(?:a|an|the|my)\s+/i, '')], cells, more: [] }, now); break;
    }
    case 'gridSay': {
      const said = strings(act.said); if (!said.length) throw new Error('Say it or type it first.');
      if (secret) {
        // Against the computer: it marks exactly what it heard.
        at('tell'); turn(g.turn); if (!g.sides[across(g.turn)].computer) throw new Error('Say it to them. They mark what they hear.');
        const h = hearSquare(said, w), want = nextPoint(g.secret!, g.turn)!;
        const cell = h.sure ?? (h.maybe.includes(want) ? want : undefined);
        if (!cell) { g.slip = { why: 'again', cell: '', ...(h.maybe.length ? { word: h.maybe.slice(0, 2).join(' ') } : {}) }; break; }
        tellPoint(c, g, cell); break;
      }
      at('fire'); turn(g.turn);
      const cell = String(act.cell ?? ''), [r, k] = cellAt(cell);
      if (!/^\d+:\d+$/.test(cell) || r >= w.side.length || k >= w.top.length) throw new Error('Choose a square first.');
      if (w.not.includes(cell)) throw new Error('We don’t say that. Choose another square.');
      if (g.ships!.shots[across(g.turn)][cell]) throw new Error('You’ve already fired there. Choose another square.');
      const by = g.turn, who = speakerOf(g, by), j = judge(said, w, r, k), first = !g.slip;
      g.shown = null;
      if (j.ok) { note(g, { side: by, who, cell, ok: true, first }); fireAt(g, cell); break; }
      // Something quite different, once, may be the microphone: it isn't counted as a try.
      const free = j.why === 'again' && !g.slip;
      if (!free) { g.tries++; note(g, { side: by, who, cell, ok: false, first, said: said[0].slice(0, 120) }); }
      g.slip = { why: j.why, cell, ...(j.word ? { word: j.word } : {}) };
      if (g.tries >= 2) { nextTurn(c, g); g.shown = { by, cell, n: g.n + 1 }; }
      break;
    }
    case 'gridAnswer': {
      at('answer'); turn(mover!);
      const { cell } = g.ships!.pending!, { is } = shotAt(c, g.ships!, mover!, cell), short = shortAnswer(w, ...cellAt(cell), true);
      if (act.is !== is && !(short && is === 'sunk' && act.is === 'hit')) throw new Error(is === 'miss' ? 'Look at your sea again. There’s no ship there.' : is === 'sunk' && act.is === 'hit' ? 'Look again. That was the last part of this ship.' : is === 'hit' && act.is === 'sunk' ? 'Look again. Part of this ship is still there.' : 'Look at your sea again. There’s a ship there.');
      landed(c, g); break;
    }
    case 'gridMark': {
      if (!secret) throw new Error('Use the controls for this activity.');
      at('tell'); turn(across(g.turn)); if (g.sides[g.turn].computer && !g.secret!.told) throw new Error(`Wait for ${g.sides[g.turn].name}.`);
      const cell = String(act.cell ?? ''); if (!/^\d+:\d+$/.test(cell)) throw new Error('Choose a point.');
      g.secret!.guess = null; tellPoint(c, g, cell);
      if (g.secret!.told) g.secret!.told = { ...g.secret!.told, n: g.n + 1 };
      break;
    }
    case 'gridGuess': {
      if (!secret) throw new Error('Use the controls for this activity.');
      at('tell'); const side = mine ?? (actor.teacher ? across(g.turn) : null); if (!side) throw new Error('Wait for your turn.');
      if (c.settings.gridWhole && side === g.turn) throw new Error('Tell them your picture first.');
      if (g.secret!.waits[side]) throw new Error('Wait for the next point, then guess again.');
      const said = strings(act.said); if (!said.length) throw new Error('Say it or type it first.');
      if (!g.secret!.marks[across(side)].length) throw new Error('Wait until there’s a line on the grid, then guess.');
      guess(c, g, side, said); break;
    }
    case 'gridComputer':
      if (!mover || !g.sides[mover].computer || act.n !== g.n) throw new Error('Wait for the next turn.');
      computerMove(c, g, random); break;
    case 'gridTime': return true;
    case 'gridHelp':
      // Nobody waits for somebody who has gone: after a while anyone can move the game on, and the teacher at once.
      if (g.step === 'won' || act.n !== g.n || (mover && g.sides[mover].computer)) throw new Error('The game has moved on.');
      if (!actor.teacher && !longEnough(g, now)) throw new Error('Give them a little longer.');
      // A learner who has waited goes on for good: from now on nobody waits for them, until they are back. The teacher moves the game on by one step.
      if (!actor.teacher && g.step !== 'place') { const side = waitsFor(g, actor.id); if (!side) throw new Error('It’s your turn.'); carryOn(g, side, speakerOf(g, side)); g.slip = null; g.tries = 0; break; }
      if (g.step === 'place') {
        for (const id of SIDES) if (!actor.teacher && id === mine) continue; else if (secret ? !g.secret!.pictures[id] : !g.ships!.ready[id]) {
          if (!actor.teacher) for (const x of g.sides[id].who) carryOn(g, id, x);
          if (!secret) placeFleet(c, g, id, randomFleet(c, random)!, now);
          else { const all = picturesFor(c).filter((p) => p.name !== g.secret!.pictures[across(id)]?.name), p = all[Math.floor(random() * all.length)]; if (!p) throw new Error('No picture fits this grid.'); setPicture(c, g, id, { name: p.name, names: p.names, cells: p.cells, more: p.more }, now); }
        }
      } else if (g.step === 'answer') landed(c, g);
      else if (g.step === 'fire') { g.shown = null; nextTurn(c, g); }
      else { const cell = nextPoint(g.secret!, g.turn)!; markAt(c, g, cell); }
      break;
    case 'gridNext':
      if (!actor.teacher && (g.step !== 'won' || !mine)) throw new Error('Finish this game first.');
      startGrid(c, s, now, random); return true;
    default: return false;
  }
  g.n++; g.at = now; follow(s);
  return true;
}
const strings2 = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 60) : []);

/** What a learner's device is sent: its own side, and of the other only what has been said, hit or marked. */
export function gridForLearner(s: ActivityState, out: ActivityState, learnerId: string) {
  const g = s.grid, o = out.grid; if (!g || !o) return;
  const mine = sideOf(g, learnerId);
  // A point they marked in the wrong place says where it should have been, so it waits until the end.
  o.log = g.log.filter((x) => x.who === learnerId && (g.step === 'won' || !x.heard || x.ok));
  if (g.slip && mine !== g.turn) o.slip = null;
  if (s.phase === 'revealed') return;
  shipsForLearner(g, o, mine); secretForLearner(g, o, mine);
}
/** What the computer players say in this game, so that it can be recorded once. */
export const pointText = (c: ActivityConfig, cell: string) => { const [r, k] = cellAt(cell); return sentenceAt(sameWords(c), r, k); };
export { badFleet, GRID_WAIT, win };
