import { rightSay } from './rightSay';

/** What a checked task says aloud: the words of its foot, as one line. */
export function outcomeSays({ score, total, looks, rest = '' }: { score: number; total: number; /** The questions to look at again. */ looks: (string | number)[]; rest?: string }): string {
  const said = total > 0 ? rightSay(score, total) : '';
  const again = looks.length ? `Look at ${looks.length === 1 ? 'number' : 'numbers'} ${looks.join(' and ')}` : '';
  return [said, again, rest].filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1) + '.').join(' ');
}
