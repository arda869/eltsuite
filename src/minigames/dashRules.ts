import { picturedClue } from './dress';
import { chance } from './soundRules';
import { mix } from './spell';
import { playable, type MiniGame, type MiniItem, type MiniSettings } from './model';
import { seedOf, type MiniPlay } from './rules';

// Track dash, with nothing drawn. The runner is always where the clock and the last thing somebody steered say, and
// what lies on the tracks comes from the play's seed, so every screen in a copy sees the same run.

export const TRACKS = 3;
export type Lane = 0 | 1 | 2;
/** What can lie on a track. low: jump over it. high: slide under it. block: go round it. */
export type Thing3 = '' | 'low' | 'high' | 'block';
export type Row = { t: number; on: [Thing3, Thing3, Thing3] };
export type Coin = { t: number; lane: Lane; up: number };
/** One question, in seconds after it began: the run with things on it, when the question is asked, and when the runner
 * is at the gates. v: how many metres it runs in a second. */
export type Leg = { v: number; rows: Row[]; coins: Coin[]; ask: number; gate: number };

export const paceOf = (s: MiniSettings): 0 | 1 | 2 => (s.pace === 0 || s.pace === 2 ? s.pace : 1);
export const blocksOf = (s: MiniSettings): 0 | 1 | 2 => (s.blocks === 0 || s.blocks === 2 ? s.blocks : 1);

// The answers -------------------------------------------------------------------------------------

/** What a line of the game says: its right answer, the wrong ones given with it, and the question. */
export function questionOf(it: MiniItem): { right: string; wrong: string[]; ask: string } {
  const [right, ...wrong] = it.w.split('|').map((x) => x.trim()).filter(Boolean);
  return { right: right ?? '', wrong: wrong.filter((w) => w !== right).slice(0, TRACKS - 1), ask: it.c.trim() || (picturedClue(it) ? '' : right ?? '') };
}
/** The lines that are asked in this play, always in the same order. */
export function linesIn(game: MiniGame, seed: string | null): MiniItem[] {
  const all = playable(game.items, 'track'), n = game.settings.rounds ?? 0, only = /:o([\d.]+)$/.exec(seed ?? '')?.[1].split('.').map(Number).filter((i) => all[i]);
  // Only those that were missed are played again.
  if (only?.length) return only.map((i) => all[i]);
  if (!n || n >= all.length) return all;
  const pick = seed === null ? all.map((_, i) => i) : mix(all.map((_, i) => i), seed + ':which');
  return pick.slice(0, n).sort((a, b) => a - b).map((i) => all[i]);
}
const same = (a: string, b: string) => a.normalize('NFC').toLocaleLowerCase('en') === b.normalize('NFC').toLocaleLowerCase('en');
/** What stands over each track. null: that track is closed, because there are only two answers. */
export function gatesOf(game: MiniGame, it: MiniItem, key: string): ({ w: string; p?: string } | null)[] {
  const { right, wrong, ask } = questionOf(it), out: { w: string; p?: string }[] = [{ w: right, p: it.p?.[0] }, ...wrong.map((w) => ({ w }))];
  if (!wrong.length) for (const o of mix(playable(game.items, 'track'), key + ':others')) {
    if (out.length >= TRACKS) break;
    const q = questionOf(o); if (!out.some((x) => same(x.w, q.right)) && !(o.c.trim() && same(q.ask, ask))) out.push({ w: q.right, p: o.p?.[0] });
  }
  // Pictures only when each answer has one: a picture between words would stand out.
  const shown = out.every((x) => x.p) ? out : out.map((x) => ({ w: x.w }));
  return mix<{ w: string; p?: string } | null>([...shown, ...Array<null>(TRACKS - shown.length).fill(null)], key + ':tracks');
}
/** Each time a question is asked it is another run, with its answers on other tracks. */
export const keyOf = (seed: string, i: number, from: number) => `${seed}:${i}:${Math.round(from * 10)}`;

// The run ------------------------------------------------------------------------------------------

/** Right answers one after another before this question. */
export function streakTo(play: MiniPlay, i: number): number {
  const done = Object.entries(play.a).filter(([k, m]) => Number(k) !== i && m.t !== undefined && !m.c).sort((a, b) => b[1].t! - a[1].t!);
  const at = done.findIndex(([, m]) => !m.r); return at < 0 ? done.length : at;
}
const SPEED = [8.5, 11.5, 14.5], READ = [6, 4.2, 3], LETTER = [0.075, 0.05, 0.035], APART = [2.1, 1.75, 1.45], MANY = [0, 2, 4];
export function legOf(game: MiniGame, play: MiniPlay, it: MiniItem, i: number, from: number): Leg {
  const s = game.settings, pace = paceOf(s), key = keyOf(seedOf(play), i, from), streak = Math.min(8, streakTo(play, i)), much = blocksOf(s);
  const { ask: q } = questionOf(it), letters = q.length + gatesOf(game, it, key).reduce((n, g) => n + (g?.w.length ?? 0), 0);
  const lead = from ? 1.7 : 3.2, apart = APART[pace], rows: Row[] = [], coins: Coin[] = [];
  let free: Lane = 1;
  for (let r = 0; r < MANY[much]; r++) {
    const c = (what: string) => chance(`${key}:${r}:${what}`), t = lead + r * apart, on: Row['on'] = ['', '', ''], was: Lane = free;
    const kind = (n: number): Thing3 => (n < 0.36 ? 'low' : n < 0.68 ? 'high' : 'block');
    // One track is always safe: free, or with something to jump or slide past.
    free = Math.floor(c('free') * 3) as Lane;
    const all = much === 2 && r > 0 && c('all') < 0.4, two = much === 2 || c('two') < 0.5;
    [0, 1, 2].filter((l) => l !== free).forEach((l, k) => { if (k === 0 || two) on[l] = kind(c('k' + l)); });
    if (all) on[free] = c('safe') < 0.5 ? 'low' : 'high';
    // Something to go round stands where the runner would otherwise just run straight on.
    if (was !== free && !on[was]) on[was] = kind(c('was'));
    rows.push({ t, on });
    const hop = on[free] === 'low';
    if (on[free] !== 'high') for (let k = 0; k < 5; k++) { const d = (k - 2) * 0.15; coins.push({ t: t + d, lane: free, up: hop ? 1.75 - Math.abs(k - 2) * 0.28 : 0.75 }); }
    else for (let k = 0; k < 4; k++) coins.push({ t: t + 0.4 + k * 0.14, lane: free, up: 0.75 });
  }
  if (!rows.length) for (let k = 0; k < 6; k++) coins.push({ t: lead + k * 0.16, lane: Math.floor(chance(key + ':coins') * 3) as Lane, up: 0.75 });
  const ask = lead + (rows.length ? (rows.length - 1) * apart + 0.75 : 1), read = (READ[pace] + letters * LETTER[pace]) / (1 + streak * 0.025);
  return { v: SPEED[pace] * (1 + streak * 0.03), rows, coins, ask, gate: ask + Math.max(3, read) };
}

// The runner --------------------------------------------------------------------------------------

/** The last thing somebody steered. x: which track it was on then (between two, a fraction). l: the track it goes to.
 * j, s: when it jumped or slid, in game seconds. */
export type Steer3 = { x: number; l: Lane; j?: number; s?: number };
export const SIDE = 0.2, JUMP = 0.78, SLIDE = 0.75, HIGH = 1.75;
export const isSteer3 = (v: unknown): v is Steer3 => { const s = v as Steer3; return !!s && typeof s.x === 'number' && (s.l === 0 || s.l === 1 || s.l === 2); };
export type Pose = { x: number; y: number; low: number; lane: Lane; jump: number | null; slide: number | null };
/** Where the runner is at game second `t`, after the last thing steered at `at`. */
export function poseAt(v: Steer3 | null, at: number, t: number): Pose {
  if (!v) return { x: 1, y: 0, low: 0, lane: 1, jump: null, slide: null };
  const far = Math.abs(v.l - v.x), k = far ? Math.min(1, Math.max(0, t - at) / (SIDE * Math.max(0.6, far))) : 1, x = v.x + (v.l - v.x) * (k * k * (3 - 2 * k));
  const j = v.j !== undefined && t >= v.j && t < v.j + JUMP ? (t - v.j) / JUMP : null, s = v.s !== undefined && t >= v.s && t < v.s + SLIDE ? (t - v.s) / SLIDE : null;
  return { x, y: j === null ? 0 : HIGH * 4 * j * (1 - j), low: s === null ? 0 : Math.min(1, s / 0.16, (1 - s) / 0.2), lane: Math.max(0, Math.min(2, Math.round(x))) as Lane, jump: j, slide: s };
}
/** It goes another way. null: that changes nothing. */
export function steer3(v: Steer3 | null, at: number, t: number, to: 'left' | 'right' | 'up' | 'down' | Lane): Steer3 | null {
  const p = poseAt(v, at, t), was: Steer3 = v ?? { x: 1, l: 1 }, keep = { ...(p.jump !== null ? { j: was.j } : {}), ...(p.slide !== null ? { s: was.s } : {}) }, x = Math.round(p.x * 1000) / 1000, now = Math.round(t * 1000) / 1000;
  if (to === 'up') return p.jump !== null ? null : { x, l: was.l, j: now };
  // Down in the air: it comes down sooner, and slides.
  if (to === 'down') return p.slide !== null ? null : { x, l: was.l, s: now };
  const l = (typeof to === 'number' ? to : Math.max(0, Math.min(2, was.l + (to === 'left' ? -1 : 1)))) as Lane;
  return l === was.l ? null : { x, l, ...keep };
}
/** Whether it runs into this. */
export const hitsIt = (what: Thing3, p: Pose) => (what === 'block' || (what === 'low' && p.y < 0.62) || (what === 'high' && (p.low < 0.55 || p.y > 0.3)));
export const takes = (c: Coin, p: Pose) => c.lane === p.lane && Math.abs(p.y + 0.75 - c.up) < 0.85;

/** Where the computer flies when the learner plays against it (rival.ts): beside the way, clear of the trees and under the answers. lead: how
 *  many points it has more. tall: on a phone held upright, where the answers hang higher, it is further off so that it stays in the picture.
 *  camX: how far the picture has moved to the side with the runner. */
export const besideAt = (lead: number, tall = false) => (tall ? -5.6 : -2.9) - Math.max(-1.2, Math.min(1.7, lead * 0.028));
export const besideX = (camX: number) => 3.6 + Math.max(-0.4, Math.min(0, camX * 0.3));
export const BESIDE_SIZE = 0.78;
