import { decodeSound, toMono } from '../lib/sound';
import { mp3Ready } from '../lib/soundJobs';

// While a long recording is still going, what has been said so far is made into MP3, a stretch at a time, so there is little
// left to do after Stop. It is read from the recording itself, so it is exactly the sound the finished one has, and
// encodeMp3 finds these stretches again by their sound (audioEncode.ts). Nothing here changes or holds up the recording:
// whatever can't be done ahead is done afterwards, as for a short one.

const FIRST = 40, MORE = 1.5;
/** When to look again: each time it is half as long again, so reading it from its start stays a small part of the work. */
export const nextAhead = (seconds: number) => Math.max(FIRST, seconds * MORE);

export function encodeAhead(soFar: () => Blob, seconds: () => number, make: (x: Float32Array, rate: number, stopped: () => boolean) => Promise<void>): () => void {
  mp3Ready();
  let next = FIRST, busy = false, over = false;
  const timer = window.setInterval(async () => {
    if (busy || over || seconds() < next) return;
    busy = true;
    try {
      const b = await decodeSound(soFar());
      if (!over) await make(toMono(b), b.sampleRate, () => over);
    } catch { /* not readable half-way in this browser: it is made at the end */ }
    next = nextAhead(seconds());
    busy = false;
  }, 2000);
  return () => { over = true; window.clearInterval(timer); };
}
