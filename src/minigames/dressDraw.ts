import type { JSONContent } from '@tiptap/core';
import { highlightBg } from '../editor/Highlight';
import { TONES } from '../editor/Prosody';
import { textColor } from '../lib/textColours';
import { wardrobeOf, type Dress, type Wardrobe } from './dress';
import { lum, readable, type Hand } from './hands';
import type { MiniGame } from './model';

// Draws dressed words and pictures on a canvas: the one place that does it, for the signs of the 3D worlds (kit.ts, classic.ts) and the
// papers of the simple look (sheet.ts). A world goes on saying plain words. Where those words have formatting or a
// picture, what is drawn is this. The marks are the ones a lesson shows (extras.css), at the size of the sign.
// Loaded only for a game that has some.

const IPA = '"Noto Sans", "Charis SIL", "Doulos SIL", "Lucida Sans Unicode", "Segoe UI", sans-serif', LABEL = 'Karla, sans-serif';
export type How = { hand: Hand; ink: string; /** All of it in the ink alone, as on a sign that is out of the game. */ flat?: boolean; lines?: number; /** The largest the words may be. */ most?: number; struck?: boolean };

// One piece of a line: a part of a word in one style, or a space.
type Bit = { t: string; w: number; size: number; marks: JSONContent['marks'] & object; node?: JSONContent; gap?: true };
type Line = { bits: Bit[]; w: number };
const has = (b: Bit, m: string) => b.marks.find((x) => x.type === m)?.attrs ?? (b.marks.some((x) => x.type === m) ? {} : null);
const ruler = document.createElement('canvas').getContext('2d')!;
const measure = (t: string, font: string) => { ruler.font = font; return ruler.measureText(t).width / 100; };
const boldly = (b: Bit) => !!has(b, 'bold') || ['size', 'caps'].includes(String(has(b, 'sstress')?.s)) && has(b, 'sstress')!.l !== 'weak';
const fontOf = (b: Bit, hand: Hand, size: number) => (b.node?.type === 'ipa' ? `400 ${size}px ${IPA}` : hand.css(size, boldly(b), !!has(b, 'italic'), false));
/** This hand for these words: with some of them bold, the others stand back. */
const handFor = (nodes: JSONContent[], hand: Hand): Hand => (nodes.some((n) => n.marks?.some((m) => m.type === 'bold' || (m.type === 'sstress' && /size|caps/.test(m.attrs?.s))) || (n.type === 'stress' && n.attrs!.style !== 'box')) ? { ...hand, css: (n, b, i) => hand.css(n, b, i, true) } : hand);
/** The line in words, each a few bits that stay together. */
function wordsIn(nodes: JSONContent[], hand: Hand): Bit[][] {
  const out: Bit[][] = [[]], put = (b: Omit<Bit, 'w' | 'marks'> & { marks?: Bit['marks'] }) => {
    const bit: Bit = { w: 0, ...b, marks: b.marks ?? [] }; bit.w = bit.gap ? 1.5 : bit.node && bit.node.type !== 'ipa' ? bit.w : measure(bit.t, fontOf(bit, hand, 100)) * bit.size; out[out.length - 1].push(bit); return bit;
  };
  for (const n of nodes) {
    const a = n.attrs ?? {};
    if (n.type === 'ipa') put({ t: `/${a.text}/`, size: 0.92, node: n });
    else if (n.type === 'stress') (a.syllables as string[]).forEach((s, i) => { const on = i === a.stressed; put({ t: s, size: on && a.style === 'big' ? 1.18 : 1, marks: on ? [...(a.style === 'box' ? [] : [{ type: 'bold' }]), ...(a.style === 'box' ? [{ type: 'square' }] : [])] : [] }); });
    else if (n.type === 'sym') { const b = put({ t: a.text, size: 0.72, node: n }); b.w = a.shape === 'mont' ? 0.95 : Math.max(a.shape === 'plain' ? 0 : 1.05, measure(a.text, `600 100px ${LABEL}`) * 0.72 + (a.shape === 'plain' ? 0 : 0.5)) + 0.1; } else if (n.type === 'plink') put({ t: '', size: 1, node: n }).w = a.k === 'pause' || a.k === 'stop' ? 0.75 : 0.42;
    else (n.text ?? '').split(/(\s+|_{2,}|\uE000|…(?=\s|$|[.,?;:]))/).forEach((t) => {
      if (!t) return;
      if (/^\s/.test(t)) { put({ t: ' ', size: 1, marks: n.marks }); out.push([]); return; }
      const ss = n.marks?.find((m) => m.type === 'sstress')?.attrs, up = ss?.s === 'caps' && ss.l !== 'weak';
      if (/^(_{2,}|\uE000|…)$/.test(t)) put({ t: '', size: 1, gap: true, marks: n.marks }); else put({ t: up ? t.toUpperCase() : t, size: ss?.s === 'size' ? (ss.l === 'strong' ? 1.22 : ss.l === 'main' ? 1.4 : 0.8) : ss?.l === 'weak' && ss.s !== 'dot' && ss.s !== 'underline' ? 0.87 : 1, marks: n.marks });
    });
  }
  return out.filter((w) => w.length);
}
const wide = (words: Bit[][]) => { const all = words.flat(), end = all[all.length - 1]; return all.reduce((n, b) => n + b.w, 0) - (end?.t === ' ' ? end.w : 0); };
/** In n lines that come out as even as they can be. */
function broken(words: Bit[][], n: number): Bit[][][] {
  if (n < 2 || words.length < 2) return [words]; let best: Bit[][][] = [], least = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) { const out = [words.slice(0, i), ...broken(words.slice(i), n - 1)], w = Math.max(...out.map(wide)); if (w < least) { least = w; best = out; } }
  return best;
}
/** Room over and under a line, in parts of its size, for what its marks draw there. */
function room(bits: Bit[]) {
  let up = 0, down = 0;
  for (const b of bits) {
    const g = has(b, 'glabel'), s = has(b, 'sstress'), k = has(b, 'speechSound');
    if (g) { if (g.at === 'above') up = Math.max(up, 0.95); else if (g.at === 'below') down = Math.max(down, 0.95); }
    if (s?.s === 'dot') up = Math.max(up, 0.45); if (s?.s === 'underline') down = Math.max(down, 0.16);
    if (has(b, 'inton')) up = Math.max(up, 0.75); if (k && k.k !== 'drop') up = Math.max(up, 0.7);
    if (b.marks.some((m) => m.type === 'square')) up = Math.max(up, 0.4); if (has(b, 'underline')) down = Math.max(down, 0.1);
    if (b.node?.type === 'plink' && b.node.attrs!.k !== 'pause') { if (b.node.attrs!.s === 'over') up = Math.max(up, 0.5); else down = Math.max(down, 0.3); if (/^[jwr]$/.test(b.node.attrs!.k)) up = Math.max(up, 0.75); }
    if (b.size > 1.1) up = Math.max(up, b.size - 1);
  }
  return { up, down };
}
const STEP = 1.14;
type Laid = { lines: Line[]; size: number; up: number; down: number };
function lay(nodes: JSONContent[], w: number, h: number, how: How): Laid {
  const words = wordsIn(nodes, handFor(nodes, how.hand)), { up, down } = room(words.flat()), high = STEP + up + down, of = (l: Bit[][][]) => Math.min(how.most ?? 999, w / Math.max(0.01, ...l.map(wide)), h / (l.length * high));
  let best = [words], size = of(best);
  for (let n = 2; n <= Math.min(how.lines ?? 3, words.length, words.length > 16 ? 2 : 9); n++) { const l = broken(words, n), s = of(l); if (s > size * 1.12) { best = l; size = s; } }
  return { lines: best.map((l) => { const bits = l.flat(); if (bits[bits.length - 1]?.t === ' ') bits.pop(); return { bits, w: wide(l) }; }), size, up, down };
}

const paths = new Map<string, Path2D>(), path = (d: string) => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };
const TONE = Object.fromEntries(TONES.map((t) => [t.k, t.d]));
const CURVES: Record<string, string> = { rise: 'M1 18C50 18 76 14 99 2', fall: 'M1 2C50 2 76 6 99 18', fallrise: 'M1 3C30 22 70 22 99 2', risefall: 'M1 17C30 -2 70 -2 99 18', level: 'M1 10H99' };
/** The coloured shapes some teachers use for the kinds of word, on a square of 24. */
const MONT: Record<string, [string, string]> = {
  noun: ['M12 3.5L21 20H3z', '#2f2e2d'], verb: ['M3.5 12a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0z', '#b4483c'], adjective: ['M12 7l6.500 11h-13z', '#2f4e7a'], adverb: ['M6.500 12a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0-11 0z', '#d7863e'],
  article: ['M12 9l4.500 8h-9z', '#7aa5c8'], pronoun: ['M12 5l7.500 13h-15z', '#6f4b8b'], preposition: ['M3.500 17Q12 1 20.500 17Q12 9.500 3.500 17z', '#4f7a55'], conjunction: ['M5 10.500h14v3.200h-14z', '#c97a95'],
};
function mont(g: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, flat?: string) { const [d, c] = MONT[name] ?? MONT.adverb; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.fillStyle = flat ?? c; g.fill(path(d)); g.restore(); }

/** Words with their marks, in the middle of a box round this point. */
function write(g: CanvasRenderingContext2D, nodes: JSONContent[], x: number, y: number, w: number, h: number, how: How) {
  const { lines, size: S, up, down } = lay(nodes, w, h, how), { ink, flat } = how, hand = handFor(nodes, how.hand), accent = flat ? ink : readable(hand.accent, ink), high = (STEP + up + down) * S, tint = (c: string) => (flat ? ink : readable(c === 'var(--accent-text)' ? accent : c, ink));
  g.save(); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineCap = 'round'; g.lineJoin = 'round';
  const text = (t: string, X: number, Y: number, font: string, colour: string, centre = false) => { g.font = font; g.fillStyle = colour; g.textAlign = centre ? 'center' : 'left'; g.fillText(t, X, Y); };
  lines.forEach((l, n) => {
    const top = y - (lines.length * high) / 2 + n * high, Y = top + (up + STEP * 0.5 + 0.31) * S, at: number[] = []; let X = x - (l.w * S) / 2;
    for (const b of l.bits) { at.push(X); X += b.w * S; } at.push(X);
    /** Every stretch of the line that has this mark, all of it the same. */
    const each = (type: string, draw: (a: number, b: number, attrs: Record<string, unknown>, last: boolean) => void) => { for (let i = 0; i < l.bits.length;) { const a = has(l.bits[i], type); if (!a) { i++; continue; } const same = JSON.stringify(a); let k = i + 1; while (k < l.bits.length && JSON.stringify(has(l.bits[k], type)) === same) k++; const more = k === l.bits.length && n + 1 < lines.length && JSON.stringify(has(lines[n + 1].bits[0], type)) === same; draw(at[i], at[l.bits[k - 1].t === ' ' && k - 1 > i ? k - 1 : k], a, !more); i = k; } };
    // Under the words.
    if (!flat) {
      each('highlight', (a, b, m) => { g.fillStyle = highlightBg(String(m.color)); if (lum(ink) > 0.4) g.globalAlpha = 0.3; g.beginPath(); g.roundRect(a - 0.05 * S, Y - 0.86 * S, b - a + 0.1 * S, 1.12 * S, 0.12 * S); g.fill(); g.globalAlpha = 1; });
      each('glabel', (a, b, m) => { g.fillStyle = m.tone === 'accent' ? accent : ink; g.globalAlpha = 0.12; g.fillRect(a - 0.04 * S, Y - 0.84 * S, b - a + 0.08 * S, 1.08 * S); g.globalAlpha = 1; });
      each('sstress', (a, b, m) => { if (m.s === 'box' && m.l === 'main') { g.fillStyle = accent; g.globalAlpha = 0.16; g.fillRect(a, Y - 0.84 * S, b - a, 1.08 * S); g.globalAlpha = 1; } });
    }
    l.bits.forEach((b, i) => {
      const X = at[i], z = S * b.size, node = b.node, a = node?.attrs ?? {}, c = has(b, 'textColor'), k = has(b, 'speechSound');
      if (b.gap) { g.fillStyle = ink; g.fillRect(X + 0.06 * S, Y + 0.08 * S, (b.w - 0.12) * S, Math.max(2, 0.07 * S)); return; }
      if (node?.type === 'sym') {
        const mid = X + (b.w * S) / 2, my = Y - 0.32 * S, tone = a.tone === 'ink' || flat ? ink : a.tone === 'accent' ? accent : tint(textColor(a.tone) ?? ink);
        if (a.shape === 'mont') { mont(g, a.text, mid, my, 0.9 * S, flat ? ink : undefined); return; }
        if (a.shape !== 'plain') { const W = (b.w - 0.1) * S, H = 1.02 * S; g.strokeStyle = tone; g.lineWidth = Math.max(1.5, 0.06 * S); g.beginPath(); g.roundRect(mid - W / 2, my - H / 2, W, H, a.shape === 'box' ? 0.2 * S : H / 2); g.stroke(); }
        text(a.text, mid, my + 0.25 * S, `600 ${0.72 * S}px ${LABEL}`, tone, true); return;
      }
      if (node?.type === 'plink') {
        if (a.k === 'pause' || a.k === 'stop') { text(a.k === 'stop' ? '||' : '|', X + (b.w * S) / 2, Y, `700 ${S}px ${LABEL}`, accent, true); return; }
        const over = a.s === 'over', A = X - 0.22 * S, B = X + (b.w + 0.22) * S, q = over ? Y - 0.9 * S : Y + 0.12 * S; g.strokeStyle = accent; g.lineWidth = Math.max(1.6, 0.075 * S); g.beginPath(); g.moveTo(A, q); g.quadraticCurveTo((A + B) / 2, q + (over ? -0.42 : 0.42) * S, B, q); g.stroke();
        if (/^[jwr]$/.test(a.k)) text(`/${a.k}/`, (A + B) / 2, Y - (over ? 1.2 : 0.95) * S, `600 ${0.6 * S}px ${IPA}`, accent, true); return;
      }
      if (!b.t.trim()) return;
      const main = has(b, 'sstress'), colour = c ? tint(textColor(String(c.color)) ?? ink) : main?.s === 'size' && main.l === 'main' ? accent : ink;
      if (k?.k === 'drop' || (main?.l === 'weak' && main.s !== 'dot')) g.globalAlpha = 0.65;
      text(b.t, X, Y, fontOf(b, hand, z), colour);
      if (hand.round && boldly(b)) { g.strokeStyle = colour; g.lineWidth = z * hand.round; g.strokeText(b.t, X, Y); }
      g.globalAlpha = 1;
    });
    // Over and under them.
    const under = (a: number, b: number, d: number, thick: number, colour: string) => { g.fillStyle = colour; g.fillRect(a, Y + d * S, b - a, Math.max(1.5, thick * S)); };
    each('underline', (a, b) => under(a, b, 0.12, 0.07, ink)); each('strike', (a, b) => under(a, b, -0.27, 0.07, ink));
    each('square', (a, b) => { const q = 0.36 * S; g.strokeStyle = accent; g.lineWidth = Math.max(1.5, 0.07 * S); g.strokeRect((a + b) / 2 - q / 2, Y - 1.24 * S, q, q); });
    each('sstress', (a, b, m) => {
      const mid = (a + b) / 2;
      if (m.s === 'dot') { const r = m.l === 'main' ? 0.17 : m.l === 'weak' ? 0.1 : 0.15; g.beginPath(); g.arc(mid, Y - 1.06 * S, r * S, 0, 6.2832); if (m.l === 'weak') { g.strokeStyle = accent; g.lineWidth = Math.max(1.2, 0.05 * S); g.stroke(); } else { g.fillStyle = accent; g.fill(); if (m.l === 'main') { g.strokeStyle = accent; g.lineWidth = Math.max(1.2, 0.05 * S); g.beginPath(); g.arc(mid, Y - 1.06 * S, 0.25 * S, 0, 6.2832); g.stroke(); } } } else if (m.s === 'underline') {
        if (m.l === 'weak') { g.strokeStyle = accent; g.lineWidth = Math.max(1.5, 0.08 * S); g.setLineDash([0.01, 0.16 * S]); g.beginPath(); g.moveTo(a, Y + 0.2 * S); g.lineTo(b, Y + 0.2 * S); g.stroke(); g.setLineDash([]); } else { under(a, b, 0.14, 0.08, accent); if (m.l === 'main') under(a, b, 0.27, 0.08, accent); }
      } else if (m.s === 'caps' && m.l === 'main') under(a, b, 0.12, 0.1, accent);
      else if (m.s === 'box' && m.l !== 'weak') { g.strokeStyle = accent; g.lineWidth = Math.max(1.5, 0.07 * S); g.beginPath(); g.roundRect(a, Y - 0.84 * S, b - a, 1.08 * S, 0.14 * S); g.stroke(); }
    });
    each('speechSound', (a, b, m) => {
      if (m.k === 'drop' && m.s === 'bracket') { text('(', a - 0.16 * S, Y, `400 ${S}px ${LABEL}`, accent); text(')', b - 0.06 * S, Y, `400 ${S}px ${LABEL}`, accent); } else if (m.k !== 'schwa') under(a, b, -0.27, 0.09, accent);
      if (m.k !== 'drop') text(m.k === 'schwa' ? 'ə' : `/${m.to}/`, (a + b) / 2, Y - 0.92 * S, `600 ${(m.k === 'schwa' ? 0.72 : 0.6) * S}px ${IPA}`, accent, true);
    });
    each('inton', (a, b, m, last) => {
      g.save(); g.strokeStyle = accent;
      if (m.s === 'arrow') { if (last) { const k = (1.0 * S) / 20; g.translate(b - 0.75 * S, Y - 1.62 * S); g.scale(k, k); g.lineWidth = 2.2; g.stroke(path(TONE[String(m.t)] ?? TONE.fall)); } } else { const W = b - a, H = 0.5 * S; const p = new Path2D(); p.addPath(path(CURVES[String(m.t)] ?? CURVES.fall), new DOMMatrix([W / 100, 0, 0, H / 20, a, Y - 1.5 * S])); g.lineWidth = Math.max(1.6, 0.075 * S); g.stroke(p); }
      g.restore();
    });
    each('glabel', (a, b, m) => {
      const tone = m.tone === 'accent' ? accent : m.tone === 'soft' && !flat ? readable('#8f8f8c', ink) : ink, mid = (a + b) / 2, above = m.at === 'above', t = String(m.text), line = above ? Y - 0.86 * S : Y + 0.26 * S; if (m.at === 'inline') { under(a, b, 0.2, 0.08, tone); return; }
      g.strokeStyle = tone; g.lineWidth = Math.max(1.5, 0.07 * S); g.beginPath(); g.moveTo(a, line); g.lineTo(b, line); g.moveTo(mid, line); g.lineTo(mid, line + (above ? -0.16 : 0.16) * S); g.stroke();
      const cy = line + (above ? -0.5 : 0.5) * S; if (m.shape === 'mont') { mont(g, t, mid, cy, 0.72 * S, flat ? ink : undefined); return; }
      const f = `700 ${0.46 * S}px ${LABEL}`; g.font = f; const W = Math.max(0.68 * S, g.measureText(t).width + 0.34 * S), H = 0.68 * S;
      if (m.shape !== 'plain') { g.fillStyle = lum(ink) > 0.4 ? '#241f1c' : '#fffdf8'; g.beginPath(); g.roundRect(mid - W / 2, cy - H / 2, W, H, m.shape === 'box' ? 0.16 * S : H / 2); g.fill(); g.lineWidth = Math.max(1.4, 0.055 * S); g.stroke(); }
      text(t, mid, cy + 0.165 * S, f, tone, true);
    });
    if (how.struck) under(x - (l.w * S) / 2 - 3, x + (l.w * S) / 2 + 3, -0.27, 0.06, ink);
  });
  g.restore();
}

/** All of a picture, as large as fits, in the middle of a box round this point, with soft corners. */
function show(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, faint?: boolean) {
  const k = Math.min(w / img.width, h / img.height), W = img.width * k, H = img.height * k; g.save(); if (faint) g.globalAlpha *= 0.45; g.beginPath(); g.roundRect(x - W / 2, y - H / 2, W, H, Math.min(W, H) * 0.07); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(img, x - W / 2, y - H / 2, W, H); g.restore();
}

/** What a world asks before it draws words. */
export type Dresser = {
  look: Wardrobe;
  /** Draws these words in a box round a point, where they are dressed. False: they are plain, and the world writes them itself.
   * side: whose words they are, where both can be on a sign. pic: the game shows this picture with them now (Odd one out). */
  draw: (g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, how: How, pic?: HTMLImageElement | null) => boolean;
  /** Whether they are. */
  has: (text: string) => boolean;
  /** The part of a box this wide that they fill, for a paper cut to its words. */
  wide: (text: string, w: number, h: number, how: How) => number;
};
export function dresser(look: Wardrobe, pics: Map<string, HTMLImageElement>): Dresser {
  // Words that wait until the item is over are never on a sign.
  const of = (text: string) => { const d = look.any(text); return d && !d.late ? d : undefined; }, pictureOf = (d: Dress, given?: HTMLImageElement | null) => given ?? (d.given ? null : (d.pic && pics.get(d.pic)) || null);
  const plain = (text: string): JSONContent[] => [{ type: 'text', text }];
  return {
    look, has: (text) => !!of(text),
    draw: (g, text, x, y, w, h, how, given) => {
      const d = of(text), img = d ? pictureOf(d, given) : null; if (!d || (!img && !d.nodes)) return false;
      if (!img) { write(g, d.nodes!, x, y, w, h, how); return true; }
      if (d.only || !text.trim()) { show(g, img, x, y, w, h * 1.12, how.struck || how.flat); return true; }
      // A wide sign has its picture beside the words, any other over them.
      const nodes = d.nodes ?? plain(text);
      if (w / h > 1.9) { const pw = Math.min(h * 1.12 * (img.width / img.height), w * 0.42), gap = w * 0.035, rest = w - pw - gap, { lines, size } = lay(nodes, rest, h, how), tw = Math.min(rest, Math.max(...lines.map((l) => l.w)) * size), left = x - (pw + gap + tw) / 2; show(g, img, left + pw / 2, y, pw, h * 1.12, how.struck || how.flat); write(g, nodes, left + pw + gap + tw / 2, y, tw * 1.002, h, how); } else { const ph = h * 0.68; show(g, img, x, y - h / 2 + ph / 2, w, ph, how.struck || how.flat); write(g, nodes, x, y + h / 2 - (h * 0.27) / 2, w, h * 0.27, { ...how, lines: Math.min(2, how.lines ?? 2) }); }
      return true;
    },
    wide: (text, w, h, how) => { const d = of(text), img = d ? pictureOf(d) : null; if (!d) return w; const nodes = d.nodes ?? plain(text); if (img && d.only) return Math.min(w, (h * 1.12 * img.width) / img.height); const pw = img && w / h > 1.9 ? Math.min(h * 1.12 * (img.width / img.height), w * 0.42) + w * 0.035 : 0, { lines, size } = lay(nodes, w - pw, img && !pw ? h * 0.27 : h, how); return Math.min(w, pw + Math.max(...lines.map((l) => l.w)) * size); },
  };
}

const loaded = (url: string) => new Promise<HTMLImageElement | null>((yes) => { if (!url) { yes(null); return; } const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => yes(i); i.onerror = () => yes(null); i.src = url; window.setTimeout(() => yes(null), 8000); });
/** Everything a game's worlds need to draw its dressed words: the pictures here, and the typefaces they are written in. Nothing for a plain game. */
export async function dressFor(game: MiniGame, look: 'young' | 'adult' | 'simple', picture: (src: string) => Promise<string>): Promise<Dresser | null> {
  const w = wardrobeOf(game); if (!w) return null;
  const faces = look === 'simple' ? ['400 40px Fraunces', '600 40px Fraunces', 'italic 400 40px Fraunces'] : look === 'adult' ? ['400 40px Karla', '800 40px Karla', 'italic 400 40px Karla'] : [], pics = new Map<string, HTMLImageElement>();
  // A picture on a sign: a clue's own is on the plate, not in the world.
  await Promise.all([...[...faces, '700 40px Karla', '600 40px Karla'].map((f) => document.fonts?.load(f).catch(() => null)), document.fonts?.load(`400 40px ${IPA}`, 'ʃə').catch(() => null), ...w.pics.map((src) => picture(src).then(loaded).then((i) => { if (i) pics.set(src, i); }, () => {}))]);
  return dresser(w, pics);
}
