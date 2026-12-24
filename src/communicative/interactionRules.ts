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
  bingo: { allowed: ['own'], start: 'own', fixed: 'In bingo each learner has their own card, so it’s always played this way.', rooms: { own: 'class' } },
  dominoes: { allowed: ['own', 'groups'], start: 'groups', why: { class: 'Dominoes work best in small groups.' } },
  memory: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Pelmanism ' + OTHERS } },
  strips: { allowed: ['own', 'groups', 'class'], start: 'groups' },
  ranking: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Ranking by opinion needs someone to agree with.' } },
  cue: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Role cards need a partner.' } },
  survey: { allowed: ['groups', 'class'], start: 'class', why: { own: 'A survey needs people to ask.' } },
  findSomeone: { allowed: ['class'], start: 'class', fixed: 'Learners walk round and ask the whole class, so it’s always done as a class.' },
  opinion: { allowed: ['groups', 'class'], start: 'class', why: { own: 'An opinion line needs other opinions.' } },
  spot: { allowed: ['groups'], start: 'groups', fixed: 'Each partner sees a different picture, so it’s always done in pairs.' },
  taboo: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Taboo needs someone to guess.' } },
  // The timer: a classroom tool, not a communicative activity. Alone in a task it is the class's timer.
  speaking: { allowed: ['own', 'groups', 'class'], start: 'class' },
  guessChart: { allowed: ['groups'], start: 'groups', fixed: 'Learners guess each other’s chart, so it’s always done in pairs or groups.' },
  languageMaze: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own maze, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  logicGrid: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own grid, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  formFill: { allowed: ['own', 'groups'], start: 'own', why: { class: 'Each learner has their own form, so there is no one copy for the class.' }, rooms: { own: 'class' } },
  passWrite: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'The story has to be passed to someone.' } },
  tiles: { allowed: ['own', 'groups'], start: 'groups', why: { class: 'Tiles work best in small groups.' } },
  snap: { allowed: ['groups'], start: 'groups', fixed: 'Snap is a race between partners, so it’s always played in pairs or groups.' },
  counters: { allowed: ['groups'], start: 'groups', fixed: 'Players take turns and judge each other, so it’s always played in groups.' },
  // On your own, computer players sit at the table (computerPlayer.ts).
  goFish: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 4, what: { own: 'Each learner plays the computer.', groups: 'Each group plays its own game. Nobody sees anyone else’s cards.', class: 'Everyone plays one game. In a big class, teams share a hand of cards.' } },
  ships: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 2, what: { own: 'Each learner plays the computer.', groups: 'Two learners play each other. In a bigger group, two teams take turns to speak.', class: 'Two teams play one game and take turns to speak.' } },
  secretPicture: { allowed: ['own', 'groups', 'class'], start: 'groups', size: 2, what: { own: 'Each learner plays the computer.', groups: 'Two learners play each other. In a bigger group, two teams take turns to speak.', class: 'Two teams play one game and take turns to speak.' } },
  sealedBids: { allowed: ['class'], start: 'class', fixed: 'Everyone bids in one auction, so it’s always done as a class.' },
  compareAccounts: { allowed: ['groups'], start: 'groups', fixed: 'Partners write apart, then compare, so it’s always done in pairs or groups.' },
  findPartner: { allowed: ['groups', 'class'], start: 'class', why: { own: 'Learners need someone to find.' } },
  caseConference: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'A case conference needs other roles.' } },
  backToBoard: { allowed: ['class'], start: 'class', fixed: 'One learner guesses while everyone else helps, so it’s always done as a class.' },
  pairedCrossword: { allowed: ['groups', 'class'], start: 'groups', why: { own: 'Each half of the crossword needs the other.' } },
  hangman: { allowed: ['own', 'groups', 'class'], start: 'class' },
};
/** An ordinary task (no communicative activity): every way works. */
export const ANY_INTERACTION: InteractionRule = { allowed: ['own', 'groups', 'class'], start: 'own' };
export const roomLayout = (rule: InteractionRule, way: Interaction): RoomLayout => rule.rooms?.[way] ?? (way === 'own' ? 'solo' : way);
/** The old saved setting (`settings.mode`) as a way, for activities made before this. */
export const interactionOfMode = (mode: 'class' | 'groups' | 'individual' | undefined): Interaction | undefined => mode === 'individual' ? 'own' : mode;
