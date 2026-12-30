import type { FileKind } from '../components/FileIcon';

// One screen says that something is being made or opened (src/components/Waiting.tsx), the same everywhere. It comes when
// the wait is long enough to notice, and is one screen from the press until the file is there: whoever makes the file, then
// the page, its code and what is in it each hold it. It goes the moment the page says that it is drawn (useDrawn,
// Opening.tsx), or when nobody holds it any more: it never comes over something that is on the screen already.

export const TIMES = { show: 150, slow: 8000, gap: 100 };
/** What is waited for: its icon and one line. `kind` of a file nobody has read yet is “file”, until it is known. */
export type Look = { kind: FileKind | 'class'; sub?: string; line: string };
export type Wait = Look & { shown: boolean; slow: boolean };

export function waitingStore(times = TIMES) {
  let wait: Wait | null = null, due = false, there = false;
  // `firm`: a file is being made. The page it is made from is on the screen, and stays under the cover.
  const holds = new Map<object, boolean>(), told = new Set<() => void>(), timers = new Set<ReturnType<typeof setTimeout>>();
  let ending: ReturnType<typeof setTimeout> | undefined;
  const put = (w: Wait | null) => { wait = w; told.forEach((f) => f()); };
  const later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  const stop = () => { timers.forEach(clearTimeout); timers.clear(); clearTimeout(ending); holds.clear(); due = there = false; if (wait) put(null); };
  const firm = () => [...holds.values()].some(Boolean);
  const show = () => { if (holds.size) put({ ...wait!, shown: true }); else due = true; };
  const go = () => { if (!holds.size) stop(); };
  // A page hands over to the next one a moment later, so nothing goes until that moment has passed.
  const end = () => {
    clearTimeout(ending);
    if (holds.size || !wait) return;
    if (there) return stop();
    ending = setTimeout(go, times.gap);
  };
  return {
    now: () => wait,
    watch: (f: () => void) => { told.add(f); return () => void told.delete(f); },
    /** Hold the screen until the answer is called. With no look it only keeps one that is there already. */
    hold(look?: Look | null, making = false): () => void {
      if (!look && !wait) return () => {};
      const me = {};
      holds.set(me, making);
      if (!wait) {
        put({ ...look!, shown: false, slow: false });
        later(times.show, show);
        later(times.slow, () => put({ ...wait!, slow: true }));
      } else if (due) { due = false; show(); }
      if (look && wait!.kind === 'file' && look.kind !== 'file') put({ ...wait!, kind: look.kind, sub: look.sub });
      return () => { if (holds.delete(me)) end(); };
    },
    /** What was waited for is on the screen: the cover goes at once, whoever still holds it. */
    drawn() { if (firm()) there = true; else stop(); },
    /** At once: it failed, or the person left. */
    stop,
  };
}
export const waiting = waitingStore();
