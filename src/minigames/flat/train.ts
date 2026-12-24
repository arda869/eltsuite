import { complete, couple, endOf, layOut, lineIn, looseOf, sentenceOf, textOf, trainAt, trainLeaves, trainOf, trainPlan, tried, type Line } from '../sentences';
import { wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { bloom, grass, house, WALLS } from './parts';
import { C, clamp, ease, scatter, shake, type Cutter, type Sheet } from './sheet';
import { alike, GIVEN, startsWith, strip, type Bit } from './written';

// Sentence train, simple: paper carriages wait in their sidings, each with a word on its side. Chosen in the right order they go
// up behind the engine, whose driver is whoever plays, and a clock says when the train leaves. The sidings and the train are
// laid out in sentences.ts, the same as in the other looks (three/train.ts).

const ENGINE = 1.95, UNIT = 0.9, DYES: [string, string][] = [[C.red, C.rust], [C.teal, C.pine], [C.purple, C.plum], [C.yellow, C.gold], [C.peach, C.hot], [C.wave, C.tide]];
type At = { x: number; y: number; size: number };
type Car = { id: number; word: string; w: number; n: number; home: At; at: At; from: At; hit: Hit; shake: number; held: [number, number] | null; q: number; inTrain: number };
export function train(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), RUSH = api.game.settings.rush !== false;
  let sentence: Line = { cars: [], ways: [] }, cars: Car[] = [], place = 0, index = 0, from = 0, now = 0, over: '' | 'right' | 'missed' | 'late' = '', since = 0, mark: MiniMark = {}, fit = 1, on = 0, type = 40, warned = false, ready = false, nextPuff = 0;
  let puffs: { t: number; x: number; y: number }[] = [], joined: { q: number; x: number; y: number }[] = [];
  const plan = () => trainPlan(s.tall, RUSH), high = () => plan().high * s.h * UNIT, inOrder = () => cars.filter((c) => c.inTrain >= 0).sort((a, b) => a.inTrain - b.inTrain);
  const say = () => api.hits(over ? [] : cars.filter((c) => c.inTrain < 0).sort((a, b) => b.home.y - a.home.y || a.hit.x - b.hit.x).map((c) => c.hit));
  const bits = (): [Bit[], string] => { const whole = sentence.ways[0]?.words.join(' ') ?? '', done = textOf(sentence, place), n = trainOf(sentence, place).length; return [over ? (over === 'right' ? done || whole : whole).split(' ').map((text, i) => ({ text, ink: over === 'right' || i < n ? undefined : GIVEN })) : [...done.split(' ').filter(Boolean).map((text) => ({ text })), { text: '', gap: true }, { text: endOf(sentence) }], whole]; };
  const goal = () => trainAt(ENGINE, inOrder().map((c) => c.w / high()), (s.w * 0.96) / high(), over === 'right' ? 0.9 : over ? 0.1 : undefined);
  /** Where each carriage of the train is: behind the engine. */
  const spots = () => { const one = high() * fit; let x = s.w * 0.02 - on * high() + ENGINE * one; const out = inOrder().map((c) => { const w = c.w * fit, v = x + w / 2; x += w; return v; }); return { out, tail: x }; };
  const puff = (x: number, y: number, n = 1) => { for (let i = 0; i < n; i++) puffs.push({ t: now + i * 0.14, x, y }); if (puffs.length > 14) puffs = puffs.slice(-14); };
  const load = (i: number, began: number, m: MiniMark) => {
    ready = true; index = i; from = began; mark = m; warned = false; puffs = []; joined = [];
    sentence = lineIn(api.game, words, i); place = m.p ?? 0; over = m.r ? 'right' : m.x ? (m.o ? 'late' : 'missed') : ''; since = m.t ?? 0;
    const P = plan(), loose = looseOf(sentence, `${api.seed}:${i}`), laid = layOut(loose.map((k) => sentence.cars[k]), P.room, P.pad, P.type), inIt = trainOf(sentence, place), H = P.high * s.h; cars = [];
    // Fewer rows stand at the front, close to the learner.
    laid.rows.forEach((row, r) => {
      const at0 = laid.rows.length - 1 - r, total = row.reduce((n, k) => n + laid.wide[k], 0), gap = Math.min(0.02, (P.room.w - total) / Math.max(1, row.length)); let x = 0.5 - (total + gap * (row.length - 1)) / 2;
      for (const k of row) { const id = loose[k], w = laid.wide[k], cx = x + w / 2, foot = P.foot[at0]; x += w + gap; const home = { x: cx * s.w, y: foot * s.h, size: 1 }; cars.push({ id, word: sentence.cars[id], w: w * s.w, n: k * 5 + i, home, at: { ...home }, from: { ...home }, q: 9, shake: 9, held: null, inTrain: inIt.indexOf(id), hit: { id: 'c' + id, label: sentence.cars[id], x: cx, y: foot - H / s.h / 2, w, h: P.high, drag: true } }); }
    });
    type = alike(s, laid.size * s.w, cars.map((c) => ({ text: c.word, room: c.w - 36 }))); const g = goal(); fit = g.size; on = g.on; say();
  };
  const press = (id: string) => { const c = cars.find((q) => q.hit.id === id); if (!c || over || c.inTrain >= 0) return; const p = couple(sentence, place, c.id); if (p === null) { api.wrong(tried(sentence, place, c.id)); return; } api.sound('place'); api.placed(p); if (complete(sentence, p) && !over) api.right(); };

  const hills = (c: Cutter) => {
    const P = plan(), { l, r, b } = c.all, line = P.track * s.h, feet = [...P.foot].reverse().map((f) => f * s.h), W = s.w;
    const rails = (y: number) => { for (let x = Math.floor(l / 34) * 34; x < r; x += 34) c.rect(x, y - 3, 19, 11, C.brick, 2, 0); c.strip((g) => { g.moveTo(l - 5, y - 3); g.lineTo(r + 5, y - 3); }, C.slate, 5, 1); };
    c.fill(C.sky).sun(W * 0.86, line - high() * 1.2, 50); for (const [x, y, k] of [[-190, 60, 0.8], [-70, 170, 0.62], [1130, 40, 0.86], [1260, 190, 0.6]]) c.cloud(x, y, k); for (let y = -90; y > c.all.t + 40; y -= 130) c.cloud(W * (0.16 + scatter(y) * 0.68), y, 0.7);
    c.land(C.dusk, (x) => line - high() * 1.16 + Math.sin(x / 150) * 34 + Math.sin(x / 57) * 9).land(C.hill, (x) => line - high() * 0.62 + Math.sin(x / 190 + 2) * 26);
    // What stands beside the line: in the frame the engine and the carriages come before it.
    for (let i = 0, x = l + 20; x < r; i++, x += 92 + scatter(i) * 60) { const y = line - high() * 0.3; if (i % 4 === 1) house(c, x, y, 74, 84 + scatter(i) * 40, WALLS[(i * 3) % 7], i); else if (i % 2) c.pine(x, y, 0.8 + scatter(i + 3) * 0.4); else c.tree(x, y, 0.62 + scatter(i + 5) * 0.36, i % 4 ? [C.wood, C.deep] : [C.yellow, C.gold]); }
    c.land(C.wood, (x) => line - high() * 0.34 + Math.sin(x / 120) * 4); rails(line);
    feet.forEach((y, i) => {
      const before = i ? feet[i - 1] : line, dye = [C.moss, C.hill, C.leaf, C.wood][(i + (s.tall ? 0 : 1)) % 4]; c.land(dye, (x) => before + 19 + Math.sin(x / 90 + i * 2) * 5);
      for (let k = 0, x = l + scatter(i + 9) * 90; x < r; k++, x += 70 + scatter(k + i * 9) * 120) { const Y = before + 62 + scatter(k * 3 + i) * 40; if (k % 3 === 0) grass(c, x, Y, 0.7, C.deep); else if (k % 3 === 1) bloom(c, x, Y, 0.8, [C.red, C.cream, C.yellow, C.lilac][(k + i) % 4]); else c.bush(x, Y, 0.55, C.deep); } rails(y);
    });
    if (b > s.h) { c.land(C.deep, (x) => s.h + 22 + Math.sin(x / 110) * 6); for (let i = 0; i < 16; i++) { const x = l + scatter(i + 70) * (r - l), y = s.h + 70 + scatter(i * 3) * Math.max(30, b - s.h - 60); if (i % 2) bloom(c, x, y, 1, [C.red, C.yellow, C.cream, C.lilac][i % 4]); else grass(c, x, y, 0.9, C.wood); } }
    // The posts of the strip and of the clock.
    const post = (x: number, y: number) => c.rect(x - 6, y, 12, line - high() * 0.3 - y, C.brick, 3, 1); post((P.board.x - P.board.w * 0.38) * W, P.board.y * s.h); post((P.board.x + P.board.w * 0.38) * W, P.board.y * s.h); if (RUSH) post(P.clock.x * W, P.clock.y * s.h);
  };
  const wheel = (r: number) => s.piece('wheel' + r, [-r, -r, r, r], (c) => { c.disc(0, 0, r, C.slate, 1).disc(0, 0, r * 0.62, C.off, 0); for (let i = 0; i < 3; i++) c.at(0, 0, () => c.rect(-r * 0.62, -r * 0.09, r * 1.24, r * 0.18, C.slate, 0, 0), { turn: i * 1.047 }); c.disc(0, 0, r * 0.22, C.slate, 0); });
  const carriage = (word: string, w: number, n: number, x: number, y: number, size: number, turn: number, roll: number, bold = false) => {
    const H = high(), [a, b] = DYES[n % DYES.length], r = Math.round(H * 0.115);
    s.put(s.piece(['car', word, Math.round(w), n % DYES.length, bold].join('|'), [-w / 2, -H, w / 2, 0], (c) => {
      const L = -w / 2 + 5, R = w - 10; c.rect(-w / 2, -H * 0.25, w, H * 0.055, C.slate, 2, 0).rect(L, -H * 0.88, R, H * 0.7, a, 9, 2).rect(L, -H * 0.3, R, H * 0.12, b, 5, 0).rect(L - 3, -H * 0.97, R + 6, H * 0.14, b, 9, 1).rect(L + 8, -H * 0.78, R - 16, H * 0.46, C.cream, 6, 1);
      c.words(word, 0, -H * 0.55, w - 34, H * 0.44, { most: bold ? 60 : type, lines: 1 });
    }), x, y, { size, turn });
    for (const k of [-1, 1]) s.put(wheel(r), x + k * (w / 2 - r * 1.7) * size, y - r * size, { size, turn: roll / (r * size || 1) });
  };
  const engine = (x: number, y: number, size: number, roll: number) => {
    const H = high(), k = (H / 100) * size, lift = calm || over === 'missed' ? 0 : Math.sin(now * 21) * 0.7;
    s.put(s.piece('engine', [-98, -140, 98, 0], (c) => {
      c.poly([[-98, -6], [-74, -34], [-66, -34], [-66, -6]], C.slate, 1).rect(-84, -38, 180, 14, C.slate, 4, 1).rect(-66, -118, 20, 46, C.slate, 3, 1).cut('M-74-132H-38L-44-112H-68Z', C.slate, 1).rect(-72, -124, 32, 7, C.yellow, 3, 0);
      c.disc(-14, -84, 13, C.yellow, 1).rect(-84, -86, 124, 52, C.red, 24, 2); c.inside((g) => g.roundRect(-84, -86, 124, 52, 24), () => c.rect(-90, -60, 140, 40, C.rust, 0, 0)); c.rect(-58, -86, 7, 52, C.yellow, 0, 0).rect(-26, -86, 7, 52, C.yellow, 0, 0).disc(-86, -62, 9, C.yellow, 1);
      c.rect(14, -124, 76, 92, C.teal, 6, 2).rect(14, -56, 76, 24, C.pine, 4, 0).rect(6, -134, 92, 16, C.rust, 7, 1);
    }), x, y + lift, { size: k }); s.put(s.face(api.me, 27), x + 52 * k, y + (-90) * k + lift, { size: k });
    for (const [wx, r] of [[62, 21], [14, 21], [-30, 15], [-62, 15]] as const) s.put(wheel(r), x + wx * k, y - r * k, { size: k, turn: roll / (r * k || 1) });
    if (!calm) s.put(s.piece('rod', [-30, -4, 30, 4], (c) => c.rect(-29, -3.5, 58, 7, C.off, 3, 1)), x + (38 + Math.cos(roll / (21 * k)) * 9) * k, y + (-21 + Math.sin(roll / (21 * k)) * 9) * k, { size: k });
  };
  const clock = (left: number) => {
    const P = plan().clock, R = (P.h * s.h) / 2 - 4, soon = left < 0.2 && !over, turn = !calm && soon ? Math.sin(now * 16) * 0.05 : 0;
    s.at(P.x * s.w, P.y * s.h, () => {
      s.put(s.piece('clock', [-R, -R, R, R], (c) => c.disc(0, 0, R, C.red, 3).disc(0, 0, R * 0.83, C.cream, 1)), 0, 0); const { g } = s, k = clamp(left, 0, 1);
      g.fillStyle = soon ? C.peach : '#fbdf9b'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 0.72, -Math.PI / 2 - k * 6.2832, -Math.PI / 2); g.closePath(); g.fill();
      s.put(s.piece('ticks', [-R, -R, R, R], (c) => { for (let i = 0; i < 12; i++) c.at(0, 0, () => c.rect(-1.6, -R * 0.76, 3.2, i % 3 ? 5 : 11, C.ink, 1, 0), { turn: (i * Math.PI) / 6 }); }), 0, 0);
      s.put(s.piece('hand', [-6, -R, 6, 10], (c) => c.rect(-4, -R * 0.66, 8, R * 0.72, C.rust, 4, 1).disc(0, 0, 8, C.rust, 1)), 0, 0, { turn: -k * 6.2832 });
    }, { turn });
  };
  return {
    load, press,
    shape: () => { if (ready) load(index, from, mark); },
    change: (m, before) => {
      mark = m; if ((m.p ?? 0) > place) { place = m.p!; trainOf(sentence, place).forEach((id, n) => { const c = cars.find((q) => q.id === id)!; if (c.inTrain < 0) { c.q = 0; c.from = { ...c.at }; c.held = null; } c.inTrain = n; }); }
      if ((m.n ?? 0) > (before.n ?? 0)) {
        const said = m.w?.at(-1) ?? '', last = said.split(' ').at(-1), c = cars.find((q) => q.inTrain < 0 && q.shake > 8 && q.word.split(' ').at(-1) === last && said.endsWith(q.word)); if (c) { c.shake = 0; c.held = null; }
        api.sound('wrong'); api.say(`${c ? c.word : last ?? ''} is not next.`);
      }
      if (m.r && !before.r) { over = 'right'; since = m.t ?? now; api.sound('word'); void api.read(sentenceOf(words[index].w)); } else if (m.x && !before.x) { over = m.o ? 'late' : 'missed'; since = m.t ?? now; api.sound('lost'); }
      say();
    },
    drag: (id, x, y, done) => { const c = cars.find((q) => q.hit.id === id); if (!c || over || c.inTrain >= 0) return; if (done) { c.held = null; if (y < plan().track + 0.04 && y > 0) press(id); return; } c.held = [x * s.w, y * s.h + high() / 2]; },
    key: (k) => { if ([...k].length !== 1 || over) return false; const like = cars.filter((c) => c.inTrain < 0 && startsWith(c.word, k)), c = like.find((q) => couple(sentence, place, q.id) !== null) ?? like[0]; if (c) press(c.hit.id); return !!c; },
    tick: (dt, g) => {
      now = g; if (!ready) return; const waits = trainLeaves(sentence.cars.length), left = 1 - (g - from) / waits, H = high(), line = plan().track * s.h;
      if (RUSH && !over && left < 0.2 && !warned && left > 0) { warned = true; api.sound('go'); api.say('The train leaves soon.'); }
      s.scene('hills:' + s.tall, hills);
      // The engine comes in from the right, and leaves to the left: with the sentence when it is right, without it when it is late.
      const comes = calm ? 0 : (1 - ease((g - from) / 1.4)) * s.w * 1.2, t = Math.max(0, g - since - (over === 'right' ? 0.55 : 0.25)), goes = over === 'right' || over === 'late' ? (calm ? (t > 0.6 && over === 'late' ? s.w * 2 : 0) : t * t * 2.1 * H) : 0, to = goal(), soon = 1 - Math.exp(-dt * 5); fit += (to.size - fit) * soon; on += (to.on - on) * soon;
      const { out, tail } = spots(), one = H * fit, x = s.w * 0.02 - on * H + (ENGINE / 2) * one + comes - goes, roll = over === 'right' ? goes : 0;
      // Steam goes up behind the strip.
      if (!calm && g > nextPuff) { nextPuff = g + (over === 'right' || over === 'late' ? 0.2 : left < 0.2 && RUSH ? 0.55 : 1.3); puff(x - 0.56 * one, line - 1.32 * one); }
      puffs = puffs.filter((p) => g - p.t < 1.9); for (const p of puffs) { const q = (g - p.t) / 1.9; if (q > 0) s.put(s.piece('puff', [-44, -36, 44, 36], (c) => c.disc(-20, 6, 21, C.cream, 1).disc(18, 8, 23, C.cream, 1).disc(0, -8, 26, C.cream, 0).disc(2, 10, 20, C.cream, 0)), p.x + q * 46, p.y - q * 130, { size: (0.3 + q * 0.85) * (H / 124), alpha: clamp((1 - q) * 2.6, 0, 1) }); }
      const [b, whole] = bits(); strip(s, plan().board, b, whole); if (RUSH) clock(over ? (over === 'late' ? 0 : 1 - (since - from) / waits) : left);
      engine(x, line, fit, x);
      inOrder().forEach((c, i) => {
        const was = c.q; c.q += dt / (calm ? 0.2 : 0.6); const k = ease(c.q), up = Math.sin(k * Math.PI), X = out[i] - roll; c.at = { x: c.from.x + (X - c.from.x) * k, y: c.from.y + (line - c.from.y) * k - (calm ? 0 : up * 60), size: c.from.size + (fit - c.from.size) * k }; if (was < 1 && c.q >= 1 && !calm) joined.push({ q: 0, x: X, y: line - H * 0.4 });
        carriage(c.word, c.w, c.n, c.at.x, c.at.y, c.at.size * (1 + up * 0.08), calm ? 0 : up * -0.1, k < 1 ? 0 : X);
      });
      if (over === 'right') { const q = ease(calm ? 1 : (g - since) * 4); carriage(endOf(sentence), H * 0.86, 1, tail + 0.43 * one - roll, line, fit * q, 0, tail - roll, true); }
      cars.filter((c) => c.inTrain < 0).sort((a, b2) => Number(!!a.held) - Number(!!b2.held) || a.home.y - b2.home.y).forEach((c, i) => {
        c.shake += dt; const v = c.held ?? [c.home.x, c.home.y], k = 1 - Math.exp(-dt * (c.held ? 26 : 12)); c.at.x += (v[0] - c.at.x) * k; c.at.y += (v[1] - c.at.y) * k; const sh = shake(c.shake, calm);
        carriage(c.word, c.w, c.n, c.at.x + sh * 14, c.at.y, c.held ? 1.05 : 1, sh * 0.04 + (calm ? 0 : Math.sin(g * 1.4 + i * 1.9) * 0.004), c.at.x);
      });
      for (const j of joined) { j.q += dt; s.bits(j.x, j.y, j.q, { n: 9, r: 90, size: 11, seed: Math.round(j.x) }); } joined = joined.filter((j) => j.q < 1.7);
      if (over === 'right') s.bits(s.w / 2, line - H * 0.5, g - since - 0.15, { n: 36, r: 380 });
    },
  };
}
