// Secret picture. Each side has a picture nobody else can see, drawn in one line on the grid. On your turn you say
// where the next point of yours is; the other side marks what they hear, and the line grows on their empty grid. They
// can guess what it is at any time. The first side to guess, or to finish the other's picture, wins.
import type { ActivityConfig } from '../model';
import { heardOf, spokenWords } from '../../lib/spokenMatch';
import { across, both, gridWords, win, type GridConfig, type GridState, type SideId } from './game';
import { waysToHear } from './hear';
import { cellId } from './sentences';
import { fitted, fittedMore, LINE_PICTURES, type LinePicture, type Point } from './pictures';

/** A picture on this game's grid. cells: its points in order. more: finishing touches, “across,up …”, not on the crossings. */
export type SecretPicture = { name: string; names: string[]; cells: string[]; more: string[] };
export type SecretState = {
  pictures: Record<SideId, SecretPicture | null>;
  /** Points of this side's picture that the other side has marked. */ marks: Record<SideId, string[]>;
  /** How many points each picture has: everyone may know. */ sizes: Record<SideId, number>;
  /** Where the point was marked, when it isn't where it should be. */ wrong: string | null;
  /** What a computer player has just said, so that a device can say it aloud. */ told: { cell: string; n: number } | null;
  /** A wrong guess: the next point of the other picture is not told. */ waits: Record<SideId, boolean>;
  guess: { by: SideId; name: string; right: boolean; n: number } | null; misses: Record<SideId, number>; stars: Record<SideId, number>; done: Record<SideId, boolean>; used: string[];
};
export const SECRET = { points: 4, most: 24, name: 40 } as const;
// The headings go up the side, so the first row is at the bottom.
const cellOf = ([x, y]: Point) => cellId(y, x);
const bare = (name: string) => name.trim().replace(/^(?:a|an|the|my)\s+/i, '');
export function secretFrom(name: string, names: string[], points: Point[], more: Point[][] = []): SecretPicture {
  return { name, names: [...new Set([name, bare(name), ...names])].filter(Boolean), cells: points.map(cellOf), more: more.map((l) => l.map((p) => p.map((v) => Math.round(v * 100) / 100).join(',')).join(' ')) };
}
/** Why a drawing can't be a secret picture yet, or null when it can. */
export function badDrawing(c: GridConfig, cells: readonly string[], name: string): string | null {
  const w = gridWords(c);
  if (!Array.isArray(cells) || cells.length < SECRET.points) return `Draw at least ${SECRET.points} points.`;
  if (cells.length > SECRET.most) return `That’s a lot to say. Use ${SECRET.most} points at most.`;
  if (cells.some((x, i) => { const m = /^(\d+):(\d+)$/.exec(String(x)); return !m || +m[1] >= w.side.length || +m[2] >= w.top.length || w.not.includes(x) || cells[i - 1] === x; })) return 'Every point has to be on the grid, and in a new place.';
  if (!name.trim()) return 'Say what your picture is.';
  return null;
}
/** The pictures this game can use: the teacher's own first, then ours at the chosen level, as long as they fit the grid. */
export function picturesFor(c: GridConfig): (SecretPicture & { id: string; level: number })[] {
  const w = gridWords(c), rows = w.side.length, cols = w.top.length, ok = (p: SecretPicture) => p.cells.every((x) => !w.not.includes(x));
  const make = (p: LinePicture | { id: string; name: string; line: string }) => { const at = fitted(p.line, cols, rows), ours = 'names' in p; return at ? [{ id: p.id, level: ours ? p.level : 0, ...secretFrom(ours ? p.names[0] : p.name, ours ? p.names : [], at, ours ? fittedMore(p, cols, rows) : []) }] : []; };
  const mine = (c.settings.gridMine ?? []).filter((p) => p.name?.trim() && p.line?.trim()).flatMap(make).filter((p) => ok(p) && p.cells.length >= SECRET.points);
  if (mine.length >= 2) return mine;
  const ours = LINE_PICTURES.flatMap(make).filter(ok), level = c.settings.gridLevel ?? 2, at = ours.filter((p) => p.level === level);
  return [...mine, ...(at.length >= 6 ? at : ours)];
}
/** Two different pictures with about as many points each. */
function twoPictures(c: ActivityConfig, used: readonly string[], random: () => number): [SecretPicture, SecretPicture] | null {
  const all = picturesFor(c), fresh = all.filter((p) => !used.includes(p.name)), from = fresh.length >= 2 ? fresh : all;
  if (from.length < 2) return null;
  const one = from[Math.floor(random() * from.length)], rest = from.filter((p) => p.name !== one.name).map((p) => ({ p, d: Math.abs(p.cells.length - one.cells.length) + random() * 2.5 })).sort((x, y) => x.d - y.d);
  const clean = ({ name, names, cells, more }: SecretPicture): SecretPicture => ({ name, names, cells, more });
  return rest.length ? [clean(one), clean(rest[0].p)] : null;
}
export function startSecret(c: ActivityConfig, g: GridState, random: () => number, now: number) {
  const used = g.secret?.used ?? [], two = twoPictures(c, used, random);
  g.secret = { pictures: both(() => null), marks: both(() => []), sizes: both(() => 0), wrong: null, told: null, waits: both(() => false), guess: null, misses: both(() => 0), stars: both(() => 0), done: both(() => false), used };
  g.turn = g.round % 2 ? 'b' : 'a';
  if (c.settings.gridDraw && !(g.sides.a.computer && g.sides.b.computer)) {
    g.step = 'place';
    for (const id of ['a', 'b'] as const) if (g.sides[id].computer && two) setPicture(c, g, id, two[1], now);
    return;
  }
  if (!two) throw new Error('No picture fits this grid. Use more headings, or draw your own pictures.');
  // Whoever tells first would also be found out first: their picture is the longer one.
  const [long, short] = [...two].sort((x, y) => y.cells.length - x.cells.length);
  setPicture(c, g, g.turn, long, now); setPicture(c, g, across(g.turn), short, now);
}
export function setPicture(c: ActivityConfig, g: GridState, side: SideId, p: SecretPicture, now: number) {
  const s = g.secret!;
  s.pictures = { ...s.pictures, [side]: p }; s.sizes = { ...s.sizes, [side]: p.cells.length }; s.used = [...s.used, p.name].slice(-40);
  if (s.pictures.a && s.pictures.b) { g.step = 'tell'; if (c.settings.gridMinutes) g.ends = now + c.settings.gridMinutes * 60_000; }
}
/** The point this side has to say now. */
export const nextPoint = (s: SecretState, side: SideId): string | undefined => s.pictures[side]?.cells[s.marks[side].length];

/** After a point: the other side tells one of theirs, unless whole pictures are told one after the other. */
function pass(c: ActivityConfig, g: GridState) {
  const s = g.secret!, by = g.turn, to = across(by);
  g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 }; g.slip = null; g.tries = 0; s.wrong = null; s.told = null;
  if (c.settings.gridWhole) return;
  // A wrong guess costs a turn: whoever guessed isn’t told a point when the next one would be theirs.
  if (s.waits[by]) { s.waits = { ...s.waits, [by]: false }; return; }
  g.turn = to;
}
/** A picture is known, guessed or finished: the end, or the swap when each side tells a whole one. */
function known(c: ActivityConfig, g: GridState, by: SideId, stars: number) {
  const s = g.secret!, of = across(by);
  s.stars = { ...s.stars, [by]: Math.max(0, stars) }; s.done = { ...s.done, [of]: true }; s.wrong = null; s.told = null; g.slip = null; g.tries = 0;
  if (!c.settings.gridWhole) { win(g, by); return; }
  if (s.done.a && s.done.b) win(g, s.stars.a === s.stars.b ? 'none' : s.stars.a > s.stars.b ? 'a' : 'b'); else g.turn = across(of);
}
/** Marked in the right place: the line grows. Returns whether it was. */
export function markAt(c: ActivityConfig, g: GridState, cell: string): boolean {
  const s = g.secret!, by = g.turn;
  if (nextPoint(s, by) !== cell) { s.wrong = cell; g.tries++; return false; }
  s.marks = { ...s.marks, [by]: [...s.marks[by], cell] };
  if (s.marks[by].length >= s.sizes[by]) known(c, g, across(by), 1 - Math.min(1, s.misses[across(by)]) * (c.settings.gridWhole ? 1 : 0)); else pass(c, g);
  return true;
}
/** Three stars before half of it is there, two before most of it is, then one. */
export const starsNow = (s: SecretState, by: SideId) => { const of = across(by), part = s.marks[of].length / Math.max(1, s.sizes[of]); return part < 0.5 ? 3 : part < 0.8 ? 2 : 1; };
export function isGuess(said: readonly string[], p: SecretPicture): boolean {
  return said.some((v) => {
    const t = spokenWords(v).join(' ').replace(/^(?:i think |maybe |um )?(?:it is|its|is it|is this|this is|it|is)? ?(?:the letter |the number |a |an |the )?/, '');
    return p.names.some((n) => { const want = spokenWords(n).join(' ').replace(/^(?:the letter |the number |a |an |the )/, ''); return t === want || (want.length < 3 || /^\d+$/.test(want) ? waysToHear(want).includes(t) : heardOf(t, want) >= 0.8 && spokenWords(t).length <= spokenWords(want).length + 2); });
  });
}
export function guess(c: ActivityConfig, g: GridState, by: SideId, said: readonly string[]) {
  const s = g.secret!, p = s.pictures[across(by)]!, right = isGuess(said, p);
  s.guess = { by, name: right ? p.name : String(said[0] ?? '').slice(0, 60), right, n: g.n + 1 };
  if (right) { known(c, g, by, starsNow(s, by) - (c.settings.gridWhole ? Math.min(1, s.misses[by]) : 0)); return; }
  s.misses = { ...s.misses, [by]: s.misses[by] + 1 };
  if (!c.settings.gridWhole) s.waits = { ...s.waits, [by]: true };
}
/** A computer player guesses now and then, once enough of the picture is there: sometimes something else first. */
export function computerGuess(c: ActivityConfig, g: GridState, by: SideId, random: () => number): string | null {
  const s = g.secret!, of = across(by), part = s.marks[of].length / Math.max(1, s.sizes[of]), dice = random();
  if (s.waits[by] || s.done[of] || part < 0.55) return null;
  if (part >= 0.8 && dice < 0.2) return s.pictures[of]!.name;
  if (part < 0.8 && dice < 0.12 && !s.misses[by]) { const other = picturesFor(c).filter((p) => p.name !== s.pictures[of]!.name); return other[Math.floor(random() * other.length)]?.name ?? null; }
  return null;
}
/** Out of time: whoever has more of the other's picture. */
export function endSecret(g: GridState) {
  const s = g.secret!, part = (id: SideId) => s.stars[id] * 10 + s.marks[across(id)].length / Math.max(1, s.sizes[across(id)]);
  win(g, Math.abs(part('a') - part('b')) < 0.001 ? 'none' : part('a') > part('b') ? 'a' : 'b');
}
export function secretForLearner(g: GridState, out: GridState, mine: SideId | null) {
  if (!g.secret || !out.secret) return;
  out.secret.used = [];
  for (const id of ['a', 'b'] as const) if (id !== mine && g.step !== 'won') out.secret.pictures = { ...out.secret.pictures, [id]: null };
}
