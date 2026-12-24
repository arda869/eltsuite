import { encodeMp3 } from '../lib/audioEncode';
import { saveAudio } from '../lib/media';
import { decodeSound, toMono } from '../lib/sound';
import { createSpeech, type SpeechVoiceOptions } from '../lib/speech';
import type { MiniSound } from './model';
import { sayOf } from './voice';

// Makes the recordings a minigame plays (voice.ts), only when a teacher asks for one: with one of our voices, through
// the same service, daily allowance and costs as Speech and dialogue (functions/speech), or from what the teacher
// records or uploads. Either way it is kept as a small MP3 that every browser plays.

export const LONGEST = 20; // seconds

/** The sound without the quiet before and after it, as loud as the others. Empty when there is nothing to hear. */
export function trimSound(x: Float32Array, rate: number): Float32Array {
  const step = Math.max(1, Math.round(rate / 100)), loud: number[] = [];
  let peak = 0;
  for (let i = 0; i < x.length; i += step) {
    let sum = 0; const end = Math.min(x.length, i + step);
    for (let j = i; j < end; j++) { sum += x[j] * x[j]; peak = Math.max(peak, Math.abs(x[j])); }
    loud.push(Math.sqrt(sum / (end - i)));
  }
  const most = Math.max(0, ...loud);
  if (most < 0.004) return new Float32Array(0);
  // A quiet last consonant is still part of the word.
  const heard = (v: number) => v > Math.max(0.0015, most * 0.02), first = loud.findIndex(heard), last = loud.length - 1 - [...loud].reverse().findIndex(heard);
  const out = x.slice(Math.max(0, first * step - Math.round(rate * 0.06)), Math.min(x.length, (last + 1) * step + Math.round(rate * 0.18)));
  const by = Math.min(8, 0.89 / peak);
  for (let i = 0; i < out.length; i++) out[i] *= by;
  return out;
}

async function keep(space: string, say: string, samples: Float32Array, rate: number, by: MiniSound['by']): Promise<MiniSound> {
  const x = trimSound(samples, rate);
  if (!x.length) throw new Error('There’s nothing to hear in that recording. Try again, a little closer to the microphone.');
  if (x.length / rate > LONGEST) throw new Error(`Keep it under ${LONGEST} seconds.`);
  return { say, audioId: await saveAudio(space, await encodeMp3(x, rate, 'small'), 'minigame'), by };
}

export type VoicePick = { voice: string; accent: string };
/** One use of the teacher's voice allowance. */
export async function recordWithVoice(space: string, text: string, pick: VoicePick, options: SpeechVoiceOptions): Promise<MiniSound> {
  const say = sayOf(text);
  // Brackets are directions to our voices, so none go in. The words are said as they are, with no acting.
  const take = await createSpeech({ text: say.replace(/[()[\]]/g, ' '), voice: pick.voice, accent: options.supportsAccent ? pick.accent : '', direction: options.supportsDirections ? 'Say it once, clearly and naturally, for a learner to listen to.' : '', expectedModel: options.model });
  return keep(space, say, take.samples, take.rate, 'voice');
}
export async function recordOwn(space: string, text: string, sound: Blob): Promise<MiniSound> {
  let b: AudioBuffer;
  try { b = await decodeSound(sound); } catch { throw new Error('We can’t play that file. Choose an MP3, M4A or WAV file.'); }
  if (b.duration > LONGEST * 3) throw new Error(`Keep it under ${LONGEST} seconds.`);
  return keep(space, sayOf(text), toMono(b), b.sampleRate, 'own');
}
