import { shownSet, votesOf, type Thing } from '../classicRules';
import { playable } from '../model';
import { markOf, rushEnds, seedOf } from '../rules';
import type { World } from '../world';
import { bloom, clockAt, grass, house } from './parts';
import { C, clamp, ease, picsOf, scatter, settle, shake, tilt, type Cutter, type Sheet } from './sheet';

// Odd one out, simple: the words hang on a washing line, on clothes that are all alike, so nothing but the words tells them apart. The
// one that doesn't belong comes off its line. What is shown and who chose what is as in the other looks (three/odd.ts).

type State = 'idle' | 'wrong' | 'odd' | 'rest';
type Dye = [string, string];
const DYES: Dye[] = [[C.red, C.rust], [C.teal, C.pine], [C.purple, C.plum], [C.yellow, C.gold], [C.wood, C.deep], [C.peach, C.hot]];
/** Each hangs from the line, whose height is 0, and is 250 wide. Its word is about 96 down. */
const CLOTHES: ((c: Cutter, dye: Dye) => void)[] = [
  (c, [a, b]) => { const d = 'M-52 0H52Q84 4 125 58L88 96 74 82V196Q0 208-74 196V82L-88 96-125 58Q-84 4-52 0Z'; c.cut(d, a, 2).inside(d, () => c.poly([[-140, 40], [-88, 100], [-74, 84], [-74, 60], [-100, 20]], b, 0).poly([[140, 40], [88, 100], [74, 84], [74, 60], [100, 20]], b, 0).rect(-90, 182, 180, 12, b, 0, 0)).cut('M-30 0Q0 30 30 0Z', b, 0); },
  (c, [a, b]) => { const d = 'M-52 0H52Q92 8 102 60L125 182H86L74 92V200H-74V92L-86 182H-125L-102 60Q-92 8-52 0Z'; c.cut(d, a, 2).inside(d, () => { for (const x of [-1, 1]) c.poly([[x * 128, 160], [x * 128, 190], [x * 80, 190], [x * 82, 160]], b, 0); c.rect(-90, 184, 180, 20, b, 0, 0); }).cut('M-32 0Q0 24 32 0L22-2Q0 14-22-2Z', b, 0); },
  (c, [a, b]) => { const d = 'M-108 0H108V192Q90 204 72 192T36 192 0 192-36 192-72 192-108 192Z'; c.cut(d, a, 2).inside(d, () => { for (const y of [22, 160]) c.rect(-120, y, 240, 14, b, 0, 0); }); },
];
export function odd(s: Sheet): World {
  const { api } = s, { calm } = api, all = playable(api.game.items ?? [], 'odd'), pics = picsOf(api);
  let things: Thing[] = [], state: { how: State; q: number }[] = [], i = -1, words = '', seen = '', fresh = true, found = false, ended = false, won = false, left: number | null = null, party = 9;
  const RANGE = { w: 262, h: 214 };
  /** Two lines: the longer one on top. Where each piece hangs, and how large. */
  const lay = (n: number) => { const a = Math.ceil(n / 2), row = (k: number, y: number) => Array.from({ length: k }, (_, x) => ({ x: 500 + (x - (k - 1) / 2) * (k > 2 ? 306 : 344), y })); return [...row(a, 76), ...row(n - a, 418)].map((p) => ({ ...p, size: n > 4 ? 1.12 : 1.24, y: p.y - (n > 4 ? 0 : 14) })); };
  const show = () => {
    const c = api.now(); if (!c || !all[c.i]) return false; const k = markOf(c.play, c.i), set = shownSet(all[c.i], c.i, seedOf(c.play)), list = JSON.stringify([c.i, set]);
    if (list !== words) { words = list; i = c.i; things = set; state = set.map(() => ({ how: 'idle', q: 9 })); }
    found = !!k.p || !!k.r; ended = c.ended; if (k.r && !won) party = fresh ? 9 : 0; won = !!k.r;
    set.forEach((t, x) => { const is = found ? (k.q !== undefined ? k.q === x : t.odd) : ended && t.odd, next: State = is ? 'odd' : found || ended ? (k.w?.includes(t.w) ? 'wrong' : 'rest') : k.w?.includes(t.w) ? 'wrong' : 'idle'; if (next !== state[x].how) state[x] = { how: next, q: fresh ? 9 : 0 }; });
    const ends = ended ? null : rushEnds(c.game, c.play, c.i); left = ends === null ? null : clamp(1 - (c.g - c.from) / ends, 0, 1);
    const votes = c.people.length > 1 && !found && !ended ? votesOf(k, c.people) : [], open = !found && !ended, sig = JSON.stringify([open, votes, words, state.map((q) => q.how)]);
    if (sig !== seen) { seen = sig; const at = lay(set.length); api.hits(!open ? [] : set.flatMap((t, x) => (state[x].how === 'wrong' ? [] : [{ id: 't' + x, label: t.w, x: at[x].x / 1000, y: (at[x].y + 98 * at[x].size) / 750, w: (RANGE.w * at[x].size) / 1000, h: (RANGE.h * at[x].size) / 750, key: String(x + 1), votes: votes.filter((y) => y.c === 't:' + x).map((y) => y.name) }]))); }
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
    for (const y of [76, 418]) c.strip((g) => { g.moveTo(l > -60 ? l - 10 : -56, sag(-56, y)); for (let x = -56; x <= 1056; x += 20) g.lineTo(x, sag(x, y)); }, C.cream, 5, 1);
    for (const d of [-1, 1]) { const x = 500 + d * (r - l > 1120 ? 556 : Math.min(556, (r - l) / 2 - 6)); c.rect(x - 9, 40, 18, 660, C.brick, 5, 2).rect(x - 38, 66, 76, 14, C.brick, 5, 1).rect(x - 38, 408, 76, 14, C.brick, 5, 1); }
  };
  const basket = () => s.piece('basket', [-96, -70, 96, 60], (c) => { c.disc(-34, -34, 34, C.teal, 1).disc(20, -42, 38, C.peach, 1).disc(54, -26, 28, C.yellow, 1).cut('M-86-24H86L68 52Q0 62-68 52Z', C.kraft, 2); c.inside('M-86-24H86L68 52Q0 62-68 52Z', () => { for (let k = -5; k < 6; k++) c.strip(`M${k * 22 - 10} -30L${k * 22 + 10} 60M${k * 22 + 10} -30L${k * 22 - 10} 60`, C.clay, 3, 0); }); c.rect(-92, -32, 184, 18, C.clay, 8, 1); });
  const peg = () => s.piece('peg', [-8, -18, 8, 24], (c) => c.rect(-6, -16, 12, 38, C.dune, 3, 1).rect(-1.4, 0, 2.8, 22, C.clay, 0, 0));
  return {
    load: () => { show(); fresh = false; },
    change: (m, before) => { show(); if (m.r && !before.r) { api.sound('word'); api.say('Yes, that is the odd one out.'); } else if (m.x && !before.x) api.sound('lost'); else if (m.p && !before.p) api.sound('coin'); else if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong'); else if (m.v !== before.v) api.sound('tap'); },
    press: (id) => api.reply('t:' + id.slice(1)),
    tick: (dt, g) => {
      /* When the game is over there is nothing new to show, but a turned phone still wants the picture. */ if (!show() && !things.length) return; party += dt; state.forEach((q) => { q.q += dt; }); s.scene('yard', yard);
      const glad = won && !calm ? Math.abs(Math.sin(g * 6)) * 14 : 0; s.put(s.face(api.me, 44), 58, 668 - glad, { turn: calm ? 0 : Math.sin(g * 1.4) * 0.03 }); s.put(basket(), 82, 716, { size: 0.72 });
      const at = lay(things.length), dye = DYES[i % DYES.length], wear = i % CLOTHES.length, most = Math.min(46, ...things.map((t) => s.fit(t.w, 214 - 38, 92 * 0.82, { most: 46, lines: 2 }).size));
      // The one that doesn't belong goes away from those beside it, and they close up along the line.
      const gone = state.findIndex((o) => o.how === 'odd'), close = (x: number) => { const mates = at.map((_, k) => k).filter((k) => at[k].y === at[x].y && k !== gone), mid = mates.reduce((t, k) => t + at[k].x, 0) / (mates.length || 1); return gone < 0 || mates.some((k, n) => n && k - mates[n - 1] > 1) ? 0 : x === gone ? (mates.length ? Math.sign(at[x].x - mid) * 26 : 0) : (mid - at[x].x) * (things.length > 4 ? 0.05 : 0.1); };
      things.map((t, x) => ({ t, x })).sort((a, b) => Number(state[a.x].how === 'odd') - Number(state[b.x].how === 'odd')).forEach(({ t, x }) => {
        const p = at[x], { how, q } = state[x], wind = calm ? 0 : Math.sin(g * 1.5 + x * 1.3) * 0.018, off = how === 'odd' ? settle(q / (calm ? 0.2 : 0.7)) : 0, drop = how === 'wrong' ? ease(q / 0.35) : 0, y = sag(p.x, p.y);
        const cloth = s.piece(`cloth${wear}:${dye[0]}`, [-128, -4, 128, 210], (c) => CLOTHES[wear](c, dye)), label = s.label(t.w, 214, 92, { most, sh: 1, lines: 2, how: how === 'wrong' ? 'wrong' : how === 'odd' && (found || ended) ? 'right' : 'plain', pic: pics(t.p) });
        // It comes off the line and stands out before the others: they all stay in sight, because the reason is in how it differs from them.
        s.at(p.x + close(x) * (how === 'odd' ? off : ease(((gone < 0 ? 0 : state[gone].q) - 0.25) / (calm ? 0.2 : 0.5))) + shake(q, calm) * (how === 'wrong' ? 10 : 0), y + off * 18 - (off >= 1 && !calm ? Math.abs(Math.sin(g * 5)) * 9 : 0), () => { s.put(cloth, 0, 0); s.put(label, 0, 100); }, { size: p.size * (how === 'rest' ? 1 - 0.07 * ease(q / 0.4) : 1 + off * 0.1), turn: how === 'odd' ? -0.03 * off : wind + drop * 0.085 });
        if (how !== 'odd') for (const d of [-1, 1]) if (!(how === 'wrong' && d > 0)) s.put(peg(), p.x + close(x) * ease(((gone < 0 ? 0 : state[gone].q) - 0.25) / (calm ? 0.2 : 0.5)) + d * 42 * p.size, y - 2, { size: p.size * 0.9, turn: tilt(x * 2 + d, 0.05) });
      });
      if (left !== null || ((found || ended) && api.game.settings.rush)) if (left !== null) clockAt(s, 936, 686, 46, left, false, g);
      if (won) s.bits(500, 300, party, { n: 36, r: 420 });
    },
  };
}
