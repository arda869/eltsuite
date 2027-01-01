// The lesson plan (View › Lesson plan): the lesson seen as a plan to hand in for an observed lesson. It is not a
// second document. Its stages are the lesson's own sections and tasks, and each task's Procedure is that task's
// teacher's notes (lib/tasks.ts), so changing one changes the other. The plan itself keeps only what a lesson has
// no place for: its aims, the class, problems and solutions, the language analysis, and each stage's aim and
// minutes. This file is the plain logic, with no Firebase, so the page, print, Word, copies and tests agree.
import type { JSONContent } from '@tiptap/core';
import type { ActivityIdentity } from './identity';
import { hasHalves, interactionOf, type Interaction } from './interaction';

// ------------------------------------------------------------------ what a plan holds

/** Who talks to whom, as teachers write it in a plan. */
export type Pattern = 'T–L' | 'L' | 'L–L' | 'L–L–L';
export const PATTERNS: { v: Pattern; what: string }[] = [
  { v: 'T–L', what: 'Teacher and class' },
  { v: 'L', what: 'On their own' },
  { v: 'L–L', what: 'In pairs' },
  { v: 'L–L–L', what: 'In groups' },
];

export type Problem = { p: string; s: string };
/** The four sides of a piece of language, in the order they are planned and taught. */
export const SIDES = [
  { k: 'meaning', label: 'Meaning' },
  { k: 'form', label: 'Form' },
  { k: 'pron', label: 'Pronunciation' },
  { k: 'use', label: 'Appropriacy' },
] as const;
export type Side = (typeof SIDES)[number]['k'];
export type LanguageItem = {
  id: string;
  target: string; // what the language is
  sentence: string; // the model sentence it is taught from
  ccqs: string; // concept-checking questions, with answers
} & Record<Side, string> & { problems: Partial<Record<Side, Problem>> };

export type StageExtra = { aim?: string; minutes?: number | null; interaction?: Pattern[] | null };
/** Facts at the top of the plan. The class, the timetable and the lesson fill them; one written here is used instead. */
export type Facts = { teacher: string; date: string; start: string; length: string; klass: string; level: string; learners: string };
export type Fact = keyof Facts;

export type LessonPlan = {
  focus: string[];
  aim: string;
  subaims: string;
  personal: string;
  materials: string; // anything the lesson doesn't already hold
  profile: string;
  assumptions: string;
  problems: Problem[];
  language: LanguageItem[];
  stages: Record<string, StageExtra>;
  facts: Partial<Facts>;
};
export const EMPTY_PLAN: LessonPlan = { focus: [], aim: '', subaims: '', personal: '', materials: '', profile: '', assumptions: '', problems: [], language: [], stages: {}, facts: {} };

export const FOCUS = ['Grammar', 'Vocabulary', 'Functions', 'Pronunciation', 'Reading', 'Listening', 'Speaking', 'Writing'];
const LANGUAGE_FOCUS = new Set(['Grammar', 'Vocabulary', 'Functions', 'Pronunciation']);
/** A plan has a language analysis when its focus is language, or when the teacher has added one. */
export const wantsLanguage = (plan: Pick<LessonPlan, 'focus' | 'language'>) => plan.language.length > 0 || plan.focus.some((f) => LANGUAGE_FOCUS.has(f));

export const newItem = (id: string): LanguageItem => ({ id, target: '', sentence: '', meaning: '', ccqs: '', form: '', pron: '', use: '', problems: {} });
export const hasWords = (x: unknown): boolean => (typeof x === 'string' ? !!x.trim() : Array.isArray(x) ? x.some(hasWords) : !!x && typeof x === 'object' ? Object.entries(x).some(([k, v]) => k !== 'id' && hasWords(v)) : false);
export const itemWritten = (i: LanguageItem) => hasWords(i);

const str = (x: unknown) => (typeof x === 'string' ? x : '');
const map = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const problem = (x: unknown): Problem => ({ p: str(map(x).p), s: str(map(x).s) });
export const minutesOf = (x: unknown): number | null => {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.min(600, Math.round(n)) : null;
};
const patterns = (x: unknown): Pattern[] => (Array.isArray(x) ? PATTERNS.map((p) => p.v).filter((v) => x.includes(v)) : []);

/** A plan as it was saved, whatever it has or lacks. */
export function readPlan(data: unknown): LessonPlan {
  const d = map(data);
  return {
    focus: Array.isArray(d.focus) ? FOCUS.filter((f) => (d.focus as unknown[]).includes(f)) : [],
    aim: str(d.aim), subaims: str(d.subaims), personal: str(d.personal), materials: str(d.materials), profile: str(d.profile), assumptions: str(d.assumptions),
    problems: Array.isArray(d.problems) ? d.problems.map(problem) : [],
    language: Array.isArray(d.language) ? d.language.map((x, i) => {
      const o = map(x), bad = map(o.problems);
      return { id: str(o.id) || `l${i}`, target: str(o.target), sentence: str(o.sentence), ccqs: str(o.ccqs), meaning: str(o.meaning), form: str(o.form), pron: str(o.pron), use: str(o.use), problems: Object.fromEntries(SIDES.filter((s) => bad[s.k]).map((s) => [s.k, problem(bad[s.k])])) };
    }) : [],
    stages: Object.fromEntries(Object.entries(map(d.stages)).map(([id, x]) => {
      const o = map(x), way = patterns(o.interaction);
      return [id, { ...(str(o.aim) ? { aim: str(o.aim) } : {}), ...(minutesOf(o.minutes) ? { minutes: minutesOf(o.minutes) } : {}), ...(way.length ? { interaction: way } : {}) }];
    })),
    facts: Object.fromEntries(Object.entries(map(d.facts)).filter(([, v]) => str(v).trim()).map(([k, v]) => [k, str(v)])) as Partial<Facts>,
  };
}
export const planWritten = (p: LessonPlan) => hasWords([p.focus, p.aim, p.subaims, p.personal, p.materials, p.profile, p.assumptions, p.problems, p.language, Object.values(p.facts)]) || Object.values(p.stages).some((s) => !!s.aim?.trim() || !!s.minutes || !!s.interaction?.length);

// ------------------------------------------------------------------ the lesson's stages

/** The parts of a task the plan reads. */
export type PlanTask = {
  id: string; kind?: 'task' | 'section'; title: string; instructions?: string; content?: JSONContent | null; hidden?: boolean; starter?: boolean;
  identity?: ActivityIdentity | null; family?: string | null; variant?: string | null; variants?: string[]; interaction?: Interaction | null; exam?: { minutes: number | null } | null; grouping?: string | null;
};
export type PlanRow = { id: string; no: number; title: string; label: string; instruction: string; auto: Pattern[]; hidden: boolean };
export type PlanStage = { id: string; section: boolean; name: string; rows: PlanRow[] };

// The first task of a blank lesson, before anything is written in it.
const isBlank = (t: PlanTask) => !!t.starter && !t.title.trim() && !(t.instructions ?? '').trim() && (t.content?.content ?? []).every((n) => n.type === 'paragraph' && !n.content?.length);

const GROUPS = /\b(?:in|into) (?:small )?(?:groups?|teams?)\b|\bgroups of (?:three|four|five|3|4|5)\b/i;
const PAIRS = /\b(?:in|into) pairs\b|\bpair ?work\b|\b(?:with|to|ask|tell|show) (?:a|your) partner\b|\byour partner\b/i;
const CLASS = /\bas a (?:whole )?class\b|\b(?:with|to) the (?:whole )?class\b|\bwhole class\b/i;

/** Cue cards for two: a card for each partner. */
const twoCards = (n: JSONContent | null | undefined): boolean => !!n && ((n.type === 'communicativeActivity' && n.attrs?.kind === 'cue' && n.content?.length === 2) || !!n.content?.some(twoCards));

/** Who works with whom in a task: what the teacher chose in its settings, else what its instruction says, else
 *  what the task starts as. Pairs and groups are one choice in a task, so the words tell them apart. */
export function patternsOf(t: PlanTask): Pattern[] {
  const words = t.instructions ?? '';
  const together: Pattern = PAIRS.test(words) || (!GROUPS.test(words) && (hasHalves(t.content) || twoCards(t.content) || (!!t.family && t.family === t.id && t.variants?.length === 1))) ? 'L–L' : 'L–L–L';
  if (t.interaction) return [t.interaction === 'class' ? 'T–L' : t.interaction === 'own' ? 'L' : together];
  const said: Pattern[] = [];
  if (CLASS.test(words)) said.push('T–L');
  if (PAIRS.test(words)) said.push('L–L');
  if (GROUPS.test(words)) said.push('L–L–L');
  if (said.length) return said;
  const start = interactionOf(t as Parameters<typeof interactionOf>[0]);
  return [start === 'class' ? 'T–L' : start === 'groups' ? together : 'L'];
}

/** The lesson as stages: a section with its tasks is one, and so is a task outside any section. Other versions
 *  of a task are the same stage, and a heading with nothing under it, or a blank first task, is not one yet. */
export function stagesOf(tasks: PlanTask[]): PlanStage[] {
  const out: PlanStage[] = [];
  let section: PlanStage | null = null, no = 0;
  for (const t of tasks) {
    if (t.kind === 'section') { section = { id: t.id, section: true, name: t.title.trim() || 'Section', rows: [] }; out.push(section); continue; }
    if (t.family && t.family !== t.id) continue;
    no++;
    if (isBlank(t)) continue;
    const title = t.title.trim() || 'Untitled task', label = t.identity?.name?.trim() ?? '';
    const row: PlanRow = { id: t.id, no, title, label, instruction: (t.instructions ?? '').trim(), auto: patternsOf(t), hidden: !!t.hidden };
    if (section) section.rows.push(row);
    else out.push({ id: t.id, section: false, name: label || title, rows: [row] });
  }
  return out.filter((s) => s.rows.length);
}
/** The task's own name under its stage, when the stage isn't already called that. */
export const rowName = (stage: PlanStage, row: PlanRow) => (stage.section ? row.title : row.label && row.title !== row.label ? row.title : '');

export const wayOf = (plan: LessonPlan, row: PlanRow): Pattern[] => (plan.stages[row.id]?.interaction?.length ? plan.stages[row.id].interaction! : row.auto);
/** A stage's aim: its own, or, for a section, those written on its tasks before they had a heading. */
export const aimOf = (plan: LessonPlan, stage: PlanStage) => plan.stages[stage.id]?.aim ?? (stage.section ? stage.rows.map((r) => plan.stages[r.id]?.aim ?? '').filter(Boolean).join('\n') : '');
export const rowMinutes = (plan: LessonPlan, row: PlanRow) => plan.stages[row.id]?.minutes ?? null;
export const stageMinutes = (plan: LessonPlan, stage: PlanStage) => stage.rows.reduce((n, r) => n + (rowMinutes(plan, r) ?? 0), 0);

// ------------------------------------------------------------------ time

export const totalMinutes = (plan: LessonPlan, stages: PlanStage[]) => stages.reduce((n, s) => n + stageMinutes(plan, s), 0);
const unit = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;
/** What the tasks' minutes come to, and how many tasks have none. */
export const lessonTime = (plan: LessonPlan, stages: PlanStage[]) => ({ total: totalMinutes(plan, stages), without: stages.flatMap((s) => s.rows).filter((r) => !rowMinutes(plan, r)).length });
/** The same in words, for the list of tasks: “About 55 minutes”. */
export const timeSaid = ({ total, without }: { total: number; without: number }): string[] => (total ? [`About ${unit(total)}`, ...(without ? [`${without === 1 ? '1 task has' : `${without} tasks have`} no time yet`] : [])] : []);
/** What the plan's time comes to, beside the lesson's length. `off` when they don't match. */
export function timeLine(total: number, length: number | null, missing = 0): { text: string; off: boolean } {
  if (!total) return { text: '', off: false };
  if (missing) return { text: `This adds up to ${unit(total)} so far. ${missing === 1 ? 'One task has' : `${missing} tasks have`} no time yet.`, off: false };
  if (!length) return { text: `This adds up to ${unit(total)}.`, off: false };
  return total === length ? { text: `This adds up to ${unit(total)}, the length of the lesson.`, off: false } : { text: `This adds up to ${unit(total)}. The lesson is ${length}.`, off: true };
}
export const clockOf = (s: string): number | null => { const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(s); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const clockText = (mins: number) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
/** When each task starts, once the lesson's start is known. It stops at the first task with no time, rather than guess. */
export function runningClock(plan: LessonPlan, stages: PlanStage[], start: string): Record<string, string> {
  let at = clockOf(start);
  const out: Record<string, string> = {};
  for (const r of stages.flatMap((s) => s.rows)) {
    if (at === null) break;
    out[r.id] = clockText(at);
    const m = rowMinutes(plan, r);
    at = m ? at + m : null;
  }
  return out;
}

/** The facts to show: what is written in the plan, else what the class, the timetable and the lesson say. */
export const factsOf = (plan: LessonPlan, known: Partial<Facts>): Facts => ({ teacher: '', date: '', start: '', length: '', klass: '', level: '', learners: '', ...Object.fromEntries(Object.entries(known).filter(([, v]) => v)), ...plan.facts });

// ------------------------------------------------------------------ what the lesson already uses

/** A worksheet or set of cards the lesson prints (worksheetsOf in lib/worksheetHtml.ts). */
export type PlanSheet = { no: number; taskId: string; title: string; each: string; /** Whose version it is, when only that version has it. */ letter?: string };
/** The things a lesson's tasks hold that a teacher brings or opens: worksheets and cards, recordings, videos, files. */
export function materialsIn(tasks: PlanTask[], sheets: PlanSheet[] = []): string[] {
  const seen = new Map<string, string>();
  const say = (words: string, id: string) => { if (!seen.has(id)) seen.set(id, words); };
  const named = (what: string, name: unknown) => { const n = str(name).trim(); return n && n.toLowerCase() !== what.toLowerCase() ? `${what}: ${n}` : what; };
  const printed = new Set(sheets.map((s) => s.taskId));
  for (const s of sheets) say(`Worksheet ${s.no}${s.letter ? ` (Version ${s.letter})` : ''}: ${s.title}${s.each ? ` (${s.each.charAt(0).toLowerCase()}${s.each.slice(1)})` : ''}`, `w:${s.no}${s.letter ?? ''}`);
  let no = 0;
  for (const t of tasks) {
    if (t.kind === 'section' || (t.family && t.family !== t.id)) continue;
    no++;
    const walk = (n: JSONContent) => {
      const a = n.attrs ?? {}, id = str(a.id) || `${t.id}:${n.type}`;
      if ((n.type === 'media' || n.type === 'inlineMedia') && a.media) say(named(a.kind === 'video' ? 'Video' : 'Recording', a.title), `m:${a.media}`);
      else if (n.type === 'randomPick' && a.mode !== 'wheel' && !printed.has(t.id)) say(`Cards (task ${no})`, `c:${t.id}`);
      else if (n.type === 'flashDeck') say(`Flashcards (task ${no})`, `f:${t.id}`);
      else if (n.type === 'collab') say(named('Shared document', a.title), `d:${str(a.docKey) || id}`);
      else if (n.type === 'linkCard') say(named('Link', a.title || a.url), `l:${a.url}`);
      n.content?.forEach(walk);
    };
    if (t.content) walk(t.content);
  }
  return [...seen.values()];
}

// ------------------------------------------------------------------ copies

/** Where a copy of the lesson goes: the same class, another class or a file, or a colleague. */
export type CopyTo = 'same' | 'other' | 'colleague';
/** The plan for a copy of the lesson. Its stages follow the copy's own tasks (`ids`: old task → new task). The
 *  date never goes, the class's own facts stay with the class, and a personal aim stays with its teacher. */
export function planForCopy(plan: LessonPlan, ids: Record<string, string>, to: CopyTo): LessonPlan {
  const { date: _d, start: _s, ...rest } = plan.facts;
  const facts: Partial<Facts> = to === 'same' ? rest : rest.length ? { length: rest.length } : {};
  return {
    ...plan,
    facts,
    profile: to === 'same' ? plan.profile : '',
    personal: to === 'colleague' ? '' : plan.personal,
    stages: Object.fromEntries(Object.entries(plan.stages).filter(([id]) => ids[id]).map(([id, s]) => [ids[id], s])),
  };
}

// ------------------------------------------------------------------ help from AI

/** The words of a task, a line for each paragraph, question or option, for the AI to read. */
export function wordsIn(n: JSONContent | null | undefined): string {
  if (!n) return '';
  if (n.type === 'text') return n.text ?? '';
  const a = n.attrs ?? {};
  const own = n.type === 'paragraph' || n.type === 'heading' ? [] : Object.entries(a).filter(([k, v]) => SAID.has(k) && typeof v === 'string').map(([, v]) => String(v));
  const options = Array.isArray(a.options) ? a.options.map((o) => (typeof o === 'string' ? o : str(map(o).text))) : [];
  const inside = (n.content ?? []).map(wordsIn);
  const inline = n.type === 'paragraph' || n.type === 'heading';
  return inline ? inside.join('') : [...own, ...options, ...inside].filter((x) => x.trim()).join(['gap', 'choice', 'dropgap'].includes(n.type ?? '') ? ' / ' : '\n');
}
const SAID = new Set(['title', 'prompt', 'question', 'text', 'label', 'statement']);

/** What AI may suggest: everything the teacher left empty, never the notes. */
export type PlanDraft = {
  aim: string; subaims: string; assumptions: string; problems: Problem[]; language: Omit<LanguageItem, 'id'>[];
  stages: { id: string; aim: string }[]; tasks: { id: string; minutes: number }[];
};
export type PlanGaps = { aim: boolean; subaims: boolean; assumptions: boolean; problems: boolean; language: boolean; stages: string[]; tasks: string[] };
export function gapsOf(plan: LessonPlan, stages: PlanStage[]): PlanGaps {
  return {
    aim: !plan.aim.trim(), subaims: !plan.subaims.trim(), assumptions: !plan.assumptions.trim(),
    problems: !plan.problems.some(hasWords), language: wantsLanguage(plan) && (!plan.language.length || plan.language.some((i) => !i.target.trim() && !i.sentence.trim() ? true : [i.meaning, i.ccqs, i.form, i.pron, i.use].some((x) => !x.trim()) || SIDES.some((s) => !hasWords(i.problems[s.k])))),
    stages: stages.filter((s) => !aimOf(plan, s).trim()).map((s) => s.id),
    tasks: stages.flatMap((s) => s.rows).filter((r) => !rowMinutes(plan, r)).map((r) => r.id),
  };
}
export const anyGap = (g: PlanGaps) => g.aim || g.subaims || g.assumptions || g.problems || g.language || !!g.stages.length || !!g.tasks.length;

/** The plan with a draft put into its empty places. Nothing a teacher wrote is changed. */
export function fillEmpty(plan: LessonPlan, draft: PlanDraft, stages: PlanStage[], id: () => string): LessonPlan {
  const or = (mine: string, theirs: unknown) => (mine.trim() ? mine : str(theirs).trim() || mine);
  const gaps = gapsOf(plan, stages);
  const next: Record<string, StageExtra> = { ...plan.stages };
  for (const s of draft.stages ?? []) if (gaps.stages.includes(s.id) && str(s.aim).trim()) next[s.id] = { ...next[s.id], aim: s.aim.trim() };
  for (const t of draft.tasks ?? []) { const m = minutesOf(t.minutes); if (gaps.tasks.includes(t.id) && m) next[t.id] = { ...next[t.id], minutes: m }; }
  const theirs = draft.language ?? [];
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase() && !!a.trim();
  const used = new Set<number>();
  const language = !wantsLanguage(plan) ? plan.language : [
    ...plan.language.map((mine) => {
      let at = theirs.findIndex((x, i) => !used.has(i) && (same(x.target, mine.target) || same(x.sentence, mine.sentence)));
      if (at < 0 && !itemWritten(mine)) at = theirs.findIndex((_, i) => !used.has(i));
      if (at < 0) return mine;
      used.add(at);
      const x = theirs[at];
      return { ...mine, target: or(mine.target, x.target), sentence: or(mine.sentence, x.sentence), ccqs: or(mine.ccqs, x.ccqs), meaning: or(mine.meaning, x.meaning), form: or(mine.form, x.form), pron: or(mine.pron, x.pron), use: or(mine.use, x.use),
        problems: Object.fromEntries(SIDES.map((s) => [s.k, hasWords(mine.problems[s.k]) ? mine.problems[s.k]! : problem(x.problems?.[s.k])]).filter(([, p]) => hasWords(p))) };
    }),
    ...(plan.language.some(itemWritten) ? [] : theirs.filter((_, i) => !used.has(i)).filter(hasWords).map((x) => ({ ...newItem(id()), ...readPlan({ language: [x] }).language[0], id: id() }))),
  ];
  return {
    ...plan, stages: next, language,
    aim: or(plan.aim, draft.aim), subaims: or(plan.subaims, draft.subaims), assumptions: or(plan.assumptions, draft.assumptions),
    problems: plan.problems.some(hasWords) ? plan.problems : (draft.problems ?? []).map(problem).filter(hasWords),
  };
}
