import type { ToSay } from './aiVoice';

// What each place tells the AI voice about a word. The transcription, the word class or the sentence shows which way a
// word such as “read” or “record” is said, so the same helper is used where it is heard, fetched ahead and downloaded.

/* eslint-disable @typescript-eslint/no-explicit-any */
export const ipaSays = (say: string, text: string, accent?: string): ToSay => ({ text: say, ipa: text, accent });
/** A defined word. Its IPA also shows which accent it was written for. */
export const defSays = (word: string, d: { pos?: string; ipa?: string }): ToSay => ({ text: word, pos: d.pos, ipa: d.ipa, accent: /[ɚɝɾ]|oʊ/.test(d.ipa ?? '') ? 'GA' : 'RP' });
export const dictationSays = (d: Record<string, any>, say = d.say): ToSay => ({ text: String(say ?? ''), accent: d.accent });
/** One row of the listening pairs, with the words it mustn't be taken for. */
export const pairSays = (d: Record<string, any>, it: { say: string; options?: string[] }): ToSay => ({ text: it.say, accent: d.accent, against: (it.options ?? []).filter((o) => o.trim() && o.trim() !== it.say.trim()) });
/** A word in the class notebook, a learner's own notebook or their cards. */
export const entrySays = (e: { word?: string; def?: { pos?: string; ipa?: string; example?: string } | null }): ToSay => ({ text: e.word ?? '', pos: e.def?.pos, ipa: e.def?.ipa, sentence: e.def?.example });
/** Words chosen on the page. A word or a phrase is kept, with its sentence; a longer passage is only read. */
export const selectionSays = (text: string, sentence: string): ToSay => (text.trim().split(/\s+/).length > 5 ? { text, passing: true } : { text, sentence });
