// A tone as a small drawing: its shape at its own height, between the top and the bottom of a voice. Always the same one,
// wherever a tone is shown. The five heights are the ones books on Cantonese use (1 is “55”, 4 is “21”), but
// 3 (“33”) and 6 (“22”), which are both level, are drawn further apart so that nobody takes one for the other.
const HEIGHTS: Record<number, [number, number]> = { 1: [5, 5], 2: [2, 5], 3: [3.35, 3.35], 4: [2, 1], 5: [2, 3.2], 6: [1.55, 1.55] };
export const TONE_WORDS: Record<number, string> = { 1: 'high and level', 2: 'rises to high', 3: 'middle and level', 4: 'falls to low', 5: 'low, rises a little', 6: 'low and level' };

export function ToneMark({ tone, size = 26, label, ghost }: { tone: number; size?: number; label?: boolean; /** With a pale copy under it, so that it can fill as the voice says it (PhraseList). */ ghost?: boolean }) {
  const h = HEIGHTS[tone];
  if (!h) return null;
  const y = (v: number) => 17.5 - (v - 1) * 3.6, [a, b] = h;
  const d = a === b ? `M5 ${y(a)}H23` : a < b ? `M5 ${y(a)}C11 ${y(a) + 0.8} 16 ${(y(a) + y(b)) / 2 + 1.5} 23 ${y(b)}` : `M5 ${y(a) - 1}C11 ${y(a) - 0.5} 17 ${y(b) - 0.6} 23 ${y(b)}`;
  return (
    <svg className="cy-tone" viewBox="0 0 28 20" width={size} height={(size * 20) / 28} {...(label ? { role: 'img', 'aria-label': `Tone ${tone}: ${TONE_WORDS[tone]}` } : { 'aria-hidden': true })}>
      <path className="cy-tone-stave" d="M2 3.1H26M2 10.3H26M2 17.5H26" />
      {ghost && <path className="cy-tone-line is-ghost" d={d} />}
      <path className="cy-tone-line" pathLength={1} d={d} />
    </svg>
  );
}
