type Name = { full: string; words: string[]; all: string; first: string; letter: string };
// A screen with 200 names asks for each of them among all the others, many times a minute: each name is read once.
const read = new Map<string, Name>();
const low = (t: string) => t.toLocaleLowerCase('en');
function nameOf(name: string): Name {
  let n = read.get(name);
  if (!n) {
    const full = name.trim().replace(/\s+/g, ' '), words = full.split(' ');
    n = { full, words, all: low(full), first: low(words[0] || full), letter: words.length > 1 ? low([...words[words.length - 1]][0]) : '' };
    if (read.size > 5000) read.clear();
    read.set(name, n);
  }
  return n;
}

/** A learner made up for a device of “As a learner” (src/devices/desk.ts): the letter is all that tells them apart. */
export const madeUpName = /^Learner\s[A-H]$/;

/** The short name for one person in a list: their first name, with the letter of their surname when somebody else in
 *  the list has the same first name (Mia K.), and their whole name when that isn't enough. */
export function shortName(name: string, everyone: Iterable<string>): string {
  if (madeUpName.test(name)) return nameOf(name).full;
  const me = nameOf(name), alike: Name[] = [];
  for (const other of everyone) { const n = nameOf(other); if (n.first === me.first && n.all !== me.all) alike.push(n); }
  if (!alike.length || me.words.length < 2) return me.words[0] || me.full;
  return alike.some((n) => n.letter === me.letter) ? me.full : `${me.words[0]} ${[...me.words[me.words.length - 1]][0]}.`;
}

/** The same for somebody who may go by a title: “Ms Kaya” is never “Ms”. */
export const calledName = (name: string, everyone: Iterable<string>) => (/^(mr|mrs|ms|miss|mx|dr|prof|professor|teacher|sir|madam)\.?\s/i.test(name.trim()) ? nameOf(name).full : shortName(name, everyone));
