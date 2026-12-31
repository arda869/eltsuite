import { shownSet, votesOf, type Thing } from '../classicRules';
import { playable } from '../model';
import { baseOf, markOf, seedOf } from '../rules';
import { cellsOf } from '../playPlan';
import type { World } from '../world';
import { bloom, grass, house } from './parts';
import { C, ease, picsOf, scatter, settle, shake, tilt, type Cutter, type Sheet } from './sheet';

// Odd one out, simple: the words hang on a washing line, on clothes that are all alike, so nothing but the words tells them apart. The
// one that doesn't belong comes off its line. What is shown and who chose what is as in the other looks (three/odd.ts).

type State = 'idle' | 'wrong' | 'odd' | 'rest';
type Dye = [string, string];
const DYES: Dye[] = [[C.red, C.rust], [C.teal, C.pine], [C.purple, C.plum], [C.yellow, C.gold], [C.wood, C.deep], [C.peach, C.hot]];
export function odd(s: Sheet): World {
  const { api } = s, { calm } = api, all = playable(api.game.items ?? [], 'odd'), pics = picsOf(api);
  let things: Thing[] = [], state: { how: State; q: number }[] = [], i = -1, words = '', seen = '', fresh = true, found = false, ended = false, won = false, party = 9;
  /** Shirts as large as their places (playPlan.ts), the words nearly as wide. */
  const cells = (n: number) => cellsOf(n, api.zones()).map((b) => ({ x: b.x * s.w, y: b.y * s.h, w: b.w * s.w, h: b.h * s.h }));
  const shirt = (w: number, h: number) => (c: Cutter, [a, b]: Dye) => { const k = w / 2, d = `M${-k * 0.3} 0H${k * 0.3}Q${k * 0.72} 4 ${k} ${h * 0.34}L${k * 0.9} ${h * 0.56}H${k * 0.84}V${h}H${-k * 0.84}V${h * 0.56}H${-k * 0.9}L${-k} ${h * 0.34}Q${-k * 0.72} 4 ${-k * 0.3} 0Z`; c.cut(d, a, 2).inside(d, () => c.rect(-k, h - 16, w, 16, b, 0, 0)).cut(`M${-k * 0.2} 0Q0 ${h * 0.13} ${k * 0.2} 0Z`, b, 0); };
  const show = () => {
    const c = api.now(); if (!c || !all[baseOf(c.i)]) return false; const k = markOf(c.play, c.i), set = shownSet(all[baseOf(c.i)], c.i, seedOf(c.play)), list = JSON.stringify([c.i, set, api.zones().tray]);
    if (list !== words) { words = list; i = c.i; things = set; state = set.map(() => ({ how: 'idle', q: 9 })); }
    found = !!k.p || !!k.r; ended = c.ended; if (k.r && !won) party = fresh ? 9 : 0; won = !!k.r;
    set.forEach((t, x) => { const is = found ? (k.q !== undefined ? k.q === x : t.odd) : ended && t.odd, next: State = is ? 'odd' : found || ended ? (k.w?.includes(t.w) ? 'wrong' : 'rest') : k.w?.includes(t.w) ? 'wrong' : 'idle'; if (next !== state[x].how) state[x] = { how: next, q: fresh ? 9 : 0 }; });
    const votes = c.people.length > 1 && !found && !ended ? votesOf(k, c.people) : [], open = !found && !ended, sig = JSON.stringify([open, votes, words, state.map((q) => q.how)]);
    if (sig !== seen) { seen = sig; const own = cells(set.length); api.hits(!open ? [] : set.flatMap((t, x) => (state[x].how === 'wrong' ? [] : [{ id: 't' + x, label: t.w, x: own[x].x / s.w, y: own[x].y / s.h, w: own[x].w / s.w, h: own[x].h / s.h, key: String(x + 1), votes: votes.filter((y) => y.c === 't:' + x).map((y) => y.name) }]))); }
    return true;
  };
  const sag = (x: number, y: number) => y - 6 + 9 * (1 - ((x - 500) / 620) ** 2);
  const yard = (c: Cutter) => {
    const { l, t, r, b } = c.all; c.fill(C.sky).sun(r > 1080 ? 1090 : 930, r > 1080 ? 60 : 40, 56); for (let k = 0; k < 6; k++) c.cloud(l + (k + 0.4) * ((r - l) / 6), 20 + (k % 3) * 130 - (k % 2) * 60, 0.62 + (k % 3) * 0.14); for (let y = -120; y > t; y -= 130) c.cloud(500 + tilt(y, 380), y, 0.8);
    c.land(C.dusk, (x) => 430 + Math.sin(x / 170) * 40).land(C.hill, (x) => 505 + Math.sin(x / 210 + 2) * 30);
    for (let k = 0, x = l + 30; x < r; k++, x += 120 + scatter(k) * 70) { const y = 560; if (k % 3 === 1) house(c, x, y, 104, 120 + scatter(k) * 40, [[C.card, C.dune], [C.lilac, C.purple], [C.yellow, C.gold]][k % 3 === 1 ? Math.floor(k / 3) % 3 : 0] as Dye, k); else c.tree(x, y, 0.8 + scatter(k) * 0.4, k % 2 ? [C.wood, C.deep] : ['#a8c66c', '#86a84f']); }
    // The fence, and the grass before it.
    for (let x = Math.floor(l / 40) * 40; x < r + 40; x += 40) c.poly([[x - 14, 650], [x - 14, 556], [x, 540], [x + 14, 556], [x + 14, 650]], C.cream, 1); c.rect(l - 10, 576, r - l + 20, 11, C.off, 0, 1).rect(l - 10, 620, r - l + 20, 11, C.off, 0, 1);
    c.land(C.leaf, (x) => 640 + Math.sin(x / 120) * 6).land(C.wood, (x) => 712 + Math.sin(x / 90 + 2) * 7); if (b > 860) c.land(C.deep, (x) => 850 + Math.sin(x / 110) * 9);
    for (let k = 0; k < 18; k++) { const x = l + scatter(k + 9) * (r - l), y = 690 + scatter(k * 3) * Math.max(40, b - 720); if (k % 2) bloom(c, x, y, 0.9 + (y - 690) / 700, [C.red, C.yellow, C.cream, C.lilac][k % 4]); else grass(c, x, y, 0.8, C.deep); }
    // Two posts with an arm each, and the lines between them.
    const own = cells(things.length), lines = [...new Set(own.map((q) => Math.round(q.y - q.h / 2)))]; for (const y of lines) c.strip((g) => { g.moveTo(l > -60 ? l - 10 : -56, sag(-56, y)); for (let x = -56; x <= 1056; x += 20) g.lineTo(x, sag(x, y)); }, C.cream, 5, 1);
  };
  const peg = () => s.piece('peg', [-8, -18, 8, 24], (c) => c.rect(-6, -16, 12, 38, C.dune, 3, 1).rect(-1.4, 0, 2.8, 22, C.clay, 0, 0));
  return {
    load: () => { show(); fresh = false; },
    change: (m, before) => { show(); if (m.r && !before.r) { api.sound('word'); api.say('Yes, that is the odd one out.'); } else if (m.x && !before.x) api.sound('lost'); else if (m.p && !before.p) api.sound('coin'); else if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong'); else if (m.v !== before.v) api.sound('tap'); },
    press: (id) => api.reply('t:' + id.slice(1)),
    tick: (dt, g) => {
      if (!show() && !things.length) return; party += dt; state.forEach((q) => { q.q += dt; }); s.scene('yard' + JSON.stringify(cells(things.length).map((q) => Math.round(q.y))), yard);
      const own = cells(things.length), row = api.zones().tray.h < 0.32;
      const dye = DYES[i % DYES.length], w = own[0].w, h = own[0].h, lh = row ? h * 0.74 : h * 0.62, lw = w * (row ? 0.94 : 0.9), most = Math.min(96, ...things.map((t) => s.fit(t.w, lw - Math.min(26, lw * 0.09) * 2, lh * 0.82, { most: 96, lines: 3 }).size)); things.forEach((t, x) => {
          const p = own[x], { how, q } = state[x], wind = calm ? 0 : Math.sin(g * 1.5 + x * 1.3) * 0.008, off = how === 'odd' ? settle(q / (calm ? 0.2 : 0.7)) : 0, drop = how === 'wrong' ? ease(q / 0.35) : 0;
          s.at(p.x + shake(q, calm) * (how === 'wrong' ? 10 : 0), p.y - h / 2 - (off >= 1 && !calm ? Math.abs(Math.sin(g * 5)) * 7 : 0), () => { s.put(s.piece(`shirt${Math.round(w)}:${Math.round(h)}:${dye[0]}`, [-w / 2 - 4, -4, w / 2 + 4, h + 8], (c) => shirt(w, h * 0.97)(c, dye)), 0, 0, { alpha: how === 'rest' ? 0.75 : 1 }); s.put(s.label(t.w, lw, lh, { most, sh: 1, lines: 3, how: how === 'wrong' ? 'wrong' : how === 'odd' && (found || ended) ? 'right' : 'plain', pic: pics(t.p) }), 0, row ? h * 0.52 : h * 0.55); }, { size: 1 + (calm ? 0 : off * Math.max(0, 1 - q) * 0.05), turn: wind + drop * 0.03 });
          for (const d of [-1, 1]) s.put(peg(), p.x + d * w * 0.12, p.y - h / 2 + (h < 90 ? -4 : 2), { size: Math.min(1, h / 130), turn: tilt(x * 2 + d, 0.05) });
        });
      if (won) s.bits(500, 300, party, { n: 36, r: 420 });
    },
  };
}
