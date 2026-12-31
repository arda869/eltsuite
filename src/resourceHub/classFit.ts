// Which of a teacher's classes a Hub activity suits (tracker 3.06, board 16 B–D).
// An editor sets the kinds of class an activity suits (`suits`); the level comes from the activity.
// Without `suits` an editor hasn't checked yet, so the match uses the level only and says so.
import { LEVELS, levelsCovered } from './hubSearch';
import { classProfile, type Ages } from '../../functions/messaging/class-rules.js';

export type HubLearners = 'adults' | 'teens' | 'young';
export type HubSize = 'one' | 'small' | 'large';
export type HubCourse = 'general' | 'business' | 'academic' | 'exam' | 'specific';
/** Each row lists what the activity suits. A row left out (or empty) means any. */
export type HubSuits = { learners?: HubLearners[]; sizes?: HubSize[]; courses?: HubCourse[] };

export const SUIT_ROWS = [
  { key: 'learners', label: 'Learners', options: [['adults', 'Adults'], ['teens', 'Teenagers'], ['young', 'Young learners']] },
  { key: 'sizes', label: 'Class size', options: [['one', 'One-to-one'], ['small', 'Small groups (2–6)'], ['large', 'Classes of 7 or more']] },
  { key: 'courses', label: 'Course', options: [['general', 'General English'], ['business', 'Business English'], ['academic', 'Academic English'], ['exam', 'Exam preparation'], ['specific', 'English for specific purposes']] },
] as const satisfies readonly { key: keyof HubSuits; label: string; options: readonly (readonly [string, string])[] }[];

/** The parts of a class the match reads. */
export type FitClass = {
  id: string; name: string; level?: string; learnerCount?: number; kind?: 'language' | 'training';
  learningProfile?: { courseType?: string; ageGroup?: string };
  ages?: Ages;
};
export type FitActivity = { level: string; suits?: HubSuits | null };
export type Fit = {
  /** yes: it fits. near: only the level is one step off, which Adapt for my class can fix. no: something else doesn't fit. */
  fit: 'yes' | 'near' | 'no';
  /** Why not, in a few words (“Level a little low”). Empty when it fits. */
  reason: string;
  /** The level is one step off and nothing else is in the way: Adapt can make it the class's level. */
  adaptLevel?: string;
  /** An editor hasn't set the kinds of class this suits, so only the level was checked. */
  unchecked: boolean;
};

const LEARNERS_OF: Record<string, HubLearners | undefined> = { Adults: 'adults', Teenagers: 'teens', 'Young learners': 'young' };
const COURSE_OF: Record<string, HubCourse | undefined> = { 'General English': 'general', 'Business English': 'business', 'Academic English': 'academic', 'Exam preparation': 'exam', 'English for specific purposes': 'specific' };
const COURSE_WORDS: Record<HubCourse, string> = { general: 'general English', business: 'business English', academic: 'academic English', exam: 'exam preparation', specific: 'English for specific purposes' };
const LEARNER_WORDS: Record<HubLearners, string> = { adults: 'adults', teens: 'teenagers', young: 'young learners' };

/** How many learners a class has, as a size. Unknown when nobody has joined yet. */
export function sizeOf(count: number | undefined): HubSize | null {
  if (!count || count < 1) return null;
  return count === 1 ? 'one' : count <= 6 ? 'small' : 'large';
}

/** Whether an editor has said which kinds of class an activity suits. */
export const isChecked = (suits: HubSuits | null | undefined): suits is HubSuits => !!suits && typeof suits === 'object';

/** The level line: fits, a step off, or further off. Classes without a level (or “Mixed”) aren't checked. */
function levelFit(activityLevel: string, classLevel: string | undefined): { fit: Fit['fit']; reason: string; adaptLevel?: string } {
  const have = levelsCovered(activityLevel).map(l => LEVELS.indexOf(l as typeof LEVELS[number]));
  const want = levelsCovered(classLevel ?? '').map(l => LEVELS.indexOf(l as typeof LEVELS[number]));
  if (!have.length || !want.length) return { fit: 'yes', reason: '' };
  if (want.some(l => have.includes(l))) return { fit: 'yes', reason: '' };
  const [lo, hi] = [Math.min(...have), Math.max(...have)];
  const [wLo, wHi] = [Math.min(...want), Math.max(...want)];
  const target = LEVELS[wLo];
  if (hi < wLo) return wLo - hi === 1 ? { fit: 'near', reason: 'Level a little low', adaptLevel: target } : { fit: 'no', reason: 'Level too low' };
  return lo - wHi === 1 ? { fit: 'near', reason: 'Level a little high', adaptLevel: LEVELS[wHi] } : { fit: 'no', reason: 'Level too high' };
}

export function classFit(activity: FitActivity, cls: FitClass): Fit {
  const unchecked = !isChecked(activity.suits);
  if (cls.kind === 'training') return { fit: 'no', reason: 'For language classes', unchecked };
  const level = levelFit(activity.level, cls.level);
  const reasons: string[] = [];
  if (!unchecked) {
    const suits = activity.suits as HubSuits;
    const learners = LEARNERS_OF[classProfile(cls)?.ageGroup ?? ''];
    if (learners && suits.learners?.length && !suits.learners.includes(learners)) reasons.push(`Not for ${LEARNER_WORDS[learners]}`);
    const size = sizeOf(cls.learnerCount);
    if (size && suits.sizes?.length && !suits.sizes.includes(size)) {
      reasons.push(size === 'one' ? 'Not for one-to-one'
        : suits.sizes.every(s => s === 'one') ? 'For one-to-one'
          : size === 'small' ? 'Needs 7 or more learners' : 'For small groups');
    }
    const course = COURSE_OF[cls.learningProfile?.courseType ?? ''];
    if (course && suits.courses?.length && !suits.courses.includes(course)) reasons.push(`Not for ${COURSE_WORDS[course]}`);
  }
  if (level.fit === 'yes' && !reasons.length) return { fit: 'yes', reason: '', unchecked };
  if (level.fit === 'near' && !reasons.length) return { fit: 'near', reason: level.reason, adaptLevel: level.adaptLevel, unchecked };
  // A level far off comes first; a level a step off gives way to what Adapt can't change (size, learners, course).
  return { fit: 'no', reason: level.fit === 'no' ? level.reason : reasons[0], unchecked };
}

/** “B1 Tuesday”, “B1 Tuesday and A2 Teens”, “B1 Tuesday, A2 Teens and 2 more”. */
export function classNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export type FitLine = { tone: 'fits' | 'near' | 'no'; text: string; unchecked: boolean; fitting: string[] };

/** The line on an activity card: the class picked first. “Fits B1 Tuesday”, or why not (“B1 Tuesday: level a little high”),
 *  then the other classes it does fit. Null when the teacher has no language class to match. */
export function fitLine(activity: FitActivity, classes: FitClass[], pickedId?: string): FitLine | null {
  const language = classes.filter(c => c.kind !== 'training');
  if (!language.length) return null;
  const picked = language.find(c => c.id === pickedId) ?? language[0];
  const fitting = [picked, ...language.filter(c => c !== picked)].filter(c => classFit(activity, c).fit === 'yes').map(c => c.name);
  const unchecked = !isChecked(activity.suits);
  const mine = classFit(activity, picked);
  if (mine.fit === 'yes') return { tone: 'fits', text: `Fits ${classNames(fitting)}`, unchecked, fitting };
  // The class first, then the reason, so every reason reads the same way: “Marta: not for one-to-one”.
  const why = `${picked.name}: ${mine.reason.charAt(0).toLowerCase()}${mine.reason.slice(1)}`;
  return { tone: mine.fit, text: fitting.length ? `${why} · Fits ${classNames(fitting)}` : why, unchecked, fitting };
}

/** A short description of what an editor checked, for the activity page: “Adults and teenagers · Small groups (2–6), classes of 7 or more”. */
export function suitsSummary(suits: HubSuits | null | undefined): string {
  if (!isChecked(suits)) return '';
  const parts = SUIT_ROWS.map(row => {
    const picked = (suits[row.key] ?? []) as string[];
    const labels = row.options.filter(([v]) => picked.includes(v)).map(([, label]) => label);
    if (!labels.length) return `Any ${row.key === 'learners' ? 'learners' : row.key === 'sizes' ? 'class size' : 'course'}`;
    const list = labels.map((l, i) => i ? l.replace(/^(?!English)\w/, c => c.toLowerCase()) : l);
    return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  });
  return parts.join(' · ');
}

/** Only the known values, in the order of the options; empty rows are dropped. Older or stray values go. */
export function cleanSuits(value: unknown): HubSuits | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const out: HubSuits = {};
  for (const row of SUIT_ROWS) {
    const raw = (value as Record<string, unknown>)[row.key];
    const picked = Array.isArray(raw) ? row.options.map(([v]) => v).filter(v => raw.includes(v)) : [];
    if (picked.length) (out as Record<string, string[]>)[row.key] = picked;
  }
  return out;
}

/** What the match reads from a class, in one line: “B1 · 12 learners · Adults · General English”. */
export function classFacts(cls: FitClass): string {
  const n = cls.learnerCount ?? 0;
  return [cls.level, n ? `${n} ${n === 1 ? 'learner' : 'learners'}` : '', classProfile(cls)?.ageGroup, cls.learningProfile?.courseType].filter(Boolean).join(' · ');
}
