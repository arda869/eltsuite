import { Mp3Encoder } from '@breezystack/lamejs';
import type { Mp3Part } from './mp3Marks';

// One stretch of a sound as MP3 (mp3Marks.ts says which stretches). The encoder is only in here, so a page loads it when it has to.

const KBPS_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], KBPS_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Where each frame starts, and the end of the last. */
export function frameStarts(mp3: Uint8Array): number[] {
  const at = [0];
  for (let i = 0; i + 4 <= mp3.length;) {
    if (mp3[i] !== 255 || (mp3[i + 1] & 0xe0) !== 0xe0) throw Error('not a frame');
    const one = ((mp3[i + 1] >> 3) & 3) === 3, rate = (one ? [44100, 48000, 32000] : [22050, 24000, 16000])[(mp3[i + 2] >> 2) & 3];
    i += Math.floor(((one ? 144 : 72) * (one ? KBPS_1 : KBPS_2)[mp3[i + 2] >> 4] * 1000) / rate) + ((mp3[i + 2] >> 1) & 1);
    at.push(Math.min(i, mp3.length));
  }
  return at;
}

const BLOCK = 1152 * 40;
/** One stretch, already at the MP3's rate. `breath` is waited for now and then when it is made on the page. */
export async function encodePart(x: Float32Array, rate: number, kbps: number, part: Pick<Mp3Part, 'skip' | 'warm' | 'keep'>, breath?: () => Promise<void>): Promise<Uint8Array> {
  const enc = new Mp3Encoder(1, rate, kbps), out: Uint8Array[] = [], pcm = new Int16Array(BLOCK);
  for (let i = part.skip, k = 0; i < x.length; i += BLOCK, k++) {
    const n = Math.min(BLOCK, x.length - i);
    for (let j = 0; j < n; j++) { const v = Math.max(-1, Math.min(1, x[i + j])); pcm[j] = v < 0 ? v * 0x8000 : v * 0x7fff; }
    const buf = enc.encodeBuffer(n === BLOCK ? pcm : pcm.subarray(0, n));
    if (buf.length) out.push(new Uint8Array(buf));
    if (breath && k % 5 === 4) await breath();
  }
  const end = enc.flush();
  if (end.length) out.push(new Uint8Array(end));
  const all = new Uint8Array(out.reduce((n, b) => n + b.length, 0));
  out.reduce((at, b) => (all.set(b, at), at + b.length), 0);
  if (!part.warm && part.keep === undefined) return all;
  const at = frameStarts(all);
  if (part.keep !== undefined && at.length <= part.warm + part.keep) throw Error('too short');
  return all.slice(at[part.warm], part.keep === undefined ? undefined : at[part.warm + part.keep]);
}
