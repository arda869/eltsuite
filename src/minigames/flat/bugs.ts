import { allMended, bare, bugOn, bugRowsFor, bugsPlan, chose, crawl, crawlers, huntOf, layOut, mends, sentenceOf, wordsNow, type Crawler, type Hunt } from '../sentences';
import { baseOf, mix, wordsOf, type MiniMark } from '../rules';
import type { Hit, World } from '../world';
import { bloom, grass } from './parts';
import { C, clamp, ease, scatter, settle, shake, tilt, type Cutter, type Sheet } from './sheet';
import { alike, GIVEN } from './written';

// Bug hunt, simple: the sentence lies on one big paper leaf, and paper bugs crawl on its words. A word with a mistake is pressed, and the
// right words are chosen from the small leaves. Where the words, the bugs and the answers are is in sentences.ts, as in the other looks (three/bugs.ts).

type Leaf = { id: string; text: string; was: number; fresh: boolean; w: number; at: [number, number]; to: [number, number]; hit: Hit; shake: number; come: number };
type Insect = { id: string; dye: string; word: number; mistake: number; at: [number, number]; from: [number, number]; q: number; away: number; way: number };
type Pick = { text: string; ok: boolean; hit: Hit; shake: number; off: boolean; come: number };
const PAINT = [C.red, C.yellow, C.teal, C.purple, C.peach, C.wave, C.hot];
/** A leaf that points right, one unit long and high, with its middle here. */
const leafy = (w: number, h: number) => (g: CanvasRenderingContext2D) => { g.moveTo(-w / 2, 0); g.bezierCurveTo(-w * 0.36, -h * 0.62, w * 0.2, -h * 0.68, w / 2, 0); g.bezierCurveTo(w * 0.2, h * 0.68, -w * 0.36, h * 0.62, -w / 2, 0); };
export function bugs(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), PAINTS = mix(PAINT, api.seed), PICK_H = 0.9;
  let hunt: Hunt = { words: [], bugs: [] }, leaves: Leaf[] = [], insects: Insect[] = [], picks: Pick[] = [], paint = new Map<string, string>(), index = 0, mended = 0, said: string[] = [], over: '' | 'right' | 'missed' = '', opened = -1, now = 0, size = 0.05, type = 40, since = 0, sad = 9, mark: MiniMark = {}, ready = false, face = 0;
  const rows = bugRowsFor(words.map((w) => sentenceOf(w.w))), plan = () => bugsPlan(api.zones(), rows), say = () => api.hits(over ? [] : [...leaves.map((q) => q.hit), ...picks.filter((p) => !p.off).map((p) => p.hit)]);
  /** Every word where it stands now. A word that stays moves there; a new one is laid on. */
  const lay = (first = false) => {
    const P = plan(), list = wordsNow(hunt, over ? (1 << hunt.bugs.length) - 1 : mended), l = layOut(list.map((w) => w.text), P.room, P.pad, [size]), old = new Map(leaves.map((q) => [q.id, q]));
    leaves = l.rows.flatMap((row, r) => {
      const total = row.reduce((n, i) => n + l.wide[i], 0), y = P.page.top + P.page.h / 2 + (r - (l.rows.length - 1) / 2) * P.high; let x = 0.5 - total / 2;
      return row.map((i) => {
        const w = l.wide[i], cx = x + w / 2, it = list[i], had = old.get(it.id), to: [number, number] = [cx * s.w, y * s.h], hit: Hit = { id: it.id, label: bare(it.text), x: cx, y, w, h: P.high }; x += w;
        if (had && had.text === it.text && had.w === w) { had.to = to; had.hit = hit; return had; } return { id: it.id, text: it.text, was: it.was, fresh: it.was < 0, w, at: had ? had.at : [...to] as [number, number], to, hit, shake: 9, come: first || had ? 1 : 0 };
      });
    });
    type = alike(s, size * s.w, leaves.map((q) => ({ text: q.text, room: q.w * s.w - 24 })));
  };
  const crowd = (list: Crawler[], first = false) => {
    for (const c of list) { const b = insects.find((q) => q.id === c.id); if (b) { if (b.word !== c.word) { b.word = c.word; b.from = [...b.at]; b.q = 0; } b.mistake = c.mistake; continue; } insects.push({ id: c.id, dye: paint.get(c.id) ?? C.red, word: c.word, mistake: c.mistake, at: [s.w / 2, 0], from: [s.w / 2, 0], q: first ? 9 : 0, away: 0, way: 1 }); }
    for (const b of insects) if (!b.away && !list.some((c) => c.id === b.id)) { b.away = 0.001; b.from = [...b.at]; }
  };
  const open = (k: number) => {
    if (k === opened) return; opened = k; const P = plan().pick;
    picks = k < 0 ? [] : mends(hunt, k, `${api.seed}:${index}`).map((m, i) => ({ text: m.text, ok: m.ok, shake: 9, come: 0, off: said.includes(chose(hunt, k, m.text)), hit: { id: 'o' + i, label: m.text, x: 0.5 + (i % 2 ? P.dx : -P.dx), y: P.y[Math.floor(i / 2)], w: P.w, h: P.h, key: String(i + 1) } }));
    if (k >= 0) api.say(`Choose the right words: ${picks.filter((p) => !p.off).map((p) => p.text).join(', ')}.`); say();
  };
  const load = (i: number, _from: number, m: MiniMark) => {
    ready = true; leaves = []; insects = []; picks = []; opened = -1; index = i; mark = m; hunt = huntOf(words[baseOf(i)]); mended = m.d ?? 0; said = m.w ?? []; over = m.r ? 'right' : m.x ? 'missed' : ''; since = m.t ?? 0; sad = 9; const P = plan();
    // One size of letter for the whole hunt, whatever is put in or taken out.
    size = Math.min(...Array.from({ length: 1 << hunt.bugs.length }, (_, k) => layOut(wordsNow(hunt, k).map((w) => w.text), P.room, P.pad, P.type).size));
    paint = new Map(crawlers(hunt, 0, [], `${api.seed}:${i}`).map((c, n) => [c.id, PAINTS[n % PAINTS.length]])); lay(true); crowd(over ? [] : crawlers(hunt, mended, said, `${api.seed}:${i}`), true); say();
  };
  const press = (id: string) => {
    if (over) return; const p = picks.find((q) => q.hit.id === id && !q.off); if (p) { if (p.ok) api.mended(opened); else api.wrong(chose(hunt, opened, p.text)); return; }
    const leaf = leaves.find((q) => q.id === id); if (!leaf) return; const k = leaf.was < 0 ? -1 : bugOn(hunt, leaf.was, mended); if (k >= 0) { api.sound('tap'); api.steer({ open: k === opened ? -1 : k }); return; }
    // Only a word with a bug on it can be a wrong catch.
    if (leaf.was >= 0 && insects.some((b) => !b.away && b.word === leaf.was)) api.wrong(bare(leaf.text)); else { api.sound('tap'); api.say(`No bug on ${leaf.hit.label}.`); }
  };
  const garden = (c: Cutter) => {
    const { l, t, r, b } = c.all, W = s.w, H = s.h, P = plan().page, y = (P.top + P.h / 2) * H, wide = r - l, tall = b - t; c.fill(C.deep);
    const leaf = (X: number, Y: number, w: number, turn: number, dye: string, vein: string, sh = 2) => c.at(X, Y, () => { const h = w * 0.44; c.cut(leafy(w, h), dye, sh).strip((g) => { g.moveTo(-w * 0.62, 0); g.lineTo(w * 0.4, 0); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) { const q = -w * 0.3 + i * w * 0.17; g.moveTo(q, 0); g.quadraticCurveTo(q + w * 0.06, k * h * 0.16, q + w * 0.13, k * h * 0.3); } }, vein, Math.max(3, w * 0.012), 0); }, { turn });
    // Leaves behind leaves, darker further in.
    for (let i = 0; i < 26; i++) leaf(l + scatter(i) * wide, t + scatter(i + 40) * tall, 300 + scatter(i + 80) * 200, scatter(i + 9) * 6.28, ['#3f7561', C.wood, '#4f8a72'][i % 3], C.deep);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; leaf(W / 2 + Math.cos(a) * wide * 0.5, H / 2 + Math.sin(a) * tall * 0.5, 330, a + 3.14 + tilt(i, 0.5), [C.leaf, C.wood, C.hill][i % 3], C.deep); }
    // The big one the sentence lies on.
    const w = P.w * W, h = P.h * H; c.cut((g) => { g.moveTo(-6, y); g.bezierCurveTo(10, y - h * 0.44, w * 0.06, y - h * 0.5, w * 0.16, y - h * 0.5); g.lineTo(w * 0.82, y - h * 0.5); g.bezierCurveTo(w * 0.98, y - h * 0.5, W + 4, y - h * 0.24, W + 34, y); g.bezierCurveTo(W + 4, y + h * 0.24, w * 0.98, y + h * 0.5, w * 0.82, y + h * 0.5); g.lineTo(w * 0.16, y + h * 0.5); g.bezierCurveTo(w * 0.06, y + h * 0.5, 10, y + h * 0.44, -6, y); }, C.moss, 3);
    c.strip((g) => { g.moveTo(-60, y); g.lineTo(W * 0.98, y); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const q = W * (0.08 + i * 0.145); g.moveTo(q, y); g.quadraticCurveTo(q + 40, y + k * h * 0.2, q + 104, y + k * h * 0.42); } }, C.hill, 7, 0);
    for (let i = 0; i < 9; i++) { const X = l + scatter(i + 200) * wide, Y = i % 2 ? b - 20 - scatter(i) * 70 : H + 40; if (Y > H - 10) { if (i % 3) bloom(c, X, Y, 1.3, [C.red, C.yellow, C.lilac, C.cream][i % 4]); else grass(c, X, Y, 1, C.leaf); } }
    for (const [X, Y, dye] of [[l + 60, 90, C.red], [r - 70, 200, C.yellow], [l + 90, H - 120, C.lilac], [r - 90, H - 90, C.red]] as const) if (X < -40 || X > W + 40) c.at(X, Y, () => { for (let i = 0; i < 7; i++) c.at(0, 0, () => c.disc(0, -34, 17, dye, 1, 27), { turn: i * 0.898 }); c.disc(0, 0, 19, dye === C.yellow ? C.cream : C.yellow, 1); }, { size: 1.1 });
  };
  const bug = (dye: string, step: number) => s.piece(`bug${dye}${step}`, [-58, -52, 84, 52], (c) => {
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const x = -24 + i * 24, d = Math.sin(step * 2.1 + i * 2.1 + k) * 7; c.strip((g) => { g.moveTo(x, k * 22); g.lineTo(x + d - 4, k * 40); g.lineTo(x + d + 2, k * 48); }, C.ink, 5, 0); }
    c.strip('M52-12Q66-20 72-32M52 12Q66 20 72 32', C.ink, 4, 0).disc(73, -33, 5, C.yellow, 0).disc(73, 33, 5, C.yellow, 0).disc(38, 0, 23, C.ink, 1, 26).disc(-8, 0, 45, dye, 2, 36).strip('M-52 0H34', C.ink, 3.4, 0); for (const [x, y] of [[-30, 17], [2, 20], [-30, -17], [2, -20]]) c.disc(x, y, 7.4, C.ink, 0);
    for (const k of [-1, 1]) c.disc(48, k * 12, 8.5, C.cream, 0).disc(51, k * 12, 4, C.ink, 0);
  });
  const wings = () => s.piece('wings', [-70, -60, 30, 60], (c) => { for (const k of [-1, 1]) c.at(6, k * 8, () => c.disc(-32, k * 24, 34, C.cream, 1, 17), { turn: k * -0.4 }); });
  /** Everything stood anew: a phone was turned, or its places have changed. */
  let stood = JSON.stringify(api.zones()); const again = () => { if (!ready) return; const k = opened; load(index, 0, mark); if (k >= 0) open(k); };
  return {
    load, press,
    resize: () => { if (stood === (stood = JSON.stringify(api.zones()))) return; again(); }, shape: () => again(),
    steer: (m) => { const k = (m?.v as { open?: number } | null)?.open ?? -1; if (!over && !(k >= 0 && (mended & (1 << k) || !hunt.bugs[k]))) open(k); },
    change: (m, before) => {
      mark = m; mended = m.d ?? 0; said = m.w ?? [];
      if ((m.n ?? 0) > (before.n ?? 0)) { const last = said.at(-1) ?? '', p = picks.find((q) => opened >= 0 && chose(hunt, opened, q.text) === last), leaf = p ? null : leaves.find((q) => q.shake > 8 && bare(q.text) === last); sad = 0; if (p) { p.shake = 0; p.off = true; } if (leaf) leaf.shake = 0; api.sound('wrong'); api.say(p ? `Not ${p.text}. Try another.` : `${last} is right. Look at the other words.`); }
      if (mended !== (before.d ?? 0)) { if (opened >= 0 && mended & (1 << opened)) open(-1); lay(); api.sound('place'); if (allMended(hunt, mended) && !m.r) { api.right(); return; } }
      if (m.r && !before.r) { over = 'right'; since = m.t ?? now; open(-1); api.sound('word'); void api.read(sentenceOf(words[baseOf(index)].w)); } else if (m.x && !before.x) { over = 'missed'; since = m.t ?? now; open(-1); lay(); api.sound('lost'); }
      crowd(over ? [] : crawlers(hunt, mended, said, `${api.seed}:${index}`)); say();
    },
    tick: (dt, g) => {
      now = g; if (!ready) return; sad += dt; const P = plan(), H = P.high * s.h, k = Math.min(s.w * (s.tall ? 0.092 : 0.066), H * 0.42) / 116; s.scene('garden:' + s.tall + [P.page.top, P.page.h].map((n) => Math.round(n * 100)).join(), garden);
      // Whoever looks for the bugs, with a net, until there is something to choose.
      face += ((picks.length ? 1 : 0) - face) * (1 - Math.exp(-dt * 8));
      if (face < 0.98) { const R = s.tall ? 84 : 74, X = s.w / 2 - 20, Y = s.h * (s.tall ? 0.78 : 0.79) + face * 420 - (over === 'right' && !calm ? Math.abs(Math.sin(g * 6)) * 22 : 0); s.put(s.piece('net', [-60, -190, 80, 130], (c) => { c.at(0, 0, () => { c.rect(-6, -60, 12, 190, C.brick, 5, 1).cut('M-46-116Q-40-20 10-8 50-40 46-116Z', C.cream, 1); for (let i = -2; i < 3; i++) c.strip((q) => { q.moveTo(i * 18, -112); q.lineTo(i * 9 + 4, -24); }, C.off, 2.4, 0); for (let i = 0; i < 3; i++) c.strip((q) => { q.moveTo(-42 + i * 6, -92 + i * 24); q.lineTo(43 - i * 5, -92 + i * 24); }, C.off, 2.4, 0); c.strip((q) => q.ellipse(0, -116, 47, 17, 0, 0, 6.2832), C.yellow, 9, 1); }); }), X + R + 34, Y + 14, { turn: 0.3 + (calm ? 0 : Math.sin(g * 1.7) * 0.06), size: R / 74 }); s.put(s.face(api.me, 78), X, Y, { size: R / 78, turn: shake(sad, calm) * 0.08 }); }
      const wordHigh = H * 0.7;
      leaves.forEach((q, i) => {
        const e = 1 - Math.exp(-(dt || 1) * 9); q.at[0] += (q.to[0] - q.at[0]) * e; q.at[1] += (q.to[1] - q.at[1]) * e; q.shake += dt; q.come = Math.min(1, q.come + dt / (calm ? 0.2 : 0.5));
        const wave = over === 'right' && !calm ? Math.max(0, Math.sin(clamp((g - since) * 5 - i * 0.5, 0, Math.PI))) * 12 : 0, on = q.was < 0 ? -1 : bugOn(hunt, q.was, mended), up = opened >= 0 && on === opened, W = q.w * s.w - 7, new0 = q.fresh, fill = up ? '#fbdf9b' : new0 ? (over === 'missed' ? '#fbe6bd' : '#d3ecc9') : C.cream;
        s.put(s.piece(['word', q.text, Math.round(W), fill, Math.round(type)].join('|'), [-W / 2, -wordHigh / 2, W / 2, wordHigh / 2], (c) => { c.rect(-W / 2, -wordHigh / 2, W, wordHigh, fill, 7, up ? 3 : 1).words(q.text, 0, 0, W - 10, wordHigh, { most: type, lines: 1, colour: new0 && over === 'missed' ? GIVEN : C.ink }); }), q.at[0] + shake(q.shake, calm) * 12, q.at[1] - wave - (up ? 4 : 0) + H * 0.06, { size: (calm ? 1 : settle(q.come) || 0.01) * (up && !calm ? 1.03 + 0.012 * Math.sin(g * 5) : 1), turn: tilt(q.was + 3 + i, 0.012) });
      });
      for (const b of insects) {
        if (b.away) { b.away += dt / (calm ? 0.4 : 1.5); const q = b.away; if (q >= 1) continue; const X = b.from[0] + (calm ? 0 : Math.sin(q * 5) * 60) + q * 200 * (b.from[0] < s.w / 2 ? -1 : 1), Y = b.from[1] - q * q * 700; s.put(wings(), X, Y, { size: k * 1.2, turn: -1.3, sy: calm ? 1 : 0.7 + Math.sin(g * 40) * 0.3 }); s.put(bug(b.dye, 0), X, Y, { size: k * (1 + q * 0.4), turn: -1.3, alpha: calm ? 1 - q : 1 }); continue; }
        const leaf = leaves.find((q) => q.was === b.word); if (!leaf) continue;
        const c = crawl(b.id, api.seed, calm ? 0 : g), run = Math.max(0, leaf.w * s.w * 0.5 - s.w * (s.tall ? 0.05 : 0.036)), held = opened >= 0 && b.mistake === opened, aim: [number, number] = [leaf.to[0] + (held ? 0 : c.x * run * 0.9), leaf.to[1] - H * (0.355 + 0.03 * c.y)];
        b.q += dt / (calm ? 0.25 : 0.95); const q = ease(b.q), fly = b.q < 1, up = Math.sin(q * Math.PI); b.at = [b.from[0] + (aim[0] - b.from[0]) * q, b.from[1] + (aim[1] - b.from[1]) * q - (calm ? 0 : up * 60)]; const way = c.turn >= 0 ? 1 : -1; b.way += (way - b.way) * (1 - Math.exp(-dt * 9)); const sx = fly ? 1 : Math.abs(b.way) < 0.12 ? 0.12 * way : b.way;
        if (fly) s.put(wings(), b.at[0], b.at[1], { size: k * 1.2, sy: 0.8 + Math.sin(g * 40) * 0.2 }); s.put(bug(b.dye, calm || fly ? 0 : Math.floor(g * (held ? 14 : 8)) % 3), b.at[0], b.at[1], { size: k * (1 + up * 0.2), sx, turn: held && !calm ? Math.sin(g * 22) * 0.1 : 0 });
      }
      picks.forEach((p, i) => {
        p.shake += dt; p.come = Math.min(1, p.come + dt / (calm ? 0.01 : 0.4 + i * 0.06)); const out = p.off ? clamp((p.shake - 0.5) * 3, 0, 1) : 0; if (p.off && (p.shake > 8 || out >= 1)) return;
        const w = p.hit.w * s.w - 6, h = p.hit.h * s.h * PICK_H, how = p.off ? 'wrong' : 'plain'; s.put(s.piece(['pick', i % 2, Math.round(w)].join('|'), [-w / 2, -h / 2, w / 2, h / 2], (c) => { const f = i % 2 ? -1 : 1; c.at(0, 0, () => c.cut((q) => { q.moveTo(-w / 2, 0); q.bezierCurveTo(-w * 0.47, -h * 0.5, -w * 0.36, -h * 0.5, -w * 0.3, -h * 0.5); q.lineTo(w * 0.28, -h * 0.5); q.bezierCurveTo(w * 0.38, -h * 0.5, w * 0.46, -h * 0.3, w / 2, 0); q.bezierCurveTo(w * 0.46, h * 0.3, w * 0.38, h * 0.5, w * 0.28, h * 0.5); q.lineTo(-w * 0.3, h * 0.5); q.bezierCurveTo(-w * 0.36, h * 0.5, -w * 0.47, h * 0.5, -w / 2, 0); }, '#a8c66c', 3).strip((q) => { q.moveTo(-w / 2 + 12, 0); q.lineTo(w / 2 - 14, 0); for (let n = 0; n < 5; n++) for (const e of [-1, 1]) { const x = -w * 0.34 + n * w * 0.15; q.moveTo(x, 0); q.quadraticCurveTo(x + 14, e * h * 0.2, x + 34, e * h * 0.42); } }, '#86a84f', 5, 0), { sx: f }); }), p.hit.x * s.w, p.hit.y * s.h + (calm ? 0 : (1 - settle(p.come)) * 260), { size: 1 - out });
        s.put(s.label(p.text, w * 0.82, h * 0.66, { how, most: s.tall ? 58 : 62, lines: 2, sh: 1 }), p.hit.x * s.w + shake(p.shake, calm) * 12, p.hit.y * s.h + (calm ? 0 : (1 - settle(p.come)) * 260), { size: 1 - out, turn: tilt(i + 1, 0.014) });
      });
      if (over === 'right') s.bits(s.w / 2, s.h * 0.35, g - since, { n: 36, r: 380 });
    },
  };
}
