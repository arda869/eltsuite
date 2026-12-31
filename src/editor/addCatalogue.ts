import { TIMER_KIND } from '../communicative/interactionRules';
import { PLAY_WAY_NAME, waysOfActivity, waysOfAll, waysOfMini, type WhoPlays } from '../lib/playWays';
import { MINI_GAMES } from '../minigames/model';
import { CARD_DATA, EVERYDAY_DATA, GOTO_DATA, GROUP_DATA } from './addCatalogue.data';

// The one catalogue of everything the Add window can add (SOW-016): the groups in the rail, the
// cards in each group, the kinds of a card, their names, one line each, the words teachers search
// with, who takes part, and the Screen and Paper words. The Add window, the "/" menu, the right-click
// menus, Collab's Insert menu and the blank-lesson start all read it, so a thing has one
// name and one place wherever you meet it. Element keys never change: a card only gathers the keys
// of the commands that exist (TaskEditor's COMMANDS, Collab's docCommands).

export type AddGroupId = 'questions' | 'texts' | 'reading' | 'speaking' | 'feedback' | 'communicative' | 'games' | 'minigames' | 'words' | 'pictures' | 'boxes' | 'teacher';
export type PaperWord = '' | 'Screen only' | 'Paper only' | 'Paper: QR code' | 'Paper: cut-out cards' | 'Paper: a note';
/** Who takes part, for a card that isn’t an activity (AI conversation). An activity’s come from its own rules: leave it empty. */
export type Who = '' | 'On their own' | 'Pairs or groups' | 'Whole class';
/** Where the window opens: a task (lessons, homework, exams, standalone lessons), a Collab document or a message. */
export type AddHost = 'lesson' | 'document' | 'message';

/** `startAs`: the kind is a way to start another kind of the card (the same element, filled in
 * differently). It is no entry of its own: the element's bar offers it as “Start as”, and search finds it. */
export type AddKindData = { key: string; name: string; line: string; partOf?: string; coming?: string; paper?: string; /** What it is like on paper, when it isn’t like the rest of its card. */ onPaper?: string; words?: string[]; startAs?: string };
export type AddCardData = { id: string; group: string; name: string; line: string; who: string; paper: string; onPaper: string; words: string[]; old: string[]; kinds: AddKindData[] };
export type AddGroupData = { id: string; name: string; rail: string; line: string; see: string; seeGroup: string; icon: string; only: string };
export type AddGoToData = { id: string; host: string; name: string; line: string; words: string[]; tile: boolean };

export type AddKind = Omit<AddKindData, 'paper'> & { paper?: PaperWord; /** Every way this kind of activity can be done (lib/playWays.ts). */ ways?: readonly WhoPlays[] };
export type AddCard = Omit<AddCardData, 'group' | 'who' | 'paper' | 'kinds'> & { group: AddGroupId; who: Who; paper: PaperWord; kinds: AddKind[]; /** Who takes part, as the card shows it: every way a game or activity can be done, or the one in `who`. */ ways?: readonly WhoPlays[] };
export type AddGroup = Omit<AddGroupData, 'id' | 'seeGroup'> & { id: AddGroupId; seeGroup: AddGroupId | '' };
export type AddGoTo = Omit<AddGoToData, 'host'> & { host: 'lesson' | 'document' };

export const ADD_GROUPS = GROUP_DATA as AddGroup[];
// Minigames: a card for each game there is, so a new game has its place here by itself.
const MINI_CARDS: AddCard[] = MINI_GAMES.map((g) => ({
  id: 'mini-' + g.k, group: 'minigames', name: g.name, line: g.line, who: '', paper: 'Paper: QR code', onPaper: 'Games don’t print. The worksheet says Game 1, and the lesson’s QR code opens it.',
  words: ['minigame', 'game', 'vocabulary', 'revision', ...(g.words ?? [])], old: [], kinds: [{ key: 'mini-' + g.k, name: g.name, line: g.line }], ways: waysOfMini(g.k),
}));
// An activity's card says every way it can be done in Teach live, and each of its kinds says its own. An ordinary question on
// such a card (a crossword) can be done any way. The timer is a tool, and says nothing.
const activityOf = (key: string) => (key.startsWith('activity-') && key !== 'activity-' + TIMER_KIND ? key.slice('activity-'.length) : '');
const wayNamed = (who: Who) => (Object.keys(PLAY_WAY_NAME) as WhoPlays[]).find((w) => PLAY_WAY_NAME[w] === who)!;
const withWays = (c: AddCard): AddCard => {
  if (!c.kinds.some((k) => activityOf(k.key))) return c.who ? { ...c, ways: [wayNamed(c.who)] } : c;
  const kinds = c.kinds.map((k) => ({ ...k, ways: waysOfActivity(activityOf(k.startAs ?? k.key)) }));
  return { ...c, kinds, ways: waysOfAll(kinds.map((k) => k.ways)) };
};
export const ADD_CARDS = [...(CARD_DATA as AddCard[]).map(withWays), ...MINI_CARDS];
export const ADD_GOTO = GOTO_DATA as AddGoTo[];
export const groupOf = (id: string) => ADD_GROUPS.find((g) => g.id === id);

const byKey = new Map<string, { card: AddCard; kind: AddKind }>();
for (const card of ADD_CARDS) for (const kind of card.kinds) if (kind.key) byKey.set(kind.key, { card, kind });

/** The card a key belongs to (as a card or one of its kinds). */
export const cardOfKey = (key: string) => byKey.get(key)?.card;
export const kindOfKey = (key: string) => byKey.get(key)?.kind;
export const cardById = (id: string) => ADD_CARDS.find((c) => c.id === id);

/** A card's kinds that can be added (built, and not part of another kind or a way to start one). */
export const realKinds = (card: AddCard) => card.kinds.filter((k) => k.key && !k.partOf && !k.coming && !k.startAs);
/** A card's ways to start a kind (Gap: one line per letter, word formation). */
export const startKinds = (card: AddCard) => card.kinds.filter((k) => k.key && !k.coming && !!k.startAs);
/** Whether a key is only a way to start another (it has no entry of its own in the menus). */
export const isStartAs = (key: string) => !!byKey.get(key)?.kind.startAs;
/** The kinds that can be added here. */
export const liveKinds = (card: AddCard, has: (key: string) => boolean) => realKinds(card).filter((k) => has(k.key));

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) && !/^(I|A|B)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** The name a key goes by everywhere: the card's name for its usual kind (or its only one), else
 * “Card · kind” (“Gap · with a word bank”). Unknown keys keep the name they came with. */
export function addName(key: string, fallback = ''): string {
  const hit = byKey.get(key);
  if (!hit) return fallback;
  const { card, kind } = hit;
  const real = realKinds(card);
  // “Heading 1”, not “Heading · heading 1”.
  if (real.length > 1 && real[0].key !== key && kind.name.toLowerCase().startsWith(card.name.toLowerCase())) return kind.name;
  if (kind.partOf || kind.startAs) return `${card.name} · ${lowerFirst(kind.name)}`;
  if (real.length < 2 || real[0].key === key) return card.name;
  return `${card.name} · ${lowerFirst(kind.name)}`;
}

/** The one line for a key: the kind's line for a kind other than the usual one, else the card's. */
export function addLine(key: string, fallback = ''): string {
  const hit = byKey.get(key);
  if (!hit) return fallback;
  const real = realKinds(hit.card);
  return hit.kind.startAs || (real.length > 1 && real[0].key !== key) ? hit.kind.line : hit.card.line;
}

/** “Add gap”: the name of a card's button. */
export const addLabel = (name: string) => 'Add ' + lowerFirst(name);

/** The Screen and Paper words on a card, where paper differs (none when both are the same). */
export const paperWord = (card: AddCard, key?: string): PaperWord => (key ? kindOfKey(key)?.paper : undefined) ?? card.paper;
/** The words in full, for List view and As a learner. */
export const screenAndPaper = (card: AddCard, key?: string) => {
  const p = paperWord(card, key);
  return p === 'Screen only' ? 'Screen only' : p === 'Paper only' ? 'Paper only' : p ? 'Screen, and ' + p.replace('Paper: ', 'on paper ') : 'Screen and paper';
};

/** The eight everyday cards of Start here (and of the blank-lesson start), in a fixed order. */
export function everyday(host: AddHost): AddCard[] {
  return EVERYDAY_DATA[host === 'document' ? 'document' : 'lesson'].map((name) => ADD_CARDS.find((c) => c.name === name)).filter((c): c is AddCard => !!c);
}

/** The words under the search bar. */
export const TRY_WORDS: Record<AddHost, string[]> = { lesson: ['gap', 'listening', 'speaking in pairs'], document: ['table', 'heading', 'gap'], message: ['gap', 'picture', 'listening'] };

export const ADD_TITLE: Record<AddHost, string> = { lesson: 'Add to task', document: 'Add to the document', message: 'Add to the message' };

/** Groups that never show in a host (Messages has no communicative activities or games). */
export const hiddenGroups = (host: AddHost): AddGroupId[] => (host === 'message' ? ['communicative', 'games', 'minigames'] : []);

// ------------------------------------------------------------------ Suggested here

/** What the place you are in has, read from the task or document. */
export type AddPlace = { nodes: Set<string>; inTable?: boolean; paper?: boolean };

/** Suggested here: a fixed table, no AI (final design 3.3). The same place always gives the same
 * suggestions, and nothing already in the task is repeated. Returns the reason and the keys. */
export function suggestFor(place: AddPlace, has: (key: string) => boolean): { why: string; keys: string[] } | null {
  const n = place.nodes;
  const rules: [boolean, string, string[]][] = [
    [!!place.paper, 'prints well', ['writing', 'table', 'pagebreak']],
    [n.has('textBox') || n.has('dialogue'), 'for the reading text', ['notgiven', 'pq-gapped', 'pq-highlight', 'b-glossary']],
    [n.has('media') || n.has('inlineMedia'), 'for the recording', ['pq-dictation', 'truefalse', 'pq-matching', 'drop']],
    [n.has('picture') || n.has('image'), 'for the picture', ['pq-label', 'panels-bubbles', 'activity-spot']],
    [n.has('gap') && !n.has('wordbank'), 'for the gaps', ['drop', 'b-wordbox']],
  ];
  for (const [on, why, keys] of rules) {
    if (!on) continue;
    const fresh = keys.filter((k) => has(k) && !n.has(NODE_OF[k] ?? '\0'));
    if (fresh.length) return { why, keys: fresh.slice(0, 4) };
  }
  return null;
}
// The node a suggested key makes, so a suggestion is not repeated when it is already there.
const NODE_OF: Record<string, string> = { drop: 'dropGap', 'b-wordbox': '\0wordbox', writing: 'writing', table: 'table', pagebreak: 'docPageBreak' };
