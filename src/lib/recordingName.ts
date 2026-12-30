import { isCue } from './listening';

// What a new recording is called until the teacher types a name: its first words, or the task or lesson it is for.
// A name that is in the folder already gets a number when it is stored (fileNames.ts).

const WORDS = 7, LETTERS = 48;
const HUMS = /^(?:(?:u+h*m+|u+h+|e+r+m*|h+m+|a+h+)\b[\s,.…–-]*)+/i; // “Um, ” says nothing about a recording

/** “Good morning, and welcome to the city…” '' when nobody has said anything yet. */
export function firstWords(lines: { text: string; t?: number | null; a?: number }[]): string {
  const said = lines.filter((l) => l.text.trim() && !isCue(l as Parameters<typeof isCue>[0])).map((l, i) => ({ l, i, at: l.a ?? l.t ?? 0 })).sort((x, y) => x.at - y.at || x.i - y.i);
  const words: string[] = [];
  let cut = false;
  for (const { l } of said) {
    for (const w of l.text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim().replace(HUMS, '').split(/\s+/).filter(Boolean)) {
      // A sentence that says enough is the name.
      if (words.length >= 3 && /[.!?…]["'”’]?$/.test(words[words.length - 1])) return tidy(words, false);
      if (words.length >= WORDS || (words.length && [...words, w].join(' ').length > LETTERS)) { cut = true; break; }
      words.push(w);
    }
    if (cut || words.length >= 3) break;
  }
  return tidy(words, cut);
}
function tidy(words: string[], cut: boolean): string {
  const all = [...words.join(' ')], text = all.slice(0, LETTERS).join('').replace(/^["'“‘]+/, '').replace(cut ? /[\s.,;:!?…–—-]+$/ : /[\s.,;:!…–—-]+$/, '');
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  return text[0].toLocaleUpperCase('en') + text.slice(1) + (cut || all.length > LETTERS ? '…' : '');
}

/** Where it is being made, in words: the task’s own title, or the lesson’s. A title nobody chose says nothing. */
export const placeName = (...titles: (string | undefined)[]) => titles.map((t) => t?.trim() ?? '').find((t) => t && !/^(?:(?:new|untitled) )?(?:task|lesson|page)(?: \d+)?$/i.test(t))?.slice(0, 80) ?? '';
export const dayName = (at: Date | number = Date.now()) => `Recording, ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
