import { clipEnd, clipLen, type Clip, type Line, type Project } from './mix';

const NEAR = 1e-6;

// Take a clip out and pull back everything that starts after it, on every track. The script lines inside it go
// with it. When something on a track runs across the gap, the pull is only as long as leaves nothing on top of
// something else. by: how far everything moved.
export function closeGap(p: Project, clipId: string): { project: Project; by: number } {
  const home = p.tracks.find((t) => t.clips.some((c) => c.id === clipId));
  const gone = home?.clips.find((c) => c.id === clipId);
  if (!home || !gone) return { project: p, by: 0 };
  const first = p.tracks.find((t) => t.kind === 'voice')?.id;
  const trackOf = (l: Line) => (l.track && p.tracks.some((t) => t.id === l.track) ? l.track : first);
  const from = gone.at, to = clipEnd(gone);
  const lines = p.lines.filter((l) => !(trackOf(l) === home.id && l.a >= from - NEAR && l.a < to - NEAR));
  const tracks = p.tracks.map((t) => (t === home ? { ...t, clips: t.clips.filter((c) => c !== gone) } : t));
  let by = clipLen(gone);
  const room = (things: { a: number; b: number }[]) => {
    const stay = things.filter((x) => x.a < to - NEAR), move = things.filter((x) => x.a >= to - NEAR);
    // Sound effects may already lie over each other: those pairs don’t hold anything back.
    for (const m of move) for (const s of stay) if (s.b <= m.a + NEAR) by = Math.min(by, m.a - s.b);
  };
  for (const t of tracks) {
    room(t.clips.map((c) => ({ a: c.at, b: clipEnd(c) })));
    room(lines.filter((l) => trackOf(l) === t.id));
  }
  by = Math.max(0, by);
  const pull = (c: Clip) => (c.at >= to - NEAR ? { ...c, at: c.at - by } : c);
  return {
    project: { ...p, tracks: by ? tracks.map((t) => ({ ...t, clips: t.clips.map(pull) })) : tracks, lines: by ? lines.map((l) => (l.a >= to - NEAR ? { ...l, a: l.a - by, b: l.b - by } : l)) : lines },
    by,
  };
}

// Zooming keeps one moment where it is on the screen: the playhead, or the middle of the view when the playhead
// is out of sight. The scroll that does it, for the new scale.
export function keepPlace(o: { head: number; scroll: number; width: number; pps: number; next: number }): number {
  const x = o.head * o.pps - o.scroll;
  const seen = x >= 0 && x <= o.width;
  const at = seen ? x : o.width / 2;
  const time = seen ? o.head : (o.scroll + o.width / 2) / o.pps;
  return Math.max(0, time * o.next - at);
}

// The scale and the scroll that fill the view with a stretch, with a little room each side.
export function fitStretch(a: number, b: number, width: number, limits: { min: number; max: number }): { pps: number; scroll: number } {
  const pps = Math.min(limits.max, Math.max(limits.min, (width * 0.9) / Math.max(0.01, b - a)));
  return { pps, scroll: Math.max(0, ((a + b) / 2) * pps - width / 2) };
}
