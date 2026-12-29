/** What is left of a suggestion once more has been typed: '' when all of it has, null when something else was. */
export function rest(offer: string, before: string, now: string): string | null {
  const more = now.startsWith(before) ? now.slice(before.length) : null;
  return more !== null && offer.startsWith(more) ? offer.slice(more.length) : null;
}
/** Cut to so many words, for a line with little room. */
export const fewer = (offer: string, words: number) => (words < 1 ? '' : new RegExp(`^\\s*\\S+(?:\\s+\\S+){0,${words - 1}}`).exec(offer)?.[0] ?? '');
