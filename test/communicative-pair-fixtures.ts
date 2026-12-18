import type { JSONContent } from '@tiptap/react';
import type { PairKind } from '../src/communicative/pairModel';

// Synthetic classroom content for sealed bids, compare two accounts, find your partner, case conference,
// back to the board, paired crossword and hangman.
const card = (n: number, title: string, attrs: Record<string, unknown> = {}, text = ''): JSONContent => ({ type: 'pickCard', attrs: { activityItemId: 'item-' + n, title, ...attrs }, content: [{ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) }] });
export function pairFixture(kind: PairKind): JSONContent {
  const node = (settings: Record<string, unknown>, content: JSONContent[], instruction: string): JSONContent => ({ type: 'communicativeActivity', attrs: { id: 'fixture-' + kind, kind, instruction, settings }, content });
  if (kind === 'sealedBids') return node({ mode: 'class', teamScoring: false, budget: 300, printCards: 2 }, [
    card(0, 'If I would have known, I’d have come.', { verdict: 'incorrect', correction: 'If I had known, I’d have come.', note: 'Use the past perfect for an unreal past.' }),
    card(1, 'She’s been living here since three years.', { verdict: 'incorrect', correction: 'She’s been living here for three years.' }),
    card(2, 'Hardly had we arrived when it started to rain.', { verdict: 'correct' }),
    card(3, 'I wish I had saved a copy of the file.', { verdict: 'correct' }),
  ], 'Buy the sentences you think are correct. Agree on one bid with your team.');
  if (kind === 'compareAccounts') return node({ mode: 'groups', noCorrectAnswer: true }, [
    card(0, 'What time did you meet?'), card(1, 'Where did you go first?'), card(2, 'What did you eat?'),
  ], 'You spent last Saturday evening together. Answer on your own. Then compare your accounts.');
  if (kind === 'findPartner') return node({ mode: 'class' }, [
    card(0, 'fall', { match: 'asleep' }), card(1, 'make', { match: 'a mistake' }), card(2, 'take', { match: 'a photo' }), card(3, 'catch', { match: 'a cold' }),
  ], 'Read your card. Walk around and find the learner with the other half.');
  if (kind === 'backToBoard') return node({ mode: 'class', guesserChange: 'each' }, [
    card(0, 'umbrella'), card(1, 'library'), card(2, 'pharmacy'), card(3, 'bakery'),
  ], 'Explain the word to the guesser. Don’t say the word.');
  if (kind === 'pairedCrossword') return node({ mode: 'groups' }, [
    card(0, 'AIRPORT', { clue: 'A place where planes land.' }), card(1, 'TRAIN', { clue: 'It runs on rails.' }), card(2, 'PORT', { clue: 'Ships stop here.' }),
    card(3, 'TAXI', { clue: 'A car you pay to ride in.' }), card(4, 'RAIL', { clue: 'A long metal bar on a track.' }), card(5, 'BIKE', { clue: 'Two wheels and pedals.' }),
  ], 'Ask your partner about the words you don’t have. Explain the words you do have.');
  if (kind === 'hangman') return node({ mode: 'class', lives: 6 }, [
    card(0, 'airport', { clue: 'A place where planes land.' }), card(1, 'ice cream', { clue: 'A cold dessert.' }), card(2, 'ticket', { clue: '' }),
  ], 'Guess the letters. Find the word before the picture is finished.');
  return node({ mode: 'groups', noCorrectAnswer: true, caseQuestion: 'Who should get the café job?', caseOptions: ['Hire Maya', 'Hire Tom'] }, [
    card(0, 'Interview notes', { cardType: 'evidence' }, 'Maya has three years in a busy café. Tom has no café work but speaks three languages.'),
    card(1, 'Café owner', { cardType: 'role' }, 'You need someone who can start on Monday and work weekends.'),
    card(2, 'Head chef', { cardType: 'role' }, 'You want someone calm when the kitchen is busy.'),
    card(3, 'Regular customer', { cardType: 'role' }, 'Many visitors to the café don’t speak English.'),
  ], 'Read the evidence and your role. Agree on one decision as a group.');
}
