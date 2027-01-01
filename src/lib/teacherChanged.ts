import type { Response, Responses } from './tasks';

// What a teacher changed in a learner's own answer while the lesson is taught: in words, for the learner to see for a moment.

/** The part that changed, in whole words. `was` is empty for words that are new, `now` for words taken out. */
export function wordsChanged(before: string, after: string): { was: string; now: string } | null {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  let s = 0, e = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const was = a.slice(s, a.length - e).join('').replace(/\s+/g, ' ').trim(), now = b.slice(s, b.length - e).join('').replace(/\s+/g, ' ').trim();
  return was === now ? null : { was, now };
}
type Node = { type?: string; text?: string; content?: Node[] };
/** Writing with its looks, as plain words: a word made bold is no other word. */
const said = (n: Node): string => n.text ?? (n.content ?? []).map(said).join(n.type === 'paragraph' || n.type === 'heading' ? '' : ' ');
const plain = (v: unknown) => ((v as Node | null)?.type === 'doc' ? said(v as Node) : v);
/** The first text in an answer that isn't the same: an answer can have several boxes. */
export function textChanged(old: unknown, next: unknown): { was: string; now: string } | null {
  const before = plain(old), after = plain(next);
  if (typeof before === 'string' || typeof after === 'string') return wordsChanged(typeof before === 'string' ? before : '', typeof after === 'string' ? after : '');
  const a = (before ?? {}) as Record<string, unknown>, b = (after ?? {}) as Record<string, unknown>;
  if (typeof a !== 'object' || typeof b !== 'object') return null;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const c = textChanged(a[k], b[k]); if (c) return c; }
  return null;
}
const MOST = 48, some = (t: string) => (t.length > MOST ? t.slice(0, MOST).replace(/\s\S*$/, '') + '…' : t);
/** In a learner's words. */
export const changeSays = (who: string, { was, now }: { was: string; now: string }) =>
  !was ? `${who} added “${some(now)}”.` : !now ? `${who} took out “${some(was)}”.` : `${who} changed “${some(was)}” to “${some(now)}”.`;

/** The teacher's change to one answer, letter by letter: `from` is the answer before they began, until the learner writes again. */
export type Taught = { q: string; by: string; from: Response | undefined; now: Response | undefined; n: number };
export const taughtNext = (t: Taught | null, q: string, by: string, own: Responses, next: Response): Taught =>
  ({ q, by, from: t && t.q === q && t.by === by && JSON.stringify(t.now) === JSON.stringify(own[q]) ? t.from : own[q], now: next, n: (t?.n ?? 0) + 1 });
