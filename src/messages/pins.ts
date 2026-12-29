import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import type { MenuItem } from '../components/ContextMenu';
import { tell } from '../lib/ask';
import type { Chat } from '../lib/chat';
import { db } from '../lib/firebase';
import { onItsWay } from '../lib/onItsWay';
import { pinsAfter } from './pinList';

// The chats a person keeps at the top of their list, on all their devices. Only they can read which (chatPins/{key}).
const NONE: string[] = [];
const lists = new Map<string, { now: string[]; hear: Set<(l: string[]) => void>; off: () => void }>();
export function usePins(me?: string): string[] {
  const [now, setNow] = useState<string[]>(() => (me && lists.get(me)?.now) || NONE);
  useEffect(() => {
    if (!me) return setNow(NONE);
    let l = lists.get(me);
    if (!l) {
      const made = { now: NONE, hear: new Set<(l: string[]) => void>(), off: () => {} };
      lists.set(me, (l = made));
      made.off = onSnapshot(doc(db, 'chatPins', me), (s) => {
        made.now = (s.data()?.chats as string[] | undefined) ?? NONE;
        made.hear.forEach((f) => f(made.now));
      }, () => {});
    }
    const mine = l;
    mine.hear.add(setNow);
    setNow(mine.now);
    return () => { mine.hear.delete(setNow); if (!mine.hear.size) { mine.off(); lists.delete(me); } };
  }, [me]);
  return now;
}
/** “Pin” or “Unpin”, in every menu of a chat. `chats`: the ones they have now. */
export function pinItem(c: Chat, me: string, pins: string[], chats: Chat[]): MenuItem[] {
  const on = !pins.includes(c.id);
  if (c.shut && on) return []; // one pinned before it closed can still be unpinned
  return [{ label: on ? 'Pin' : 'Unpin', icon: 'pin', onClick: () => {
    const next = pinsAfter(pins, c.id, on, chats);
    if (!next) return void tell('You can pin five chats. Unpin one of them first, then pin this one.');
    onItsWay(setDoc(doc(db, 'chatPins', me), { chats: next })).catch(() => void tell(`We couldn’t ${on ? 'pin' : 'unpin'} this chat. Check your connection and try again.`));
  } }];
}
