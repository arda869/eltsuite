// Tagging by name in plain text (discussions, boards and comments): two people can have the same name, so who was picked
// from the list is remembered, by the words that were written for them, while those words are in the box. Once a text is
// sent, who was picked in it stays with that text. A name typed by hand, or in a text from before this, still means
// everyone who has it.
type Picks = Record<string, string[]>;
const KEPT = 'tagPicks';
const read = (): Picks => { try { return JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') as Picks; } catch { return {}; } };
const write = (p: Picks) => { try { sessionStorage.setItem(KEPT, JSON.stringify(p)); } catch { /* it is only a help */ } };
const has = (text: string, tag: string) => text.toLowerCase().includes('@' + tag);
const sent = new Map<string, Picks>(); // the last texts sent: some are told about only once they are saved
const nameOf = (text: string) => text.trim().slice(0, 400);

/** `tag`: the words after the @. */
export function picked(tag: string, id: string) {
  const all = read(), k = tag.toLowerCase();
  write({ ...all, [k]: [...new Set([...(all[k] ?? []), id])] });
}
/** Of the people these words could mean in this text, the ones who were picked. Nobody was: all of them. */
export function whoPicked<T>(text: string, tag: string, found: T[], idOf: (p: T) => string): T[] {
  if (found.length < 2) return found;
  const ids = (sent.get(nameOf(text)) ?? read())[tag.toLowerCase()], only = ids ? found.filter((p) => ids.includes(idOf(p))) : [];
  return only.length ? only : found;
}
/** The same for whole names anywhere in a text: everyone it names. */
export function namedWhole<T extends { name: string }>(text: string, people: T[], idOf: (p: T) => string): T[] {
  const found = people.filter((p) => p.name && has(text, p.name.toLowerCase())), same = (a: T, b: T) => a.name.toLowerCase() === b.name.toLowerCase();
  return found.filter((p) => whoPicked(text, p.name, found.filter((x) => same(x, p)), idOf).includes(p));
}
/** The text was sent: who was picked goes with it, and the next one starts with nobody picked. */
export function picksSent(text: string) {
  const all = Object.entries(read());
  sent.delete(nameOf(text));
  sent.set(nameOf(text), Object.fromEntries(all.filter(([k]) => has(text, k))));
  if (sent.size > 30) sent.delete(sent.keys().next().value!);
  write(Object.fromEntries(all.filter(([k]) => !has(text, k))));
}
/** A name that was taken out of the box is nobody's any more. */
export function picksLeft(before: string, now: string) {
  const all = Object.entries(read()), stay = all.filter(([k]) => !has(before, k) || has(now, k));
  if (stay.length < all.length) write(Object.fromEntries(stay));
}

/** What tells two people with the same name apart in a list to pick from; '' for everyone else. In a class it is their place
 *  in the class list, and with `mixed` people, who are in no such list, which of them it is. */
export function apart<T extends { name: string }>(p: T, list: T[], mixed = false): string {
  const low = (s: string) => s.trim().toLowerCase(), twins = list.filter((x) => low(x.name) === low(p.name));
  return twins.length < 2 || !twins.includes(p) ? '' : mixed ? `${twins.indexOf(p) + 1} of ${twins.length} with this name` : `Number ${list.indexOf(p) + 1} in the class list`;
}
