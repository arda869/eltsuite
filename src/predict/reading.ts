import type { JSONContent } from '@tiptap/react';
import type { SharedDoc } from '../lib/sharedDocs';
import type { Ctx } from './engine';

// What predictive typing may learn from in a lesson or a document that is there already (own.ts, useOwnTasks.ts).

// ------------------------------------------------------------------ whose words they are
/** Nobody else can write in it. */
export const onlyMine = (uid: string, d: Pick<SharedDoc, 'owner' | 'createdBy' | 'members' | 'link' | 'classes'>) => d.owner === uid && (!d.createdBy || d.createdBy === uid)
  && !Object.entries(d.members ?? {}).some(([k, m]) => k !== uid && (m.role === 'edit' || (m.role as string) === 'suggest'))
  && !Object.values(d.classes ?? {}).some((c) => c.role === 'edit' || (c.role as string) === 'suggest') && !['edit', 'suggest'].includes(d.link?.role ?? '');
export const onlyMyClass = (uid: string, c: { teacherId?: string; coTeachers?: Record<string, { role?: string }>; coverTeachers?: object }) => c.teacherId === uid && !Object.keys(c.coverTeachers ?? {}).length && !Object.values(c.coTeachers ?? {}).some((t) => t.role !== 'viewer');
/** A document about people rather than for a lesson. */
export const ABOUT_PEOPLE = /\b(?:notes?|reports?|feedback|progress|observations?|reference|minutes|diary|journal|private|confidential|parents?|attendance|marks|grades|cv|personal)\b/i;

// ------------------------------------------------------------------ what in them is theirs
const QUESTIONS = new Set(['gap', 'mcq', 'choice', 'dropgap', 'match', 'order', 'writing', 'pq', 'survey', 'reflect', 'speaking', 'upload', 'media', 'communicativeActivity']);
/** The first question in a task, by its kind. */
export function questionIn(content?: JSONContent | null): string | undefined {
  if (!content) return undefined;
  if (QUESTIONS.has(content.type ?? '')) return content.type;
  for (const c of content.content ?? []) { const k = questionIn(c); if (k) return k; }
  return undefined;
}
function linesOf(n?: JSONContent | null): string[] {
  if (!n) return [];
  if (n.type === 'paragraph' || n.type === 'heading') return [(n.content ?? []).map((c) => c.text ?? '\uFFFC').join('')];
  return QUESTIONS.has(n.type ?? '') ? [] : (n.content ?? []).flatMap(linesOf).slice(0, 80);
}
/** A lesson's titles and instructions, and the lines in its tasks. */
export const tasksToRead = (tasks: { title?: string; instructions?: string; content?: JSONContent | null; fromHub?: boolean }[], level?: string): { text: string; ctx: Ctx; all: boolean }[] =>
  tasks.filter((t) => !t.fromHub).slice(0, 60).flatMap((t) => [
    { text: t.title ?? '', ctx: { kind: 'title' as const, level }, all: true },
    { text: t.instructions ?? '', ctx: { kind: 'instruction' as const, prev: t.title, level, task: questionIn(t.content) }, all: true },
    ...linesOf(t.content).map((text) => ({ text, ctx: { kind: 'text' as const, level }, all: false })),
  ].filter((x) => x.text.trim() && !/^(?:Task \d+|New task|Untitled.*)$/i.test(x.text.trim())));
