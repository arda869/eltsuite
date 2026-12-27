import { clipLen, projectLen, type Clip, type Line, type Overlap, type Project, type Spoken, type Track } from './mix';
import { atRate, roomBehind, roomClips, speechTimeline, type SpeechInsertion } from './speechTimeline';
import type { SpeechTake } from './speech';
import { spokenText } from './performanceText';
import { NOISE_GAIN, turnGaps, turnPlan, wordsFor, WAYS, type Begins, type Way } from '../../functions/speech/ways.js';
import { calmScript, type MessyLine } from '../../functions/speech/messy.js';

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

export type AgainLine = { /** The line whose place it takes. */ line: Line; who: string; text: string; voice: string; accent: string; direction: string; words: string; begins?: Begins; from?: Spoken['from'] };
/** The talk as it was before it was made messy, line by line: what goes to be made Fast and messy, and what comes back. */
type Calm = { line: Line; who: string; words: string; text?: string; begins?: Begins; from?: Spoken['from'] };
export function calmLines(p: Project, lines: Line[]): Calm[] {
  // A noise chosen on its own is that noise.
  if (lines.length === 1 && lines[0].ai?.begins === 'over') return [{ line: lines[0], who: speaker(p, lines[0]), words: lines[0].text }];
  const out: Calm[] = [], done = new Set<number>();
  for (const line of lines) {
    const who = speaker(p, line), ai = line.ai, from = ai?.from;
    if (from) {
      const all = lines.filter((l) => l.ai?.from?.n === from.n);
      // Nobody has changed these lines: the first words come back, once.
      if (all.every((l) => l.ai!.said === l.text)) { if (!done.has(from.n)) out.push({ line, who: from.who, words: from.words }); done.add(from.n); continue; }
    }
    // A line the teacher changed is said as it is now. A listening noise belongs to the messy talk only.
    if (ai?.begins === 'over') continue;
    const words = ai && !from && ai.said === line.text ? ai.words : line.text;
    out.push({ line, who, words: ai?.begins ? calmScript([{ text: words, begins: ai.begins }])[0].text : words });
  }
  return out;
}
/** Whether this talk is messy as real talk is: people cut in and make noises, and the script says where. */
export const isMessyTalk = (lines: Line[]) => lines.some((l) => l.ai?.begins);
/** What each voice says this time. script: the talk made messy, from the calm lines. One line on its own only hesitates. */
export function againLines(p: Project, lines: Line[], way: Way, voices: string[], script?: MessyLine[]): AgainLine[] {
  const order = voicedLines(p, true), names = [...new Set(order.map((l) => speaker(p, l)))];
  const calm: Calm[] = way === 'messy' && isMessyTalk(lines) ? lines.map((line) => ({ line, who: speaker(p, line), words: line.ai?.words ?? line.text, text: line.text, begins: line.ai?.begins, from: line.ai?.from })) : calmLines(p, lines);
  const rows: Calm[] = !script ? calm : script.map((l) => { const was = calm[l.from]; return { line: was.line, who: l.speaker, words: spokenText(l.text), text: l.text, begins: l.begins, from: { n: l.from, who: was.who, words: was.words } }; });
  return rows.map(({ line, who, words, text, begins, from }) => {
    // The voice of whoever says it, which may not be whoever had this place.
    const own = speaker(p, line) === who ? line : order.find((l) => speaker(p, l) === who) ?? line, ai = own.ai;
    return {
      line, who, words, text: text ?? wordsFor(words, way, Math.max(0, order.indexOf(line))),
      voice: ai && voices.includes(ai.voice) ? ai.voice : voices[Math.max(0, names.indexOf(who)) % voices.length],
      accent: ai?.accent ?? '', direction: own === line ? ai?.direction ?? '' : '', ...(begins ? { begins } : {}), ...(from ? { from } : {}),
    };
  });
}
const speaker = (p: Project, l: Line) => (l.track && l.ai ? p.tracks.find((t) => t.id === l.track)?.name.trim() : '') || l.who?.trim() || p.tracks.find((t) => t.id === l.track)?.name.trim() || 'Speaker 1';

export type Again = { project: Project; sources: { id: string; name: string; samples: Float32Array }[] };
/** One line, or a recording whose voices were never apart: a recording with just these lines. */
export function freshAgain(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, /** People take turns, with no room sound. */ plain = false): Again {
  const said: SpeechInsertion[] = rows.map((r, i) => ({ speakerId: r.who, speaker: r.who, text: spokenText(r.text), gap: 0, take: takes[i], ai: spokenAs(r, way) }));
  const gaps = turnGaps(said.map((r) => ({ who: r.speaker, text: r.text, seconds: r.take.samples.length / r.take.rate, ...(r.ai?.begins ? { begins: r.ai.begins } : {}) })), plain ? 'natural' : way, p.keep);
  return speechTimeline({ tracks: [], lines: [], gain: p.gain, loud: p.loud, ...(p.keep ? { keep: p.keep } : {}) }, said.map((r, i) => ({ ...r, gap: gaps[i] })), rate, id, undefined, plain ? undefined : way);
}
export const spokenAs = (r: Pick<AgainLine, 'voice' | 'accent' | 'direction' | 'words' | 'begins' | 'from'>, way: Way): Omit<Spoken, 'src' | 'said'> => ({ voice: r.voice, accent: r.accent, direction: r.direction, words: r.words, way, ...(r.begins ? { begins: r.begins } : {}), ...(r.from ? { from: r.from } : {}) });

/** The whole recording: each AI line in its place, on the track of whoever says it. Lines that aren’t said this time go. Music, effects, markers and people’s own voices move with it. */
export function wholeAgain(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, plain = false): Again {
  const over = way === 'messy' && !plain;
  const again = lay(p, rows, takes, way, rate, id, (gaps, i, kept, own) => (own ? (over ? gaps[i] : Math.max(0, gaps[i])) : Math.max(0, kept)));
  if (!over) return again;
  const room = roomBehind(again.project, 0, projectLen(again.project), rate, id);
  return { project: room.project, sources: [...again.sources, room.source] };
}
type Gap = (gaps: number[], i: number, /** As it is now: under 0, one starts before the other ends. */ kept: number, own: boolean) => number;
function lay(p: Project, rows: AgainLine[], takes: SpeechTake[], way: Way, rate: number, id: () => string, gapOf: Gap): Again {
  const sources: Again['sources'] = [], by = new Map<string, { r: AgainLine; take: SpeechTake }[]>();
  rows.forEach((r, i) => by.set(r.line.ai!.src, [...(by.get(r.line.ai!.src) ?? []), { r, take: takes[i] }]));
  // Every AI line is said again, or isn’t in the talk any more.
  const gone = new Set(rows.length ? voicedLines(p).map((l) => l.ai!.src) : []);
  const tracks = p.tracks.filter((t) => !t.room);
  // extra: a line that had no place of its own. It comes after the one whose place it shares.
  type Turn = { track: Track; clip: Clip; r?: AgainLine; samples?: Float32Array; seconds: number; extra?: boolean };
  const seen = new Set<string>(), turns: Turn[] = [];
  const all = tracks.filter((t) => t.kind === 'voice' && !t.music && !t.songRole).flatMap((track) => track.clips.filter((c) => c.src !== 'silence').map((clip) => ({ track, clip }))).sort((x, y) => x.clip.at - y.clip.at);
  const trackOf = (r: AgainLine, now: Track) => { const own = voicedLines(p).filter((l) => speaker(p, l) === r.who); return own.some((l) => l.track === now.id) ? now : tracks.find((t) => own.some((l) => l.track === t.id)) ?? now; };
  for (const { track, clip } of all) {
    if (!gone.has(clip.src)) { turns.push({ track, clip, seconds: clipLen(clip) }); continue; }
    // A line cut in two is said again once.
    if (seen.has(clip.src)) continue;
    seen.add(clip.src);
    (by.get(clip.src) ?? []).forEach(({ r, take }, i) => {
      const samples = atRate(take, rate);
      turns.push({ track: trackOf(r, track), clip, r, samples, seconds: samples.length / rate, ...(i ? { extra: true } : {}) });
    });
  }
  const lineOf = (c: Clip) => p.lines.find((l) => l.ai?.src === c.src), saidBy = (c: Clip) => lineOf(c)?.text ?? '. . . .';
  const textOf = (t: Turn) => (t.r ? spokenText(t.r.text) : saidBy(t.clip));
  const plan = turnPlan(turns.map((t) => { const begins = t.r ? t.r.begins : lineOf(t.clip)?.ai?.begins; return { who: t.track.id, text: textOf(t), seconds: t.seconds, ...(begins ? { begins } : {}) }; }), way, p.keep), gaps = plan.map((t) => t.gap);
  const silent = tracks.flatMap((t) => t.clips.filter((c) => c.src === 'silence'));
  const at: number[] = [];
  let end = 0, was = 0;
  turns.forEach((t, i) => {
    const before = turns[i - 1], kept = t.extra ? 0 : t.clip.at - was;
    // Between two AI lines the pause is this way's own. A gap the teacher made, or one beside another voice, stays.
    const own = i > 0 && (t.extra || !!(t.r || saidBy(t.clip) !== '. . . .') && !!(before.r || saidBy(before.clip) !== '. . . .') && !silent.some((c) => c.at < t.clip.at && c.at + clipLen(c) > was + 0.01));
    at[i] = i ? Math.max(at[i - 1], end + gapOf(gaps, i, kept, own)) : t.clip.at;
    end = Math.max(end, at[i] + t.seconds); was = Math.max(was, t.clip.at + clipLen(t.clip));
  });
  // A moment of the old recording in the new one: as far along between the same two turns.
  const marks = turns.flatMap((t, i) => (t.extra ? [] : [[t.clip.at, at[i]] as const])).concat(turns.length ? [[was, end]] : []);
  const move = (t: number) => {
    const i = marks.reduce((found, [old], k) => (old <= t ? k : found), -1);
    if (i < 0) return t;
    const [a, b] = marks[i], next = marks[i + 1];
    return !next ? b + t - a : b + (next[0] - a > 0.001 ? ((t - a) * (next[1] - b)) / (next[0] - a) : 0);
  };
  // Who is really over whom, now that every turn has its place: a noise is quieter, and whoever is cut off drops away.
  const ends = turns.map((_, i) => Math.max(...turns.slice(0, i).map((t, k) => at[k] + t.seconds), 0)), fades = turns.map(() => 0);
  const cutNow: (number | undefined)[] = []; // how much of a cut-off line is spoken over in the recording as it was
  let host = 0;
  plan.forEach((t, i) => {
    if (t.how === 'over') return;
    if (t.how === 'cuts' && t.fade) {
      fades[host] = Math.max(0, Math.min(turns[host].seconds, ends[i] - at[i]));
      cutNow[host] = Math.max(0, turns[host].clip.at + clipLen(turns[host].clip) - turns[i].clip.at);
    }
    host = i;
  });
  const clipOf = new Map<Clip, Clip>(), made = new Map<string, Clip[]>(), lines: Line[] = [];
  turns.forEach((t, i) => {
    // Whoever is cut off drops away for as long as they are spoken over. A fade the teacher made stays.
    if (!t.r) return void clipOf.set(t.clip, { ...t.clip, at: at[i], ...(cutNow[i] !== undefined && Math.abs(t.clip.fadeOut - cutNow[i]) < 0.02 ? { fadeOut: fades[i] } : {}) });
    const src = id(), said = spokenText(t.r.text);
    sources.push({ id: src, name: `${t.r.who} · ${said.slice(0, 50)}`, samples: t.samples! });
    // The volume and voice effect are those its speaker has. A noise’s own quietness isn’t passed on.
    const noise = plan[i].how === 'over' && at[i] < ends[i] - 0.001, like = t.track.clips.includes(t.clip) && lineOf(t.clip)?.ai?.begins !== 'over' ? t.clip : t.track.clips.find((c) => gone.has(c.src) && lineOf(c)?.ai?.begins !== 'over');
    const clip: Clip = { ...(like ?? { ...t.clip, gain: 1, fx: '' }), id: id(), src, a: 0, b: t.seconds, at: at[i], fadeIn: 0, fadeOut: fades[i] };
    if (noise) clip.gain *= NOISE_GAIN;
    made.set(t.track.id, [...(made.get(t.track.id) ?? []), clip]);
    lines.push({ ...t.r.line, id: id(), text: said, who: t.r.who, track: t.track.id, a: at[i], b: at[i] + t.seconds, ai: { ...spokenAs(t.r, way), src, said } });
  });
  for (const l of p.lines) {
    if (l.ai && gone.has(l.ai.src)) continue;
    const on = turns.findIndex((t) => !t.r && t.track.id === l.track && l.a >= t.clip.at - 0.05 && l.a < t.clip.at + clipLen(t.clip));
    const a = on < 0 ? move(l.a) : l.a + at[on] - turns[on].clip.at;
    lines.push({ ...l, a, b: a + l.b - l.a });
  }
  const { over: _, ...rest } = p;
  const project: Project = {
    ...rest, lines: lines.sort((x, y) => x.a - y.a),
    tracks: tracks.map((t) => ({ ...t, clips: [...t.clips.flatMap((c) => { const kept = clipOf.get(c); return kept ? [kept] : gone.has(c.src) ? [] : [{ ...c, at: move(c.at) }]; }), ...(made.get(t.id) ?? [])] })),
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
