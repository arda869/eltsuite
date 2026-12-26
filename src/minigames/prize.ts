import { choicesFor, mix, wordsOf, type MiniMark } from './rules';
import type { World, WorldApi } from './world';
import { playable } from './model';

// Top prize and Double or nothing: a question and four answers. What is right and what was tried, for every look.
export const PRIZES = [100, 200, 500, 1000, 2000, 5000, 10000, 50000, 250000, 1000000], SAFE = [3, 6];
export const short = (n: number) => (n >= 1e6 ? n / 1e6 + 'M' : n >= 1e4 ? n / 1e3 + 'K' : n.toLocaleString('en-GB'));
export const full = (n: number) => n.toLocaleString('en-GB');
/** Where the four answers are. The question stands right above them, on the same card, and the scene keeps to the part above that. */
export const SPOT = (i: number) => ({ x: i % 2 ? 0.739 : 0.261, y: i > 1 ? 0.907 : 0.766 }), CARD = 0.475, SCENE = { left: 0.05, right: 0.95, top: 0.085, bottom: 0.47 };
export type Quiz = { at: number; options: string[]; tried: string[]; answer: string; over: boolean; won: number; ready: boolean };
export function quiz(api: WorldApi): { q: Quiz; world: Pick<World, 'load' | 'change' | 'press'> } {
  const items = playable(api.game.items, api.game.game), words = wordsOf(api.game), start = (window as { __at?: number }).__at ?? 0;
  const q: Quiz = { at: 0, options: [], tried: [], answer: '', over: false, won: 9, ready: false };
  const hits = () => api.hits(q.over ? [] : q.options.flatMap((o, i) => (q.tried.includes(o) ? [] : [{ id: 'a' + i, label: o, ...SPOT(i), w: 0.455, h: 0.125, key: String(i + 1) }])));
  return { q, world: {
    load: (i, _from, m) => {
      const line = words[i].w.split('|').map((s) => s.trim()).filter(Boolean), all = line.length > 1 ? line : [line[0], ...choicesFor(api.game, i, 6, api.seed).filter((w) => w !== line[0]).slice(0, 3)];
      q.at = start + i; q.answer = line[0]; q.options = mix(all.slice(0, 4), `${api.seed}:${i}:${items.length}`); q.tried = m.w ?? []; q.over = !!(m.r || m.x); q.won = 9; q.ready = true; hits();
    },
    change: (m: MiniMark, before: MiniMark) => {
      q.tried = m.w ?? []; if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong');
      if (m.r && !before.r) { q.over = true; q.won = 0; api.sound('word'); } else if (m.x && !before.x) { q.over = true; api.sound('lost'); } hits();
    },
    press: (id) => { const o = q.options[Number(id.slice(1))]; if (!o || q.over) return; if (o === q.answer) api.right(); else api.wrong(o); },
  } };
}
