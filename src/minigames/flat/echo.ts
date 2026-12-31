import { complete, couple, echoAt, echoPlan, endOf, layOut, lineIn, looseOf, PLAYS, rowsFor, sentenceOf, textOf, timesHeard, tokensOf, trainOf, tried, type Line } from '../sentences';
import { baseOf, wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { C, clamp, ease, scatter, shake, type Cutter, type Sheet } from './sheet';
import { alike, GIVEN, startsWith, strip, type Bit } from './written';

// Echo cave, simple: whoever plays calls a sentence into a cave cut from many layers of paper. It comes back as words that float on the
// water, and soon go quiet. When they come and go is worked out in sentences.ts, the same as in the other looks (three/echo.ts).

/** About how long the sentence takes to say. */
const long = (words: number) => 0.7 + words * 0.42, /** Seconds of breath before the call, and between a word and its echo. */ BREATH = 0.2, ECHO = 0.22;
type Bubble = { id: number; word: string; w: number; x: number; y: number; hit: Hit; shake: number; order: number; q: number };
export function echo(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), plays = Math.max(1, Math.round(api.game.settings.plays ?? PLAYS));
  let sentence: Line = { cars: [], ways: [] }, bubbles: Bubble[] = [], done = 0, index = 0, over: '' | 'right' | 'missed' = '', heard = 0, from = -1, now = 0, silent = false, type = 40, ready = false, told = false, mark: MiniMark = {}, party = 9;
  const rows = rowsFor(words.map((w) => sentenceOf(w.w))), EMPTY = 'Your sentence goes here', plan = () => echoPlan(api.zones(), rows), back = () => (from < 0 ? -1 : now - from - long(sentence.cars.length));
  const say = () => {
    const list: Hit[] = []; if (!over && heard < plays && (from < 0 || back() > 0)) list.push({ id: 'listen', ...plan().hear, key: ' ', label: heard ? `Listen again, ${plays - heard} left` : 'Listen' });
    if (!over && heard && back() > 0) list.push(...bubbles.filter((b) => b.order < 0).map((b) => b.hit)); api.hits(list);
  };
  const bits = (): [Bit[], string] => {
    const whole = sentenceOf(words[baseOf(index)].w), t = now - from, n = sentence.cars.length, calling = !over && from >= 0 && back() < 0 && silent, lit = calling ? Math.floor((t - 0.5) / 0.42) : -1, so = textOf(sentence, done).split(' ').filter(Boolean), mine = trainOf(sentence, done).length;
    return [over ? (over === 'right' ? textOf(sentence, done) || whole : whole).split(' ').map((text, i) => ({ text, ink: over === 'right' || i < mine ? undefined : GIVEN })) : calling ? tokensOf(whole).map((text, i) => ({ text, ink: i === lit ? undefined : 'none' })) : !heard && !done ? [{ text: EMPTY, ink: '#6d675f' }] : [...so.map((text) => ({ text })), ...(so.length < n ? [{ text: '', gap: true }] : []), { text: endOf(sentence) }], !heard && !done && !over ? EMPTY : whole];
  };
  const load = (i: number, _from: number, m: MiniMark) => {
    ready = true; index = i; heard = 0; from = -1; silent = false; told = false; mark = m; party = 9; sentence = lineIn(api.game, words, i); done = m.p ?? 0; over = m.r ? 'right' : m.x ? 'missed' : '';
    const P = plan(), loose = looseOf(sentence, `${api.seed}:${i}`), laid = layOut(loose.map((k) => sentence.cars[k]), P.room, P.pad, P.type), inIt = trainOf(sentence, done);
    bubbles = laid.rows.flatMap((row, r) => {
      const total = row.reduce((n, k) => n + laid.wide[k], 0), gap = Math.min(0.03, (P.room.w - total) / Math.max(1, row.length)), n = laid.rows.length, y = P.rowY(r, n); let x = P.cx - (total + gap * (row.length - 1)) / 2;
      return row.map((k) => { const w = laid.wide[k], id = loose[k], cx = x + w / 2, order = inIt.indexOf(id); x += w + gap; return { id, word: sentence.cars[id], w: w * s.w - 8, x: cx * s.w, y: y * s.h, hit: { id: 'b' + id, label: sentence.cars[id], x: cx, y, w, h: P.high }, shake: 9, order, q: order >= 0 ? 9 : 0 }; });
    });
    type = alike(s, laid.size * s.w, bubbles.map((b) => ({ text: b.word, room: b.w - 40 }))); say();
  };
  const press = (id: string) => {
    if (over) return; if (id === 'listen') { if (heard < plays) api.steer({ heard: heard + 1 }); return; }
    const b = bubbles.find((q) => q.hit.id === id); if (!b || b.order >= 0 || !heard) return; const p = couple(sentence, done, b.id);
    if (p === null) { api.wrong(tried(sentence, done, b.id)); return; } api.sound('place'); api.placed(p); if (complete(sentence, p) && !over) api.right();
  };

  /** One sheet with a hole torn in it: the way on into the cave. Its edge throws its shadow on the sheet behind. */
  const hole = (c: Cutter, fill: string, x: number, y: number, rx: number, ry: number, n: number, teeth: number) => {
    const { l, t, r, b } = c.all; c.cut((g) => {
      g.moveTo(l - 60, t - 60); g.lineTo(r + 60, t - 60); g.lineTo(r + 60, b + 60); g.lineTo(l - 60, b + 60); g.closePath();
      const many = 26, at = (i: number): [number, number] => { const a = -(i / many) * 6.2832, up = Math.sin(a) < -0.35, k = 1 + (scatter((i % many) + n * 40) - 0.5) * 0.16 - (up && i % 2 ? teeth * (0.5 + scatter((i % many) + n * 7)) : 0); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; };
      g.moveTo(...at(0)); for (let i = 1; i <= many; i++) g.lineTo(...at(i)); g.closePath();
    }, fill, 3);
  };
  const cave = (c: Cutter) => {
    const { l, r, b } = c.all, W = s.w, x = W / 2, y = plan().seat.y * s.h - 60, k = s.tall ? 0.82 : 1, water = plan().seat.y * s.h + 26;
    c.fill('#fbe3ab').disc(x, y - 6, 150 * k, C.yellow, 1).disc(x, y - 6, 108 * k, C.cream, 0);
    hole(c, '#9fd0cf', x, y, 250 * k, 176 * k, 1, 0.1); hole(c, '#5aa5b0', x, y + 10, 350 * k, 222 * k, 2, 0.13); hole(c, '#2f7f93', x, y + 20, 450 * k, 280 * k, 3, 0.15);
    // The water goes back into the cave, a layer for each wave.
    for (let i = 0, Y = water; Y < b + 60; i++, Y += 46 + i * 15) { c.land([C.sea, C.wave, C.tide, C.abyss][Math.min(3, i)], (X) => Y + Math.sin(X / 46 + i * 1.9) * (5 + i)); for (let q = 0; q < 7; q++) { const X = l + scatter(q + i * 9) * (r - l); c.strip((g) => { g.moveTo(X, Y + 26); g.quadraticCurveTo(X + 22, Y + 18, X + 44, Y + 26); }, [C.moss, C.sea, C.wave, C.tide][Math.min(3, i)], 4, 0); } }
    // The rock whoever plays sits on.
    c.cut((g) => { const w = 190 * k; g.moveTo(x - w, water + 34); g.lineTo(x - w * 0.86, water - 10); g.lineTo(x - w * 0.5, water - 30); g.lineTo(x + w * 0.44, water - 32); g.lineTo(x + w * 0.84, water - 6); g.lineTo(x + w, water + 34); g.quadraticCurveTo(x, water + 62, x - w, water + 34); }, '#1f5f73', 2).cut((g) => { const w = 190 * k; g.moveTo(x - w * 0.5, water - 30); g.lineTo(x + w * 0.44, water - 32); g.lineTo(x + w * 0.2, water - 14); g.lineTo(x - w * 0.3, water - 10); g.closePath(); }, '#2f7f93', 0);
    // The nearest walls, with stones that shine.
    const side = (d: -1 | 1, wide: number, fill: string, n: number) => c.cut((g) => { const e = d < 0 ? l - 60 : r + 60, m = x + d * wide; g.moveTo(e, c.all.t - 60); for (let i = 0; i <= 14; i++) { const q = i / 14, Y = c.all.t - 60 + (b - c.all.t + 120) * q; g.lineTo(m + d * (Math.sin(q * 3.1416) * 46 - 60 + scatter(i + n * 20) * 50), Y); } g.lineTo(e, b + 60); g.closePath(); }, fill, 3), gem = (X: number, Y: number, z: number, dye: string, fold: string, turn: number) => c.at(X, Y, () => c.poly([[-15, 0], [-19, -48], [0, -76], [0, 0]], dye, 1).poly([[0, 0], [0, -76], [19, -48], [15, 0]], fold, 0), { size: z, turn });
    if (r - l > W + 120) for (const d of [-1, 1] as const) { side(d, W * 0.56, '#1c5468', d + 4); const e = x + d * (W * 0.56 + 30); gem(e, water + 50, 1, C.sea, C.wave, d * -0.5); gem(e + d * 22, water + 74, 0.8, C.lilac, C.purple, d * -0.2); gem(e + d * 40, 130, 0.9, C.yellow, C.gold, d * -1.1); if (Math.abs((d < 0 ? l : r) - x) > W * 0.7) { side(d, W * 0.72, '#123f52', d + 9); const f = x + d * (W * 0.72 + 40); gem(f, s.h * 0.86, 1.2, C.peach, C.hot, d * -0.4); gem(f + d * 30, s.h * 0.9, 0.9, C.yellow, C.gold, d * -0.1); gem(f + d * 24, 300, 1, C.sea, C.wave, d * -0.9); } }
    // Its roof, over the strip.
    c.cut((g) => { g.moveTo(l - 60, c.all.t - 60); g.lineTo(l - 60, 30); for (let i = 0, X = l - 60; X < r + 60; i++, X += 62) { const Y = (s.tall ? -10 : 0) + scatter(i + 90) * 26; g.lineTo(X + 20, Y); g.lineTo(X + 34, Y + 34 + scatter(i + 50) * 46); g.lineTo(X + 48, Y); } g.lineTo(r + 60, c.all.t - 60); g.closePath(); }, '#123f52', 3);
  };
  const horn = () => s.piece('horn', [-20, -70, 150, 70], (c) => { c.cut('M0-14L118-62V62L0 14Z', C.yellow, 2).cut('M0 0L118 6V62L0 14Z', C.gold, 0).disc(118, 0, 20, C.red, 1, 62).disc(118, 0, 13, C.rust, 0, 50).rect(-16, -17, 22, 34, C.red, 6, 1); });
  /** Everything stood anew: a phone was turned, or its places have changed. */
  let stood = JSON.stringify(api.zones()); const again = () => { if (!ready) return; const [a, b] = [heard, from]; load(index, 0, mark); heard = a; from = b; say(); };
  return {
    load, press,
    resize: () => { if (stood === (stood = JSON.stringify(api.zones()))) return; again(); }, shape: () => again(),
    change: (m, before) => {
      mark = m; if ((m.p ?? 0) > done) { done = m.p!; trainOf(sentence, done).forEach((id, n) => { const b = bubbles.find((q) => q.id === id)!; if (b.order < 0) { b.q = 0; api.sound('pop'); } b.order = n; }); }
      if ((m.n ?? 0) > (before.n ?? 0)) { const last = m.w?.at(-1) ?? '', b = bubbles.filter((q) => q.order < 0 && last.endsWith(q.word)).sort((a, c) => c.word.length - a.word.length)[0]; if (b) b.shake = 0; api.sound('wrong'); api.say(`${b ? b.word : ''} is not next.`); }
      if (m.r && !before.r) { over = 'right'; party = 0; api.sound('word'); void api.read(sentenceOf(words[baseOf(index)].w)); } else if (m.x && !before.x) { over = 'missed'; api.sound('lost'); }
      say();
    },
    steer: (m) => {
      const n = timesHeard(m?.v); if (!m || !n || n <= heard) return; heard = n; from = m.t; silent = false; api.say('Listen.');
      // Somebody who comes back later finds the words, not the call.
      told = now - from < 1.5; if (told) api.sound('breath'); say();
    },
    key: (k) => { if ([...k].length !== 1 || over || !heard || back() < 0) return false; const like = bubbles.filter((b) => b.order < 0 && startsWith(b.word, k)), b = like.find((q) => couple(sentence, done, q.id) !== null) ?? like[0]; if (b) { api.keyed(b.hit.id); press(b.hit.id); } return !!b; },
    tick: (dt, g) => {
      now = g; if (!ready) return; const P = plan(), t = from < 0 ? -1 : g - from, n = sentence.cars.length, b0 = back(), calling = t >= 0 && b0 < 0 && !over, cx = P.hear.x * s.w, foot = P.seat.y * s.h, k = (s.tall ? 1.06 : 1) * (P.size ?? 1); let clear = 0; party += dt;
      // After a breath, the sentence is called into the cave.
      if (told && t >= BREATH) { told = false; const i = index; void api.read(sentenceOf(words[baseOf(index)].w)).then((ok) => { if (!ok && i === index && back() < 0) silent = true; }); }
      const air = calling && !calm ? (t < BREATH ? ease(t / BREATH) : 0.06 * Math.abs(Math.sin((t - BREATH) * 7.4))) : 0;
      s.scene('cave:' + Math.round(P.seat.y * 100) + s.tall, cave);
      // Whoever plays, and the horn they call through.
      const hop = over === 'right' && !calm ? Math.abs(Math.sin(g * 6)) * 16 : 0, more = heard < plays && !over, fy = foot - 62 * k - hop, hx = cx + 8 * k, hy = fy + 8 * k, beat = calling ? 1.05 + (calm ? 0 : 0.05 * Math.sin(g * 18)) : more && !calm ? 1 + 0.03 * Math.sin(g * 3.4) : 0.96;
      if (calling && t > BREATH) for (let i = 0; i < 3; i++) { const q = calm ? (i + 0.6) / 3 : (t * 1.1 + i / 3) % 1; s.at(hx + 118 * k, hy - 14 * k, () => { const { g: x } = s; x.strokeStyle = C.cream; x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); x.arc(0, 0, 40 + q * 120, -0.75, 0.5); x.stroke(); }, { alpha: (1 - q) * 0.9 }); }
      s.put(s.face(api.me, 70), cx - 62 * k, fy - 4 * k, { size: k * (1 + air * 0.12), turn: calm ? 0 : Math.sin(g * 1.6) * 0.02 - air * 0.08 }); s.put(horn(), hx, hy, { size: k * beat, turn: -0.14 });
      // How many times it can still be heard, and what to press.
      const ly = foot + 4; if (more && !calling) { s.put(s.piece('listen', [-140, -40, 140, 40], (c) => { c.rect(-130, -36, 260, 72, '#1f7a45', 16, 3).words('Listen', 0, 0, 230, 60, { most: 46, colour: C.cream }); }), cx, ly); if (plays > 1) for (let i = 0, m = Math.min(plays, 5); i < m; i++) if (i < plays - heard) s.put(s.piece('dot', [-8, -8, 8, 8], (c) => c.disc(0, 0, 7.5, C.yellow, 1)), cx + (i - (m - 1) / 2) * 24, ly + 50); }
      const [b, whole] = bits(); strip(s, P.board, b, whole);
      bubbles.forEach((o, i) => {
        o.shake += dt; const H = P.high * s.h - 12;
        if (o.order >= 0 || over) {
          // Its paper goes to bits, and its word goes up to the strip.
          o.q += dt / (calm ? 0.15 : 0.6); if (o.order < 0) { if (o.q < 1) s.put(pill(o, H), o.x, o.y, { alpha: 1 - ease(o.q * 1.6), size: 1 - ease(o.q) * 0.2 }); return; }
          const q = ease(o.q);
          // It sounds twice more, deeper in the cave: smaller and paler each time.
          if (!calm && o.q < 3) for (const n of [2, 1]) { const u = (o.q * 0.6 - ECHO * n) / 0.8; if (u > 0 && u < 1) s.at(o.x + (cx - o.x) * (n === 1 ? 0.35 : 0.65), o.y + (foot - 20 - o.y) * (n === 1 ? 0.45 : 0.8) - u * 14, () => s.words(o.word, 0, 0, o.w, H * 0.6, { most: type, lines: 1, colour: C.cream }), { size: n === 1 ? 0.72 : 0.48, alpha: (n === 1 ? 0.6 : 0.3) * Math.min(1, u * 6, (1 - u) * 2) }); }
          if (o.q < 1) s.put(s.label(o.word, o.w - 20, H * 0.62, { most: type, lines: 1, sh: 2 }), o.x + (s.w / 2 - o.x) * q * 0.7, o.y + (P.board.y * s.h - o.y) * q, { size: 1 - q * 0.4, alpha: clamp((1 - o.q) * 4, 0, 1) }); s.bits(o.x, o.y, o.q * 0.6, { n: 14, r: 120, size: 13, seed: i + 3, colours: [C.teal, C.cream] }); return;
        }
        const seen = heard ? Math.max(echoAt(b0, i, n), o.shake < 0.9 ? 1 : 0) : 0, comes = heard ? clamp(b0 >= 0 ? b0 * 2.4 - i * 0.12 : heard > 1 ? 1 : 0, 0, 1) : 0, rise = ease(calm ? 1 : comes); if (comes <= 0) return; clear = Math.max(clear, seen);
        const sway = calm ? 0 : Math.sin(g * 1.25 + i * 1.7) * 3, sh = shake(o.shake, calm);
        s.at(o.x + sh * 12, o.y + sway + (1 - rise) * 60, () => {
          s.put(pill(o, H), 0, 0); if (seen > 0.01) s.at(0, 0, () => s.words(o.word, 0, 0, o.w - 36, H * 0.72, { most: type, lines: 1 }), { alpha: seen });
          const q = clamp(1 - seen * 2.5, 0, 1); if (q > 0.01) s.at(0, 0, () => { s.g.fillStyle = C.ink; for (const d of [-1, 0, 1]) { s.g.beginPath(); s.g.arc(d * 17, 2, 4.4, 0, 6.2832); s.g.fill(); } }, { alpha: q * 0.7 });
        }, { size: 0.3 + 0.7 * rise, turn: (calm ? 0 : Math.sin(g * 0.9 + i * 2.3) * 0.014) + sh * 0.04 });
      });
      // While every word is quiet: it is not over, and nothing is broken.
      if (!over && heard >= plays && b0 > 1 && clear < 0.12) s.put(s.label('You’ll see the words again soon', s.tall ? 340 : 360, 50, { most: 30, sh: 2, lines: 1 }), cx, ly);
      if (over === 'right') s.bits(cx, foot - 40, party, { n: 34, r: 340 });
      if (calling || t >= 0) say();
    },
  };
  /** The paper a word is on. */
  function pill(o: Bubble, H: number) { return s.piece('pill' + Math.round(o.w), [-o.w / 2, -H / 2, o.w / 2, H / 2], (c) => { const r = Math.min(H / 2, 46); c.rect(-o.w / 2, -H / 2, o.w, H, C.teal, r, 3).rect(-o.w / 2 + 10, -H / 2 + 10, o.w - 20, H - 20, C.cream, r - 9, 1); }); }
}
