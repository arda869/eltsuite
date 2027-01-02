// “What to practise again” for one lesson, for its teacher: the questions most learners got wrong, counted here from the answers
// they handed in, with no AI. No names are in the result. Only pure rules, so they can be tested in Node.
import { plainI } from './plainI';
import type { JSONContent } from '@tiptap/react';
import { classMistakes, type MistakeRow } from '../../functions/ai/class-mistakes.js';
import { keyForWork, keyWithSame, shownAnswers, shownContent, shownKey } from './keptPlaces';
import { answerNeeds, EXAM_MARKER, type NeedsItem } from './needs';
import { isAnswered, isCorrect, isHandedIn, isMarkedByHand, matchWant, questionIds, scoreQuestion, type AnswerKey, type Response } from './questions';
import { questionNode, textFor } from './questionText';
import type { AnswerDoc, Task } from './tasks';

/** The most that can go in one practice task (functions/ai/practice-points.js). */
export const MOST_POINTS = 8;
/** `by`: who, only so that the server can leave out learners who turned AI off for themselves. Never shown, never sent on. */
export type Wrong = { text: string; n: number; by: string[] };
export type PracticePoint = {
  id: string; from: 'question' | 'feedback';
  /** The question as text, or what the corrections are about (“Verb tense”). */ question: string;
  /** The task it is in; '' for feedback. */ task: string;
  answer: string; /** The commonest first. */ wrong: Wrong[]; examples: { quote: string; fix: string; by: string[] }[];
  /** The gaps it is, whose right answers a teacher can add to from here. */ gaps?: { taskId: string; qid: string }[];
  /** How many got it wrong, of how many who handed it in. */ learners: number; of: number;
};
type LessonTask = Pick<Task, 'id' | 'title' | 'instructions' | 'content' | 'family' | 'kind' | 'exam'> & { key: AnswerKey };
/** A learner's own list of mistakes (lib/mistakes.ts): self-practice keeps a wrong answer there after it is put right. */
type Early = { learnerUid: string; itemId: string; taskId: string; qid: string; wrong: string };
type Row = { id: string; /** A gap a learner types in. */ gap?: true; question: string; answer: string; got: boolean; wrote: string };

const same = (s: string) => plainI(s).toLowerCase().normalize('NFKC').replace(/[\s.,!?;:’']+/g, ' ').trim();
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
/** Sorting and matching are right or wrong row by row, as learners see them. */
function rowsOf(content: JSONContent, qid: string, key: AnswerKey, r: Response): Row[] | null {
  const e = key[qid], a = questionNode(content, qid)?.attrs ?? {}, d = (a.data ?? {}) as Record<string, unknown>;
  const [left, right, map] = e?.kind === 'match' ? [list(a.left), list(a.right), matchWant(e, r)]
    : e?.kind === 'pack' && e.t === 'categorise' ? [list(d.items), list(d.cats), (e.k as { map: number[] }).map]
    : e?.kind === 'pack' && e.t === 'matching' ? [list(d.statements), list(d.options), (e.k as { map: number[] }).map] : [[], [], null];
  if (!Array.isArray(map) || !left.length) return null;
  const chose = Array.isArray(r) ? (r as number[]) : [];
  return map.flatMap((m, i) => (m >= 0 && left[i]?.trim() && right[m]?.trim() ? [{ id: `${qid}.${i}`, question: left[i], answer: right[m], got: chose[i] === m, wrote: right[chose[i]] ?? '' }] : []));
}

/** One learner's checked answer to one task, question by question. A question left empty is not a mistake. */
function readAnswer(t: LessonTask, a: AnswerDoc, early: Early[]): Row[] {
  if (!t.content) return [];
  const content = shownContent(t.content), key = shownKey(keyForWork(keyWithSame(t.content, t.key), a)), responses = shownAnswers(t.content, a.responses ?? {});
  return questionIds(content, responses).flatMap((q): Row[] => {
    const e = key[q.id], r = responses[q.id], before = early.find((m) => m.taskId === t.id && m.qid === q.id && m.learnerUid === a.learnerUid);
    if (!e || isHandedIn(q) || scoreQuestion(e, r).max === 0) return [];
    const rows = rowsOf(content, q.id, key, r);
    if (rows) return rows.map((x) => ({ ...x, got: x.got || !x.wrote }));
    const text = textFor(content, q.id, key, r), right = isCorrect(e, r) || !isAnswered(r);
    const question = asked(t, text.prompt), gap = e.kind === 'gap' ? { gap: true as const } : {};
    if (!question || !text.answer.trim()) return [];
    // Put right since, but wrong when it was first checked. An answer the teacher has accepted since was right all along.
    if (right && before && !(e.kind === 'gap' && isCorrect(e, before.wrong))) return [{ id: q.id, ...gap, question, answer: text.answer, got: false, wrote: before.wrong }];
    return [{ id: q.id, ...gap, question, answer: text.answer, got: right, wrote: right ? '' : text.wrong }];
  });
}

type Counted = { item: NeedsItem; tasks: LessonTask[]; answers: AnswerDoc[]; /** The class list: nobody else's answers count. */ uids: string[]; /** An exam counts for a learner once it is all marked, as in Reports. */ ready?: (uid: string) => boolean };
/** The checked answers that are counted, each with its task. */
function counted({ item, tasks, answers, uids, ready = () => true }: Counted): { t: LessonTask; a: AnswerDoc }[] {
  const here = new Set(uids), byTask = new Map(tasks.filter((t) => t.kind !== 'section').map((t) => [t.id, t]));
  return answers.flatMap((a) => {
    const t = byTask.get(a.taskId);
    return !t || a.itemId !== item.id || a.taskId === EXAM_MARKER || !a.checked || !here.has(a.learnerUid) || !ready(a.learnerUid) || (t.exam && answerNeeds(a, item).mark) ? [] : [{ t, a }];
  });
}
/** A question as it stands in a task, or the task's instruction where it has no words of its own. */
const asked = (t: LessonTask, prompt: string) => (prompt && prompt !== 'Question' ? prompt : t.instructions || t.title).replace(/\s+/g, ' ').replace(/ ([.,!?;:])/g, '$1').trim();

/** `n`: how many learners handed it in without an answer, of how many. */
export type EmptyQuestion = { id: string; question: string; task: string; n: number; of: number };
/** The questions learners left empty in work they handed in: the most often first, then as they come in the lesson. */
export function leftEmpty(all: Counted): EmptyQuestion[] {
  const by = new Map(all.tasks.map((t) => [t.id, t])), at = (id: string) => all.tasks.findIndex((t) => t.id === id);
  const found = new Map<string, { at: number; question: string; task: string; of: Set<string>; who: Set<string> }>();
  for (const { t, a } of counted(all)) {
    if (!t.content) continue;
    const content = shownContent(t.content), key = shownKey(keyForWork(keyWithSame(t.content, t.key), a)), responses = shownAnswers(t.content, a.responses ?? {});
    const add = (qid: string, question: string, empty: boolean) => {
      const id = [t.family ?? t.id, qid, same(question)].join('|');
      const q = found.get(id) ?? { at: at(t.id), question, task: (by.get(t.family ?? '') ?? t).title, of: new Set<string>(), who: new Set<string>() };
      found.set(id, q);
      q.of.add(a.learnerUid);
      if (empty) q.who.add(a.learnerUid);
    };
    for (const q of questionIds(content, responses)) {
      const e = key[q.id], r = responses[q.id], hand = isMarkedByHand(q);
      // Notes for the learner alone, and tasks that don't count, can be left empty.
      if (!e || e.ungraded || (!hand && (isHandedIn(q) || scoreQuestion(e, r).max === 0))) continue;
      const rows = hand ? null : rowsOf(content, q.id, key, r);
      if (rows) rows.forEach((x) => add(x.id, x.question, !x.wrote));
      else { const words = asked(t, textFor(content, q.id, key, r).prompt); if (words) add(q.id, words, !isAnswered(r)); }
    }
  }
  return [...found].filter(([, q]) => q.who.size).map(([id, q]) => ({ id, question: q.question, task: q.task, n: q.who.size, of: q.of.size, at: q.at }))
    .sort((a, b) => b.n - a.n || a.at - b.at).map(({ at: _, ...q }) => q);
}

export function practiseAgain({ item, tasks, answers, uids, early = [], feedback = [], ready = () => true }: {
  early?: Early[]; /** Mistakes in writing and speaking feedback that has been sent. */ feedback?: MistakeRow[];
} & Counted): { points: PracticePoint[]; /** Learners whose work is counted. */ learners: number } {
  const here = new Set(uids), byTask = new Map(tasks.filter((t) => t.kind !== 'section').map((t) => [t.id, t])), mine = early.filter((m) => m.itemId === item.id);
  const used = new Set<string>(), found = new Map<string, Omit<PracticePoint, 'wrong' | 'learners' | 'of'> & { of: Set<string>; who: Set<string>; wrote: Map<string, Wrong> }>();
  for (const { t, a } of counted({ item, tasks, answers, uids, ready })) {
    const rows = readAnswer(t, a, mine);
    if (rows.length) used.add(a.learnerUid);
    for (const row of rows) {
      // The same question in two versions of a task is one question.
      const id = [t.family ?? t.id, row.id, same(row.question), same(row.answer)].join('|');
      const p = found.get(id) ?? { id, from: 'question' as const, question: row.question, task: (byTask.get(t.family ?? '') ?? t).title, answer: row.answer, examples: [], of: new Set<string>(), who: new Set<string>(), wrote: new Map<string, Wrong>() };
      found.set(id, p);
      if (row.gap && !p.gaps?.some((g) => g.taskId === t.id)) p.gaps = [...(p.gaps ?? []), { taskId: t.id, qid: row.id }];
      p.of.add(a.learnerUid);
      if (row.got || p.who.has(a.learnerUid)) continue;
      p.who.add(a.learnerUid);
      const text = row.wrote.trim(), k = same(text);
      if (k) p.wrote.set(k, { text: p.wrote.get(k)?.text ?? text, n: (p.wrote.get(k)?.n ?? 0) + 1, by: [...(p.wrote.get(k)?.by ?? []), a.learnerUid] });
    }
  }
  const told = feedback.filter((r) => here.has(r.uid) && ready(r.uid)), toldTo = new Set(told.map((r) => r.uid));
  toldTo.forEach((uid) => used.add(uid));
  const points: PracticePoint[] = [
    ...[...found.values()].map(({ of, who, wrote, ...p }) => ({ ...p, learners: who.size, of: of.size, wrong: [...wrote.values()].sort((a, b) => b.n - a.n).slice(0, 3) })),
    ...classMistakes(told, { examples: 4 }).map((m) => ({ id: 'feedback|' + m.label.toLowerCase(), from: 'feedback' as const, question: m.label, task: '', answer: '', wrong: [], examples: m.examples.map(({ uid, quote, fix }) => ({ quote, fix, by: [uid] })), learners: m.learners, of: toldTo.size })),
  ];
  // One learner's mistake is theirs, not the class's, unless the class is that small.
  const least = uids.length > 2 ? 2 : 1;
  return { learners: used.size, points: points.filter((p) => p.learners >= least).sort((a, b) => b.learners - a.learners || b.learners / b.of - a.learners / a.of) };
}

/** What the page asks the server to make practice from: no counts and no names. */
export const toSend = (p: PracticePoint) => (p.from === 'feedback' ? { from: p.from, question: p.question, examples: p.examples } : { from: p.from, question: p.question, answer: p.answer, wrong: p.wrong.map(({ text, by }) => ({ text, by })) });
export type SentPoint = ReturnType<typeof toSend>;
/** What was ticked, in a line: “To practise: bottled water, Verb tense and 2 more”. An answer that says nothing alone gives way to its question. */
export function toPractise(points: SentPoint[]): string {
  const names = points.map((p) => (p.from === 'question' && p.answer?.trim() && !/^(true|false|not given|yes|no|.)$/i.test(p.answer.trim()) ? p.answer : p.question).trim().replace(/\.$/, ''));
  const said = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names, last = said.pop() ?? '';
  return `To practise: ${said.length ? `${said.join(', ')} and ` : ''}${last}`;
}
/** Ticked at first: the top few that at least a third of the class got wrong, or the first one. */
export const firstTicked = (points: PracticePoint[], most = 4) => { const top = points.filter((p) => p.learners * 3 >= p.of).slice(0, most); return (top.length ? top : points.slice(0, 1)).map((p) => p.id); };
