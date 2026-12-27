// A long sound as MP3, in stretches that are made side by side and put together. Our encoder never lets a frame lean on
// bits in the one before (no bit reservoir), so frames made apart play as if they were made in one go. Each stretch starts
// a little early, so the encoder has settled by its first frame that is kept, and goes on a little past its last.
// A stretch always starts on a whole second and on a frame, at every rate: 18 s at 32 kHz, 32 s at 44.1 and 22.05 kHz.

export type Mp3Part = { /** Seconds of the sound it is made from. */ from: number; to: number; /** Samples to leave out first, at the MP3's rate. */ skip: number; /** Frames that only warm it up. */ warm: number; /** Frames to keep; none: all to the end. */ keep?: number };
const WARM = 16;
export const frameSize = (rate: number) => (rate >= 32000 ? 1152 : 576);
export const stretchFrames = (rate: number) => (rate === 32000 ? 500 : 1225);

export function mp3Parts(seconds: number, rate: number): Mp3Part[] {
  const size = frameSize(rate), frames = stretchFrames(rate), long = (frames * size) / rate;
  const n = Math.max(1, Math.floor((seconds - 2) / long) + (seconds - 2 > 0 ? 1 : 0));
  return Array.from({ length: n }, (_, k) => {
    const last = k === n - 1;
    return { from: k ? k * long - 1 : 0, to: last ? seconds : (k + 1) * long + 1, skip: k ? rate - WARM * size : 0, warm: k ? WARM : 0, ...(last ? {} : { keep: frames }) };
  });
}

/** Two sounds with the same mark are the same sound. */
export function markOf(x: Float32Array): string {
  const u = new Uint32Array(x.buffer, x.byteOffset, x.length);
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 0x01000193); a ^= a >>> 15; b = Math.imul(b + u[i], 0x85ebca6b); b ^= b >>> 13; }
  return `${x.length}.${a >>> 0}.${b >>> 0}`;
}
