// The recordings a game plays when its computer players speak: which words, in whose voice, and the id of the
// sound (a small MP3 beside the lesson's other media, under the name `audioId`, so every copy brings it along).
// Pure: the server's engine reads it too. Playing them is sayAloud.ts. New games have none: the AI voice says their lines.
export type SpokenLine = { say: string; audioId: string; /** 0, 1 or 2: which computer player says it. */ voice: number };

export const sayOf = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ');
export const lineOf = (lines: readonly SpokenLine[] | undefined, text: string, voice: number) => lines?.find(l => l.voice === voice && l.say === sayOf(text) && l.audioId);
/** What has no recording in the game, for each voice: each line once, in order. The AI voice says these. */
export const unrecorded = (lines: readonly SpokenLine[] | undefined, texts: readonly string[], voices: number): { say: string; voice: number }[] =>
  Array.from({ length: voices }, (_, voice) => [...new Set(texts.map(sayOf).filter(Boolean))].filter(say => !lineOf(lines, say, voice)).map(say => ({ say, voice }))).flat();
