// Work a key has no need to wait for. The letter is drawn first; what follows from it comes straight after, and what is
// long waits until nobody is writing.

let queue: (() => void)[] = [], coming = 0, spare = 0;
const run = () => { window.cancelAnimationFrame(coming); window.clearTimeout(spare); coming = spare = 0; const now = queue; queue = []; for (const f of now) try { f(); } catch (e) { reportError(e); } };
/** Straight after the page has next been drawn. Returns a way to call it off. */
export function afterDrawn(f: () => void): () => void {
  queue.push(f);
  if (!coming) {
    coming = window.requestAnimationFrame(() => { window.clearTimeout(spare); spare = window.setTimeout(run); });
    // A page out of sight isn't drawn.
    spare = window.setTimeout(run, 250);
  }
  return () => { const at = queue.indexOf(f); if (at >= 0) queue.splice(at, 1); };
}

const REST = 450;
let last = -Infinity;
if (typeof window !== 'undefined') window.addEventListener('keydown', () => { last = performance.now(); }, true);
/** When the browser has nothing to do and no key has been pressed for a moment; after `most` ms in any case. */
export const rested = (most = 8000) => new Promise<void>((go) => {
  const till = performance.now() + most;
  const look = () => {
    const now = performance.now(), wait = last + REST - now;
    if (now >= till) return go();
    if (wait > 0) return void window.setTimeout(look, Math.min(wait, till - now));
    if (!('requestIdleCallback' in window)) return void setTimeout(go, 60);
    // Somebody may have started again while it was waiting its turn.
    window.requestIdleCallback(() => { if (performance.now() - last < REST && performance.now() < till) look(); else go(); }, { timeout: Math.max(1, till - now) });
  };
  look();
});
/** A long job in short pieces, so that a key never waits for more than one of them. */
export async function inPieces(job: Iterator<unknown>, most = 8000, piece = 5) {
  const till = performance.now() + most;
  for (;;) {
    const from = performance.now();
    while (performance.now() - from < piece) if (job.next().done) return;
    // Past its time it goes on between the keys, still in pieces.
    if (performance.now() < till) await rested(till - performance.now()); else await new Promise((go) => setTimeout(go, 12));
  }
}
