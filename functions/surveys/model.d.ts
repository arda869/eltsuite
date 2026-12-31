export type LessonSurveyType = 'scale' | 'emoji' | 'thumbs' | 'single' | 'multi' | 'rank' | 'text';
export type SurveyType = LessonSurveyType | 'short' | 'number' | 'date' | 'grid' | 'nps' | 'yesno' | 'picture';
export type SurveyRule = { q: string; is: 'is' | 'not' | 'over' | 'under' | 'any' | 'none'; /** The place of a choice, 'other', or the number compared. */ a?: number | 'other' };
export type SurveyCond = { any?: boolean; rules: SurveyRule[] };
export type SurveyPicture = { src: string; alt: string };
/** points: scored questionnaires only, one number for each choice, in the order of the teacher's list. */
export type SurveyQ = {
  id: string; type: SurveyType; prompt: string; options?: string[]; max?: number; low?: string; high?: string; points?: number[];
  help?: string; needed?: boolean; /** “Other…”, with words beside it. */ other?: boolean; /** Choices in a different order for each person. */ mixed?: boolean;
  rows?: string[]; pictures?: SurveyPicture[]; least?: number; most?: number; unit?: string; unscored?: boolean; showIf?: SurveyCond;
};
export type SurveyAnswer = number | number[] | string | null;
export type SurveyAnswers = Record<string, SurveyAnswer>;
export type SurveyProfile = { id: string; from: number; to: number; name: string; text: string };
export type SurveyJump = { when: SurveyCond; to: string };
export type SurveySection = { id: string; title: string; text: string; questions: SurveyQ[]; next?: SurveyJump[] };
export type SurveyLayout = 'one' | 'section' | 'all';
/** The survey in another language: each line by its place, with the mark of the original it was written for (translation.js). */
export type SurveyLang = { code: string; /** Its maker has read it all. */ checked: boolean; words: Record<string, [string, string] | [string, string, 1]> };
export type SurveyLook = 'professional' | 'paper' | 'bold' | 'letter';
export type SurveyArt = 'mountain' | 'signpost' | 'boat' | 'houses' | 'birds' | 'tools' | 'hills';
export type SurveyForm = { v?: 1; /** The language it is written in; English when it says nothing. */ lang?: string; langs?: SurveyLang[]; /** What written answers are translated into: English when it says nothing. */ translate?: string; intro: string; layout: SurveyLayout; anonymous: boolean; colour?: string; look?: SurveyLook; art?: SurveyArt; sections: SurveySection[]; end: { title: string; text: string }; score?: { on: true; show: boolean; profiles: SurveyProfile[] } };
/** One question's counts, from answers. */
export type QResult = { n: number; counts?: number[]; avgRank?: number[]; texts?: string[]; mean?: number; min?: number; max?: number; bins?: { from: number; to: number; n: number }[]; months?: { m: string; n: number }[]; rows?: QResult[]; other?: string[]; /** Beside each of `texts`: what was really written, or why it isn’t translated (said.js). */ from?: (string | number | null)[]; otherFrom?: (string | number | null)[] };
/** The same as the server gives it: in an anonymous survey some of it stays out of sight (results.js). */
export type ViewResult = Omit<QResult, 'n' | 'counts' | 'rows'> & {
  n?: number; /** How many were asked it, with names only: the others' answers led past it. */ asked?: number; counts?: (number | null)[]; rows?: ViewResult[]; /** Written answers after these. */ more?: number;
  /** Fewer than five people answered it. */ few?: boolean; /** Written answers to an anonymous survey, until all of them are translated. */ wait?: boolean; /** What the split is made from. */ self?: boolean; /** Only shown for everyone together. */ together?: boolean; hidden?: number[]; hiddenN?: number; /** Written answers in the themes the maker checked; `rest` are in none. */ themes?: { list: { id: string; name: string; n: number; texts?: string[] }[]; rest: number };
};
export type Summary = Record<string, QResult>;

export const FACES: string[]; export const THUMBS: string[]; export const YESNO: string[]; export const LESSON_TYPES: LessonSurveyType[]; export const TYPES: SurveyType[]; export const LAYOUTS: SurveyLayout[]; export const LOOKS: SurveyLook[]; export const ARTS: SurveyArt[];
export const MOST: { questions: number; sections: number; options: number; rows: number; rules: number; prompt: number; help: number; option: number; text: number; short: number; long: number };
export const POINTS: { min: number; max: number }; export const MAX_PROFILES: number;
export const otherKey: (id: string) => string;
export function optionsOf(q: SurveyQ): string[];
export const choicesOf: (q: SurveyQ) => string[];
export const isOne: (q: SurveyQ) => boolean; export const isWritten: (q: SurveyQ) => boolean; export const isChoice: (q: SurveyQ) => boolean;
export const isScoredType: (type: string) => boolean;
export const standardPoints: (q: Pick<SurveyQ, 'type'>, i: number) => number;
export function pointAt(q: SurveyQ, i: number): number;
export function pointsOf(q: SurveyQ): number[];
export function questionScore(q: SurveyQ, answer: SurveyAnswer | undefined): number | null;
export function surveyScore(questions: SurveyQ[], answers: SurveyAnswers | null | undefined): { score: number; complete: boolean; missing: number };
export function cleanProfiles(raw: unknown): SurveyProfile[];
export const profileFor: (profiles: readonly SurveyProfile[], score: number) => SurveyProfile | null;
export function profileCounts(profiles: readonly SurveyProfile[], scores: readonly number[]): { counts: number[]; none: number; mean: number | null };
export const answered: (v: unknown) => boolean;
export function binsOf(values: number[]): { from: number; to: number; n: number }[];
export function summarise(questions: SurveyQ[], responses: { answers: SurveyAnswers }[]): Summary;
export const questionsOf: (s: SurveyForm | null | undefined) => SurveyQ[];
export const testsOf: (q: SurveyQ) => SurveyRule['is'][];
export function cleanSurvey(raw: unknown): SurveyForm;
export function dressOf(raw: unknown): Pick<SurveyForm, 'colour' | 'look' | 'art'>;
export function dressed(form: SurveyForm, raw: unknown): SurveyForm;
export function readySurvey(raw: unknown): SurveyForm;
export function reorder(survey: SurveyForm, id: string, order: number[], options?: string[]): SurveyForm;
export function enough(q: SurveyQ): boolean;
export const meets: (cond: SurveyCond | undefined, byId: Map<string, SurveyQ>, given: SurveyAnswers) => boolean;
export function pathOf(survey: SurveyForm, answers: SurveyAnswers): { steps: { section: SurveySection; questions: SurveyQ[] }[]; questions: SurveyQ[] };
export function cleanAnswer(q: SurveyQ, v: unknown): SurveyAnswer | undefined;
export function cleanAnswers(survey: SurveyForm, raw: unknown): { answers: SurveyAnswers; missing: string[]; asked: SurveyQ[] };
export function unreachable(survey: SurveyForm, most?: number): { ids: string[]; sure: boolean };
export function brokenRules(survey: SurveyForm): { question?: string; section?: string }[];
export function refused(survey: SurveyForm, title?: string): { id: string; why: 'secret' | 'who' }[];
export const sameAs: (q: SurveyQ) => string;
export const sameShape: (a: SurveyForm, b: SurveyForm) => boolean;
export function forAnswerer(survey: SurveyForm): SurveyForm;
export function resultFor(survey: SurveyForm, answers: SurveyAnswers): { score: number; name: string; text: string } | null;
export const themesAllowed: (org: { policy?: unknown } | null | undefined) => boolean;
export const surveyPolicy: (org: { policy?: unknown; outside?: unknown } | null | undefined) => 'class' | 'org' | 'anyone';
