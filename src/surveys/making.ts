import { cleanSurvey, optionsOf, questionsOf, testsOf, type SurveyCond, type SurveyForm, type SurveyLayout, type SurveyQ, type SurveyRule, type SurveySection, type SurveyType } from '../../functions/surveys/model.js';
import { newQ } from '../lib/survey';
import { newId } from '../lib/tasks';

// What the survey page writes with: the kinds of question, a new one of each, and rules said in plain words.
// The model itself is shared with the server and with the Class survey in lessons (functions/surveys/model.js).

export type KindGroup = 'Choose' | 'Rate' | 'Write';
/** The kinds, in the order they are offered, with what each is for. */
export const KINDS: { k: SurveyType; name: string; about: string; group: KindGroup }[] = [
  { k: 'single', name: 'One choice', about: 'People choose one answer from your list', group: 'Choose' },
  { k: 'multi', name: 'Several choices', about: 'People choose all the answers that fit', group: 'Choose' },
  { k: 'yesno', name: 'Yes or no', about: 'Two large buttons', group: 'Choose' },
  { k: 'picture', name: 'Picture choice', about: 'People choose one picture', group: 'Choose' },
  { k: 'rank', name: 'Ranking', about: 'People put your list in order', group: 'Choose' },
  { k: 'scale', name: 'Rating scale', about: '1 to 5, or 1 to 10, with a word at each end', group: 'Rate' },
  { k: 'nps', name: '0 to 10', about: 'How likely somebody is to do something', group: 'Rate' },
  { k: 'emoji', name: 'Faces', about: 'Five faces, from very unhappy to very happy', group: 'Rate' },
  { k: 'thumbs', name: 'Thumbs', about: 'Good, not sure or not good', group: 'Rate' },
  { k: 'grid', name: 'Statements', about: 'Several statements, all on one scale', group: 'Rate' },
  { k: 'short', name: 'Short answer', about: 'A few words', group: 'Write' },
  { k: 'text', name: 'Long answer', about: 'As much as they want to write', group: 'Write' },
  { k: 'number', name: 'Number', about: 'Hours, years, how many', group: 'Write' },
  { k: 'date', name: 'Date', about: 'A day from a calendar', group: 'Write' },
];
export const kindName = (k: SurveyType) => KINDS.find((x) => x.k === k)!.name;

export function newQuestion(type: SurveyType, prompt = ''): SurveyQ {
  const q = newQ(type, prompt);
  if (type === 'nps') return { ...q, low: 'Not likely', high: 'Very likely' };
  if (type === 'grid') return { ...q, rows: ['', ''], options: ['Disagree', 'Partly agree', 'Agree'] };
  if (type === 'picture') return { ...q, options: ['', ''], pictures: [{ src: '', alt: '' }, { src: '', alt: '' }] };
  return q;
}
const LISTS: SurveyType[] = ['single', 'multi', 'rank'];
// What a question had before it was answered another way, by its id, while this page is open: going back brings it back.
const HAD = new Map<string, Partial<Record<SurveyType, SurveyQ>>>();
/** The same question answered another way: its words stay, and its list when both kinds have one. Changed back, it has the
 *  choices, statements and pictures it had. */
export function changeKind(q: SurveyQ, type: SurveyType): SurveyQ {
  if (type === q.type) return q;
  const had = HAD.get(q.id) ?? {}, before = had[type], { id, prompt, help, needed, showIf } = q, isList = LISTS.includes(type);
  HAD.set(q.id, { ...had, [q.type]: q });
  const list = isList && LISTS.includes(q.type) ? q : isList ? LISTS.map((t) => had[t]).filter(Boolean).at(-1) : undefined, other = q.other || (q.type === 'rank' && LISTS.some((t) => had[t]?.other));
  const { showIf: _s, help: _h, needed: _n, ...next } = before ?? newQuestion(type, prompt);
  // Points belong to the list they were given for.
  const { points: _p, ...plain } = next, start = list && JSON.stringify(list.options) !== JSON.stringify(next.options) ? plain : next;
  return { ...start, id, prompt, ...(help ? { help } : {}), ...(needed ? { needed } : {}), ...(showIf ? { showIf } : {}), ...(list?.options ? { options: list.options, mixed: list.mixed, other: type !== 'rank' && (list === q ? other : list.other) ? true : undefined } : {}) };
}
export const newSection = (): SurveySection => ({ id: 's' + newId(), title: '', text: '', questions: [] });
export const blankSurvey = (): SurveyForm => cleanSurvey({ layout: 'one', look: 'professional', art: 'hills', sections: [{ id: 's' + newId(), title: '', text: '', questions: [newQuestion('single')] }] });
/** Nothing is written in it yet, as it is when it is made. */
export const isBlank = (s: SurveyForm) => { const all = questionsOf(s), q = all[0]; return s.sections.length === 1 && all.length === 1 && !s.intro.trim() && !s.sections[0].title.trim() && !s.sections[0].text.trim() && q.type === 'single' && !q.prompt.trim() && !q.help && !q.other && !q.options?.some((o) => o.trim()) && q.options?.length === 2; };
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
type Rules = { showIf?: SurveyCond; next?: SurveySection['next'] };
/** Rules that went with something, put back where nobody has written new ones since. */
function rulesBack(was: SurveyForm, now: SurveyForm, tidied: SurveyForm): SurveyForm {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), one = <T extends Rules & { id: string }>(x: T, k: 'showIf' | 'next', list: (s: SurveyForm) => (Rules & { id: string })[]): T => {
    const old = list(was).find((y) => y.id === x.id), then = list(tidied).find((y) => y.id === x.id);
    return !old?.[k] || !then || same(old[k], then[k]) || !same(x[k], then[k]) ? x : { ...x, [k]: old[k] };
  };
  return { ...now, sections: now.sections.map((x) => ({ ...one(x, 'next', (s) => s.sections), questions: x.questions.map((q) => one(q, 'showIf', questionsOf)) })) };
}
/** A deleted question comes back where it was, with the rules that asked about it. Everything written since then stays. */
export function putBack(was: SurveyForm, now: SurveyForm, id: string): SurveyForm {
  const from = was.sections.find((x) => x.questions.some((q) => q.id === id)), q = from?.questions.find((x) => x.id === id);
  if (!q || !from || questionsOf(now).some((x) => x.id === id)) return now;
  const all = questionsOf(was).map((x) => x.id), i = all.indexOf(id), to = now.sections.find((x) => x.id === from.id) ?? now.sections.find((x) => x.questions.some((y) => y.id === all[i - 1])) ?? now.sections.at(-1)!;
  const before = new Set(all.slice(0, i)), at = to.questions.reduce((n, x, k) => (before.has(x.id) ? k + 1 : n), 0);
  const next = mapSection(now, to.id, (x) => ({ ...x, questions: [...x.questions.slice(0, at), q, ...x.questions.slice(at)] }));
  return rulesBack(was, next, removeQuestion(was, id));
}
/** The survey without a section: its questions are in the one before it, or after the first. */
export function removeSection(s: SurveyForm, id: string): SurveyForm {
  const i = s.sections.findIndex((x) => x.id === id), gone = s.sections[i], into = s.sections[i - 1] ?? s.sections[i + 1];
  if (!gone || !into) return s;
  return { ...s, sections: s.sections.filter((x) => x !== gone).map((x) => (x === into ? { ...x, questions: i > 0 ? [...x.questions, ...gone.questions] : [...gone.questions, ...x.questions] } : x)).map((x) => { const { next, ...rest } = x, left = next?.filter((j) => j.to !== id); return { ...rest, ...(left?.length ? { next: left } : {}) }; }) };
}
/** A removed section comes back with the questions it had, as they are now. */
export function sectionBack(was: SurveyForm, now: SurveyForm, id: string): SurveyForm {
  const i = was.sections.findIndex((x) => x.id === id), s = was.sections[i];
  if (!s || now.sections.some((x) => x.id === id)) return now;
  const ids = new Set(s.questions.map((q) => q.id)), mine = questionsOf(now).filter((q) => ids.has(q.id)), rest = now.sections.map((x) => ({ ...x, questions: x.questions.filter((q) => !ids.has(q.id)) }));
  const earlier = new Set(was.sections.slice(0, i).map((x) => x.id)), at = rest.reduce((n, x, k) => (earlier.has(x.id) ? k + 1 : n), 0);
  return rulesBack(was, { ...now, sections: [...rest.slice(0, at), { ...s, questions: mine }, ...rest.slice(at)] }, removeSection(was, id));
}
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

/** Whether an answer can lead past a question: then nobody knows yet how many they get. */
export const canSkip = (s: SurveyForm) => s.sections.some((x) => !!x.next?.length || x.questions.some((q) => q.showIf));
/** About how long it takes, in minutes, as people read and answer it. */
export function minutes(s: SurveyForm) {
  const secs = questionsOf(s).reduce((n, q) => n + (q.type === 'text' ? 40 : q.type === 'short' ? 18 : q.type === 'grid' ? 6 + 6 * (q.rows?.length ?? 1) : q.type === 'rank' ? 20 : 9), 10);
  return Math.max(1, Math.round(secs / 60));
}
