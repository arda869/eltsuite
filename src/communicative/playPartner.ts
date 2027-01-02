import { shuffled, type ActivityConfig, type Participant } from './model';
import { PARTNER_KINDS } from './partnerKinds';
import { currentPerson, joinDominoes, type ActivityState } from './state';
import { pairJoin } from './pairActivities';
import { gameTransition } from './teamGames';
import { computerPlayers } from './computerPlayer';
import { startPassWrite } from './passWrite';
import { joinFish, type FishAnswer } from './goFish';
import { isGrid, moverOf, SIDES, sideOf } from './gridgame/game';
import { joinGrid } from './gridgame/play';
import { picturesFor, setPicture } from './gridgame/secret';
import { placeFleet, randomFleet } from './gridgame/ships';

// A teacher who plays with one learner (“Play with …”, lib/playWith.tsx). They sit in the room as one more player, marked
// `teacher`, so every activity keeps the rules it has: they get what a player gets, they wait for their turn, and nothing they do is
// a learner's work. When they stop, what the two have done stays, their place goes to the computer or to the learner who has just
// come, and what they had written is kept aside (`away`, never sent to a learner) in case they come back.
// The server uses this file too (engine.ts).

export const mateIn = (s: Pick<ActivityState, 'people'>): Participant | undefined => s.people.find((p) => p.teacher);
/** Only these have work and results: never the teacher who plays. */
export const learnersIn = (s: Pick<ActivityState, 'people'>): Participant[] => s.people.filter((p) => !p.teacher);

/** What a person has of their own, by their id: kept aside while a teacher isn't playing. */
const OWN = ['positions', 'skip', 'scores', 'cards', 'marked', 'claims', 'answers', 'details', 'opinions', 'summaries', 'found', 'foundPoints', 'responseChecks', 'snapWrong'] as const;
type Own = Record<string, Record<string, unknown> | undefined>;
const rename = (list: string[] | undefined, from: string, to?: string) => (list ?? []).flatMap((id) => (id === from ? (to ? [to] : []) : [id]));
const running = (s: ActivityState) => s.phase === 'running';

/** The teacher takes a place beside the one learner. */
export function seatMate(c: ActivityConfig, s: ActivityState, who: { id: string; name: string }, now: number, random: () => number = Math.random): void {
  const [learner] = s.people;
  if (s.people.length !== 1 || learner.teacher || !PARTNER_KINDS.includes(c.kind) || c.settings.playTeams) throw new Error('You can play when one learner is here.');
  const p: Participant = { id: who.id, name: who.name, teacher: true };
  s.people.push(p); s.positions[p.id] = 0;
  const kept = s.away?.[p.id] as Own | undefined;
  if (kept) for (const key of OWN) if (kept[key] !== undefined) (s as unknown as Own)[key] = { ...(s as unknown as Own)[key], [p.id]: kept[key] };
  if (kept?.completed) s.completed = [...new Set([...(s.completed ?? []), p.id])];
  if (s.away) delete s.away[p.id];
  if (!running(s)) return;
  s.submitted = false;
  if (c.kind === 'cue' && c.items.length) s.assignments[p.id] = [(c.items.find((i) => !s.assignments[learner.id]?.includes(i.id)) ?? c.items[0]).id];
  if (c.kind === 'spot') s.assignments[p.id] = [s.assignments[learner.id]?.[0] === '1' ? '0' : '1'];
  if (c.kind === 'guessChart') {
    s.cards[p.id] ??= shuffled(c.items.map((i) => i.id), random);
    s.assignments = { ...s.assignments, [learner.id]: [p.id], [p.id]: [learner.id] };
    if (!Object.keys(s.answers[p.id] ?? {}).length) s.round = 0; // the teacher has a chart to fill in first
  }
  if (c.kind === 'passWrite' && s.passOrder && !s.passOrder.includes(p.id)) {
    if (!s.stories?.some((x) => x.lines.length)) startPassWrite(c, s);
    else { s.passOrder.push(p.id); if (s.stories.length < s.passOrder.length) s.stories.push({ id: `story-${s.stories.length + 1}`, starter: '', lines: [] }); s.completed = (s.completed ?? []).filter((id) => id !== learner.id); }
  }
  joinDominoes(c, s, p.id, random);
  pairJoin(c, s, p);
  takeSeat(c, s, p, now, random);
}

/** In a game with computer players the teacher sits down in the place of one, with its cards or its sea. */
function takeSeat(c: ActivityConfig, s: ActivityState, p: Participant, now: number, random: () => number) {
  if (c.kind === 'goFish' && s.fish) {
    const robot = s.fish.seats.find((x) => x.computer && !x.gone);
    if (robot) fishSeat(s, robot.id, p); else joinFish(c, s, now, random);
  }
  const g = s.grid; if (!isGrid(c.kind) || !g) return;
  const side = SIDES.find((id) => g.sides[id].computer);
  // Nobody has played yet: both start afresh, so that the teacher places their own ships or draws their own picture.
  const begun = !!g.log.length || (g.ships ? Object.values(g.ships.shots).some((x) => Object.keys(x).length) : Object.values(g.secret?.marks ?? {}).some((x) => x.length));
  if (!side || (!begun && !g.wins.a && !g.wins.b)) return joinGrid(c, s, p, now, random);
  g.sides = { ...g.sides, [side]: { id: side, name: p.name, who: [p.id] } };
  if (g.secret) g.secret.told = null;
  if (g.step === 'place') { if (g.ships) { g.ships.ready = { ...g.ships.ready, [side]: false }; } else if (g.secret && c.settings.gridDraw) g.secret.pictures = { ...g.secret.pictures, [side]: null }; }
  g.n++; g.at = now;
}
function fishSeat(s: ActivityState, from: string, to: { id: string; name: string; computer?: boolean }) {
  const f = s.fish!, id = (x: string) => (x === from ? to.id : x), keys = <T,>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [id(k), v]));
  const said = <T extends { from: string; to: string }>(x: T): T => ({ ...x, from: id(x.from), to: id(x.to) });
  f.seats = f.seats.map((x) => (x.id === from ? { id: to.id, name: to.name, who: to.computer ? [] : [to.id], ...(to.computer ? { computer: true } : {}) } : x));
  Object.assign(f, { hands: keys(f.hands), sizes: keys(f.sizes), wins: keys(f.wins), ask: f.ask && said(f.ask), last: f.last && said<FishAnswer>(f.last), log: f.log.map((x) => said(x)), winner: f.winner && id(f.winner), out: f.out.filter((x) => x !== from), ...(f.gone ? { gone: f.gone.filter((x) => x !== from) } : {}), n: f.n + 1 });
}

/**
 * The teacher stops playing. What the two have done stays. `next` is a learner who has just come and takes the place (the caller
 * then adds them to the people); without one, the computer or the learner goes on.
 */
export function unseatMate(c: ActivityConfig, s: ActivityState, now: number, next?: { id: string; name: string }, random: () => number = Math.random): void {
  const mate = mateIn(s); if (!mate) return;
  const id = mate.id, learner = s.people.find((p) => p !== mate)?.id ?? '', live = running(s), at = s.people.indexOf(mate), was = s.turn % s.people.length, mine = currentPerson(s)?.id === id;
  if (live && c.kind === 'backToBoard' && s.board?.guesser === id && !s.board.done && learner) gameTransition(c, structuredClone(s), s, { type: 'boardGuesser', to: learner } as { type: string }, { id, teacher: true });
  const kept: Own = {};
  for (const key of OWN) { const all = (s as unknown as Own)[key]; if (all && all[id] !== undefined) { kept[key] = all[id] as Record<string, unknown>; const rest = { ...all }; delete rest[id]; (s as unknown as Own)[key] = rest; } }
  if (s.completed?.includes(id)) kept.completed = {};
  s.away = { ...s.away, [id]: kept };
  s.people = s.people.filter((p) => p !== mate);
  if (s.gone) s.gone = rename(s.gone, id);
  s.agreed = rename(s.agreed, id); s.completed = rename(s.completed, id); s.snapOut = s.snapOut && rename(s.snapOut, id);
  if (s.finished) s.finished = rename(s.finished, id, next?.id);
  const given = s.assignments[id]; delete s.assignments[id];
  if (next && given && c.kind !== 'cue') s.assignments[next.id] = given;
  if (c.kind === 'guessChart') { s.assignments = Object.fromEntries(Object.entries(s.assignments).map(([who, ids]) => [who, rename(ids, id, next?.id)])); if (next) s.cards[next.id] = shuffled(c.items.map((i) => i.id), random); }
  // Whose turn it is: theirs passes to whoever takes the place, or back to the learner.
  s.turn = mine ? (next ? s.people.length : at % Math.max(1, s.people.length)) : was > at ? was - 1 : was;
  if (mine && !next) s.die = null;
  if (s.counterMove?.by === id) s.counterMove = null;
  if (s.hands?.[id]) {
    const { [id]: tiles, ...hands } = s.hands, { [id]: line, ...lines } = s.lines ?? {};
    if (next) { s.hands = { ...hands, [next.id]: tiles }; if (line) s.lines = { ...lines, [next.id]: line }; }
    else if (c.settings.dominoPlay === 'solo') { s.hands = hands; s.lines = lines; if (live && s.finished?.includes(learner)) { s.checked = true; s.correct = true; s.phase = 'revealed'; } }
    // Their tiles go to the learner, so that the line can still be finished.
    else s.hands = learner ? { ...hands, [learner]: [...(hands[learner] ?? []), ...tiles] } : hands;
  }
  if (s.passOrder?.includes(id)) {
    s.passOrder = rename(s.passOrder, id, next?.id); s.passed = rename(s.passed, id, next?.id);
    if (live && s.passOrder.length && s.passOrder.every((x) => s.passed!.includes(x))) { s.round++; s.passed = []; }
  }
  if (s.partners) {
    const p = s.partners, card = p.cards[id]; delete p.cards[id]; if (next && card) p.cards[next.id] = card;
    p.proposals = Object.fromEntries(Object.entries(p.proposals).filter(([from, to]) => from !== id && to !== id));
    if (next) p.matches = p.matches.filter((m) => !m.people.includes(id));
  }
  if (s.crossword) { const role = s.crossword.roles[id]; delete s.crossword.roles[id]; if (next && role) s.crossword.roles[next.id] = role; }
  const f = s.fish, seat = f?.seats.find((x) => x.who.includes(id));
  if (f && seat) {
    const taken = f.seats.filter((x) => x.computer).map((x) => x.id), robot = computerPlayers(taken.length + 1 + taken.length, [...s.people, ...f.seats]).find((x) => !taken.includes(x.id))!;
    fishSeat(s, seat.id, next ?? { ...robot, computer: true }); f.at = now;
  }
  const g = s.grid, side = sideOf(g, id);
  if (!g || !side) return;
  const [robot] = computerPlayers(1, s.people);
  g.sides = { ...g.sides, [side]: next ? { id: side, name: next.name, who: [next.id] } : { id: side, name: robot.name, who: [robot.id], computer: true } };
  if (!next && live) {
    if (g.ships && !g.ships.ready[side]) { const ships = randomFleet(c, random); if (ships) placeFleet(c, g, side, ships, now); }
    if (g.secret && !g.secret.pictures[side]) { const all = picturesFor(c).filter((x) => x.name !== g.secret!.pictures[side === 'a' ? 'b' : 'a']?.name), x = all[Math.floor(random() * all.length)]; if (x) setPicture(c, g, side, { name: x.name, names: x.names, cells: x.cells, more: x.more }, now); }
    if (g.secret) g.secret.told = null;
  }
  g.n++; g.at = now;
  if (moverOf(g) === side && next) s.turn = s.people.length;
}
