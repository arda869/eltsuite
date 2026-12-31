import type { MiniItem } from './model';
import { plainI } from '../lib/plainI';

// The same shuffle for the same words, so a learner who comes back finds the same order.
export function mix<T>(list: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** When a missed word comes back, that is a mark of its own in the play: at the word's place plus a thousand, or two thousand. So it is a new
 * question on every screen, with none of its answers crossed out. */
export const ROUND = 1000;
/** The word's place in the list, whichever time it is asked. */
export const baseOf = (i: number) => i % ROUND;
/** Whether this is a word that has come back. */
export const isBack = (i: number) => i >= ROUND;

// Word bridge ------------------------------------------------------------------------

/** The marks of a word as they are read: an accent stays with its letter. */
export const lettersOf = (w: string): string[] => w.normalize('NFC').match(/\P{M}\p{M}*/gu) ?? [];
const isLetter = (c: string) => /[\p{L}\p{N}]/u.test(c);
/** One place in the bridge. A space, a hyphen or an apostrophe is there from the start. */
export type Slot = { ch: string; given: boolean };
export const slotsOf = (w: string): Slot[] => lettersOf(w.trim().replace(/\s+/g, ' ')).map((ch) => ({ ch, given: !isLetter(ch) }));
export const letterCount = (w: string) => slotsOf(w).filter((s) => !s.given).length;
/** The next place to fill once `placed` letters are in, or -1 when the word is finished. */
export function nextSlot(slots: Slot[], placed: number): number {
  let n = 0;
  for (let i = 0; i < slots.length; i++) if (!slots[i].given && n++ === placed) return i;
  return -1;
}
/** The loose letters, mixed, never already in order when there is another way to lay them. */
export function trayOf(w: string, seed: string): string[] {
  const right = slotsOf(w).filter((s) => !s.given).map((s) => s.ch);
  for (let i = 0; i < 6; i++) { const t = mix(right, `${seed}:${w}:${i}`); if (new Set(right).size < 2 || t.join('|') !== right.join('|')) return t; }
  return [...right].reverse();
}
/** The most loose letters shown at once: two rows of seven, each big enough to tap on the smallest phone. A longer
 * phrase brings its letters a part at a time. */
export const TRAY_MOST = 14;
export function traysOf(w: string, seed: string): string[][] {
  const all = slotsOf(w).filter((s) => !s.given).map((s) => s.ch), parts = Math.ceil(all.length / TRAY_MOST), n = Math.ceil(all.length / Math.max(1, parts));
  return Array.from({ length: parts }, (_, i) => trayOf(all.slice(i * n, (i + 1) * n).join(''), `${seed}:${i}`));
}
/** Letters already used from the tray when `placed` are in the bridge. */
export function usedTiles(tray: string[], slots: Slot[], placed: number): Set<number> {
  const used = new Set<number>();
  slots.filter((s) => !s.given).slice(0, placed).forEach((s) => { const i = tray.findIndex((c, k) => c === s.ch && !used.has(k)); if (i >= 0) used.add(i); });
  return used;
}
const fold = (c: string) => plainI(c).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').replace(/ø/g, 'o').replace(/ł/g, 'l');
/** The loose letter a typed key means: the one that fits if the key could mean it (an accent or a capital need not be
 * typed), else the first like it. -1 when there is none. */
export function tileForKey(tray: string[], used: Set<number>, need: string, key: string): number {
  const left = tray.map((c, i) => ({ c, i })).filter((x) => !used.has(x.i)), like = left.filter((x) => fold(x.c) === fold(key));
  return (like.find((x) => x.c === need) ?? like.find((x) => x.c === key) ?? like[0])?.i ?? -1;
}
/** The places of a word laid in rows of at most `most`, broken at spaces where it can be. */
export function rowsOfSlots(slots: Slot[], most: number): number[][] {
  const words: number[][] = [[]];
  slots.forEach((s, i) => { if (s.ch === ' ') words.push([]); else words[words.length - 1].push(i); });
  const rows: number[][] = [];
  let row: number[] = [];
  for (let w of words) {
    if (!w.length) continue;
    if (row.length && row.length + 1 + w.length <= most) { row.push(w[0] - 1, ...w); continue; }
    if (row.length) rows.push(row);
    // One long word: rows as even as they can be.
    while (w.length > most) { const parts = Math.ceil(w.length / most), n = Math.ceil(w.length / parts); rows.push(w.slice(0, n)); w = w.slice(n); }
    row = w;
  }
  if (row.length) rows.push(row);
  return rows;
}

export const lettersToPlace = (w: string) => slotsOf(w).filter((s) => !s.given).map((s) => s.ch);
/** The bridge falls away behind the runner: nothing for a while (longer for a long word or a long clue), then a place
 * every few seconds. It is lost when the falling catches up with the letters that are in. */
export const CRUMBLE = 5.5;
export const crumbleStart = (it: MiniItem) => 14 + Math.min(8, it.c.length / 14) + Math.max(0, letterCount(it.w) - 6);
/** How many places have fallen this long after the word began. Below 0: none yet. */
export const crumbled = (it: MiniItem, seconds: number) => (seconds - crumbleStart(it)) / CRUMBLE;
export const bridgeEnds = (it: MiniItem, placed: number) => crumbleStart(it) + placed * CRUMBLE;
