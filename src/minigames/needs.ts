import { gatesOf } from './dashRules';
import { kindOf } from './kinds';
import { MINI_GAMES, MINI_SETTINGS, miniLabels, playable, type MiniGame } from './model';

// On its own, away from the fields: sending or opening a game asks this without loading the editor.
/** Says what a game still needs before it can be played, or nothing. */
export function miniNeeds(g: Pick<MiniGame, 'game' | 'items'>) {
  const need = MINI_GAMES.find((x) => x.k === g.game)!, have = playable(g.items, g.game).length;
  const [word, clue] = miniLabels(g.game).map((l) => l.toLowerCase());
  if (g.game === 'odd' && have < need.min) return g.items.some((i) => i.w.trim()) ? 'Each set needs three things or more, with the odd one marked.' : 'Odd one out needs a set of three things or more.';
  if (kindOf(g.game).card && have < need.min) return `${need.name} needs ${need.min} questions, each with its right answer.${have ? ` You have ${have}.` : ''}`;
  if (need.one && have < need.min) return `${need.name} needs ${need.min} ${word}s or more.${have ? ` You have ${have}.` : ''}`;
  if (have < need.min) return `${need.name} needs ${need.min === 1 ? need.optional ? `a ${word}` : `a ${word} with its ${clue}` : `${need.min} ${word}s, each with ${clue.endsWith('s') ? '' : /^[aeiou]/.test(clue) ? 'an ' : 'a '}${clue}`}.${have ? ` You have ${have}.` : ''}`;
  if (g.game === 'track') { const one = playable(g.items, 'track').find((i) => gatesOf({ ...g, title: '', settings: MINI_SETTINGS }, i, '').filter(Boolean).length < 2); if (one) return `Give “${one.w}” a wrong answer too, like this: ${one.w} | …`; }
  // What this game asks of the list as a whole (Speed sort: two to four groups).
  return kindOf(g.game).problem?.(g.items) ?? '';
}
