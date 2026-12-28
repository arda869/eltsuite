import { createSpeech, recordingVoiceOptions, type SpeechVoice, type SpeechVoiceOptions } from '../lib/speech';
import { saveAudio } from '../lib/media';
import { wavOf } from '../../functions/pronunciation/measure.js';
import type { SayAttrs, SaySound } from './model';

// Example sounds: made with the voices the suite already has, or the teacher's own. A voice says where it is from only when
// its own service says so; any other voice has a name and no country.

/** Voices from places where some of these words sound the same (full and fool, live and leave) would teach the wrong thing. */
const MERGES = /scot|niger|afric|ghana|kenya|singapor|malay|filipin|indones/i;
export const usable = (v: SpeechVoice) => !MERGES.test(`${v.nativeAccent ?? ''} ${v.label}`);
export const nameOf = (v: SpeechVoice) => v.label.split(/\s+[-–(]/)[0].trim().slice(0, 40);
const place = (s?: string) => (s ? s.trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 40) : undefined);

/** Every word that needs an example, then the sentence (''). */
export const wanted = (a: SayAttrs): string[] => [...new Set(a.pairs.flatMap((p) => [p.a.trim(), p.b.trim()]).filter(Boolean)), ...(a.text.trim() ? [''] : [])];
export const missingSounds = (a: SayAttrs) => wanted(a).filter((w) => !a.sounds.some((s) => s.word.toLowerCase() === w.toLowerCase()));

/** How to say one word, so that it can't be taken for the other one of its pair. */
export function directionFor(a: SayAttrs, word: string): string {
  if (!word) return `Say this sentence clearly and naturally, not slowly.${a.main ? ` Make the word “${a.main}” the strongest.` : ''} Say every sound.`;
  const pair = a.pairs.find((p) => p.a === word || p.b === word), other = pair ? (pair.a === word ? pair.b : pair.a) : '', hint = a.say[word.toLowerCase()] ?? a.say[word];
  return `Say this one word once, clearly.${hint ? ` It ${hint}.` : ''}${other ? ` A listener must not think it is “${other}”.` : ''}`;
}
let voices: Promise<SpeechVoiceOptions> | null = null;
export async function makeExample(a: SayAttrs, space: string, word: string, n: number): Promise<SaySound> {
  voices ??= recordingVoiceOptions();
  let options: SpeechVoiceOptions;
  try { options = await voices; } catch (e) { voices = null; throw e; }
  const some = options.voices.filter(usable).slice(0, 3), v = some[n % Math.max(1, some.length)];
  if (!v) throw new Error('We can’t make these words with an AI voice. Record your own.');
  const take = await createSpeech({ text: word || a.text, voice: v.id, accent: '', direction: options.supportsDirections ? directionFor(a, word) : '', expectedModel: options.model });
  return { word, media: await saveAudio(space, new Blob([wavOf(take.samples, take.rate)], { type: 'audio/wav' })), voice: nameOf(v), ...(v.nativeAccent ? { from: place(v.nativeAccent) } : {}) };
}
export async function keepOwn(space: string, word: string, samples: Float32Array, name: string): Promise<SaySound> {
  return { word, media: await saveAudio(space, new Blob([wavOf(samples)], { type: 'audio/wav' })), voice: name, own: true };
}
