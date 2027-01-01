// Each person’s colour in a shared document: always the same for the same person, and in one document never the same as,
// or close to, somebody else’s.
const COLORS = ['#3d6fb6', '#7a5cb8', '#c7772f', '#b8508f', '#4f6b7a', '#a8861a', '#4a55a8', '#8a6a4a', '#2f7f95', '#9a5b2e'];
export const colorOf = (uid: string) => {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};

// For a class in one document there are more, all round the wheel and dark enough for a white name on them.
const MORE = Array.from({ length: 40 }, (_, i) => {
  const hue = (i * 137.508) % 360, light = i % 2 ? 0.25 : 0.305, a = 0.55 * light;
  return '#' + [0, 8, 4].map((n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
});
// How different two colours look: how far apart they are in OKLab.
const looks = new Map([...COLORS, ...MORE].map((c) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [c, [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]] as const;
}));
const apart = (a: string, b: string) => Math.hypot(...looks.get(a)!.map((v, i) => v - looks.get(b)![i]));
const CLEAR = 0.1; // closer than this, two dots look the same

/** Everybody’s colour in one document, from who has been in it (collab/{doc}/who). Every page works out the same ones. The
 *  colour somebody has is kept; of two that look alike the second person gets another, and somebody new takes one that is free. */
export function coloursOf(who: Record<string, { color?: string } | undefined>): Record<string, string> {
  const out: Record<string, string> = {}, room = (c: string, from = Object.values(out)) => Math.min(9, ...from.map((x) => apart(c, x)));
  const best = (list: string[]) => list.reduce((a, b) => (room(b) > room(a) ? b : a)), free = () => (room(best(COLORS)) >= CLEAR ? best(COLORS) : best(MORE));
  const ids = Object.keys(who).sort(), has = ids.filter((id) => looks.has(who[id]?.color ?? ''));
  // One of the added colours was given here, to be unlike the rest. Two of the ten may have been given by chance.
  for (const id of has) { const c = who[id]!.color!, held = Object.values(out); if (MORE.includes(c) ? !held.includes(c) : room(c, held.filter((x) => COLORS.includes(x))) >= CLEAR) out[id] = c; }
  for (const id of has) out[id] ??= free();
  for (const id of ids) out[id] ??= room(colorOf(id)) >= CLEAR ? colorOf(id) : free();
  return out;
}
