import type { MiniPlay } from './rules';

// A play as it is kept with a learner's answers. On its own, so what only counts answers (src/lib/questions.ts, and
// its copy on the server) needs nothing else of the games.

/** A saved answer that is a play, or null. */
export function playFrom(r: unknown): MiniPlay | null {
  const m = r && typeof r === 'object' && !Array.isArray(r) ? (r as { mini?: MiniPlay }).mini : null;
  return m && typeof m === 'object' && m.a && typeof m.a === 'object' ? { ...m, k: String(m.k ?? ''), go: Number(m.go) || 1, s: Number(m.s) || 0, e: Number(m.e) || 0 } : null;
}
export const asAnswer = (play: MiniPlay) => ({ mini: play });
/** Whether a play was finished, this time or before. */
export const hasFinished = (r: unknown) => { const p = playFrom(r); return !!p && (!!p.d || p.bs !== undefined); };
export const hasPlayed = (r: unknown) => { const p = playFrom(r); return !!p && (!!p.b || !!p.d || p.bs !== undefined || Object.values(p.a).some((m) => !m.c && (m.r || m.x || m.n || m.h || m.p))); };
