// The line a chat shows in the list and on Home: its last message in a few words. Changing or deleting that
// message changes the line too, so nobody goes on reading words that were taken back.
type Said = { text?: string; share?: { title: string } | null; blocks?: number; mentions?: string[]; deleted?: boolean };
export type LastLine = { id?: string; text: string; name: string; by: string; mentions?: string[]; deleted?: boolean };

export const DELETED = 'Message deleted';
export const previewOf = (m: Said) => (m.deleted ? DELETED : (m.text ?? '').trim() || (m.share ? `Shared “${m.share.title}”` : m.blocks ? 'Sent a task element' : 'Sent a picture')).slice(0, 140);

/** The chat’s line after one of its messages changed, or null when that message is not the one it shows. */
export function lastAfter(chat: { last?: LastLine; lastAt: number }, m: Said & { id: string; by: string; at: number }): LastLine | null {
  const l = chat.last;
  if (!l || l.by !== m.by || (l.id ? l.id !== m.id : m.at !== chat.lastAt)) return null;
  const { deleted: _was, ...rest } = l;
  void _was;
  return { ...rest, text: previewOf(m), mentions: m.deleted ? [] : m.mentions ?? [], ...(m.deleted ? { deleted: true } : {}) };
}
