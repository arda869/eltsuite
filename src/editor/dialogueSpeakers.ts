/** A dialogue without one of its speakers. Everyone else keeps their own lines (a line says who by number), and the
 *  lines of the one who went go to someone who isn't speaking just before or after, where there is one. */
export function withoutSpeaker(speakers: string[], who: number[], gone: number): { speakers: string[]; who: number[] } {
  const left = speakers.filter((_, k) => k !== gone);
  const now = who.map((w) => Math.min(speakers.length - 1, Math.max(0, w)));
  const out = now.map((w) => (w === gone ? -1 : w > gone ? w - 1 : w));
  out.forEach((w, i) => {
    if (w >= 0) return;
    const free = left.map((_, k) => k).filter((k) => k !== out[i - 1]);
    out[i] = free.find((k) => k !== out[i + 1]) ?? free[0] ?? 0;
  });
  return { speakers: left, who: out };
}
