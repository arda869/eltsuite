import { useEffect, useRef, useState } from 'react';

// Drafts belong to the person signed in. They go when that person signs out, or someone else signs in here:
// on a shared computer nobody finds what another person was writing. auth.tsx says who it is, before anything shows.
const OWNER = 'drafts-of';
const CHAT = 'chat-draft:';
const DOCK = 'll.dock2'; // the small chat windows left open (ChatDock)
export function draftsOf(uid: string | null) {
  try {
    const was = sessionStorage.getItem(OWNER);
    if (uid && was === uid) return;
    // Unsent messages from before drafts had an owner are never shown to anyone.
    const gone = Object.keys(sessionStorage).filter((k) => k.startsWith(CHAT) || k === DOCK || (k.startsWith('draft:') && (was || !uid)));
    gone.forEach((k) => sessionStorage.removeItem(k));
    if (uid) sessionStorage.setItem(OWNER, uid);
    else sessionStorage.removeItem(OWNER);
    if (gone.includes(DOCK)) window.dispatchEvent(new Event('ll-dock'));
  } catch {
    /* storage blocked: nothing was kept */
  }
}
/** Whose drafts this tab keeps now: something written a moment before signing out is not kept after it. */
const ownerNow = () => { try { return sessionStorage.getItem(OWNER); } catch { return null; } };

/** What is being typed in a chat. */
export function chatDraft(chatId: string) {
  const owner = ownerNow();
  return {
    read: (): string | null => { try { return ownerNow() ? sessionStorage.getItem(CHAT + chatId) : null; } catch { return null; } },
    write: (v: string | null) => {
      try {
        if (!owner || ownerNow() !== owner) return;
        if (v) sessionStorage.setItem(CHAT + chatId, v);
        else sessionStorage.removeItem(CHAT + chatId);
      } catch {
        /* storage full or blocked: the draft just is not kept */
      }
    },
  };
}

// Text being written, kept for this browser tab until it is sent: leaving the page, switching
// threads or closing a window loses nothing. key null: an ordinary box (editing a post, say).
export function useDraft(key: string | null, initial = ''): [string, (v: string) => void] {
  const full = key ? 'draft:' + key : '';
  const [text, setText] = useState(() => {
    if (!full) return initial;
    try {
      return sessionStorage.getItem(full) ?? initial;
    } catch {
      return initial;
    }
  });
  // A new key (another thread in the same box): its own draft.
  const was = useRef(full);
  useEffect(() => {
    if (was.current === full) return;
    was.current = full;
    try {
      setText((full && sessionStorage.getItem(full)) || initial);
    } catch {
      setText(initial);
    }
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: string) => {
    setText(v);
    if (!full) return;
    try {
      if (v.trim()) sessionStorage.setItem(full, v);
      else sessionStorage.removeItem(full);
    } catch {
      /* storage blocked: the draft just is not kept */
    }
  };
  return [text, set];
}
