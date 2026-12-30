import type { SpeakingTurn } from '../types';

// What has been said, in order, while it is being said. No app here, so it can be tested alone.

/** One turn. `open`: still being said, or its words are still on the way. */
export type Said = { id: string; role: SpeakingTurn['role']; text: string; at: number; open: boolean };

/** How long a word takes to say, in seconds: the words come with the voice, though the service sends them ahead of it. */
export const wordTime = (word: string, before = '') => 0.1 + word.length * 0.052 + (/[.,?!…]$/.test(before) ? 0.16 : 0);
/** The words of a sentence that were heard after so many seconds of voice. */
export function heard(text: string, seconds: number) {
  const words = text.split(/\s+/).filter(Boolean); let t = 0, n = 0;
  while (n < words.length && (t += wordTime(words[n], words[n - 1])) <= seconds) n++;
  return n >= words.length ? text.trim() : n ? words.slice(0, n).join(' ').replace(/[,;:]$/, '') + '…' : '';
}
/** What is saved: whole turns with words in them, as long as the server takes. */
export const turnsOf = (all: Said[]): SpeakingTurn[] => all.filter((s) => !s.open && s.text.trim()).slice(0, 100).map(({ role, text, at }) => ({ role, text: text.trim().slice(0, 2000), at }));
