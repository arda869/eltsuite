import { useEffect, useRef } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { Task } from '../lib/tasks';
import { wanted } from './live';

const first = new Set<string>();
/** Learns how this teacher writes from a lesson of their own that they open: its titles and instructions, and the lines
 *  in its tasks that ask for something. Once per visit, when nothing else is going on. */
export function useOwnTasks(uid: string, lesson: string, tasks: Pick<Task, 'title' | 'instructions' | 'content'>[], level: string | undefined, names: string[]) {
  const now = useRef({ tasks, names }); now.current = { tasks, names };
  const there = tasks.length > 0;
  useEffect(() => {
    if (!there || !lesson || !wanted(uid) || first.has(uid + lesson)) return;
    const timer = window.setTimeout(() => {
      const go = () => void import('./brain').then((m) => m.brainOf(uid)).then((b) => {
        first.add(uid + lesson);
        b.p.setNames(now.current.names);
        b.read(now.current.tasks.slice(0, 60).flatMap((t) => [
          { text: t.title ?? '', ctx: { kind: 'title' as const, level }, all: true },
          { text: t.instructions ?? '', ctx: { kind: 'instruction' as const, prev: t.title, level, task: questionIn(t.content) }, all: true },
          ...linesOf(t.content).map((text) => ({ text, ctx: { kind: 'text' as const, level }, all: false })),
        ].filter((x) => x.text.trim() && !/^(?:Task \d+|New task|Untitled.*)$/i.test(x.text.trim()))));
      }).catch(() => {});
      if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 5000 }); else go();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [uid, lesson, there, level]);
}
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
