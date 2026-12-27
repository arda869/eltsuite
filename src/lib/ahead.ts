import { rowsWillMove } from './rowMotion';
import { useCallback, useEffect, useRef, useState } from 'react';

// Changes to files that show before they are kept: a new name, a new folder, gone. The teacher sees what they did at
// once; the steps are kept one after another behind it, and one that can't be is taken back.
export type Change = { name?: string; folder?: string; gone?: boolean };
/** folders: from a path to another, or to null when it was deleted. */
export type Step = { id: number; files?: Record<string, Change>; folders?: [string, string | null][] };
type Placed = { key: string; name: string; folder: string };

const under = (f: string, top: string) => f === top || f.startsWith(top + '/');
/** Where a folder is after a step; null: gone. */
const after = (f: string, folders: Step['folders'] = []): string | null => {
  const hit = folders.find(([from]) => under(f, from));
  return !hit ? f : hit[1] === null ? null : hit[1] + f.slice(hit[0].length);
};
export function aheadOf<T extends Placed>(list: T[], steps: Step[], stays: (folder: string) => boolean = () => false): T[] {
  for (const s of steps) {
    list = list.flatMap((e) => {
      const c = s.files?.[e.key];
      if (c?.gone) return [];
      if (c) return [{ ...e, ...c }];
      if (!s.folders?.length || stays(e.folder)) return [e];
      const folder = after(e.folder, s.folders);
      return folder === null ? [] : folder === e.folder ? [e] : [{ ...e, folder }];
    });
  }
  return list;
}
export function foldersAhead(list: string[], steps: Step[]): string[] {
  for (const s of steps) if (s.folders?.length) list = [...new Set(list.flatMap((f) => after(f, s.folders) ?? []))].sort();
  return list;
}

// How long a kept step still shows its own answer: the lists hear of the change a moment after it is kept.
const SETTLE = 1500;
export function useAhead() {
  const [steps, setSteps] = useState<Step[]>([]);
  const last = useRef<Promise<unknown>>(Promise.resolve()), next = useRef(1);
  const drop = (id: number) => setSteps((l) => l.filter((s) => s.id !== id));
  const run = useCallback((step: Omit<Step, 'id'>, work: () => Promise<unknown>): Promise<void> => {
    const id = next.current++;
    rowsWillMove('[data-sel]');
    setSteps((l) => [...l, { ...step, id }]);
    const kept = last.current.then(work);
    last.current = kept.catch(() => {});
    return kept.then(() => void window.setTimeout(() => drop(id), SETTLE), (e) => { drop(id); throw e; });
  }, []);
  const waiting = steps.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [waiting]);
  return { steps, run };
}
