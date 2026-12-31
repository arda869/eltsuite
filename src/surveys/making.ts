import { cleanSurvey, optionsOf, questionsOf, testsOf, type SurveyCond, type SurveyForm, type SurveyLayout, type SurveyQ, type SurveyRule, type SurveySection, type SurveyType } from '../../functions/surveys/model.js';
import { newQ } from '../lib/survey';
import { newId } from '../lib/tasks';

// What the survey page writes with: the kinds of question, a new one of each, and rules said in plain words.
// The model itself is shared with the server and with the Class survey in lessons (functions/surveys/model.js).

/** The kinds, in the order they are offered, with what each is for. */
export const KINDS: { k: SurveyType; name: string; about: string }[] = [
  { k: 'single', name: 'One choice', about: 'People choose one answer from your list' },
  { k: 'multi', name: 'Several choices', about: 'People choose all the answers that fit' },
  { k: 'yesno', name: 'Yes or no', about: 'Two large buttons' },
  { k: 'scale', name: 'Rating scale', about: '1 to 5, or 1 to 10, with a word at each end' },
  { k: 'nps', name: '0 to 10', about: 'How likely somebody is to do something' },
  { k: 'emoji', name: 'Faces', about: 'Five faces, from very unhappy to very happy' },
  { k: 'thumbs', name: 'Thumbs', about: 'Up, not sure or down' },
  { k: 'grid', name: 'Statements', about: 'Several statements, all on one scale' },
  { k: 'rank', name: 'Ranking', about: 'People put your list in order' },
  { k: 'picture', name: 'Picture choice', about: 'People choose one picture' },
  { k: 'short', name: 'Short answer', about: 'A few words' },
  { k: 'text', name: 'Long answer', about: 'As much as they want to write' },
  { k: 'number', name: 'Number', about: 'Hours, years, how many' },
  { k: 'date', name: 'Date', about: 'A day from a calendar' },
];
export const kindName = (k: SurveyType) => KINDS.find((x) => x.k === k)!.name;

export function newQuestion(type: SurveyType, prompt = ''): SurveyQ {
  const q = newQ(type, prompt);
  if (type === 'nps') return { ...q, low: 'Not likely', high: 'Very likely' };
  if (type === 'grid') return { ...q, rows: ['', ''], options: ['Disagree', 'Not sure', 'Agree'] };
  if (type === 'picture') return { ...q, options: ['', ''], pictures: [{ src: '', alt: '' }, { src: '', alt: '' }] };
  return q;
}
const LISTS: SurveyType[] = ['single', 'multi', 'rank'];
/** The same question answered another way: its words stay, and its list when both kinds have one. */
export function changeKind(q: SurveyQ, type: SurveyType): SurveyQ {
  const { id, prompt, help, needed, showIf } = q, next = newQuestion(type, prompt);
  return { ...next, id, ...(help ? { help } : {}), ...(needed ? { needed } : {}), ...(showIf ? { showIf } : {}), ...(LISTS.includes(type) && LISTS.includes(q.type) && q.options ? { options: q.options, ...(q.mixed ? { mixed: true } : {}), ...(q.other && type !== 'rank' ? { other: true } : {}) } : {}) };
}
export const newSection = (): SurveySection => ({ id: 's' + newId(), title: '', text: '', questions: [] });
export const blankSurvey = (): SurveyForm => cleanSurvey({ layout: 'one', look: 'professional', art: 'hills', sections: [{ id: 's' + newId(), title: '', text: '', questions: [newQuestion('single')] }] });
/** A file's survey, made whole. */
export const surveyOf = (raw: unknown): SurveyForm => cleanSurvey(raw);

export const LAYOUT_NAMES: Record<SurveyLayout, string> = { one: 'One question at a time', section: 'A section at a time', all: 'All on one page' };

// ------------------------------------------------------------------ changing it

export const mapQuestion = (s: SurveyForm, id: string, fn: (q: SurveyQ) => SurveyQ): SurveyForm => ({ ...s, sections: s.sections.map((x) => (x.questions.some((q) => q.id === id) ? { ...x, questions: x.questions.map((q) => (q.id === id ? fn(q) : q)) } : x)) });
export const mapSection = (s: SurveyForm, id: string, fn: (x: SurveySection) => SurveySection): SurveyForm => ({ ...s, sections: s.sections.map((x) => (x.id === id ? fn(x) : x)) });
/** Rules that ask about a question that has gone, or that now comes later, go with it. */
export function tidyRules(s: SurveyForm, gone?: string): SurveyForm {
  const cond = (c: SurveyCond | undefined) => { const rules = c?.rules.filter((r) => r.q !== gone) ?? []; return rules.length ? { ...c!, rules } : undefined; };
  return { ...s, sections: s.sections.map((x) => {
    const { next, ...rest } = x, jumps = next?.flatMap((j) => { const when = cond(j.when); return when ? [{ ...j, when }] : []; });
    return { ...rest, ...(jumps?.length ? { next: jumps } : {}), questions: x.questions.map((q) => { const { showIf, ...o } = q, c = cond(showIf); return c ? { ...o, showIf: c } : o; }) };
  }) };
}
export const removeQuestion = (s: SurveyForm, id: string) => tidyRules({ ...s, sections: s.sections.map((x) => ({ ...x, questions: x.questions.filter((q) => q.id !== id) })) }, id);
/** Puts a question at a place in a section: before the one now at `at`. */
export function moveQuestion(s: SurveyForm, id: string, to: string, at: number): SurveyForm {
  const q = questionsOf(s).find((x) => x.id === id), from = s.sections.find((x) => x.questions.some((y) => y.id === id));
  if (!q || !from) return s;
  const was = from.questions.findIndex((x) => x.id === id), place = from.id === to && was < at ? at - 1 : at;
  const out = s.sections.map((x) => ({ ...x, questions: x.questions.filter((y) => y.id !== id) }));
  return { ...s, sections: out.map((x) => (x.id === to ? { ...x, questions: [...x.questions.slice(0, place), q, ...x.questions.slice(place)] } : x)) };
}
/** One place up or down, over into the section before or after. */
export function nudge(s: SurveyForm, id: string, way: -1 | 1): SurveyForm {
  const si = s.sections.findIndex((x) => x.questions.some((q) => q.id === id)), qi = s.sections[si]?.questions.findIndex((q) => q.id === id) ?? -1, to = s.sections[si + way];
  if (qi < 0) return s;
  if (way < 0) return qi > 0 ? moveQuestion(s, id, s.sections[si].id, qi - 1) : to ? moveQuestion(s, id, to.id, to.questions.length) : s;
  return qi < s.sections[si].questions.length - 1 ? moveQuestion(s, id, s.sections[si].id, qi + 2) : to ? moveQuestion(s, id, to.id, 0) : s;
}
export const copyQuestion = (q: SurveyQ): SurveyQ => ({ ...structuredClone(q), id: newId() });

// ------------------------------------------------------------------ rules in plain words

export const TEST_WORDS: Record<SurveyRule['is'], string> = { is: 'is', not: 'is not', over: 'is more than', under: 'is less than', any: 'has an answer', none: 'has no answer' };
export const testWord = (q: SurveyQ | undefined, is: SurveyRule['is']) => (q?.type === 'multi' && is === 'is' ? 'includes' : q?.type === 'multi' && is === 'not' ? 'doesn’t include' : TEST_WORDS[is]);
/** The answers a rule can name. */
export const answersOf = (q: SurveyQ): [number | 'other', string][] => {
  const list: string[] = q.type === 'single' || q.type === 'multi' ? q.options ?? [] : optionsOf(q);
  return [...list.map((o, i): [number, string] => [i, o.trim() || `Choice ${i + 1}`]), ...(q.other ? [['other', 'Other'] as ['other', string]] : [])];
};
const shorten = (t: string, n = 48) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
export const nameOf = (s: SurveyForm, id: string) => { const i = questionsOf(s).findIndex((q) => q.id === id); return i < 0 ? 'a question that has gone' : `${i + 1}. ${shorten(questionsOf(s)[i].prompt.trim() || 'Question ' + (i + 1))}`; };
export const sectionName = (s: SurveyForm, id: string) => { const i = s.sections.findIndex((x) => x.id === id); return id === 'end' ? 'the end' : i < 0 ? 'a section that has gone' : s.sections[i].title.trim() || `Section ${i + 1}`; };
/** `no` gives a question's number where it isn't its place in the survey: on paper, where each statement has its own. */
export function ruleWords(s: SurveyForm, r: SurveyRule, no = (id: string) => questionsOf(s).findIndex((x) => x.id === id) + 1): string {
  const q = questionsOf(s).find((x) => x.id === r.q), what = r.is === 'any' || r.is === 'none' || !q ? '' : r.is === 'over' || r.is === 'under' ? ` ${r.a}` : ` “${shorten(answersOf(q).find(([a]) => a === r.a)?.[1] ?? '', 36)}”`;
  return `question ${no(r.q)} ${testWord(q, r.is)}${what}`;
}
/** “question 2 is “Yes” and question 3 has an answer”. */
export const condWords = (s: SurveyForm, c: SurveyCond, no?: (id: string) => number) => c.rules.map((r) => ruleWords(s, r, no)).join(c.any ? ' or ' : ' and ');
/** What a new rule starts with: the nearest question before this one that rules can ask about. */
export function newRule(before: SurveyQ[]): SurveyRule | null {
  const q = [...before].reverse().find((x) => testsOf(x).includes('is')) ?? before.at(-1);
  if (!q) return null;
  const is = testsOf(q)[0];
  return is === 'is' || is === 'not' ? { q: q.id, is, a: 0 } : is === 'over' || is === 'under' ? { q: q.id, is, a: q.least ?? 0 } : { q: q.id, is };
}
/** The questions asked before this one, or before the end of this section. */
export function before(s: SurveyForm, at: { q?: string; section?: string }): SurveyQ[] {
  const all = questionsOf(s);
  if (at.q) return all.slice(0, Math.max(0, all.findIndex((x) => x.id === at.q)));
  const i = s.sections.findIndex((x) => x.id === at.section);
  return s.sections.slice(0, i + 1).flatMap((x) => x.questions);
}

/** About how long it takes, in minutes, as people read and answer it. */
export function minutes(s: SurveyForm) {
  const secs = questionsOf(s).reduce((n, q) => n + (q.type === 'text' ? 40 : q.type === 'short' ? 18 : q.type === 'grid' ? 6 + 6 * (q.rows?.length ?? 1) : q.type === 'rank' ? 20 : 9), 10);
  return Math.max(1, Math.round(secs / 60));
}
