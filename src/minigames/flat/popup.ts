import { kindOf } from '../kinds';
import { popAt, popRise, popTimes, popWords } from '../more';
import { choicesFor, mix, orderOf, wordsOf, type MiniMark } from '../rules';
import type { World } from '../world';
import { bloom, boards, COAT, friend, FRIENDS, grass } from './parts';
import { teller } from './pick';
import { C, clamp, ease, scatter, shake, tilt, type Cutter, type Sheet } from './sheet';

// Pop-ups, simple: a pop-up book. Friends come up from behind the paper hills a few at a time, each holding a word, and go down again.
// When they come and with which words is the same as in the other looks (three/popup.ts).

/** Each place: its middle, and how large the friend with its word is. Two at the back, one in the middle, two in front. */
const HOLES = [[0.251, 0.276, 0.319, 0.308], [0.749, 0.276, 0.319, 0.308], [0.5, 0.478, 0.348, 0.333], [0.202, 0.705, 0.38, 0.36], [0.798, 0.705, 0.38, 0.36]];
const ROWS = [[0, 1], [2], [3, 4]], PAGE = { l: 8, t: 14, r: 992, b: 742 };
type Den = { word: string; up: number; shake: number; gone: boolean; joy: boolean; who: number; /** Which of its lot it is: they come up one after another. */ turn: number };
export function popup(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), kind = kindOf(api.game.game), tell = teller(api.hits);
  const dens: Den[] = HOLES.map((_, i) => ({ word: '', up: 0, shake: 9, gone: true, joy: false, who: i, turn: 0 }));
  let index = 0, from = 0, wave = -1, answer = '', others: string[] = [], over = false, won = 9, tried: string[] = [], ready = false, long = { up: 4.5, wave: 5.75 };
  const hits = () => tell(over ? [] : dens.flatMap((d, i) => (d.gone || d.up <= 0.45 ? [] : [{ id: 'h' + (i + 1), label: d.word, x: HOLES[i][0], y: HOLES[i][1], w: HOLES[i][2], h: HOLES[i][3], key: String(i + 1) }])));
  /** Who comes up this time: the right word and two others, each in a place of its own. Words already tried stay away. */
  const send = () => {
    const seed = `${api.seed}:${index}:${wave}`, show = popWords(answer, others, tried, mix, seed), where = mix([0, 1, 2, 3, 4], seed + 'h');
    dens.forEach((d) => { d.gone = true; d.joy = false; });
    show.forEach((w, k) => { const d = dens[where[k]]; d.word = w; d.turn = k; d.gone = tried.includes(w); d.shake = 9; d.who = (where[k] + wave) % 6; });
  };
  /** The top of the paper that a row comes up behind. */
  const edge = (r: number) => (x: number) => [318, 474, 664][r] + Math.sin(x / [150, 120, 170][r] + r * 2.2) * 7;
  const page = (g: CanvasRenderingContext2D) => g.roundRect(PAGE.l, PAGE.t, PAGE.r - PAGE.l, PAGE.b - PAGE.t, 14);
  const fold = (c: Cutter) => { c.g.globalCompositeOperation = 'source-atop'; c.g.globalAlpha = 0.07; c.rect(500, 0, 520, 760, '#2b2118', 0, 0); c.g.globalAlpha = 1; c.g.globalCompositeOperation = 'source-over'; };
  const book = (c: Cutter) => {
    const { t, b } = c.all; boards(c);
    // Other books on the table, above and below it.
    const other = (x: number, y: number, turn: number, dye: [string, string]) => c.at(x, y, () => { c.rect(-150, -100, 300, 200, dye[1], 10, 2).rect(-128, -100, 278, 200, dye[0], 8, 0).rect(-70, -52, 160, 44, C.cream, 6, 1); }, { turn });
    other(-170, 180, -0.2, [C.teal, C.pine]); other(1180, 560, 0.24, [C.purple, C.plum]); if (t < -260) { other(250, -170, 0.12, [C.yellow, C.gold]); other(800, -250, -0.2, [C.teal, C.pine]); } if (b > 850) { other(260, 940, -0.14, [C.purple, C.plum]); other(780, 1130, 0.2, [C.wood, C.deep]); }
    c.rect(PAGE.l - 16, PAGE.t - 12, PAGE.r - PAGE.l + 32, PAGE.b - PAGE.t + 24, C.rust, 20, 3); for (const k of [8, 4]) c.rect(PAGE.l - k, PAGE.t - k / 2, PAGE.r - PAGE.l + k * 2, PAGE.b - PAGE.t + k, k === 8 ? '#eadfc8' : C.cream, 14, 1);
    c.cut(page, C.sky, 0).inside(page, () => { c.sun(500, 116, 60).cloud(150, 86, 0.66).cloud(842, 74, 0.72); c.land(C.moss, (x) => 236 + Math.sin(x / 130 + 1) * 24, 1); for (let i = 0; i < 7; i++) c.pine(40 + i * 152, 262 + Math.sin(i * 1.17 + 1) * 20, 0.66 + scatter(i) * 0.2, [C.hill, C.wood]); fold(c); });
  };
  const hill = (r: number) => s.piece('hill' + r, [0, 280, 1000, 750], (c) => {
    c.inside(page, () => {
      const y = edge(r); c.land([C.hill, C.wood, C.leaf][r], y);
      for (let i = 0; i < 11; i++) { const x = 30 + i * 94 + tilt(i + r * 9, 30), Y = y(x) + 34 + scatter(i + r * 5) * [70, 90, 40][r]; if (i % 2) grass(c, x, Y, 0.62, [C.wood, C.deep, C.wood][r]); else bloom(c, x, Y, 0.86, [C.cream, C.peach, C.yellow, C.lilac][(i / 2 + r) % 4]); }
      fold(c);
    });
  });
  return {
    load: (i, start, mark) => {
      ready = true; index = i; from = start; wave = -1; over = !!(mark.r || mark.x); won = 9; tried = mark.w ?? []; answer = kind.answer(words[i]); others = choicesFor(api.game, i, 8, api.seed).filter((w) => w !== answer);
      { const c = api.now(), order = c ? orderOf(c.game, c.play) : words.map((_, k) => k); long = popTimes(order.indexOf(i), order.length, [answer, ...[...others].sort((a, b) => b.length - a.length).slice(0, 2)]); }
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
      s.scene('book', book); s.g.save(); s.g.beginPath(); page(s.g); s.g.clip();
      ROWS.forEach((row, r) => {
        for (const i of row) {
          const d = dens[i], [x, y, w, h] = HOLES[i].map((v, k) => v * (k % 2 ? 750 : 1000)), aim = d.gone ? 0 : over ? 1 : popAt(into, d.turn, long.up, calm), want = aim > d.up ? 1 : 0, v = dt * (calm ? 5 : d.shake < 0.45 ? 0 : want ? (aim < 1 ? 1.6 : 3.6) : 5); d.shake += dt;
          if (aim === 1 && d.up <= 0.21 && d.up + v > 0.21 && !over && !calm) api.sound('pop');
          d.up = want ? Math.min(aim, d.up + v) : Math.max(aim, d.up - v); if (d.up < 0.01) continue;
          const e = aim ? popRise(d.up, calm) : ease(d.up), X = x + shake(d.shake, calm) * 14, Y = y + (1 - e) * (h + 40) - (d.joy && !calm && won < 0.6 ? Math.sin((won / 0.6) * Math.PI) * 14 : 0), turn = calm ? 0 : Math.sin(now * 1.8 + i * 2) * 0.02 + shake(d.shake, calm) * 0.05, size = h / 250, how = over && d.word === answer ? 'right' : d.shake < 0.6 ? 'wrong' : 'plain', who = FRIENDS[d.who];
          // Tapped for the right answer: the friend goes down behind the hill and leaves its word standing.
          const drop = d.joy ? clamp((won - (calm ? 0 : 0.12)) / 0.24, 0, 1) : 0, low = drop * drop * h * 1.25;
          if (drop < 1) s.put(s.piece('friend' + who, [-90, -130, 90, 262], (c) => friend(c, who)), X, Y - h * 0.13 + low, { turn, size });
          s.put(s.label(d.word, w - 24, h * 0.4, { how, most: 56, sh: 2 }), X, Y + h * 0.235, { turn });
          if (!d.joy) for (const k of [-1, 1]) s.put(s.piece('paw' + who, [-20, -20, 20, 20], (c) => c.disc(0, 0, 13, COAT[who][0], 1, 16)), X + k * (w * 0.5 - 60), Y + h * 0.035 + k * turn * (w * 0.5 - 60), { turn });
        }
        s.put(hill(r), 0, 0);
      });
      s.g.restore();
      const win = dens.findIndex((d) => d.joy); if (win >= 0) s.bits(HOLES[win][0] * 1000, HOLES[win][1] * 750 - 40, won);
      hits();
    },
  };
}
