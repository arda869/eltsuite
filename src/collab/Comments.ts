// A Collab document’s comments as they are kept (Realtime Database, collab/{doc}/c). The screens are in src/comments.

export type Msg = { by: string; name: string; color: string; text: string; at: number; edited?: number; from?: 'word'; /** One reaction a person, by their id. */ re?: Record<string, string> };
export type Thread = Msg & { quote?: string; resolved?: boolean; resolvedBy?: string; resolvedAt?: number; /** Where its words are, when they aren’t marked in the text (commentPlaces.ts). */ spot?: { tab: string; a: string; b: string }; r?: Record<string, Msg>; /** On a whole picture or table, not on words. */ about?: 'picture' | 'table' };

/** The comments and answers to show: without the ones this person has just deleted (comments/deleting.ts). */
export function shownThreads(all: Record<string, Thread>, gone: ReadonlySet<string>): Record<string, Thread> {
  const has = (o: object) => Object.keys(o).some((id) => gone.has(id)), kept = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([id]) => !gone.has(id)));
  if (!gone.size || !Object.entries(all).some(([id, t]) => gone.has(id) || has(t.r ?? {}))) return all;
  return Object.fromEntries(Object.entries(kept(all)).map(([id, t]) => [id, t.r && has(t.r) ? { ...t, r: kept(t.r) } : t]));
}

// “Just now”, “5 min ago”, “14:05”, “Yesterday 14:05”, “24 Nov”.
export function when(at: number, now = Date.now()) {
  const d = new Date(at);
  const mins = Math.round((now - at) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date(now)) - day(d)) / 86400000);
  if (days === 0) return time;
  if (days === 1) return `Yesterday ${time}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
}
