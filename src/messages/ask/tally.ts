import { createContext } from 'react';
import type { JSONContent } from '@tiptap/react';
import { shownAnswers, shownContent } from '../../lib/keptPlaces';
import { isQuestion, type Responses } from '../../lib/questions';
import type { Chat, ChatAnswer } from '../../lib/chat';

// How a class answered the questions in a message, counted from the answers that are saved (lib/chat.ts useAnswers).

export type Tally = Record<string, { /** How many chose each option, in the order they show. */ n: number[]; /** How many answered it. */ of: number; /** With two people, the name of the one who answered, in place of a number. */ who?: string }>;
/** TaskRenderer shows these beside a multiple choice’s options. */
export const AnswerTally = createContext<Tally | null>(null);

export type AskedChoice = { id: string; options: string[] };
/** The multiple choice questions in a message. */
export function choicesIn(content?: JSONContent | null): AskedChoice[] {
  const out: AskedChoice[] = [];
  const walk = (n: JSONContent) => {
    if ((n.type === 'choice' || n.type === 'mcq') && isQuestion(n)) out.push({ id: String(n.attrs!.id), options: (n.attrs!.options ?? []) as string[] });
    n.content?.forEach(walk);
  };
  if (content) walk(shownContent(content));
  return out;
}

/** The options chosen in one answer. */
export const chosenIn = (r: unknown): number[] => (Array.isArray(r) ? r.filter((x): x is number => typeof x === 'number') : r === '' || r === null || r === undefined || Number.isNaN(Number(r)) ? [] : [Number(r)]);

export function tallyOf(content: JSONContent | null | undefined, answers: Pick<ChatAnswer, 'responses'>[], who?: string): Tally {
  const said = answers.map((a) => shownAnswers(content, a.responses as Responses));
  return Object.fromEntries(choicesIn(content).map(({ id, options }) => {
    const picks = said.map((r) => chosenIn(r[id])).filter((p) => p.length);
    return [id, { n: options.map((_, i) => picks.filter((p) => p.includes(i)).length), of: picks.length, ...(who ? { who } : {}) }];
  }));
}

/** Who is asked: the learners in the chat, or, with none, everyone but the sender; and anyone else who answered. */
export function askedIn(c: Pick<Chat, 'members' | 'roles'>, by: string, answers: Pick<ChatAnswer, 'by'>[]): string[] {
  const others = c.members.filter((k) => k !== by), learners = others.filter((k) => c.roles?.[k] === 'learner');
  return [...new Set([...(learners.length ? learners : others), ...answers.map((a) => a.by)])];
}

/** “5 of 5 answered · 3 right”. */
export function sumUp(asked: number, answers: Pick<ChatAnswer, 'score' | 'total'>[]): string {
  if (!answers.length) return 'Nobody has answered yet';
  const total = answers.reduce((n, a) => n + a.total, 0), got = Math.round(answers.reduce((n, a) => n + a.score, 0) * 10) / 10;
  return `${answers.length} of ${asked} answered` + (!total ? '' : answers.every((a) => a.total <= 1) ? ` · ${got} right` : ` · ${got} of ${total} right`);
}
/** One person’s result, in words. */
export const resultOf = (a: Pick<ChatAnswer, 'score' | 'total'>) => (!a.total ? 'Answered' : a.total === 1 ? (a.score >= 1 ? 'Right' : 'Not right') : `${Math.round(a.score * 10) / 10} of ${a.total}`);
