import { useEffect, useMemo, useRef, useState } from 'react';
import { getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { msgsCol, unreadIn, type Chat } from '../../lib/chat';
import { useBlocked } from '../../lib/safety';
import { chatMessages, type MsgRow } from '../../search/chatWords';

// How many messages are new in each unread chat, up to ten (shown as 9+). Chats keep only when you
// last read them, so the new ones are counted; until then the row shows a dot.
export function useNewCounts(chats: Chat[] | null, me?: string) {
  const [n, setN] = useState<Record<string, number>>({});
  const unread = (chats ?? []).filter((c) => me && unreadIn(c, me)).slice(0, 20);
  const blocked = useBlocked(me), key = unread.map((c) => `${c.id}:${c.lastAt}`).join();
  useEffect(() => {
    if (!me || !unread.length) return;
    let live = true;
    for (const c of unread) {
      const from = Math.max(c.seen?.[me] ?? 0, c.hidden?.[me] ?? 0);
      void getDocs(query(msgsCol(c.id), where('at', '>', from), orderBy('at', 'desc'), limit(10)))
        .then((s) => live && setN((x) => ({ ...x, [c.id]: s.docs.filter((d) => d.data().by !== me && !d.data().deleted && !blocked[d.data().by]).length })))
        .catch(() => {});
    }
    return () => void (live = false);
  }, [key, me]); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}

export type Found = { c: Chat; r: MsgRow };
// The words inside messages, looked through while there is something in the find box. The newest first.
export function useMessagesFound(q: string, chats: Chat[] | null, me?: string) {
  const words = useMemo(() => q.trim().toLowerCase().split(/\s+/).filter(Boolean), [q]);
  const on = q.trim().length > 1;
  const [rows, setRows] = useState<Found[] | null>(null);
  const key = on ? (chats ?? []).map((c) => `${c.id}:${c.lastAt}:${c.voiceAt ?? 0}:${c.searchRev ?? 0}`).join() : '';
  const got = useRef('');
  useEffect(() => {
    if (!on || !me || !chats || got.current === key) return;
    let live = true;
    void (async () => {
      const out: Found[] = [];
      const left = [...chats];
      await Promise.all([0, 1, 2, 3].map(async () => {
        for (let c = left.shift(); c; c = left.shift()) {
          const chat = c;
          for (const r of await chatMessages(me, chat).catch(() => [] as MsgRow[])) out.push({ c: chat, r });
        }
      }));
      if (live) (got.current = key), setRows(out.sort((a, b) => b.r.at - a.r.at));
    })();
    return () => void (live = false);
  }, [on, key, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => (on && rows ? rows.filter(({ r }) => words.every((w) => r.text.toLowerCase().includes(w))).slice(0, 12) : []), [on, rows, words]);
  return { found, looking: on && rows === null && !!chats?.length };
}

// The part of a message around the words looked for.
export function around(text: string, q: string) {
  const at = text.toLowerCase().indexOf(q.trim().toLowerCase().split(/\s+/)[0] ?? '');
  if (at < 24) return text.slice(0, 120);
  const from = text.lastIndexOf(' ', at - 12);
  return '…' + text.slice(Math.max(0, from) + 1, at + 100);
}

const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
// When a chat last moved: the time today, yesterday, the day this week, or the date.
export function rowTime(at: number) {
  const day = (x: number) => new Date(new Date(x).toDateString()).getTime();
  const d = Math.round((day(Date.now()) - day(at)) / 864e5);
  if (d <= 0) return clock(at);
  if (d === 1) return 'Yesterday';
  if (d < 7) return new Date(at).toLocaleDateString('en-GB', { weekday: 'short' });
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const inWords = (n: number) => WORDS[n] ?? String(n);
