import { clipLen, projectLen, type Clip, type Line, type Overlap, type Project, type Spoken, type Track } from './mix';
import { atRate, roomBehind, roomClips, speechTimeline, type SpeechInsertion } from './speechTimeline';
import type { SpeechTake } from './speech';
import { spokenText } from './performanceText';
import { turnGaps, wordsFor, WAYS, type Way } from '../../functions/speech/ways.js';

// The same listening said another way, as sums on the project. What is made is a new recording: nothing here changes
// the one that is open.

/** The lines an AI voice said, in order. Those of a recording a lesson was made with have no record of their voices. */
export function voicedLines(p: Project, made = false): Line[] {
  const used = new Set(p.tracks.flatMap((t) => (t.kind === 'voice' ? t.clips.map((c) => c.src) : [])));
  const own = p.lines.filter((l) => l.ai && used.has(l.ai.src) && spokenText(l.text));
  return (own.length || !made ? own : p.lines.filter((l) => spokenText(l.text))).sort((a, b) => a.a - b.a || a.b - b.b);
}
/** How the AI voices speak. Nothing when there are none, when they speak in different ways, or when it isn't known. */
export function wayOf(p: Project, saved?: Way): Way | undefined {
  const own = [...new Set(voicedLines(p).map((l) => l.ai!.way).filter((w) => WAYS.includes(w)))];
  return own.length ? (own.length === 1 ? own[0] : undefined) : saved;
}

export type AgainLine = { line: Line; who: string; text: string; voice: string; accent: string; direction: string; words: string };
/** What each voice says this time. The words stay the same: only Fast and messy has hesitations. */
export function againLines(p: Project, lines: Line[], way: Way, voices: string[]): AgainLine[] {
  const order = voicedLines(p, true), names = [...new Set(order.map((l) => speaker(p, l)))];
  return lines.map((line) => {
    const who = speaker(p, line), ai = line.ai, words = ai && ai.said === line.text ? ai.words : line.text;
    return {
      line, who, words, text: wordsFor(words, way, Math.max(0, order.indexOf(line))),
      voice: ai && voices.includes(ai.voice) ? ai.voice : voices[Math.max(0, names.indexOf(who)) % voices.length],
      accent: ai?.accent ?? '', direction: ai?.direction ?? '',
    };
  });
}
const speaker = (p: Project, l: Line) => (l.track && l.ai ? p.tracks.find((t) => t.id === l.track)?.name.trim() : '') || l.who?.trim() || p.tracks.find((t) => t.id === l.track)?.name.trim() || 'Speaker 1';

export type Again = { project: Project; sources: { id: string; name: string; samples: Float32Array }[] };
/** One line, or a recording whose voices were never apart: a recording with just these lines. */
export function freshAgain(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, /** People take turns, with no room sound. */ plain = false): Again {
  const said: SpeechInsertion[] = rows.map((r, i) => ({ speakerId: r.who, speaker: r.who, text: spokenText(r.text), gap: 0, take: takes[i], ai: spokenAs(r, way) }));
  const gaps = turnGaps(said.map((r) => ({ who: r.speaker, text: r.text, seconds: r.take.samples.length / r.take.rate })), plain ? 'natural' : way);
  return speechTimeline({ tracks: [], lines: [], gain: p.gain, loud: p.loud }, said.map((r, i) => ({ ...r, gap: gaps[i] })), rate, id, undefined, plain ? undefined : way);
}
export const spokenAs = (r: Pick<AgainLine, 'voice' | 'accent' | 'direction' | 'words'>, way: Way): Omit<Spoken, 'src' | 'said'> => ({ voice: r.voice, accent: r.accent, direction: r.direction, words: r.words, way });

/** The whole recording: each AI line in its place on its track. Music, effects, markers and people’s own voices move with it. */
export function wholeAgain(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, plain = false): Again {
  const over = way === 'messy' && !plain;
  const again = lay(p, rows, takes, way, rate, id, (gaps, i, kept, own) => (own ? (over ? gaps[i] : Math.max(0, gaps[i])) : Math.max(0, kept)));
  if (!over) return again;
  const room = roomBehind(again.project, 0, projectLen(again.project), rate, id);
  return { project: room.project, sources: [...again.sources, room.source] };
}
type Gap = (gaps: number[], i: number, /** As it is now: under 0, one starts before the other ends. */ kept: number, own: boolean) => number;
function lay(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, gapOf: Gap): Again {
  const sources: Again['sources'] = [], by = new Map(rows.map((r, i) => [r.line.ai!.src, { r, take: takes[i] }]));
  const tracks = p.tracks.filter((t) => !t.room);
  type Turn = { track: Track; clip: Clip; r?: AgainLine; samples?: Float32Array; seconds: number };
  const seen = new Set<string>(), turns: Turn[] = [];
  const all = tracks.filter((t) => t.kind === 'voice' && !t.music && !t.songRole).flatMap((track) => track.clips.filter((c) => c.src !== 'silence').map((clip) => ({ track, clip }))).sort((x, y) => x.clip.at - y.clip.at);
  for (const { track, clip } of all) {
    const again = by.get(clip.src);
    // A line cut in two is said again once.
    if (again && seen.has(clip.src)) continue;
    seen.add(clip.src);
    const samples = again && atRate(again.take, rate);
    turns.push({ track, clip, ...(again ? { r: again.r, samples } : {}), seconds: samples ? samples.length / rate : clipLen(clip) });
  }
  const saidBy = (c: Clip) => p.lines.find((l) => l.ai?.src === c.src)?.text ?? '. . . .';
  const gaps = turnGaps(turns.map((t) => ({ who: t.track.id, text: t.r ? spokenText(t.r.text) : saidBy(t.clip), seconds: t.seconds })), way);
  const silent = tracks.flatMap((t) => t.clips.filter((c) => c.src === 'silence'));
  const at: number[] = [];
  let end = 0, was = 0;
  turns.forEach((t, i) => {
    const before = turns[i - 1], kept = t.clip.at - was;
    // Between two AI lines the pause is this way's own. A gap the teacher made, or one beside another voice, stays.
    const own = i > 0 && !!(t.r || saidBy(t.clip) !== '. . . .') && !!(before.r || saidBy(before.clip) !== '. . . .') && !silent.some((c) => c.at < t.clip.at && c.at + clipLen(c) > was + 0.01);
    at[i] = i ? Math.max(at[i - 1], end + gapOf(gaps, i, kept, own)) : t.clip.at;
    end = Math.max(end, at[i] + t.seconds); was = Math.max(was, t.clip.at + clipLen(t.clip));
  });
  // A moment of the old recording in the new one: as far along between the same two turns.
  const marks = turns.map((t, i) => [t.clip.at, at[i]] as const).concat(turns.length ? [[was, end]] : []);
  const move = (t: number) => {
    const i = marks.reduce((found, [old], k) => (old <= t ? k : found), -1);
    if (i < 0) return t;
    const [a, b] = marks[i], next = marks[i + 1];
    return !next ? b + t - a : b + (next[0] - a > 0.001 ? ((t - a) * (next[1] - b)) / (next[0] - a) : 0);
  };
  const clipOf = new Map<Clip, Clip>(), lines: Line[] = [];
  turns.forEach((t, i) => {
    if (!t.r) return void clipOf.set(t.clip, { ...t.clip, at: at[i] });
    const src = id(), said = spokenText(t.r.text);
    sources.push({ id: src, name: `${t.r.who} · ${said.slice(0, 50)}`, samples: t.samples! });
    clipOf.set(t.clip, { ...t.clip, id: id(), src, a: 0, b: t.seconds, at: at[i], fadeIn: 0, fadeOut: 0 });
    lines.push({ ...t.r.line, id: id(), text: said, a: at[i], b: at[i] + t.seconds, ai: { ...spokenAs(t.r, way), src, said } });
  });
  for (const l of p.lines) {
    if (l.ai && by.has(l.ai.src)) continue;
    const on = turns.findIndex((t) => !t.r && t.track.id === l.track && l.a >= t.clip.at - 0.05 && l.a < t.clip.at + clipLen(t.clip));
    const a = on < 0 ? move(l.a) : l.a + at[on] - turns[on].clip.at;
    lines.push({ ...l, a, b: a + l.b - l.a });
  }
  const { over: _, ...rest } = p;
  const project: Project = {
    ...rest, lines: lines.sort((x, y) => x.a - y.a),
    tracks: tracks.map((t) => ({ ...t, clips: t.clips.flatMap((c) => { const made = clipOf.get(c); return made ? [made] : by.has(c.src) ? [] : [{ ...c, at: move(c.at) }]; }) })),
    ...(p.markers ? { markers: p.markers.map((m) => ({ ...m, t: move(m.t) })) } : {}),
  };
  return { project, sources };
}

const share: Record<Overlap, (g: number) => number> = { full: (g) => g, less: (g) => g / 2, off: () => 0.05 };
/** Whether AI voices talk over each other here, or did before it was turned down: more than one of them, in Fast and messy. */
export const overlaps = (p: Project) => { const said = voicedLines(p).filter((l) => l.ai!.way === 'messy'); return p.over ? new Set(said.map((l) => l.track)).size > 1 : said.some((l) => said.some((o) => o.track !== l.track && o.a < l.a && o.b > l.a + 0.01)); };
/** How much they do. Only the places where one speaks over another move, so a pause the teacher made stays. */
export function setOverlap(p: Project, to: Overlap, id: () => string): Project {
  const from = p.over ?? 'full';
  if (from === to) return p;
  const { project } = lay(p, [], [], 'messy', 0, id, (gaps, i, kept, own) => (own && gaps[i] < 0 && Math.abs(kept - share[from](gaps[i])) < 0.02 ? share[to](gaps[i]) : kept));
  const room = p.tracks.find((t) => t.room && t.clips.length);
  const end = Math.max(0, ...project.lines.filter((l) => l.ai).map((l) => l.b));
  return {
    ...project, ...(to === 'full' ? {} : { over: to }),
    tracks: p.tracks.flatMap((t) => (t === room ? [{ ...t, clips: roomClips(Math.min(...room.clips.map((c) => c.at)), end, room.clips[0].src, Math.max(...room.clips.map(clipLen)), id) }] : project.tracks.filter((x) => x.id === t.id))),
  };
}
/** The room sound of a recording: as it was made, quieter or off. */
export const ROOM_GAINS = [1, 0.4, 0];
export const roomTrack = (p: Project) => p.tracks.find((t) => t.room);
