import { looseName } from '../../functions/learning/learner-name.js';

const all = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** Why these names can't be added as they are: one is there twice, in the list or in the class. '' when none is. */
export function sameNames(list: string[], inClass: string[]): string {
  const there = new Set(inClass.map(looseName)), seen = new Set<string>(), twice = new Map<string, string>(), already = new Map<string, string>();
  for (const n of list) {
    const key = looseName(n);
    if (there.has(key)) already.set(key, n);
    else if (seen.has(key)) twice.set(key, n);
    seen.add(key);
  }
  const names = [...already.values(), ...twice.values()], one = names.length === 1;
  if (!names.length) return '';
  const where = [already.size && `${all([...already.values()])} ${already.size === 1 ? 'is' : 'are'} already in the class.`, twice.size && `${all([...twice.values()])} ${twice.size === 1 ? 'is' : 'are'} in your list twice.`].filter(Boolean).join(' ');
  const more = names.every((n) => n.trim().includes(' ')) ? 'a middle name' : 'the first letter of the surname';
  return `${where} If ${one ? 'it’s' : 'they’re'} the same ${one ? 'person' : 'people'}, take ${one ? 'the name' : 'those names'} out of your list. If not, add something to tell them apart, such as ${more}.`;
}
