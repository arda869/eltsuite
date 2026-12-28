import { withFormatting } from './plain/html';
import { hasTitles, readTasks, type PlainTask } from './plain/task';
import type { Note } from './plain/types';
import { isSuiteScript } from './suiteScriptHeader';

// “Use your own AI”: what a teacher copies into the AI chat they already use, and how its answer is read when they
// paste it back. Nothing here talks to an AI service. The chats are plain links.

/** What goes with the request: the task, the whole lesson, the text being edited, or nothing (something new). */
export type OwnAiSend = 'task' | 'lesson' | 'text' | 'nothing';

/** Each opens a new chat in a new tab, with no sign-in or connection to ELT Suite. */
export const OWN_AI_CHATS: { name: string; href: string }[] = [
  { name: 'ChatGPT', href: 'https://chatgpt.com/' },
  { name: 'Claude', href: 'https://claude.ai/new' },
  { name: 'Gemini', href: 'https://gemini.google.com/app' },
  { name: 'Copilot', href: 'https://copilot.microsoft.com/' },
];

/** The short request to copy back into the chat when its answer can’t be used. */
export const ownAiFixRequest = (send: OwnAiSend): string => send === 'text'
  ? 'Write the whole text again in one code block, with every question in curly brackets, as in the guide.'
  : `Write the whole ${send === 'lesson' ? 'lesson' : 'task'} again in one code block. Start ${send === 'lesson' ? 'each task' : 'it'} with # and its title, and put every question in curly brackets, as in the guide.`;

/**
 * What the teacher copies. In one go: their request first (so the AI reads it first), then the guide, then the task
 * or lesson. In two parts, for chats that take less at once: the guide, then the rest.
 */
export function ownAiCopy({ request, guide, send, material = '', title = '' }: { request: string; guide: string; send: OwnAiSend; material?: string; title?: string }): { whole: string; first: string; second: string } {
  const noun = send === 'nothing' ? 'task' : send, named = title.trim() ? ` (“${title.trim()}”)` : '';
  const head = `MY REQUEST\n\n${request.trim() || 'I’ll say what I want in my next message. Wait for it before you write anything.'}`;
  const body = send === 'nothing' ? 'There is no task yet. Make a new one, in the form in the guide.'
    : `THE ${noun.toUpperCase()} TO CHANGE${named}\n\nChange only what my request asks for. Then give me the whole ${noun} again, in the same form, in one code block.\n\n${material.trim()}`;
  return {
    whole: [head, guide.trim(), body].join('\n\n\n'),
    first: `${guide.trim()}\n\n\nWait for my next message. It has my request${send === 'nothing' ? '' : ` and the ${noun}`}. For now, reply only “Ready”.`,
    second: [head, body].join('\n\n\n'),
  };
}
/** What a part of the copy holds, in the teacher’s words. */
export const ownAiCopyLabel = (send: OwnAiSend): string => (send === 'nothing' ? 'Your request and our instructions' : `Your request, our instructions and ${send === 'lesson' ? 'the whole lesson' : `this ${send}`}`);

export type OwnAiFound = { status: 'found'; /** What was pasted, ready to read again with the lesson’s own elements. */ text: string; tasks: PlainTask[]; made: number; notes: Note[]; /** Written in the older form. */ old: boolean };
export type OwnAiAnswer = { status: 'empty' } | { status: 'none'; asked: boolean; reason: string } | OwnAiFound;

/** Finds the tasks in a whole chat answer: code blocks, chatter and all. */
export function readOwnAiAnswer(text: string): OwnAiAnswer {
  if (!text.trim()) return { status: 'empty' };
  if (isSuiteScript(text)) return { status: 'found', text, tasks: [], made: 0, notes: [], old: true };
  const read = readTasks(text);
  if (read.made || hasTitles(text)) return { status: 'found', text, tasks: read.tasks, made: read.made, notes: read.notes, old: false };
  // Nothing to use, but questions: the guide tells the AI to ask when it doesn’t know the level, the aim or the time.
  const asked = text.split('\n').some((line) => /\?\s*\**\s*$/.test(line.trim()));
  return { status: 'none', asked, reason: asked ? 'This is normal. Answer the questions in the chat, then paste the AI’s next answer here.' : 'We couldn’t find a task in this answer. A task starts with # and its title, and its questions are in curly brackets.' };
}
export { withFormatting };

const quoted = (tasks: PlainTask[]) => { const names = tasks.map((t) => t.title).filter(Boolean).slice(0, 2).map((t) => `“${t}”`); return names.length ? `: ${names.join(tasks.length > 2 ? ', ' : ' and ')}${tasks.length > 2 ? '…' : ''}` : ''; };
/** “Found 2 tasks: “At the hotel” and “Booking a room”.” */
export const ownAiFoundText = (a: OwnAiFound, send: OwnAiSend): string => (a.old || send === 'text' || !a.tasks.some((t) => t.title) ? 'We found something you can use.' : `Found ${a.tasks.length === 1 ? 'one task' : `${a.tasks.length} tasks`}${quoted(a.tasks)}${a.tasks.length > 2 ? '' : '.'}`);
export const ownAiUseLabel = (a: OwnAiFound, send: OwnAiSend): string => (send === 'lesson' ? 'Use in this lesson' : send === 'text' ? 'Use this text' : send === 'task' ? (a.tasks.length > 1 ? 'Use these tasks' : 'Change this task') : a.tasks.length > 1 ? `Add ${a.tasks.length} tasks` : 'Add this task');
