// The line a chat shows in the list and on Home: its last message in a few words. Changing or deleting that
// message changes the line too, so nobody goes on reading words that were taken back.
type Said = { text?: string; share?: { title: string } | null; blocks?: number; mentions?: string[]; deleted?: boolean };
export type LastLine = { id?: string; text: string; name: string; by: string; mentions?: string[]; deleted?: boolean };

export const DELETED = 'Message deleted';
export const previewOf = (m: Said) => (m.deleted ? DELETED : (m.text ?? '').trim() || (m.share ? `Shared “${m.share.title}”` : m.blocks ? 'Sent a task element' : 'Sent a picture')).slice(0, 140);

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
