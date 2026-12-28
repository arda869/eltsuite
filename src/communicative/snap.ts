// Snap (board 22): the cards turn over one at a time, at the same moment on every screen. When the card that
// has just turned over matches the one under it, the first learner to call Snap wins the pile. The teacher
// groups the matching cards (look after = take care of = mind) and chooses what a wrong call costs.
//
// Privacy: the deck, its order and the groups stay in the teacher's copy of the game. A learner's device gets
// only the cards that have turned over, as text, so the groups are never given away before the teacher shows them.
import type { ActivityConfig, ActivityIssue, ActivityItem } from './model';
import type { ActivityState } from './state';
import { wordsKey } from './sameCard';

export type SnapPenalty = 'card' | 'wait' | 'none';
export type SnapCard = { id: string; text: string };
export type SnapCall = { by: string; ok: boolean; at: number; cards?: string[]; penalty?: SnapPenalty };

export const SNAP_PENALTIES: { v: SnapPenalty; label: string; rule: string }[] = [
  { v: 'card', label: 'Give a card back', rule: 'After a wrong Snap, the player gives a card back.' },
  { v: 'wait', label: 'Sit out until the pile is won', rule: 'After a wrong Snap, the player waits until someone wins the pile.' },
  { v: 'none', label: 'Nothing', rule: 'Nothing happens after a wrong Snap.' },
];
export const snapPenalty = (c: ActivityConfig): SnapPenalty => (c.settings.snapPenalty === 'wait' || c.settings.snapPenalty === 'none' ? c.settings.snapPenalty : 'card');
export const snapRule = (c: ActivityConfig) => SNAP_PENALTIES.find(p => p.v === snapPenalty(c))!.rule;
export const snapQuestion = (c: ActivityConfig) => c.settings.snapQuestion?.trim() || 'Do they match?';
export const SNAP_CARDS = { min: 6, max: 80 } as const;

/** A group's cards: the first card, then the cards that match it. */
export const snapGroup = (item: Pick<ActivityItem, 'title' | 'options'>) => [item.title, ...(item.options ?? [])].map(v => v.trim()).filter(Boolean);
export const snapCardCount = (c: ActivityConfig) => c.items.reduce((n, item) => n + snapGroup(item).length, 0);

export function validateSnap(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [], seen = new Map<string, number>();
  if (c.items.length < 2) out.push({ field: 'items', message: 'Add at least two groups of cards.' });
  if (!c.items.some(item => snapGroup(item).length >= 2)) out.push({ field: 'items', message: 'Give at least one group two or more matching cards.' });
  const count = snapCardCount(c);
  if (count < SNAP_CARDS.min || count > SNAP_CARDS.max) out.push({ field: 'items', message: `Use ${SNAP_CARDS.min} to ${SNAP_CARDS.max} cards. You have ${count}.` });
  c.items.forEach((item, n) => {
    if (!item.title.trim()) out.push({ field: `items.${n}.title`, message: `Write the first card in group ${n + 1}.` });
    for (const card of snapGroup(item)) {
      const was = seen.get(wordsKey(card));
      if (was !== undefined && !out.some(o => o.field === 'items.same')) out.push({ field: 'items.same', message: `“${card}” is in more than one place. Give every card its own words.` });
      seen.set(wordsKey(card), n);
    }
  });
  const p = c.settings.snapPenalty;
  if (p !== undefined && !['card', 'wait', 'none'].includes(p)) out.push({ field: 'snapPenalty', message: 'Choose what a wrong Snap means.' });
  return out;
}

/**
 * Deal the deck. Every card is used once. Each next card comes from the same group as the card before it about
 * one time in three (while that group has cards left), so matches turn up often enough to play.
 */
export function dealSnap(c: ActivityConfig, random: () => number): Pick<ActivityState, 'snapCards' | 'snapDeck' | 'snapPile' | 'snapTurned' | 'snapLeft' | 'snapLast' | 'snapOut' | 'snapWrong'> {
  const r = () => Math.max(0, Math.min(0.999999, random()));
  const snapCards: NonNullable<ActivityState['snapCards']> = {};
  const left: Record<string, string[]> = {};
  c.items.forEach(item => {
    for (const text of snapGroup(item)) {
      let id = '';
      for (let tries = 0; tries < 32 && (!id || snapCards[id]); tries++) id = 'c' + Math.floor(r() * 4294967295).toString(36) + Math.floor(r() * 4294967295).toString(36);
      if (snapCards[id]) throw new Error('Shuffle the cards again.');
      snapCards[id] = { text, group: item.id };
      (left[item.id] ??= []).push(id);
    }
  });
  for (const ids of Object.values(left)) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const deck: string[] = [];
  const total = Object.keys(snapCards).length;
  let last = '';
  while (deck.length < total) {
    const groups = Object.keys(left).filter(g => left[g].length);
    const same = last && left[last]?.length && r() < 0.36;
    const others = groups.filter(g => g !== last);
    // Groups with more cards left come up more often, so no group is left over at the end.
    const pool = same ? [last] : others.length ? others : groups;
    const weights = pool.map(g => left[g].length), sum = weights.reduce((a, b) => a + b, 0);
    let pick = r() * sum, g = pool[0];
    for (let k = 0; k < pool.length; k++) { pick -= weights[k]; if (pick < 0) { g = pool[k]; break; } }
    deck.push(left[g].pop()!); last = g;
  }
  return { snapCards, snapDeck: deck, snapPile: [], snapTurned: 0, snapLeft: deck.length, snapLast: null, snapOut: [], snapWrong: {} };
}

const groupOf = (s: ActivityState, id?: string) => (id ? s.snapCards?.[id]?.group : undefined);
/** The two cards on top of the pile match. */
export function snapMatches(s: ActivityState): boolean {
  const pile = s.snapPile ?? [];
  if (pile.length < 2) return false;
  const top = pile[pile.length - 1], under = pile[pile.length - 2], a = groupOf(s, top.id), b = groupOf(s, under.id);
  return (!!a && a === b) || (!!top.text.trim() && wordsKey(top.text) === wordsKey(under.text));
}

/** Turn over the next card, for everyone at once. */
export function turnSnapCard(s: ActivityState): void {
  const deck = s.snapDeck ?? [];
  if (!deck.length) throw new Error('That was the last card.');
  const id = deck[0], card = s.snapCards?.[id];
  if (!card) throw new Error('Shuffle the cards again.');
  s.snapDeck = deck.slice(1);
  s.snapPile = [...(s.snapPile ?? []), { id, text: card.text }];
  s.snapTurned = (s.snapTurned ?? 0) + 1; s.snapLeft = s.snapDeck.length;
  // The last card is down and it doesn't match: the game is over.
  if (!s.snapDeck.length && !snapMatches(s)) s.phase = 'ended';
}

/**
 * A learner calls Snap on the pile they saw (`at`: how many cards had turned over). The first right call wins the
 * pile. A call on a pile that has changed is too late and costs nothing.
 */
export function callSnap(c: ActivityConfig, s: ActivityState, who: string, scoreId: string, at: unknown, nameOf: (id: string) => string): void {
  if (!Number.isInteger(at)) throw new Error('Wait for the next card.');
  if (s.snapLast?.ok && s.snapLast.at === at) throw new Error(`Too late. ${nameOf(s.snapLast.by)} called Snap first.`);
  if (at !== s.snapTurned) throw new Error('Too late. Another card has turned over.');
  if (s.snapOut?.includes(who)) throw new Error('You sit out until someone wins the pile.');
  if (snapMatches(s)) {
    const pile = s.snapPile ?? [];
    s.scores = { ...s.scores, [scoreId]: (s.scores[scoreId] ?? 0) + pile.length };
    s.snapLast = { by: who, ok: true, at: at as number, cards: pile.slice(-2).map(card => card.text) };
    s.snapPile = []; s.snapOut = [];
    if (!(s.snapDeck ?? []).length) s.phase = 'ended';
    return;
  }
  const penalty = snapPenalty(c);
  s.snapWrong = { ...s.snapWrong, [who]: (s.snapWrong?.[who] ?? 0) + 1 };
  if (penalty === 'card' && (s.scores[scoreId] ?? 0) > 0) s.scores = { ...s.scores, [scoreId]: s.scores[scoreId] - 1 };
  if (penalty === 'wait') s.snapOut = [...new Set([...(s.snapOut ?? []), who])];
  s.snapLast = { by: who, ok: false, at: at as number, penalty };
}

/** What a learner's device holds: the turned cards as text, never the deck or the groups. */
export function snapForLearner(out: ActivityState): void {
  delete out.snapDeck; delete out.snapCards;
}

/** The answer key in one line: each group of matching cards. */
export const snapKeyText = (c: ActivityConfig) => c.items.map(item => snapGroup(item)).filter(g => g.length > 1).map(g => g.join(' = ')).join('; ');
