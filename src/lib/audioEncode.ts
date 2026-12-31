// Make a sound smaller before it is stored: one channel (speech needs only one), resampled, and
// encoded as MP3 at the chosen quality. Runs in the browser, several times faster than real time.
import { decodeSound, toMono } from './sound';
import { markOf, mp3Parts, type Mp3Part } from './mp3Marks';
import { breath, fillBuffer, mp3Part } from './soundJobs';

export type SoundQuality = 'clear' | 'standard' | 'small';
export const SOUND_QUALITY: { k: SoundQuality; label: string; about: string; kbps: number; rate: number }[] = [
  { k: 'clear', label: 'Clear', about: 'For music and speech, about 0.9 MB a minute', kbps: 96, rate: 44100 },
  { k: 'standard', label: 'Standard', about: 'For speech, about 0.6 MB a minute', kbps: 64, rate: 32000 },
  { k: 'small', label: 'Small', about: 'For speech only, about 0.3 MB a minute', kbps: 32, rate: 22050 },
];
/** A voice note in a chat: enough for s, f and th to stay clear, which is what tells words apart. About 0.4 MB a minute, and five
 *  minutes still fit in the four pieces a note may have (firestore.rules). */
export const VOICE_NOTE = { k: 'voice', kbps: 48, rate: 22050 };
type Made = Pick<(typeof SOUND_QUALITY)[number], 'kbps' | 'rate'> & { k: string };
// Space taken as stored: the file, plus a third.
// The quality this teacher last chose in the Recording editor.
export const savedQ = (): SoundQuality => {
  try {
    const q = localStorage.getItem('ll.soundQuality');
    return q === 'clear' || q === 'small' ? q : 'standard';
  } catch {
    return 'standard';
  }
};
export const keepQ = (q: SoundQuality) => { try { localStorage.setItem('ll.soundQuality', q); } catch { /* fine */ } };
export const storedPerMinute = (q: SoundQuality) => (((SOUND_QUALITY.find((x) => x.k === q)?.kbps ?? 64) * 1000) / 8) * 60 * (4 / 3);

// Stretches made already, by the sound itself: a sound is never made into the same MP3 twice, and after a change to a long
// recording only the stretches it touched are made again. The oldest go when there are too many.
const MOST_KEPT = 48 * 1024 * 1024;
const made = new Map<string, { bytes: Promise<Uint8Array>; size: number }>();
function remember(key: string, make: () => Promise<Uint8Array>) {
  const had = made.get(key);
  if (had) { made.delete(key); made.set(key, had); return had.bytes; }
  const one = { bytes: make(), size: 0 };
  made.set(key, one);
  one.bytes.then((b) => {
    one.size = b.length;
    let all = [...made.values()].reduce((n, x) => n + x.size, 0);
    for (const [k, x] of made) { if (all <= MOST_KEPT) break; if (x !== one && x.size) { made.delete(k); all -= x.size; } }
  }, () => { if (made.get(key) === one) made.delete(key); });
  return one.bytes;
}

// later: after every other sound that waits, for the raw tracks nobody is waiting to hear.
export async function encodeMp3(mono: Float32Array, rate: number, quality: SoundQuality | Made, onProgress?: (p: number) => void, later = false): Promise<Blob> {
  const q = typeof quality === 'object' ? quality : SOUND_QUALITY.find((x) => x.k === quality) ?? SOUND_QUALITY[1];
  const parts = mp3Parts(mono.length / rate, q.rate);
  let done = 0;
  const bytes: Promise<Uint8Array>[] = [];
  for (const part of parts) {
    bytes.push(stretchOf(mono, rate, q, part, later));
    void bytes[bytes.length - 1].then(() => onProgress?.(++done / parts.length), () => {});
    if (parts.length > 1) await breath();
  }
  return new Blob(await Promise.all(bytes), { type: 'audio/mpeg' });
}

// The stretches of a recording that is still going, one after another so the microphone comes first. The last is left: it isn’t whole yet.
export async function encodeSoFar(mono: Float32Array, rate: number, quality: SoundQuality, stopped: () => boolean): Promise<void> {
  const q = SOUND_QUALITY.find((x) => x.k === quality) ?? SOUND_QUALITY[1];
  for (const part of mp3Parts(mono.length / rate, q.rate).slice(0, -1)) { if (stopped()) return; await stretchOf(mono, rate, q, part, true); }
}

function stretchOf(mono: Float32Array, rate: number, q: Made, part: Mp3Part, later: boolean) {
  const x = mono.subarray(Math.round(part.from * rate), Math.round(part.to * rate));
  return remember(`${q.k}|${rate}|${part.skip}|${part.keep ?? ''}|${markOf(x)}`, () => mp3Part(() => atRate(x, rate, q.rate), q.rate, q.kbps, part, later));
}

export async function atRate(x: Float32Array, rate: number, to: number): Promise<Float32Array> {
  if (rate === to) return x.slice();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil((x.length / rate) * to)), to);
  const src = off.createBufferSource();
  src.buffer = await fillBuffer(x, rate);
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

// An MP3 or M4A file that needs no changes is kept as it is, when it is no larger than the
// chosen quality would make it (re-encoding would only take time and lose quality).
export function keepAsIs(f: File | undefined, duration: number, quality: SoundQuality): boolean {
  if (!f || !duration) return false;
  const compressed = /^audio\/(mpeg|mp3|mp4|x-m4a|aac)$/.test(f.type) || /\.(mp3|m4a|aac)$/i.test(f.name);
  const target = (((SOUND_QUALITY.find((x) => x.k === quality)?.kbps ?? 64) * 1000) / 8) * duration;
  return compressed && f.size <= target * 1.25;
}

export async function encodeSound(file: Blob, quality: SoundQuality, onProgress?: (p: number) => void): Promise<{ blob: Blob; duration: number }> {
  const b = await decodeSound(file);
  return { blob: await encodeMp3(toMono(b), b.sampleRate, quality, onProgress), duration: b.duration };
}
