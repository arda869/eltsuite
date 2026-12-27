import type { JSONContent } from '@tiptap/react';

// How long a task's gaps are when the teacher chose a length (Gaps, in the task's settings): the same on
// paper, on screen and in the Resource Hub. Only the choice is ever passed on, never a length measured from
// an answer, so a learner can't read anything from it.

export type GapLength = 'short' | 'medium' | 'long';
export const gapLength = (value: unknown): GapLength | undefined => (value === 'short' || value === 'medium' || value === 'long' ? value : undefined);
/** The `blank` of a printed run (src/lib/worksheet.ts) for each length. */
export const GAP_BLANK: Record<GapLength, number> = { short: 8, medium: 18, long: 36 };
/** How wide a blank is drawn, in letters’ height (em). */
export const blankEm = (blank: number) => Math.min(8, Math.max(2.6, blank * 0.2));

/** Long gaps in a table: one with a line of its cell to itself (or only something as short as “£” before it) is as
 * wide as the cell. By the gap's id, with the room in em that what is before it takes. */
export function cellWideGaps(content: JSONContent | null | undefined, length: unknown): Map<string, number> {
  const wide = new Map<string, number>();
  if (length !== 'long') return wide;
  const line = (nodes: JSONContent[]) => {
    const at = nodes.findIndex((node) => node.type === 'gap'), gap = nodes[at];
    if (!gap?.attrs?.id || gap.attrs.example || gap.attrs.letters || gap.attrs.stem) return;
    if (nodes.some((node, i) => i !== at && node.type !== 'text') || nodes.slice(at + 1).some((node) => node.text?.trim())) return;
    const before = nodes.slice(0, at).map((node) => node.text ?? '').join('');
    if (before.trim().length <= 2) wide.set(String(gap.attrs.id), before.trim().length * 0.7 + (before ? 0.3 : 0));
  };
  const walk = (node: JSONContent, inCell: boolean) => {
    const cell = inCell || node.type === 'tableCell' || node.type === 'tableHeader';
    if (cell && node.type === 'paragraph') {
      let from = 0;
      const nodes = node.content ?? [];
      nodes.forEach((child, i) => { if (child.type === 'hardBreak') { line(nodes.slice(from, i)); from = i + 1; } });
      line(nodes.slice(from));
    } else node.content?.forEach((child) => walk(child, cell));
  };
  if (content) walk(content, false);
  return wide;
}
