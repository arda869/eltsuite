import type { MenuItem } from '../components/ContextMenu';

// A lesson has one menu: in its class, in its own bar, in My Files, in Lessons, on Home and on a phone. This is its only list
// of names, icons and order. Each place says what it can do there; what it leaves out isn't shown.

const ROWS = {
  open: ['Open', 'fullscreen'], newTab: ['Open in a new tab', 'open'], star: ['Star', 'star'], unstar: ['Remove star', 'star'], details: ['Details', 'info'], toClassPage: ['Go to the class', 'classes'],
  // Its place in the class: who sees it, and when it is.
  show: ['Show to learners', 'eye'], hide: ['Hide from learners', 'hide'], lock: ['Lock', 'lock'], unlock: ['Unlock', 'unlock'],
  setDate: ['Set a date', 'calendar'], changeDate: ['Change the date', 'calendar'], setDue: ['Set a due date', 'calendar'], changeDue: ['Change the due date', 'calendar'],
  share: ['Share…', 'person'], learnersLink: ['Copy link for learners', 'link'], fileLink: ['Copy link', 'link'],
  rename: ['Rename', 'rename'], type: ['Change type…', 'sync'], copy: ['Make a copy', 'copyall'], copyAs: ['Copy as another type…', 'copyall'],
  // A file goes into a class; a class's lesson goes into another one.
  toMine: ['Copy to My Files', 'copyall'], toClass: ['Add to a class…', 'classes'], toOtherClass: ['Copy to another class…', 'classes'],
  topic: ['Move to topic…', 'folder'], folder: ['Move to…', 'folder'], inFiles: ['Show in My Files', 'folder'], up: ['Move up', 'moveUp'], down: ['Move down', 'moveDown'],
  results: ['Results', 'answers'], recap: ['Lesson recap…', 'notebook'], print: ['Print…', 'print'], plan: ['Print the lesson plan…', 'board'], slides: ['PowerPoint…', 'present'], offline: ['Download to use without the internet', 'import'],
  bin: ['Recently deleted…', 'trash'], remove: ['Delete', 'trash'],
} as const;
export type LessonDo = keyof typeof ROWS;
const GROUPS: LessonDo[][] = [
  ['open', 'newTab', 'star', 'unstar', 'details', 'toClassPage'],
  ['show', 'hide', 'lock', 'unlock', 'setDate', 'changeDate', 'setDue', 'changeDue'],
  ['share', 'learnersLink', 'fileLink'],
  ['rename', 'type', 'copy', 'copyAs', 'toMine', 'toClass', 'toOtherClass'],
  ['topic', 'folder', 'inFiles', 'up', 'down'],
  ['results', 'recap', 'print', 'plan', 'slides', 'offline'],
  ['bin', 'remove'],
];
/** Every name, in order (test/one-lesson.mjs). */
export const ALL_ROWS: string[] = GROUPS.flat().map((id) => ROWS[id][0]);
type Row = Exclude<MenuItem, 'sep'>;
/** What a row does, or that with why it can't be used now, its key, or its short word when a row is swiped. */
type How = (() => void) | (Partial<Pick<Row, 'disabled' | 'hint' | 'why' | 'swipe'>> & { run: () => void });
export type LessonCan = { [K in LessonDo]?: How | false | null };
export type LessonRow = Row & { do: LessonDo };

/** The menu's rows for what can be done here. `made`: the class lessons made from this file (lib/madeFrom.ts), under its own ways to open. */
export function lessonRows(can: LessonCan): (LessonRow | 'sep')[];
export function lessonRows(can: LessonCan, made: MenuItem[]): MenuItem[];
export function lessonRows(can: LessonCan, made: MenuItem[] = []): MenuItem[] {
  const groups: MenuItem[][] = GROUPS.map((ids) => ids.flatMap((id): LessonRow[] => {
    const how = can[id];
    if (!how) return [];
    const { run, ...more } = typeof how === 'function' ? { run: how } : how, [label, icon] = ROWS[id];
    return [{ do: id, label, icon, ...more, ...(id === 'remove' ? { danger: true } : {}), onClick: run }];
  }));
  groups[0].push(...made);
  return groups.filter((g) => g.length).flatMap((g, i) => (i ? ['sep' as const, ...g] : g));
}
/** A row made elsewhere (a link that may be closed to learners) keeps what it does and its reason, never its own name. */
export const asHow = (r: Pick<Row, 'onClick' | 'disabled' | 'hint' | 'why'> | undefined): How | undefined => r && { run: r.onClick, disabled: r.disabled, hint: r.hint, why: r.why };
type Dated = { type: string; schedule?: { at: number } | null; due?: number | null };
export const dateRow = (i: Dated): LessonDo => (i.type === 'lesson' ? (i.schedule?.at ? 'changeDate' : 'setDate') : i.due ? 'changeDue' : 'setDue');
