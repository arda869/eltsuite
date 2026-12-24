import { encodeMp3 } from './audioEncode';
import { saveAudio } from './media';
import { createSpeech, recordingVoiceOptions, type SpeechTake } from './speech';
import { splitLines, trimSound } from './splitLines';
import { keepLines, unrecorded, type SpokenLine } from './spokenLines';

// Records what a game's computer players say (sayAloud.ts), once, when the teacher asks: through the same voices,
// daily allowance and costs as Speech and dialogue. Only words that have no recording yet are made. Several
// sentences are asked for in one take and cut apart at the silences, so a whole game takes a few takes, not forty.
// Learners never come here.

const TOGETHER = 8, MOST = 900; // sentences and letters in one take
const plain = (t: string) => t.replace(/[()[\]]/g, ' ').replace(/\s+/g, ' ').trim(); // brackets are directions to our voices

/** Sentences that go in one take. */
export function takes(texts: readonly string[]): string[][] {
  const out: string[][] = [];
  for (const t of texts) { const now = out[out.length - 1]; if (now && now.length < TOGETHER && now.join('').length + t.length < MOST) now.push(t); else out.push([t]); }
  return out;
}

export async function makeSpoken({ space, texts, voices, have, onMade, stopped }: {
  space: string; texts: readonly string[]; /** How many computer players speak. */ voices: number; have: readonly SpokenLine[] | undefined;
  /** After each take, so nothing already made is lost if a later one fails. */
  onMade: (lines: SpokenLine[], left: number) => void; stopped?: () => boolean;
}): Promise<void> {
  let lines = keepLines(have, texts, voices);
  const todo = unrecorded(lines, texts, voices);
  if (!todo.length) { onMade(lines, 0); return; }
  const options = await recordingVoiceOptions();
  const record = (text: string, voice: number, many: boolean): Promise<SpeechTake> => createSpeech({
    text, voice: options.voices[voice % options.voices.length].id, accent: options.supportsAccent ? 'British (southern England)' : '', expectedModel: options.model,
    direction: options.supportsDirections ? `Friendly and natural, like a person playing a card game with a friend. Clear for a learner of English, not slow.${many ? ' Each line is separate: leave a full second of silence after every line.' : ''}` : '',
  });
  const keep = async (say: string, voice: number, samples: Float32Array, rate: number) => { lines = [...lines, { say, voice, audioId: await saveAudio(space, await encodeMp3(samples, rate, 'small')) }]; };
  let left = todo.length;
  for (let voice = 0; voice < voices; voice++) {
    for (const group of takes(todo.filter(x => x.voice === voice).map(x => x.say))) {
      if (stopped?.()) return;
      const take = group.length > 1 ? await record(group.map(plain).join('\n\n'), voice, true) : null, parts = take && splitLines(take.samples, take.rate, group);
      if (take && parts) for (let n = 0; n < group.length; n++) await keep(group[n], voice, parts[n], take.rate);
      else for (const say of group) {
        if (stopped?.()) return;
        const one = await record(plain(say), voice, false), sound = trimSound(one.samples, one.rate);
        if (!sound.length) throw new Error('One of the recordings was silent. Try again.');
        await keep(say, voice, sound, one.rate); onMade(lines, left - 1); left--;
      }
      if (parts) { left -= group.length; onMade(lines, left); }
    }
  }
}
