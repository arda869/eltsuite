import type { Msg } from '../../lib/chat';

// What has just happened in a chat, told from its messages before and after. Only what is new moves: a chat that opens,
// earlier messages that load, and what comes back after a time away are simply there.

/** A message older than this when it gets here was sent while nobody was looking. */
export const NOW = 10_000;
export type Change = { fresh: Msg[]; gone: Msg[]; back: Msg[]; marks: boolean };

const marked = (m: Msg) => !m.deleted && Object.values(m.reactions ?? {}).some((l) => l.length);
export function changeOf(was: Msg[], is: Msg[], now: number): Change | null {
  const had = new Map(was.map((m) => [m.id, m])), last = was.length ? was[was.length - 1].at : 0;
  const out: Change = { fresh: [], gone: [], back: [], marks: false };
  for (const m of is) {
    const old = had.get(m.id);
    if (old === m) continue;
    if (!old) { if (m.at >= last && Math.abs(now - m.at) < NOW) out.fresh.push(m); continue; }
    if (!old.deleted && m.deleted) out.gone.push(m);
    else if (old.deleted && !m.deleted) out.back.push(m);
    else if (marked(old) !== marked(m)) out.marks = true;
  }
  return out.fresh.length || out.gone.length || out.back.length || out.marks ? out : null;
}
