import type { JSONContent } from '@tiptap/react';
import type { ScriptLine } from './archive';
import { saidLines, sentencesOf, type Sentence } from './sentenceTimes';

// A part of a recording, from one second to another. Where a question’s answer is said is one (`heard` in the question;
// for learners it is in the answer key, so nothing about it is on their device before they check). What a task plays is
// another (`part` on its recording): the file stays whole, and the length, the sound wave, the script, the plays, the page
// of a printed code, a downloaded lesson and print all go by the part.

export type Span = { a: number; b: number };
export type HeardAt = Span & { media: string };
/** The shortest part there can be, in seconds. */
export const LEAST = 0.5;

const round = (t: number) => Math.round(t * 100) / 100;
/** A part as it is saved, or null when it isn’t one. */
export function spanOf(x: unknown): Span | null {
  const { a, b } = (x && typeof x === 'object' ? x : {}) as Partial<Span>;
  return typeof a === 'number' && typeof b === 'number' && a >= 0 && b < Infinity && b - a >= LEAST - 0.001 ? { a: round(a), b: round(b) } : null;
}
export function heardOf(x: unknown): HeardAt | null {
  const at = spanOf(x), media = (x as Partial<HeardAt> | null)?.media;
  return at && typeof media === 'string' && media ? { media, ...at } : null;
}
/** The start or the end moved: never past the other, never outside the recording. */
export function moved(at: Span, side: 'a' | 'b', t: number, long: number): Span {
  return side === 'a' ? { a: round(Math.max(0, Math.min(t, at.b - LEAST))), b: at.b } : { a: at.a, b: round(Math.min(long, Math.max(t, at.a + LEAST))) };
}
/** A moment in the part. Without one, always. */
export const within = (t: number, part?: Span | null) => !part || (t >= part.a - 0.1 && t <= part.b + 0.1);
/** What both have in common. Without a limit, all of it. */
export const inside = (at: Span, limit?: Span | null): Span | null => (limit ? spanOf({ a: Math.max(at.a, limit.a), b: Math.min(at.b, limit.b) }) : at);

/** The sentences a part covers: the first and the last, or null when it has none. A sentence counts when most of it is in. */
export function covered(sentences: readonly Sentence[], at: Span | null): [number, number] | null {
  if (!at) return null;
  const on = sentences.flatMap((s, i) => (Math.min(s.b, at.b) - Math.max(s.a, at.a) > (Math.min(s.b, 1e6) - s.a) / 2 ? [i] : []));
  return on.length ? [on[0], on[on.length - 1]] : null;
}
/** A press on a sentence: the part becomes that sentence, or grows to it. A press on one inside takes only that one. */
export function pressed(sentences: readonly Sentence[], at: Span | null, k: number, long: number): Span {
  const on = covered(sentences, at), [from, to] = !on || (k >= on[0] && k <= on[1]) ? [k, k] : [Math.min(on[0], k), Math.max(on[1], k)];
  return { a: round(sentences[from].a), b: round(Math.min(sentences[to].b, long)) };
}

/** “1:05”, “1:05.5” or “65.5” in seconds. null: it isn’t a time. */
export function secondsOf(text: string): number | null {
  const m = /^\s*(?:(\d{1,3}):)?(\d{1,4}(?:[.,]\d{1,2})?)\s*$/.exec(text);
  return m && !(m[1] && Number(m[2].replace(',', '.')) >= 60) ? Number(m[1] ?? 0) * 60 + Number(m[2].replace(',', '.')) : null;
}
/** The time with tenths, when it has any. */
export function clock(t: number): string {
  const tenths = Math.round(t * 10), s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${tenths % 10 ? '.' + (tenths % 10) : ''}`;
}

/** The part a player in a task has. null: all of the recording. A video always plays from start to end. */
export const partOf = (attrs: Record<string, unknown> | null | undefined): Span | null => (attrs && attrs.kind !== 'video' ? spanOf(attrs.part) : null);
/** The name of one part of one recording: two parts of the same recording are two things to play, to count and to print. */
export const placeKey = (media: string, part?: Span | null) => (part ? `${media}~${Math.round(part.a * 100)}-${Math.round(part.b * 100)}` : media);
export function placeOfKey(key: string): { media: string; part: Span | null } {
  const m = /^(.*)~(\d+)-(\d+)$/.exec(key);
  return m ? { media: m[1], part: { a: Number(m[2]) / 100, b: Number(m[3]) / 100 } } : { media: key, part: null };
}

/** The script of a part. A long line that is only partly in it keeps the sentences that are. A script without times can’t
 *  be cut, so it stays whole. */
export function linesIn(lines: ScriptLine[], part: Span | null | undefined, duration = Infinity): ScriptLine[] {
  if (!part || !lines.some((l) => l.t !== null)) return lines;
  const said = saidLines(lines, duration), sentences = sentencesOf(lines, duration), out: ScriptLine[] = [];
  for (const x of said) {
    if (x.a >= part.b - 0.05 || x.b <= part.a + 0.05) continue;
    const mine = sentences.filter((s) => s.i === x.i), at = x.inside ? null : covered(mine, part);
    if (!at && mine.length > 1) continue;
    const some = at && at[1] - at[0] + 1 < mine.length ? mine.slice(at[0], at[1] + 1) : null, line = lines[x.i], e = some ? some[some.length - 1].b : x.b;
    out.push({ ...line, ...(some ? { text: some.map((s) => s.text).join(' '), t: some[0].a } : {}), ...(e < Infinity ? { e } : {}) });
  }
  return out;
}

/** Every recording in a task that can play a part, with the part the task uses (videos can’t). */
export function soundsIn(n: JSONContent | null | undefined, out: { media: string; title: string; part: Span | null }[] = []) {
  const part = n ? partOf(n.attrs) : null;
  if (n && ['media', 'inlineMedia', 'offlineMedia'].includes(n.type ?? '') && n.attrs?.media && n.attrs.kind !== 'video' && !n.attrs.video && !out.some((x) => placeKey(x.media, x.part) === placeKey(n.attrs!.media, part))) out.push({ media: String(n.attrs.media), title: String(n.attrs.title || ''), part });
  n?.content?.forEach((x) => soundsIn(x, out));
  return out;
}
