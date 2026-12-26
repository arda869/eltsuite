import { areaName } from '../../functions/pronunciation/areas.js';
import type { SayBack } from './model';

// What a class needs to work on in one practice, for the teacher: from the feedback the teacher sent, never from suggestions
// nobody has checked. It says what it is, who, and gives a few examples.

export type ClassPoint = { id: string; /** The area, or the word itself when it has none. */ name: string; who: { uid: string; name: string }[]; examples: { uid: string; name: string; words: string[]; text: string }[] };
export const MOST_EXAMPLES = 3;
/** The latest feedback of each learner, gathered. What most learners need comes first. */
export function classPoints(rows: { uid: string; name: string; say?: SayBack[] }[]): ClassPoint[] {
  const all = new Map<string, ClassPoint>();
  for (const { uid, name, say } of rows) {
    const b = say?.at(-1);
    if (!b) continue;
    const seen = new Set<string>();
    const add = (id: string, title: string, words: string[], text: string) => {
      const p = all.get(id) ?? { id, name: title, who: [], examples: [] };
      all.set(id, p);
      if (!seen.has(id)) { seen.add(id); p.who.push({ uid, name }); if (p.examples.length < MOST_EXAMPLES) p.examples.push({ uid, name, words, text }); }
    };
    for (const w of b.work) { const area = w.area ? areaName(w.area) : ''; if (area) add(w.area!, area, w.words, w.text); else if (w.words.length) for (const x of w.words) add('word-' + x, `“${x}”`, [x], w.text); else add('other', 'Your own comments', [], w.text); }
    // A word that wasn't clear yet, with no point of its own.
    for (const x of b.words ?? []) if (!x.ok && !b.work.some((w) => w.words.includes(x.word))) add('word-' + x.word, `“${x.word}”`, [x.word], '');
  }
  return [...all.values()].sort((x, y) => y.who.length - x.who.length || x.name.localeCompare(y.name));
}
