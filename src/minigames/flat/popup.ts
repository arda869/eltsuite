import { kindOf } from '../kinds';
import { popAt, popRise, popTimes, popWords } from '../more';
import { baseOf, choicesFor, mix, orderOf, wordsOf, type MiniMark } from '../rules';
import type { World } from '../world';
import { whole, type Zones } from '../playPlan';
import { boards, COAT, friend, FRIENDS } from './parts';
import { teller } from './pick';
import { C, clamp, ease, scatter, shake, type Cutter, type Sheet } from './sheet';

// Pop-ups, simple: a pop-up book. Friends come up from behind the paper hills a few at a time, each holding a word, and go down again.
// When they come and with which words is the same as in the other looks (three/popup.ts).

/** Where the open book and its friends are. Each place: its middle, and how large the friend with its word is. Three behind and two in front;
 * on a phone held upright two, one and two. */
function bookIn({ how, field: f }: Zones) {
  const tall = how === 'tall', n = tall ? 3 : 2, w = f.w * (tall ? 0.46 : 0.305), h = Math.min((f.h / n) * 0.96, w * (tall ? 1.02 : 1.12)), at = (k: number, r: number) => [f.x + f.w * k, f.y + (f.h * (r + 0.5)) / n, w, h];
  const holes = tall ? [at(0.255, 0), at(0.745, 0), at(0.5, 1), at(0.255, 2), at(0.745, 2)] : [at(0.18, 0), at(0.5, 0), at(0.82, 0), at(0.325, 1), at(0.675, 1)], rows = tall ? [[0, 1], [2], [3, 4]] : [[0, 1, 2], [3, 4]];
  return { holes, rows, page: { l: f.x * 1000 + 6, t: f.y * 750 + 6, r: (f.x + f.w) * 1000 - 6, b: (f.y + f.h) * 750 - 4 }, /** Where the paper starts that each row comes up behind. */ tops: rows.map((r) => (holes[r[0]][1] + h * 0.5) * 750 + 3) };
}
type Den = { word: string; up: number; shake: number; gone: boolean; joy: boolean; who: number; /** Which of its lot it is: they come up one after another. */ turn: number };
export function popup(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), kind = kindOf(api.game.game), tell = teller(api.hits); let at = bookIn(api.zones());
  const dens: Den[] = at.holes.map((_, i) => ({ word: '', up: 0, shake: 9, gone: true, joy: false, who: i, turn: 0 }));
  let index = 0, from = 0, wave = -1, answer = '', others: string[] = [], over = false, won = 9, tried: string[] = [], ready = false, long = { up: 4.5, wave: 5.75 };
  const hits = () => tell(over ? [] : dens.flatMap((d, i) => (d.gone || d.up <= 0.45 ? [] : [{ id: 'h' + (i + 1), label: d.word, x: at.holes[i][0], y: at.holes[i][1], w: at.holes[i][2], h: at.holes[i][3], key: String(i + 1) }])));
  /** Who comes up this time: the right word and two others, each in a place of its own. Words already tried stay away. */
  const send = () => {
    const seed = `${api.seed}:${index}:${wave}`, show = popWords(answer, others, tried, mix, seed), where = mix([0, 1, 2, 3, 4], seed + 'h');
    dens.forEach((d) => { d.gone = true; d.joy = false; });
    show.forEach((w, k) => { const d = dens[where[k]]; d.word = w; d.turn = k; d.gone = tried.includes(w); d.shake = 9; d.who = (where[k] + wave) % 6; });
  };
  /** The top of the paper that a row comes up behind. */
  const edge = (r: number) => (x: number) => at.tops[r] + Math.sin(x / [150, 120, 170][r] + r * 2.2) * 7;
  const where = () => Object.values(at.page).map(Math.round).join('|');
  const page = (g: CanvasRenderingContext2D) => g.roundRect(at.page.l, at.page.t, at.page.r - at.page.l, at.page.b - at.page.t, 14);
  const fold = (c: Cutter) => { c.g.globalCompositeOperation = 'source-atop'; c.g.globalAlpha = 0.07; c.rect((at.page.l + at.page.r) / 2, at.page.t - 60, 1520, at.page.b - at.page.t + 120, '#2b2118', 0, 0); c.g.globalAlpha = 1; c.g.globalCompositeOperation = 'source-over'; };
  const book = (c: Cutter) => {
    boards(c);
    c.rect(at.page.l - 16, at.page.t - 12, at.page.r - at.page.l + 32, at.page.b - at.page.t + 24, C.rust, 20, 3); for (const k of [8, 4]) c.rect(at.page.l - k, at.page.t - k / 2, at.page.r - at.page.l + k * 2, at.page.b - at.page.t + k, k === 8 ? '#eadfc8' : C.cream, 14, 1);
    c.cut(page, C.sky, 0).inside(page, () => { c.land(C.moss, (x) => at.tops[0] - 82 + Math.sin(x / 130 + 1) * 24, 1); for (let i = 0; i < 7; i++) c.pine(40 + i * 152, at.tops[0] - 56 + Math.sin(i * 1.17 + 1) * 20, 0.66 + scatter(i) * 0.2, [C.hill, C.wood]); fold(c); });
  };
  const hill = (r: number) => s.piece(`hill${r}:${where()}`, [at.page.l, at.tops[r] - 30, at.page.r, at.page.b], (c) => {
    c.inside(page, () => { c.land([C.hill, C.wood, C.leaf][r], edge(r)); fold(c); });
  });
  return {
    resize: () => { at = bookIn(api.zones()); hits(); },
    load: (i, start, mark) => {
      ready = true; index = i; from = start; wave = -1; over = !!(mark.r || mark.x); won = 9; tried = mark.w ?? []; answer = kind.answer(words[baseOf(i)]); others = choicesFor(api.game, i, 8, api.seed).filter((w) => w !== answer);
      { const c = api.now(), order = c ? orderOf(c.game, c.play) : words.map((_, k) => k); long = popTimes(order.indexOf(baseOf(i)), order.length, [answer, ...[...others].sort((a, b) => b.length - a.length).slice(0, 2)]); }
      dens.forEach((d) => { d.gone = true; d.joy = false; }); if (over) { dens[2].word = answer; dens[2].gone = false; dens[2].joy = !!mark.r; } hits();
    },
    change: (mark: MiniMark, before: MiniMark) => {
      tried = mark.w ?? [];
      if ((mark.n ?? 0) > (before.n ?? 0)) { const said = tried[tried.length - 1], d = dens.find((x) => !x.gone && x.word === said); api.sound('wrong'); api.say(`Not ${said}.`); if (d) { d.shake = 0; d.gone = true; } }
      if (mark.r && !before.r) { over = true; won = 0; api.sound('word'); let d = dens.find((x) => !x.gone && x.word === answer); if (!d) { d = dens[2]; d.word = answer; } d.gone = false; d.joy = true; }
      else if (mark.x && !before.x) { over = true; api.sound('lost'); dens.forEach((x) => { x.gone = true; }); dens[2].word = answer; dens[2].gone = false; }
      hits();
    },
    press: (id) => { const d = dens[Number(id.slice(1)) - 1]; if (!d || d.gone || over) return; if (d.word === answer) api.right(); else api.wrong(d.word); },
    tick: (dt, now) => {
      if (!ready) return; won += dt; if (over && won > 1.1 && won < 8 && dens.some((d) => d.joy)) dens.forEach((d) => { if (!d.joy) d.gone = true; }); const t = Math.max(0, now - from - 0.35), n = Math.floor(t / long.wave), into = t - n * long.wave;
      if (!over && now - from > 0.35 && n !== wave) { wave = n; send(); }
      s.scene('book:' + where(), book); s.g.save(); s.g.beginPath(); page(s.g); s.g.clip();
      // All that are up together are written as large as each other.
      const [, , W, H] = at.holes[0], w0 = W * 1000 - 8, most = Math.min(56, ...dens.filter((d) => d.word && (d.up > 0.01 || !d.gone)).map((d) => s.fit(whole(d.word), w0 - Math.min(26, w0 * 0.09) * 2, H * 750 * 0.46 * 0.82, { most: 56, lines: 3 }).size));
      at.rows.forEach((row, r) => {
        for (const i of row) {
          const d = dens[i], [x, y, w, h] = at.holes[i].map((v, k) => v * (k % 2 ? 750 : 1000)), aim = d.gone ? 0 : over ? 1 : popAt(into, d.turn, long.up, calm), want = aim > d.up ? 1 : 0, v = dt * (calm ? 5 : d.shake < 1 ? 0 : want ? (aim < 1 ? 1.6 : 3.6) : 5); d.shake += dt;
          if (aim === 1 && d.up <= 0.21 && d.up + v > 0.21 && !over && !calm) api.sound('pop');
          d.up = want ? Math.min(aim, d.up + v) : Math.max(aim, d.up - v); if (d.up < 0.01) continue;
          const e = aim ? popRise(d.up, calm) : ease(d.up), X = x + shake(d.shake, calm) * 14, Y = y + (1 - e) * (h + 40) - (d.joy && !calm && won < 0.6 ? Math.sin((won / 0.6) * Math.PI) * 14 : 0), turn = calm ? 0 : Math.sin(now * 1.8 + i * 2) * 0.02 + shake(d.shake, calm) * 0.05, size = h / 262, how = over && d.word === answer ? 'right' : d.shake < 1.1 ? 'wrong' : 'plain', who = FRIENDS[d.who];
          // Tapped for the right answer: the friend goes down behind the hill and leaves its word standing.
          const drop = d.joy ? clamp((won - (calm ? 0 : 0.12)) / 0.24, 0, 1) : 0, low = drop * drop * h * 1.25;
          if (drop < 1) s.put(s.piece('friend' + who, [-90, -130, 90, 262], (c) => friend(c, who)), X, Y - h * 0.13 + low, { turn, size });
          s.put(s.label(whole(d.word), w - 8, h * 0.46, { how, most, sh: 2 }), X, Y + h * 0.26, { turn });
          if (!d.joy) for (const k of [-1, 1]) s.put(s.piece('paw' + who, [-20, -20, 20, 20], (c) => c.disc(0, 0, 13, COAT[who][0], 1, 16)), X + k * (w * 0.5 - 62 * size), Y + h * 0.035 + k * turn * (w * 0.5 - 60), { turn, size: size });
        }
        s.put(hill(r), 0, 0);
      });
      s.g.restore();
      const win = dens.findIndex((d) => d.joy); if (win >= 0) s.bits(at.holes[win][0] * 1000, at.holes[win][1] * 750 - 40, won);
      hits();
    },
  };
}
