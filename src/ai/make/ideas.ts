import type { JSONContent } from '@tiptap/react';
import type { TaskAim } from '../../../functions/ai/task-kinds.js';

// The ideas under the box in “Make a task with AI”: whole requests to press and change. Plain code picks them, so they
// are there at once: from the tasks already in the lesson, what the task is for and the level.

export type Near = { title?: string; content?: JSONContent | null };
type Did = 'nothing' | 'text' | 'practice' | 'words' | 'talk' | 'writing';

const LOW = ['Pre-A1', 'A1', 'A2'];
// What the parts of a task are called in the page (editor/).
const PRACTICE = ['gap', 'choice', 'dropgap', 'order', 'mcq'], WORDS = ['match', 'crossword', 'wordsearch', 'odd'], TALK = ['speaking', 'communicativeActivity', 'cueCards'];
const typesIn = (n?: JSONContent | null): string[] => (n ? [String(n.type === 'pq' ? n.attrs?.kind : n.type), ...(n.content ?? []).flatMap(typesIn)] : []);
const lengthOf = (n?: JSONContent | null): number => (n ? (n.text?.length ?? 0) + (n.content ?? []).reduce((sum, x) => sum + lengthOf(x), 0) : 0);
/** What learners did last in this lesson. */
export function didLast(tasks: Near[]): Did {
  const last = [...tasks].reverse().map((t) => ({ long: lengthOf(t.content), types: typesIn(t.content) })).find((t) => t.long > 20 || t.types.length > 2);
  if (!last) return 'nothing';
  const has = (names: string[]) => names.some((n) => last.types.includes(n));
  return last.long > 500 ? 'text' : has(TALK) ? 'talk' : has(['writing']) ? 'writing' : has(WORDS) ? 'words' : has(PRACTICE) ? 'practice' : 'talk';
}
const NEXT: Record<Did, (low: boolean) => string[]> = {
  nothing: (low) => [low ? 'A warm-up in pairs: easy questions about the topic, with a model answer' : 'A warm-up in pairs: questions that get learners talking about the topic', 'A short text about the topic, with questions on the main idea and the details', low ? 'Eight useful words for the topic, with pictures in the sentences' : 'Useful words for the topic, matched with their meanings and then used'],
  text: (low) => ['A language task: one grammar point from the text, noticed first and then practised', low ? 'Useful words from the text: match them, then complete new sentences' : 'Useful words from the text, used in new sentences', low ? 'Pairs talk about the text, with sentence beginnings to help' : 'Pairs discuss the ideas in the text and give their reasons'],
  practice: (low) => [low ? 'Pairs ask and answer with the same language, with one example' : 'Pairs use the same language to make a decision', 'A short piece of writing about themselves with the same language', 'A quick game to revise the same language'],
  words: (low) => ['A short text that uses the same words, with questions', low ? 'Pairs talk about themselves with the same words' : 'Pairs use the same words to compare their opinions', 'A quick game to revise the same words'],
  talk: (low) => [low ? 'A short piece of writing about what pairs talked about, with a word box' : 'A short piece of writing that develops what pairs talked about', 'Find and correct the mistakes learners often make with this topic', 'A short text with another view of the topic, and questions'],
  writing: () => ['Pairs read each other’s writing and answer three questions about it', 'Find and correct the mistakes learners often make in writing like this', 'A quick speaking task that uses the same ideas'],
};
const FOR: Record<TaskAim, (low: boolean) => string[]> = {
  reading: (low) => [low ? 'A short message between friends, with true or false questions' : 'A short article on a question people disagree about, then the writer’s opinion', 'A story with its paragraphs in the wrong order', 'Two short texts to compare, then a table to complete'],
  listening: (low) => [low ? 'Two people make plans for the weekend, with times and places to listen for' : 'Two colleagues solve a problem, with questions on what each one wants', 'A phone message with gaps to complete', 'A short interview, first for the main idea and then for details'],
  speaking: (low) => [low ? 'A role play in a shop, with useful phrases' : 'A role play where the two people want different things', 'Pairs choose the best of five plans and say why', 'Find someone who has done the same things as you'],
  writing: (low) => [low ? 'A short email to a friend, with an example to follow' : 'An email that makes a complaint politely, step by step', 'A paragraph with a clear opinion and two reasons', 'A short story from five words'],
  grammar: (low) => [low ? 'Past simple: find it in a short story, then complete new sentences' : 'Past simple or present perfect: work out the difference, then choose', 'Find and correct the mistakes, then write true sentences', low ? 'Put the words in order to make questions, then ask a partner' : 'Rewrite each sentence with the key word so that it means the same'],
  vocabulary: (low) => [low ? 'Ten words for food: match them, then talk about what you like' : 'Phrases that go with “make” and “do”, in a short text and then in new sentences', 'Sort words into groups, then use one from each group', 'A crossword with today’s words'],
  pronunciation: () => ['Two sounds that learners mix up, heard in pairs of words and then said', 'Word stress in longer words, sorted by pattern', 'Which words are strong and which are weak in everyday questions'],
  game: (low) => [low ? 'Bingo with today’s words' : 'Describe the word without saying it, in teams', 'A board game with questions about the topic', 'Find someone who, for today’s language'],
};
const NAMELESS = /^(untitled|new|my)?\s*(lesson|class|unit|file|document|test|copy)?\s*[\d./\-: ]*$/i;
/** Three requests for this lesson. A lesson whose name says something gives the first ones their topic. */
export function ideasFor({ tasks = [], lesson = '', level = '', aim = '', listens = true }: { tasks?: Near[]; lesson?: string; level?: string; aim?: TaskAim | ''; /** The lesson can have recordings. */ listens?: boolean }): string[] {
  const low = LOW.includes(level), did = didLast(tasks);
  if (aim && (aim !== 'listening' || listens)) return FOR[aim](low);
  const topic = lesson.replace(/\s+/g, ' ').trim();
  return NEXT[did](low).map((line) => (did === 'nothing' && !NAMELESS.test(topic) && topic.length <= 60 ? line.replace(/the topic\b/, `“${topic}”`) : line));
}
