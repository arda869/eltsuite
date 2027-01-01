import type { Msg } from '../lib/chat';

/** In a group: who was added, and who left. Only a teacher adds people and takes them out. */
export function GroupNote({ m, me, names }: { m: Msg; me: string; names: Record<string, string> }) {
  const who = m.by === me ? 'You' : names[m.by] || m.name || 'Somebody', e = m.event!;
  const them = (e.names ?? []).filter(Boolean), list = them.length > 1 ? `${them.slice(0, -1).join(', ')} and ${them.at(-1)}` : them[0] || 'somebody';
  return <p className="chat-event">{e.what === 'left' ? `${who} left the group` : e.what === 'class' ? `${who} left the class` : `${who} ${e.what} ${list}`}</p>;
}
