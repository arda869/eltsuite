import { useRef, type KeyboardEvent } from 'react';
import { undoKeyOf } from '../editor/undoKey';
import type { MiniItem } from './model';

// Lists pasted into the lines of a game: how they are cut into rows, and one paste as one step to undo.

// “word - meaning”, “word: meaning”, “word = meaning”. A dash needs a space on each side and a colon one after it, so
// “ice-cream” and “10:30” stay whole.
const SIGNS = [/\s*=\s*/, /\s+[-–—]\s+/, /:\s+/];
/** The rows of a list, each cut in two or more: at tabs, or, when no line has one, at the sign most lines have. */
export function pastedRows(text: string): string[][] {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.some((l) => l.includes('\t'))) return lines.map((l) => l.split('\t').map((x) => x.trim()));
  if (lines.length < 2) return lines.map((l) => [l.trim()]);
  const first = (l: string) => SIGNS.map((s, k) => ({ k, at: l.trim().search(s) })).filter((x) => x.at > 0).sort((a, b) => a.at - b.at)[0]?.k;
  const many = (test: (l: string) => boolean) => lines.filter(test).length, most = (n: number) => n * 2 > lines.length;
  const sign = SIGNS.map((s, k) => ({ s, n: many((l) => l.trim().search(s) > 0), lead: k ? many((l) => first(l) === k) : lines.length })).filter((x) => most(x.n)).sort((a, b) => b.lead - a.lead)[0]?.s;
  return lines.map((l) => {
    const line = l.trim(), m = sign && line.match(sign);
    return m && m.index ? [line.slice(0, m.index).trim(), line.slice(m.index + m[0].length).trim()].filter((x, i) => !i || x) : [line];
  });
}

/** A list put in at once is one step: Ctrl+Z takes all of it back, and Ctrl+Y puts it in again. Typing done since is undone first, by the
 * field it was done in. `latest`: the lines as they are now. */
export function useOneStep(latest: () => MiniItem[], put: (items: MiniItem[]) => void) {
  const steps = useRef<{ before: MiniItem[]; after: MiniItem[] }[]>([]), undone = useRef<{ before: MiniItem[]; after: MiniItem[] }[]>([]);
  const is = (items: MiniItem[]) => JSON.stringify(items) === JSON.stringify(latest());
  return {
    /** Puts these lines in as one step. */
    step: (after: MiniItem[]) => { steps.current.push({ before: latest(), after }); undone.current = []; put(after); },
    onKeyDownCapture: (e: KeyboardEvent) => {
      const what = undoKeyOf(e), from = what === 'undo' ? steps : undone, to = what === 'undo' ? undone : steps, last = what ? from.current[from.current.length - 1] : undefined;
      if (!last || !is(what === 'undo' ? last.after : last.before)) return;
      e.preventDefault(); e.stopPropagation(); from.current.pop(); to.current.push(last); put(what === 'undo' ? last.before : last.after);
    },
  };
}
