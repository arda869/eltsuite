// A tone as a small drawing: its shape at its own height, between the top and the bottom of a voice. Always the same one,
// wherever a tone is shown. The five heights are the ones books on Cantonese use (1 is “55”, 4 is “21”), but
// 3 (“33”), which is level like 6 (“22”), is drawn a little higher so that nobody takes one for the other. 4, 5 and 6 all
// start at the same height. A syllable that ends in -p, -t or -k is short, and so is its mark.
const HEIGHTS: Record<number, [number, number]> = { 1: [5, 5], 2: [2, 5], 3: [3.5, 3.5], 4: [2, 0.9], 5: [2, 3.2], 6: [2, 2] };
export const TONE_WORDS: Record<number, string> = { 1: 'high and level', 2: 'rises to high', 3: 'middle and level', 4: 'falls to low', 5: 'low, rises a little', 6: 'low and level' };

/** Whether a syllable is stopped short, for its mark. */
export const isShort = (syllable: string) => /[ptk][1-6]$/.test(syllable);
export function ToneMark({ tone, size = 26, label, ghost, short }: { tone: number; /** It ends in -p, -t or -k. */ short?: boolean; size?: number; label?: boolean; /** With a pale copy under it, so that it can fill as the voice says it (PhraseList). */ ghost?: boolean }) {
  const h = HEIGHTS[tone];
  if (!h) return null;
  const y = (v: number) => 17.5 - (v - 1) * 3.6, [a, b] = h, end = short ? 15 : 23, x = (v: number) => 5 + ((v - 5) * (end - 5)) / 18;
  const d = a === b ? `M5 ${y(a)}H${end}` : a < b ? `M5 ${y(a)}C${x(11)} ${y(a) + 0.8} ${x(16)} ${(y(a) + y(b)) / 2 + 1.5} ${end} ${y(b)}` : `M5 ${y(a)}C${x(11)} ${y(a) + 0.3} ${x(17)} ${y(b) - 0.6} ${end} ${y(b)}`;
  return (
    <svg className="cy-tone" viewBox="0 0 28 20" width={size} height={(size * 20) / 28} {...(label ? { role: 'img', 'aria-label': `Tone ${tone}: ${TONE_WORDS[tone]}` } : { 'aria-hidden': true })}>
      <path className="cy-tone-stave" d="M2 3.1H26M2 10.3H26M2 17.5H26" />
      {ghost && <path className="cy-tone-line is-ghost" d={d} />}
      <path className="cy-tone-line" pathLength={1} d={d} />
    </svg>
  );
}
