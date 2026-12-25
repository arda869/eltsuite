// Copies of a task while it is taught live. On their own, each learner has a copy; in groups, each group
// shares one; as a whole class, everyone shares one. Everything here is worked out from the task, the
// groups and the class list, so the teacher's screen and its tests agree.
import { familyOf, resolveAccess, sizedName, type GroupSet } from './groups';
import { mergePlays } from '../minigames/rules';
import { playFrom } from '../minigames/saved';
import { interactionOf, type Interaction } from './interaction';
import type { Response } from './questions';
import type { Task } from './tasks';

export type CopyPerson = { id: string; uid: string; name: string };
/** One copy: who is in it, and the version each of them has (the task's own id when it has none). */
export type Copy = { id: string; name: string; people: CopyPerson[]; versions: string[] };
export type Copies = { way: Interaction; list: Copy[] };

export const CLASS_COPY = 'class';
export const groupCopy = (groupId: string) => `g-${groupId}`;
export const learnerCopy = (uid: string) => `l-${uid}`;
export const isLearnerCopy = (id: string | null | undefined) => !!id?.startsWith('l-');

type Input = {
  tasks: Task[];
  task: Task;
  sets: GroupSet[];
  /** The grouping chosen in the Teach live bar, if any. */
  liveSet?: string | null;
  /** The groups learners are in now, when they are working in the call's group rooms on this task. */
  rooms?: { id: string; name: string; members: string[] }[] | null;
  roster: CopyPerson[];
  /** An exam, or an exam task: each learner's own, whatever the task says. */
  exam?: boolean;
};

/** The groups a task done in groups uses, in the order the server uses: its own, the one chosen while
 *  teaching, then the class's first. */
export function groupsFor(o: Pick<Input, 'task' | 'tasks' | 'sets' | 'liveSet'>): GroupSet | undefined {
  const main = familyOf(o.tasks, o.task)[0] ?? o.task;
  const d = main.dist;
  return o.sets.find((s) => s.id === main.grouping)
    ?? (d?.mode === 'role' || d?.mode === 'room' ? o.sets.find((s) => s.id === d.groupSetId) : undefined)
    ?? o.sets.find((s) => s.id === o.liveSet) ?? o.sets[0];
}

/** Every copy of a task, in the order the task list shows them. */
export function copiesOf(o: Input): Copies {
  const fam = familyOf(o.tasks, o.task), main = fam[0] ?? o.task;
  const access = resolveAccess(o.tasks, o.sets, o.roster.map((p) => p.id));
  const has = (v: Task, id: string) => { const list = access[v.id]; return !list || list.includes(id); };
  // Learners who may not open this task have no copy of it.
  const roster = o.roster.filter((p) => p.uid && fam.some((v) => has(v, p.id)));
  const versionsOf = (people: CopyPerson[]) => {
    const got = fam.filter((v) => people.some((p) => has(v, p.id))).map((v) => v.id);
    return got.length ? got : [main.id];
  };
  const one = (id: string, name: string, people: CopyPerson[]): Copy => ({ id, name, people, versions: versionsOf(people) });
  const alone = (p: CopyPerson) => one(learnerCopy(p.uid), p.name, [p]);
  const way: Interaction = o.exam ? 'own' : o.rooms?.length ? 'groups' : interactionOf({ interaction: main.interaction, content: main.content });
  if (way === 'class') return { way, list: [one(CLASS_COPY, 'Whole class', roster)] };
  if (way === 'own') return { way, list: roster.map(alone) };
  const groups = o.rooms?.length ? o.rooms : groupsFor(o)?.groups ?? [];
  const placed = new Set<string>();
  const list: Copy[] = [];
  for (const g of groups) {
    // A learner in two groups works in the first, as in the group activities.
    const people = g.members.map((id) => roster.find((p) => p.id === id)).filter((p): p is CopyPerson => !!p && !placed.has(p.id));
    people.forEach((p) => placed.add(p.id));
    if (people.length) list.push(one(groupCopy(g.id), sizedName(g.name, people.length), people));
  }
  // Nobody is left with nothing to do: a learner in no group has a copy of their own.
  return { way, list: [...list, ...roster.filter((p) => !placed.has(p.id)).map(alone)] };
}

/** Which copy each learner works in, by their account. Only copies that are shared are listed. */
export const placesOf = (c: Copies): Record<string, string> =>
  Object.fromEntries(c.list.filter((x) => !isLearnerCopy(x.id)).flatMap((x) => x.people.map((p) => [p.uid, x.id])));

export type Places = Record<string, Record<string, string>>;
/** The shared copies learners are about to leave, by task: what was written there becomes theirs first. */
export function placesLeft(before: Places | null, next: Places): Places {
  const out: Places = {};
  for (const [task, who] of Object.entries(before ?? {})) for (const [uid, place] of Object.entries(who))
    if (next[task] && next[task][uid] !== place) (out[task] ??= {})[uid] = place;
  return out;
}

// Typing together ---------------------------------------------------------------------------------
// Each answer is its own record. Two people in the same answer both keep what they typed: a change is
// what one person added or took away, put into the answer as it is now.

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The part of `next` that differs from `base`: from `start`, `gone` items were replaced by `put`. */
function edit<T>(base: ArrayLike<T>, next: ArrayLike<T>, eq: (a: T, b: T) => boolean) {
  const max = Math.min(base.length, next.length);
  let start = 0;
  while (start < max && eq(base[start], next[start])) start++;
  let end = 0;
  while (end < max - start && eq(base[base.length - 1 - end], next[next.length - 1 - end])) end++;
  return { start, gone: base.length - start - end, end: next.length - end };
}
/** Where a place in `base` is in `next`. */
export function movedTo(base: string, next: string, at: number): number {
  const e = edit(base, next, (a, b) => a === b);
  if (at <= e.start) return at;
  if (at >= e.start + e.gone) return at + next.length - base.length;
  return e.end;
}
function mergeText(base: string, mine: string, theirs: string): string {
  const e = edit(base, mine, (a, b) => a === b);
  const from = movedTo(base, theirs, e.start), to = Math.max(from, movedTo(base, theirs, e.start + e.gone));
  return theirs.slice(0, from) + mine.slice(e.start, e.end) + theirs.slice(to);
}
/** `mine` was made from `base` while the answer became `theirs`: both changes, together. */
export function mergeAnswer(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(base, theirs) || same(mine, theirs)) return mine;
  if (same(base, mine)) return theirs;
  if (typeof mine === 'string' && typeof theirs === 'string') return mergeText(typeof base === 'string' ? base : '', mine, theirs);
  if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base)) {
    if (base.length === mine.length && base.length === theirs.length) return mine.map((x, i) => mergeAnswer(base[i], x, theirs[i]));
    // Lines added or removed: mine go in where they were, among theirs.
    const e = edit<unknown>(base, mine, same), t = edit<unknown>(base, theirs, same);
    const shift = theirs.length - base.length;
    if (e.start >= t.start + t.gone) return [...theirs.slice(0, e.start + shift), ...mine.slice(e.start, e.end), ...theirs.slice(e.start + shift + e.gone)];
    if (e.start + e.gone <= t.start) return [...theirs.slice(0, e.start), ...mine.slice(e.start, e.end), ...theirs.slice(e.start + e.gone)];
    return mine;
  }
  // A minigame is one play for everyone in the copy: its own rules say what counts when two people answer at once.
  const play = playFrom(mine), other = playFrom(theirs);
  if (play && other) return { mini: mergePlays(playFrom(base), play, other) };
  if (isObject(mine) && isObject(theirs) && isObject(base)) {
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = !(k in mine) ? (k in base ? undefined : theirs[k]) : !(k in theirs) ? (k in base && same(base[k], mine[k]) ? undefined : mine[k]) : mergeAnswer(base[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return mine;
}

// Answers in the database: one record each, under a key it allows. ---------------------------------
export type Saved = { v: string; b: string; t: number };
export const answerKeyOf = (questionId: string) => encodeURIComponent(questionId).replace(/\./g, '%2E');
export const questionOf = (key: string) => decodeURIComponent(key);
export function readAnswers(saved: Record<string, Saved> | null | undefined): Record<string, Response> {
  const out: Record<string, Response> = {};
  for (const [k, s] of Object.entries(saved ?? {})) {
    try { out[questionOf(k)] = JSON.parse(s.v) as Response; } catch { /* A record that can't be read is left out. */ }
  }
  return out;
}
/** The questions whose answers differ between two sets of responses. */
export const changedAnswers = (from: Record<string, Response>, to: Record<string, Response>) =>
  [...new Set([...Object.keys(from), ...Object.keys(to)])].filter((q) => !same(from[q] ?? null, to[q] ?? null));
