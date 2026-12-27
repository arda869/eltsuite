import type { Project, Track, Line, Clip, Spoken } from './mix';
import { NOISE_GAIN, ROOM, roomSound, type Way } from '../../functions/speech/ways.js';
import { breaksOff } from '../../functions/speech/talk.js';
import { projectLen } from './mix';
import type { SpeechTake } from './speech';
export type SpeechInsertion = { speakerId: string; speaker: string; text: string; gap: number; take: SpeechTake; /** How it was said, kept with the line. */ ai?: Omit<Spoken, 'src' | 'said'> };
/** A take at the recording’s own rate. */
export function atRate(take: SpeechTake, rate: number): Float32Array {
  const input = take.samples, samples = new Float32Array(Math.round(input.length * rate / take.rate));
  for (let n = 0; n < samples.length; n++) {
    const x = n * take.rate / rate, a = Math.floor(x), f = x - a;
    samples[n] = input[a] * (1 - f) + input[Math.min(a + 1, input.length - 1)] * f;
  }
  return samples;
}
/** The room's sound, again and again from one moment to another. */
export function roomClips(from: number, to: number, src: string, long: number, id: () => string): Clip[] {
  const clips: Clip[] = [];
  for (let at = from; at < to - 0.05; at += long) clips.push({ id: id(), src, a: 0, b: Math.min(long, to - at), at, gain: 1, fx: '', fadeIn: at === from ? 0.3 : 0, fadeOut: to - at <= long + 0.05 ? Math.min(0.5, (to - at) / 2) : 0 });
  return clips;
}
/** A quiet room from one moment to another, on a track of its own: the same sound, repeated. */
export function roomBehind(project: Project, from: number, to: number, rate: number, id: () => string) {
  const src = ROOM, samples = roomSound(rate), clips = roomClips(from, to, src, samples.length / rate, id);
  const track: Track = { id: id(), name: 'Room sound', kind: 'sfx', room: true, clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0 };
  return { project: { ...project, tracks: [...project.tracks, track] }, source: { id: src, name: 'Room sound', samples } };
}
// start: where the first line goes. Without it the lines go at the end, each speaker on a new track. At a start
// time each speaker’s lines go on the track with their name, or on a new one when something is in the way.
// Nothing already there moves.
export function speechTimeline(project: Project, rows: SpeechInsertion[], rate: number, id: () => string, start?: number, way?: Way) {
  let cursor = start ?? projectLen(project), previousStart = cursor;
  const tracks: Track[] = [], lines: Line[] = [], sources: { id: string; name: string; samples: Float32Array }[] = [];
  const bySpeaker = new Map<string, Track>();
  let host: { clip: Clip; text: string } | undefined; // the turn a listener’s noise doesn’t take
  rows.forEach((row, i) => {
    let track = bySpeaker.get(row.speakerId);
    if (!track) {
      track = { id: id(), name: row.speaker, kind: 'voice', clips: [], gain: 1, mute: false, solo: false, noise: 0, echo: 0 };
      tracks.push(track); bySpeaker.set(row.speakerId, track);
    }
    const at = Math.max(previousStart, cursor + (i ? row.gap : 0));
    previousStart = at;
    const samples = atRate(row.take, rate);
    const src = id(), duration = samples.length / rate;
    // A listener’s noise is quieter, and whoever is cut off drops away. Only where they really are over each other.
    const over = i > 0 && at < cursor - 0.001, noise = over && row.ai?.begins === 'over';
    const clip: Clip = { id: id(), src, a: 0, b: duration, at, gain: noise ? NOISE_GAIN : 1, fx: '', fadeIn: 0, fadeOut: 0 };
    track.clips.push(clip);
    if (over && host && row.ai?.begins === 'cuts' && breaksOff(host.text)) host.clip.fadeOut = Math.min(host.clip.b, cursor - at);
    if (!noise) host = { clip, text: row.text };
    lines.push({ id: id(), text: row.text, who: row.speaker, track: track.id, a: at, b: at + duration, ...(row.ai ? { ai: { ...row.ai, src, said: row.text } } : {}) });
    sources.push({ id: src, name: `${row.speaker} · ${row.text.slice(0,50)}`, samples });
    cursor = Math.max(cursor, at + duration);
  });
  const firstVoice = project.tracks.find(t => t.kind === 'voice')?.id;
  if (start !== undefined) for (const track of [...tracks]) {
    const own = project.tracks.find(t => t.kind === 'voice' && !t.mute && t.name.trim().toLowerCase() === track.name.trim().toLowerCase());
    if (!own) continue;
    const taken = [...own.clips.map(c => [c.at, c.at + c.b - c.a]), ...project.lines.filter(l => (l.track ?? firstVoice) === own.id).map(l => [l.a, l.b])];
    if (track.clips.some(c => taken.some(([a, b]) => a < c.at + c.b - c.a - 1e-6 && b > c.at + 1e-6))) continue;
    for (const l of lines) if (l.track === track.id) l.track = own.id;
    project = { ...project, tracks: project.tracks.map(t => t.id === own.id ? { ...t, clips: [...t.clips, ...track.clips] } : t) };
    tracks.splice(tracks.indexOf(track), 1);
  }
  const existing = project.tracks.filter(t => t.clips.length || project.lines.some(l => l.track === t.id) || t.kind !== 'voice');
  const whole: Project = { ...project, tracks: [...existing.filter(t => t.kind === 'voice'), ...tracks, ...existing.filter(t => t.kind !== 'voice')], lines: [...project.lines, ...lines] };
  // Fast and messy has a quiet room behind it.
  if (way !== 'messy' || !lines.length) return { project: whole, sources };
  const room = roomBehind(whole, Math.min(...lines.map(l => l.a)), Math.max(...lines.map(l => l.b)), rate, id);
  return { project: room.project, sources: [...sources, room.source] };
}
