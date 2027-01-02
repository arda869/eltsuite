import { GAP, rolesOf, gappedExample } from '../flash/sides';
import { isDoc, plainOf } from '../flash/text';
import type { Card, FlashConfig } from '../lib/flash';
import { columnOf } from './change';
import { withPicture } from './dress';
import { lineMost, miniName, type MiniItem, type MiniKind } from './model';

// Flashcards as the lines of a game. Each card gives what this game asks for: its word with a clue, a question, a sentence, its
// group. A card that doesn't have that is left out and named, with the reason; nothing is shortened. No app or database here,
// so test/minigame-from-cards.test.mjs can check it.

/** A card that isn't in the game, and why: for one (“has no meaning”) and for several (“have no meaning”). */
export type Out = { name: string; why: [one: string, more: string] };
export type FromCards = { items: MiniItem[]; out: Out[] };
/** Odd one out is made of sets of things, which no flashcard holds. */
export const takesCards = (game: MiniKind) => columnOf(game) !== 'set';
export const noCards = (game: MiniKind) => `${miniName(game)} needs sets of three things or more, so it can’t use flashcards. Choose another game to use them.`;

/** The strong syllable marked on the word, as Stress drums writes it: “pho-TO-gra-pher”. */
function beatsIn(v: unknown): string {
  const find = (n: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }): string => {
    if (n.type === 'stress') { const all = (n.attrs?.syllables as string[] | undefined) ?? [], on = Number(n.attrs?.stressed ?? 0); return all.map((s, i) => (i === on ? s.toUpperCase() : s.toLowerCase())).join('-'); }
    for (const x of n.content ?? []) { const got = find(x as typeof n); if (got) return got; }
    return '';
  };
  return v && typeof v === 'object' ? find(v as Parameters<typeof find>[0]) : '';
}

export function fromCards({ cfg, cards }: { cfg: FlashConfig; cards: Card[] }, game: MiniKind): FromCards {
  const r = rolesOf(cfg), col = columnOf(game), most = lineMost(game), tag = cfg.fields.find((f) => f.type === 'tag'), pic = cfg.fields.find((f) => f.type === 'image');
  const items: MiniItem[] = [], out: Out[] = [];
  cards.forEach((card, n) => {
    const text = (id?: string) => (id ? plainOf(card.f[id], { ipa: false }).replace(/\s+/g, ' ').trim() : '');
    const word = text(r.target), meaning = text(r.meaning), example = text(r.example), src = pic && typeof card.f[pic.id] === 'string' ? (card.f[pic.id] as string) : '';
    const name = word || meaning || `Card ${n + 1}`, no = (one: string, more = one.replace(/^has /, 'have ').replace(/^is /, 'are ')) => void out.push({ name, why: [one, more] });
    if (!word && !meaning && !example && !src) return; // an empty card
    const picture = (it: MiniItem, side: 'w' | 'c', alt = '') => (src ? withPicture(it, side, 0, src, { ...(alt ? { alt } : {}), ...(card.credit ? { credit: card.credit } : {}) }) : it);
    const add = (it: MiniItem) => {
      if (it.w.length > most.w) return no(`is longer than ${most.w} letters`);
      if (it.c.length > most.c) return no(`has a text longer than ${most.c} letters`, `have a text longer than ${most.c} letters`);
      items.push(it);
    };
    if (col === 'order' || col === 'mend') return example ? add(col === 'order' ? picture({ w: example, c: meaning }, 'c') : { w: example, c: '' }) : no('has no example sentence');
    if (!word) return no('has no word');
    if (col === 'topic' || col === 'thing') return add(picture({ w: word, c: '' }, 'w', word));
    if (col === 'group') { const group = tag ? text(tag.id).split(',')[0].trim() : ''; return group ? add(picture({ w: word, c: group }, 'w')) : no('has no tag to say its group'); }
    if (col === 'alike') return add({ w: word, c: '' }); // the words that sound alike are the teacher's to write
    if (col === 'beats') return add({ w: word, c: r.target && isDoc(card.f[r.target]) ? beatsIn(card.f[r.target]) : '' });
    // A question asks with the sentence when there is one; a clue is the meaning. Either does for the other, and a picture for both.
    const gap = gappedExample(cfg, card).replace(GAP, '…'), all = (col === 'clue' ? [meaning, gap] : [gap, meaning]).filter(Boolean), room = col === 'prompt' ? most.w : most.c, clue = all.find((x) => x.length <= room) ?? '';
    if (!clue && !src) return all.length ? no(`has a clue longer than ${room} letters`, `have clues longer than ${room} letters`) : no('has no meaning, example or picture');
    add(col === 'prompt' ? picture({ w: clue || 'What is it?', c: word }, 'w') : picture({ w: word, c: clue }, 'c'));
  });
  return { items, out };
}

/** The cards that aren't in the game, one line for each reason: “delay” and “map” have no meaning. */
export function outSays(out: Out[]): string[] {
  const by = new Map<string, Out[]>(); for (const x of out) by.set(x.why[0], [...(by.get(x.why[0]) ?? []), x]);
  return [...by.values()].map((l) => {
    const short = (s: string) => `“${s.length > 42 ? s.slice(0, 40).trimEnd() + '…' : s}”`, names = l.slice(0, 4).map((x) => short(x.name)), more = l.length - names.length, all = more ? [...names, `${more} more`] : names;
    return `${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]} ${l[0].why[l.length > 1 ? 1 : 0]}.`;
  });
}
