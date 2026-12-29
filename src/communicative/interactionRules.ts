// Which ways each communicative activity can be done when it is taught live, and how its rooms are made.
// One table for every kind: the task settings offer only what makes sense, and the server makes rooms from it.
export type Interaction = 'own' | 'groups' | 'class';
/** How the server lays out rooms: one for the class, one a group, or one a learner. */
export type RoomLayout = 'class' | 'groups' | 'solo';
export type InteractionRule = {
  /** The ways offered, in the order own, groups, class. */
  allowed: Interaction[];
  /** The way a new activity starts with. */
  start: Interaction;
  /** Why a way is not offered, shown under its greyed-out name. */
  why?: Partial<Record<Interaction, string>>;
  /** When there is only one way: the sentence shown in place of a choice. */
  fixed?: string;
  /** Rooms for a way, when not the usual own → solo, groups → groups, class → class. */
  rooms?: Partial<Record<Interaction, RoomLayout>>;
  /** How many play together when groups are made on the spot; pairs when not set. */
  size?: number;
  /** What learners experience each way, when the usual line doesn’t say it. */
  what?: Partial<Record<Interaction, string>>;
};
const OTHERS = 'needs other players.';
// A maze, a logic grid and a form are each learner's own, even in a pair or group: the group is who they talk
// to. Their rooms are one for the class when done alone (as before), one a group when done in groups.
export const KIND_INTERACTION: Record<string, InteractionRule> = {
  board: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'A board game ' + OTHERS } },
  bingo: { allowed: ['own'], start: 'own', fixed: 'In bingo, learners always have their own cards. You can’t change this setting.', rooms: { own: 'class' } },
  dominoes: { allowed: ['own', 'groups'], start: 'groups', why: { class: 'Dominoes work best in small groups.' } },
  memory: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Pelmanism ' + OTHERS } },
  strips: { allowed: ['own', 'groups', 'class'], start: 'groups' },
  ranking: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Learners need a partner to agree on an order.' } },
  cue: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Role cards need a partner.' } },
  survey: { allowed: ['groups', 'class'], start: 'class', why: { own: 'A survey needs people to ask.' } },
  findSomeone: { allowed: ['class'], start: 'class', fixed: 'Learners walk round and ask the whole class, so it’s always done as a class.' },
  opinion: { allowed: ['groups', 'class'], start: 'class', why: { own: 'An opinion line only works with other people’s opinions.' } },
  spot: { allowed: ['groups'], start: 'groups', fixed: 'Each partner sees a different picture, so it’s always done in pairs.' },
  taboo: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Taboo needs someone to guess.' } },
  // The timer: a classroom tool, not a communicative activity. Alone in a task it is the class's timer.
  speaking: { allowed: ['own', 'groups', 'class'], start: 'class' },
  guessChart: { allowed: ['groups'], start: 'groups', fixed: 'Learners guess each other’s chart, so it’s always done in pairs or groups.' },
  languageMaze: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own maze, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  logicGrid: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own grid, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  formFill: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own form, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  passWrite: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Learners need classmates to pass the story round.' } },
  tiles: { allowed: ['own', 'groups'], start: 'groups', why: { class: 'Tiles work best in small groups.' } },
  snap: { allowed: ['groups'], start: 'groups', fixed: 'Snap is a race between partners, so it’s always played in pairs or groups.' },
  counters: { allowed: ['groups'], start: 'groups', fixed: 'Players take turns and judge each other’s language, so the game is always played in groups.' },
  // On your own, computer players sit at the table (computerPlayer.ts).
  goFish: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 4, what: { own: 'Each learner plays the computer.', groups: 'Each group plays its own game. Nobody sees anyone else’s cards.', class: 'Everyone plays one game. In a big class, teams share a hand of cards.' } },
  ships: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 2, what: { own: 'Each learner plays the computer.', groups: 'Two learners play each other. In a bigger group, two teams take turns to speak.', class: 'Two teams play one game and take turns to speak.' } },
  secretPicture: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 2, what: { own: 'Each learner plays the computer.', groups: 'Two learners play each other. In a bigger group, two teams take turns to speak.', class: 'Two teams play one game and take turns to speak.' } },
  sealedBids: { allowed: ['class'], start: 'class', fixed: 'Everyone bids in one auction, so it’s always done as a class.' },
  compareAccounts: { allowed: ['groups'], start: 'groups', fixed: 'Partners write apart, then compare, so it’s always done in pairs or groups.' },
  findPartner: { allowed: ['groups', 'class'], start: 'class', why: { own: 'Learners need a partner to find.' } },
  caseConference: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'A case conference needs people for the other roles.' } },
  backToBoard: { allowed: ['class'], start: 'class', fixed: 'One learner guesses while everyone else helps, so it’s always done as a class.' },
  pairedCrossword: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Learners need a partner with the other half of the crossword.' } },
  hangman: { allowed: ['own', 'groups', 'class'], start: 'class' },
};
/** The timer is a classroom tool built as an activity (kind `speaking`): it is not a communicative activity,
 *  so it brings no Interaction choice and no versions of its own. */
export const TIMER_KIND = 'speaking';
/** An ordinary task (no communicative activity): every way works. */
export const ANY_INTERACTION: InteractionRule = { allowed: ['own', 'groups', 'class'], start: 'own' };
export const roomLayout = (rule: InteractionRule, way: Interaction): RoomLayout => rule.rooms?.[way] ?? (way === 'own' ? 'solo' : way);
/** The old saved setting (`settings.mode`) as a way, for activities made before this. */
export const interactionOfMode = (mode: 'class' | 'groups' | 'individual' | undefined): Interaction | undefined => mode === 'individual' ? 'own' : mode;
