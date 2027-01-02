import {normalise, splitKey} from '../lib/questions';
import { calledCards, cardFace, cardWonBy, facesPair, openLine, sameOrder, tilesJoin } from './sameCard';
import { pairConfigForLearner, pairStart, pairStateForLearner, pairTransition, type PairAction, type PairState } from './pairActivities';
import { passWriteForLearner, passIfAll, passStoriesOn, startPassWrite, writeLine, type PassStory } from './passWrite';
import { checkTiles, dealTiles, moveTile, solveTiles, tilesForLearner, turnTile } from './tiles';
import { callSnap, dealSnap, snapForLearner, turnSnapCard, type SnapCall, type SnapCard } from './snap';
import { startFish, fishForLearner, fishItemsForLearner, fishTransition, newFish, type FishAction, type FishState } from './goFish';
import { newGrid, isGrid, type GridState } from './gridgame/game';
import { gridForLearner, gridTransition, startGrid, type GridAction } from './gridgame/play';
import { fittingTile, waitsInTurn, waitsOn, type CarryAction } from './carryOn';
import { CARRY_WAIT } from './computerPlayer';
import { cancelCounter, decideCounter, proposeCounter, settleCounter, startCounters, voteCounter, type CounterMove, type CounterResult } from './counters';
import { bingoCards, bingoClaim, checkDominoes, dominoTiles, shuffled, validateActivity, type ActivityConfig, type Participant, boardJumps, boardStyleOf, boardMoverOf, mazeStart, mazeFinish, mazeAdjacent, hasActivityKey } from './model';

export type ActivityState = {
  actorRevisions?: Record<string, number>;
  deckSides?: Record<string, 'a' | 'b'>;
  paths?: Record<string, string[]>;
  logicMarks?: Record<string, Record<string, 'x' | 'yes'>>;
  usedClues?: Record<string, string[]>;
  completed?: string[];
  responseChecks?: Record<string, { correct: boolean | null; fields: Record<string, boolean>; message?: string }>;

  /** What a teacher who played had of their own (playPartner.ts). Never sent to a learner. */ away?: Record<string, Record<string, unknown>>;
  /** People the others carried on without, until they are back (carryOn.ts), and since when everyone has waited for the same person. */ gone?: string[]; waitFrom?: number;
  /** On a learner's device, what it can't work out itself: who hasn't passed their story on yet (Pass and write), or who has a tile that fits (dominoes as a team). */ waits?: string[];
  seq: number; phase: 'ready' | 'running' | 'revealed' | 'ended'; people: Participant[]; turn: number;
  positions: Record<string, number>; skip: Record<string, boolean>; scores: Record<string, number>; die: number | null;
  // Board with a coin: the last flip. `die` then holds the squares it moved (1 or 2).
  coin?: 'heads' | 'tails' | null;
  lastRollSeq?: number;
  order: string[]; agreed: string[]; submitted: boolean; checked: boolean; correct: boolean | null;
  cards: Record<string, string[]>; marked: Record<string, string[]>; called: string[]; currentCall: string | null;
  claims: Record<string, { valid: boolean; lines: number; uncalled: string[] }>;
  deckMap?: Record<string,{itemId:string;side:'a'|'b'}>; faceUp: string[]; won: Record<string, string>; deck: string[];
  /** Pelmanism: the cards that are out of play, and who has them (cardWonBy). */ taken?: Record<string, string>;
  assignments: Record<string, string[]>; cardIndex: number; round: number;
  answers: Record<string, Record<string, string>>; details: Record<string, Record<string, string>>;
  opinions: Record<string, { value: number; reason: string }>;
  summaries?: Record<string, string>;
  foundPoints?: Record<string, Record<string, {x: number; y: number}>>;
  surveyResults?: Record<string, Record<string, number>>;
  found: Record<string, string[]>; startedAt: number | null; endsAt: number | null;
  // Dominoes, taking turns: each learner's tiles, and the line of tiles on the table (in order).
  hands?: Record<string, string[]>; line?: string[]; finished?: string[];
  // Dominoes on your own: each learner's own line.
  lines?: Record<string, string[]>;
  // Pass and write: the stories, the circle they move round (learner ids) and who has passed this round.
  stories?: PassStory[]; passOrder?: string[]; passed?: string[];
  // Four-sided tiles: each tile's solved place and hidden turn (teacher only), where each tile lies, its turns,
  // and the last check of every touching edge.
  tileMap?: Record<string, { at: number; offset: number }>; tilePlaces?: string[]; tileTurns?: Record<string, number>; tileChecks?: Record<string, boolean>;
  // Snap: every card and its group, and the deck still to turn (teacher only); the pile everyone sees, how many
  // cards have turned and are left, the last call, who sits out and wrong calls.
  snapCards?: Record<string, { text: string; group: string }>; snapDeck?: string[]; snapPile?: SnapCard[]; snapTurned?: number; snapLeft?: number;
  snapLast?: SnapCall | null; snapOut?: string[]; snapWrong?: Record<string, number>;
  // Counters on a board: where each counter is, the move waiting for the group, the last decision and the winner.
  counters?: Record<string, string>; counterMove?: CounterMove | null; counterLast?: CounterResult | null; counterWinner?: string | null;
  // Go fish: who sits where, every hand (teacher only), the question being asked and the last answer.
  fish?: FishState;
  // Battleships and Secret picture: the two sides, what each has hidden (teacher only), and what has been said.
  grid?: GridState;
} & PairState;
export type ActivityAction =
  | { type: 'start' | 'reveal' | 'end' | 'reset' | 'settle' | 'nextTurn' | 'claim' | 'agree' | 'check' | 'skip' | 'gotIt' | 'swap' | 'timerElapsed' }
  | { type: 'roll'; die: number; coin?: 'heads' | 'tails' }
  | { type: 'turnOrder'; ids: string[] }
  | { type: 'call'; itemId: string }
  | { type: 'mark'; itemId: string }
  | { type: 'flip'; cardId: string }
  | { type: 'order'; ids: string[] }
  | { type: 'place'; tileId: string; end: 'start' | 'end'; who?: string }
  | { type: 'pass' }
  | { type: 'assign'; assignments: Record<string, string[]> }
  | { type: 'answer'; itemId: string; value: string; detail?: string }
  | { type: 'opinion'; value: number; reason?: string }
  | { type: 'found'; x: number; y: number }
  | { type: 'summary'; text: string }
  | { type: 'guess'; itemId: string; value: string }
  | { type: 'mazeStep'; itemId: string }
  | { type: 'mazeRestart' | 'checkResponse' | 'finishResponse' }
  | { type: 'logicMark'; row: number; col: number }
  | { type: 'clue'; itemId: string }
  | { type: 'submitForm'; values: Record<string, string> }
  | { type: 'passLine'; text: string; round: number }
  | { type: 'passOn' }
  | { type: 'moveTile'; tileId: string; to: number }
  | { type: 'turnTile'; tileId: string }
  | { type: 'snapTurn' }
  | { type: 'snap'; at: number; /** The teacher calls for a team. */ who?: string }
  | { type: 'counterPropose'; counter: string; to: string }
  | { type: 'counterVote'; moveId: number; accept: boolean }
  | { type: 'counterCancel' | 'counterPass' }
  | CarryAction
  | FishAction
  | GridAction
  | PairAction;
export type ActivityActor = { id: string; teacher: boolean };

export function initialActivity(c: ActivityConfig, people: Participant[], random: () => number = Math.random): ActivityState {
  const deckMap: NonNullable<ActivityState['deckMap']> = {};
  if(c.kind==='memory')for(const item of c.items)for(const side of ['a','b'] as const){let id='';for(let tries=0;tries<32;tries++){id=Math.floor(random()*4294967295).toString(36)+Math.floor(random()*4294967295).toString(36);if(!deckMap[id])break;}if(deckMap[id])throw new Error('Shuffle the cards again.');deckMap[id]={itemId:item.id,side};}
  return {
    paths: {}, logicMarks: {}, usedClues: {}, completed: [], responseChecks: {}, deckSides: Object.fromEntries(Object.entries(deckMap).map(([id, face]) => [id, face.side])),
    actorRevisions: {}, seq: 0, phase: 'ready', people: c.settings.turnOrder === 'random' ? shuffled(people, random) : [...people], turn: 0,
    positions: Object.fromEntries(people.map(p => [p.id, 0])), skip: {}, scores: {}, die: null, coin: null,
    order: ['strips', 'dominoes', 'ranking', 'speaking'].includes(c.kind) ? shuffled(c.items.map(i => i.id), random) : c.items.map(i => i.id),
    agreed: [], submitted: false, checked: false, correct: null,
    cards: c.kind === 'bingo' ? bingoCards(c, people, random) : {}, marked: {}, called: [], currentCall: null, claims: {},
    faceUp: [], won: {}, ...(c.kind === 'memory' ? { taken: {} } : {}), deckMap, deck: c.kind === 'memory' ? shuffled(Object.keys(deckMap), random) : [],
    assignments: {}, cardIndex: 0, round: 0, answers: {}, details: {}, opinions: {}, found: {}, startedAt: null, endsAt: null,
    ...(c.kind === 'tiles' ? dealTiles(c, random) : {}),
    ...(c.kind === 'snap' ? dealSnap(c, random) : {}),
    ...(c.kind === 'counters' ? startCounters(c, people) : {}),
    ...(c.kind === 'goFish' ? { fish: newFish() } : {}),
    ...(isGrid(c.kind) ? { grid: newGrid() } : {}),
  };
}

/** Dominoes from their own tiles: tiles for someone who joins after the deal. In a race, the whole set. Otherwise a fair
 *  share, from whoever has the most. */
export function joinDominoes(c: ActivityConfig, s: ActivityState, id: string, random: () => number = Math.random): void {
  if (c.kind !== 'dominoes' || !s.hands || !s.line || s.hands[id]) return;
  if (c.settings.dominoPlay === 'solo') {
    const ids = c.items.map(i => i.id), first = Object.values(s.lines ?? {})[0]?.[0] ?? ids[0];
    s.lines = { ...s.lines, [id]: [first] }; s.hands = { ...s.hands, [id]: shuffled(ids.filter(x => x !== first), random) }; return;
  }
  const hands: Record<string, string[]> = { ...s.hands, [id]: [] };
  for (;;) {
    const most = Object.keys(hands).reduce((a, b) => (hands[b].length > hands[a].length ? b : a));
    if (hands[most].length - hands[id].length < 2) break;
    hands[id] = [...hands[id], hands[most][hands[most].length - 1]]; hands[most] = hands[most].slice(0, -1);
  }
  s.hands = hands;
}

export const currentPerson = (s: ActivityState) => s.people[s.turn % Math.max(1, s.people.length)];
export const learnerCallVisibility = (c: ActivityConfig): 'none' | 'current' | 'list' =>
  c.settings.learnerCalls ?? (c.settings.showCalls ? 'current' : 'none');
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && new Set(a).size === a.length && a.every(id => b.includes(id));
/** What a Pelmanism card shows. */
const deckFace = (c: ActivityConfig, s: ActivityState, id: string) => { const at = s.deckMap?.[id] ?? { itemId: id.slice(0, -2), side: id.endsWith(':b') ? 'b' as const : 'a' as const }; return cardFace(c.items.find(i => i.id === at.itemId), at.side); };

/** A tile goes down on the line, or on this learner's own, and the turn passes to the next person with tiles. */
function putTile(c: ActivityConfig, s: ActivityState, who: string, tileId: string, end: 'start' | 'end'): void {
  const play = c.settings.dominoPlay;
  if (!s.hands || !s.line) return;
  const hand = s.hands[who] ?? [];
  if (!hand.includes(tileId)) throw new Error('You don’t have that tile.');
  const line = play === 'solo' ? s.lines?.[who] ?? [] : s.line;
  // It fits when the halves that touch are a pair, whichever tile with those words it is.
  const fits = !line.length || (end === 'end' ? tilesJoin(c.items, line[line.length - 1], tileId) : tilesJoin(c.items, tileId, line[0]));
  if (!fits) throw new Error('That tile doesn’t fit there. Try the other end, or another tile.');
  s.hands = { ...s.hands, [who]: hand.filter((id) => id !== tileId) };
  const placed = end === 'end' ? [...line, tileId] : [tileId, ...line], rest = play === 'solo' ? s.hands[who] : Object.values(s.hands).flat();
  const opened = openLine(c.items, placed, rest), next = opened ?? placed, over = !rest.length || !opened;
  if (play === 'solo') s.lines = { ...s.lines, [who]: next }; else s.line = next;
  if ((!s.hands[who].length || (play === 'solo' && over)) && !s.finished?.includes(who)) { s.finished = [...(s.finished ?? []), who]; s.scores = { ...s.scores, [who]: (s.scores[who] ?? 0) + Math.max(1, s.people.length - (s.finished.length - 1)) }; }
  if (play === 'solo') { if (s.people.every((p) => !s.hands![p.id] || s.finished?.includes(p.id))) { s.checked = true; s.correct = true; s.phase = 'revealed'; } }
  else if (over) { s.checked = true; s.correct = true; s.phase = 'revealed'; }
  else if (play !== 'team' && s.people.length) { for (let k = 0; k < s.people.length; k++) { s.turn = (s.turn + 1) % s.people.length; if ((s.hands[currentPerson(s)!.id] ?? []).length) break; } }
}
/** The computer plays the tiles of whoever has gone: one that fits when it is their turn, or the turn passes. As a team, every tile that fits when nobody here has one. */
function playForGone(c: ActivityConfig, s: ActivityState): void {
  if (c.kind !== 'dominoes' || !s.hands || !s.gone?.length) return;
  const team = c.settings.dominoPlay === 'team', here = s.people.filter(p => !s.gone!.includes(p.id));
  for (let n = 0, passed = 0; n < c.items.length * 2 + s.people.length && s.phase === 'running' && passed < s.people.length; n++) {
    if (team && here.some(p => fittingTile(c, s, p.id))) return;
    const id = team ? s.gone.find(x => fittingTile(c, s, x)) : currentPerson(s)?.id;
    if (!id || !s.gone.includes(id)) return;
    const tile = fittingTile(c, s, id);
    if (tile) { putTile(c, s, id, tile.tileId, tile.end); passed = 0; } else { s.turn = (s.turn + 1) % s.people.length; passed++; }
  }
}

// This transition runs against the canonical state, inside the live service's transaction.
// A client supplies intent, not replacement scores or another learner's responses.
export function transition(c: ActivityConfig, state: ActivityState, a: ActivityAction, actor: ActivityActor, now: number, random: () => number = Math.random): ActivityState {
  const member = state.people.some(p => p.id === actor.id);
  if (!actor.teacher && !member) throw new Error('Join this activity before playing.');
  const teacherOnly = () => { if (!actor.teacher) throw new Error('Your teacher controls this step.'); };
  const ownTurn = () => { if (!actor.teacher && currentPerson(state)?.id !== actor.id) throw new Error('Wait for your turn.'); };
  const running = () => { if (state.phase !== 'running') throw new Error('Wait for your teacher to start.'); };
  const itemExists = (id: string) => c.items.some(i => i.id === id);
  let s: ActivityState = structuredClone(state);
  const advance = () => {
    if (!s.people.length) return;
    for (let n = 0; n < s.people.length * 2; n++) {
      s.turn = (s.turn + 1) % s.people.length;
      const id = currentPerson(s)!.id;
      if (s.gone?.includes(id)) continue;
      if (!s.skip[id]) break;
      delete s.skip[id];
    }
  };
  // Whoever does something is here again, whatever the others thought.
  const back = !!s.gone?.includes(actor.id);
  if (back) s.gone = s.gone!.filter(id => id !== actor.id);
  switch (a.type) {
    case 'back': break;
    case 'carryOn': {
      // Once, for good: nobody waits for them from here, until they are back.
      running();
      const who = waitsOn(c, s);
      if (!who.length || (!actor.teacher && who.includes(actor.id))) throw new Error('The game has moved on.');
      if (!actor.teacher && now - (s.waitFrom ?? 0) < CARRY_WAIT) throw new Error('Give them a little longer.');
      s.gone = [...new Set([...(s.gone ?? []), ...who])];
      if (c.kind === 'passWrite') passIfAll(c, s);
      else if (s.counterMove) { const ok = decideCounter(c, s, s.counterMove); if (ok !== null) { settleCounter(c, s, ok); if (s.phase === 'running') advance(); } }
      else if (c.kind === 'dominoes') playForGone(c, s);
      else if (who.includes(currentPerson(s)?.id ?? '')) { if (c.kind === 'memory') s.faceUp = []; s.die = null; advance(); }
      break;
    }
    case 'start':
      teacherOnly();
      if (validateActivity(c).length) throw new Error(validateActivity(c)[0].message);
      if (state.phase !== 'ready') throw new Error('Reset the activity before starting again.');
      if (!s.people.length) throw new Error('Add learners before starting.');
      s.phase = 'running'; s.startedAt = now;
      if (['speaking', 'taboo'].includes(c.kind)) s.endsAt = now + (c.settings.seconds ?? 60) * 1000;
      // Dominoes in turns: one tile starts the line; the rest are dealt round the group.
      // Taking turns or as a team: the tiles are dealt round the group. On your own: everyone gets them all.
      const play = c.settings.dominoPlay;
      if (c.kind === 'dominoes' && (play === 'hands' || play === 'team' || play === 'solo')) {
        const ids = c.items.map((i) => i.id), first = ids[Math.floor(random() * ids.length)];
        const rest = shuffled(ids.filter((id) => id !== first), random);
        s.line = [first]; s.finished = [];
        if (play === 'solo') {
          s.lines = Object.fromEntries(s.people.map((p) => [p.id, [first]]));
          s.hands = Object.fromEntries(s.people.map((p) => [p.id, shuffled(rest, random)]));
        } else {
          s.hands = Object.fromEntries(s.people.map((p) => [p.id, [] as string[]]));
          rest.forEach((id, n) => s.hands![s.people[n % s.people.length].id].push(id));
        }
      }
      // Guess my answers: everyone gets the shapes in their own order, and the next person's chart to guess.
      if (c.kind === 'guessChart') {
        s.cards = Object.fromEntries(s.people.map((p) => [p.id, shuffled(c.items.map((i) => i.id), random)]));
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, s.people.length > 1 ? [s.people[(n + 1) % s.people.length].id] : []]));
        s.round = 0;
      }
      if (c.kind === 'cue' && !Object.keys(s.assignments).length) {
        const items = shuffled(c.items, random);
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [items[n % items.length].id]]));
      }
      if (c.kind === 'spot') s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [String(n % 2)]]));
      pairStart(c, s, random);
      if (c.kind === 'passWrite') startPassWrite(c, s);
      if (c.kind === 'goFish') startFish(c, s, now, random);
      if (isGrid(c.kind)) startGrid(c, s, now, random);
      break;
    case 'reset': teacherOnly(); s = initialActivity(c, s.people, random); break;
    case 'reveal': teacherOnly(); s.phase = 'revealed'; if(['strips','dominoes'].includes(c.kind)){s.order=c.items.map(i=>i.id);s.correct=true;s.checked=true;}if(c.kind==='memory')s.faceUp=[...s.deck];if(c.kind==='tiles')solveTiles(c,s);break;
    case 'end': teacherOnly(); s.phase = 'ended'; s.endsAt = null; break;
    case 'assign': {
      teacherOnly();
      if (c.kind !== 'cue') throw new Error('This activity doesn’t use cue cards.');
      for (const [id, cards] of Object.entries(a.assignments)) {
        if (!s.people.some(p => p.id === id) || !cards.every(itemExists)) throw new Error('Choose a learner and an available card.');
      }
      s.assignments = structuredClone(a.assignments); break;
    }
    case 'roll': {
      running();
      if (c.kind !== 'board') throw new Error('Use the controls for this activity.');
      // The next player's roll also ends the last turn, so nobody has to press a "Finish turn" button.
      if (s.die !== null) { const again = c.items[s.positions[currentPerson(s)!.id]]?.special === 'again'; s.die = null; if (!again) advance(); }
      if (!actor.teacher && currentPerson(s)?.id !== actor.id) throw new Error('Wait for your turn.');
      // A die moves 1 to 6 squares. Heads moves 1 and tails moves 2.
      let steps: number;
      if (boardMoverOf(c.settings.mover) === 'coin') {
        if (a.coin !== 'heads' && a.coin !== 'tails') throw new Error('Flip the coin.');
        steps = a.coin === 'heads' ? 1 : 2;
        if (a.die !== steps) throw new Error('Flip the coin again.');
        s.coin = a.coin;
      } else {
        if (!Number.isInteger(a.die) || a.die < 1 || a.die > 6) throw new Error('Roll a six-sided die.');
        steps = a.die; s.coin = null;
      }
      const who = currentPerson(s)!.id;
      const pos = Math.min(c.items.length - 1, (s.positions[who] ?? 0) + steps);
      const item = c.items[pos]; s.positions[who] = pos; s.die = steps;
      s.lastRollSeq = state.seq + 1;
      if (boardStyleOf(c.settings.boardStyle) === 'ladders') { const jump = boardJumps(c.items.length)[pos]; if (jump !== undefined) s.positions[who] = jump; }
      if (item.special === 'back') s.positions[who] = Math.max(0, pos - Math.max(1, item.move ?? 2));
      if (item.special === 'miss') s.skip[who] = true;
      if (pos === c.items.length - 1 || item.special === 'finish') { s.phase = 'ended'; s.scores[currentPerson(s)?.teamId ?? who] = 1; }
      break;
    }
    case 'nextTurn':
      running(); ownTurn();
      if (c.kind === 'board') {
        if (s.die === null) throw new Error(boardMoverOf(c.settings.mover) === 'coin' ? 'Flip the coin first.' : 'Roll the die first.');
        const again = c.items[s.positions[currentPerson(s)!.id]]?.special === 'again';
        s.die = null; if (!again) advance();
      } else throw new Error('Use the controls for this activity.');
      break;
    case 'call':
      teacherOnly(); running();
      if (c.kind !== 'bingo' || !itemExists(a.itemId) || s.called.includes(a.itemId)) throw new Error('Choose an item that has not been called.');
      s.called.push(a.itemId); s.currentCall = a.itemId; break;
    case 'mark': {
      running();
      if (c.kind !== 'bingo' || !s.cards[actor.id]?.includes(a.itemId) || a.itemId === '__free__') throw new Error('Choose a square on your card.');
      const marks = s.marked[actor.id] ?? []; s.marked[actor.id] = marks.includes(a.itemId) ? marks.filter(id => id !== a.itemId) : [...marks, a.itemId];
      delete s.claims[actor.id]; break;
    }
    case 'claim':
      running();
      if (c.kind !== 'bingo' || !s.cards[actor.id]) throw new Error('Choose your Bingo card first.');
      s.claims[actor.id] = bingoClaim(s.cards[actor.id], s.marked[actor.id] ?? [], calledCards(c, s.called), c.settings.gridSize ?? 4, c.settings.winRule); break;
    case 'flip': {
      running(); ownTurn();
      if (c.kind !== 'memory' || !s.deck.includes(a.cardId) || cardWonBy(s, a.cardId) || s.faceUp.includes(a.cardId) || s.faceUp.length === 2) throw new Error('Choose a face-down card.');
      if (c.settings.memoryLayout === 'two' && s.faceUp.length && s.deckMap?.[s.faceUp[0]]?.side === s.deckMap?.[a.cardId]?.side) throw new Error('Choose a card from the other group.');
      s.faceUp.push(a.cardId);
      const [x, y] = s.faceUp.map(id => deckFace(c, s, id));
      if (s.faceUp.length === 2 && facesPair(c.items, x, y)) {
        const who = currentPerson(s)!, taken = s.taken ?? Object.fromEntries(s.deck.flatMap(id => { const by = cardWonBy(s, id); return by ? [[id, by]] : []; }));
        s.taken = { ...taken, [s.faceUp[0]]: who.id, [s.faceUp[1]]: who.id };
        // The pair of the teacher's list that these words are.
        const pair = c.items.find(i => !s.won[i.id] && facesPair([i], x, y)); if (pair) s.won[pair.id] = who.id;
        const scoreId = who.teamId ?? who.id; s.scores[scoreId] = (s.scores[scoreId] ?? 0) + 1;
        s.faceUp = [];
        // Over when no two cards left are a pair: with a word on two pairs, a few can be left without one.
        const left = s.deck.filter(id => !s.taken![id]);
        if (!left.some((id, n) => left.slice(n + 1).some(other => facesPair(c.items, deckFace(c, s, id), deckFace(c, s, other)) && (c.settings.memoryLayout !== 'two' || s.deckMap?.[id]?.side !== s.deckMap?.[other]?.side)))) s.phase = 'ended';
      }
      break;
    }
    case 'settle': running(); ownTurn(); if (c.kind !== 'memory' || s.faceUp.length !== 2) throw new Error('Turn over two cards first.'); s.faceUp = []; advance(); break;
    case 'place': {
      // A tile goes at either end of the line, only where it fits: its left half matches the end's right half.
      running();
      const play = c.settings.dominoPlay;
      if (play !== 'team' && play !== 'solo') ownTurn(); // As a team or on your own, there are no turns.
      if (c.kind !== 'dominoes' || !s.hands || !s.line) throw new Error('There are no tiles in this activity.');
      const who = actor.teacher && play !== 'solo' && play !== 'team' ? currentPerson(s)?.id ?? '' : actor.teacher ? (a.who ?? '') : actor.id;
      putTile(c, s, who, a.tileId, a.end); playForGone(c, s);
      break;
    }
    case 'pass':
      running(); ownTurn();
      if (c.kind !== 'dominoes' || !s.hands) throw new Error('There’s nothing to pass.');
      s.turn = (s.turn + 1) % Math.max(1, s.people.length); playForGone(c, s);
      break;
    case 'order':
      running();
      if (!['ranking', 'strips', 'dominoes'].includes(c.kind) || !sameIds(a.ids, c.items.map(i => i.id))) throw new Error('Keep every item in the list once.');
      s.order = [...a.ids]; s.agreed = []; s.submitted = false; s.checked = false; s.correct = null; break;
    case 'agree':
      running();
      if (!['ranking', 'strips'].includes(c.kind) || !member) throw new Error('Only this group can agree on the order.');
      if (!s.agreed.includes(actor.id)) s.agreed.push(actor.id);
      s.submitted = s.people.every(p => s.agreed.includes(p.id)); break;
    case 'check':
      running();
      if (c.kind === 'tiles') { checkTiles(c, s); break; }
      if (!['strips', 'dominoes'].includes(c.kind)) throw new Error('There’s no order to check in this activity.');
      s.checked = true; s.correct = c.kind === 'dominoes' ? checkDominoes(c.items, s.order) : sameOrder(c.items, s.order); break;
    case 'answer': {
      running();
      const item = c.items.find(i => i.id === a.itemId);
      if (!item || !['findSomeone', 'survey', 'guessChart', 'formFill'].includes(c.kind)) throw new Error('Choose an available question.');
      if (c.kind === 'formFill') {
        if (!member || typeof a.value !== 'string' || a.value.length > 5000) throw new Error('Write an answer of up to 5,000 characters.');
        if (item.fieldKind === 'choice' && a.value && !item.options?.includes(a.value)) throw new Error('Choose an available option.');
        if (item.fieldKind === 'rating' && a.value && !['1', '2', '3', '4', '5'].includes(a.value)) throw new Error('Choose a rating from 1 to 5.');
        if (item.fieldKind === 'date' && a.value && (!/^\d{4}-\d{2}-\d{2}$/.test(a.value) || !Number.isFinite(Date.parse(a.value)) || new Date(a.value).toISOString().slice(0,10) !== a.value)) throw new Error('Choose a valid date.');
        if (item.fieldKind === 'tick') { let values: unknown; try { values = JSON.parse(a.value || '[]'); } catch { throw new Error('Choose available tick boxes.'); } if (!Array.isArray(values) || values.some(v => typeof v !== 'string' || !item.options?.includes(v)) || new Set(values).size !== values.length) throw new Error('Choose available tick boxes.'); }
        s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: a.value };
        s.completed = (s.completed ?? []).filter(id => id !== actor.id); if (s.responseChecks) delete s.responseChecks[actor.id]; break;
      }
      if (c.kind === 'guessChart') {
        if (s.round !== 0) throw new Error('The charts have been swapped. Guess your partner’s answers now.');
        s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: String(a.value ?? '').slice(0, 80) };
        break;
      }
      if (c.kind === 'survey' && !item.options?.includes(a.value)) throw new Error('Choose one of the available answers.');
      if (c.kind === 'findSomeone') {
        if (!s.people.some(p => p.id === a.value) || a.value === actor.id) throw new Error('Choose a classmate.');
        // With only one other person here, theirs is the only name there is.
        if (c.settings.nameOnce && s.people.length > 2 && Object.entries(s.answers[actor.id] ?? {}).some(([id, value]) => id !== a.itemId && value === a.value)) throw new Error('Choose a name you have not used yet.');
      }
      s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: a.value };
      if (a.detail !== undefined) s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.detail.slice(0, 1000) };
      break;
    }
    case 'summary':
      running();
      if (c.kind !== 'survey' || !member || typeof a.text !== 'string') throw new Error('Write a summary of your survey.');
      s.summaries = {...s.summaries, [actor.id]: a.text.slice(0, 2500)}; break;
    case 'opinion':
      running();
      if (c.kind !== 'opinion' || !Number.isFinite(a.value) || a.value < 0 || a.value > 100) throw new Error('Choose a place on the line.');
      if (!actor.teacher && c.settings.pinMove === false && s.opinions[actor.id]) throw new Error('Your pin is already saved.');
      s.opinions[actor.id] = { value: a.value, reason: (a.reason ?? '').slice(0, 1000) }; break;
    case 'found': {
      running();
      if (c.kind !== 'spot' || !member || !Number.isFinite(a.x) || !Number.isFinite(a.y) || a.x < 0 || a.x > 100 || a.y < 0 || a.y > 100) throw new Error('Choose a point inside your picture.');
      const points = { ...s.foundPoints?.[actor.id] }, own = s.found[actor.id] ?? [];
      const existing = Object.entries(points).find(([, point]) => Math.hypot(point.x - a.x, point.y - a.y) <= 3);
      if (existing) { delete points[existing[0]]; s.found[actor.id] = own.filter(id => id !== existing[0]); }
      else {
        const hit = c.settings.differences?.find(d => Math.hypot(d.x - a.x, d.y - a.y) <= d.radius);
        const id = hit?.id ?? `mark-${state.seq + 1}`;
        if (points[id]) { delete points[id]; s.found[actor.id] = own.filter(v => v !== id); }
        else { points[id] = { x: a.x, y: a.y }; if (hit && !own.includes(id)) s.found[actor.id] = [...own, id]; }
      }
      s.foundPoints = { ...s.foundPoints, [actor.id]: points }; break;
    }
    case 'mazeRestart':
      running(); if (c.kind !== 'languageMaze' || !member) throw new Error('Open your language maze first.');
      s.paths = { ...s.paths, [actor.id]: [] }; if (s.responseChecks) delete s.responseChecks[actor.id]; s.completed = (s.completed ?? []).filter(id => id !== actor.id); break;
    case 'mazeStep': {
      running(); if (c.kind !== 'languageMaze' || !member || !itemExists(a.itemId)) throw new Error('Choose a cell in your maze.');
      const path = s.paths?.[actor.id] ?? [], key = c.settings.mazePath ?? [];
      if (path.includes(a.itemId)) { s.paths = { ...s.paths, [actor.id]: path.slice(0, path.indexOf(a.itemId) + 1) }; s.completed = (s.completed ?? []).filter(id => id !== actor.id); if (s.responseChecks) delete s.responseChecks[actor.id]; break; }
      // Before the first step the learner stands on Start, so a move from Start takes Start as the first step.
      const from = path.length ? path : a.itemId !== mazeStart(c) && mazeAdjacent(c, mazeStart(c), a.itemId) ? [mazeStart(c)] : [];
      const correct = a.itemId === key[from.length] && (!from.length ? a.itemId === mazeStart(c) : mazeAdjacent(c, from.at(-1)!, a.itemId));
      // Wrong turns tried from this square stay marked until the learner moves on the right way.
      const tried = correct ? {} : Object.fromEntries(Object.entries(s.responseChecks?.[actor.id]?.fields ?? {}).filter(([, v]) => v === false));
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct: null, fields: correct ? { [a.itemId]: true } : { ...tried, [a.itemId]: false }, message: correct ? '' : c.settings.maze?.kind === 'sounds' ? 'Not that way. Say it again and listen for the sound.' : 'Not that way. Try another way.' } };
      if (correct) { s.paths = { ...s.paths, [actor.id]: [...from, a.itemId] }; if (a.itemId === mazeFinish(c)) { s.completed = [...new Set([...(s.completed ?? []), actor.id])]; s.responseChecks[actor.id] = { correct: true, fields: {}, message: 'You reached Finish.' }; } }
      break;
    }
    case 'logicMark': {
      running(); const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [];
      if (c.kind !== 'logicGrid' || !member || !Number.isInteger(a.row) || !Number.isInteger(a.col) || a.row < 0 || a.row >= rows.length || a.col < 0 || a.col >= cols.length) throw new Error('Choose a cell in your logic grid.');
      const key = `${a.row}:${a.col}`, marks = { ...s.logicMarks?.[actor.id] };
      if (!marks[key]) marks[key] = 'x'; else if (marks[key] === 'x') marks[key] = 'yes'; else delete marks[key];
      s.logicMarks = { ...s.logicMarks, [actor.id]: marks }; if (s.responseChecks) delete s.responseChecks[actor.id]; s.completed = (s.completed ?? []).filter(id => id !== actor.id); break;
    }
    case 'clue': {
      running(); if (c.kind !== 'logicGrid' || !member || !itemExists(a.itemId)) throw new Error('Choose a clue.');
      const used = s.usedClues?.[actor.id] ?? []; s.usedClues = { ...s.usedClues, [actor.id]: used.includes(a.itemId) ? used.filter(id => id !== a.itemId) : [...used, a.itemId] }; break;
    }
    case 'submitForm': {
      running(); if (c.kind !== 'formFill' || !member || !a.values || typeof a.values !== 'object' || Object.keys(a.values).length > c.items.length) throw new Error('Complete your form first.');
      for (const item of c.items) s = transition(c, s, { type: 'answer', itemId: item.id, value: a.values[item.id] ?? (item.fieldKind === 'tick' ? '[]' : '') }, actor, now, random);
      s = transition(c, s, { type: 'checkResponse' }, actor, now, random); break;
    }
    case 'checkResponse': case 'finishResponse': {
      running(); if (!member || !['logicGrid', 'formFill', 'cue', 'speaking'].includes(c.kind)) throw new Error('Use the controls for this activity.');
      const fields: Record<string, boolean> = {};
      if (c.kind === 'logicGrid' && !c.settings.logicSolution?.length && (c.settings.logicRows ?? []).some((_, row) => (c.settings.logicColumns ?? []).filter((_, col) => s.logicMarks?.[actor.id]?.[`${row}:${col}`] === 'yes').length !== 1)) throw new Error('Mark one yes in every row before finishing.');
      if (c.kind === 'logicGrid' && c.settings.logicSolution?.length) {
        const marks = s.logicMarks?.[actor.id] ?? {};
        (c.settings.logicRows ?? []).forEach((_, row) => (c.settings.logicColumns ?? []).forEach((_, col) => { const cell = `${row}:${col}`; const yes = c.settings.logicSolution![row] === col;
          // Crosses are the learner's own notes: one is wrong on a right match, but none has to be there.
          if (yes || marks[cell]) fields[cell] = (marks[cell] === 'yes') === yes; }));
      }
      if (c.kind === 'formFill') {
        const own = s.answers[actor.id] ?? {}, filled = (item: typeof c.items[number]) => item.fieldKind === 'tick' ? (own[item.id] ?? '[]') !== '[]' : !!own[item.id]?.trim();
        if (c.items.some(item => item.required !== false && !filled(item))) throw new Error('Complete the required fields first.');
        for (const item of c.items) if (item.accepted?.some(v => v.trim())) {
          // Compared as a typed gap is: capitals, spaces, the kind of apostrophe and end punctuation don't count.
          const normalTick = (v: string) => { let selected: string[]; try { selected = JSON.parse(v); } catch { selected = v.split(';').map(x => x.trim()); } return Array.isArray(selected) ? selected.map(x => normalise(String(x))).sort().join('\0') : ''; };
          fields[item.id] = item.accepted.some(value => item.fieldKind === 'tick' ? normalTick(own[item.id] ?? '[]') === normalTick(value) : normalise(own[item.id] ?? '') === normalise(value));
        }
      }
      const keyed = Object.keys(fields).length > 0, correct = keyed ? Object.values(fields).every(Boolean) : null;
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct, fields, message: correct === true ? 'All the answers we can check are correct.' : correct === false && c.kind === 'logicGrid' && Object.entries(fields).every(([cell, ok]) => ok || !s.logicMarks?.[actor.id]?.[cell]) ? 'Right so far. Mark a yes in every row.' : correct === false ? 'Check the marked answers and try again.' : 'Your answers are saved for your teacher.' } };
      if (correct !== false) s.completed = [...new Set([...(s.completed ?? []), actor.id])]; break;
    }
    case 'turnOrder': {
      // The teacher changes who plays after whom while the game runs. The learner whose turn it is keeps it.
      teacherOnly();
      if (!['board', 'memory', 'taboo'].includes(c.kind) && !c.settings.playTeams) throw new Error('Nobody takes turns in this activity.');
      if (!Array.isArray(a.ids) || !sameIds(a.ids, s.people.map(p => p.id))) throw new Error('The learners in this game have changed. Try again.');
      const now_ = currentPerson(s)?.id;
      s.people = a.ids.map(id => s.people.find(p => p.id === id)!);
      s.turn = Math.max(0, s.people.findIndex(p => p.id === now_));
      break;
    }
    case 'gotIt': case 'skip': {
      running(); ownTurn();
      if (c.kind !== 'taboo' || (s.endsAt !== null && now >= s.endsAt)) throw new Error('This turn has finished.');
      if (a.type === 'gotIt' && c.settings.scoring !== false) { const who = currentPerson(s)!; const key = who.teamId ?? who.id; s.scores[key] = (s.scores[key] ?? 0) + 1; }
      s.cardIndex++; if (s.cardIndex >= c.items.length) s.phase = 'ended'; break;
    }
    case 'timerElapsed':
      running();
      if(c.kind!=='speaking'||c.settings.mode!=='groups'||s.people.length!==2||s.endsAt===null||now<s.endsAt)throw new Error('Wait for this speaking turn to finish.');
      advance();s.round++;s.startedAt=now;s.endsAt=now+(c.settings.seconds??60)*1000;break;
    case 'guess': {
      // A guess about the partner's chart: which of the prompts this answer is about.
      running();
      if (c.kind !== 'guessChart' || s.round !== 1) throw new Error('Wait for your teacher to swap the charts.');
      if (!itemExists(a.itemId) || (a.value && !itemExists(a.value))) throw new Error('Choose one of the prompts.');
      s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.value };
      break;
    }
    case 'swap':
      if (c.kind === 'guessChart') { teacherOnly(); running(); s.round = 1; break; }
      // A learner can pass the Taboo card on once the turn's time is up, so groups never wait for the teacher.
      if (!actor.teacher && !(c.kind === 'taboo' && state.phase === 'running' && state.endsAt !== null && now >= state.endsAt)) teacherOnly();
      if (!['speaking', 'taboo'].includes(c.kind) || !['running', 'ended'].includes(s.phase)) throw new Error('Start the speaking turns first.');
      advance(); s.round++; s.phase = 'running'; s.startedAt = now; s.endsAt = now + (c.settings.seconds ?? 60) * 1000; break;
    case 'passLine':
      running(); if (c.kind !== 'passWrite' || actor.teacher || !member) throw new Error('Open your story first.');
      writeLine(c, s, actor.id, a.text, a.round); break;
    case 'passOn':
      teacherOnly(); running(); if (c.kind !== 'passWrite') throw new Error('Use the controls for this activity.');
      passStoriesOn(c, s); break;
    case 'moveTile': case 'turnTile':
      running(); if (c.kind !== 'tiles') throw new Error('Use the controls for this activity.');
      if (a.type === 'moveTile') moveTile(s, a.tileId, a.to); else turnTile(s, a.tileId);
      break;
    case 'snapTurn':
      // The player whose turn it is turns the next card over (or the teacher does), for everyone at once.
      running(); if (c.kind !== 'snap') throw new Error('Use the controls for this activity.');
      ownTurn(); turnSnapCard(s); advance(); break;
    case 'snap': {
      running(); const who = actor.teacher ? state.people.find(p => p.letter && p.id === a.who) : state.people.find(p => p.id === actor.id);
      if (c.kind !== 'snap' || !who) throw new Error('Only players can call Snap.');
      callSnap(c, s, who.id, who.teamId ?? who.id, a.at, id => s.people.find(p => p.id === id)?.name ?? 'Someone');
      break;
    }
    case 'counterPropose': {
      running(); if (c.kind !== 'counters') throw new Error('Use the controls for this activity.');
      ownTurn(); proposeCounter(c, s, currentPerson(s)!.id, a.counter, a.to, state.seq + 1);
      // Everyone else has gone: nobody is left to ask.
      if (s.gone?.length && decideCounter(c, s, s.counterMove!)) { settleCounter(c, s, true); if (s.phase === 'running') advance(); }
      break;
    }
    case 'counterVote': {
      running(); if (c.kind !== 'counters' || (!actor.teacher && !member)) throw new Error('Use the controls for this activity.');
      if (voteCounter(c, s, actor.id, actor.teacher, a.moveId, a.accept) !== null && s.phase === 'running') advance();
      break;
    }
    case 'counterCancel':
      running(); if (c.kind !== 'counters') throw new Error('Use the controls for this activity.');
      cancelCounter(s, actor.id, actor.teacher); break;
    case 'counterPass':
      // No space to move to, or nothing to say: the turn moves on.
      running(); if (c.kind !== 'counters') throw new Error('Use the controls for this activity.');
      ownTurn(); if (s.counterMove) throw new Error('Wait for the group to answer.'); advance(); break;
    default:
      if (!fishTransition(c, s, a, actor, now, random) && !gridTransition(c, s, a, actor, now, random) && !pairTransition(c, state, s, a, actor)) throw new Error('Choose an available action.');
  }
  if (!actor.teacher) s.actorRevisions = { ...s.actorRevisions, [actor.id]: (state.actorRevisions?.[actor.id] ?? 0) + 1 };
  // How long everyone has waited: since somebody else is waited for, or since the one they wait for did something.
  if (waitsInTurn(c)) { const before = waitsOn(c, state); if (s.waitFrom === undefined || actor.teacher || back || before.includes(actor.id) || before.join() !== waitsOn(c, s).join()) s.waitFrom = now; }
  s.seq = state.seq + 1;
  return s;
}

// Server-side projection: never send another learner's card or an unrevealed opinion.
export function stateForLearner(c: ActivityConfig, s: ActivityState, learnerId: string): ActivityState {
  const out = structuredClone(s);
  delete out.away;
  out.paths = s.paths?.[learnerId] ? { [learnerId]: s.paths[learnerId] } : {};
  out.logicMarks = s.logicMarks?.[learnerId] ? { [learnerId]: s.logicMarks[learnerId] } : {};
  out.usedClues = s.usedClues?.[learnerId] ? { [learnerId]: s.usedClues[learnerId] } : {};
  out.responseChecks = s.responseChecks?.[learnerId] ? { [learnerId]: s.responseChecks[learnerId] } : {};
  out.completed = (s.completed ?? []).filter(id => id === learnerId);
  out.actorRevisions = s.actorRevisions?.[learnerId] !== undefined ? {[learnerId]: s.actorRevisions[learnerId]} : {};
  if (c.settings.memoryLayout !== 'two') delete out.deckSides;
  out.deckMap = Object.fromEntries(Object.entries(s.deckMap??{}).filter(([id])=>s.faceUp.includes(id)||cardWonBy(s,id)));
  out.cards = s.cards[learnerId] ? { [learnerId]: s.cards[learnerId] } : {};
  out.marked = s.marked[learnerId] ? { [learnerId]: s.marked[learnerId] } : {};
  out.assignments = s.assignments[learnerId] ? { [learnerId]: s.assignments[learnerId] } : {};
  out.answers = s.answers[learnerId] ? { [learnerId]: s.answers[learnerId] } : {};
  out.details = s.details[learnerId] ? { [learnerId]: s.details[learnerId] } : {};
  out.claims = s.claims[learnerId] ? { [learnerId]: s.claims[learnerId] } : {};
  out.summaries = s.summaries?.[learnerId] ? {[learnerId]: s.summaries[learnerId]} : {};
  out.foundPoints = s.foundPoints?.[learnerId] ? {[learnerId]: s.foundPoints[learnerId]} : {};
  out.found = s.found[learnerId] ? { [learnerId]: s.found[learnerId] } : {};
  // Guess my answers: your partner's chart (once swapped), and the guesses someone made about yours.
  if (c.kind === 'guessChart' && s.round >= 1) {
    const partner = s.assignments[learnerId]?.[0];
    const guesser = Object.entries(s.assignments).find(([, ids]) => ids?.[0] === learnerId)?.[0];
    if (partner) { if (s.cards[partner]) out.cards[partner] = s.cards[partner]; if (s.answers[partner]) out.answers[partner] = s.answers[partner]; }
    if (guesser) { out.assignments[guesser] = s.assignments[guesser]; if (s.details[guesser]) out.details[guesser] = s.details[guesser]; }
  }
  if (c.kind === 'survey') out.surveyResults = Object.fromEntries(c.items.filter(item => s.answers[learnerId]?.[item.id]).map(item => [item.id, surveyCounts(s, item.id)]));
  // Other learners' pins: after the teacher reveals them (default), once you've saved your own, or all the time.
  if (c.kind === 'opinion' && !opinionsShown(c, s, learnerId)) out.opinions = s.opinions[learnerId] ? { [learnerId]: s.opinions[learnerId] } : {};
  else if (c.kind === 'opinion' && c.settings.showNames === false) out.opinions = Object.fromEntries(Object.values(s.opinions).map((v, n) => [`anonymous-${n}`, v]));
  if (c.kind === 'passWrite') passWriteForLearner(c, s, out, learnerId);
  delete out.tileMap;
  if (c.kind === 'snap') snapForLearner(out);
  // Their tiles come in another order, so that it gives nothing away: only here is it known whose tile fits.
  if (c.kind === 'dominoes' && c.settings.dominoPlay === 'team' && waitsInTurn(c)) out.waits = waitsOn(c, s);
  if (c.kind === 'goFish') fishForLearner(s, out, learnerId);
  if (isGrid(c.kind)) gridForLearner(s, out, learnerId);
  if (c.kind === 'bingo') {
    const visibility = learnerCallVisibility(c);
    out.currentCall = visibility === 'current' ? s.currentCall : null;
    out.called = visibility === 'list' ? [...s.called] : visibility === 'current' && s.currentCall ? [s.currentCall] : [];
  }
  pairStateForLearner(c, s, learnerId, out);
  return out;
}

export function configForLearner(c: ActivityConfig, s: ActivityState, learnerId: string): ActivityConfig {
  const out = structuredClone(c);
  out.settings.hasAnswerKey = hasActivityKey(c);
  if (s.phase !== 'revealed') { delete out.settings.mazePath; delete out.settings.maze?.sounds; delete out.settings.logicSolution; out.items = out.items.map(({ accepted: _key, ...item }) => { void _key; return item; }); }
  out.items=out.items.map(item=>({...item,...(item.content?{content:splitKey({type:'doc',content:item.content}).content.content}:{})}));
  if (c.kind === 'bingo') {
    const visibility = learnerCallVisibility(c);
    const visibleCalls = visibility === 'list' ? s.called : visibility === 'current' && s.currentCall ? [s.currentCall] : [];
    const visibleIds = new Set([...(s.cards[learnerId] ?? []), ...visibleCalls]);
    const callIds = new Set(visibleCalls);
    out.items = out.items.filter(item => visibleIds.has(item.id)).map(item => ({ ...item, call: callIds.has(item.id) ? item.call : undefined }));
  }
  if (c.kind==='memory') {
    const visible=Object.entries(s.deckMap??{}).filter(([id])=>s.faceUp.includes(id)||cardWonBy(s,id));
    if(s.deckMap)out.items=out.items.filter(item=>visible.some(([,entry])=>entry.itemId===item.id)).map(item=>{
      const a=visible.some(([,entry])=>entry.itemId===item.id&&entry.side==='a'),b=visible.some(([,entry])=>entry.itemId===item.id&&entry.side==='b');
      return {...item,...(!a?{title:'',content:[],picture:undefined}:{}),...(!b?{match:'',matchPicture:undefined}:{})};
    });
  }
  if (c.kind==='dominoes') {
    const tiles=dominoTiles(c.items);
    out.items=s.order.map(id=>out.items.find(item=>item.id===id)!).filter(Boolean).map(item=>{const tile=tiles.find(t=>t.id===item.id)!;return {...item,title:tile.left,picture:tile.leftPicture,content:[],match:undefined,matchPicture:undefined,dominoRight:{text:tile.right,...(tile.rightPicture?{picture:tile.rightPicture}:{})}};});
  }
  if (c.kind === 'tiles') out.items = tilesForLearner(c, s);
  if (c.kind === 'passWrite' && s.phase !== 'revealed') out.items = [];
  // Snap: learners see the turned cards (in the state), never the groups, until the teacher shows them.
  if (c.kind === 'snap' && s.phase !== 'revealed') out.items = [];
  // Go fish: the sets you hold a card of, and what was asked aloud. Whole sets for everyone when the teacher shows them.
  if (c.kind === 'goFish' && s.phase !== 'revealed') out.items = fishItemsForLearner(c, s, learnerId, out.items);
  if (c.kind === 'goFish' && !s.fish?.seats.some(x => x.computer)) delete out.settings.sounds;
  // Battleships and Secret picture: the pictures the teacher drew are secret, and nobody needs a voice they won't hear.
  if (isGrid(c.kind)) { delete out.settings.gridMine; if (!s.grid?.sides.a.computer && !s.grid?.sides.b.computer) delete out.settings.sounds; }
  if (c.kind==='strips'&&s.phase!=='revealed') out.items=s.order.map(id=>out.items.find(item=>item.id===id)!).filter(Boolean);
  pairConfigForLearner(c, s, learnerId, out);
  if (s.phase === 'revealed') return out;
  // One card is the same for everyone, so it is not private: the learner's screen says so (`sameCard`).
  if (c.kind === 'cue') { if (c.items.length === 1) out.settings = { ...out.settings, sameCard: true }; out.items = out.items.filter(i => c.items.length === 1 || s.assignments[learnerId]?.includes(i.id)); }
  if (c.kind === 'taboo') out.items = currentPerson(s)?.id === learnerId ? out.items.slice(s.cardIndex, s.cardIndex + 1) : [];
  if (c.kind === 'spot') {
    const version = Number(s.assignments[learnerId]?.[0]);
    out.items = Number.isInteger(version) ? out.items.slice(version,version+1) : [];
    out.settings.versions = Number.isInteger(version) && out.settings.versions?.[version] ? [out.settings.versions[version]] : [];
    out.settings.differences = [];
  }
  return out;
}

export function surveyCounts(s: ActivityState, itemId: string): Record<string, number> {
  if (s.surveyResults?.[itemId]) return s.surveyResults[itemId];
  return Object.values(s.answers).reduce<Record<string, number>>((out, answers) => { const a = answers[itemId]; if (a) out[a] = (out[a] ?? 0) + 1; return out; }, {});
}

// A roll with its chance filled in: the server uses a secure random number, practice and previews
// use Math.random. `randomInt(n)` gives 0 to n - 1.
export function withRoll<A extends ActivityAction>(c: ActivityConfig, a: A, randomInt: (n: number) => number): A {
  if (a.type !== 'roll') return a;
  if (boardMoverOf(c.settings.mover) === 'coin') { const coin = randomInt(2) === 0 ? 'heads' : 'tails'; return { ...a, coin, die: coin === 'heads' ? 1 : 2 }; }
  const { coin: _coin, ...rest } = a as Extract<ActivityAction, { type: 'roll' }>; void _coin;
  return { ...rest, die: randomInt(6) + 1 } as A;
}

// Who rolls next on a board: the current player before they roll, then the next player (or the same one
// after "Roll again"). Missed turns are skipped, as in the reducer.
export function nextRoller(c: ActivityConfig, state: ActivityState): string | undefined {
  if (state.die === null) return currentPerson(state)?.id;
  const t = structuredClone(state);
  if (c.items[t.positions[currentPerson(t)?.id ?? ''] ?? 0]?.special !== 'again' && t.people.length) {
    for (let n = 0; n < t.people.length * 2; n++) { t.turn = (t.turn + 1) % t.people.length; const id = currentPerson(t)!.id; if (t.gone?.includes(id)) continue; if (!t.skip[id]) break; delete t.skip[id]; }
  }
  return currentPerson(t)?.id;
}

export function opinionsShown(c: ActivityConfig, s: ActivityState, learnerId: string): boolean {
  return s.phase === 'revealed' || c.settings.pinsVisible === 'always' || (c.settings.pinsVisible === 'after' && !!s.opinions[learnerId]);
}
