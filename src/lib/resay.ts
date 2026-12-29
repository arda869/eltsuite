import type { Span } from './listening';
import { talkIn } from './tidy';
import { clipLen, type Clip, type Project } from './mix';
import { clearPart } from './timelineEdits';

// One sentence recorded again: where it is in the sound, and the new take put in its place. The window is
// media/SayAgain.tsx.

const NEAR = 1e-6, LEAD = 0.05, TAIL = 0.08;
export type Said = { text: string; a: number; b: number };
/** A sentence to say again. Without words (a stretch chosen on the wave) its text is empty. room: where the words before and after it end and start. */
export type SayPart = Said & { room: Span };

const ENDS = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|No|vs|etc|e\.g|i\.e|a\.m|p\.m))[.!?…]+["'”’)]*\s+(?=["'“‘(]?[\p{Lu}\p{N}])/gu;
/** The sentences of a line, each with its time. A line knows only when it starts and ends, so the sentences are
 *  told apart at the pauses between them. When a pause can’t be found, the line stays whole. */
export function sentencesOf(line: Said, voice: Span[]): Said[] {
  const { a, b } = line, text = line.text.trim(), texts: string[] = [];
  let from = 0;
  for (const m of text.matchAll(ENDS)) { texts.push(text.slice(from, m.index + m[0].length).trim()); from = m.index + m[0].length; }
  texts.push(text.slice(from));
  if (texts.length < 2) return [{ text, a, b }];
  const inside = voice.map(([s, e]): Span => [Math.max(a, s), Math.min(b, e)]).filter(([s, e]) => e > s).sort((x, y) => x[0] - y[0]);
  const pauses = inside.slice(1).map((s, i): Span => [inside[i][1], s[0]]).filter(([s, e]) => e - s >= 0.15);
  const first = inside[0]?.[0] ?? a, last = inside[inside.length - 1]?.[1] ?? b, all = texts.reduce((n, t) => n + t.length, 0);
  const cuts: Span[] = [];
  let done = 0;
  for (const [i, t] of texts.slice(0, -1).entries()) {
    done += t.length;
    // Where the pause should be by the length of the words, and how far from there it may be.
    const want = first + ((last - first) * done) / all, room = 0.35 * ((last - first) * Math.min(t.length, texts[i + 1].length)) / all + 0.2;
    const near = pauses.filter(([s]) => s > (cuts[cuts.length - 1]?.[1] ?? a)).map((x) => ({ x, off: Math.abs((x[0] + x[1]) / 2 - want) - (x[1] - x[0]) / 2 })).filter((x) => x.off <= room).sort((x, y) => x.off - y.off)[0];
    if (!near) return [{ text, a, b }];
    cuts.push(near.x);
  }
  return texts.map((t, i) => ({ text: t, a: i ? cuts[i - 1][1] : a, b: i < cuts.length ? cuts[i][0] : b }));
}

/** A line’s sentences, ready to say again. own: every line of the same voice. */
export function sayParts(line: Said & { id: string }, own: (Said & { id: string })[], voice: Span[]): SayPart[] {
  const rest = own.filter((l) => l.id !== line.id), parts = sentencesOf(line, voice);
  const from = Math.max(0, ...rest.filter((l) => l.a < line.a && l.b <= line.a + 0.05).map((l) => l.b)), to = Math.min(Infinity, ...rest.filter((l) => l.a >= line.b - 0.05).map((l) => l.a));
  return parts.map((x, i) => ({ ...x, room: [parts[i - 1]?.b ?? from, parts[i + 1]?.a ?? to] }));
}
/** The part of the sound a sentence really takes: from its first word to its last, so the pauses around it stay. */
export function spokenPart(voice: Span[], a: number, b: number, /** Where the words before and after it end and start. */ before = 0, after = Infinity): Span {
  const own = voice.filter(([s, e]) => e > a + 0.02 && s < b - 0.02);
  if (!own.length) return [a, b];
  // The voice carries on over the edge a little when a word’s soft end is past it. Further than that it is somebody’s next words.
  const s = own[0][0], e = own[own.length - 1][1];
  return [Math.max(before, s < a - 0.3 ? a : s - LEAD), Math.min(after, e > b + 0.3 ? b : e + TAIL)];
}
/** The words in a take, without the wait before and after them. null: there is no voice in it. */
export function takePart(spans: Span[], long: number): Span | null {
  const said = talkIn(spans);
  return said.length ? [Math.max(0, said[0][0] - LEAD), Math.min(long, said[said.length - 1][1] + TAIL)] : null;
}

/** The volume that makes a new take as loud as the voice around it, never so loud that it breaks up. */
export function matchGain(want: number | null, take: number | null, peak: number): number {
  const g = want === null || take === null ? 1 : 10 ** ((want - take) / 20);
  return +Math.max(0.1, Math.min(3, 0.98 / Math.max(0.001, peak), g)).toFixed(3);
}

/** The new take takes the old one’s place on its track, and everything after it moves to fit: every voice, the script,
 *  the markers, and effects that start later. Music that is playing across it plays on. */
export function replacePart(p: Project, track: string, a: number, b: number, take: { src: string; a: number; b: number; gain: number }, id: () => string): Project {
  const len = take.b - take.a, by = len - (b - a), end = Math.min(b, b + by);
  const old = p.tracks.find((t) => t.id === track)?.clips.find((c) => c.at < b - NEAR && c.at + clipLen(c) > a + NEAR);
  const along = (c: Clip) => (c.at >= b - NEAR ? { ...c, at: c.at + by } : c);
  const first = p.tracks.find((t) => t.kind === 'voice')?.id;
  const own = (t: number) => (t <= a ? t : t >= b - NEAR ? t + by : a + ((t - a) * len) / Math.max(NEAR, b - a));
  const other = (t: number) => (t >= b - NEAR ? t + by : Math.min(t, end));
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (t.id === track) {
        const clip: Clip = { id: id(), src: take.src, a: take.a, b: take.b, at: a, gain: take.gain, fx: old?.fx ?? '', fadeIn: 0.02, fadeOut: 0.02 };
        return { ...t, clips: [...clearPart(t.clips, a, b, id, 0.01).map(along), clip].sort((x, y) => x.at - y.at) };
      }
      const talks = t.kind === 'voice' && !t.music && !t.songRole && !t.room;
      return { ...t, clips: (talks ? clearPart(t.clips, end, b, id, 0.01) : t.clips).map(along) };
    }),
    lines: p.lines.map((l) => { const to = (l.track && p.tracks.some((t) => t.id === l.track) ? l.track : first) === track ? own : other; return { ...l, a: to(l.a), b: to(l.b) }; }),
    ...(p.markers ? { markers: p.markers.map((m) => ({ ...m, t: own(m.t) })) } : {}),
  };
}

/** Only this stretch of a recording, to hear it by itself. */
export function onlyPart(p: Project, a: number, b: number): Project {
  return { ...p, lines: [], markers: undefined, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.flatMap((c) => {
    const s = Math.max(a, c.at), e = Math.min(b, c.at + clipLen(c));
    return e - s < 0.005 ? [] : [{ ...c, a: c.a + s - c.at, b: c.a + e - c.at, at: s - a, fadeIn: s > c.at ? 0 : c.fadeIn, fadeOut: e < c.at + clipLen(c) ? 0 : c.fadeOut }];
  }) })) };
}
