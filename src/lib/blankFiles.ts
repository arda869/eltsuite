// A new file opened and left with nothing in it doesn't stay in the teacher's files (tidyFile.ts). Only files made here,
// on this page, since it was loaded are ever looked at, and anything done in one means it stays.

/** What each was made with. Gone as soon as something is done in it, and with the page. */
const made = new Map<string, Record<string, unknown>>();
export const madeBlank = (id: string, as: Record<string, unknown>) => { made.set(id, as); };
/** Something was done in this file, or is about to be: it stays, whatever is in it. */
export const keepFile = (id: string) => { made.delete(id); };

const open = new Map<string, number>();
const DONE = ['beforeinput', 'input', 'change', 'paste', 'drop'];
/** While a file's page is open. Every tab that has it open holds its lock, so that no other takes it away meanwhile. */
export function fileOpen(id: string) {
  open.set(id, (open.get(id) ?? 0) + 1);
  const left = new AbortController();
  void navigator.locks?.request(`file ${id}`, { mode: 'shared' }, () => new Promise<void>((free) => { if (left.signal.aborted) free(); else left.signal.addEventListener('abort', () => free()); })).catch(() => {});
  // Typing, pasting and choosing, anywhere but in Search, and the main button of a window, whose work may take a while.
  const did = (e: Event) => {
    const at = e.target instanceof Element ? e.target : null;
    if (!at?.closest('.sp') && (e.type !== 'click' || at?.closest('[role="dialog"] .btn.primary'))) keepFile(id);
  };
  if (made.has(id)) for (const k of [...DONE, 'click']) window.addEventListener(k, did, { capture: true, signal: left.signal });
  return () => {
    left.abort();
    open.set(id, open.get(id)! - 1);
    if (made.has(id)) void import('./tidyFile').then((m) => m.tidyFile(id, () => (open.get(id) ? undefined : made.get(id)))).catch(() => { /* it stays */ });
  };
}
/** It was opened again after it went: it has come back, perhaps with a new number in its name. */
export const cameBack = (id: string, title: string) => { const as = made.get(id); if (as) made.set(id, { ...as, title }); };
