import { collection, doc, getDoc, getDocs, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { configOf, type Card, type FlashConfig } from '../lib/flash';
import type { Mode } from './Modes';
import { cleanDone, GOAL_MAX, type DoneRule } from './classReport';

// A flashcard set brought into a lesson or a class. The cards are copied in, so learners in the
// class can study them without the set being shared with them. The teacher can copy the set again
// to bring in later changes. How the cards are used (the ways to study, and whether the whole class,
// pairs or groups, or each learner on their own) is the teacher's choice.

export type DeckWho = 'class' | 'groups' | 'individual';
export type Deck = { setId: string; title: string; cfg: FlashConfig; cards: Card[]; copiedAt: number; trimmed?: boolean };
// What counts as done for a set given to a class, and the one sentence that says what it is for.
// race marks cards put in a lesson for a Flashcards race in Teach live (any cards in a live lesson
// can be raced; this only says so up front).
export type DeckUse = { ways: Mode[]; who: DeckWho; ask: 'back' | 'front'; done?: DoneRule; goal?: string; race?: boolean };
export { DEFAULT_DONE, GOAL_MAX, type DoneRule } from './classReport';

// The words match the communicative activities' “Play with” choice: the same thing, the same words.
export const WHO: { k: DeckWho; label: string; about: string }[] = [
  { k: 'class', label: 'Whole class', about: 'You show the cards on the board and the class answers together.' },
  { k: 'groups', label: 'Pairs or groups', about: 'One device for each pair or group. Learners take turns to ask and answer. Their practice stays on that device, so it isn’t in any learner’s progress.' },
  { k: 'individual', label: 'Individual learners', about: 'Each learner studies on their own device. You see how each one is doing.' },
];

export const WAYS: { k: Mode; label: string; about: string }[] = [
  { k: 'flashcards', label: 'I know it or still learning', about: 'Turn each card over and sort it.' },
  { k: 'learn', label: 'Choose the meaning, then write it', about: 'Short rounds: a choice first, then written.' },
  { k: 'write', label: 'See the meaning, write the word', about: 'Wrong answers come back until each is right.' },
  { k: 'match', label: 'Match the meanings', about: 'Match the pairs against the clock.' },
  { k: 'test', label: 'A short test', about: 'Choice, true or false and written questions.' },
  { k: 'spell', label: 'Listen and write', about: 'Hear the word and write it.' },
  { k: 'review', label: 'Review what’s due', about: 'Each learner’s cards come back on their own days, just before they’d forget them.' },
];
// Review follows each learner's own days, so it is only for individual learners.
export const forWho = (k: Mode, who: DeckWho) => k !== 'review' || who === 'individual';

// Review is never turned on for the teacher: cards set up before it was offered keep their ways.
export const DEFAULT_USE: DeckUse = { ways: ['flashcards', 'match'], who: 'individual', ask: 'back' };
export const useOf = (u?: Partial<DeckUse> | null): DeckUse => {
  const who = u?.who ?? DEFAULT_USE.who;
  const ways = (u?.ways ?? DEFAULT_USE.ways).filter((w) => WAYS.some((x) => x.k === w) && forWho(w, who));
  const kept = ways.length ? ways : DEFAULT_USE.ways;
  const goal = typeof u?.goal === 'string' ? u.goal.trim().slice(0, GOAL_MAX) : '';
  const { done: _d, goal: _g, ...rest } = u ?? {};
  // A Test score can only be what counts as done while Test is one of the ways.
  return { ...DEFAULT_USE, ...rest, ways: kept, done: cleanDone(u?.done, kept.includes('test')), ...(goal ? { goal } : {}) };
};
export const wayLabel = (m: Mode) => WAYS.find((w) => w.k === m)?.label ?? m;
export const whoLabel = (w: DeckWho) => WHO.find((x) => x.k === w)?.label ?? w;

// A copy stays well inside one Firestore document: pictures and recordings kept in the set as
// data are left out of a large set (web addresses always stay).
const MAX_BYTES = 600_000;
function trim(cards: Card[]): { cards: Card[]; trimmed: boolean } {
  if (JSON.stringify(cards).length <= MAX_BYTES) return { cards, trimmed: false };
  const out = cards.map((c) => ({ ...c, f: Object.fromEntries(Object.entries(c.f).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('data:') ? null : v])) }));
  return { cards: out, trimmed: true };
}

// A whole set as it is now: its name, its card design (older sets keep the fields they had) and every card.
export async function readSet(setId: string): Promise<{ title: string; cfg: FlashConfig; cards: Card[] }> {
  const d = await getDoc(doc(db, 'sharedDocs', setId));
  if (!d.exists()) throw new Error('missing');
  const data = d.data() as { title?: string; flash?: Partial<FlashConfig> };
  const s = await getDocs(query(collection(db, 'sharedDocs', setId, 'cards'), orderBy('order')));
  const all = s.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<Card, 'id'>) }));
  const legacy = all.some((c) => ['pic', 'ipa', 'example', 'audio'].some((k) => c.f[k] !== undefined && c.f[k] !== null && c.f[k] !== ''));
  return { title: data.title || 'Flashcards', cfg: configOf(data.flash, legacy && !data.flash), cards: all.map(({ id, order, f, alts, gap, credit }) => ({ id, order, f, ...(alts ? { alts } : {}), ...(gap ? { gap } : {}), ...(credit ? { credit } : {}) })) };
}

export async function takeDeck(setId: string): Promise<Deck> {
  const set = await readSet(setId);
  const { cards, trimmed } = trim(set.cards);
  return { setId, title: set.title, cfg: set.cfg, cards, copiedAt: Date.now(), ...(trimmed ? { trimmed } : {}) };
}

export type SetChoice = { id: string; title: string; updatedAt: number };
// The flashcard sets this teacher owns or has been given, newest first.
export async function mySets(): Promise<SetChoice[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const col = collection(db, 'sharedDocs');
  const [own, shared] = await Promise.all([
    getDocs(query(col, where('owner', '==', uid), where('kind', '==', 'flash'))),
    getDocs(query(col, where('memberIds', 'array-contains', uid), where('kind', '==', 'flash'))).catch(() => null),
  ]);
  const seen = new Map<string, SetChoice>();
  for (const s of [own, shared]) s?.docs.forEach((x) => {
    const v = x.data() as { title?: string; updatedAt?: number | { toMillis?: () => number }; deletedAt?: number };
    if (v.deletedAt) return;
    const at = typeof v.updatedAt === 'number' ? v.updatedAt : v.updatedAt?.toMillis?.() ?? 0;
    seen.set(x.id, { id: x.id, title: v.title || 'Untitled flashcards', updatedAt: at });
  });
  return [...seen.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

// Where a learner's progress on a deck in a class is kept: classes/{class}/deckProgress/{key}_{uid}.
// The key is "i_<item>" for a flashcard item in Classes and "n_<element>" for one inside a lesson.
export const deckDocId = (key: string, uid: string) => `${key}_${uid}`;
