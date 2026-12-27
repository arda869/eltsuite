import { ORDER, TIPS, type TipId } from './tips';

// When Schwa may speak first. Plain rules, no screen: test/schwa.test.mjs runs them.
export const MOST_A_DAY = 2;
export const APART = 30 * 60_000;
export const NEW_APART = 7 * 86_400_000;
export const SETTLE = 5 * 60_000; // the start of a visit
export const PAUSE = 4_000; // after the last key or press
export const STAYS = 20_000;
export const NOTS = 3;
export const SILENCE = 30 * 86_400_000;
export const STALE = 10 * 60_000;

/** What goes with the account: only which tips were seen, turned down or not needed any more. */
export type Kept = { tips: Partial<Record<TipId, { seen?: number; n?: number; no?: number; used?: number }>>; nots: number; quiet: number };
export const NOTHING: Kept = { tips: {}, nots: 0, quiet: 0 };
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Is this tip finished with: used, turned down, or left twice? */
export const over = (k: Kept, id: TipId) => { const t = k.tips[id]; return !!t && (!!t.no || !!t.used || (t.n ?? 0) >= 2); };

export function maySay(id: TipId, k: Kept, now: number, since: number): boolean {
  if (over(k, id) || k.quiet > now || now - since < SETTLE) return false;
  const said = Object.entries(k.tips).flatMap(([i, t]) => (t?.seen ? [{ id: i as TipId, at: t.seen }] : []));
  if (said.some((s) => s.id === id && sameDay(s.at, now))) return false;
  if (said.filter((s) => sameDay(s.at, now)).length >= MOST_A_DAY) return false;
  if (said.some((s) => Math.abs(now - s.at) < APART)) return false;
  return TIPS[id].kind !== 'new' || !said.some((s) => TIPS[s.id]?.kind === 'new' && now - s.at < NEW_APART);
}
/** Of the tips waiting, the one to say. */
export const first = (ids: TipId[]) => [...ids].sort((a, b) => ORDER.indexOf(TIPS[a].kind) - ORDER.indexOf(TIPS[b].kind))[0];

export const seen = (k: Kept, id: TipId, now: number): Kept => ({ ...k, tips: { ...k.tips, [id]: { ...k.tips[id], seen: now, n: (k.tips[id]?.n ?? 0) + 1 } } });
export const used = (k: Kept, id: TipId, now: number): Kept => ({ ...k, nots: 0, tips: { ...k.tips, [id]: { ...k.tips[id], used: now } } });
export const shown = (k: Kept): Kept => ({ ...k, nots: 0 });
/** Not now is for good for that tip; three in a row and Schwa says nothing first for a month. */
export function notNow(k: Kept, id: TipId, now: number): Kept {
  const nots = k.nots + 1;
  return { tips: { ...k.tips, [id]: { ...k.tips[id], no: now } }, nots: nots >= NOTS ? 0 : nots, quiet: nots >= NOTS ? now + SILENCE : k.quiet };
}
