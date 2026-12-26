import type { Mark } from '../lib/tasks';

// Feedback on writing goes to the learner as the comment on their answer, so lessons, reports, portfolios and downloads
// show it with nothing new to learn. The headings let the lesson show it as what went well and what to try next.

export type Written = { well: string; next: string; tip: string };
const HEADS = { well: 'What went well', next: 'Try this next', tip: 'The task' } as const;
export const joinFeedback = (f: Written) => (['well', 'next', 'tip'] as const).filter((k) => f[k].trim()).map((k) => `${HEADS[k]}\n${f[k].trim().replace(/\n{2,}/g, '\n')}`).join('\n\n');
/** The parts of a comment made by joinFeedback; null for any other comment. */
export function splitFeedback(comment: string | null | undefined): Written | null {
  const out: Written = { well: '', next: '', tip: '' };
  for (const part of String(comment ?? '').trim().split(/\n{2,}/)) {
    const [head, ...rest] = part.split('\n'), key = (Object.keys(HEADS) as (keyof Written)[]).find((k) => HEADS[k] === head.trim());
    if (!key || out[key] || !rest.length) return null;
    out[key] = rest.join('\n');
  }
  return out.well && out.next ? out : null;
}
/** What the learner has been given for one text, or null when it is still with the teacher. */
export const givenOf = (m: Partial<Mark> | null | undefined) => (m && (m.given || m.score != null) ? splitFeedback(m.comment) : null);
