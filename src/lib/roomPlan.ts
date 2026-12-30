import { madeUpName } from './shortNames';
import type { Group, GroupSet } from './groups';

// Planning groups for an online lesson, worked out here so it can be tested without a call.
//
// A plan is the teacher's own until “Start groups”: it is a list of groups, each with its learners
// and the sheet each one has (0 = A, 1 = B, …; null when the task has one version). Nothing here
// moves anyone. Every suggestion is a fact and an offer: the teacher decides.

export type Seat = { id: string; sheet: number | null };
export type PlanGroup = { id: string; seats: Seat[] };
export type Plan = { from: string; groups: PlanGroup[]; minutes: number };
// What we know about a learner, as facts only. Nothing is scored.
export type Voice = 'ok' | 'blocked' | 'listening' | 'unknown';
export type Person = { id: string; name: string; here: boolean; voice: Voice; weak?: boolean; lost?: boolean };
export type People = Record<string, Person>;

export const letterOf = (sheet: number | null | undefined) => (typeof sheet === 'number' ? 'ABCDEFGH'[sheet] ?? '' : '');
export const firstName = (name: string) => madeUpName.test(name) ? name : name.trim().split(/\s+/)[0] || 'Learner';
export const nameList = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
export const DEFAULT_MINUTES = 8;

const sheetAt = (i: number, sheets: number): number | null => (sheets > 1 ? i % sheets : null);

// The plan from a saved set. Order gives the sheet, as everywhere else, unless the task already
// says which sheet a learner has. Learners no longer in the class are left out.
export function planFrom(set: Pick<GroupSet, 'id' | 'groups'>, sheets: number, roster: string[], given: Record<string, number> = {}, minutes = DEFAULT_MINUTES): Plan {
  const seen = new Set<string>();
  const groups = set.groups
    .map((g) => ({ id: g.id, seats: g.members.filter((id) => roster.includes(id) && !seen.has(id) && !!seen.add(id)).map((id, i) => ({ id, sheet: sheets > 1 && given[id] !== undefined && given[id] < sheets ? given[id] : sheetAt(i, sheets) })) }))
    .filter((g) => g.seats.length);
  return { from: set.id, groups, minutes };
}

// Learners mixed into new groups of a size. An odd one out makes a group of three, never a group of one.
export function mixPlan(ids: string[], sheets: number, minutes = DEFAULT_MINUTES, size = Math.max(2, sheets), random: () => number = Math.random): Plan {
  const list = [...ids];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  const count = Math.max(1, Math.floor(list.length / size));
  const groups: PlanGroup[] = Array.from({ length: count }, (_, i) => ({ id: `g${i + 1}`, seats: [] }));
  list.forEach((id, i) => {
    const g = groups[i % count];
    g.seats.push({ id, sheet: sheetAt(g.seats.length, sheets) });
  });
  return { from: '', groups: groups.filter((g) => g.seats.length), minutes };
}

export const groupOf = (groups: PlanGroup[], id: string) => groups.find((g) => g.seats.some((s) => s.id === id));
export const numberOf = (groups: PlanGroup[], groupId: string) => groups.findIndex((g) => g.id === groupId) + 1;
export const unplaced = (groups: PlanGroup[], roster: string[]) => roster.filter((id) => !groupOf(groups, id));

// Moves a learner to a group and keeps the sheet they have, unless another is asked for. A group
// left empty goes. `to: 'new'` makes a group for them; `to: null` takes them out of the plan.
export function moveTo(groups: PlanGroup[], id: string, to: string | 'new' | null, sheet?: number | null, sheets = 1): PlanGroup[] {
  const had = groupOf(groups, id)?.seats.find((s) => s.id === id);
  if (to && to !== 'new' && groupOf(groups, id)?.id === to && sheet === undefined) return groups;
  const target = to && to !== 'new' ? groups.find((g) => g.id === to) : undefined;
  if (to && to !== 'new' && !target) return groups;
  const keep = sheet !== undefined ? sheet : had ? had.sheet : sheets > 1 ? neededSheet(target?.seats ?? [], sheets) : null;
  const seat = { id, sheet: keep };
  const out = groups.map((g) => {
    if (g.id === to) return { ...g, seats: g.seats.some((s) => s.id === id) ? g.seats.map((s) => (s.id === id ? seat : s)) : [...g.seats, seat] };
    return { ...g, seats: g.seats.filter((s) => s.id !== id) };
  });
  if (to === 'new') {
    let n = groups.length + 1;
    while (groups.some((g) => g.id === `g${n}`)) n++;
    out.push({ id: `g${n}`, seats: [seat] });
  }
  return out.filter((g) => g.seats.length);
}
export const setSheet = (groups: PlanGroup[], id: string, sheet: number | null) => groups.map((g) => ({ ...g, seats: g.seats.map((s) => (s.id === id ? { ...s, sheet } : s)) }));

// The sheet fewest people in the group have: the missing one first.
export function neededSheet(seats: Seat[], sheets: number): number | null {
  if (sheets < 2) return null;
  const n = Array.from({ length: sheets }, (_, i) => seats.filter((s) => s.sheet === i).length);
  return n.indexOf(Math.min(...n));
}

const here = (g: PlanGroup, people: People) => g.seats.filter((s) => people[s.id]?.here && !people[s.id]?.lost);
const canSpeak = (p?: Person) => !!p && p.voice !== 'blocked' && p.voice !== 'listening';

// The sheets nobody who is here has, in a group with someone here.
export function missingSheets(g: PlanGroup, people: People, sheets: number): number[] {
  const now = here(g, people);
  if (sheets < 2 || !now.length) return [];
  return Array.from({ length: sheets }, (_, i) => i).filter((i) => !now.some((s) => s.sheet === i));
}

export type Move = { id: string; to: string; sheet: number | null };
export type Check =
  | { kind: 'alone'; group: string; id: string; waitFor: string[]; move?: Move; why?: { kind: 'voice'; id: string } | { kind: 'three' } }
  | { kind: 'apart'; group: string; ids: string[]; moves: Move[] }
  | { kind: 'missing'; group: string; sheets: number[]; fix?: { id: string; sheet: number } }
  | { kind: 'quiet'; group: string; ids: string[] };

// Where one more person helps most: a group missing a sheet, then one with somebody who can't
// speak, then the smallest. Never a group of more than three while there is another.
export function bestGroup(groups: PlanGroup[], people: People, sheets: number, not?: string): { group: PlanGroup; sheet: number | null; why: { kind: 'sheet'; sheet: number } | { kind: 'voice'; id: string } | { kind: 'three' } } | null {
  const open = groups.filter((g) => g.id !== not && here(g, people).length);
  if (!open.length) return null;
  const size = (g: PlanGroup) => here(g, people).length;
  const rank = [...open].sort((a, b) => size(a) - size(b));
  const room = rank.filter((g) => size(g) < 3);
  const from = room.length ? room : rank;
  const short = rank.find((g) => missingSheets(g, people, sheets).length && size(g) < 4);
  if (short) {
    const sheet = missingSheets(short, people, sheets)[0];
    return { group: short, sheet, why: { kind: 'sheet', sheet } };
  }
  for (const g of from) {
    const quiet = here(g, people).find((s) => !canSpeak(people[s.id]));
    if (quiet) return { group: g, sheet: sheets > 1 ? quiet.sheet : null, why: { kind: 'voice', id: quiet.id } };
  }
  return { group: from[0], sheet: neededSheet(here(from[0], people), sheets), why: { kind: 'three' } };
}

// Learners who each have nobody to work with, put together: in the first one's group, on a sheet each.
export type Apart = { ids: string[]; group: string; moves: Move[] };
const single = (g: PlanGroup, people: People) => here(g, people).length === 1;
// With two or more alone, the best partner is another of them. One left over is offered another group; with no
// other group, they join the last pair. `not`: learners the teacher has answered for already.
export function apart(groups: PlanGroup[], people: People, sheets: number, not: string[] = []): Apart[] {
  const alone = groups.filter((g) => single(g, people)).map((g) => ({ group: g.id, ...here(g, people)[0] })).filter((x) => !not.includes(x.id));
  const size = Math.max(2, sheets), sets: (typeof alone)[] = [];
  for (let i = 0; i < alone.length; i += size) sets.push(alone.slice(i, i + size));
  if (sets.length > 1 && sets[sets.length - 1].length === 1 && !groups.some((g) => here(g, people).length > 1)) sets[sets.length - 2].push(...sets.pop()!);
  return sets.filter((x) => x.length > 1).map(([first, ...rest]) => {
    const seats: Seat[] = [{ id: first.id, sheet: first.sheet }];
    const moves = rest.map(({ id, sheet }) => {
      const mine = sheets > 1 && (sheet === null || seats.some((s) => s.sheet === sheet)) ? neededSheet(seats, sheets) : sheet;
      seats.push({ id, sheet: mine });
      return { id, to: first.group, sheet: mine };
    });
    return { ids: seats.map((s) => s.id), group: first.group, moves };
  });
}
export function putTogether(groups: PlanGroup[], a: { ids: string[]; group: string; moves: Move[] }, sheets: number): PlanGroup[] {
  const at = groups.some((g) => g.id === a.group) ? groups : moveTo(groups, a.ids[0], 'new', sheets > 1 ? 0 : null, sheets);
  const to = groupOf(at, a.ids[0])!.id;
  return a.moves.reduce((g, m) => moveTo(g, m.id, to, m.sheet, sheets), at);
}
// Someone here with no group yet, looked at as a group of one that the plan doesn't have.
export const LOOSE = 'loose:';
const looseOnes = (groups: PlanGroup[], people: People, sheets: number): PlanGroup[] =>
  groups.length ? unplaced(groups, Object.keys(people)).filter((id) => people[id].here).map((id) => ({ id: LOOSE + id, seats: [{ id, sheet: sheets > 1 ? 0 : null }] })) : [];

// What to look at before the groups start. `not`: learners the teacher has said to leave as they are.
export function checkPlan(plan: PlanGroup[], people: People, sheets: number, not: string[] = []): Check[] {
  const groups = [...plan, ...looseOnes(plan, people, sheets)];
  const pairs = apart(groups, people, sheets, not), paired = pairs.flatMap((x) => x.ids);
  const out: Check[] = pairs.map((x) => ({ kind: 'apart', ...x }));
  for (const g of groups) {
    const now = here(g, people);
    if (!now.length) continue;
    if (now.length === 1) {
      if (paired.includes(now[0].id) || not.includes(now[0].id)) continue;
      const best = bestGroup(groups.filter((x) => here(x, people).length > 1), people, sheets, g.id);
      out.push({ kind: 'alone', group: g.id, id: now[0].id, waitFor: g.seats.filter((s) => s.id !== now[0].id).map((s) => s.id), ...(best ? { move: { id: now[0].id, to: best.group.id, sheet: best.sheet }, why: best.why.kind === 'voice' ? best.why : { kind: 'three' as const } } : {}) });
      continue;
    }
    const gone = missingSheets(g, people, sheets);
    if (gone.length) {
      // Someone whose sheet another person here also has can take the missing one.
      const spare = [...now].reverse().find((s) => now.filter((x) => x.sheet === s.sheet).length > 1);
      out.push({ kind: 'missing', group: g.id, sheets: gone, ...(spare ? { fix: { id: spare.id, sheet: gone[0] } } : {}) });
    }
    if (!now.some((s) => canSpeak(people[s.id]))) out.push({ kind: 'quiet', group: g.id, ids: now.map((s) => s.id) });
  }
  return out;
}

// The groups that start: only learners who are here. Someone who comes later is suggested a place.
export const startable = (groups: PlanGroup[], people: People): PlanGroup[] => groups.map((g) => ({ ...g, seats: g.seats.filter((s) => people[s.id]?.here) })).filter((g) => g.seats.length);

// While groups work: who has arrived without a group, and where they would help.
export type Arrival = { id: string; to: string; sheet: number | null; why: { kind: 'sheet'; sheet: number } | { kind: 'voice'; id: string } | { kind: 'three' } };
// Each is worked out as if the one before had gone to their group, so no place is offered twice.
export function arrivals(groups: PlanGroup[], people: People, sheets: number, not: string[] = []): Arrival[] {
  let now = groups;
  return unplaced(groups, Object.keys(people))
    .filter((id) => people[id].here && !people[id].lost && !not.includes(id))
    .flatMap((id) => {
      const best = bestGroup(now, people, sheets);
      if (!best) return [];
      now = moveTo(now, id, best.group.id, best.sheet, sheets);
      return [{ id, to: best.group.id, sheet: best.sheet, why: best.why }];
    });
}
// Someone with nobody to work with: their partner's connection went, or they were given nobody. Two of them are
// put together instead (apart).
export function leftAlone(groups: PlanGroup[], people: People, sheets: number, not: string[] = []): (Move & { lost: string[] })[] {
  const paired = [...not, ...apart(groups, people, sheets, not).flatMap((x) => x.ids)];
  return groups.flatMap((g) => {
    const now = here(g, people);
    const lost = g.seats.filter((s) => !now.includes(s)).map((s) => s.id);
    if (now.length !== 1 || paired.includes(now[0].id)) return [];
    const best = bestGroup(groups.filter((x) => here(x, people).length > 1), people, sheets, g.id);
    return best ? [{ id: now[0].id, to: best.group.id, sheet: best.sheet, lost }] : [];
  });
}

// How a group is getting on, from its saved answers. Never from video.
export type Work = { answered: number; of: number; right: boolean | null; at?: number };
export type GroupState = 'waiting' | 'working' | 'submitted';
export function groupState(work: Work[]): GroupState {
  const withQuestions = work.filter((w) => w.of > 0);
  if (withQuestions.some((w) => w.answered >= w.of)) return 'submitted';
  return withQuestions.some((w) => w.answered > 0) ? 'working' : 'waiting';
}
// A group needs the teacher for a plain reason: a hand up or somebody stuck, one voice, or nobody who can speak.
export function needsTeacher(g: PlanGroup, people: People, hands: string[]): 'hand' | 'alone' | 'quiet' | null {
  if (g.seats.some((s) => hands.includes(s.id))) return 'hand';
  const now = here(g, people);
  if (now.length < 2) return 'alone';
  if (now.filter((s) => canSpeak(people[s.id])).length < 2 && now.length > 1) return 'quiet';
  return null;
}

// The third learner in a group of three with two sheets: A and B both stay, and this one checks.
export const isThird = (g: PlanGroup, id: string, sheets: number) => sheets === 2 && g.seats.length === 3 && g.seats[2].id === id;

export const asGroups = (groups: PlanGroup[]): Group[] => groups.map((g, i) => ({ id: g.id, name: `Group ${i + 1}`, members: g.seats.map((s) => s.id) }));
export const minutesText = (n: number) => (n ? `${n} ${n === 1 ? 'minute' : 'minutes'}` : 'No time limit');
export const clockText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
