import { spoken } from '../media/phone/takeTimes';
import { canEven, isSilence, join, type Span } from './listening';
import { clipEnd, projectLen, type Clip, type Project } from './mix';
import { cutTime } from './timelineEdits';

// Tidy up, in the Recording editor and on a phone: the silence at the start and the end goes, and every voice is
// brought to one loudness. Only the project changes. The raw sounds stay whole.

const BEFORE = 0.25, AFTER = 0.35; // what stays before the first word and after the last
const SHORT = 0.12; // shorter than this, with nothing near it, is a click of the mouse and not a word

/** Where people talk: words close together are one stretch, and a click by itself is left out. */
export const talkIn = (spans: Span[]): Span[] => join(spans, 0.3).filter(([a, b]) => b - a >= SHORT);

export type TidyPlan = { /** Seconds of silence to cut. */ start: number; end: number; /** Tracks whose voice isn’t evened out yet. */ even: string[] };
export const nothingToTidy = (x: TidyPlan) => !x.start && !x.end && !x.even.length;

/** What there is to tidy. voices: where a clip has a voice in it. Music, effects and silences the teacher added all count as sound. */
export function tidyPlan(p: Project, voices: (c: Clip) => Span[]): TidyPlan {
  const heard: Span[] = [];
  for (const t of p.tracks) for (const c of t.clips) heard.push(...(canEven(t) && !isSilence(c) ? talkIn(voices(c)) : [[c.at, clipEnd(c)] as Span]));
  const even = p.tracks.filter((t) => canEven(t) && !t.even && t.clips.some((c) => !isSilence(c))).map((t) => t.id);
  if (!heard.length) return { start: 0, end: 0, even };
  const long = Math.max(...p.tracks.flatMap((t) => t.clips.map(clipEnd)));
  const start = Math.min(...heard.map(([a]) => a)) - BEFORE, end = long - Math.max(...heard.map(([, b]) => b)) - AFTER;
  return { start: start >= 0.1 ? start : 0, end: end >= 0.1 ? end : 0, even };
}

export function tidyUp(p: Project, plan: TidyPlan, id: () => string): Project {
  const long = Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd))), len = long - plan.start - plan.end;
  let q = p;
  if (plan.end) q = cutTime(q, long - plan.end, projectLen(p) + 1, id, 0.01);
  if (plan.start) q = cutTime(q, 0, plan.start, id, 0.01);
  if (q !== p) {
    // No words and no pause point go with the silence: one that was in it moves to the nearest end.
    const to = (t: number) => Math.max(0, Math.min(len, t - plan.start));
    q = {
      ...q,
      lines: p.lines.map((l) => { const a = to(l.a), b = to(l.b); return { ...l, a: b - a < 0.3 && b >= len ? Math.max(0, Math.min(a, len - 0.3)) : a, b: b - a < 0.3 && b < len ? Math.min(len, a + 0.3) : b }; }),
      ...(p.markers ? { markers: p.markers.map((m) => ({ ...m, t: to(m.t) })) } : {}),
    };
  }
  return plan.even.length ? { ...q, tracks: q.tracks.map((t) => (plan.even.includes(t.id) ? { ...t, even: true } : t)) } : q;
}

const silence = (x: TidyPlan) => { const s = x.start + x.end; return !s ? '' : s < 1 ? 'less than a second of silence' : `${spoken(Math.round(s))} of silence`; };
/** What Tidy up did. */
export const tidied = (x: TidyPlan) => [silence(x) && `Cut ${silence(x)}.`, x.even.length ? 'The volume is even now.' : ''].filter(Boolean).join(' ');
/** What Tidy up would do. */
export const toTidy = (x: TidyPlan) => (nothingToTidy(x) ? 'The recording has no silence at the ends, and the volume is even.' : silence(x) ? `Tidy up cuts ${silence(x)}${x.even.length ? ' and makes the volume even' : ''}.` : 'Tidy up makes the volume even.');
