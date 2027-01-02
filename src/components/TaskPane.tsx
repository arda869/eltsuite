import { tapWords } from '../lib/tapWords';
import { useBackCloses } from '../lib/touch';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { Chevron } from './Chevron';
import { Avatar } from './avatars';
import { useClassAvatars } from '../lib/avatars';
import { definedFields } from '../lib/definedFields';
import { addGroupSet, autoGroups, familyOf, hereOr, saveGroupSet, type Dist, type GroupSet } from '../lib/groups';
import { PickWhoDraws } from './PickPlay';
import { caughtLabel, caughtTip, keepCaught } from '../lib/caughtChoice';
import { recordingsIn, withCaught } from '../lib/caughtParts';
import { interactionOf, interactionRule, ownVersionsLine, type Interaction } from '../lib/interaction';
import { hasShortForms, questionIds, questionAcceptsTypedAnswer, questionSpellingOverride, testsForms, withQuestionSpellingOverride, withTestsForms } from '../lib/questions';
import { isLevel } from '../lib/identity';
import { setTaskGroups } from '../lib/teachCopies';
import { nameList } from '../lib/roomPlan';
import { groupVersions, groupingToFill, inEachGroup, isPairs, namesLine, nextPick, nextRoomVersion, nextSameVersion, roomVersion, rolesOf, shuffleGroups, swapRole, typedQuestions, unpicked, unusedVersions, versionLetters, versionName, versionWayOf, type PaneParts, type VersionWay } from '../lib/taskPane';
import { setTaskFlags, type Task } from '../lib/tasks';
import { setTaskWay } from '../lib/teachCopies';
import { isOpen, saysPairs, sketchOf, suggestionFor } from '../lib/interactionChoice';
import { InEachGroup, InteractionChoice } from './InteractionChoice';
import { tr } from '../lib/terms';
import { tell } from '../lib/ask';
import './task-pane.css';
import '../editor/lesson-editor-shell.css';

// The pane beside a lesson's task. No tabs: in a lesson taught live it is “Teach live” (Interaction, who
// works together, the versions partners get, then Checking); in self-practice only Checking, with Test last in it; an older exam has its own part;
// in the Paper view only how the task prints (lib/taskPane.ts decides). “On paper” is last, in the same place in both views.
// Every choice is the same picker, like a sharing window: an icon, the choice, one line that says what
// learners get, and one list to choose from.

type Person = { id: string; name: string };

const svg = (inner: ReactNode, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{inner}</svg>
);
export const ICON = {
  own: svg(<><circle cx="12" cy="8" r="3.6" /><path d="M4.8 20c1-3.9 3.8-5.9 7.2-5.9s6.2 2 7.2 5.9" /></>),
  groups: svg(<><circle cx="8" cy="9" r="3.2" /><circle cx="16" cy="9" r="3.2" /><path d="M2 19.5c.8-3.3 3.1-5 6-5 1.600 0 3 .5 4 1.500 1-1 2.400-1.500 4-1.500 2.900 0 5.200 1.700 6 5" /></>),
  different: svg(<><rect x="3.5" y="6.5" width="11" height="13" rx="2" /><path d="M9.5 6.5V5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-4" /><path d="M7 15.500l2-5 2 5M7.700 14h2.600" /></>),
  same: svg(<><rect x="5" y="4.5" width="14" height="15" rx="2" /><path d="M9.500 15.500l2.500-6.500 2.500 6.500M10.400 13.300h3.200" /></>),
  pick: svg(<><circle cx="9" cy="8" r="3.4" /><path d="M3 19.500c.8-3.500 3-5.300 6-5.300 1.200 0 2.300.3 3.200.8" /><path d="M14.500 17l2.300 2.300 4.200-4.600" /></>),
  random: svg(<><path d="M3 7h3.500c3.500 0 5.500 10 9 10H21" /><path d="M3 17h3.500c1.300 0 2.400-1.400 3.400-3.200M14 8.600c.5-.9 1-1.600 1.500-1.600H21" /><path d="M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500" /></>),
  show: svg(<path d="M5 12.5l4.500 4.500L19 7.500" />),
  retry: svg(<><path d="M19 12a7 7 0 1 1-2.100-5" /><path d="M19 4v4h-4" /></>),
  none: svg(<path d="M6 12h12" />),
};
const TICK = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500" /></svg>
);

export type Choice<T extends string> = { v: T; name: string; what: string; icon?: ReactNode; /** Why this one can't be chosen: shown in place of `what`, greyed out. */ off?: string };

/**
 * One picker for every choice in the pane. The button says the choice; the list (a listbox) has each
 * choice with its icon and one line; the chosen one is ticked; one that makes no sense here is greyed
 * out with its reason. Arrow keys, Home, End, Enter and Escape work, and focus goes back to the button.
 * `fixed`: there is nothing to choose, so the name and this sentence, with no list.
 * `small`: only the button, for a picker at the end of a heading (the class's groupings).
 */
export function ChoicePicker<T extends string>({ label, value, options, onChange, fixed, small, tile, disabled }: { label: string; value: T; options: Choice<T>[]; onChange: (v: T) => void; fixed?: string; small?: boolean; tile?: ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.v === value) ?? options[0];
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  useBackCloses(open, close);
  useEffect(() => {
    if (!open) return;
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? []);
    (rows.find((r) => r.getAttribute('aria-selected') === 'true') ?? rows[0])?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: 'nearest' });
    const away = (e: PointerEvent) => { if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])'));
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const go = (to: number) => { e.preventDefault(); rows[(to + rows.length) % rows.length]?.focus(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(rows.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.click(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
  };
  const pick = (o: Choice<T>) => { if (o.off) return; close(); if (o.v !== value) onChange(o.v); };
  const one = !!fixed || options.length < 2;
  const trigger = one ? (
    <span className={'tp-pick is-fixed' + (small ? ' is-small' : '')}>{cur?.name}</span>
  ) : (
    <button ref={button} type="button" className={'tp-pick' + (small ? ' is-small' : '') + (open ? ' is-open' : '')} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid : undefined} aria-label={`${label}: ${cur?.name ?? ''}`} disabled={disabled}
      onClick={() => setOpen((v) => !v)}
      onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); } }}>
      <span>{cur?.name}</span><Chevron open={open} size={14} className="tp-chev" />
    </button>
  );
  const menu = open && (
    <div ref={list} id={uid} className={'tp-menu' + (options.length > 6 ? ' is-long' : '')} role="listbox" aria-label={label} onKeyDown={keys}>
      {options.map((o) => (
        <div key={o.v} role="option" tabIndex={-1} aria-selected={o.v === value} aria-disabled={o.off ? true : undefined} className={'tp-opt' + (o.v === value ? ' is-on' : '') + (o.off ? ' is-off' : '')} onClick={() => pick(o)}>
          {o.icon && <span className="tp-tile" aria-hidden="true">{o.icon}</span>}
          <span className="tp-opt-text"><b>{o.name}</b>{(o.off ?? o.what) && <span>{o.off ?? o.what}</span>}</span>
          {o.v === value && <span className="tp-tick">{TICK}</span>}
        </div>
      ))}
    </div>
  );
  if (small) return <>{trigger}{menu}</>;
  return (
    <div className="tp-row">
      <span className="tp-tile" aria-hidden="true">{tile ?? cur?.icon}</span>
      <span className="tp-main">
        {trigger}
        {(fixed ?? cur?.what) && <span className="tp-sub">{fixed ?? cur?.what}</span>}
      </span>
      {menu}
    </div>
  );
}

const CHECKS: Choice<'reveal' | 'retry' | 'none'>[] = [
  { v: 'reveal', name: 'Show answers', what: 'Learners see the correct answers after they check.', icon: ICON.show },
  { v: 'retry', name: 'Try again', what: 'Learners see which answers are wrong and try those again.', icon: ICON.retry },
  { v: 'none', name: 'No checking', what: 'Answers are saved for you to see. Learners don’t check them.', icon: ICON.none },
];

/** A PDF given to the class is checked once, when it is handed in, and the right answers are never shown (src/pdf/given). */
const GIVEN_CHECKS: Choice<'told' | 'quiet'>[] = [
  { v: 'told', name: 'Show what’s right', what: 'When learners hand in, they see which of their answers are right. They don’t see the correct answers.', icon: ICON.show },
  { v: 'quiet', name: 'No checking', what: 'When learners hand in, they don’t see which of their answers are right. You do.', icon: ICON.none },
];

export type TaskPaneProps = {
  parts: PaneParts;
  /** A lesson that is taught live: the pane is “Teach live”. */
  live: boolean;
  /** A lesson file (My Files): no class, so no groups. */
  file: boolean;
  /** The grouping chosen in the Teach live bar, if any: a task with none of its own starts from it. */
  liveGrouping?: string | null;
  classId: string;
  itemId: string;
  task: Task;
  tasks: Task[];
  /** The open task as it is being edited, with its answers. */
  content: JSONContent;
  sets: GroupSet[];
  roster: Person[];
  /** Taught now: the learners who are here, whom new pairs and groups are made from. */
  here?: string[];
  onOpenGroups: (start?: string) => void;
  /** Makes Version B of a task that has only one. `partners`: each person in a group gets one of the two. */
  onMakeVersion?: (partners?: boolean) => void;
  /** Deletes every version but the first, after asking. */
  onOneVersion?: () => void;
  /** Opens a version of the task. */
  onOpenVersion?: (id: string) => void;
  /** Version B, C… is open: what can make it easier than the first in one press. */
  easier?: { fewer?: () => void; wordBox?: () => void };
  classChecksSpelling: boolean;
  /** Saves the task's content with a question's spelling setting changed. */
  onContent: (content: JSONContent) => void;
  exam?: ReactNode;
  /** A PDF given to the class: whether learners are told which of their answers are right. */
  given?: { quiet: boolean; set: (quiet: boolean) => void };
  /** The whole self-practice is a test: there is no Checking to choose, only whether the score shows with the results. */
  isTest?: boolean;
  /** About how long the task takes (editor/LessonTime.tsx). */
  time?: ReactNode;
  /** How the task prints (PaperSettings.tsx). */
  paper?: ReactNode;
  before?: ReactNode;
  /** Taught now: nothing is suggested. */
  teaching?: boolean;
  /** The task's title and instruction as they are being written: what they ask for is compared with the Interaction. */
  title?: string;
  instruction?: string;
};

export function TaskPane({ parts, live, file, liveGrouping, classId, itemId, task, tasks, content, sets, roster, here, onOpenGroups, onMakeVersion, onOneVersion, onOpenVersion, easier, classChecksSpelling, onContent, exam, given, isTest, time, paper, before, title, instruction, teaching }: TaskPaneProps) {
  const fam = familyOf(tasks, task);
  const main = fam[0] ?? task;
  const d: Dist = main.dist ?? { mode: 'same', sameId: main.id };
  const rule = interactionRule(content);
  const way = interactionOf({ interaction: task.interaction ?? main.interaction, content });
  const share = versionWayOf(d);
  // Who works together: needed for pairs and groups, and for versions given to partners or pairs.
  // Nobody has chosen yet: nothing is ticked, and there are no groups to choose.
  const open = isOpen(main);
  const inGroups = (parts.interaction && !open && way === 'groups') || (parts.versions && (d.mode === 'role' || d.mode === 'room'));
  const saved = sets.find((s) => s.id === main.grouping) ?? (d.mode === 'role' || d.mode === 'room' ? sets.find((s) => s.id === d.groupSetId) : undefined);
  // The same order the server uses: the task's own grouping, then the one chosen in the Teach live bar.
  const set = file ? undefined : saved ?? sets.find((s) => s.id === liveGrouping) ?? sets[0];
  const failed = () => void tell('We couldn’t save your changes. Check your connection and try again.');
  const setDist = (next: Dist) => setTaskFlags(classId, itemId, main.id, { dist: definedFields(next) }).catch(failed);

  // One grouping a task: the teacher choosing it also moves who sees the task and its versions to the same
  // groups. Filled in by the pane itself (byTeacher false), only the grouping is saved (groupingPatch).
  const pickGrouping = (id: string, byTeacher = true) => setTaskGroups(classId, itemId, fam.length ? fam : [main], id, sets.map((s) => s.id), byTeacher).catch(failed);
  // What the pane shows is what is saved: a task done in groups with no grouping chosen yet takes the one
  // chosen in the Teach live bar, or the class's first, so the rooms learners get are the pairs listed here.
  const whoId = useId();
  const kept = useRef('');
  useEffect(() => {
    if (!inGroups || !set) return;
    if (!groupingToFill(fam, d, set.id, sets.map((s) => s.id))) return;
    const mark = `${task.id}:${set.id}`;
    if (kept.current === mark) return;
    kept.current = mark;
    // Not the teacher's choice: who sees the task is left as it is.
    void pickGrouping(set.id, false);
  });

  const letters = versionLetters(fam);
  const lettered = fam.every((f) => /^[A-Z]$/.test(letters[f.id]) && versionName(f) === `Version ${letters[f.id]}`);
  const pairs = isPairs(set) || !set;
  const byLevel = fam.some((f) => isLevel(f.variant)), chipOf = (id: string) => (byLevel ? versionName(fam.find((f) => f.id === id) ?? main) : letters[id]);
  const tint = (id: string) => (byLevel ? 'named ' : '') + 'tp-v v' + (Math.max(0, fam.findIndex((f) => f.id === id)) % 4);
  const nameOf = (id: string) => roster.find((r) => r.id === id)?.name ?? '';
  // Names keep their place in a row; the letters beside them are what changes.
  const byName = (ids: string[]) => [...ids].sort((x, y) => nameOf(x).localeCompare(nameOf(y)));

  // “The same version” is one for each pair when the task is done in pairs, else one for everyone.
  const perPair = !file && (d.mode === 'room' || (parts.interaction && way === 'groups' && !!set));
  const versionChoices: Choice<VersionWay>[] = [
    { v: 'role', name: 'Different versions', what: lettered ? `Partners get ${namesLine(fam.map((f) => letters[f.id]))} and have to talk to complete the task.` : 'Partners get different versions and have to talk to complete the task.', icon: ICON.different },
    { v: 'same', name: 'The same version', what: perPair ? (pairs ? 'Each pair works on one version.' : 'Each group works on one version.') : tr('Everyone works on one version.'), icon: ICON.same },
    { v: 'pick', name: 'You choose', what: tr('You choose the version that suits each learner.'), icon: ICON.pick },
    { v: 'choose', name: tr('Learners choose'), what: tr('Each learner chooses a version when they open the task.'), icon: ICON.own },
    { v: 'random', name: 'Mixed at random', what: tr('Each learner gets one version. The class is split evenly.'), icon: ICON.random },
  ];
  const pickShare = (to: VersionWay) => {
    if (to === 'role') return setDist({ ...d, mode: 'role', groupSetId: set?.id ?? d.groupSetId, roleMap: rolesOf(d, fam) });
    if (to === 'same') return setDist(parts.interaction && way === 'groups' && set ? { ...d, mode: 'room', groupSetId: set.id, roomMap: d.groupSetId === set.id ? d.roomMap ?? {} : {} } : { ...d, mode: 'same', sameId: d.sameId ?? main.id });
    return setDist({ ...d, mode: to });
  };
  const unused = parts.versions ? unusedVersions(d, fam, set) : [];
  const ownVersions = ownVersionsLine(content);
  // An activity that is better with more than two starts with groups of about that many.
  const many = (rule.size ?? 2) > 2, groupsOf = roster.length / Math.max(1, Math.round(roster.length / (rule.size ?? 2)));
  // Different versions in a group with more learners than versions: the letters come round again.
  const repeats = parts.versions && d.mode === 'role' && !!set && set.groups.some((g) => g.members.length > rolesOf(d, fam).length);
  const everyone = roomVersion(d, fam, { id: '', name: '', members: [] });

  const setInteraction = (to: Interaction) => {
    void setTaskWay(classId, itemId, fam, to, { file, sets, learners: roster.map((r) => r.id), here, liveSet: liveGrouping }).catch(failed);
  };

  // Another way may work better: one line says so, with a button for each answer. Nothing changes by itself.
  const inPairs = saysPairs(inGroups && !open ? set : null, instruction ?? task.instructions);
  const now = { ...main, title: title ?? task.title, instructions: instruction ?? task.instructions, content };
  const suggestion = parts.interaction && !open && !teaching && !task.exam ? suggestionFor(now, way) : null;
  const changeTo = (to: Interaction) => {
    setInteraction(to);
    if (!suggestion || to !== suggestion.way || to !== 'groups') return;
    const fits = sets.find((s) => (suggestion.pairs ? isPairs(s) : !isPairs(s)));
    if (!file && fits && fits.id !== set?.id) void pickGrouping(fits.id, false);
  };
  const keepIt = () => void setTaskFlags(classId, itemId, main.id, { interaction: way, interactionBy: 'teacher', interactionNote: { ...(main.interactionNote ?? {}), kept: sketchOf(now) } }).catch(failed);

  // What each person in a group has: worked out from the versions, so choosing makes them or takes them out.
  const each = inEachGroup(content, main, fam.length);
  const chooseEach = (to: 'same' | 'different') => {
    if (to === 'same') return onOneVersion?.();
    if (fam.length < 2) return onMakeVersion?.(true);
    return void setDist({ ...d, mode: 'role', groupSetId: set?.id ?? d.groupSetId, roleMap: rolesOf(d, fam) });
  };
  const eachNow = parts.interaction && !open && way === 'groups' && !task.exam && (
    <InEachGroup has={each.has} fact={each.fact} onChange={teaching || !onMakeVersion ? undefined : chooseEach}>
      {!teaching && fam.length > 1 && each.has === 'different' && <>
        <p>Change what each one sees. They’ll need to talk to finish.</p>
        <div className="tp-acts" role="group" aria-label="Open a version">{fam.map((f) => <button key={f.id} type="button" className="tp-btn" aria-pressed={f.id === task.id} onClick={() => { if (f.id !== task.id) onOpenVersion?.(f.id); }}>{versionName(f)}</button>)}</div>
      </>}
    </InEachGroup>
  );

  // Who works together, straight under the choice that needs it.
  const togetherNow = inGroups && (
    <div className="tp-who">
      <div className="tp-who-head">
        <span id={whoId}>Who works together</span>
        {set && <ChoicePicker small label={tr('Who works together')} value={set.id} onChange={(id) => void pickGrouping(id)} options={sets.map((s) => ({ v: s.id, name: s.name, what: `${s.groups.length} ${isPairs(s) ? (s.groups.length === 1 ? 'pair' : 'pairs') : s.groups.length === 1 ? 'group' : 'groups'}`, icon: ICON.groups }))} />}
      </div>
      {file ? (
        <p className="tp-note">You choose groups after you add this lesson to a class.</p>
      ) : !set ? (
        <>
          <p className="tp-note">{roster.length < 2 ? many ? tr('No learners yet. Share your class code to add them.') : tr('No learners to pair yet. Share your class code to add them.') : many ? tr('No groups yet. Make them now, or learners are put in groups when the task opens.') : tr('No pairs yet. Make them now, or learners are put in pairs when the task opens.')}</p>
          <div className="tp-acts">
            <button type="button" className="tp-btn" disabled={roster.length < 2} onClick={() => void addGroupSet(classId, many ? { name: 'Groups', groups: autoGroups(hereOr(here, roster.map((r) => r.id)), Math.floor(groupsOf), 'Group') } : { name: 'Pairs', groups: autoGroups(hereOr(here, roster.map((r) => r.id)), 2, 'Pair') }).then((ref) => pickGrouping(ref.id)).catch(failed)}>{many ? 'Make groups' : 'Make pairs'}</button>
          </div>
        </>
      ) : (
        <>
          <ul className="tp-groups" aria-labelledby={whoId}>
            {set.groups.filter((g) => g.members.length).map((g) => (
              <GroupRow key={g.id} members={byName(g.members)} nameOf={nameOf} everyone={roster.map((r) => r.name)} chips={!parts.versions ? null : d.mode === 'role' ? (() => {
                const gets = groupVersions(d, fam, g);
                return byName(g.members).map((m) => (
                  <button key={m} type="button" className={tint(gets[m])} aria-label={`${nameOf(m)}: ${versionName(fam.find((f) => f.id === gets[m]) ?? main)}. Change it`} title={`${nameOf(m).split(' ')[0]}: click to change`}
                    onClick={() => { const next = swapRole(d, fam, g, m); if (next) void saveGroupSet(classId, set.id, { groups: set.groups.map((x) => (x.id === g.id ? { ...x, members: next } : x)) }).catch(failed); }}>{chipOf(gets[m])}</button>
                ));
              })() : share === 'pick' ? (() => {
                const gets = groupVersions(d, fam, g);
                return byName(g.members).map((m) => <PickChip key={m} name={nameOf(m)} fam={fam} gets={gets[m]} onClick={() => void setDist(nextPick(d, fam, m))} />);
              })() : share === 'same' ? (() => {
                const v = roomVersion(d, fam, g);
                return <button type="button" className={tint(v)} aria-label={`${namesLine(g.members.map(nameOf), roster.map((r) => r.name))}: ${versionName(fam.find((f) => f.id === v) ?? main)}. Change it`} title="Click to change" onClick={() => void setDist(nextRoomVersion(d, fam, set, g.id))}>{chipOf(v)}</button>;
              })() : null} />
            ))}
          </ul>
          {(() => {
            const placed = new Set(set.groups.flatMap((g) => g.members));
            const left = roster.filter((r) => !placed.has(r.id));
            return left.length > 0 && <p className="tp-note">{namesLine(left.map((r) => r.name), roster.map((r) => r.name))} {left.length === 1 ? 'isn’t' : 'aren’t'} in a {pairs ? 'pair' : 'group'} yet.</p>;
          })()}
          {repeats && <p className="tp-note">{tr('Some groups have more learners than versions, so two learners get the same one.')}</p>}
          {unused.length > 0 && <p className="tp-note">{nameList(unused.map((id) => versionName(fam.find((f) => f.id === id)!)))} {unused.length === 1 ? 'isn’t' : 'aren’t'} used{d.mode === 'role' ? `: no ${pairs ? 'pair' : 'group'} has enough ${tr('learners')} for ${unused.length === 1 ? 'it' : 'them'}.` : tapWords(' yet. Click a letter to change it.')}</p>}
          <div className="tp-acts">
            <button type="button" className="tp-btn" onClick={() => void saveGroupSet(classId, set.id, { groups: shuffleGroups(set.groups) }).catch(failed)}>Shuffle</button>
            <button type="button" className="tp-btn" onClick={() => onOpenGroups(set.id)}>{pairs ? 'Edit pairs' : 'Edit groups'}</button>
          </div>
          <p className="tp-note tp-foot">{pairs ? 'Pairs' : 'Groups'} belong to the class, so a change here shows in every task that uses them.</p>
        </>
      )}
    </div>
  );

  const typed = typedQuestions(content);
  const changed = typed.filter((q) => questionSpellingOverride(content, q.id)).length;
  // The task's own spelling, question by question: open once it has any, or when the teacher chooses it.
  const [ownSpelling, setOwnSpelling] = useState<{ task: string; open: boolean } | null>(null);
  const spellOwn = ownSpelling?.task === task.id ? ownSpelling.open : changed > 0;
  const spelling = typed.length > 0 && (
    <>
      <ChoicePicker label="Spelling" tile={<span className="tp-tile-text">Aa</span>} value={spellOwn ? 'own' : 'class'} onChange={(v) => {
        setOwnSpelling({ task: task.id, open: v === 'own' });
        if (v === 'class' && changed) onContent(typed.reduce((c, q) => withQuestionSpellingOverride(c, q.id, false), content));
      }} options={[
        { v: 'class', name: classChecksSpelling ? 'Spelling is checked' : 'Spelling isn’t checked', what: 'The same as the rest of your class.' },
        { v: 'own', name: 'Choose by question', what: changed ? `${changed === typed.length ? (typed.length === 1 ? 'This task’s question' : 'All the questions here') : `${changed} of ${typed.length} questions here`} ${classChecksSpelling ? (changed === 1 && typed.length === 1 ? 'doesn’t' : 'don’t') : (changed === 1 && typed.length === 1 ? 'does' : 'do')} check spelling.` : 'Tick the questions that are different from your class.' },
      ]} />
      {spellOwn && (
        <div className="tp-spell">
          <span className="tp-note">{classChecksSpelling ? 'Your class checks spelling. Tick a question to turn spelling help off for its answer.' : 'Your class doesn’t check spelling. Tick a question to turn spelling help on for its answer.'}</span>
          {questionIds(content).map((q, i) => questionAcceptsTypedAnswer(q.type) && (
            <label className="question-spelling-toggle" key={q.id}>
              <input type="checkbox" aria-label={`Override class spelling for question ${i + 1}`} checked={questionSpellingOverride(content, q.id)} onChange={(e) => onContent(withQuestionSpellingOverride(content, q.id, e.target.checked))} />
              <span>Question {i + 1} <small>{q.type.replace('pq:', '')}</small></span>
            </label>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="lesson-settings task-pane">
      {before}
      {live && parts.any && <h2 className="tp-title"><i aria-hidden="true" />Teach live</h2>}
      {!parts.any && !paper && (
        <div className="tp-empty">
          <h3>No settings yet</h3>
          <p>{live ? 'Add a question or an activity to this task to see its settings here.' : 'Add a question with a correct answer to see its settings here.'}</p>
        </div>
      )}
      <div className="lesson-settings__panel">
        {(parts.interaction || parts.versions) && (
          <section className="lesson-setting" data-setting="who">
            <h3>{parts.interaction ? 'Interaction' : 'Versions'}</h3>
            {parts.interaction && (
              <InteractionChoice content={content} value={open && rule.allowed.length > 1 ? null : way} pairs={inPairs} each={fam.length > 1 && each.has === 'different' ? each.has : null} onChange={changeTo}
                chosenForYou={main.interactionBy === 'auto' ? main.interactionNote?.why ?? '' : undefined} suggestion={suggestion} onKeep={keepIt} />
            )}
            {eachNow}
            {parts.interaction && togetherNow}
            {/* A pack of cards: the class has one pile, so who may draw from it. */}
            {parts.interaction && !open && way === 'class' && <PickWhoDraws content={content} onChange={onContent} />}
            {/* Cue cards and Spot the difference hold their versions themselves, one for each partner. */}
            {parts.interaction && !parts.versions && ownVersions && !eachNow && (
              <ChoicePicker label="Versions" value="role" onChange={() => {}} fixed={tr(ownVersions)} options={versionChoices.filter((c) => c.v === 'role')} />
            )}
            {parts.versions && (file ? (
              <ChoicePicker label="Versions" value="same" onChange={() => {}} fixed={tr('Everyone works on one version. In a class, partners can have different versions.')} options={versionChoices.filter((c) => c.v === 'same')} />
            ) : (
              <ChoicePicker label="Versions" value={share} onChange={(v) => void pickShare(v)} options={versionChoices} />
            ))}
            {parts.versions && share === 'pick' && !file && !(inGroups && set) && <GiveVersions d={d} fam={fam} roster={roster} onChange={(next) => void setDist(next)} />}
            {parts.versions && share === 'same' && !(inGroups && set) && (
              <div className="tp-everyone">
                <span>{tr('Everyone gets')}</span>
                <button type="button" className={tint(everyone)} aria-label={`${tr('Everyone gets')} ${versionName(fam.find((f) => f.id === everyone) ?? main)}. Change it`} title="Click to change" onClick={() => void setDist(nextSameVersion(d, fam))}>{chipOf(everyone)}</button>
              </div>
            )}
            {/* The open version began as a copy of the first: two quick ways to make it easier. */}
            {parts.versions && d.mode !== 'role' && (easier?.fewer || easier?.wordBox) && (
              <div className="tp-another">
                <div className="tp-who-head"><span>Make {versionName(task)} easier</span></div>
                <div className="tp-acts">
                  {easier.fewer && <button type="button" className="tp-btn" onClick={easier.fewer}>Fewer questions</button>}
                  {easier.wordBox && <button type="button" className="tp-btn" onClick={easier.wordBox}>Add a word box</button>}
                </div>
              </div>
            )}
            {/* One learner needs something easier: the way in, before there is a second version. */}
            {parts.interaction && !parts.versions && !ownVersions && fam.length === 1 && !file && onMakeVersion && (
              <div className="tp-another">
                <div className="tp-who-head"><span>{tr('For some learners only')}</span></div>
                <p className="tp-note">{tr('Make an easier or a different version, then choose who gets it.')}</p>
                <div className="tp-acts"><button type="button" className="tp-btn" onClick={() => onMakeVersion()}>Make Version B</button></div>
              </div>
            )}
            {!parts.interaction && togetherNow}
          </section>
        )}
        {parts.listening && (
          <section className="lesson-setting" data-setting="listening">
            <h3>Listening</h3>
            <label className="tp-row tp-switch">
              <span className="tp-tile" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4.5" height="6" rx="1.6" /><rect x="16.5" y="14" width="4.5" height="6" rx="1.6" /></svg></span>
              <span className="tp-main">
                <span className="tp-label">{caughtLabel()}</span>
                <span className="tp-sub">{caughtTip()}</span>
              </span>
              <input type="checkbox" className="switch" checked={recordingsIn(content).every((x) => x.caught)} onChange={(e) => { keepCaught(e.target.checked); onContent(withCaught(content, e.target.checked)); }} />
            </label>
          </section>
        )}
        {(parts.checking || parts.test) && (
          <section className="lesson-setting" data-setting="check">
            <h3>Checking</h3>
            {parts.checking && given && <ChoicePicker label="Checking" value={given.quiet ? 'quiet' : 'told'} onChange={(v) => given.set(v === 'quiet')} options={GIVEN_CHECKS} />}
            {parts.checking && !isTest && !given && <ChoicePicker label="Checking" value={task.afterCheck ?? 'reveal'} onChange={(afterCheck) => void setTaskFlags(classId, itemId, task.id, { afterCheck }).catch(failed)} options={CHECKS.map((c) => ({ ...c, what: tr(c.what) }))} />}
            {parts.checking && !given && (isTest || task.afterCheck !== 'none') && (
              <label className="tp-row tp-switch">
                <span className="tp-tile" aria-hidden="true"><span className="tp-tile-text">4/5</span></span>
                <span className="tp-main">
                  <span className="tp-label">Show the score</span>
                  <span className="tp-sub">{tr(isTest ? 'Learners see how many they got right, after you release the results.' : 'Learners see how many they got right.')}</span>
                </span>
                <input type="checkbox" className="switch" checked={task.showScore !== false} onChange={() => void setTaskFlags(classId, itemId, task.id, { showScore: task.showScore === false }).catch(failed)} />
              </label>
            )}
            {(hasShortForms(content) || testsForms(content)) && (
              <label className="tp-row tp-switch">
                <span className="tp-tile" aria-hidden="true"><span className="tp-tile-text">I’m</span></span>
                <span className="tp-main">
                  <span className="tp-label">Short and long forms</span>
                  <span className="tp-sub">{testsForms(content) ? 'Only the form in your answer is right.' : '“I’m” and “I am” are both right in a gap.'}</span>
                </span>
                <input type="checkbox" className="switch" aria-label="Short and long forms are both right" checked={!testsForms(content)} onChange={(e) => onContent(withTestsForms(content, !e.target.checked))} />
              </label>
            )}
            {spelling}
            {parts.test && exam}
          </section>
        )}
        {!parts.checking && !parts.test && parts.spelling && (
          <section className="lesson-setting" data-setting="spelling">
            <h3>Spelling</h3>
            {spelling}
          </section>
        )}
        {parts.exam && exam && <section className="lesson-setting" data-setting="exam">{exam}</section>}
        {time}
        {paper}
      </div>
    </div>
  );
}

// “You choose”: a learner's version, changed with a click.
function PickChip({ name, fam, gets, onClick }: { name: string; fam: Task[]; gets: string; onClick: () => void }) {
  const at = Math.max(0, fam.findIndex((f) => f.id === gets)), named = fam.some((f) => isLevel(f.variant)); // “Supported” says more than S
  return <button type="button" className={(named ? 'named ' : '') + 'tp-v v' + (at % 4)} aria-label={`${name}: ${versionName(fam[at])}. Change it`} title={`${name.split(' ')[0]}: click to change`} onClick={onClick}>{named ? versionName(fam[at]) : versionLetters(fam)[fam[at].id]}</button>;
}

/** Every learner with the version the teacher gives them: a click on a letter moves on to the next one.
 *  In the task pane and in “Who sees this”. */
export function GiveVersions({ d, fam, roster, onChange }: { d: Dist; fam: Task[]; roster: Person[]; onChange: (next: Dist) => void }) {
  const id = useId();
  if (!roster.length) return <p className="tp-note">{tr('No learners yet. Share your class code to add them.')}</p>;
  const people = [...roster].sort((x, y) => x.name.localeCompare(y.name)), none = unpicked(d, fam, roster.map((r) => r.id));
  const gets = groupVersions(d, fam, { id: '', name: '', members: roster.map((r) => r.id) });
  const names = none.map((v) => versionName(fam.find((f) => f.id === v)!));
  return (
    <div className="tp-who">
      <div className="tp-who-head"><span id={id}>Who gets which</span></div>
      <p className="tp-note">{tapWords(fam.some((f) => isLevel(f.variant)) ? 'Click a version to change it.' : 'Click a letter to change it.')}</p>
      <ul className="tp-groups" aria-labelledby={id}>
        {people.map((p) => <GroupRow key={p.id} members={[p.id]} nameOf={() => p.name} everyone={people.map((x) => x.name)} chips={<PickChip name={p.name} fam={fam} gets={gets[p.id]} onClick={() => onChange(nextPick(d, fam, p.id))} />} />)}
      </ul>
      {/* Under the list and always there, so the list stays still when this changes. */}
      <p className="tp-note tp-none" role="status">{none.length ? `Nobody has ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]} yet.` : ''}</p>
    </div>
  );
}

// A learner with no picture yet: their initials on one of six colours, always the same one for them.
const FACE = ['#b5574a', '#2f7473', '#4d6aa3', '#a8502f', '#7a5a9a', '#52702f'];
const hash = (id: string) => [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
const initials = (name: string) => (name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') || '?').toUpperCase();

// One group: its learners' pictures, their first names, and the versions they get.
function GroupRow({ members, nameOf, everyone, chips }: { members: string[]; /** Everyone’s names, so two called Ali are told apart. */ everyone: string[]; nameOf: (id: string) => string; chips?: ReactNode }) {
  const { byLearner } = useClassAvatars();
  return (
    <li className="tp-group">
      <span className="tp-faces" aria-hidden="true">
        {members.slice(0, 4).map((m) => <span key={m} className="tp-face">{byLearner[m] ? <Avatar k={byLearner[m]} name={nameOf(m) || '?'} size={26} /> : <span className="tp-initials" style={{ background: FACE[hash(m) % FACE.length] }}>{initials(nameOf(m))}</span>}</span>)}
      </span>
      <span className="tp-names" title={members.map(nameOf).join(', ')}>{namesLine(members.map(nameOf), everyone)}</span>
      {chips && <span className="tp-vs">{chips}</span>}
    </li>
  );
}
