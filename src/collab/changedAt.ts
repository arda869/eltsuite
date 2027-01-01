import { useEffect } from 'react';
import type * as Y from 'yjs';
import { touchDoc } from '../lib/sharedDocs';
import type { CollabSession } from './session';

// When a document was last changed, for “Changed” in Collab, My Files and on Home. It is the time of a change to the
// document itself: opening it, or leaving it open, isn’t one. Said at the first change, then once a minute at most, and as they leave.
const EVERY = 60_000;

/** Whether a change is to the document, not only to the list of who has been in it, which every visit adds to. */
export const toDocument = (tr: Pick<Y.Transaction, 'local' | 'changed' | 'doc'>) => {
  const users = tr.doc.getMap('users');
  return tr.local && [...tr.changed.keys()].some((t) => { let at: unknown = t; while (at && at !== users) at = (at as { _item?: { parent?: unknown } | null })._item?.parent; return at !== users; });
};

/** `id`: the file, for somebody who can change it; nothing for anybody else. */
export function useChangedAt({ doc }: CollabSession, id: string) {
  useEffect(() => {
    if (!id) return;
    // What the page puts right by itself as it opens isn’t their change: that starts with a key, a press or a paste.
    let acted = false, changed = false, last = 0, timer = 0;
    const say = () => { window.clearTimeout(timer); timer = 0; if (!changed) return; changed = false; last = Date.now(); void touchDoc(id); };
    const act = () => { acted = true; }, seen = (tr: Y.Transaction) => { if (!acted || !toDocument(tr)) return; changed = true; timer ||= window.setTimeout(say, Math.max(1500, last + EVERY - Date.now())); };
    const signs = ['keydown', 'pointerdown', 'beforeinput', 'paste', 'drop'] as const;
    signs.forEach((n) => window.addEventListener(n, act, true));
    window.addEventListener('pagehide', say);
    doc.on('afterTransaction', seen);
    return () => { signs.forEach((n) => window.removeEventListener(n, act, true)); window.removeEventListener('pagehide', say); doc.off('afterTransaction', seen); say(); };
  }, [doc, id]);
}
