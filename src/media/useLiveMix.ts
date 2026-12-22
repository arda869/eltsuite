import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../lib/mix';
import { openMixer, type Mixer } from '../lib/soundJobs';

type Heard = { project: Project; sources: Record<string, Float32Array> };

// The sound of an open recording. The page shows an edit at once and the mix follows from its worker; while one is
// being worked out only the newest edit waits. settled() is the mix of the project as it is now.
export function useLiveMix(heard: Heard, rate: number) {
  const [mix, setMix] = useState<Float32Array | null>(null);
  const made = useRef<Mixer | null>(null);
  const mixer = useCallback(() => (made.current ??= openMixer(rate)), [rate]);
  const now = useRef({ heard, done: null as Heard | null, mix: null as Float32Array | null, line: null as Promise<void> | null, gone: false });
  now.current.heard = heard;
  const follow = useCallback(() => {
    const n = now.current;
    return (n.line ??= (async () => {
      try {
        while (!n.gone && n.done !== n.heard) {
          const want = n.heard;
          const y = await mixer().mix(want.project, want.sources);
          if (n.gone) return;
          n.done = want;
          n.mix = y;
          setMix(y);
          performance.mark('recording-mix');
        }
      } finally { n.line = null; }
    })());
  }, [mixer]);
  useEffect(() => { void follow().catch(() => {}); }, [heard, follow]);
  useEffect(() => {
    now.current.gone = false;
    return () => { now.current.gone = true; made.current?.close(); made.current = null; };
  }, []);
  const settled = useCallback(async () => {
    while (now.current.done !== now.current.heard) await follow();
    return now.current.mix!;
  }, [follow]);
  return { mix, settled, mixer };
}
