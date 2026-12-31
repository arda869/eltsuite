import { plainI } from '../lib/plainI';
import { plainText, shuffled, type ActivityConfig, type ActivityItem, type Participant } from './model';
import { budgetOf, isEvidence, PAIR_LABELS, type PairKind } from './pairModel';
import { isGameKind } from './gameModel';
import { GAME_PERSONAL_COMMANDS, GAME_REVEAL_LABEL, gameConfigForLearner, gameJoin, gameResult, gameShareBlocked, gameStart, gameStateForLearner, gameTransition, type GameAction, type GameState } from './teamGames';
import type { ActivityActor, ActivityState } from './state';

import { cardFace, facesPair } from './sameCard';
// The rules of sealed bids, compare two accounts, find your partner and case conference. They run inside
// the live service's transaction (through transition in state.ts), in previews and in the offline copy.
// A learner's device only ever gets what stateForLearner and configForLearner keep for that learner.

/** One team's sealed bid on the current sentence. `at` is the order the server accepted it. */
export type AuctionBid = { team: string; amount: number; by: string; at: number };
/** A settled sentence: who won, what they paid and every team's bid (null: no bid, 0: a pass). */
export type AuctionLot = { lot: string; n: number; winner: string | null; paid: number; correct: boolean; tie: string[]; bids: { team: string; amount: number | null }[] };
export type Auction = {
  lot: number; step: 'ready' | 'open' | 'closed' | 'revealed'; teams: string[];
  balances: Record<string, { left: number; stars: number }>; submitted: string[]; bids: AuctionBid[]; ledger: AuctionLot[]; done: boolean;
};
export type PartnerCard = { item: string; side: 'a' | 'b' };
export type PartnerMatch = { id: string; people: string[]; correct?: boolean; at: number };
export type Partners = { cards: Record<string, PartnerCard>; proposals: Record<string, string>; matches: PartnerMatch[] };
export type CaseRecord = { decision: string; reasons: string; by: string; version: number };
export type PairState = { auction?: Auction; partners?: Partners; caseRecord?: CaseRecord | null } & GameState;

export type PairAction =
  | { type: 'bidStep'; step: 'open' | 'close' | 'reveal' | 'next' }
  | { type: 'bid'; lot: number; amount: number }
  | { type: 'account'; itemId: string; value: string }
  | { type: 'handIn'; values?: Record<string, string> }
  | { type: 'changeAccount' | 'withdrawProposal' }
  | { type: 'propose'; to: string }
  | { type: 'reopenMatch'; matchId?: string }
  | { type: 'caseRecord'; decision: string; reasons: string; version: number }
  | { type: 'caseAgree'; version: number }
  | GameAction;
const PAIR_ACTIONS = ['bidStep', 'bid', 'account', 'handIn', 'changeAccount', 'withdrawProposal', 'propose', 'reopenMatch', 'caseRecord', 'caseAgree'];
/** A learner's own moves. They may be sent from a slightly older screen: the rules below check them against the current state. */
export const PAIR_PERSONAL_COMMANDS: string[] = ['bid', 'account', 'handIn', 'changeAccount', 'propose', 'withdrawProposal', 'reopenMatch', 'caseRecord', 'caseAgree', ...GAME_PERSONAL_COMMANDS];
/** The teacher's “show everything” button for each activity. Sealed bids has its own steps instead. */
export const PAIR_REVEAL_LABEL: Partial<Record<PairKind, string>> = { compareAccounts: 'Show all accounts', findPartner: 'Show all matches', caseConference: 'Show all roles', ...GAME_REVEAL_LABEL };

// Teams come from the learner's place in the class groups (set by the server from the signed-in learner).
// Without teams, each learner bids for themselves.
export const teamOf = (s: Pick<ActivityState, 'people'>, personId: string) => { const p = s.people.find(x => x.id === personId); return p ? p.teamId ?? p.id : ''; };
export const teamName = (c: ActivityConfig, s: Pick<ActivityState, 'people'>, team: string) => c.settings.teamNames?.[team] ?? s.people.find(p => p.id === team)?.name ?? 'Team';
/** What a settled sentence says, the same for the teacher and the learners. `selfTeam` reads as “Your team”. */
export function auctionOutcome(c: ActivityConfig, s: Pick<ActivityState, 'people'>, lot: Pick<AuctionLot, 'winner' | 'paid' | 'tie'>, selfTeam = ''): string {
  if (!lot.winner) return 'Nobody bought this sentence.';
  const name = lot.winner === selfTeam ? s.people.some(p => p.teamId) ? 'Your team' : 'You' : teamName(c, s, lot.winner);
  return `${name} bought it for ${lot.paid}.${lot.tie.length > 1 ? ` A tie at ${lot.paid}. ${name} bid first.` : ''}`;
}
// Teams keep the order of the class groups; anyone bidding alone follows.
const teamsOf = (c: ActivityConfig, people: readonly Participant[]) => { const named = Object.keys(c.settings.teamNames ?? {}), all = [...new Set(people.map(p => p.teamId ?? p.id))]; return [...named.filter(t => all.includes(t)), ...all.filter(t => !named.includes(t))]; };
export const matchOf = (p: Partners | undefined, personId: string) => p?.matches.find(m => m.people.includes(personId));
export const allHandedIn = (s: Pick<ActivityState, 'people' | 'completed'>) => s.people.length > 0 && s.people.every(p => s.completed?.includes(p.id));
/** Partners by what their cards show: a word on two pairs is right with either. */
function matchCorrect(c: ActivityConfig, p: Partners, people: string[]) {
  const cards = people.map(id => p.cards[id]);
  if (cards.length < 2 || !cards.every(Boolean)) return false;
  const faces = cards.map(card => cardFace(c.items.find(i => i.id === card.item), card.side));
  // Two learners, or a group of three where one of them is the partner of both others.
  return faces.some((face, n) => faces.every((other, k) => k === n || facesPair(c.items, face, other)));
}

/** Halves of pairs for everyone. With an odd number, one learner holds a second copy of a half, making one group of three. */
export function dealPartners(c: ActivityConfig, people: readonly Participant[], random: () => number = Math.random): Record<string, PartnerCard> {
  const order = shuffled(people.map(p => p.id), random), items = shuffled(c.items.map(i => i.id), random), cards: Record<string, PartnerCard> = {};
  if (!items.length) return cards;
  const pairs = Math.floor(order.length / 2);
  for (let n = 0; n < pairs; n++) { const item = items[n % items.length]; cards[order[2 * n]] = { item, side: 'a' }; cards[order[2 * n + 1]] = { item, side: 'b' }; }
  if (order.length % 2) cards[order[order.length - 1]] = { item: items[0], side: pairs ? 'b' : 'a' };
  return cards;
}

export function pairStart(c: ActivityConfig, s: ActivityState, random: () => number): void {
  if (c.kind === 'sealedBids') {
    const teams = teamsOf(c, s.people);
    s.auction = { lot: 0, step: 'ready', teams, balances: Object.fromEntries(teams.map(t => [t, { left: budgetOf(c), stars: 0 }])), submitted: [], bids: [], ledger: [], done: false };
  }
  if (c.kind === 'findPartner') s.partners = { cards: dealPartners(c, s.people, random), proposals: {}, matches: [] };
  if (c.kind === 'caseConference') {
    const roles = shuffled(c.items.filter(i => !isEvidence(i)), random);
    s.assignments = roles.length ? Object.fromEntries(s.people.map((p, n) => [p.id, [roles[n % roles.length].id]])) : {};
    s.caseRecord = null; s.agreed = []; s.submitted = false;
  }
  gameStart(c, s);
}

/** A learner who joins after the start gets a card, a role or a team budget, as if they had been there. */
export function pairJoin(c: ActivityConfig, s: ActivityState, person: Participant): void {
  if (c.kind === 'sealedBids' && s.auction) {
    const team = person.teamId ?? person.id;
    if (!s.auction.balances[team]) { s.auction.teams.push(team); s.auction.balances[team] = { left: budgetOf(c), stars: 0 }; }
  }
  if (c.kind === 'findPartner' && s.partners && c.items.length) {
    const cards = Object.values(s.partners.cards), count = (item: string, side: 'a' | 'b') => cards.filter(x => x.item === item && x.side === side).length;
    const lonely = c.items.find(i => count(i.id, 'a') !== count(i.id, 'b'));
    s.partners.cards[person.id] = lonely ? { item: lonely.id, side: count(lonely.id, 'a') > count(lonely.id, 'b') ? 'b' : 'a' } : { item: (c.items.find(i => !count(i.id, 'a')) ?? c.items[0]).id, side: 'a' };
  }
  if (c.kind === 'caseConference') {
    const roles = c.items.filter(i => !isEvidence(i));
    if (roles.length) s.assignments[person.id] = [roles[(s.people.length - 1) % roles.length].id];
    s.submitted = false;
  }
  gameJoin(c, s, person);
}

function settle(c: ActivityConfig, au: Auction): void {
  const item = c.items[au.lot];
  if (!item || au.ledger.some(l => l.n === au.lot)) throw new Error('These bids are already revealed.');
  // The highest bid wins. Equal bids go to the team whose bid the server accepted first. A bid of 0 is a pass.
  const positive = au.bids.filter(b => b.amount > 0), top = Math.max(0, ...positive.map(b => b.amount));
  const tied = positive.filter(b => b.amount === top).sort((x, y) => x.at - y.at), winner = tied[0] ?? null, correct = item.verdict === 'correct';
  if (winner) { const balance = au.balances[winner.team]; balance.left -= winner.amount; if (correct) balance.stars++; }
  au.ledger.push({ lot: item.id, n: au.lot, winner: winner?.team ?? null, paid: winner?.amount ?? 0, correct, tie: tied.length > 1 ? tied.map(b => b.team) : [], bids: au.teams.map(team => ({ team, amount: au.bids.find(b => b.team === team)?.amount ?? null })) });
  au.step = 'revealed';
  if (au.lot >= c.items.length - 1) au.done = true;
}

/** Runs one of these activities' own moves on `s` (already a copy of `state`). False when the move is not one of theirs. */
export function pairTransition(c: ActivityConfig, state: ActivityState, s: ActivityState, a: { type: string }, actor: ActivityActor): boolean {
  if (!PAIR_ACTIONS.includes(a.type)) return gameTransition(c, state, s, a, actor);
  const act = a as PairAction, member = state.people.some(p => p.id === actor.id);
  const running = () => { if (state.phase !== 'running') throw new Error('Wait for your teacher to start.'); };
  const only = (kind: PairKind) => { if (c.kind !== kind) throw new Error('Use the controls for this activity.'); };
  const learner = () => { if (actor.teacher || !member) throw new Error('Only learners in this activity can do this.'); };
  const saveAccount = (itemId: string, value: unknown) => {
    if (!c.items.some(i => i.id === itemId) || typeof value !== 'string' || value.length > 1000) throw new Error('Write an answer of up to 1,000 characters.');
    if (s.completed?.includes(actor.id)) throw new Error('You’ve handed in your account. Choose Change my answers to edit it.');
    s.answers[actor.id] = { ...s.answers[actor.id], [itemId]: value };
  };
  const nameOf = (id: string) => state.people.find(p => p.id === id)?.name ?? 'That learner';
  switch (act.type) {
    case 'bidStep': {
      only('sealedBids');
      if (!actor.teacher) throw new Error('Your teacher runs the auction.');
      running();
      const au = s.auction;
      if (!au) throw new Error('Start the activity first.');
      if (act.step === 'open') { if (au.step !== 'ready') throw new Error(au.step === 'open' ? 'Bidding is already open.' : 'Move on to the next sentence first.'); au.step = 'open'; }
      else if (act.step === 'close') { if (au.step !== 'open') throw new Error('Open bidding first.'); au.step = 'closed'; }
      else if (act.step === 'reveal') { if (au.step === 'revealed') throw new Error('These bids are already revealed.'); if (au.step !== 'closed') throw new Error('Close bidding before you reveal the bids.'); settle(c, au); }
      else if (act.step === 'next') {
        if (au.step !== 'revealed') throw new Error('Reveal the bids first.');
        if (au.lot >= c.items.length - 1) throw new Error('That was the last sentence.');
        au.lot++; au.step = 'ready'; au.bids = []; au.submitted = [];
      } else throw new Error('Choose an available action.');
      return true;
    }
    case 'bid': {
      only('sealedBids'); running();
      if (actor.teacher) throw new Error('Teachers run the auction. Only learners can bid.');
      learner();
      const au = s.auction;
      if (!au) throw new Error('Wait for your teacher to start.');
      if (act.lot !== au.lot) throw new Error('The auction has moved on. Look at the new sentence on your screen.');
      if (au.step === 'ready') throw new Error('Wait for your teacher to open bidding.');
      if (au.step !== 'open') throw new Error('Bidding has closed for this sentence.');
      const team = teamOf(state, actor.id);
      if (!au.balances[team]) { au.teams.push(team); au.balances[team] = { left: budgetOf(c), stars: 0 }; }
      const left = au.balances[team].left;
      if (!Number.isSafeInteger(act.amount) || act.amount < 0 || act.amount > left) throw new Error(`Bid a whole number from 0 to ${left}. A bid of 0 is a pass.`);
      const sent = au.bids.find(b => b.team === team);
      if (sent) { if (sent.amount === act.amount) return true; throw new Error('Your team has already sent its bid for this sentence.'); }
      au.bids.push({ team, amount: act.amount, by: actor.id, at: state.seq + 1 });
      au.submitted = au.teams.filter(t => au.bids.some(b => b.team === t));
      return true;
    }
    case 'account': {
      only('compareAccounts'); running(); learner();
      saveAccount(act.itemId, act.value);
      return true;
    }
    case 'handIn': {
      only('compareAccounts'); running(); learner();
      // The answers on the learner's screen travel with the hand-in, so nothing typed is lost.
      if (act.values && typeof act.values === 'object') for (const [itemId, value] of Object.entries(act.values)) saveAccount(itemId, value);
      if (c.items.some(i => !s.answers[actor.id]?.[i.id]?.trim())) throw new Error('Answer every question before you hand in.');
      s.completed = [...new Set([...(s.completed ?? []), actor.id])];
      return true;
    }
    case 'changeAccount': {
      only('compareAccounts'); running(); learner();
      if (allHandedIn(state)) throw new Error('Everyone has handed in. Now you can compare the two accounts.');
      s.completed = (s.completed ?? []).filter(id => id !== actor.id);
      return true;
    }
    case 'propose': {
      only('findPartner'); running(); learner();
      const p = s.partners;
      if (!p) throw new Error('Wait for your teacher to start.');
      if (act.to === actor.id || !state.people.some(x => x.id === act.to)) throw new Error('Choose a classmate.');
      const mine = matchOf(p, actor.id), theirs = matchOf(p, act.to), odd = state.people.length % 2 === 1;
      if (mine) {
        // A pair can take in a third learner only when the class has an odd number and that learner asked to join.
        if (p.proposals[act.to] !== actor.id || theirs || !odd || mine.people.length >= 3) throw new Error('You already have a partner. Choose Not a match to look again.');
        mine.people.push(act.to); delete p.proposals[act.to]; mine.correct = matchCorrect(c, p, mine.people); mine.at = state.seq + 1;
        return true;
      }
      if (theirs && !(odd && theirs.people.length < 3)) throw new Error(`${nameOf(act.to)} already has a partner.`);
      p.proposals[actor.id] = act.to;
      // A match counts only when both have chosen each other.
      if (!theirs && p.proposals[act.to] === actor.id) {
        delete p.proposals[act.to]; delete p.proposals[actor.id];
        const people = [act.to, actor.id];
        p.matches.push({ id: `m${state.seq + 1}`, people, correct: matchCorrect(c, p, people), at: state.seq + 1 });
      }
      return true;
    }
    case 'withdrawProposal': {
      only('findPartner'); running(); learner();
      if (s.partners) delete s.partners.proposals[actor.id];
      return true;
    }
    case 'reopenMatch': {
      only('findPartner'); running();
      const p = s.partners, m = actor.teacher ? p?.matches.find(x => x.id === act.matchId) : matchOf(p, actor.id);
      if (!actor.teacher) learner();
      if (!p || !m) throw new Error('There is no match to open again.');
      p.matches = p.matches.filter(x => x !== m);
      for (const id of m.people) delete p.proposals[id];
      return true;
    }
    case 'caseRecord': {
      only('caseConference'); running(); learner();
      if (act.version !== (s.caseRecord?.version ?? 0)) throw new Error('Someone in your group has just changed the record. Read it again, then save.');
      const decision = String(act.decision ?? '').trim().slice(0, 300), reasons = String(act.reasons ?? '').trim().slice(0, 2000), options = c.settings.caseOptions ?? [];
      if (!decision) throw new Error('Write your group’s decision.');
      if (options.length && !options.includes(decision)) throw new Error('Choose one of the decisions.');
      if (!reasons) throw new Error('Give at least one reason.');
      s.caseRecord = { decision, reasons, by: actor.id, version: (s.caseRecord?.version ?? 0) + 1 };
      s.agreed = [actor.id]; s.submitted = s.people.every(x => s.agreed.includes(x.id));
      return true;
    }
    case 'caseAgree': {
      only('caseConference'); running(); learner();
      if (!s.caseRecord) throw new Error('Wait for your group to write a decision.');
      if (act.version !== s.caseRecord.version) throw new Error('The record has changed. Read it again before you agree.');
      s.agreed = s.agreed.includes(actor.id) ? s.agreed.filter(id => id !== actor.id) : [...s.agreed, actor.id];
      s.submitted = s.people.every(x => s.agreed.includes(x.id));
      return true;
    }
  }
  return false;
}

// What one learner's device receives. Never another team's bid, another learner's card or role, or a
// verdict before its sentence is settled.
export function pairStateForLearner(c: ActivityConfig, s: ActivityState, learnerId: string, out: ActivityState): void {
  if (c.kind === 'sealedBids' && s.auction) {
    const team = teamOf(s, learnerId);
    out.auction = { ...structuredClone(s.auction), bids: s.auction.bids.filter(b => b.team === team).map(b => ({ ...b })) };
  }
  if (c.kind === 'compareAccounts') {
    out.completed = [...(s.completed ?? [])];
    if (s.phase === 'revealed' || allHandedIn(s)) out.answers = structuredClone(s.answers);
  }
  if (c.kind === 'findPartner' && s.partners && s.phase !== 'revealed') {
    const p = s.partners, mine = matchOf(p, learnerId), visible = new Set([learnerId, ...(mine?.people ?? [])]);
    out.partners = {
      cards: Object.fromEntries(Object.entries(p.cards).filter(([id]) => visible.has(id)).map(([id, card]) => [id, { ...card }])),
      proposals: Object.fromEntries(Object.entries(p.proposals).filter(([from, to]) => from === learnerId || to === learnerId)),
      matches: p.matches.map(m => m.people.includes(learnerId) ? structuredClone(m) : { id: m.id, people: [...m.people], at: m.at }),
    };
  }
  if (c.kind === 'caseConference' && s.phase === 'revealed') out.assignments = structuredClone(s.assignments);
  gameStateForLearner(c, s, learnerId, out);
}

export function pairConfigForLearner(c: ActivityConfig, s: ActivityState, learnerId: string, out: ActivityConfig): void {
  gameConfigForLearner(c, s, learnerId, out);
  if (s.phase === 'revealed') return;
  if (c.kind === 'sealedBids') {
    const settled = new Set((s.auction?.ledger ?? []).map(l => l.lot));
    out.items = out.items.map(item => settled.has(item.id) ? item : { ...item, verdict: null, correction: '', note: '' });
  }
  if (c.kind === 'findPartner') {
    const p = s.partners, mine = matchOf(p, learnerId);
    const visible = [learnerId, ...(mine?.people ?? [])].map(id => p?.cards[id]).filter((card): card is PartnerCard => !!card);
    out.items = out.items.filter(item => visible.some(card => card.item === item.id)).map(item => {
      const a = visible.some(card => card.item === item.id && card.side === 'a'), b = visible.some(card => card.item === item.id && card.side === 'b');
      return { ...item, ...(!a ? { title: '', content: [], picture: undefined } : {}), ...(!b ? { match: '', matchPicture: undefined } : {}) };
    });
  }
  if (c.kind === 'caseConference') {
    const own = new Set(s.assignments[learnerId] ?? []);
    out.items = out.items.filter(item => isEvidence(item) || own.has(item.id));
  }
}

/**
 * Why one learner's screen can't be shown to the whole class yet, or null when it can. “Share screen with
 * class” sends that learner's own view to every device, so before the reveal it would give away a card,
 * a role, an account, the word on the board or half a crossword. The live service refuses it.
 * (A sealed bid is never in a shared screen: the amounts are not in the room the service shares from.)
 */
export function pairShareBlocked(c: ActivityConfig, s: ActivityState, learnerId: string): string | null {
  if (s.phase === 'revealed') return null;
  if (c.kind === 'compareAccounts' && !allHandedIn(s)) return 'This screen shows one learner’s answers. Wait until everyone has handed in, or choose Show all accounts.';
  if (c.kind === 'findPartner' && s.partners?.cards[learnerId]) return 'This screen shows a learner’s own card. Choose Show all matches first.';
  if (c.kind === 'caseConference' && s.assignments[learnerId]?.length) return 'This screen shows a learner’s own role. Choose Show all roles first.';
  return gameShareBlocked(c, s, learnerId);
}

// The host's canonical room keeps no sealed amounts. They live in a server-only document until the
// teacher reveals them; the service joins them back for the move and for each learner's own view.
export type SealedPart = { lot: number; bids: AuctionBid[] };
export function sealRoomState(c: ActivityConfig, s: ActivityState): { state: ActivityState; sealed: SealedPart | null } {
  if (c.kind !== 'sealedBids' || !s.auction) return { state: s, sealed: null };
  return { state: { ...s, auction: { ...s.auction, bids: [] } }, sealed: { lot: s.auction.lot, bids: structuredClone(s.auction.bids) } };
}
export function unsealRoomState(c: ActivityConfig, s: ActivityState, sealed: Partial<SealedPart> | null | undefined): ActivityState {
  if (c.kind !== 'sealedBids' || !s.auction) return s;
  const bids = sealed && sealed.lot === s.auction.lot && Array.isArray(sealed.bids) ? sealed.bids : [];
  return { ...s, auction: { ...s.auction, bids: structuredClone(bids) } };
}
export const hasSealedPart = (c: Pick<ActivityConfig, 'kind'>) => c.kind === 'sealedBids';

// Compare two accounts: the words in one account that are not in every other account.
const wordKey = (word: string) => plainI(word).toLocaleLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, '');
const bag = (text: string) => new Set(text.split(/\s+/).map(wordKey).filter(Boolean));
export function accountWords(text: string, others: readonly string[]): { text: string; different: boolean }[] {
  const sets = others.map(bag);
  return text.split(/(\s+)/).filter(Boolean).map(part => { const key = wordKey(part); return { text: part, different: !!key && sets.some(set => !set.has(key)) }; });
}
/** Whether the accounts of one question match: nothing to say until everyone has answered it. */
export const accountVerdict = (values: readonly string[]): 'same' | 'different' | null => (values.length < 2 || values.some(v => !v.trim()) ? null : sameAccount(values) ? 'same' : 'different');
export const sameAccount = (values: readonly string[]) => values.length < 2 || values.every(v => v.split(/\s+/).map(wordKey).filter(Boolean).join(' ') === values[0].split(/\s+/).map(wordKey).filter(Boolean).join(' '));

/** Teacher progress for these activities: the same shape as every other activity's result. */
export function pairResult(c: ActivityConfig, s: ActivityState, person: string, title: (id: string | undefined) => string) {
  if (isGameKind(c.kind)) return gameResult(c, s, person, title);
  const details: { label: string; value: string; correct?: boolean }[] = [];
  let done = 0, total = 1, finished = false, correct: boolean | null = null;
  const names = (ids: string[]) => ids.map(id => s.people.find(p => p.id === id)?.name ?? 'Learner').join(', ');
  if (c.kind === 'sealedBids') {
    const au = s.auction, team = teamOf(s, person);
    total = c.items.length || 1; done = au?.ledger.length ?? 0; finished = !!au?.done;
    details.push({ label: 'Team', value: teamName(c, s, team) });
    if (au?.balances[team]) details.push({ label: 'Points left', value: String(au.balances[team].left) }, { label: 'Stars', value: String(au.balances[team].stars) });
    for (const lot of au?.ledger ?? []) if (lot.winner === team) details.push({ label: title(lot.lot), value: `Bought for ${lot.paid}`, correct: lot.correct });
  }
  if (c.kind === 'compareAccounts') {
    total = c.items.length || 1; done = c.items.filter(i => s.answers[person]?.[i.id]?.trim()).length; finished = !!s.completed?.includes(person);
    for (const item of c.items) if (s.answers[person]?.[item.id]) details.push({ label: title(item.id), value: s.answers[person][item.id] });
  }
  if (c.kind === 'findPartner') {
    const card = s.partners?.cards[person], m = matchOf(s.partners, person), item = c.items.find(i => i.id === card?.item);
    done = Number(!!m); finished = !!m; correct = m ? !!m.correct : null;
    if (item && card) details.push({ label: 'Card', value: card.side === 'a' ? item.title || plainText(item.content) : item.match || item.matchPicture?.alt || 'Picture' });
    if (m) details.push({ label: 'Partner', value: names(m.people.filter(id => id !== person)), correct: !!m.correct });
  }
  if (c.kind === 'caseConference') {
    done = Number(s.agreed.includes(person)); finished = !!s.submitted;
    for (const id of s.assignments[person] ?? []) details.push({ label: 'Role', value: title(id) });
    if (s.caseRecord) details.push({ label: 'Decision', value: s.caseRecord.decision }, { label: 'Reasons', value: s.caseRecord.reasons }, { label: 'Agreed', value: names(s.agreed) || 'Nobody yet' });
  }
  return { done, total, finished, correct, details };
}

export const pairKindLabel = (kind: PairKind) => PAIR_LABELS[kind];
export const lotText = (item: ActivityItem | undefined) => item ? item.title || plainText(item.content) : '';
