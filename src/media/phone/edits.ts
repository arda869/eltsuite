import type { Clip, Line, Project, Track } from '../../lib/mix';
import { clipEnd, clipLen, projectLen } from '../../lib/mix';
import { isSilence } from '../../lib/listening';
import { effectCaption } from '../../lib/recordingScript';
import { addTime, cutTime, takeSilence } from '../../lib/timelineEdits';

// What a finger does to a recording on a phone, on the same project the Recording editor keeps. Each gives a new project.

type Id = () => string;
const EDGE = 0.02;
export const voiceTrack = (name: string, id: Id): Track => ({ id: id(), name, kind: 'voice', clips: [], gain: 1, mute: false, solo: false, noise: 0, echo: 0 });
export const newClip = (src: string, at: number, long: number, id: Id, more: Partial<Clip> = {}): Clip => ({ id: id(), src, a: 0, b: long, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
/** Where the sounds end: a script line may be later. */
export const soundEnd = (p: Project) => Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd)));
export const clipAt = (p: Project, id: string) => { for (const track of p.tracks) { const clip = track.clips.find((c) => c.id === id); if (clip) return { track, clip }; } return null; };
export const setClip = (p: Project, id: string, patch: Partial<Clip>): Project => ({ ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => c.id === id) ? { ...t, clips: t.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) } : t)) });
export const setTrack = (p: Project, id: string, patch: Partial<Track>): Project => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
export const cutsAt = (p: Project, t: number) => p.tracks.some((tr) => tr.clips.some((c) => t > c.at + EDGE && t < clipEnd(c) - EDGE));
/** Every sound at that moment becomes two. */
export const splitAt = (p: Project, t: number, id: Id): Project => ({ ...p, tracks: p.tracks.map((tr) => ({ ...tr, clips: tr.clips.flatMap((c) => {
  if (!(t > c.at + EDGE && t < clipEnd(c) - EDGE)) return [c];
  const cut = c.a + t - c.at;
  return [{ ...c, b: cut, fadeOut: 0 }, { ...c, id: id(), a: cut, at: t, fadeIn: 0 }];
}) })) });
/** Only from a to b stays. */
export function keepOnly(p: Project, a: number, b: number, id: Id): Project {
  const end = projectLen(p), kept = end - b >= EDGE ? cutTime(p, b, end + 1, id) : p;
  return a >= EDGE ? cutTime(kept, 0, a, id) : kept;
}
export const silenceAt = (p: Project, t: number, long: number, id: Id): Project => addTime(p, t, long, (p.tracks.find((x) => x.kind === 'voice' && x.clips.some((c) => c.at < t && clipEnd(c) > t)) ?? p.tracks.find((x) => x.kind === 'voice'))?.id, newClip('silence', t, long, id), id);
/** A silence made longer or shorter: everything after it moves. */
export function silenceLong(p: Project, clipId: string, long: number, id: Id): Project {
  const was = clipAt(p, clipId);
  if (!was) return p;
  return addTime(takeSilence(p, clipId), was.clip.at, long, was.track.id, { ...was.clip, a: 0, b: long }, id);
}
export function effectAt(p: Project, src: string, label: string, t: number, long: number, id: Id): Project {
  const clip = newClip(src, t, long, id, { caption: effectCaption(label) }), lane = p.tracks.find((x) => x.kind === 'sfx');
  return lane ? setTrack(p, lane.id, { clips: [...lane.clips, clip] }) : { ...p, tracks: [...p.tracks, { ...voiceTrack('Sound effects', id), kind: 'sfx', clips: [clip] }] };
}
/** A sound on a track of its own, before the sound effects. */
export const soundOn = (p: Project, track: Track): Project => ({ ...p, tracks: [...p.tracks.filter((t) => t.kind === 'voice'), track, ...p.tracks.filter((t) => t.kind !== 'voice')] });
export const without = (p: Project, clipId: string): Project => ({ ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id !== clipId) })) });
export const twice = (p: Project, clipId: string, id: Id): Project => { const x = clipAt(p, clipId); return x ? setTrack(p, x.track.id, { clips: [...x.track.clips, { ...x.clip, id: id(), at: clipEnd(x.clip) }] }) : p; };
/** Put down somewhere else in time, and on another track of the same kind. Its edges catch the start, the line and the sounds beside it. */
export function moveClip(p: Project, clipId: string, at: number, onto: string | null, catchAt: number[] = [], near = 0): Project {
  const was = clipAt(p, clipId);
  if (!was) return p;
  const to = p.tracks.find((t) => t.id === onto && t.kind === was.track.kind) ?? was.track, long = clipLen(was.clip);
  let best = Math.max(0, at), far = near;
  for (const t of [0, ...catchAt, ...p.tracks.flatMap((x) => x.clips.filter((c) => c.id !== clipId).flatMap((c) => [c.at, clipEnd(c)]))]) for (const s of [t, t - long]) if (s >= 0 && Math.abs(s - at) < far) { far = Math.abs(s - at); best = s; }
  const by = best - was.clip.at, first = p.tracks.find((t) => t.kind === 'voice')?.id, own = (l: Line) => (l.track && p.tracks.some((t) => t.id === l.track) ? l.track : first);
  const moved = { ...was.clip, at: best };
  return {
    ...p,
    tracks: p.tracks.map((t) => ({ ...t, clips: [...t.clips.filter((c) => c.id !== clipId), ...(t.id === to.id ? [moved] : [])] })),
    // The words said in it go with it.
    lines: p.lines.map((l) => (!isSilence(was.clip) && own(l) === was.track.id && l.a >= was.clip.at - EDGE && l.a < clipEnd(was.clip) - EDGE ? { ...l, a: l.a + by, b: l.b + by, track: to.id } : l)),
  };
}
/** A line of the script and its sound, taken out of the recording. */
export const withoutLine = (p: Project, lineId: string, a: number, b: number, id: Id): Project => cutTime({ ...p, lines: p.lines.filter((l) => l.id !== lineId) }, a, b, id, 0.01);
/** 0:07.3 */
export const tenths = (s: number) => { const t = Math.max(0, Math.round(s * 10)); return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, '0')}.${t % 10}`; };
export const lasts = (s: number) => (s < 10 ? `${(Math.round(s * 10) / 10).toString()} s` : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`);
