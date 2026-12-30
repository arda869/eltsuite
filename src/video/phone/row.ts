import { insertPause } from '../operations';
import { end, length, track, type VideoClip, type VideoProject, type VideoTrack } from '../model';

// The video on a phone is a row of clips, one after another. What is done to one keeps the row together, and the words over
// a clip go where the clip goes. Sound stays where it is: music and a voice-over run under the whole row.

const nameOf = { video: 'Video', audio: 'Sound', caption: 'Captions' } as const;
/** The row: the video track with the most on it. */
export const rowOf = (p: VideoProject): VideoTrack | undefined =>
  p.tracks.filter((t) => t.kind === 'video').reduce<VideoTrack | undefined>((a, t) => (!a || sum(t) > sum(a) + 0.001 ? t : a), undefined);
const sum = (t: VideoTrack) => t.clips.reduce((n, c) => n + length(c), 0);
export const inOrder = (t: VideoTrack) => [...t.clips].sort((a, b) => a.at - b.at);
export const where = (p: VideoProject, id: string) => { const t = p.tracks.find((x) => x.clips.some((c) => c.id === id)); return t && { track: t, clip: t.clips.find((c) => c.id === id)! }; };
export const patch = (p: VideoProject, id: string, x: Partial<VideoClip>): VideoProject => ({ ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (c.id === id ? fitted({ ...c, ...x }) : c)) })) });
const fitted = (c: VideoClip): VideoClip => ({ ...c, fadeIn: Math.min(c.fadeIn, length(c)), fadeOut: Math.min(c.fadeOut, length(c)) });

/** The row with these clips on it instead, and the words over each clip still over the same moment of it. */
function rowIs(p: VideoProject, rowId: string, next: VideoClip[]): VideoProject {
  const was = p.tracks.find((t) => t.id === rowId)!.clips, now = new Map(next.map((c) => [c.id, c]));
  const moved = (t: number) => {
    const c = was.find((x) => t >= x.at - 0.001 && t < end(x) - 0.001), n = c && now.get(c.id);
    if (!c || !n) return t;
    const same = n.at + (c.in + (t - c.at) * (c.speed || 1) - n.in) / (n.speed || 1);
    return Math.max(n.at, Math.min(Math.max(n.at, end(n) - 0.2), same));
  };
  return { ...p, tracks: p.tracks.map((t) => (t.id === rowId ? { ...t, clips: next } : t.kind === 'caption' ? { ...t, clips: t.clips.map((c) => { const at = moved(c.at); return at === c.at ? c : { ...c, at }; }) } : t)) };
}
/** A clip of the row made longer, shorter, slower or faster: what comes after it moves along. */
export function reshape(p: VideoProject, id: string, x: Partial<VideoClip>): VideoProject {
  const { track: row, clip } = where(p, id)!, next = fitted({ ...clip, ...x, at: clip.at }), by = length(next) - length(clip);
  return rowIs(p, row.id, row.clips.map((c) => (c.id === id ? next : c.at >= end(clip) - 0.01 ? { ...c, at: Math.max(0, c.at + by) } : c)));
}
export function takeOut(p: VideoProject, id: string): VideoProject {
  const { track: row, clip } = where(p, id)!;
  return rowIs(p, row.id, row.clips.filter((c) => c.id !== id).map((c) => (c.at >= end(clip) - 0.01 ? { ...c, at: Math.max(0, c.at - length(clip)) } : c)));
}
/** The clip as the row's nth, counted without it. */
export function reorder(p: VideoProject, id: string, to: number): VideoProject {
  const { track: row, clip } = where(p, id)!, was = inOrder(row).findIndex((c) => c.id === id);
  if (to === was) return p;
  const others = inOrder({ ...row, clips: row.clips.filter((c) => c.id !== id).map((c) => (c.at >= end(clip) - 0.01 ? { ...c, at: Math.max(0, c.at - length(clip)) } : c)) });
  const n = Math.max(0, Math.min(others.length, to)), at = others[n]?.at ?? (others.length ? end(others[others.length - 1]) : 0);
  return rowIs(p, row.id, [...others.slice(0, n), { ...clip, at }, ...others.slice(n).map((c) => ({ ...c, at: c.at + length(clip) }))]);
}
/** Which place in the row a clip carried to this moment takes. */
export const placeAt = (row: VideoTrack, id: string, t: number) => inOrder(row).filter((c) => c.id !== id && c.at + length(c) / 2 < t).length;

export function toRow(p: VideoProject, list: VideoClip[]): VideoProject {
  const row = rowOf(p) ?? track('video', 'Video 1'), all = p.tracks.includes(row) ? p : { ...p, tracks: [...p.tracks, row] };
  let at = Math.max(0, ...row.clips.map(end));
  const clips = list.map((c) => { const x = { ...c, at }; at = end(x); return x; });
  return { ...all, tracks: all.tracks.map((t) => (t.id === row.id ? { ...t, clips: [...t.clips, ...clips] } : t)) };
}
/** A sound or some words at a moment, on the first track with room for them there, or on a new one. */
export function putAt(p: VideoProject, kind: 'audio' | 'caption', clip: VideoClip): VideoProject {
  const same = p.tracks.filter((t) => t.kind === kind), free = same.find((t) => !t.clips.some((c) => c.at < end(clip) - 0.001 && end(c) > clip.at + 0.001)) ?? (p.tracks.length >= 30 ? same[0] : undefined);
  if (free) return { ...p, tracks: p.tracks.map((t) => (t.id === free.id ? { ...t, clips: [...t.clips, clip] } : t)) };
  const more = { ...track(kind, same.length ? `${nameOf[kind]} ${same.length + 1}` : nameOf[kind]), clips: [clip] };
  return { ...p, tracks: kind === 'caption' ? [more, ...p.tracks] : [...p.tracks, more] };
}
/** The picture stops for a question. It is a clip of the row, so it can be carried and changed as the others are. */
export function pauseInRow(p: VideoProject, at: number, asset: string): { project: VideoProject; id: string } {
  // So near a clip's edge that only a sliver would be left: at the edge.
  const row = rowOf(p)!, edge = row.clips.flatMap((c) => [c.at, end(c)]).find((t) => Math.abs(t - at) < 0.15);
  const [question, freeze, ...rest] = insertPause(p, edge ?? at, asset).tracks;
  const project = { ...p, tracks: rest.map((t) => (t.id === row.id ? { ...t, clips: [...t.clips, ...freeze.clips] } : t)) };
  return { project: putAt(project, 'caption', question.clips[0]), id: question.clips[0].id };
}
