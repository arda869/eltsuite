import type { JSONContent } from '@tiptap/react';
import type { Sentence } from './sentenceTimes';

// “I didn’t catch that”: a learner presses once and only the moment is kept. Which words that was is worked out here,
// the same for the learner, for the teacher in class and beside the learner’s answers: the sentence being said at the
// press and the one before it. A script without times, or none: the last eight seconds.

export type Part = { a: number; b: number; text: string };
/** Pressed twice within this many seconds of the recording is one moment. */
export const NEAR = 4;
const LAST = 8;

const at = (cells: readonly { a: number }[], t: number) => { let k = -1; while (k + 1 < cells.length && cells[k + 1].a <= t + 0.05) k++; return k; };
const join = (cells: readonly Sentence[]) => cells.map((x) => x.text).filter(Boolean).join(' ');

/** What one press is about. */
export function partAt(sentences: readonly Sentence[], t: number, long = Infinity): Part {
  const k = at(sentences, t);
  if (k < 0) return { a: Math.max(0, t - LAST), b: Math.max(1, Math.min(t, long)), text: '' };
  const from = Math.max(0, k - 1);
  return { a: sentences[from].a, b: Math.min(sentences[k].b, long), text: join(sentences.slice(from, k + 1)) };
}

export type Press = { who: string; t: number };
export type Missed = Part & { who: string[] };
/** What most learners didn’t catch, the hardest first. One learner counts once, however often they pressed. */
export function missedParts(sentences: readonly Sentence[], presses: readonly Press[], long = Infinity): Missed[] {
  const said = sentences.length > 0, top = Math.max(0, ...presses.map((p) => p.t)), step = LAST / 2;
  const cells: readonly Sentence[] = said ? sentences : Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => ({ text: '', i, a: i * step, b: (i + 1) * step }));
  const covers = (t: number): [number, number] => {
    const k = said ? at(cells, t) : Math.floor(t / step);
    return k < 0 ? [0, 0] : [Math.max(0, said ? k - 1 : Math.floor(Math.max(0, t - LAST) / step)), k];
  };
  let left = presses.filter((p) => Number.isFinite(p.t) && p.t >= 0).map((p) => ({ ...p, on: covers(p.t) }));
  const out: Missed[] = [];
  while (left.length && cells.length) {
    const who = cells.map((_, i) => new Set(left.filter((p) => p.on[0] <= i && p.on[1] >= i).map((p) => p.who))), most = Math.max(...who.map((w) => w.size)), a = who.findIndex((w) => w.size === most);
    let b = a;
    // Both sentences of the same presses go together: nobody can say which of the two it was.
    while (b + 1 < cells.length && b - a < (said ? 1 : 2) && who[b + 1].size === most && [...who[b + 1]].every((w) => who[a].has(w))) b++;
    const mine = left.filter((p) => p.on[0] <= b && p.on[1] >= a), run = cells.slice(a, b + 1);
    out.push({ a: said ? run[0].a : Math.max(run[0].a, Math.min(...mine.map((p) => p.t)) - LAST, 0), b: Math.min(said ? run[run.length - 1].b : Math.max(...mine.map((p) => p.t)), long), text: join(run), who: [...who[a]] });
    left = left.filter((p) => !(p.on[0] <= b && p.on[1] >= a));
  }
  return out;
}

const isRecording = (n: JSONContent) => (n.type === 'media' || n.type === 'inlineMedia') && !!n.attrs?.media && n.attrs.kind !== 'video';
/** The recordings in a task. */
export function recordingsIn(n: JSONContent | null | undefined, out: { media: string; title: string; caught: boolean }[] = []) {
  if (n && isRecording(n) && !out.some((x) => x.media === n.attrs!.media)) out.push({ media: String(n.attrs!.media), title: String(n.attrs!.title || ''), caught: n.attrs!.caught === true });
  n?.content?.forEach((x) => recordingsIn(x, out));
  return out;
}
export const withCaught = (n: JSONContent, on: boolean): JSONContent => ({ ...n, ...(isRecording(n) ? { attrs: { ...n.attrs, caught: on } } : {}), ...(n.content ? { content: n.content.map((x) => withCaught(x, on)) } : {}) });
