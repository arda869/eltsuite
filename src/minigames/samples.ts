import { ask } from '../lib/ask';
import { newMini, type MiniGame, type MiniItem, type MiniKind } from './model';

// A new minigame opens with sample words, so it can be played at once. The game remembers which lines they were
// (`sample`), until the teacher writes over them, clears them or says they are the ones to use.

const lineOf = (i: MiniItem) => `${i.w}\n${i.c}`;
export const withSamples = (game: MiniKind, name: string, items: MiniItem[], settings?: Partial<MiniGame['settings']>): MiniGame => {
  const g = newMini(game);
  return { ...g, items: items.map((i) => ({ ...i })), settings: { ...g.settings, ...settings }, sample: { name, lines: items.map(lineOf) } };
};
export const isSample = (g: Pick<MiniGame, 'sample'>, i: MiniItem) => !!g.sample?.lines.includes(lineOf(i));
export const samplesLeft = (g: Pick<MiniGame, 'sample' | 'items'>) => (g.sample ? g.items.filter((i) => isSample(g, i)).length : 0);
/** Only what the teacher wrote, or empty lines to begin with. */
export const cleared = (g: MiniGame): MiniGame => {
  const { sample, ...rest } = g, own = g.items.filter((i) => !isSample({ sample }, i) && (i.w.trim() || i.c.trim()));
  return { ...rest, items: own.length ? own : newMini(g.game).items };
};
export const theirs = ({ sample: _, ...g }: MiniGame): MiniGame => g;
/** The name a game got from its samples, also with a number after it. */
export const namedBySamples = (g: MiniGame, title: string) => !!g.sample && title.replace(/ \(\d+\)$/, '') === g.sample.name;
/** Sample words go to nobody unless the teacher says so. */
export async function sureOfSamples(g: Pick<MiniGame, 'sample' | 'items'>, ok: string) {
  const left = samplesLeft(g), one = left === 1;
  return !left || ask(left === g.items.length ? 'This game still has the sample words it came with. Use it with them?' : `${one ? 'One line of this game is still a sample' : `${left} lines of this game are still samples`}. Use it with ${one ? 'it' : 'them'}?`, { ok, cancel: 'Change the words' });
}
/** A sample's word, still or nearly: one letter put right, or an ending added. */
const near = (w: string, sample: string) => w.startsWith(sample.slice(0, 3));
/** A sample word typed over or deleted loses the sample's clue: it was the clue of another word. */
export const typedOver = (g: MiniGame, was: MiniItem, next: MiniItem): MiniItem => {
  const word = next.c === was.c && next.c ? g.sample?.lines.find((l) => l.endsWith('\n' + was.c))?.split('\n')[0] : undefined;
  return word && near(was.w, word) && !near(next.w, word) ? { ...next, c: '' } : next;
};
