// The line a chat shows in the list and on Home: its last message in a few words. Changing or deleting that
// message changes the line too, so nobody goes on reading words that were taken back.
import { saidIn } from '../../functions/messaging/preview.js';
import { firstSaid } from './teacherName';

type Said = { text?: string; share?: { title: string } | null; file?: { title: string } | null; place?: { title: string } | null; blocks?: number; voice?: { secs: number } | null; mentions?: string[]; deleted?: boolean };
export type LastLine = { id?: string; text: string; name: string; by: string; mentions?: string[]; deleted?: boolean };

export const DELETED = 'Message deleted';
export const previewOf = (m: Said) => (m.deleted ? DELETED : saidIn(m)).slice(0, 140);

/** The line in a list of chats, with who wrote it. A folded one (from someone this person blocked) names nobody. */
export const listLine = (c: { kind: string; last?: LastLine; fromBlocked?: boolean }, me: string) => (!c.last ? 'No messages yet'
  : c.last.by === me ? `You: ${lineOf(c.last)}` : c.kind === 'group' && !c.fromBlocked ? `${firstSaid(c.last.name)}: ${lineOf(c.last)}` : lineOf(c.last));
/** The line as it is shown. One saved before addresses were left out still has them. */
export const lineOf = (l?: { text?: string }) => saidIn({ text: l?.text });

// A chat someone deleted from their own list is hidden[them] = when. Opening it again leaves what was
// written before out of sight; a half on the time says it is open again, with nothing new in it yet.
type Hides = { hidden?: Record<string, number>; lastAt: number };
export const reopenedAt = (at: number) => Math.floor(at) + 0.5;
export const isHidden = (c: Hides, me: string) => { const at = c.hidden?.[me] ?? 0; return at >= c.lastAt && Number.isInteger(at); };
/** Its last message is one they deleted from their side. */
export const lastIsHidden = (c: Hides, me: string) => (c.hidden?.[me] ?? 0) >= c.lastAt;

/** The chat’s line after one of its messages changed, or null when that message is not the one it shows. */
export function lastAfter(chat: { last?: LastLine; lastAt: number }, m: Said & { id: string; by: string; at: number }): LastLine | null {
  const l = chat.last;
  if (!l || l.by !== m.by || (l.id ? l.id !== m.id : m.at !== chat.lastAt)) return null;
  const { deleted: _was, ...rest } = l;
  void _was;
  return { ...rest, text: previewOf(m), mentions: m.deleted ? [] : m.mentions ?? [], ...(m.deleted ? { deleted: true } : {}) };
}
