// Who does a task when it is taught live: learners on their own, in pairs or groups, or as a class.
// The task settings pane (Teach live → Interaction) offers only what makes sense for what the task holds.
import type { JSONContent } from '@tiptap/core';
import type { Dist } from './groups';
import { spacesIn, wayOfSpace } from './followWay';
import { questionIds } from './questions';
import { ANY_INTERACTION, KIND_INTERACTION, TIMER_KIND, interactionOfMode, type Interaction, type InteractionRule } from '../communicative/interactionRules';
export { TIMER_KIND } from '../communicative/interactionRules';
export type { Interaction, InteractionRule } from '../communicative/interactionRules';

export const INTERACTIONS: Interaction[] = ['class', 'own', 'groups'];
export const INTERACTION_NAME: Record<Interaction, string> = { own: 'On their own', groups: 'Pairs or groups', class: 'Whole class' };
/** One line under the choice: what learners experience. */
export const INTERACTION_WHAT: Record<Interaction, string> = {
  own: 'Each learner has their own copy. Only the class’s teachers see their answers.',
  groups: 'Each group shares one copy, and they see each other typing.',
  class: 'Everyone shares one copy, and your cursor is easy to spot.',
};

export const interactionName = (w: Interaction) => INTERACTION_NAME[w];
/** A minigame is played, not written in together. Noughts and crosses has two teams in every game. */
const GAME_WHAT: Partial<Record<Interaction, string>> = { groups: 'Each group plays one game together.', class: 'The whole class plays one game together.' };
const TEAMS_WHAT: Partial<Record<Interaction, string>> = { groups: 'Each group plays a game of its own, in two teams. Two learners play each other.', class: 'The class plays one game, in two teams.' };
const gameIn = (n: JSONContent | null | undefined): string => (!n ? '' : n.type === 'miniGame' ? String((n.attrs?.mini as { game?: string } | null)?.game ?? 'bridge') : n.content?.reduce((f, c) => f || gameIn(c), '') ?? '');
const gameWhat = (content: JSONContent | null | undefined, w: Interaction) => { const game = questionIds(content ?? null).length > 1 ? '' : gameIn(content); return game ? (game === 'noughts' ? TEAMS_WHAT : GAME_WHAT)[w] : undefined; };

/** One line on what learners experience this way in this task. */
export const interactionWhat = (content: JSONContent | null | undefined, w: Interaction, pairs?: boolean) => interactionRule(content).what?.[w] ?? gameWhat(content, w) ?? (w === 'groups' && pairs ? 'Each pair shares one copy, and they see each other typing.' : INTERACTION_WHAT[w]);

/** What an instruction asks for in so many words: “Work in pairs”, “In small groups, …”. */
export function togetherIn(instruction: string): 'pairs' | 'groups' | '' {
  const pairs = instruction.search(/\bin (?:your |the same |new |different )?pairs\b/i), groups = instruction.search(/\bin (?:your |small |the same |new |different )?groups\b/i);
  if (pairs < 0 && groups < 0) return '';
  return groups < 0 || (pairs >= 0 && pairs < groups) ? 'pairs' : 'groups';
}

/** The communicative activities in a task's content, as { kind, mode }. */
export function activitiesIn(content: JSONContent | null | undefined): { kind: string; mode?: 'class' | 'groups' | 'individual' }[] {
  const found: { kind: string; mode?: 'class' | 'groups' | 'individual' }[] = [];
  const walk = (n: JSONContent | null | undefined) => {
    if (!n) return;
    if (n.type === 'communicativeActivity' && typeof n.attrs?.kind === 'string') found.push({ kind: n.attrs.kind, mode: n.attrs.settings?.mode });
    n.content?.forEach(walk);
  };
  walk(content);
  return found;
}

/** The communicative activities in a task, without its timers. */
export const communicativeIn = (content: JSONContent | null | undefined) => activitiesIn(content).filter(a => a.kind !== TIMER_KIND);
/** Activities whose versions are inside the one activity, one for each partner (a card, a picture). */
export const OWN_VERSIONS: Record<string, string> = {
  cue: 'Each partner gets a different card, and they have to talk to complete the task.',
  spot: 'Each partner sees a different picture, and they have to talk to complete the task.',
  compareAccounts: 'Each partner writes their own account, so they have to talk to compare.',
  pairedCrossword: 'Each partner has half of the words, and they have to talk to complete the task.',
};
/** Activities made as learner A's and learner B's halves at once: one saved activity holds both, and the
 *  task's version switcher chooses the half shown and edited. Never fewer than two. */
export const HALVES_KINDS: readonly string[] = ['spot', 'compareAccounts', 'pairedCrossword'];
export const hasHalves = (content: JSONContent | null | undefined) => communicativeIn(content).some(a => HALVES_KINDS.includes(a.kind));
/** The sentence for a task whose activity always gives partners different versions, else nothing. */
export const ownVersionsLine = (content: JSONContent | null | undefined): string | undefined => communicativeIn(content).map(a => OWN_VERSIONS[a.kind]).find(Boolean);

/** The ways this task can be done: every way for an ordinary task, the activity's own rule when it holds one,
 *  and only the ways all of them share when it holds several. */
export function interactionRule(content: JSONContent | null | undefined): InteractionRule {
  // A timer follows the rest of the task; alone, it has its own rule.
  const all = activitiesIn(content), talk = all.filter(a => a.kind !== TIMER_KIND);
  const rules = (talk.length ? talk : all).map(a => KIND_INTERACTION[a.kind]).filter(Boolean);
  if (!rules.length) return ANY_INTERACTION;
  if (rules.length === 1) return rules[0];
  const allowed = INTERACTIONS.filter(w => rules.every(r => r.allowed.includes(w)));
  const why: InteractionRule['why'] = {};
  for (const w of INTERACTIONS) if (!allowed.includes(w)) why[w] = rules.find(r => !r.allowed.includes(w))?.why?.[w] ?? rules.find(r => !r.allowed.includes(w))?.fixed ?? 'One of the activities in this task doesn’t work this way.';
  // Activities that share no way: keep the first activity's rule, so the task still works.
  if (!allowed.length) return rules[0];
  return { allowed, start: allowed.includes(rules[0].start) ? rules[0].start : allowed[0], why };
}

const pickIn = (n: JSONContent | null | undefined): JSONContent | undefined => !n ? undefined : n.type === 'randomPick' ? n : n.content?.reduce<JSONContent | undefined>((f, c) => f ?? pickIn(c), undefined);

/** The way this task is done: the teacher's choice when it is allowed, else what an older activity saved, else the start. */
export function interactionOf(task: { interaction?: Interaction | null; content: JSONContent | null }): Interaction {
  const rule = interactionRule(task.content);
  if (task.interaction && rule.allowed.includes(task.interaction)) return task.interaction;
  const old = interactionOfMode(activitiesIn(task.content)[0]?.mode);
  if (old && rule.allowed.includes(old)) return old;
  // An older pack of cards said who plays itself (`play`): that is this task's way until the teacher chooses one.
  const pack = pickIn(task.content);
  if (pack) { const said: Interaction = pack.attrs?.play === 'class' ? 'class' : 'own'; if (rule.allowed.includes(said)) return said; }
  // The same for a drawing board or a shared document, when it is all there is to do in the task.
  const spaces = spacesIn(task.content);
  if (spaces.length && !activitiesIn(task.content).length && !questionIds(task.content).length) return wayOfSpace(spaces[0]);
  return rule.start;
}

type Kept = { interaction?: Interaction | null; dist?: Dist | null; distKept?: Dist | null };
/** What is saved on the main task when the teacher changes how it is done. A whole class works on one
 *  version, the first until the teacher picks another; how the versions were given out comes back after. */
export function interactionPatch(main: Kept & { id: string }, versions: number, to: Interaction): Kept {
  if (to === 'class' && versions > 1 && main.dist?.mode !== 'same') return { interaction: to, dist: { mode: 'same', sameId: main.id }, distKept: main.dist ?? null };
  if (to !== 'class' && main.distKept) return { interaction: to, dist: main.distKept, distKept: null };
  return { interaction: to };
}
