import type { FileKind } from '../components/FileIcon';

// One screen says that something is being made or opened (src/components/Waiting.tsx), the same everywhere. It comes when
// the wait is long enough to notice, stays long enough to read, and is one screen from the press until the file is there:
// whoever makes the file, then the page, its code and what is in it each hold it, and it goes when nobody does.

export const TIMES = { show: 150, least: 400, slow: 8000, gap: 100 };
/** What is waited for: its icon and one line. `kind` of a file nobody has read yet is “file”, until it is known. */
export type Look = { kind: FileKind | 'class'; sub?: string; line: string };
export type Wait = Look & { shown: boolean; slow: boolean };

export function waitingStore(times = TIMES, now = () => performance.now()) {
  let wait: Wait | null = null, shownAt = 0;
  const holds = new Set<object>(), told = new Set<() => void>(), timers = new Set<ReturnType<typeof setTimeout>>();
  let ending: ReturnType<typeof setTimeout> | undefined;
  const put = (w: Wait | null) => { wait = w; told.forEach((f) => f()); };
  const later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  const stop = () => { timers.forEach(clearTimeout); timers.clear(); clearTimeout(ending); holds.clear(); if (wait) put(null); };
  const go = () => { if (!holds.size) stop(); };
  // A page hands over to the next one a moment later, so nothing goes until that moment has passed.
  const end = () => {
    clearTimeout(ending);
    if (holds.size || !wait) return;
    ending = setTimeout(go, wait.shown ? Math.max(times.gap, times.least - (now() - shownAt)) : times.gap);
  };
  return {
    now: () => wait,
    watch: (f: () => void) => { told.add(f); return () => void told.delete(f); },
    /** Hold the screen until the answer is called. With no look it only keeps one that is there already. */
    hold(look?: Look | null): () => void {
      if (!look && !wait) return () => {};
      const me = {};
      holds.add(me);
      if (!wait) {
        put({ ...look!, shown: false, slow: false });
        later(times.show, () => { shownAt = now(); put({ ...wait!, shown: true }); });
        later(times.slow, () => put({ ...wait!, slow: true }));
      } else if (look && wait.kind === 'file' && look.kind !== 'file') put({ ...wait, kind: look.kind, sub: look.sub });
      return () => { if (holds.delete(me)) end(); };
    },
    /** At once: it failed, or the person left. */
    stop,
  };
}
export const waiting = waitingStore();
