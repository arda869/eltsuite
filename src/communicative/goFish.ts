// Go fish: every card is a picture of one of four things that go together, a family, with the other three small at its
// foot. There are no words on the cards: learners remember them. All the cards are dealt, as evenly as they go, and
// nobody sees anyone else's. On your turn you ask one person for one thing you need. If they have it you ask for it
// politely, they give it to you, and you give them one of yours, so every hand stays the same size. Then it is the
// next person's turn, whatever the answer was. The first to hold a whole family wins the round, and the cards are
// dealt again. There is no pile to draw from.
//
// A seat is one hand of cards: one learner's, a team's when there are more learners than hands, or a computer
// player's when a learner has nobody to play with. A card's word is its title, its family's name (which only the
// teacher sees) is its `match`, and `howMany` says whether it is one, more than one or uncountable.
//
// Privacy: hands, and which card was given back, stay in the teacher's copy of the game. A learner's device gets
// its own hand and what was said aloud: who asked whom, for which card, and the answer.
import { shortName } from '../lib/shortNames';
import { askedFor, howMany, itIs, nounOf, type HowMany } from '../lib/nounPhrase';
import { CARRY_WAIT, chooseOne, computerCount, computerPlayers, isComputer, remembered } from './computerPlayer';
import { shuffled, type ActivityConfig, type ActivityIssue, type ActivityItem, type Participant } from './model';
import type { ActivityState } from './state';

export const FISH_SETS = { min: 4, max: 8, cards: 4 } as const;
export const FISH_SEATS = 6;
/** Alone, a learner sits down with three computer players: four people with five cards each. */
export const FISH_COMPUTERS = 3;
/** How long nothing has to happen before anyone at the table can help the game along. */
export const FISH_WAIT = CARRY_WAIT;

export type FishSeat = { id: string; name: string; who: string[]; computer?: boolean; /** Everyone of this hand has gone, and the others carried on: the computer plays it (`computer`) until one of them is back. */ gone?: boolean };
export type FishAsk = { n: number; from: string; to: string; card: string };
/** The last answer. `back` is the card given in return: only the two seats it moved between are told which. */
export type FishAnswer = FishAsk & { yes: boolean; back?: string };
/** look: naming the pictures before the first deal; please: the card is there, and is asked for politely. */
export type FishStep = 'wait' | 'look' | 'ask' | 'answer' | 'please' | 'give' | 'won';
export type FishState = {
  round: number; step: FishStep; seats: FishSeat[]; turn: number; n: number; at: number;
  hands: Record<string, string[]>; /** How many cards each seat holds: the same all round. */ sizes: Record<string, number>; ask: FishAsk | null; last: FishAnswer | null;
  /** Everything answered this round, for the computer players' memory. Never sent to a learner. */
  log: FishAnswer[];
  /** Rounds won, by person or computer player. */
  wins: Record<string, number>; winner: string | null; set: string | null;
  /** People the teacher has taken out: they get no cards until they are brought back. */
  out: string[];
  /** People the others carried on without, until they are back. */
  gone?: string[];
};
export type FishAction =
  | { type: 'fishAsk'; to: string; card: string } | { type: 'fishAnswer' } | { type: 'fishPlease' } | { type: 'fishGive'; card: string }
  | { type: 'fishDeal' } | { type: 'fishComputer'; n: number } | { type: 'fishHelp'; n: number } | { type: 'fishBack' } | { type: 'fishOut'; id: string; out: boolean };

// The sets ----------------------------------------------------------------------------

const norm = (v: string | undefined) => (v ?? '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
export type FishSet = { name: string; key: string; cards: ActivityItem[] };
/** The cards by set, in the order the teacher has them. */
export function fishSets(items: readonly ActivityItem[]): FishSet[] {
  const sets = new Map<string, FishSet>();
  for (const item of items) {
    const key = norm(item.match), set = sets.get(key) ?? { name: (item.match ?? '').trim(), key, cards: [] };
    set.cards.push(item); sets.set(key, set);
  }
  return [...sets.values()];
}
export const fullSets = (items: readonly ActivityItem[]) => fishSets(items).filter(s => s.key && s.cards.length === FISH_SETS.cards && s.cards.every(filled));
const filled = (i: ActivityItem) => !!i.title.trim();
/** The families, their names and words are there. Pictures are checked where they can be drawn (missingPictures). */
export function validateFish(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [], sets = fishSets(c.items);
  const bad = (id: string, message: string, part = '') => out.push({ field: `items.${c.items.findIndex(i => i.id === id)}${part}`, message });
  if (sets.length < FISH_SETS.min) out.push({ field: 'items', message: 'You need at least four families of four cards for Go fish.' });
  if (sets.length > FISH_SETS.max) out.push({ field: 'items', message: 'You can have up to eight families in Go fish.' });
  for (const set of sets) {
    if (!set.key) { bad(set.cards[0].id, 'Give every family a name. Learners don’t see the name.'); continue; }
    if (set.cards.length !== FISH_SETS.cards) bad(set.cards[0].id, `“${set.name}” has ${set.cards.length} ${set.cards.length === 1 ? 'card' : 'cards'}. Every family needs four.`);
    const silent = set.cards.find(i => !filled(i));
    if (silent) bad(silent.id, `Write the word for every card in “${set.name}”. Learners don’t see it, but the game needs it.`, '.title');
  }
  // Two cards with one word would be the same question.
  const seen = new Map<string, string>();
  for (const i of c.items) { const word = norm(nounOf(i.title)); if (!word) continue; if (seen.has(word)) bad(i.id, `“${nounOf(i.title)}” is in the set twice. Use each word once.`); seen.set(word, i.id); }
  return out;
}

// What learners say ---------------------------------------------------------------------

export type FishForm = 'do' | 'got';
export const FISH_FORMS: Record<FishForm, { label: string; ask: string; yes: string; no: string }> = {
  do: { label: 'Do you have…?', ask: 'Do you have', yes: 'Yes, here you are.', no: 'No, sorry.' },
  got: { label: 'Have you got…?', ask: 'Have you got', yes: 'Yes, I have.', no: 'No, I haven’t. Sorry.' },
};
export const FISH_HERE = 'Here you are.';
export const fishForm = (c: Pick<ActivityConfig, 'settings'>): FishForm => (c.settings.fishForm === 'got' ? 'got' : 'do');
export const fishWords = (c: Pick<ActivityConfig, 'settings'>) => FISH_FORMS[fishForm(c)];
export const fishHow = (i: Pick<ActivityItem, 'title' | 'howMany'>): HowMany => (i.howMany === 'one' || i.howMany === 'many' || i.howMany === 'mass' ? i.howMany : howMany(i.title));
/** “Do you have an apple?” “Do you have any sugar?” */
export const fishQuestion = (c: Pick<ActivityConfig, 'settings'>, i: Pick<ActivityItem, 'title' | 'howMany'>, form: FishForm = fishForm(c)) => `${FISH_FORMS[form].ask} ${askedFor(i.title, fishHow(i))}?`;
/** What a learner may say for it: either question is right in this game. */
export const fishQuestions = (c: Pick<ActivityConfig, 'settings'>, i: Pick<ActivityItem, 'title' | 'howMany'>) => (['do', 'got'] as const).map(form => fishQuestion(c, i, form));
export const fishPlease = (i: Pick<ActivityItem, 'title' | 'howMany'>) => `Can I have ${fishHow(i) === 'many' ? 'them' : 'it'}, please?`;
export const fishNames = (i: Pick<ActivityItem, 'title' | 'howMany'>) => itIs(i.title, fishHow(i));
export const FISH_WHAT = 'What’s this?';
/** Said when a computer player gets all four. */
export const FISH_WIN = 'I’ve got all four. I win this round.';
/** Everything the computer players could say in this game: a small, known list, so it can be recorded once. */
export const fishSpoken = (c: ActivityConfig): string[] => [...new Set([...fullSets(c.items).flatMap(s => s.cards.map(i => fishQuestion(c, i))), fishWords(c).yes, fishWords(c).no, ...fullSets(c.items).flatMap(s => s.cards.map(fishPlease)), FISH_HERE, FISH_WIN])];

// The deal --------------------------------------------------------------------------------

const BEST: Record<number, number> = { 2: 3, 3: 5, 4: 5, 5: 5, 6: 6 };
/**
 * How many families are dealt between so many hands. Five for three, four or five people: twenty cards, so five each
 * for four and four each for five. Every card is dealt, and where they don't go evenly some hands have one more.
 * With more families than that, each round takes different ones.
 */
export const setsInPlay = (hands: number, sets: number) => (hands < 2 || sets < 3 ? 0 : Math.min(sets, BEST[Math.min(hands, FISH_SEATS)]));
/** The most hands this many sets can be dealt to. */
export const mostSeats = (sets: number) => (sets < 3 ? 0 : Math.min(FISH_SEATS, sets));

/** Who holds a hand: each learner their own; teams when there are more learners than hands; computers for one alone. */
export function fishSeats(c: ActivityConfig, people: readonly Participant[]): FishSeat[] {
  const most = mostSeats(fullSets(c.items).length);
  if (!people.length || most < 2) return [];
  // A teacher who plays with one learner sits in the place of one of the computer players.
  const alone = people.filter(p => !p.teacher).length === 1;
  if (alone) {
    const wanted = Math.min(computerCount(c.settings.computers ?? FISH_COMPUTERS), most - 1) - (people.length - 1);
    return [...people.map(p => ({ id: p.id, name: p.name, who: [p.id] })), ...computerPlayers(Math.max(0, wanted), people).map(x => ({ ...x, who: [], computer: true }))];
  }
  if (people.length <= most) return people.map(p => ({ id: p.id, name: p.name, who: [p.id] }));
  const teams: Participant[][] = Array.from({ length: most }, () => []);
  people.forEach((p, n) => teams[Math.floor((n * most) / people.length)].push(p));
  return teams.map((team, n) => ({ id: `team-${n + 1}`, name: team.length === 1 ? team[0].name : team.length === 2 ? team.map(p => shortName(p.name, people.map(x => x.name))).join(' and ') : `Team ${n + 1}`, who: team.map(p => p.id) }));
}

const setKey = (c: ActivityConfig, id: string) => norm(c.items.find(i => i.id === id)?.match);
/** The set a hand holds all four of, if it does. */
export function wholeSet(c: ActivityConfig, hand: readonly string[]): string | null {
  const count = new Map<string, number>();
  for (const id of hand) { const key = setKey(c, id), n = (count.get(key) ?? 0) + 1; if (n === FISH_SETS.cards) return key; count.set(key, n); }
  return null;
}
const sorted = (c: ActivityConfig, hand: readonly string[]) => { const at = new Map(c.items.map((i, n) => [i.id, n])); return [...hand].sort((a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0)); };

/** The seats with the computer in the place of everyone who has gone. */
const filledIn = (seats: FishSeat[], gone: readonly string[] = []): FishSeat[] => seats.map(x => {
  if (x.computer && !x.gone) return x;
  const { computer: _c, gone: _g, ...seat } = x; void _c; void _g;
  return x.who.length && x.who.every(id => gone.includes(id)) ? { ...seat, computer: true, gone: true } : seat;
});
/** Nobody waits for this hand any more: the computer plays it. Anyone of a team could have answered, so a team goes as one. */
function carryOn(f: FishState, seat: FishSeat) { f.gone = [...new Set([...(f.gone ?? []), ...seat.who])]; f.seats = filledIn(f.seats, f.gone); }
/** They are back, with the cards their hand holds now. */
function comeBack(f: FishState, person: string): boolean {
  if (!f.gone?.includes(person)) return false;
  f.gone = f.gone.filter(id => id !== person); f.seats = filledIn(f.seats, f.gone);
  return true;
}

export const newFish = (): FishState => ({ round: 0, step: 'wait', seats: [], turn: 0, n: 0, at: 0, hands: {}, sizes: {}, ask: null, last: null, log: [], wins: {}, winner: null, set: null, out: [] });

/** The start: straight to the cards, or first a look at the pictures. */
export function startFish(c: ActivityConfig, s: ActivityState, now: number, random: () => number = Math.random) {
  if (c.settings.fishLook !== true) return dealFish(c, s, now, random);
  const f = s.fish ??= newFish();
  Object.assign(f, { step: 'look', seats: [], hands: {}, sizes: {}, at: now, n: f.n + 1 });
}
/** Deals a round to everyone who is playing. Nobody is dealt a whole set. */
export function dealFish(c: ActivityConfig, s: ActivityState, now: number, random: () => number = Math.random) {
  const f = s.fish ??= newFish();
  const seats = filledIn(fishSeats(c, s.people.filter(p => !f.out.includes(p.id))), f.gone), all = fullSets(c.items), count = seats.length ? setsInPlay(seats.length, all.length) : 0;
  Object.assign(f, { ask: null, last: null, log: [], winner: null, set: null, seats, at: now, n: f.n + 1 });
  if (!count) { Object.assign(f, { step: 'wait', hands: {}, sizes: {} }); return; }
  // The same number each, and one more for the first few where the cards don't go evenly: a different few each round.
  const cardsInPlay = count * FISH_SETS.cards, each = Math.floor(cardsInPlay / seats.length), over = cardsInPlay % seats.length;
  const sizes = seats.map((_, n) => each + ((n + f.round) % seats.length < over ? 1 : 0));
  let hands: string[][] = [];
  for (let tries = 0; tries < 200; tries++) {
    const cards = shuffled(shuffled(all, random).slice(0, count).flatMap(x => x.cards.map(i => i.id)), random);
    let from = 0; hands = sizes.map(size => cards.slice(from, (from += size)));
    if (!hands.some(h => wholeSet(c, h))) break;
    // A shuffle can be unlucky every time only when its numbers are stuck: one card each to the left breaks any set.
    if (tries === 199) { const first = hands.map(h => h[0]); hands = hands.map((h, n) => [first[(n + 1) % hands.length], ...h.slice(1)]); }
  }
  f.round++;
  f.step = 'ask'; f.turn = (f.round - 1) % seats.length;
  f.hands = Object.fromEntries(seats.map((x, n) => [x.id, sorted(c, hands[n])]));
  f.sizes = Object.fromEntries(seats.map((x, n) => [x.id, sizes[n]]));
  follow(s);
}

// Playing ----------------------------------------------------------------------------------

export const seatOf = (f: FishState | undefined, person: string) => f?.seats.find(x => x.who.includes(person));
export const seatById = (f: FishState | undefined, id: string | undefined) => f?.seats.find(x => x.id === id);
/** Whose move it is now: the one asking, or the one who was asked. */
export const fishMover = (f: FishState | undefined): FishSeat | undefined => (!f || f.step === 'wait' || f.step === 'look' || f.step === 'won' ? undefined : f.step === 'answer' ? seatById(f, f.ask?.to) : f.seats[f.turn]);
/** The cards a hand could ask for: the ones it hasn't got from each set it holds a card of. */
export function fishNeeds(c: ActivityConfig, hand: readonly string[]): ActivityItem[] {
  const mine = new Set(hand.map(id => setKey(c, id)));
  return c.items.filter(i => mine.has(norm(i.match)) && !hand.includes(i.id));
}

// The rest of the app knows whose turn it is by `turn` in the people: the first person of the seat to move.
function follow(s: ActivityState) { const who = fishMover(s.fish)?.who[0], at = s.people.findIndex(p => p.id === who); if (at >= 0) s.turn = at; }
function next(s: ActivityState) { const f = s.fish!; f.turn = (f.turn + 1) % Math.max(1, f.seats.length); f.step = 'ask'; }
function won(s: ActivityState, seat: string, set: string) {
  const f = s.fish!, who = seatById(f, seat)!;
  Object.assign(f, { step: 'won', winner: seat, set });
  for (const id of who.who.length ? who.who : [who.id]) f.wins = { ...f.wins, [id]: (f.wins[id] ?? 0) + 1 };
}

function ask(c: ActivityConfig, s: ActivityState, to: string, card: string) {
  const f = s.fish!, from = f.seats[f.turn];
  if (to === from.id || !seatById(f, to)) throw new Error('Choose somebody else at the table.');
  if (f.hands[from.id].includes(card)) throw new Error('You already have that card. Ask for one you need.');
  if (!fishNeeds(c, f.hands[from.id]).some(i => i.id === card)) throw new Error('Ask for a card that goes with one of yours.');
  f.ask = { n: f.n + 1, from: from.id, to, card }; f.step = 'answer';
}
/** The answer is always the true one: the app looks in the hand of whoever was asked. */
function answer(s: ActivityState) {
  const f = s.fish!, { to, card } = f.ask!, yes = f.hands[to].includes(card);
  f.last = { ...f.ask!, yes }; f.log = [...f.log, f.last]; f.ask = null;
  if (yes) f.step = 'please'; else next(s);
}
/** “Can I have it, please?” “Here you are.” The card crosses the table. */
function please(c: ActivityConfig, s: ActivityState) {
  const f = s.fish!, { from, to, card } = f.last!;
  f.hands = { ...f.hands, [to]: f.hands[to].filter(id => id !== card), [from]: sorted(c, [...f.hands[from], card]) };
  const set = wholeSet(c, f.hands[from]);
  if (set) won(s, from, set); else f.step = 'give';
}
function give(c: ActivityConfig, s: ActivityState, card: string) {
  const f = s.fish!, last = f.last!, { from, to } = last;
  if (!f.hands[from].includes(card)) throw new Error('Choose one of your own cards.');
  if (card === last.card) throw new Error('Keep the card you asked for. Give a different one.');
  f.hands = { ...f.hands, [from]: f.hands[from].filter(id => id !== card), [to]: sorted(c, [...f.hands[to], card]) };
  f.last = { ...last, back: card }; f.log = [...f.log.slice(0, -1), f.last];
  const set = wholeSet(c, f.hands[to]);
  if (set) won(s, to, set); else next(s);
}

/**
 * How likely `seat` thinks it is that each other player has a card, from what that seat could know: its own hand,
 * the answers everyone heard, and the cards it gave or was given itself. 2 is certain, 1 perhaps, 0 surely not.
 */
export function fishBelief(f: FishState, seat: string, card: string, turns = 8): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(f.seats.filter(x => x.id !== seat).map(x => [x.id, 1]));
  const others = (id: string, value: number) => { for (const key of Object.keys(out)) out[key] = key === id ? value : value === 2 ? 0 : out[key]; };
  for (const e of remembered(f.log, turns)) {
    if (e.card === card) { if (e.yes) others(e.from, 2); else for (const id of [e.from, e.to]) if (id in out) out[id] = 0; }
    if (!e.yes || !e.back) continue;
    if (e.from === seat || e.to === seat) { if (e.back === card) others(e.to, 2); }
    // A card changed hands and nobody else saw which: whoever gave it may not have this one now, and the other may.
    else { if (out[e.from] === 2) out[e.from] = 1.4; if (out[e.to] === 0) out[e.to] = 0.6; }
  }
  return out;
}
const held = (c: ActivityConfig, hand: readonly string[], card: string) => hand.filter(id => setKey(c, id) === setKey(c, card)).length;

/** A computer player's move: it asks, answers or gives a card back. */
function computerMove(c: ActivityConfig, s: ActivityState, random: () => number) {
  const f = s.fish!, me = fishMover(f)!, hand = f.hands[me.id];
  if (f.step === 'answer') return answer(s);
  if (f.step === 'please') return please(c, s);
  if (f.step === 'give') {
    const last = f.last!, wanted = new Set(remembered(f.log, 8).filter(e => e.from === last.to).map(e => setKey(c, e.card)));
    // It keeps the sets it has most of, and doesn't hand somebody a card from a set they have been asking for.
    const card = chooseOne(hand.filter(id => id !== last.card), id => -held(c, hand, id) * 1.5 - (wanted.has(setKey(c, id)) ? 1 : 0), random);
    return give(c, s, card!);
  }
  const moves = fishNeeds(c, hand).flatMap(i => f.seats.filter(x => x.id !== me.id).map(x => ({ card: i.id, to: x.id })));
  const move = chooseOne(moves, m => held(c, hand, m.card) + fishBelief(f, me.id, m.card)[m.to] * 1.2, random, 1.2)!;
  ask(c, s, move.to, move.card);
}

/** One step of the game. Returns false when the action isn't one of Go fish's. */
export function fishTransition(c: ActivityConfig, s: ActivityState, a: { type: string }, actor: { id: string; teacher: boolean }, now: number, random: () => number = Math.random): boolean {
  if (!a.type.startsWith('fish')) return false;
  const act = a as FishAction;
  if (c.kind !== 'goFish' || !s.fish) throw new Error('Use the controls for this activity.');
  if (s.phase !== 'running') throw new Error('Wait for your teacher to start.');
  const f = s.fish;
  // Whoever does something is here again, whatever the others thought.
  const back = act.type !== 'fishComputer' && comeBack(f, actor.id);
  const mover = fishMover(f), mine = !!mover && (actor.teacher || mover.who.includes(actor.id));
  const at = (step: FishStep, wait: string) => { if (f.step !== step || !mover) throw new Error(wait); if (mover.computer || !mine) throw new Error(step === 'answer' ? `${mover.name} answers this one.` : 'Wait for your turn.'); };
  switch (act.type) {
    case 'fishAsk': at('ask', 'Wait for your turn.'); ask(c, s, String(act.to), String(act.card)); break;
    case 'fishAnswer': at('answer', 'Wait until somebody asks you.'); answer(s); break;
    case 'fishPlease': at('please', 'There is no card to ask for now.'); please(c, s); break;
    case 'fishGive': at('give', 'There is no card to give now.'); give(c, s, String(act.card)); break;
    case 'fishComputer':
      if (!mover?.computer || act.n !== f.n) throw new Error('Wait for the next turn.');
      computerMove(c, s, random); break;
    case 'fishBack': if (!back) return true; break;
    case 'fishHelp':
      // Nobody waits for somebody who has gone: after a while anyone at the table can carry on without them for good,
      // and the computer plays their hand until they are back. The teacher moves the game on at once, by one step: the
      // answer is still the true one, and a card given back is taken by chance.
      if (!mover || mover.computer || act.n !== f.n) throw new Error('The game has moved on.');
      if (!actor.teacher && mine) throw new Error('It’s your turn.');
      if (!actor.teacher && now - f.at < FISH_WAIT) throw new Error(`Give ${mover.name} a little longer.`);
      if (!actor.teacher) { carryOn(f, mover); break; }
      if (f.step === 'answer') answer(s);
      else if (f.step === 'please') please(c, s);
      else if (f.step === 'give') give(c, s, shuffled(f.hands[mover.id].filter(id => id !== f.last!.card), random)[0]);
      else { f.last = null; next(s); }
      break;
    case 'fishDeal':
      if (!actor.teacher && f.step !== 'won' && f.step !== 'look') throw new Error('Finish this round first.');
      if (!actor.teacher && f.step === 'won' && !seatOf(f, actor.id)) throw new Error('You’ll get cards in the next deal.');
      dealFish(c, s, now, random); return true;
    case 'fishOut':
      if (!actor.teacher) throw new Error('Your teacher controls this step.');
      if (!s.people.some(p => p.id === act.id)) throw new Error('Choose a learner in this game.');
      if (act.out && s.people.filter(p => !f.out.includes(p.id) && p.id !== act.id).length < 1) throw new Error('Someone has to play, so keep at least one player.');
      f.out = act.out ? [...new Set([...f.out, act.id])] : f.out.filter(id => id !== act.id);
      if (f.gone) f.gone = f.gone.filter(id => id !== act.id);
      if (f.step === 'look') break;
      dealFish(c, s, now, random); return true;
    default: return false;
  }
  f.n++; f.at = now; follow(s);
  return true;
}

/** Somebody joins a game that is running: they get cards at the next deal, or now if a person was playing alone. */
export function joinFish(c: ActivityConfig, s: ActivityState, now: number, random: () => number = Math.random) {
  const f = s.fish;
  if (c.kind === 'goFish' && f && s.phase === 'running' && f.step !== 'look' && (f.step === 'wait' || f.seats.some(x => x.computer && !x.gone))) dealFish(c, s, now, random);
}

// What a learner is sent ---------------------------------------------------------------------

export function fishForLearner(s: ActivityState, out: ActivityState, learnerId: string) {
  if (!s.fish || !out.fish) return;
  const mine = seatOf(s.fish, learnerId)?.id;
  out.fish.log = [];
  out.fish.hands = mine ? { [mine]: s.fish.hands[mine] ?? [] } : {};
  if (out.fish.last && out.fish.last.back !== undefined && mine !== out.fish.last.from && mine !== out.fish.last.to) delete out.fish.last.back;
}
/** The cards a learner's device needs: every card of the sets they hold, the one asked for, and the winning set. */
export function fishItemsForLearner(c: ActivityConfig, s: ActivityState, learnerId: string, items: ActivityItem[]): ActivityItem[] {
  const f = s.fish; if (!f) return [];
  if (f.step === 'look') return items;
  const hand = f.hands[seatOf(f, learnerId)?.id ?? ''] ?? [], keys = new Set(hand.map(id => setKey(c, id)));
  if (f.set) keys.add(f.set);
  const spoken = new Set([f.ask?.card, f.last?.card]);
  return items.filter(i => keys.has(norm(i.match)) || spoken.has(i.id));
}
export const sameSet = (a: Pick<ActivityItem, 'match'>, b: Pick<ActivityItem, 'match'>) => norm(a.match) === norm(b.match);
export const fishSetOf = (items: readonly ActivityItem[], key: string | null) => (key === null ? [] : items.filter(i => norm(i.match) === key));
export { isComputer };
