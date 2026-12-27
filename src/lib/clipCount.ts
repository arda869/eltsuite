// Counting to the 25 uses after which Cut, Copy and Paste have only their icons (lib/clipUses.ts).
export const ENOUGH = 25;
const EVERY = 5;
/** saved: what the profile has. waiting: used on this device since, not added there yet. */
export type Uses = { saved: number; waiting: number };
const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
/** What this device kept, with what the profile says now: the profile may have more, from another device. */
export function begin(here: unknown, profile: unknown): Uses {
  const h = (here ?? {}) as Partial<Uses>;
  return { saved: Math.max(whole(h.saved), whole(profile)), waiting: whole(h.waiting) };
}
export const total = (u: Uses) => u.saved + u.waiting;
export const used = (u: Uses): Uses => ({ ...u, waiting: u.waiting + 1 });
/** Every five, and once more at 25. */
export const mustSend = (u: Uses) => u.waiting > 0 && (u.waiting % EVERY === 0 || total(u) === ENOUGH);
export const sent = (u: Uses): Uses => ({ saved: total(u), waiting: 0 });
export const unsent = (u: Uses, n: number): Uses => ({ saved: Math.max(0, u.saved - n), waiting: u.waiting + n });

/** Cut, Copy and Paste of a menu go in one row at its top, in this order, when it has two or more of them. */
export const CLIP_ORDER = ['Cut', 'Copy', 'Paste', 'Paste after'];
export function splitClip<T extends { label: string }>(items: (T | 'sep')[]): { clip: T[]; rest: (T | 'sep')[] } {
  const clip = items.filter((x): x is T => x !== 'sep' && CLIP_ORDER.includes(x.label)).sort((a, b) => CLIP_ORDER.indexOf(a.label) - CLIP_ORDER.indexOf(b.label));
  if (clip.length < 2) return { clip: [], rest: items };
  const left = items.filter((x) => x === 'sep' || !clip.includes(x));
  return { clip, rest: left.filter((x, i, a) => x !== 'sep' || (i > 0 && a[i - 1] !== 'sep' && a.slice(i + 1).some((y) => y !== 'sep'))) };
}
