import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../lib/mix';
import { openMixer, type Mixer } from '../lib/soundJobs';

type Heard = { project: Project; sources: Record<string, Float32Array> };

// The sound of an open recording. The page shows an edit at once and the mix follows from its worker; while one is
// being worked out only the newest edit waits. settled() is the mix of the project as it is now.
// hold: a clip is being dragged, so only the place it is let go is worked out.
export function useLiveMix(heard: Heard, rate: number, hold = false) {
  const [mix, setMix] = useState<Float32Array | null>(null);
  const made = useRef<Mixer | null>(null);
  const mixer = useCallback(() => (made.current ??= openMixer(rate)), [rate]);
  const now = useRef({ heard, done: null as Heard | null, mix: null as Float32Array | null, line: null as Promise<void> | null, run: 0, gone: false });
  now.current.heard = heard;
  const follow = useCallback(() => {
    const n = now.current;
    if (n.line) return n.line;
    const run = n.run;
    const over = () => n.gone || n.run !== run;
    return (n.line = (async () => {
      try {
        while (!over() && n.done !== n.heard) {
          const want = n.heard;
          const y = await mixer().mix(want.project, want.sources);
          if (over()) return;
          n.done = want;
          n.mix = y;
          setMix(y);
          performance.mark('recording-mix');
        }
      } finally { if (n.run === run) n.line = null; }
    })());
  }, [mixer]);
  // Before the effect that follows, so an editor put on the page again starts with a mixer of its own.
  useEffect(() => {
    const n = now.current;
    n.gone = false;
    return () => { n.gone = true; n.run++; n.line = null; made.current?.close(); made.current = null; };
  }, []);
  useEffect(() => { if (!hold) void follow().catch(() => {}); }, [heard, follow, hold]);
  const settled = useCallback(async () => {
    while (now.current.done !== now.current.heard) { if (now.current.gone) throw new Error('closed'); await follow(); }
    return now.current.mix!;
  }, [follow]);
  return { mix, settled, mixer };
}
