import type { ActivityConfig, ActivityItem } from './model';
import { GAME_KEYED, GAME_KINDS, GAME_LABELS, GAME_MODES, isGameKind, validateTeamGame, type GameItemFields, type GameSettings } from './gameModel';

// Classroom activities for pairs, groups and teams (SOW-007): sealed bids, compare two accounts,
// find your partner and case conference, then back to the board, paired crossword and hangman (gameModel.ts).
// Their kinds, card fields, settings and checks live here, so the shared activity model only lists them.
// This file imports nothing at run time from the model.

export const PAIR_KINDS = ['sealedBids', 'compareAccounts', 'findPartner', 'caseConference', ...GAME_KINDS] as const;
export type PairKind = typeof PAIR_KINDS[number];
export const PAIR_LABELS: Record<PairKind, string> = {
  sealedBids: 'Sealed bids', compareAccounts: 'Compare two accounts', findPartner: 'Find your partner', caseConference: 'Case conference',
  ...GAME_LABELS,
};
export const isPairKind = (kind: string): kind is PairKind => (PAIR_KINDS as readonly string[]).includes(kind);

/** Card fields only these activities use. A sealed-bids lot is correct or incorrect; an incorrect one has its correction. */
export type PairItemFields = { verdict?: 'correct' | 'incorrect' | null; correction?: string; note?: string } & GameItemFields;
/** budget: each team's opening points (sealed bids). caseQuestion and caseOptions: the decision a case conference makes. */
export type PairSettings = { budget?: number; caseQuestion?: string; caseOptions?: string[] } & GameSettings;

export const DEFAULT_BUDGET = 300;
export const budgetOf = (c: ActivityConfig) => c.settings.budget ?? DEFAULT_BUDGET;
/** A case conference card is shared evidence, or a role (any other card type, so older cards are roles). */
export const isEvidence = (item: Pick<ActivityItem, 'cardType'>) => item.cardType === 'evidence';
/** Activities with a key: a lot is right or wrong, a pair matches or not. The others have no correct answer. */
export const PAIR_KEYED: readonly string[] = ['sealedBids', 'findPartner', ...GAME_KEYED];
/** How each activity is played when it is added: the whole class, or pairs and groups. */
export const pairMode = (kind: PairKind): 'class' | 'groups' | 'individual' => PAIR_MODES[kind][0];
/** The ways each activity can be played. Only hangman works for learners on their own. */
export const PAIR_MODES: Record<PairKind, ('class' | 'groups' | 'individual')[]> = { sealedBids: ['class'], compareAccounts: ['groups'], findPartner: ['class', 'groups'], caseConference: ['groups', 'class'], ...GAME_MODES };
const textOf = (item: ActivityItem): string => {
  const walk = (nodes: ActivityItem['content'] = []): string => nodes.map(n => n.text ?? walk(n.content)).join(' ');
  return (item.title || walk(item.content)).replace(/\s+/g, ' ').trim();
};

export function validatePairActivity(c: ActivityConfig, issue: (field: string, message: string) => void): void {
  if (!isPairKind(c.kind)) return;
  if (isGameKind(c.kind)) return validateTeamGame(c, issue);
  if (c.kind === 'sealedBids') {
    const budget = budgetOf(c);
    if (!Number.isSafeInteger(budget) || budget < 1 || budget > 100000) issue('budget', 'Choose an opening budget from 1 to 100,000 points.');
    if (c.items.length < 1 || c.items.length > 30) issue('items', 'Use between 1 and 30 sentences.');
    c.items.forEach((item, n) => {
      if (item.verdict !== 'correct' && item.verdict !== 'incorrect') issue(`items.${n}.verdict`, `Say whether sentence ${n + 1} is correct or incorrect.`);
      if (item.verdict === 'incorrect' && !item.correction?.trim()) issue(`items.${n}.correction`, `Write the correct version of sentence ${n + 1}.`);
    });
    if (c.settings.mode !== 'class') issue('mode', 'Sealed bids is played by the whole class in teams. Choose Whole class.');
  }
  if (c.kind === 'compareAccounts') {
    if (c.items.length < 1 || c.items.length > 20) issue('items', 'Use between 1 and 20 questions.');
    if (c.settings.mode !== 'groups') issue('mode', 'Partners compare their own accounts. Choose Pairs or groups.');
  }
  if (c.kind === 'findPartner') {
    if (c.items.length < 2 || c.items.length > 50) issue('items', 'Add between 2 and 50 pairs.');
    c.items.forEach((item, n) => { if (!item.match?.trim() && !item.matchPicture?.src) issue(`items.${n}.match`, `Pair ${n + 1} needs its other half. Add the partner’s card under “Pairs”.`); });
    // A half is its words and its picture, so picture-only pairs count as different too.
    if (new Set(c.items.map(item => [textOf(item).toLowerCase(), item.picture?.src ?? '', (item.match ?? '').trim().toLowerCase(), item.matchPicture?.src ?? ''].join('\u0000'))).size !== c.items.length) issue('items', 'Make each pair different, so every card has one right partner.');
    if (c.settings.mode === 'individual') issue('mode', 'Learners look for a partner among their classmates. Choose Whole class, or Pairs or groups.');
  }
  if (c.kind === 'caseConference') {
    if (!c.items.some(isEvidence)) issue('items', 'Add at least one piece of evidence for everyone to read.');
    if (c.items.filter(item => !isEvidence(item)).length < 2) issue('items', 'Add at least two roles, one for each learner in a group.');
    const options = c.settings.caseOptions ?? [];
    if (options.some(x => !x.trim()) || new Set(options.map(x => x.trim())).size !== options.length) issue('caseOptions', 'Make each possible decision different, without blank lines.');
    if (options.length === 1) issue('caseOptions', 'Give at least two possible decisions, or none for a free answer.');
    if (c.settings.mode === 'individual') issue('mode', 'A case conference is a group decision. Choose Pairs or groups, or Whole class.');
  }
}
