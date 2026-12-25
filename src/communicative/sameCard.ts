// Cards that say the same are the same card. “on” in depend – on and “on” in rely – on look alike to a learner, so
// every game compares what a card shows, never which row of the teacher's list it came from.
import { plainText, type ActivityConfig, type ActivityItem } from './model';

export type CardSide = 'a' | 'b';
/** Words as they are compared: capitals, extra spaces and straight or curly quotes make no difference. */
export const wordsKey = (v: string) => v.trim().toLocaleLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
/** What a card shows: its words, or its picture when it has none. An empty card is only ever itself. */
export function cardFace(item: ActivityItem | undefined, side: CardSide = 'a'): string {
  if (!item) return '';
  const words = side === 'a' ? item.title.trim() || plainText(item.content) : item.match ?? '', picture = side === 'a' ? item.picture : item.matchPicture;
  return wordsKey(words) || (picture?.src ? `picture:${picture.src}` : `${item.id}:${side}`);
}
/** Two cards, by what they show, are the two halves of one of the teacher's pairs. */
export const facesPair = (items: readonly ActivityItem[], x: string, y: string) => items.some(item => { const a = cardFace(item, 'a'), b = cardFace(item, 'b'); return (a === x && b === y) || (a === y && b === x); });
/** The same cards in the same places, by what they show. */
export const sameOrder = (items: readonly ActivityItem[], order: readonly string[]) => order.length === items.length && order.every((id, n) => cardFace(items.find(item => item.id === id)) === cardFace(items[n]));
/** The called words, with every other card that has the same words. */
export function calledCards(c: ActivityConfig, called: readonly string[]): string[] {
  const faces = new Set(c.items.filter(item => called.includes(item.id)).map(item => cardFace(item)));
  return [...new Set([...called, ...c.items.filter(item => faces.has(cardFace(item))).map(item => item.id)])];
}

/** One tile can lie to the left of another: the halves that touch are a pair. */
export function tilesJoin(items: readonly ActivityItem[], left: string, right: string): boolean {
  const n = items.findIndex(item => item.id === left), next = items.find(item => item.id === right);
  return n >= 0 && !!next && facesPair(items, cardFace(items[(n + 1) % items.length]), cardFace(next, 'b'));
}
/**
 * With a word used twice, the line can come round to its own start before every tile is on it. The line is then a
 * ring, so it is opened at the place where a waiting tile fits. `rest`: the tiles still to place. null: none can.
 */
export function openLine(items: readonly ActivityItem[], line: readonly string[], rest: readonly string[]): string[] | null {
  if (!line.length || !rest.length || rest.some(id => tilesJoin(items, line[line.length - 1], id) || tilesJoin(items, id, line[0]))) return [...line];
  if (!tilesJoin(items, line[line.length - 1], line[0])) return null;
  const at = line.findIndex((id, n) => rest.some(tile => tilesJoin(items, id, tile) || tilesJoin(items, tile, line[(n + 1) % line.length])));
  return at < 0 ? null : [...line.slice(at + 1), ...line.slice(0, at + 1)];
}

/** Pelmanism: who has a card that is out of play. Games begun before `taken` kept only the pair each person won. */
export const cardWonBy = (s: { taken?: Record<string, string>; won: Record<string, string>; deckMap?: Record<string, { itemId: string }> }, id: string): string | undefined => s.taken ? s.taken[id] : s.won[s.deckMap?.[id]?.itemId ?? id.slice(0, -2)];

/** Guess my answers: which guesses are right. Two answers in the same words can be told apart by nobody, so either prompt is right for them, once each. */
export function rightGuesses(answers: Record<string, string> | undefined, guesses: Record<string, string> | undefined): Set<string> {
  const right = new Set<string>(), used = new Set<string>(), ids = Object.keys(guesses ?? {}).filter(id => guesses![id]);
  for (const id of ids) if (guesses![id] === id) { right.add(id); used.add(id); }
  for (const id of ids) { const g = guesses![id], mine = wordsKey(answers?.[id] ?? ''); if (!right.has(id) && !used.has(g) && mine && mine === wordsKey(answers?.[g] ?? '')) { right.add(id); used.add(g); } }
  return right;
}
