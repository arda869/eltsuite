import { encodeMp3 } from '../lib/audioEncode';
import type { Span } from '../lib/recordingPart';
import { decodeSound, toMono } from '../lib/sound';

/** A sound file of only one part, where the whole file would be heard (slides). */
export async function cutPart(whole: Blob, part: Span): Promise<Blob> {
  const b = await decodeSound(whole), all = toMono(b);
  return encodeMp3(all.slice(Math.floor(part.a * b.sampleRate), Math.ceil(part.b * b.sampleRate)), b.sampleRate, 'small');
}
