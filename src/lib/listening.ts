import { addTime, cutTime } from './timelineEdits';
import { clipEnd, projectLen, type Clip, type Line, type Marker, type Project, type Track } from './mix';
import type { PausePoint } from './archive';

// The listening tools of the Recording editor, as sums on the project: pause points, gaps to repeat, long pauses
// and the slower copy. The editor shows them; nothing here plays or draws.

export const MOST_POINTS = 50;
export const byTime = (p: Project) => [...(p.markers ?? [])].sort((a, b) => a.t - b.t);
export const pausePoints = (p: Project) => byTime(p).filter((m) => m.pause);
export const nextMarker = (p: Project) => `Marker ${1 + Math.max(0, ...(p.markers ?? []).map((m) => Number(/^Marker (\d+)$/.exec(m.name)?.[1] ?? 0)))}`;
// What goes on the saved sound’s record: only the pause points, and only what the learner’s player needs.
export const savedPoints = (p: Project): PausePoint[] =>
  pausePoints(p).slice(0, MOST_POINTS).map((m) => ({ id: m.id, t: +m.t.toFixed(2), name: m.name.trim().slice(0, 80), ...(m.ask?.trim() ? { ask: m.ask.trim().slice(0, 500) } : {}), ...(m.wait ? { wait: m.wait } : {}), ...(m.answer ? { answer: true } : {}) }));

export const isCue = (l: Line) => /^\([^)]*\)$/.test(l.text.trim());
/** A voice whose loudness can be evened out: not music, and not a part of a song. */
export const canEven = (t: Track) => t.kind === 'voice' && !t.music && !t.songRole;
export const isSilence = (c: Clip) => c.src === 'silence';
const trackOf = (p: Project, l: Line) => (l.track && p.tracks.some((t) => t.id === l.track && t.kind === 'voice') ? l.track : p.tracks.find((t) => t.kind === 'voice')?.id);
export const spokenLines = (p: Project) => p.lines.filter((l) => l.text.trim() && !isCue(l) && trackOf(p, l) && !p.tracks.find((t) => t.id === trackOf(p, l))?.music).sort((a, b) => a.a - b.a || a.b - b.b);

// A silence named “Repeat” after each spoken line, on its speaker’s track. Lines said over each other get one,
// after the last of them ends. A line that has its gap already keeps it.
export function addRepeats(p: Project, how: 'line' | number, id: () => string): { project: Project; added: number } {
  const groups: { track: string; b: number; len: number }[] = [];
  for (const l of spokenLines(p)) {
    const last = groups[groups.length - 1], len = l.b - l.a;
    if (last && l.a < last.b - 0.02) {
      if (l.b > last.b) (last.b = l.b), (last.track = trackOf(p, l)!);
      last.len = Math.max(last.len, len);
    } else groups.push({ track: trackOf(p, l)!, b: l.b, len });
  }
  const has = (t: number) => p.tracks.some((tr) => tr.clips.some((c) => isSilence(c) && c.caption === REPEAT && Math.abs(c.at - t) < 0.05));
  const todo = groups.filter((g) => !has(g.b));
  let project = p;
  for (const g of todo.reverse()) {
    const d = Math.min(120, how === 'line' ? g.len : how);
    project = addTime(project, g.b, d, g.track, { id: id(), src: 'silence', caption: REPEAT, a: 0, b: d, at: g.b, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }, id);
  }
  return { project, added: todo.length };
}
export const REPEAT = 'Repeat';

export type Span = [number, number];
export function join(spans: Span[], gap = 0): Span[] {
  const out: Span[] = [];
  for (const [a, b] of spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
// Where a clip has a voice in it, in the recording’s time. loud: the highest point of each stretch of its sound,
// step seconds long, from the start of the sound.
export function voiceSpans(c: Clip, loud: ArrayLike<number>, step: number): Span[] {
  const from = Math.max(0, Math.round(c.a / step)), to = Math.min(loud.length, Math.round(c.b / step));
  let top = 0;
  for (let i = from; i < to; i++) top = Math.max(top, loud[i]);
  const thr = Math.max(0.015, top * 0.06), out: Span[] = [];
  for (let i = from; i < to; i++) {
    if (loud[i] < thr) continue;
    const a = c.at + i * step - c.a, last = out[out.length - 1];
    if (last && a <= last[1] + 0.06) last[1] = a + step;
    else out.push([a, a + step]);
  }
  return out;
}
// Every pause longer than keep: where no voice track has a voice, between the first word and the last. Silences the
// teacher added and Repeat gaps are not pauses.
export function longPauses(p: Project, voices: (c: Clip) => Span[], keep: number): Span[] {
  const spoken: Span[] = [], kept: Span[] = [];
  for (const t of p.tracks) if (t.kind === 'voice' && !t.music) for (const c of t.clips) (isSilence(c) ? kept.push([c.at, clipEnd(c)]) : spoken.push(...voices(c)));
  const talk = join(spoken);
  if (!talk.length) return [];
  const end = talk[talk.length - 1][1], all = join([...talk, ...kept]);
  return all.slice(1).map((s, i): Span => [all[i][1], s[0]]).filter(([a, b]) => b <= end && a >= talk[0][0] && b - a > keep + 0.03);
}
// Each long pause cut to what is kept, on every track: the middle goes, so a word never loses its soft end.
export function shortenPauses(p: Project, pauses: Span[], keep: number, id: () => string): { project: Project; count: number; saved: number } {
  let project = p, saved = 0;
  for (const [a, b] of [...pauses].reverse()) {
    project = cutTime(project, a + keep / 2, b - keep / 2, id, 0.01);
    saved += b - a - keep;
  }
  return { project, count: pauses.length, saved };
}

// The same recording at another speed: every time divided by it, each raw sound one that is stretched the same way.
export function slower(p: Project, speed: number, src: (id: string) => string): Project {
  const s = (t: number) => t / speed;
  return {
    ...p,
    tracks: p.tracks.map((t): Track => ({ ...t, clips: t.clips.map((c) => ({ ...c, src: isSilence(c) ? c.src : src(c.src), a: s(c.a), b: s(c.b), at: s(c.at), fadeIn: s(c.fadeIn), fadeOut: s(c.fadeOut) })) })),
    lines: p.lines.map((l) => ({ ...l, a: s(l.a), b: s(l.b), ...(l.ai ? { ai: { ...l.ai, src: src(l.ai.src) } } : {}) })),
    ...(p.markers ? { markers: p.markers.map((m): Marker => ({ ...m, t: s(m.t) })) } : {}),
  };
}
export const slowName = (title: string, speed: number) => `${title.trim() || 'Recording'} (slower, ${Math.round(speed * 100)}%)`;
// The pause points stay in the learner’s own time: only when they come moves.
export const slowLength = (p: Project, speed: number) => projectLen(p) / speed;
