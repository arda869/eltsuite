import { useEffect, useRef, useState } from 'react';
import { previewOf } from '../lib/chatLast';
import type { Msg } from '../lib/chat';

// What an open chat says to someone who can't see it: each new message once, with who wrote it. Not their own, not
// what was there when it opened, not older ones that are loaded later, and not someone they blocked.

const MOST = 3;

type Said = Pick<Msg, 'id' | 'by' | 'at' | 'name' | 'text' | 'deleted'>;
/** The messages that weren't there before. Older ones that are loaded later were written before all of those. */
export function cameSince<T extends Said>(msgs: T[], before: Map<string, number>): T[] {
  const first = before.size ? Math.min(...before.values()) : -Infinity;
  return msgs.filter((m) => !before.has(m.id) && m.at >= first);
}
/** The words for messages that have just come, or '' for none. */
export function newWords(came: Said[], me: string, blocked: Record<string, unknown> = {}): string {
  const fresh = came.filter((m) => m.by !== me && !blocked[m.by] && !m.deleted);
  if (fresh.length > MOST) return `${fresh.length} new messages. The last is from ${says(fresh.at(-1)!)}`;
  return fresh.map(says).join(' ');
}
const says = (m: Pick<Msg, 'name' | 'text'>) => { const words = previewOf(m as Msg).trim(); return `${m.name || 'Someone'}: ${words}${/[.!?…]$/.test(words) ? '' : '.'}`; };

/** Who has started writing and hasn't been said yet. `said` keeps them until their message comes. */
export function startedWriting(typing: string[], said: Set<string>): string[] {
  const now = typing.filter((k) => !said.has(k));
  now.forEach((k) => said.add(k));
  return now;
}

/** The line for a chat's live region, with a number that changes each time, so that the same words twice are said twice. */
export function useSpokenChat({ chat, msgs, typing, names, me, blocked, on }: { chat: string; msgs: Msg[] | null; typing: string[]; names: Record<string, string>; me: string; blocked: Record<string, unknown>; /** The chat is on the screen. */ on: boolean }) {
  const [line, setLine] = useState({ n: 0, text: '' });
  const known = useRef<{ chat: string; ids: Map<string, number> } | null>(null), said = useRef(new Set<string>());
  const say = (text: string) => { if (text) setLine((was) => ({ n: was.n + 1, text })); };
  useEffect(() => {
    if (!msgs) return;
    const was = known.current;
    known.current = { chat, ids: new Map(msgs.map((m) => [m.id, m.at])) };
    if (was?.chat !== chat) return; // it has just been opened
    const came = cameSince(msgs, was.ids).filter((m) => !m.event);
    came.forEach((m) => said.current.delete(m.by));
    if (on && came.length) say(newWords(came, me, blocked));
  }, [msgs, chat]); // eslint-disable-line react-hooks/exhaustive-deps
  const writing = typing.join();
  useEffect(() => {
    const now = startedWriting(typing, said.current);
    if (on && now.length) say(now.length > 2 ? 'Several people are typing…' : `${now.map((k) => (names[k] ?? 'Someone').split(' ')[0]).join(' and ')} ${now.length > 1 ? 'are' : 'is'} typing…`);
  }, [writing]); // eslint-disable-line react-hooks/exhaustive-deps
  return line;
}
