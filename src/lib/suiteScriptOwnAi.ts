import { SUITE_SCRIPT_HEADER, unfenceSuiteScript, type SuiteScriptTypes } from './suiteScript';
import { parseSuiteScriptBundle } from './suiteScriptBundle';

// “Use your own AI”: what a teacher copies into the AI chat they already use, and how its answer is
// read when they paste it back. Nothing here talks to an AI service. The chats are plain links.

/** What goes with the request: the task, the whole lesson, the text being edited, or nothing (a new task). */
export type OwnAiSend = 'task' | 'lesson' | 'text' | 'nothing';
export type OwnAiKind = 'task' | 'activity' | 'text';

/** Each opens a new chat in a new tab, with no sign-in or connection to ELT Suite. */
export const OWN_AI_CHATS: { name: string; href: string }[] = [
  { name: 'ChatGPT', href: 'https://chatgpt.com/' },
  { name: 'Claude', href: 'https://claude.ai/new' },
  { name: 'Gemini', href: 'https://gemini.google.com/app' },
  { name: 'Copilot', href: 'https://copilot.microsoft.com/' },
];

const NOUN: Record<OwnAiSend, string> = { task: 'task', lesson: 'lesson', text: 'text', nothing: 'task' };

/** The answer each choice needs back, so a lesson sent comes back as a lesson. */
export function ownAiExpects(send: OwnAiSend): OwnAiKind {
  return send === 'lesson' ? 'activity' : send === 'text' ? 'text' : 'task';
}

/** The short request to copy back into the chat when its answer can’t be used. */
export function ownAiFixRequest(send: OwnAiSend): string {
  if (send === 'text') return 'Return only the changed text as SuiteScript in one code block. Start with the line SuiteScript v1. Don’t add @task.';
  if (send === 'lesson') return 'Return the whole lesson as SuiteScript in one code block, from SuiteScript v1 and @activity(…) to @endactivity(). Keep every task and every ELTSUITE reference.';
  return 'Return the whole task as SuiteScript in one code block, from SuiteScript v1 and @task(…) to @endtask(). Keep every ELTSUITE reference.';
}

/**
 * What the teacher copies. In one go: their request first (so the AI reads it first), then the guide,
 * then the task or lesson. In two parts, for chats that take less at once: the guide, then the rest.
 */
export function ownAiCopy({ request, guide, send, material = '', title = '' }: { request: string; guide: string; send: OwnAiSend; material?: string; title?: string }): { whole: string; first: string; second: string } {
  const noun = NOUN[send];
  const ask = request.trim() || 'I’ll say what I want in my next message. Wait for it before you write anything.';
  const head = `MY REQUEST\n${ask}`;
  const named = title.trim() ? ` (“${title.trim()}”)` : '';
  const body = send === 'nothing'
    ? 'THERE IS NO TASK YET\nMake a new whole task. Start with SuiteScript v1, then @task(…), and end with @endtask().'
    : send === 'text'
      ? `THE TEXT TO CHANGE${named}\nChange only what my request asks for. Return the whole text as SuiteScript in one code block, starting with SuiteScript v1, without @task.\n\n${material.trim()}`
      : `THE ${noun.toUpperCase()} TO CHANGE${named}\nChange only what my request asks for. Return the whole ${noun} as SuiteScript in one code block.\n\n${material.trim()}`;
  const wait = send === 'nothing' ? 'my request' : `my request and the ${noun}`;
  return {
    whole: [head, guide.trim(), body].join('\n\n'),
    first: `${guide.trim()}\n\nWait for my next message. It has ${wait}. For now, reply only “Ready”.`,
    second: [head, body].join('\n\n'),
  };
}

/** What a part of the copy holds, in the teacher’s words. */
export function ownAiCopyLabel(send: OwnAiSend): string {
  return send === 'task' ? 'Your request, the guide and this task'
    : send === 'lesson' ? 'Your request, the guide and the whole lesson'
      : send === 'text' ? 'Your request, the guide and this text'
        : 'Your request and the guide';
}

export type OwnAiAnswer =
  | { status: 'empty' }
  | { status: 'none'; asked: boolean; reason: string }
  | { status: 'found'; kind: OwnAiKind; source: string; tasks: number; title: string; problems: number };

/**
 * Finds the SuiteScript in a whole chat answer (code blocks, chatter, “Copy code”) and says what it is.
 * The editor that reviews it reads it again, so this only needs to know the kind and its size.
 */
export function readOwnAiAnswer(text: string, labels: SuiteScriptTypes = {}): OwnAiAnswer {
  if (!text.trim()) return { status: 'empty' };
  const found = unfenceSuiteScript(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = found.split('\n');
  if (lines[0].trim() !== SUITE_SCRIPT_HEADER) {
    // No script, but questions: the guide tells the AI to ask when it is missing the level, aim or time.
    const asked = text.split('\n').some(line => /\?\s*\**\s*$/.test(line.trim()));
    return {
      status: 'none', asked,
      reason: asked
        ? 'That’s expected. Answer them in the chat, then paste its next answer here.'
        : 'We couldn’t find SuiteScript in this answer. SuiteScript starts with the line “SuiteScript v1”.',
    };
  }
  const source = [SUITE_SCRIPT_HEADER, ...lines.slice(1)].join('\n').replace(/\s+$/, '');
  if (!/^\s*@(task|activity)\(/m.test(source)) return { status: 'found', kind: 'text', source, tasks: 0, title: '', problems: 0 };
  const parsed = parseSuiteScriptBundle(source, labels);
  const kind: OwnAiKind = parsed.bundle?.kind ?? (/^\s*@activity\(/m.test(source) ? 'activity' : 'task');
  const bundle = parsed.bundle;
  const tasks = bundle?.kind === 'activity' ? bundle.activity.tasks.length : bundle?.kind === 'task' ? 1 : (source.match(/^\s*@task\(/gm) ?? []).length;
  const title = bundle?.kind === 'activity' ? bundle.activity.title : bundle?.kind === 'task' ? bundle.task.title : '';
  return { status: 'found', kind, source, tasks, title: title ?? '', problems: parsed.errors.length };
}

/** Whether an answer fits what was sent, and if not, why, in plain words. */
export function ownAiFit(answer: Extract<OwnAiAnswer, { status: 'found' }>, send: OwnAiSend): string {
  const expected = ownAiExpects(send);
  if (answer.kind === expected) return '';
  const what = answer.kind === 'activity' ? 'a whole lesson' : answer.kind === 'task' ? 'a whole task' : 'text without @task';
  const wanted = expected === 'activity' ? 'the whole lesson' : expected === 'task' ? (send === 'nothing' ? 'a new task' : 'this task') : 'this text';
  return `This answer is ${what}, but you asked about ${wanted}. Copy the request below into the chat, or choose what you sent again in step 1.`;
}

/** “Found SuiteScript for one task: “Title”.” */
export function ownAiFoundText(answer: Extract<OwnAiAnswer, { status: 'found' }>): string {
  const named = answer.title ? `: “${answer.title}”` : '';
  if (answer.kind === 'text') return 'Found SuiteScript text.';
  if (answer.kind === 'task') return `Found SuiteScript for one task${named}.`;
  return `Found SuiteScript for a lesson with ${answer.tasks} ${answer.tasks === 1 ? 'task' : 'tasks'}${named}.`;
}
