// The recordings a game plays when its computer players speak: which words, in whose voice, and the id of the
// sound (a small MP3 beside the lesson's other media, under the name `audioId`, so every copy brings it along).
// Pure: the server's engine reads it too. Playing them is sayAloud.ts; making them is makeSpoken.ts.
export type SpokenLine = { say: string; audioId: string; /** 0, 1 or 2: which computer player says it. */ voice: number };

export const sayOf = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ');
export const lineOf = (lines: readonly SpokenLine[] | undefined, text: string, voice: number) => lines?.find(l => l.voice === voice && l.say === sayOf(text) && l.audioId);
/** What still has to be recorded, for each voice: each line once, in order. */
export const unrecorded = (lines: readonly SpokenLine[] | undefined, texts: readonly string[], voices: number): { say: string; voice: number }[] =>
  Array.from({ length: voices }, (_, voice) => [...new Set(texts.map(sayOf).filter(Boolean))].filter(say => !lineOf(lines, say, voice)).map(say => ({ say, voice }))).flat();
/** The recordings that still belong: one for each line and voice, and none of words that have changed. */
export const keepLines = (lines: readonly SpokenLine[] | undefined, texts: readonly string[], voices: number): SpokenLine[] => {
  const wanted = new Set(texts.map(sayOf));
  return (lines ?? []).filter((l, n, all) => l.audioId && l.voice < voices && wanted.has(l.say) && all.findIndex(x => x.say === l.say && x.voice === l.voice) === n);
};
