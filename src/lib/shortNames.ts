const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const same = (a: string, b: string) => a.toLocaleLowerCase('en') === b.toLocaleLowerCase('en');

/** The short name for one person in a list: their first name, with the letter of their surname when somebody else in
 *  the list has the same first name (Mia K.), and their whole name when that isn't enough. */
export function shortName(name: string, everyone: Iterable<string>): string {
  const full = name.trim().replace(/\s+/g, ' '), alike = [...everyone].map((n) => n.trim().replace(/\s+/g, ' ')).filter((n) => !same(n, full) && same(first(n), first(full)));
  const words = full.split(' ');
  if (!alike.length || words.length < 2) return first(full);
  const letter = (n: string) => { const w = n.split(' '); return w.length > 1 ? [...w[w.length - 1]][0] : ''; };
  return alike.some((n) => same(letter(n), letter(full))) ? full : `${words[0]} ${letter(full)}.`;
}
