import type { Dresser } from './dressDraw';
import type { MiniGame } from './model';
import type { Ctx } from './kinds';
import type { Zones } from './playPlan';
import type { Mood } from './rival';
import type { MiniMark, MiniSteer } from './rules';
import type { Sound } from './sound';

// The interface between a game's world and everything around it.
//
// How to add a game:
// 1. model.ts: its name in MiniKind and a line in MINI_GAMES.
// 2. kinds.ts: one line saying what is asked, what is chosen, whose tries they are and how to play it.
//    Also there, if it needs them: an answer built in parts (steps), its own hurry (rush), a sound for each item
//    (listen; the sound is `s` on the item) and whose turn it is (turn).
// 3. three/<game>.ts: one file with one function, (stage: Stage) => World. It builds its scene from the parts in
//    three/kit.ts (creatures, signs, letter blocks, trees, confetti), and answers the calls below.
// 4. three/worlds.ts: one line in WORLDS. A second world, for the grown-up look, is `adult` on the same line, and `looks` in model.ts:
//    the teacher's choice, the class's lesson style and the frame's own dress (minigames.css, data-look) follow from that.
// The start, pause and result screens, the plate with the clue, the lives, the score, the clock, sound, saving,
// the teacher's live answers, how fine the drawing is, and the plain version all come with it (MiniPlayer.tsx).
//
// Four rules, because a game can be played by several people at once, each on their own screen:
// - One frame. What is played, read or pointed at stands inside a frame of 4 by 3, at the same place for everyone.
//   Places are fractions of it, 0 to 1 from the top left. Only scenery may go on past it, and it should: a phone or a
//   wide screen shows more of the world round the frame. A game with `tall` in kinds.ts also has a 3 by 4 frame for a
//   phone held upright, and lays its world out for it (`shape`). Its hits keep their ids in both, so what somebody
//   points at is still shown on the same thing. Nothing to press is smaller than 44 px when the frame is
//   320 px wide: 0.1375 of its width, 0.184 of its height. If that is too much, show fewer things at once.
// - One moment. Everything that moves and matters comes from `now` (game seconds, the same on every screen) and
//   `api.seed`, never from Math.random, Date.now or the time since the last picture. Only looks may differ.
// - A world keeps no score and changes nothing by itself. It says what the learner did (`api.right`, `api.wrong`…);
//   what came of it arrives in `change`, on every screen alike, whoever did it.
// - It never decides when a word or the game is over, or which word is next: `load` says so.

/** Something in the picture that can be pressed. The player lays a real button over it, so tapping, the keyboard, a
 * screen reader and other people's pointers all work the same way. x, y, w, h: its middle and size, as fractions of
 * the frame. `drag`: it can also be dragged. `key`: a key that presses it, such as "1". */
export type Hit = { id: string; label: string; x: number; y: number; w: number; h: number; drag?: boolean; key?: string; /** The picture shows its key already, so none is put on it. */ told?: true; /** Who has chosen it, in a game where people choose together. */ votes?: string[]; /** What stands there in a drawn world, so it can answer a touch (impact.ts). */ body?: unknown };

export type WorldApi = {
  game: MiniGame;
  /** The same for everyone in this play, and another one each time it is played again. */
  seed: string;
  /** Less motion was asked for: no drifting, bobbing or confetti, and short moves. */
  calm: boolean;
  /** The whole list of what can be pressed now. Say it again whenever it changes; to move one, say it again too. */
  hits: (list: Hit[]) => void;
  sound: (name: Sound) => void;
  // What the learner did with the word being shown. `change` has been called by the time one of these comes back.
  right: () => void; wrong: (said: string) => void; placed: (parts: number) => void;
  /** One part is put right, by its place in `steps`, in a game where they go in any order: `mark.f` has a bit for each. */
  mended: (part: number) => void;
  /** Reads this aloud: the game's recording of it, or the AI voice. False when it couldn't, or sound is off. */
  read: (text: string) => Promise<boolean>;
  /** The runner was caught. */
  caught: () => void;
  /** Something people steer together goes another way now: `v` is plain data. It comes back in `steer`. */
  steer: (v: unknown) => void;
  /** What the learner did, in a game that works out the rest itself (kinds.ts, reply); and the moment it is in now. */
  reply: (v: string) => void; now: () => Ctx | null;
  /** A picture of the game's own, as an address that can be drawn. '' when it can't be had. */
  picture: (src: string) => Promise<string>;
  /** Draws words that have formatting or a picture (dressDraw.ts). Signs, papers and faces ask it by themselves. */
  dress?: Dresser | null;
  /** Somebody's profile picture, once it has come. Only the simple look draws people. */
  face: (id: string) => { img: HTMLImageElement | null };
  /** Which character somebody is, in a game that draws everybody (characters.ts). */
  worn: (id: string) => number;
  /** Whether this screen gave the last `steer`. It is the one that says what came of it, so nothing counts twice
   * because of a slow connection; another screen may say it a moment later, if that one has gone. */
  mine: () => boolean;
  /** Everyone in the copy now, always in the same order, and which one is here. One when they play alone. */
  people: () => { id: string; name: string }[]; me: string;
  /** Whose turn it is, in a game that has turns (kinds.ts). null: anyone's. What somebody else does then is let go. */
  turn: () => string | null;
  /** Where the parts of the game stand on the screen now (playPlan.ts). They change with its shape: `resize` says so. */
  zones: () => Zones;
  /** Plays the sound of the item being asked. */
  listen: () => void;
  /** The computer, where the learner plays against it (rival.ts), for a game that draws it: how far it is ahead, and how it did. */
  rival: () => { lead: number; mood: Mood } | null;
  /** Points gathered since the last answer, shown with the score until they are in it. */
  tally: (n: number) => void;
  /** A key is about to press this hit, chosen by a letter: the others in the copy see it as they see a click. Before the press. */
  keyed: (id: string) => void;
  /** Only while a picture of the scene is made, before Play (cover.ts): asked between the long parts of the start. */
  rest?: () => Promise<boolean>;
  /** Read out by a screen reader. */
  say: (words: string) => void;
};
export type Move = 'up' | 'down' | 'left' | 'right';

export type World = {
  /** Told where it stands now, and what else the shape of the screen says. */
  resize?: (room: unknown) => void;
  /** The frame changed between 4 by 3 and 3 by 4 (stage.tall), as when a phone is turned: stand everything anew. */
  shape?: () => void;
  /** Show this word (its place in wordsOf(game)), which began at game second `from`, with what is already done to it. */
  load: (index: number, from: number, mark: MiniMark) => void;
  /** Somebody did something to the word being shown: a part in, a wrong try, caught, right (r) or given up (x).
   * After r or x take no more answers, and show how it ended. The next `load` comes 2 or 3 seconds later. */
  change: (mark: MiniMark, before: MiniMark) => void;
  /** Where the thing people steer is going now. null: nobody has steered it in this play. */
  steer?: (m: MiniSteer | null) => void;
  /** Each picture: seconds since the last one, and game seconds now. */
  tick: (dt: number, now: number) => void;
  /** A hit was pressed. */
  press: (id: string) => void;
  /** A hit is being dragged: where it is in the frame, and whether it was let go. */
  drag?: (id: string, x: number, y: number, done: boolean) => void;
  /** A key that belongs to no button. True when it was used. */
  key?: (key: string) => boolean;
  /** An arrow key, or a swipe. */
  move?: (to: Move) => void;
  /** Where the thing that is steered stands now, as fractions of the frame: where somebody is who steers it with the keys. */
  where?: () => { x: number; y: number } | undefined;
  /** A tap in the frame, on no hit. */
  tap?: (x: number, y: number) => void;
  /** Anything the kit did not make (what it made is given back for you). */
  dispose?: () => void;
};
