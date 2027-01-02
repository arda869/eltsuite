// Pass and write: a writing chain that moves round the group, like folded paper. Each learner reads only the
// last line of the story in front of them, writes the next one and passes it on. Every line is kept with its
// writer. The whole story appears when the teacher shows the stories.
import type { ActivityConfig, ActivityIssue } from './model';
import type { ActivityState } from './state';
import { writersLeft } from './carryOn';

export type PassLine = { by: string; text: string };
/** A story: its opening line (blank when the teacher gave none) and the lines written so far, in order. */
export type PassStory = { id: string; starter: string; lines: PassLine[]; hidden?: number };

export const PASS_LINES = { min: 2, max: 12, standard: 6 } as const;
export const PASS_LINE_LENGTH = 240;
export const passLines = (c: ActivityConfig) => {
  const n = Number(c.settings.passLines ?? PASS_LINES.standard);
  return Number.isInteger(n) ? Math.min(PASS_LINES.max, Math.max(PASS_LINES.min, n)) : PASS_LINES.standard;
};
const starterOf = (c: ActivityConfig, n: number) => {
  const starters = c.items.map(item => item.title.trim()).filter(Boolean);
  return starters.length ? starters[n % starters.length] : '';
};

export function validatePassWrite(c: ActivityConfig): ActivityIssue[] {
  const n = c.settings.passLines, out: ActivityIssue[] = [];
  if (n !== undefined && (!Number.isInteger(n) || n < PASS_LINES.min || n > PASS_LINES.max)) out.push({ field: 'passLines', message: `Choose ${PASS_LINES.min} to ${PASS_LINES.max} lines for each story.` });
  // Stories pass on as words: a picture on its own would never reach the writers.
  c.items.forEach((item, k) => { if (item.picture?.src && !item.title.trim()) out.push({ field: `items.${k}.title`, message: `Write opening line ${k + 1} in words. Pass and write doesn’t show pictures.` }); });
  return out;
}

/** Everyone starts a story. The stories move round in the same order every time. */
export function startPassWrite(c: ActivityConfig, s: ActivityState): void {
  s.passOrder = s.people.map(p => p.id);
  s.stories = s.passOrder.map((_, n) => ({ id: `story-${n + 1}`, starter: starterOf(c, n), lines: [] }));
  s.passed = []; s.round = 0; s.completed = [];
}

/** The story this learner holds now. In each round the stories move one place round the circle. */
export function heldStory(s: ActivityState, learnerId: string): PassStory | undefined {
  const order = s.passOrder ?? [], at = order.indexOf(learnerId);
  if (at < 0 || !s.stories?.length) return undefined;
  return s.stories[((at - s.round) % order.length + order.length) % order.length];
}
export const passWriteFinished = (c: ActivityConfig, s: ActivityState) => !!s.passOrder && s.round >= passLines(c);

/** The next round: the stories move on, even if someone has not written (the teacher can move them on). */
function nextRound(c: ActivityConfig, s: ActivityState) {
  s.round++; s.passed = [];
  if (passWriteFinished(c, s)) s.completed = [...(s.passOrder ?? [])];
}

export function writeLine(c: ActivityConfig, s: ActivityState, actorId: string, text: unknown, round: unknown): void {
  if (!s.passOrder?.includes(actorId)) throw new Error('These stories started before you joined. You’ll see them all at the end.');
  if (passWriteFinished(c, s)) throw new Error('All the stories are finished.');
  if (round !== s.round) throw new Error('The stories have moved on. Read your new line.');
  if (s.passed?.includes(actorId)) throw new Error('You’ve passed this story on. Wait for the next one.');
  const line = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  if (!line) throw new Error('Write your line first.');
  if (line.length > PASS_LINE_LENGTH) throw new Error(`Keep your line to ${PASS_LINE_LENGTH} characters.`);
  const story = heldStory(s, actorId)!;
  story.lines.push({ by: actorId, text: line });
  s.passed = [...(s.passed ?? []), actorId];
  passIfAll(c, s);
}
/** The stories move on when everyone who is here has written. */
export function passIfAll(c: ActivityConfig, s: ActivityState): void {
  if (s.passOrder?.every(id => s.passed?.includes(id) || s.gone?.includes(id))) nextRound(c, s);
}

export function passStoriesOn(c: ActivityConfig, s: ActivityState): void {
  if (!s.passOrder) throw new Error('Start the activity first.');
  if (passWriteFinished(c, s)) throw new Error('All the stories are finished.');
  nextRound(c, s);
}

/**
 * What one learner's device receives. Until the teacher shows the stories, only the story in front of the
 * learner, and only its last line (without its writer). Earlier lines are counted, never sent.
 */
export function passWriteForLearner(c: ActivityConfig, s: ActivityState, out: ActivityState, learnerId: string): void {
  out.waits = passWriteFinished(c, s) ? [] : writersLeft(s);
  out.passed = (s.passed ?? []).filter(id => id === learnerId);
  if (s.phase === 'revealed') return;
  const held = !passWriteFinished(c, s) ? heldStory(s, learnerId) : undefined;
  const last = held?.lines.at(-1);
  out.stories = held ? [{ id: held.id, starter: last ? '' : held.starter, lines: last ? [{ by: last.by === learnerId ? learnerId : '', text: last.text }] : [], hidden: Math.max(0, held.lines.length - 1) + (last && held.starter ? 1 : 0) }] : [];
}

/** How many lines this learner has written, and the lines themselves, for the teacher's progress panel. */
export function linesBy(s: ActivityState, learnerId: string) {
  return (s.stories ?? []).flatMap(story => story.lines.map((line, n) => ({ story, line, n })).filter(x => x.line.by === learnerId));
}
