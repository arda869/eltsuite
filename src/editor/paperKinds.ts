import type { JSONContent } from '@tiptap/react';

// The kinds of element in a task, named the way the “Write it for paper” job knows them.
// Only these names leave the browser: never the task's words.
const KIND_OF: Record<string, string> = {
  gap: 'gap',
  dropgap: 'dragWords',
  choice: 'dropdown',
  mcq: 'radio',
  match: 'match',
  order: 'order',
  wordbank: 'wordBank',
  textBox: 'textbox',
  writing: 'writing',
  table: 'table',
  highlight: 'highlight',
  picture: 'picture',
  pq: 'speaking',
};

export function paperKinds(content: JSONContent | null | undefined): string[] {
  const out = new Set<string>();
  const walk = (n: JSONContent | undefined) => {
    if (!n) return;
    const k = n.type && KIND_OF[n.type];
    if (k) out.add(n.type === 'mcq' && n.attrs?.multi ? 'checkbox' : k);
    if (n.type === 'mediaPlayer' || n.type === 'audio') out.add(n.attrs?.kind === 'video' ? 'video' : 'audio');
    n.content?.forEach(walk);
  };
  walk(content ?? undefined);
  return [...out].slice(0, 12);
}
