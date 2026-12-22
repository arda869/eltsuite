import { useEffect, useId, useState } from 'react';

// Whether the Messages list (under the top bar's Messages button) is open, and where. Kept apart
// from the chat windows so any header can show the button without loading Messages.
export type ListAt = { top: number; right: number } | null;
let listAt: ListAt = null;
export const getListAt = () => listAt;
export function setListAt(v: ListAt) {
  listAt = v;
  window.dispatchEvent(new Event('ll-dock-list'));
}
export function toggleMessagesList(from?: HTMLElement) {
  if (listAt) return setListAt(null);
  const r = from?.getBoundingClientRect();
  setListAt(r ? { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) } : { top: 64, right: 16 });
}
export function useListAt() {
  const [at, setAt] = useState<ListAt>(listAt);
  useEffect(() => {
    const on = () => setAt(listAt);
    window.addEventListener('ll-dock-list', on);
    return () => window.removeEventListener('ll-dock-list', on);
  }, []);
  return at;
}

// The page itself: People (for learners, Messages). The list and the small windows step aside there.
export const onPeople = (path: string) => /^\/people(\/|$)/.test(path);

// While teaching live, open chats and faces would get in the way: they stay hidden, and only a chat the
// teacher opens from the bar's Messages button shows.
const hiders = new Set<string>();
const HIDDEN = 'll-msgs-hidden';
export function useHideMessages(on = true) {
  const id = useId();
  useEffect(() => {
    if (!on) return;
    hiders.add(id);
    window.dispatchEvent(new Event(HIDDEN));
    return () => { hiders.delete(id); window.dispatchEvent(new Event(HIDDEN)); };
  }, [id, on]);
}
export function useMessagesHidden() {
  const [hidden, setHidden] = useState(hiders.size > 0);
  useEffect(() => {
    const on = () => setHidden(hiders.size > 0);
    on();
    window.addEventListener(HIDDEN, on);
    return () => window.removeEventListener(HIDDEN, on);
  }, []);
  return hidden;
}
