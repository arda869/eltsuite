import type { Mistake } from '../../functions/ai/class-mistakes.js';
import { lineOf } from '../../functions/ai/class-mistakes.js';
import type { Annotation, Code } from '../lib/annotations';

/** The code for good language, which is never a mistake. */
const GOOD = '✓';
/** The mistakes a learner was shown on one text: the codes on it, whoever or whatever put them there and in whichever
 * window. `known`: corrections from a first draft, for the same words. Only the teacher sees those. */
export function sentMistakes(text: string, notes: Pick<Annotation, 'kind' | 'code' | 'quote' | 'start'>[], codes: Code[], known: { quote: string; fix?: string }[] = []): Mistake[] {
  const seen = new Set<string>();
  return [...notes].sort((a, b) => a.start - b.start).flatMap((n) => {
    if (n.kind !== 'code' || !n.code || n.code === GOOD || !n.quote || seen.has(n.code + n.start)) return [];
    seen.add(n.code + n.start);
    return [{ label: codes.find((c) => c.code === n.code)?.meaning ?? n.code, quote: n.quote, fix: known.find((k) => k.quote === n.quote)?.fix ?? '', line: lineOf(text, n.quote) }];
  });
}
