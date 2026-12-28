import { spoken } from '../../functions/emoji/teaching.js';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import { liveCallable } from '../ai/live/run';
import type { Way } from '../../functions/speech/ways.js';
import type { CalmLine, MessyLine } from '../../functions/speech/messy.js';
export const SPEECH_VOICES = ['marin', 'cedar', 'coral', 'ash', 'sage', 'verse', 'alloy', 'ballad', 'echo', 'shimmer'];
export type SpeechRequest = { text: string; voice: string; accent: string; direction: string; expectedModel?: string; way?: Way };
export type SpeechTake = { samples: Float32Array; rate: number; transcript: string };
export type SpeechVoice = { id: string; label: string; previewURL?: string; nativeAccent?: string };
export type SpeechVoiceOptions = { provider: 'OpenAI' | 'ElevenLabs' | 'Google Cloud'; model: string; voices: SpeechVoice[]; supportsAccent: boolean; supportsDirections: boolean };
export async function recordingVoiceOptions(): Promise<SpeechVoiceOptions> {
  const result = (await httpsCallable<unknown, SpeechVoiceOptions>(getFunctions(app, 'us-central1'), 'recordingVoiceOptions')({})).data;
  if (!['OpenAI', 'ElevenLabs', 'Google Cloud'].includes(result.provider) || !result.model || !Array.isArray(result.voices) || !result.voices.length || result.voices.some(voice => !voice.id || !voice.label)) throw Error('We couldn’t load any voices. Try again, or ask a super admin to check the voice connection.');
  return result;
}
export async function createSpeech(request: SpeechRequest): Promise<SpeechTake> {
  const result = await httpsCallable<SpeechRequest, { pcm: string; rate: number; transcript: string }>(getFunctions(app, 'us-central1'), 'recordingSpeech', { timeout: 110000 })({ ...request, text: spoken(request.text) });
  const { pcm, rate, transcript } = result.data;
  if (rate !== 24000 || typeof pcm !== 'string') throw Error('We couldn’t use that recording from the voice service. Try again.');
  const bytes = Uint8Array.from(atob(pcm), c => c.charCodeAt(0));
  if (!bytes.length || bytes.length % 2) throw Error('The voice service sent an empty recording. Try again.');
  const view = new DataView(bytes.buffer), samples = new Float32Array(bytes.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return { samples, rate, transcript };
}

export async function transcribeRecording(samples: Float32Array, rate: number) {
  if (samples.length / rate > 1200) throw Error('You can transcribe up to 20 minutes. Select a shorter clip.');
  const { encodeMp3 } = await import('./audioEncode');
  const blob = await encodeMp3(samples, rate, 'small');
  const audio = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(Error('Could not prepare the recording.')); reader.readAsDataURL(blob);
  });
  const response = await httpsCallable<{ audio: string; duration: number }, { segments: import('./transcriptTimeline').TranscriptSegment[] }>(getFunctions(app, 'us-central1'), 'recordingTranscript', { timeout: 310000 })({ audio, duration: samples.length / rate });
  return response.data.segments;
}

/** Who a drafted dialogue is for. */
export type DialogueContext = { courseType: string; ageGroup: string; className?: string; lessonTitle?: string; goals?: string; needs?: string };
type DialogueBrief = {situation:string;focus:string;level:string;turns:number;way:Way;speakers:{id:string;name:string}[];/** The people it should name, and give a voice to: those still called “Speaker A”. */name?:string[];context?:DialogueContext};
export const draftDialogue = liveCallable<DialogueBrief,import('./makeSound').Drafted>('recordingDialogue',{timeout:240000});
/** The same talk as a Fast and messy script. by code: AI couldn’t write one, so simple changes were made instead. */
export const messyRewrite = async (lines: CalmLine[], keep: string[] = []) => (await httpsCallable<{ rewrite: { lines: CalmLine[]; keep: string[] } }, { lines: MessyLine[]; by: 'ai' | 'code' }>(getFunctions(app, 'us-central1'), 'recordingDialogue', { timeout: 240000 })({ rewrite: { lines, keep } })).data;
