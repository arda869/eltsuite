// What the task pane beside a lesson's task shows, and the versions each learner or pair gets.
// No tabs: the pane's parts follow where the teacher is (a lesson taught live, homework, the Paper view)
// and what the task holds. Everything here is worked out from the task, so the editor and its tests agree.
import { recordingsIn } from './caughtParts';
import { shortName } from './shortNames';
import { spacesIn } from './followWay';
import type { JSONContent } from '@tiptap/core';
import { questionAcceptsTypedAnswer, questionIds, scoreQuestion, splitKey } from './questions';
import { communicativeIn, ownVersionsLine } from './interaction';
import type { Audience, Dist, Group, GroupSet } from './groups';

/** A question learners can get right or wrong: one whose saved answer is worth a mark. Text, a speaking
 *  prompt, writing the teacher marks and questions set as “no correct answer” have none. */
export function hasCorrectAnswer(content: JSONContent | null | undefined): boolean {
  if (!content) return false;
  // Asked on every draw of the editor: one answer for each content, which is a new object when it changes.
  const known = CORRECT.get(content);
  if (known !== undefined) return known;
  const found = findCorrect(content);
  CORRECT.set(content, found);
  return found;
}
const CORRECT = new WeakMap<JSONContent, boolean>();
function findCorrect(content: JSONContent): boolean {
  const { content: open, key } = splitKey(content, true);
  return questionIds(open).some((q) => {
    try { return scoreQuestion(key[q.id], undefined).max > 0; } catch { return false; }
  });
}
/** Questions learners type an answer to: the ones spelling help applies to. */
export const typedQuestions = (content: JSONContent | null | undefined) => questionIds(content ?? null).filter((q) => questionAcceptsTypedAnswer(q.type));

/** While planning, the pane asks how a task is done when learners have something to do in it. A text to read
 *  has no such setting there; while teaching, the menu on the task is always at hand. */
/** A pack of cards, a wheel or boxes to open: who plays it is the task's way of working. */
const hasPick = (n: JSONContent | null | undefined): boolean => !!n && (n.type === 'randomPick' || !!n.content?.some(hasPick));
export const offersInteraction = (content: JSONContent | null | undefined) => questionIds(content ?? null).length > 0 || communicativeIn(content).length > 0 || hasPick(content) || spacesIn(content).length > 0;

export type PaneParts = { interaction: boolean; versions: boolean; checking: boolean; spelling: boolean; exam: boolean; /** Test, in self-practice: the switch, and a test's settings. */ test?: boolean; /** How it prints: every task has it, in both views. */ paper: boolean; /** It has a recording. */ listening?: boolean; any: boolean };
/**
 * The parts of the task pane.
 * live: a lesson that is taught live (a class lesson or a lesson file), so it has a Teach live part.
 * paper: the Paper view, where the pane has only how the task prints.
 * any: something about how learners do it or how it is checked (without it the pane says how to fill it).
 * versions: how many versions the task has (1 when it has none).
 * test: self-practice, which can be a test, or already is one.
 * checks: false in a lesson with printouts, which is marked with the answer key, not on screen.
 */
export function paneParts(o: { live: boolean; paper: boolean; content: JSONContent | null | undefined; versions: number; exam: boolean; test?: boolean; checks?: boolean }): PaneParts {
  const paper = !!o.content;
  if (o.paper) return { interaction: false, versions: false, checking: false, spelling: false, exam: false, paper, any: false };
  const interaction = o.live && offersInteraction(o.content);
  const versions = o.live && o.versions > 1;
  const checking = o.checks !== false && hasCorrectAnswer(o.content);
  const spelling = o.checks !== false && typedQuestions(o.content).length > 0;
  const listening = o.live && !o.exam && recordingsIn(o.content).length > 0;
  const test = !!o.test && !!o.content;
  return { interaction, versions, checking, spelling, exam: o.exam, ...(test ? { test } : {}), paper, listening, any: interaction || versions || checking || spelling || listening || o.exam || test };
}

// Versions ----------------------------------------------------------------------------------------

/** How versions are shared out, as the pane names it. “The same version” is one version for everyone
 *  (`same`) or one for each pair (`room`). “You choose” is the teacher giving each learner theirs (`pick`). */
export type VersionWay = 'role' | 'pick' | 'same' | 'choose' | 'random';
export const versionWayOf = (d: Dist | null | undefined): VersionWay => (d?.mode === 'role' ? 'role' : d?.mode === 'pick' ? 'pick' : d?.mode === 'choose' ? 'choose' : d?.mode === 'random' ? 'random' : 'same');

type Version = { id: string; variant?: string | null };
/** What each person in a pair or group has in front of them: the same, or something different so that they have to talk.
 *  Worked out from the task, never saved: its versions and how they are given out, or an activity that splits itself.
 *  `fact`: the activity decides it, so there is nothing to choose. */
export function inEachGroup(content: JSONContent | null | undefined, main: { dist?: Dist | null } | undefined, versions: number): { has: 'same' | 'different'; fact?: string } {
  if (versions > 1) {
    const d = main?.dist;
    return { has: d?.mode === 'role' || d?.mode === 'choose' || d?.mode === 'random' || (d?.mode === 'pick' && Object.keys(d.picks ?? {}).length > 0) ? 'different' : 'same' };
  }
  const own = ownVersionsLine(content);
  return own ? { has: 'different', fact: own } : communicativeIn(content).length ? { has: 'same', fact: 'Everyone in the group does this activity together.' } : { has: 'same' };
}
/** Versions made for partners, who have to talk to finish: always for pairs or groups. */
export const forPartners = (main: { dist?: Dist | null; variants?: string[] | null; variant?: string | null } | null | undefined) => !!main?.variants?.length && (main.dist ? main.dist.mode === 'role' : /^learner\b/i.test(main.variant ?? ''));

/** The full name of a version: “Version B”, “Challenge”, or the name the teacher gave it. */
export const versionName = (v: Version) => (v.variant && /^[A-Z]$/.test(v.variant) ? `Version ${v.variant}` : v.variant || 'Version A');
/** One letter for each version's chip: its own letter (A, “Version B” → B), else its initial; when two
 *  would share a letter, A, B, C in order. */
export function versionLetters(fam: Version[]): Record<string, string> {
  const own = fam.map((v) => {
    const name = (v.variant || 'A').trim();
    return (/^(?:version\s+)?([a-z])$/i.exec(name)?.[1] ?? name[0] ?? 'A').toUpperCase();
  });
  const letters = new Set(own).size === own.length ? own : fam.map((_, i) => String.fromCharCode(65 + i));
  return Object.fromEntries(fam.map((v, i) => [v.id, letters[i]]));
}
/** The versions partners take in turn (role cards): the saved order, else every version once. */
export const rolesOf = (d: Dist | null | undefined, fam: Version[]) => (d?.roleMap?.length ? d.roleMap : fam.map((v) => v.id));

/** The version each member of a group gets, by learner id. */
export function groupVersions(d: Dist | null | undefined, fam: Version[], g: Group): Record<string, string> {
  const main = fam[0]?.id ?? '';
  const known = (id: string | undefined) => (id && fam.some((v) => v.id === id) ? id : main);
  if (d?.mode === 'role') {
    const roles = rolesOf(d, fam);
    return Object.fromEntries(g.members.map((m, i) => [m, known(roles[i % roles.length])]));
  }
  if (d?.mode === 'pick') return Object.fromEntries(g.members.map((m) => [m, known(d.picks?.[m])]));
  const one = d?.mode === 'room' ? known(d.roomMap?.[g.id]) : known(d?.sameId);
  return Object.fromEntries(g.members.map((m) => [m, one]));
}
/** The pair's one version (“The same version”). */
export const roomVersion = (d: Dist | null | undefined, fam: Version[], g: Group) => {
  const id = d?.mode === 'room' ? d.roomMap?.[g.id] : d?.sameId;
  return id && fam.some((v) => v.id === id) ? id : fam[0]?.id ?? '';
};
const after = (fam: Version[], id: string) => fam[(Math.max(0, fam.findIndex((v) => v.id === id)) + 1) % fam.length].id;

/** A click on a pair's letter (“The same version”): that pair moves on to the next version. One version
 *  for everyone becomes one for each pair, the others keeping the version they had. */
export function nextRoomVersion(d: Dist | null | undefined, fam: Version[], set: GroupSet, groupId: string): Dist {
  const now = Object.fromEntries(set.groups.map((g) => [g.id, roomVersion(d, fam, g)]));
  return { ...(d ?? {}), mode: 'room', groupSetId: set.id, roomMap: { ...now, [groupId]: after(fam, now[groupId] ?? fam[0].id) } };
}
/** A click on a learner's letter (“You choose”): that learner moves on to the next version. Only versions
 *  other than the first are kept, so a learner who joins later starts with the first. */
export function nextPick(d: Dist | null | undefined, fam: Version[], learnerId: string): Dist {
  const now = d?.picks?.[learnerId], to = after(fam, now && fam.some((v) => v.id === now) ? now : fam[0].id);
  const picks = Object.fromEntries(Object.entries(d?.picks ?? {}).filter(([id, v]) => id !== learnerId && fam.some((x) => x.id === v)));
  return { ...(d ?? {}), mode: 'pick', picks: to === fam[0].id ? picks : { ...picks, [learnerId]: to } };
}
/** Versions no learner has been given yet (“You choose”). */
export const unpicked = (d: Dist | null | undefined, fam: Version[], learners: string[]) => {
  const got = new Set(learners.map((id) => d?.picks?.[id] ?? fam[0]?.id));
  return fam.slice(1).filter((v) => !got.has(v.id)).map((v) => v.id);
};
/** A click on the one letter everyone has: everyone moves on to the next version. */
export const nextSameVersion = (d: Dist | null | undefined, fam: Version[]): Dist => ({ ...(d ?? {}), mode: 'same', sameId: after(fam, d?.sameId && fam.some((v) => v.id === d.sameId) ? d.sameId : fam[0].id) });

/** A click on a partner's letter (“Different versions”): they swap places with the next partner who has
 *  another version, so the two swap versions. Roles follow the order inside the group, so this is the
 *  group's new order; null when everyone in it has the same version. */
export function swapRole(d: Dist | null | undefined, fam: Version[], g: Group, learnerId: string): string[] | null {
  const gets = groupVersions(d, fam, g);
  const at = g.members.indexOf(learnerId);
  if (at < 0) return null;
  for (let step = 1; step < g.members.length; step++) {
    const other = (at + step) % g.members.length;
    if (gets[g.members[other]] === gets[learnerId]) continue;
    const next = [...g.members];
    [next[at], next[other]] = [next[other], next[at]];
    return next;
  }
  return null;
}

/** Versions no one gets, the way they are shared out now. */
export function unusedVersions(d: Dist | null | undefined, fam: Version[], set: GroupSet | undefined): string[] {
  if (fam.length < 2 || !set || !(d?.mode === 'role' || d?.mode === 'room')) return [];
  const used = new Set(set.groups.flatMap((g) => Object.values(groupVersions(d, fam, g))));
  // Learners who aren't in a group get the first version.
  used.add(fam[0].id);
  return fam.filter((v) => !used.has(v.id)).map((v) => v.id);
}

// Who works together ------------------------------------------------------------------------------

/**
 * What saving “Who works together” writes on a task's first version.
 * The teacher's own choice also moves who sees the task and its versions to the same groups. When the pane
 * fills in a grouping by itself (a task done in pairs or groups with none saved yet), only the grouping is
 * saved: who sees the task stays as the teacher set it, and versions given by pair or partner move only when
 * their own grouping is no longer one of the class's. `setIds` are the class's groupings.
 */
export function groupingPatch(main: { audience?: Audience | null; dist?: Dist | null }, id: string, byTeacher: boolean, setIds: string[]): { grouping: string; audience?: Audience; dist?: Dist } {
  const a = main.audience;
  const d = main.dist;
  const out: { grouping: string; audience?: Audience; dist?: Dist } = { grouping: id };
  if (byTeacher && a && a.mode === 'groups' && a.groupSetId !== id) out.audience = { ...a, groupSetId: id, groupIds: [] };
  if (d && (d.mode === 'room' || d.mode === 'role') && d.groupSetId !== id && (byTeacher || !setIds.includes(d.groupSetId ?? ''))) out.dist = { ...d, groupSetId: id, roomMap: {} };
  return out;
}
/** Whether the pane has anything to fill in for this grouping: a version with no grouping saved, or versions
 *  given by pair or partner in a grouping that is gone. */
export const groupingToFill = (fam: { grouping?: string | null }[], d: Dist | null | undefined, id: string, setIds: string[]) =>
  !fam.every((f) => f.grouping === id) || !!groupingPatch({ dist: d }, id, false, setIds).dist;

/** “Ana and Ken”, “Ana, Ken and Leo”, “Ana, Ken and 2 more”. */
/** `everyone`: the class, so two learners with the same first name can be told apart (“Ali D. and Can”). */
export function namesLine(names: string[], everyone: string[] = names): string {
  const n = names.map((x) => shortName(x, everyone));
  if (n.length <= 1) return n[0] ?? '';
  if (n.length <= 3) return `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
  return `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`;
}
/** A grouping of twos (a three is fine when the class is odd) is “pairs”; bigger ones are “groups”. */
export const isPairs = (set: GroupSet | undefined) => !!set && set.groups.length > 0 && set.groups.filter((g) => g.members.length > 2).length <= 1 && set.groups.every((g) => g.members.length <= 3);
/** The same groups, with their learners dealt out again at random. Ids and names stay, so each pair keeps its version. */
export function shuffleGroups(groups: Group[], random: () => number = Math.random): Group[] {
  const pool = groups.flatMap((g) => g.members);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  let at = 0;
  return groups.map((g) => ({ ...g, members: pool.slice(at, (at += g.members.length)) }));
}
