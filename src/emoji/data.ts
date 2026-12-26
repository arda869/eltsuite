import { TEACHING } from '../../functions/emoji/teaching.js';
import list from './list.json';

// The list itself, its short names and its search. Loaded only when someone opens the picker or types a colon: ask for
// it with emojiBook() in book.ts.
export type Emoji = { char: string; name: string; short: string[]; words: string[]; tones: boolean; version: number; group: number; n: number; staff?: boolean };
export type Book = { all: Emoji[]; groups: string[]; short: Map<string, Emoji>; char: Map<string, Emoji> };
type List = { groups: { name: string; of: string[] }[] };
export const LIST: List = list;
export const rowsOf = (l: List): Emoji[] => l.groups.flatMap((g, group) => g.of.map((line) => {
  const [char, name, short = '', words = '', tones = '', version = ''] = line.split('|');
  return { char, name: name[0].toUpperCase() + name.slice(1), short: short ? short.split(' ') : [], words: words ? words.split(',') : [], tones: !!tones, version: Number(version) || 0, group, n: 0 };
})).map((e, n) => ({ ...e, n }));
export function bookOf(l: List): Book {
  // Our own come first. No device has them, so each is offered only with its picture (a version past Unicode's).
  const own = TEACHING.map((e, n): Emoji => ({ char: e.char, name: e.name, short: e.short, words: e.words, tones: false, version: 99, group: 0, n: n - TEACHING.length, staff: e.staff }));
  const all = [...own, ...rowsOf(l).map((e) => ({ ...e, group: e.group + 1 }))], short = new Map<string, Emoji>(), char = new Map<string, Emoji>();
  for (const e of all) { char.set(e.char, e); for (const s of e.short) if (!short.has(s)) short.set(s, e); }
  return { all, groups: ['Teaching', ...l.groups.map((g) => g.name)], short, char };
}
export const byName = (b: Book, name: string) => b.short.get(name.toLowerCase());

// What people use most comes first among equals; the rest are in the official order.
const OFTEN = [...'👏👍😀😃😄😊🙂😂🤣😉😍🥰😎🤔😮😢😭🙁😅🙏👋🎉🔥⭐🌟💯✅❌❓❗💡📝📚📖🎯🏆👀💪🤝🎧💬👂🎓🏫⏰'], often = new Map([...OFTEN, '❤️', '✏️', '✔️', '🗣️', '🧑‍🏫'].map((c, i) => [c, i]));
const key = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tight = (s: string) => key(s).replace(/[^\p{L}\p{N}+-]/gu, '').replace(/(?!^)-/g, '');
/** Best first: a short name typed in full, one that starts so, the words of its name, then the other words for it. */
export function searchEmoji(b: Book, query: string, most = 200): Emoji[] {
  const q = tight(query), parts = key(query).split(/[^\p{L}\p{N}+-]+/u).filter(Boolean);
  if (!q) return [];
  const exact = byName(b, query.trim()), score = (e: Emoji): number => {
    if (e === exact) return 0;
    if (e.words.some((w) => tight(w) === q) || tight(e.name) === q) return 1;
    if (e.short.some((s) => tight(s) === q)) return 1;
    const name = key(e.name).split(/[^\p{L}\p{N}]+/u);
    if (name.includes(q)) return 1.5;
    if (e.short.some((s) => tight(s).startsWith(q))) return 2;
    if (parts.every((p) => name.some((w) => w.startsWith(p)))) return 3;
    if (e.words.some((w) => tight(w).startsWith(q))) return 4;
    const words = [...name, ...e.words.flatMap((w) => key(w).split(/[^\p{L}\p{N}]+/u))];
    if (parts.every((p) => words.some((w) => w.startsWith(p)))) return 5;
    return q.length > 2 && (tight(e.name).includes(q) || e.short.some((s) => tight(s).includes(q))) ? 6 : -1;
  };
  return b.all.map((e) => [e, score(e)] as const).filter(([, s]) => s >= 0)
    .sort((x, y) => x[1] - y[1] || (often.get(x[0].char) ?? 999) - (often.get(y[0].char) ?? 999) || x[0].n - y[0].n).slice(0, most).map(([e]) => e);
}
