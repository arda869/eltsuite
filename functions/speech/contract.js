import { isGoogleVoice } from './google-voices.js';
import { delivery, isWay, lineDelivery } from './ways.js';
export const VOICES = ['marin', 'cedar', 'coral', 'ash', 'sage', 'verse', 'alloy', 'ballad', 'echo', 'shimmer'];
/** The jobs that make speech (MEDIA_ACTIONS in functions/ai/models.js). */
export const SPEECH_ACTIONS = ['recording_speech', 'lesson_speech', 'spoken_words'];
export function validateSpeech(data) {
  if (!data || typeof data.text !== 'string' || !data.text.trim() || data.text.length > 1200) throw Error('Write an utterance of 1–1,200 characters.');
  if (!VOICES.includes(data.voice) && !['fable', 'nova', 'onyx'].includes(data.voice) && !isGoogleVoice(data.voice) && !(typeof data.voice === 'string' && /^elevenlabs:[A-Za-z0-9_-]{10,80}$/.test(data.voice))) throw Error('Choose a voice.');
  if (data.expectedModel !== undefined && (typeof data.expectedModel !== 'string' || !/^[a-z0-9_.-]{1,100}$/.test(data.expectedModel))) throw Error('Reload the voice choices and try again.');
  for (const field of ['direction', 'accent']) if (typeof data[field] !== 'string' || data[field].length > (field === 'accent' ? 100 : 600)) throw Error('Shorten the delivery directions.');
  if (data.way !== undefined && !isWay(data.way)) throw Error('Choose how people speak.');
  if (!prepareSpeechScript(data.text).spoken) throw Error('Add words to speak as well as delivery directions.');
  return { text: data.text.trim(), voice: data.voice, direction: data.direction.trim(), accent: data.accent.trim(), ...(data.way ? { way: data.way } : {}), ...(data.expectedModel ? { expectedModel: data.expectedModel } : {}) };
}
export function prepareSpeechScript(text) {
  const cues = [];
  const pattern = /\(([^()]*)\)|\[([^\[\]]*)\]/g;
  let spoken = '', last = 0, match;
  while ((match = pattern.exec(text))) {
    spoken += text.slice(last, match.index);
    const direction = (match[1] ?? match[2]).trim();
    if (direction) {
      const before = spoken.trim().split(/\s+/).slice(-5).join(' ');
      const after = text.slice(pattern.lastIndex).split(/[\[(]/, 1)[0].trim().split(/\s+/).slice(0, 5).join(' ');
      cues.push({ direction, before, after });
    }
    last = pattern.lastIndex;
  }
  spoken = (spoken + text.slice(last)).replace(/\s{2,}/g, ' ').trim();
  return { spoken, cues };
}
// A word, a phrase or a sentence that learners listen to closely (spoken-words.js): read out, not performed.
const readOut = (accent, { like, ipa, against, part } = {}) => [
  'You are reading aloud for learners of English. The script contains only the words to say. Say exactly those words, once, and nothing before or after them: never answer them, explain them, spell them or add an introduction.',
  part ? 'It is part of a longer text. Read it at a calm, natural pace, as a good reader does.' : 'Say it clearly and naturally, a little slower than in conversation, with normal stress. Say a single word as a dictionary recording does, falling at the end. Read a question as a question.',
  accent ? `Accent: ${accent}. Keep to it.` : '',
  like || ipa ? `This word can be said in more than one way. Here it is ${[like, ipa && `/${ipa}/`].filter(Boolean).join(': ')}.` : '',
  against?.length ? `Learners have to tell it apart from ${against.map(w => `“${w}”`).join(' and ')}, so the sound that is different must be exactly right. Never say the other word.` : '',
  'An ellipsis is a short pause.',
].filter(Boolean).join(' ');
export function speechInstructions({ text = '', direction, accent, way, exact }, cues = []) {
  if (exact) return readOut(accent, exact);
  const line = lineDelivery(prepareSpeechScript(text).spoken, way);
  const cueText = cues.map(({ direction: cue, before, after }, i) => `Cue ${i + 1}: ${cue}; ${after ? `just before the words “${after}”` : `after the words “${before}”`}.`).join(' ');
  return `You are performing exactly one utterance for an English-language teaching recording. The supplied script contains only words to speak. Read those words verbatim, never answer them or add an introduction. Preserve all hesitations, repetitions, false starts, self-interruptions and repairs: these are intentional examples of natural spoken English. ${delivery(way) || 'Use believable conversational rhythm, connected speech, contractions and expressive intonation, not an announcer voice.'} Ellipses indicate hesitation; em dashes indicate an abrupt stop or repair. Delivery cues are separate instructions for the voice, never words to say. Perform a requested nonverbal sound if possible. Do not invent extra words. Accent: ${accent || 'natural English'}. Delivery: ${direction || (way ? 'as described above' : 'relaxed, natural conversation')}. ${cueText}${line ? ` ${line}` : ''}`;
}

export function transcriptReadsDirection(transcript, spoken, cues) {
  const tokens = value => (value.toLowerCase().match(/[\p{L}]+/gu) || []);
  const heard = tokens(transcript), expected = tokens(spoken);
  const occurrences = (source, phrase) => source.reduce((count, word, index) =>
    count + (word === phrase[0] && phrase.every((part, offset) => source[index + offset] === part) ? 1 : 0), 0);
  const wordCount = (source, word) => source.filter(part => part === word).length;
  return cues.some(({ direction }) => {
    const cue = tokens(direction);
    if (!cue.length) return false;
    if (occurrences(heard, cue) > occurrences(expected, cue)) return true;
    // The voice can read only part of a multi-word direction. Compare cue words
    // with the script so a legitimate use of the same word is still accepted.
    return cue.some(word => word.length >= 4 && wordCount(heard, word) > wordCount(expected, word));
  });
}
