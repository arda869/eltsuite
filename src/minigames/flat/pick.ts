import { kindOf } from '../kinds';
import { FIELD, pickField, pickPace, PICKS, type PickField, type Place, within } from '../more';
import { baseOf, choicesFor, orderOf, wordsOf, type MiniMark } from '../rules';
import type { Zones } from '../playPlan';
import type { Hit, World } from '../world';
import { clamp, type How, type Piece, type Sheet } from './sheet';

// Balloon pop and Fruit catch, simple: words move past on strips of paper, and the one that fits is picked. Where they are at each
// moment is worked out in more.ts, the same as in the other looks (three/pick.ts); balloon.ts and fruit.ts draw them.

/** One unit of more.ts's field, on the sheet. */
export const U = 1000 / FIELD.w;
export const onSheet = (p: Pick<Place, 'x' | 'y'>): [number, number] => [500 + p.x * U, 375 - p.y * U];
/** How large the strips of paper with the words are, on the sheet. */
export const cardOf = (f: PickField) => ({ w: (f.sign.w - 0.12) * U, h: (f.sign.h - 0.12) * U });
/** How much of something shows with its word this high: it fades just before the clue, and there it can't be pressed. */
export const inView = (y: number, f: PickField) => clamp((y - 375 + f.top * U - 34) / 56, 0, 1);
/** Where a card is as a hit; null unless all of its word is in the game's part of the picture. */
export function hitOn(p: Place, f: PickField, z: Zones): Pick<Hit, 'x' | 'y' | 'w' | 'h'> | null {
  const w = f.sign.w / FIELD.w, h = f.sign.h / FIELD.h, x = 0.5 + p.x / FIELD.w, y = 0.5 - p.y / FIELD.h;
  return inView(onSheet(p)[1], f) < 0.7 || y + h / 2 > z.field.y + z.field.h + h * 0.12 ? null : { x, w, ...within(y - h / 2, y + h / 2, z.field) };
}
/** Says the hits again only when they have moved enough to see. */
export function teller(say: (list: Hit[]) => void) { let told = ''; return (list: Hit[]) => { const k = JSON.stringify(list.map((o) => [o.id, o.label, ...[o.x, o.y, o.w, o.h].map((v) => Math.round(v * 500))])); if (k !== told) { told = k; say(list); } }; }

/** A word on its strip of paper: the four are written the same size. */
export type Word = (how: How) => Piece;
export type PickDress = {
  at: (t: number, i: number, calm: boolean, f: PickField) => Place | null; gone: (from: Place, q: number, i: number, wrong: boolean, f: PickField) => Place;
  /** One choice at its place, with its word. shown: 1 whole, 0 gone. */
  draw: (i: number, word: Word, p: Place, how: How, shown: number, f: PickField) => void;
  /** The right one, q seconds after the word was over; it stood at `from`. right: it was picked, not given away. */
  won: (i: number, word: Word, from: Place, q: number, right: boolean, f: PickField) => void;
  back?: (dt: number, now: number, state: { up: boolean; sad: number; f: PickField }) => void; fresh?: () => void; got: 'burst' | 'hop';
  /** A tap this near to a word is a tap on it: to each side, over it and under it. */
  near?: [number, number, number];
};
export function picking(s: Sheet, dress: PickDress): World {
  const { api } = s, words = wordsOf(api.game), kind = kindOf(api.game.game), tell = teller(api.hits);
  let index = -1, list: string[] = [], since = 0, pace = 1, last: (Place | null)[] = [], gone = new Map<string, number>(), end: { q: number; right: boolean } | null = null, sent = '', wait = 0, sad = 9;
  let f = pickField(api.zones());
  /** All four words as large as the longest of them can be. */
  const wordOf = (w: string): Word => { const { w: W, h } = cardOf(f), pad = Math.min(26, W * 0.09), most = Math.min(...list.map((x) => s.fit(x, W - pad * 2, h * 0.82, { most: 92, lines: 2 }).size)); return (how) => s.label(w, W, h, { how, most, lines: 2 }); };
  const answer = () => kind.answer(words[baseOf(index)]), over = (m: MiniMark) => { if (!end && (m.r || m.x)) end = { q: 0, right: !!m.r }; };
  const press = (i: number) => { const w = list[i]; if (!w || end || gone.has(w) || (sent === w && wait > 0)) return; sent = w; wait = 1.5; if (w === answer()) api.right(); else api.wrong(w); };
  return {
    load: (i, from, mark) => { sent = ''; index = i; since = from; end = null; sad = 9; list = choicesFor(api.game, i, PICKS, api.seed); { const c = api.now(), order = c ? orderOf(c.game, c.play) : words.map((_, k) => k); pace = pickPace(api.game.game, order.indexOf(baseOf(i)), order.length, list); } gone = new Map((mark.w ?? []).map((w) => [w, 99])); last = []; dress.fresh?.(); over(mark); },
    change: (mark, before) => {
      (mark.w ?? []).forEach((w) => { if (!gone.has(w) && list.includes(w)) gone.set(w, 0); });
      if ((mark.n ?? 0) > (before.n ?? 0)) { api.sound('wrong'); sad = 0; }
      if (mark.r && !before.r) api.sound(dress.got);
      over(mark);
    },
    // A second tap on the same one, before the first has come back, is the same answer.
    press: (id) => press(Number(id.replace('pick', ''))),
    tap: (x, y) => { const near = dress.near; if (!near) return; const i = list.findIndex((w, n) => { const p = last[n]; if (!p || gone.has(w)) return false; const [X, Y] = onSheet(p), up = y * s.h - Y; return Math.abs(x * s.w - X) < near[0] && up > -near[1] && up < near[2]; }); if (i >= 0) press(i); },
    tick: (dt, now) => {
      wait -= dt; sad += dt; if (end) end.q += dt;
      f = pickField(api.zones()); dress.back?.(dt, now, { up: !!end, sad, f }); if (index < 0) return;
      const hits: Hit[] = [];
      list.forEach((w, i) => {
        const here = last[i] ?? null, q = gone.get(w);
        if (end && w === answer()) return;
        if (q !== undefined) gone.set(w, q + dt);
        if (q !== undefined || end) {
          const t = q ?? end!.q; if (!here || t >= 1.2) return;
          // A wrong one says so for a moment before it goes.
          const hold = q !== undefined ? 0.35 : 0, k = Math.max(0, t - hold), how: How = q !== undefined ? 'wrong' : 'faint';
          if (api.calm) dress.draw(i, wordOf(w), here, how, Math.max(0, 1 - k * 2.5), f); else dress.draw(i, wordOf(w), dress.gone(here, k, i, q !== undefined, f), how, Math.max(0, 1 - k * 1.4), f); return;
        }
        const p = last[i] = dress.at(Math.max(0, now - since) * pace, i, api.calm, f); if (!p) return;
        dress.draw(i, wordOf(w), p, 'plain', 1, f); const at = hitOn(p, f, api.zones()); if (at) hits.push({ id: 'pick' + i, label: w, key: String(i + 1), ...at });
      });
      if (end) { const i = list.indexOf(answer()); if (i >= 0) dress.won(i, wordOf(list[i]), last[i] ?? { ...dress.at(0, i, true, f)!, y: 0 }, end.right ? end.q : Math.max(0, end.q - 0.6), end.right, f); }
      tell(end ? [] : hits);
    },
  };
}
