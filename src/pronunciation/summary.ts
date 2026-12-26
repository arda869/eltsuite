import type { MistakeRow } from '../../functions/ai/class-mistakes.js';
import { areaName } from '../../functions/pronunciation/areas.js';
import type { SayBack } from './model';

// What a class needs to work on in one practice, for the shared summary (src/feedback/ClassMistakes.tsx). It is made from the
// feedback the teacher sent, never from suggestions nobody has checked. Each point is an area, or the word itself.

/** One row for each learner, from the newest feedback they got. */
export function sayRows(all: { uid: string; name: string; say?: SayBack[] }[]): MistakeRow[] {
  return all.flatMap(({ uid, name, say }) => {
    const b = say?.at(-1);
    if (!b) return [];
    const mistakes = b.work.flatMap((w) => {
      const area = w.area ? areaName(w.area) : '';
      if (area) return [{ label: area, quote: w.words.join(', ') || w.text, fix: '' }];
      return w.words.length ? w.words.map((x) => ({ label: `“${x}”`, quote: x, fix: '' })) : [{ label: 'Your own comments', quote: w.text, fix: '' }];
    });
    // A word that wasn’t clear yet, with no point of its own.
    for (const x of b.words ?? []) if (!x.ok && !b.work.some((w) => w.words.includes(x.word))) mistakes.push({ label: `“${x.word}”`, quote: x.word, fix: '' });
    return [{ uid, name, mistakes }];
  });
}
