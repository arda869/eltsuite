import { useEffect, useState } from 'react';
import { collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { plainOf, type CardValue } from '../flash/text';
import { newId } from './tasks';
import { openPicture } from './picturePrepare';

// A flashcard set: the teacher decides what each card holds (word, meaning, example, IPA,
// a picture, a recording, a translation…) and which fields go on the front and back. The cards
// are kept as plain rows, so games can use the same set later.

export type FieldType = 'text' | 'rich' | 'ipa' | 'image' | 'audio' | 'tag';
export type Field = { id: string; name: string; type: FieldType };
export type FlashStyle = 'classic' | 'index' | 'bold' | 'slate' | 'polaroid' | 'minimal' | 'pastel' | 'kraft' | 'night';
export type FlashLook = { style: FlashStyle; font: 'serif' | 'sans' | 'rounded'; size: 's' | 'm' | 'l'; pic: 'top' | 'full' | 'side'; align: 'center' | 'left' };
// answers: 'whole' means a typed answer is the whole text on the card, and other ways of writing it
// are listed by the teacher (Card.alts). Sets made before that keep splitting answers on “/”, “;”,
// “,” and “ or ” until the teacher checks them (scoring.ts).
// roles: what each card asks for, when the teacher chooses (src/flash/sides.ts works out the rest):
// the expression learners write, its short meaning and the example sentence (null: none).
export type FlashRoles = { target?: string; meaning?: string; example?: string | null };
export type FlashConfig = { fields: Field[]; front: string[]; back: string[]; look: FlashLook; answers?: 'whole'; roles?: FlashRoles; /** How many cards it has and its first word, for lists of files (briefOf). */ brief?: FlashBrief };
export type FlashBrief = { n: number; first: string };
export type { CardValue };
// The words of the example that learners fill in: “put off” in “We had to put off the trip”. at is
// where they start in the sentence, so the right ones are hidden when the words come twice.
export type CardGap = { field: string; text: string; at?: number };
// alts: other answers the teacher accepts, for each field (“color” beside “colour”).
// credit: who made the card's picture and its licence, when it came from Wikimedia Commons.
export type Card = { id: string; order: number; f: Record<string, CardValue>; alts?: Record<string, string[]>; gap?: CardGap; credit?: string };

export const FIELD_TYPES: { k: FieldType; label: string; about: string }[] = [
  { k: 'text', label: 'Text', about: 'A word, a meaning, a translation' },
  { k: 'rich', label: 'Rich text', about: 'Bold, colour, word stress, IPA and the other pronunciation marks' },
  { k: 'ipa', label: 'Phonemic script', about: 'IPA, with the symbol keyboard' },
  { k: 'image', label: 'Picture', about: 'Uploaded or from a web address' },
  { k: 'audio', label: 'Recording', about: 'Recorded here or uploaded' },
  { k: 'tag', label: 'Tag', about: 'Group the cards, for example “Unit 3” or “verbs”. Use commas for more than one' },
];

export const STYLES: { k: FlashStyle; label: string }[] = [
  { k: 'classic', label: 'Classic' },
  { k: 'index', label: 'Index card' },
  { k: 'bold', label: 'Bold colour' },
  { k: 'slate', label: 'Slate' },
  { k: 'polaroid', label: 'Photo' },
  { k: 'minimal', label: 'Minimal' },
  { k: 'pastel', label: 'Soft gradient' },
  { k: 'kraft', label: 'Kraft paper' },
  { k: 'night', label: 'Night' },
];

// New sets start simple: a front and a back. Columns can be added in the table.
export const DEFAULT_CONFIG: FlashConfig = {
  fields: [
    { id: 'word', name: 'Front', type: 'text' },
    { id: 'meaning', name: 'Back', type: 'text' },
  ],
  front: ['word'],
  back: ['meaning'],
  look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' },
};
// Sets made before that, which never changed their fields, keep the fields they had.
export const LEGACY_CONFIG: FlashConfig = {
  fields: [
    { id: 'word', name: 'Word', type: 'text' },
    { id: 'pic', name: 'Picture', type: 'image' },
    { id: 'ipa', name: 'Pronunciation', type: 'ipa' },
    { id: 'meaning', name: 'Meaning', type: 'text' },
    { id: 'example', name: 'Example', type: 'rich' },
    { id: 'audio', name: 'Recording', type: 'audio' },
  ],
  front: ['word', 'pic'],
  back: ['ipa', 'meaning', 'example', 'audio'],
  look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' },
};
export const configOf = (c?: Partial<FlashConfig> | null, legacy = false): FlashConfig => {
  const base = legacy && !c?.fields ? LEGACY_CONFIG : DEFAULT_CONFIG;
  return { ...base, ...(c ?? {}), look: { ...base.look, ...(c?.look ?? {}) } };
};

const cardsCol = (setId: string) => collection(db, 'sharedDocs', setId, 'cards');

export function useCards(setId?: string) {
  const [cards, setCards] = useState<Card[] | null>(null);
  useEffect(() => {
    if (!setId) return;
    return onSnapshot(
      query(cardsCol(setId), orderBy('order')),
      (s) => setCards(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Card, 'id'>) }))),
      () => setCards([]),
    );
  }, [setId]);
  return cards;
}

export const saveConfig = (setId: string, flash: FlashConfig) => updateDoc(doc(db, 'sharedDocs', setId), { flash });
export const setCell = (setId: string, cardId: string, field: string, v: CardValue) => updateDoc(doc(cardsCol(setId), cardId), { [`f.${field}`]: v });
// A card put back as it was: after Undo, or a copy of one.
export const putCard = (setId: string, { id, ...card }: Card) => setDoc(doc(cardsCol(setId), id), Object.fromEntries(Object.entries(card).filter(([, v]) => v !== undefined)));
export const removeCard = (setId: string, cardId: string) => deleteDoc(doc(cardsCol(setId), cardId));
export const setGap = (setId: string, cardId: string, gap: CardGap | null) => updateDoc(doc(cardsCol(setId), cardId), { gap: gap ?? deleteField() });
export const setAlts = (setId: string, cardId: string, field: string, alts: string[]) => updateDoc(doc(cardsCol(setId), cardId), { [`alts.${field}`]: alts });
// The teacher's check of a set made before answers were taken whole (src/flash/scoring.ts): where
// any part of an answer is right, its parts become other answers; then the set takes answers whole.
// The set changes rule last, so a check cut short leaves it as it was.
export async function checkAnswers(setId: string, anyPart: { card: string; field: string; alts: string[] }[]) {
  for (let i = 0; i < anyPart.length; i += 400) {
    const b = writeBatch(db);
    anyPart.slice(i, i + 400).forEach((a) => b.update(doc(cardsCol(setId), a.card), { [`alts.${a.field}`]: a.alts }));
    await b.commit();
  }
  await updateDoc(doc(db, 'sharedDocs', setId), { 'flash.answers': 'whole' });
}
export async function addRows(setId: string, start: number, rows: Record<string, CardValue>[]) {
  return addCards(setId, start, rows.map((f) => ({ f })));
}
// Cards with their gap, as made from a lesson or drafted by AI and checked by the teacher.
export async function addCards(setId: string, start: number, rows: { id?: string; f: Record<string, CardValue>; gap?: CardGap; alts?: Record<string, string[]>; credit?: string }[]) {
  for (let i = 0; i < rows.length; i += 400) {
    const b = writeBatch(db);
    rows.slice(i, i + 400).forEach(({ id, f, gap, alts, credit }, k) => b.set(doc(cardsCol(setId), id ?? newId()), { order: start + i + k, f, ...(gap ? { gap } : {}), ...(alts ? { alts } : {}), ...(credit ? { credit } : {}) }));
    await b.commit();
  }
}
// Suggestions the teacher accepted for cards they already have: the fields that change, a gap for a
// new example and the picture's credit, each card in one write.
export async function patchCards(setId: string, patches: { id: string; f?: Record<string, CardValue>; gap?: CardGap; credit?: string }[]) {
  for (let i = 0; i < patches.length; i += 400) {
    const b = writeBatch(db);
    patches.slice(i, i + 400).forEach(({ id, f, gap, credit }) => b.update(doc(cardsCol(setId), id), {
      ...Object.fromEntries(Object.entries(f ?? {}).map(([k, v]) => [`f.${k}`, v])),
      ...(gap ? { gap } : {}),
      ...(credit !== undefined ? { credit: credit || deleteField() } : {}),
    }));
    await b.commit();
  }
}
export async function reorder(setId: string, ids: string[]) {
  const b = writeBatch(db);
  ids.forEach((id, i) => b.update(doc(cardsCol(setId), id), { order: i }));
  await b.commit();
}

// A picture made small enough to keep with the card.
export async function imageToData(f: Blob, max = 720): Promise<string> {
  const bmp = await openPicture(f);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// Plain text of a value, for the table, search and games.
// The words of a value (text.ts), for the table, search and games.
export { plainOf };
// A tag column holds one or more tags, with commas between them.
export const tagsOf = (v: CardValue) => plainOf(v).split(',').map((t) => t.trim()).filter(Boolean);
/** What a list of files says about a set, saved on the file itself so no list has to read its cards. */
export const briefOf = (cfg: Pick<FlashConfig, 'fields' | 'front'>, cards: Pick<Card, 'f'>[]): FlashBrief => {
  const texts = [...cfg.front, ...cfg.fields.map((f) => f.id)].filter((id) => cfg.fields.some((f) => f.id === id && (f.type === 'text' || f.type === 'rich')));
  const word = (c: Pick<Card, 'f'>) => texts.map((id) => plainOf(c.f[id] ?? null).trim()).find(Boolean) ?? '';
  return { n: cards.length, first: (cards.map(word).find(Boolean) ?? '').slice(0, 60) };
};
/** “8 cards”, as Minigames says “6 words”; nothing for a set last changed before its file said. */
export const cardsIn = (d?: { flash?: Partial<FlashConfig> }) => { const b = d?.flash?.brief; return !b ? '' : b.n ? `${b.n} ${b.n === 1 ? 'card' : 'cards'}` : 'No cards yet'; };
/** A set's first word, for its picture in lists of files. */
export const firstIn = (d?: { flash?: Partial<FlashConfig> }) => d?.flash?.brief?.first || undefined;
export const sizeOfCards = (cards: Card[]) => cards.reduce((s, c) => s + JSON.stringify(c.f).length, 0);
