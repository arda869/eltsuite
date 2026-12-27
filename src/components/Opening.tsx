import { useLayoutEffect } from 'react';
import { waiting, type Look } from '../lib/waiting';

// What a page does while it is still being fetched: it holds the waiting screen (Waiting.tsx).

/** While `on`, the waiting screen stays if it is there; with a `look` it comes if it isn't. `most`: no longer than this. */
export function useWaiting(on: boolean, look?: Look, most?: number) {
  const { kind, sub, line } = look ?? {};
  useLayoutEffect(() => {
    if (!on) return;
    const done = waiting.hold(kind ? { kind, sub, line: line! } : null);
    const t = most ? window.setTimeout(done, most) : 0;
    return () => { window.clearTimeout(t); done(); };
  }, [on, kind, sub, line, most]);
}
/** In place of a page or a part of one that is still being fetched. */
export function Opening({ kind = 'file', sub, line = 'Opening…' }: Partial<Look>) {
  useWaiting(true, { kind, sub, line });
  return null;
}
