import type { JSONContent } from '@tiptap/react';
import { newId } from './tasks';

/** Shared documents belong to the class they were made in, so tasks that come from a file, a colleague or the Resource
    Hub get documents of their own, from the same starting text. A document from My Files stays that file. */
export async function ownDocuments<T>(contents: T[]): Promise<T[]> {
  const keys = new Map<string, string>();
  const walk = (n: JSONContent): JSONContent => {
    if (n.type === 'collab' && n.attrs?.docKey && !n.attrs.fileDoc) {
      const old = String(n.attrs.docKey);
      if (!keys.has(old)) keys.set(old, newId() + newId());
      return { ...n, attrs: { ...n.attrs, docKey: keys.get(old) } };
    }
    return n.content ? { ...n, content: n.content.map(walk) } : n;
  };
  const made = contents.map((c) => (c && typeof c === 'object' ? (walk(c as JSONContent) as T) : c));
  if (keys.size) {
    const { copyState } = await import('../collab/provider');
    await Promise.all([...keys].map(([old, key]) => copyState(`${old}~t`, `${key}~t`).catch(() => false)));
  }
  return made;
}
