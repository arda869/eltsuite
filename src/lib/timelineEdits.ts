import { clipEnd, clipLen, type Clip, type Line, type Marker, type Project } from './mix';

const NEAR = 1e-6;

// Markers go along with every edit that moves time, as script lines do. to: where a moment is now, or null when it
// was cut out. Projects without markers stay without.
const moveMarkers = (p: Project, to: (t: number) => number | null): { markers?: Marker[] } =>
  p.markers ? { markers: p.markers.flatMap((m) => { const t = to(m.t); return t === null ? [] : t === m.t ? [m] : [{ ...m, t }]; }) } : {};

// Silence at a point: everything after it moves along on every track, and clips there are split. sil goes on target.
export function addTime(p: Project, t: number, d: number, target: string | undefined, sil: Clip, id: () => string): Project {
  return {
    ...p,
    tracks: p.tracks.map((tr) => ({
      ...tr,
      clips: [
        ...tr.clips.flatMap((c) => {
          if (clipEnd(c) <= t + NEAR) return [c];
          if (c.at >= t - NEAR) return [{ ...c, at: c.at + d }];
          const cut = c.a + (t - c.at);
          return [
            { ...c, b: cut, fadeOut: 0 },
            { ...c, id: id(), a: cut, at: t + d, fadeIn: 0 },
          ];
        }),
        ...(tr.id === target ? [sil] : []),
      ],
    })),
    lines: p.lines.map((l) => (l.a >= t - NEAR ? { ...l, a: l.a + d, b: l.b + d } : l.b > t + NEAR ? { ...l, b: l.b + d } : l)),
    ...moveMarkers(p, (m) => (m >= t - NEAR ? m + d : m)),
  };
}
// An added silence goes, and closes the gap it made.
export function takeSilence(p: Project, clipId: string): Project {
  const gone = p.tracks.flatMap((t) => t.clips).find((c) => c.id === clipId);
  if (!gone) return p;
  const a = gone.at, d = clipLen(gone), end = a + d - NEAR;
  return {
    ...p,
    tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id !== clipId).map((c) => (c.at >= end ? { ...c, at: c.at - d } : c)) })),
    lines: p.lines.map((l) => (l.a >= end ? { ...l, a: l.a - d, b: l.b - d } : l)),
    ...moveMarkers(p, (m) => (m >= end ? m - d : m > a ? a : m)),
  };
}
// A stretch taken out of everything, closing the gap. fade: how softly the clips it cuts through meet.
export function cutTime(p: Project, a: number, b: number, id: () => string, fade = 0): Project {
  const d = b - a;
  return {
    ...p,
    tracks: p.tracks.map((t) => ({
      ...t,
      clips: t.clips.flatMap((c) => {
        const s = c.at, e = clipEnd(c);
        if (e <= a) return [c];
        if (s >= b) return [{ ...c, at: c.at - d }];
        const out: Clip[] = [];
        if (s < a) out.push({ ...c, b: c.a + (a - s), fadeOut: fade });
        if (e > b) out.push({ ...c, id: id(), a: c.a + (b - s), at: a, fadeIn: fade });
        return out;
      }),
    })),
    lines: p.lines.flatMap((l) => (l.b <= a ? [l] : l.a >= b ? [{ ...l, a: l.a - d, b: l.b - d }] : l.a < a && l.b > b ? [{ ...l, b: l.b - d }] : l.a < a ? [{ ...l, b: a }] : l.b > b ? [{ ...l, a, b: l.b - d }] : [])),
    ...moveMarkers(p, (m) => (m <= a ? m : m >= b ? m - d : null)),
  };
}

// One track with a stretch of it empty. What is around the stretch stays where it is.
export const clearPart = (clips: Clip[], a: number, b: number, id: () => string, fade = 0): Clip[] =>
  clips.flatMap((c): Clip[] => {
    const s = c.at, e = clipEnd(c);
    if (e <= a + NEAR || s >= b - NEAR) return [c];
    const out: Clip[] = [];
    if (s < a - NEAR) out.push({ ...c, b: c.a + (a - s), fadeOut: fade });
    if (e > b + NEAR) out.push({ ...c, id: id(), a: c.a + (b - s), at: b, fadeIn: fade });
    return out;
  });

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
    project: { ...p, tracks: by ? tracks.map((t) => ({ ...t, clips: t.clips.map(pull) })) : tracks, lines: by ? lines.map((l) => (l.a >= to - NEAR ? { ...l, a: l.a - by, b: l.b - by } : l)) : lines, ...moveMarkers(p, (m) => (m >= to - NEAR ? m - by : Math.min(m, Math.max(from, to - by)))) },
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
