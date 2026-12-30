import { mateOf, pairOf, votesOf, type Here } from './classicRules';
import { kindOf } from './kinds';
import type { MiniGame } from './model';
import { moneyOf, teacherClimb, teacherWorth, full } from './prizeRules';
import { markOf, scoreOf, takesTurns, turnOf, type MiniPlay } from './rules';
import type { Mood, Rival, Versus } from './rival';

// A teacher and one learner who play a minigame together (classicRules.ts, pairOf). In most games they take turns, a question each, in one
// game on both screens (rules.ts, turnOf). In Top prize and Double or nothing both answer the same question, and nothing of the other's is
// seen until both have. Noughts and crosses and Hot potato have two players of their own. What the teacher does is marked `c` in the play, as the
// computer's go is, or is kept in `tv`: nothing that counts a learner's answers meets it.

/** How the two of them play this game, to be said before it begins. */
export function matesSay(game: MiniGame, name: string): string {
  if (game.game === 'potato') return `You pass the potato to ${name}, and ${name} passes it to you.`;
  if (game.game === 'noughts') return `You play against ${name}.`;
  return takesTurns(game.game) ? `You take turns with ${name}.` : `You and ${name} answer the same questions.`;
}
/** Whether both have a score of their own in it. */
export const matesScore = (game: MiniGame, people: Here[]) => !!pairOf(people) && game.game !== 'noughts' && !kindOf(game.game).talk;
/** What the teacher has, in what the learner's is counted in. */
export function teacherScore(game: MiniGame, play: MiniPlay): number {
  if (game.game === 'ladder') return teacherClimb(game, play).money;
  if (game.game === 'double') return teacherWorth(game, play);
  return Object.values(play.a).reduce((n, m) => n + (m.r && m.c ? (m.n ? 10 : 20) + (m.b ?? 0) : 0), 0);
}
/** The score of whoever is at this screen: their own where the teacher plays, and the learner's everywhere else. */
export const ownScore = (game: MiniGame, play: MiniPlay, people: Here[], me: string) => (matesScore(game, people) && pairOf(people)!.teacher.id === me ? teacherScore(game, play) : scoreOf(play, game));
export type Mate = Rival & { id: string; name: string; avatar?: string };
/** The other player at this moment. null: nobody plays with this person. */
export function mateNow(game: MiniGame, play: MiniPlay | null, moment: { i: number; from: number; ended: boolean } | null, people: Here[], me: string): Mate | null {
  const mate = matesScore(game, people) ? mateOf(people, me) : null; if (!mate || !play) return null;
  const theirs = mate.teacher ? teacherScore(game, play) : scoreOf(play, game), mark = moment ? markOf(play, moment.i) : null;
  const now = { id: mate.id, name: mate.name, ...(mate.avatar ? { avatar: mate.avatar } : {}), score: theirs, shown: full(theirs), built: null, lead: theirs - ownScore(game, play, people, me) };
  const say = (mood: Mood, says: string) => ({ ...now, mood, says });
  if (!moment || !mark) return say('ready', '');
  if (takesTurns(game.game)) {
    if (turnOf(game, play, moment.i, people) !== mate.id) return say('ready', '');
    return !moment.ended ? say('thinks', 'Playing now') : mark.r ? say(mark.n ? 'later' : 'right', mark.n ? 'Got it in the end' : 'Got it') : say('missed', 'Missed it');
  }
  if (moment.ended) { const ok = mate.teacher ? play.tv?.at(-1) === '2' : !!mark.r; return say(ok ? 'right' : 'missed', ok ? 'Right' : 'Not right'); }
  if (mate.teacher && game.game === 'ladder' && teacherClimb(game, play).out) return say('out', 'Out');
  return votesOf(mark, [mate]).length ? say('ready', 'Has chosen') : say('thinks', 'Choosing');
}
/** How it ended for the two of them, as this person reads it. */
export function matesEnd(game: MiniGame, play: MiniPlay | null, people: Here[], me: string): (Versus & { mate: Here }) | null {
  const mate = matesScore(game, people) ? mateOf(people, me) : null; if (!mate || !play) return null;
  const learner = kindOf(game.game).card ? moneyOf(game, play) : scoreOf(play, game), teacher = teacherScore(game, play), you = mate.teacher ? learner : teacher, it = mate.teacher ? teacher : learner;
  const won = you > it ? 'you' : you < it ? 'computer' : 'draw';
  return { mate, won, you, it, title: won === 'you' ? 'You win' : won === 'draw' ? 'A draw' : `${mate.name} wins`, line: '' };
}
