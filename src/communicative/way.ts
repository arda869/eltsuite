// The way a communicative activity is done when it is taught live: on their own, in pairs or groups, or as a
// class. It is the task's choice (Teach live → Interaction), not the activity's. This is the one place that
// works it out; the server engine is built from this file too (scripts/sync-communicative-engine.mjs), so the
// teacher's view, the learner's view and the server cannot disagree.
import { ANY_INTERACTION, KIND_INTERACTION, interactionOfMode, roomLayout, type Interaction, type InteractionRule, type RoomLayout } from './interactionRules';
export { KIND_INTERACTION, roomLayout } from './interactionRules';
export type { Interaction, InteractionRule, RoomLayout } from './interactionRules';

type Mode = 'class' | 'groups' | 'individual';
type WaySettings = { mode?: Mode; way?: Interaction; dominoPlay?: 'chain' | 'hands' | 'team' | 'solo'; teamScoring?: boolean; timerFor?: 'class' | 'individual' | 'group' };

export const WAYS: readonly Interaction[] = ['own', 'groups', 'class'];
/** The names teachers read, and the ones learners read. */
export const WAY_NAME: Record<Interaction, string> = { own: 'On their own', groups: 'Pairs or groups', class: 'Whole class' };
export const WAY_NAME_LEARNER: Record<Interaction, string> = { own: 'On your own', groups: 'With your group', class: 'With the whole class' };

export const ruleOf = (kind: string): InteractionRule => KIND_INTERACTION[kind] ?? ANY_INTERACTION;
const isWay = (x: unknown): x is Interaction => x === 'own' || x === 'groups' || x === 'class';

/** The way an activity is done: the task's choice when its kind allows it, else what an older activity saved
 *  in its own settings, else the way the kind starts with. */
export function wayOf(kind: string, interaction: unknown, mode?: unknown): Interaction {
  const rule = ruleOf(kind);
  if (isWay(interaction) && rule.allowed.includes(interaction)) return interaction;
  const old = interactionOfMode(mode === 'class' || mode === 'groups' || mode === 'individual' ? mode : undefined);
  if (old && rule.allowed.includes(old)) return old;
  return rule.start;
}
/** How the rooms are made for a kind done this way. */
export const layoutOf = (kind: string, way: Interaction): RoomLayout => roomLayout(ruleOf(kind), way);
/** Whether one learner can do it with nobody else there: on their own, each has a game or a copy of their own. */
export const playsAlone = (kind: string): boolean => ruleOf(kind).allowed.includes('own') && layoutOf(kind, 'own') === 'solo';
/** Self-practice is done alone, so what can be done alone is, and starts when the learner opens it. Bingo needs a caller, and a timer isn't work. */
export const aloneInPractice = (kind: string): boolean => ruleOf(kind).allowed.includes('own') && kind !== 'bingo' && kind !== 'speaking';
const MODE_OF: Record<RoomLayout, Mode> = { class: 'class', groups: 'groups', solo: 'individual' };

/** Dominoes: the ways of playing that make sense for the way the task is done. A learner on their own
 *  cannot take turns or share tiles out, so those fall back to building the line tile by tile. */
export const DOMINO_PLAYS: Record<Interaction, readonly NonNullable<WaySettings['dominoPlay']>[]> = { own: ['solo', 'chain'], groups: ['team', 'hands', 'chain', 'solo'], class: ['team', 'hands', 'chain', 'solo'] };
export const dominoPlayFor = (way: Interaction, saved: WaySettings['dominoPlay']): NonNullable<WaySettings['dominoPlay']> => {
  const play = saved ?? 'chain';
  return DOMINO_PLAYS[way].includes(play) ? play : 'solo';
};

/** An activity's settings as it runs this way. `mode` (how its rooms are laid out) and `way` are worked out
 *  here, never chosen in the activity; settings that depend on the way follow it. */
export function settingsForWay<T extends WaySettings>(kind: string, settings: T, way: Interaction, known = true): T & { mode: Mode; way: Interaction } {
  const layout = layoutOf(kind, way);
  const out = { ...settings, mode: MODE_OF[layout], way };
  if (kind === 'dominoes') out.dominoPlay = dominoPlayFor(way, settings.dominoPlay);
  // Teams are the class's pairs or groups inside one game, so they only mean something when the class plays together.
  if (settings.teamScoring && layout !== 'class') out.teamScoring = false;
  // The timer is for whoever the task is for. A task with no Interaction (`known` false) keeps the timer's own
  // saved choice, as timers made before tasks had an Interaction have.
  if (kind === 'speaking') { const fromWay = way === 'own' ? 'individual' : way === 'groups' ? 'group' : 'class'; out.timerFor = known ? fromWay : settings.timerFor ?? fromWay; }
  return out;
}
/** The way a running (or previewed) activity is done, from its worked-out settings. */
export const wayOfSettings = (kind: string, settings: WaySettings): Interaction => wayOf(kind, settings.way, settings.mode);

/** Random pairs, for a task done in pairs or groups in a class with no grouping. An odd learner makes a three. */
export function randomPairs<T>(people: readonly T[], random: () => number = Math.random): T[][] {
  const list = [...people];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const pairs: T[][] = [];
  for (let i = 0; i < list.length; i += 2) pairs.push(list.slice(i, i + 2));
  if (pairs.length > 1 && pairs.at(-1)!.length === 1) pairs.at(-2)!.push(pairs.pop()![0]);
  return pairs;
}

/** Random groups of about `size`, for a game that is better with more than two. Sizes differ by one at most. */
export function randomGroups<T>(people: readonly T[], size: number, random: () => number = Math.random): T[][] {
  const list = randomPairs(people, random).flat(), count = Math.max(1, Math.round(list.length / size)), groups: T[][] = Array.from({ length: count }, () => []);
  list.forEach((p, n) => groups[n % count].push(p));
  return groups;
}
/** How many of a kind's players sit together when nobody has chosen the groups. */
export const groupSizeOf = (kind: string): number => ruleOf(kind).size ?? 2;

// Where a late learner goes when the pairs were made on the spot: to a room that is still short of someone, else
// they are the odd one out and make one room bigger by one, as at the start. Once a room is that big they open a
// new one (null), and the next to arrive joins them there. Nobody already working is moved.
export function lateRoom(sizes: readonly number[], size: number): number | null {
  const least = sizes.indexOf(Math.min(...sizes));
  return sizes[least] < size || (sizes[least] === size && sizes.every(n => n <= size)) ? least : null;
}

const WORKED_OUT = ['mode', 'way', 'dominoPlay', 'teamScoring', 'timerFor'] as const;
/** Settings ready to save in the activity: what is worked out from the task (settingsForWay) goes back to what
 *  the activity itself holds, so a way is never saved as if the teacher had chosen it there. */
export function savedSettings<T extends WaySettings>(settings: T, saved: WaySettings | null | undefined): T {
  const out: Record<string, unknown> = { ...settings };
  for (const key of WORKED_OUT) { if (saved && saved[key] !== undefined) out[key] = saved[key]; else delete out[key]; }
  return out as T;
}
