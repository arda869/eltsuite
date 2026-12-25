import { Extension } from '@tiptap/core';
import { plainText } from './model';
import { type PairKind } from './pairModel';
import type { GridColumn } from './ItemGrid';
import { GAME_DEFAULTS, gameGridColumns } from './TeamGameSettings';
export { pairNewActivity } from './newActivity';
import './pair-activities.css';

// The editor's part for sealed bids, compare two accounts, find your partner and case conference:
// their card fields, the columns of their item grid and a new activity's first cards.

/** Card fields these activities add. Without them the editor would drop a verdict, correction or note. */
export const PairCardAttributes = Extension.create({
  name: 'pairCardAttributes',
  addGlobalAttributes() {
    return [{ types: ['pickCard'], attributes: { verdict: { default: null }, correction: { default: '' }, note: { default: '' }, clue: { default: '' } } }];
  },
});

export const PAIR_DEFAULTS: Record<PairKind, string> = {
  sealedBids: 'Buy the sentences you think are correct. Agree on one bid with your team.',
  compareAccounts: 'Answer the questions on your own. Then compare your accounts with your partner.',
  findPartner: 'Read your card. Walk around and find the learner with the other half.',
  caseConference: 'Read the evidence and your role. Agree on one decision as a group.',
  ...GAME_DEFAULTS,
};

const text = (key: string, label: string, placeholder = '', width = '1fr'): GridColumn => ({ key, label, placeholder, width, get: i => String((i as Record<string, unknown>)[key] ?? '') });
const main = (label: string, placeholder: string): GridColumn => ({ key: 'title', label, placeholder, width: '1.4fr', get: i => i.title ?? '' });
/** The item grid's columns for these activities. */
export function pairGridColumns(kind: string): GridColumn[] {
  switch (kind as PairKind) {
    case 'sealedBids': return [main('Sentence', 'A sentence learners can buy'), { key: 'verdict', label: 'Is it correct?', width: '150px', options: [{ value: '', label: 'Choose…' }, { value: 'correct', label: 'Correct' }, { value: 'incorrect', label: 'Incorrect' }], get: i => i.verdict ?? '' }, text('correction', 'Correct version', 'For an incorrect sentence', '1.4fr'), text('note', 'Note (optional)', 'Why it is right or wrong')];
    case 'compareAccounts': return [main('Question', 'What time did you meet?')];
    case 'findPartner': return [main('Card', 'First half'), text('match', 'Matching half', 'Second half')];
    case 'caseConference': return [main('Card title', 'For example: Café owner'), { key: 'cardType', label: 'Type', width: '170px', options: [{ value: 'evidence', label: 'Evidence for everyone' }, { value: 'role', label: 'Role' }], get: i => i.cardType === 'evidence' ? 'evidence' : 'role' }, { key: 'text', label: 'Card text', width: '2fr', placeholder: 'What the learner reads', get: i => plainText(i.content) }];
  }
  return gameGridColumns(kind);
}
