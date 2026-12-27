// Texts that look like the real thing (an article, a menu, an email…) and boxes in a text, on a slide: the words
// stay words a teacher can change, in the box's own colours (look.ts), laid out as ReadingFrame.tsx and TextBox.tsx
// have them. The display letters of a headline or a masthead are the slide's own serif, in bold.
import { besidePhoto } from '../lib/pictureCredits';
import type { Block, Run } from '../lib/worksheet';
import { boxWords, colsOf, headType, moreOf, ratingOf, type ReadingStyle } from '../editor/readingLooks';
import { mix, px, type El, type Para, type TR, type Theme } from './deck';
import { hand, heightOf, widest, type Mode } from './text';
import { boxed, disc, drawStack, gallery, inColumns, indented, kicker, leadOf, near, PAPER, paraOf, plainRuns, say, small, stackH, stars, textEls, words, type At, type Ctx, type Unit } from './pieces';
import { unitsOf } from './units';

type Callout = Extract<Block, { kind: 'callout' }>;
type P = Extract<Block, { kind: 'p' }>;
export const toneOf = (th: Theme, key: unknown) => th.look.tones[String(key)] ?? th.look.tones.grey;

/** A photo that fills its place, cut at the edges as in the lesson. round: a circle. */
function photo(c: Ctx, src: unknown, alt: unknown, at: At, round = false): El[] {
  const got = c.pics[String(src ?? '')];
  if (!got?.data || !got.w || !got.h) return [];
  const want = at.w / at.h, has = got.w / got.h, cutX = has > want ? (1 - want / has) / 2 : 0, cutY = has < want ? (1 - has / want) / 2 : 0;
  return [{ k: 'pic', name: 'Photo', ...at, data: got.data, alt: String(alt ?? '') || 'Photo', crop: [cutX, cutY, cutX, cutY], ...(round ? { radius: 99 } : {}) }];
}
const hasPhoto = (c: Ctx, src: unknown) => !!src && !!c.pics[String(src)]?.data;
/** Something with a height of its own and nothing to answer. */
const fixed = (h: Unit['h'], draw: Unit['draw'], more: Partial<Unit> = {}): Unit => ({ kind: 'text', gap: 0.5, h, draw, ...more });
const rule = (c: Ctx, color: string, lw: number, gap = 0.4, w?: number): Unit => fixed(() => 0.03, (size, at) => [{ k: 'line', name: 'Rule', x1: at.x, y1: at.y + 0.01, x2: at.x + (w ? w * px(c.th, size) : at.w), y2: at.y + 0.01, color, lw }], { gap, keep: true });
/** Words placed by their own look: a kicker, a headline, a chip. */
const line = (paras: (size: number) => Para[], more: Partial<Unit> = {}, box?: (size: number, th: Theme) => Partial<Extract<El, { k: 'text' }>>): ((c: Ctx) => Unit) => (c) =>
  fixed((size, w) => heightOf(paras(size), w - (box ? 14 * px(c.th, size) : 0)) + (box ? 6 * px(c.th, size) : 0), (size, at) => { const p = paras(size), P = px(c.th, size); return textEls('Text', p, box ? { ...at, w: Math.min(at.w, widest(p) + 20 * P) } : at, c.th, box ? { ...box(size, c.th), valign: 'middle', pad: [0, 7 * P, 0, 7 * P] } : {}); }, { keep: true, ...more });
const headline = (c: Ctx, t: string, k: number, o: Partial<TR> & { align?: Para['align']; caps?: boolean } = {}): Unit => { const { caps, ...look } = o; return line((s) => [{ ...say(c.th, caps ? t.toUpperCase() : t, Math.round(s * k), { face: c.th.read, bold: true, ...look }), lead: Math.round(s * k * 1.14) }], { gap: 0.35 })(c); };
const chipLine = (c: Ctx, t: string, fill: string): Unit => line((s) => [{ ...kicker(c.th, t, s, '#ffffff'), align: 'center' }], {}, () => ({ fill }))(c);
const small1 = (c: Ctx, t: string, more: Partial<Unit> = {}): Unit => line((s) => [say(c.th, t, small(s, 0.76), { color: c.th.soft })], { gap: 0.5, ...more })(c);

/** An element of a page: what it is drawn on. */
type Frame = NonNullable<Parameters<typeof boxed>[3]>;
const SHEET: Frame = { pad: [22, 24], radius: 0 };

/** One of the looks of a reading text, as pieces: a long one goes on to the next slide on the same page. */
export function readingUnits(c: Ctx, b: Callout, inner: Unit[]): Unit[] {
  const { th } = c, a = b.box!, style = b.style as ReadingStyle, m = moreOf(a), tone = toneOf(th, a.tone), said = boxWords(a), deep = tone.deep, type = headType(style, m), caps = type === 'bold';
  const label = String(a.label ?? '').trim(), meta = String(a.meta ?? '').trim(), txt = (v: unknown) => String(v ?? '').trim(), sheet: Frame = { ...SHEET, fill: th.card, line: th.hair };
  const cols = (n: number, rule1?: string) => (n > 1 && inner.every((u) => u.paras) && inner.reduce((k, u) => k + (u.chars ?? 0), 0) > 260 ? [inColumns(c, inner, n, { rule: rule1 })] : inner);
  const credit = [m.byline, hasPhoto(c, a.src) && besidePhoto(m.credit)].filter(Boolean).join('     ');
  switch (style) {
    case 'feature': {
      const has = hasPhoto(c, a.src), title = (s: number, w: number) => { const k = [1.9, 1.6, 1.4, 1.2].find((x) => heightOf([say(th, label, s * x, { face: th.read, bold: true })], w) <= (s * x * 2.7) / 72) ?? 1.2; return [{ ...say(th, caps ? label.toUpperCase() : label, Math.round(s * k), { face: th.read, bold: true, color: has ? '#ffffff' : th.ink }), lead: Math.round(s * k * 1.1) }]; };
      const hero = has ? fixed((s) => s * 9 / 72, (s, at) => {
        const P = px(th, s), pad = 24 * P, t = label ? title(s, at.w - pad * 2) : [], th1 = t.length ? heightOf(t, at.w - pad * 2) : 0, chipH = meta ? 26 * P : 0, y = at.y + at.h - th1 - 16 * P;
        return [...photo(c, a.src, m.alt, at), { k: 'shape', name: 'Shade', shape: 'rect', x: at.x, y: at.y + at.h * 0.25, w: at.w, h: at.h * 0.75, fill: '#141210', clear: [100, 18] }, ...(meta ? chipLine(c, meta, deep).draw(s, { x: at.x + pad, y: y - chipH - 8 * P, w: at.w - pad * 2, h: chipH }, 'ask') : []), ...(t.length ? textEls('Headline', t, { x: at.x + pad, y, w: at.w - pad * 2, h: th1 }, th) : [])];
      }, { keep: true, gap: 0.7, grow: (w) => Math.min(3.6, w * 0.36) }) : null;
      const intro = m.intro ? line((s) => [say(th, m.intro!, Math.round(s * 1.04), { face: th.read, italic: true, color: '#ffffff' })], { gap: 0, keep: true })(c) : null;
      const strip = intro && fixed((s, w) => intro.h(s, w - 44 * px(th, s)) + 22 * px(th, s), (s, at) => [{ k: 'shape', name: 'Introduction', shape: 'rect', ...at, fill: deep }, ...intro.draw(s, { x: at.x + 22 * px(th, s), y: at.y + 11 * px(th, s), w: at.w - 44 * px(th, s), h: at.h - 22 * px(th, s) }, 'ask')], { gap: has ? 0 : 0.5, keep: true });
      return [...(hero ? [hero] : [...(meta ? [{ ...chipLine(c, meta, deep), gap: 0.7 }] : []), ...(label ? [headline(c, label, 1.7, { caps })] : [])]), ...(strip ? [strip] : []), ...(credit ? [small1(c, credit, { gap: 0.45, keep: true })] : []), ...cols(colsOf(style, m))];
    }
    case 'cutting': {
      const ink = '#262420', serif = (t: string, k: number, o: Partial<TR> & { align?: Para['align'] } = {}) => (s: number) => [{ ...say(th, t, Math.max(18, Math.round(s * k)), { face: th.read, color: ink, ...o }), lead: Math.round(Math.max(18, s * k) * 1.2) }];
      const parts = [meta, txt(m.extra), txt(m.price)].filter(Boolean);
      const date = parts.length ? fixed((s) => small(s, 0.74) * 1.4 / 72, (s, at) => parts.flatMap((t, i) => textEls('Date line', serif(t, 0.74, { align: parts.length < 2 || !i ? 'left' : i === parts.length - 1 ? 'right' : 'center' })(s), at, th)), { gap: 0.2, keep: true }) : null;
      const top = [...(txt(m.paper) ? [line(serif(txt(m.paper), 1.6, { bold: true, align: 'center' }), {})(c), { ...rule(c, ink, 1, 0.12) }, { ...rule(c, ink, 1, 0.02) }] : []), ...(date ? [date, rule(c, ink, 1, 0.15)] : [])];
      const body = [...top, ...(label ? [{ ...headline(c, label, 1.5, { caps, color: ink }), gap: 0.35 }] : []), ...(txt(m.intro) ? [line(serif(txt(m.intro), 1.04, { italic: true }), { gap: 0.25 })(c)] : []), ...(txt(m.byline) ? [rule(c, ink, 1, 0.3), line((s) => [{ ...serif(txt(m.byline).toUpperCase(), 0.72)(s)[0] }].map((p) => ({ ...p, runs: p.runs.map((r) => ({ ...r, track: 1 })) })), { gap: 0.18 })(c), rule(c, ink, 1, 0.14)] : []), ...cols(colsOf(style, m), '#b9b2a5').map((u, i) => (i ? u : { ...u, gap: near(th, 0.5) }))];
      return [boxed(c, null, body, { fill: tone.paper, pad: [24, 28], radius: 0, shadow: true, torn: m.edges !== 'straight' })];
    }
    case 'interview': {
      const top = meta ? [fixed((s) => 26 * px(th, s), (s, at) => { const chip = chipLine(c, meta, deep), els = chip.draw(s, at, 'ask'), w = (els[0] as At).w; return [...els, { k: 'line', name: 'Rule', x1: at.x + w + 10 * px(th, s), y1: at.y + at.h / 2, x2: at.x + at.w, y2: at.y + at.h / 2, color: deep, lw: 1.75 }]; }, { keep: true })] : [];
      const intro = txt(m.intro), has = hasPhoto(c, a.src), who = has ? fixed((s) => 128 * px(th, s), (s, at) => {
        const P = px(th, s), D = 100 * P, cap = txt(m.caption) ? [say(th, txt(m.caption), 18, { color: th.soft })] : [];
        return [...photo(c, a.src, m.alt, { x: at.x, y: at.y + (at.h - D) / 2, w: D, h: D }, true), ...textEls('Introduction', [...(intro ? [say(th, intro, Math.round(s * 1.02), { face: th.read, italic: true })] : []), ...cap.map((p) => ({ ...p, ...(intro ? { before: 6 } : {}) }))], { x: at.x + D + 20 * P, y: at.y, w: at.w - D - 20 * P, h: at.h }, th, { valign: 'middle' })];
      }, { keep: true, gap: 0.4 }) : intro ? words(c, [{ t: intro }], { italic: true, keep: true }) : null;
      return [boxed(c, null, [...top, ...(label ? [headline(c, label, 1.55, { caps })] : []), ...(who ? [who] : []), ...inner], sheet)];
    }
    case 'profiles': {
      const people = b.blocks.filter((x): x is Callout => x.kind === 'callout' && !!x.part), head = meta || label ? [fixed((s) => s * 1.75 / 72, (s, at) => textEls('Heading', [{ runs: [...(meta ? [{ t: meta + '  ', face: th.read, size: s, italic: true, bold: true, color: deep }] : []), { t: label, face: th.read, size: Math.round(s * 1.4), bold: true, color: th.ink }], lead: Math.round(s * 1.6) }], at, th), { keep: true }), rule(c, deep, 2.25, 0.15)] : [];
      return [boxed(c, null, [...head, ...(people.length ? [columnsOf(c, perPart(people, inner), Math.min(4, people.length))] : inner)], sheet)];
    }
    case 'quiz': {
      const head = [...(meta ? [headline(c, meta, 1.3, { caps: true, color: deep })] : []), ...(label ? [{ ...headline(c, label, 1.6, { italic: true }), gap: 0.05 }] : [])];
      const todo = txt(m.intro) ? [boxed(c, null, [words(c, [{ t: txt(m.intro) }], { bold: true, label: true, scale: 0.86 })], { fill: tone.fill, pad: [8, 13], radius: 0 })] : [];
      return [boxed(c, null, [...head, ...todo.map((u) => ({ ...u, gap: 0.35, keep: true })), ...inner], sheet)];
    }
    case 'review': {
      const has = hasPhoto(c, a.src), r = ratingOf(m), main = [
        ...(meta ? [line((s) => [kicker(th, meta, s, deep)])(c)] : []), ...(label ? [{ ...headline(c, label, 1.45, { caps }), gap: 0.1 }] : []),
        ...(r || txt(m.extra) ? [{ ...(m.scale === 'ten' ? words(c, [{ t: r ? `${r}/10   ` : '', bold: true }, { t: txt(m.extra) }], { label: true, color: th.soft }) : stars(c, 5, r, txt(m.extra), deep)), gap: 0.25, keep: true }] : []), ...inner,
        ...(m.verdictOn !== false && m.verdict ? [boxed(c, (s) => [kicker(th, 'Verdict', s, deep)], [words(c, [{ t: m.verdict }], { bold: true })], { fill: tone.fill, pad: [10, 14], radius: 10 })] : []), ...(txt(m.byline) ? [small1(c, txt(m.byline))] : []),
      ];
      return [boxed(c, null, main, { ...sheet, ...(has ? { side: { w: 200, draw: (at) => { const got = c.pics[String(a.src)]!, h = Math.min(at.h, at.w * (got.h! / got.w!)); return photo(c, a.src, m.alt, { ...at, h }); } } } : {}) })];
    }
    case 'guide': {
      const main = [...(txt(m.extra) ? [line((s) => [kicker(th, txt(m.extra), s, th.soft)])(c)] : []), ...(meta ? [line((s) => [{ runs: [{ t: meta, ...hand(th, s * 1.3), color: deep, bold: true }], lead: Math.round(s * 1.5) }], { gap: 0.1 })(c)] : []), ...(label ? [{ ...headline(c, label, type === 'bold' ? 2.3 : 2, { caps }), gap: 0 }] : []), rule(c, deep, 3, 0.15, 72), ...inner];
      return [boxed(c, null, main, { ...sheet, ...(hasPhoto(c, a.src) ? { side: { w: 240, right: m.photo !== 'left', draw: (at) => { const cap = txt(m.caption) ? 0.36 : 0; return [...photo(c, a.src, m.alt, { ...at, h: at.h - cap }), ...(cap ? textEls('Caption', [say(th, txt(m.caption), 18, { color: th.soft })], { x: at.x + 0.12, y: at.y + at.h - cap + 0.06, w: at.w - 0.12, h: cap - 0.06 }, th) : [])]; } } } : {}) })];
    }
    case 'postcard': {
      const own = b.blocks.every((x) => x.kind === 'p'), written = type === 'hand' && own ? (b.blocks as P[]).map((x) => handWords(c, x.runs)) : inner, address = txt(m.address).split('\n').filter(Boolean), stamp = m.stamp !== false, mark = txt(m.extra);
      const front = hasPhoto(c, a.src) ? gallery(c, [{ src: String(a.src), size: 'l', label: '', alt: String(m.alt ?? '') }]) : null, side = address.length || stamp || mark;
      const card: Unit = {
        kind: 'block', gap: near(th, 0.75), h: (s, w) => { const P = px(th, s); return Math.max(230 * P, stackH(written, s, w * (side ? 0.6 : 1) - 60 * P) + 48 * P); },
        draw: (s, at, mode) => {
          const P = px(th, s), w = side ? at.w * 0.6 : at.w, x2 = at.x + w + 12 * P, aw = at.w - w - 36 * P, L = s * 1.34 / 72, base = at.y + at.h - 24 * P;
          return [{ k: 'shape', name: 'Postcard', shape: 'rect', ...at, fill: tone.paper, line: th.line, lw: 1, shadow: true }, ...drawStack(written, s, { x: at.x + 24 * P, y: at.y + 24 * P, w: w - 48 * P, h: at.h }, mode, th),
            ...(side ? [{ k: 'line' as const, name: 'Middle', x1: at.x + w - 6 * P, y1: at.y + 18 * P, x2: at.x + w - 6 * P, y2: at.y + at.h - 18 * P, color: '#a9a49d', lw: 1 }] : []),
            ...(mark ? textEls('Postmark', mark.split(/\n|, /).slice(0, 2).map((t) => ({ ...say(th, t.toUpperCase(), 18, { color: '#5a554e', align: 'center' as const }), lead: 20 })), { x: x2, y: at.y + 24 * P, w: aw - 74 * P, h: 78 * P }, th, { shape: 'round', radius: 39 * P, line: '#9b968f', lw: 1.5, valign: 'middle' }) : []),
            ...(stamp ? [{ k: 'shape' as const, name: 'Stamp', shape: 'rect' as const, x: x2 + aw - 64 * P, y: at.y + 22 * P, w: 64 * P, h: 78 * P, fill: '#ffffff', line: th.line, lw: 1, dash: true }, ...textEls('Stamp', [say(th, '1st', 18, { bold: true, color: '#ffffff', align: 'center' })], { x: x2 + aw - 59 * P, y: at.y + 27 * P, w: 54 * P, h: 68 * P }, th, { shape: 'rect', fill: deep, valign: 'bottom' })] : []),
            ...address.slice(-5).flatMap((t, i, all): El[] => { const y = base - (all.length - i) * L * 1.12; return [...textEls('Address', [{ runs: [{ t, ...(type === 'hand' ? hand(th, s * 0.96) : { face: th.read, size: s }), color: '#2b3a55' }], lead: Math.round(L * 72) }], { x: x2, y, w: aw, h: L }, th, { valign: 'middle' }), { k: 'line', name: 'Address line', x1: x2, y1: y + L * 1.04, x2: x2 + aw, y2: y + L * 1.04, color: '#a9a49d', lw: 1 }]; }),
          ];
        },
      };
      const greet = said.before.map((l) => l.t).join(' ');
      return [...(front ? [front] : []), ...(greet && !front ? [headline(c, greet, 1.4)] : []), front ? { ...card, page: true } : card];
    }
    case 'ads': {
      const notes = b.blocks.filter((x): x is Callout => x.kind === 'callout' && !!x.part);
      return notes.length ? [board(c, notes, a.board === 'plain' || m.board === 'plain' ? tone.fill : '#d9c6a5', deep)] : inner;
    }
    case 'menu': {
      const head = [...(label ? [headline(c, label, 1.5, { caps, align: 'center' })] : []), ...(txt(m.extra) ? [{ ...line((s) => [{ ...kicker(th, txt(m.extra), s, th.soft), align: 'center' as const }])(c), gap: 0.15 }] : []), ...(label ? [fixed(() => 0.03, (s, at) => [{ k: 'line', name: 'Rule', x1: at.x + at.w / 2 - 30 * px(th, s), y1: at.y, x2: at.x + at.w / 2 + 30 * px(th, s), y2: at.y, color: deep, lw: 1.5 }], { gap: 0.3, keep: true })] : [])];
      const sections = b.blocks.filter((x): x is Callout => x.kind === 'callout' && !!x.part).map((x) => menuSection(c, x, deep));
      return [boxed(c, null, [...head, ...(sections.length > 1 ? [inColumns(c, sections, 2)] : sections.length ? sections : inner)], { ...sheet, line: th.hair, inline: deep, pad: [28, 32] })];
    }
  }
  return inner;
}
/** The pieces of each part of a box, as they were made for it. */
const perPart = (parts: Callout[], inner: Unit[]): Unit[][] => { const per = inner.length / parts.length; return parts.map((_, i) => inner.slice(i * per, (i + 1) * per)); };
function handWords(c: Ctx, runs: Run[]): Unit {
  const { th } = c, paras = (s: number): Para[] => [{ runs: [{ t: plainRuns(runs), ...hand(th, s), color: '#2b3a55' }], lead: Math.round(s * 1.4) }];
  return { kind: 'text', gap: 0.6, paras, h: (s, w) => heightOf(paras(s), w), draw: (s, at) => textEls('Text', paras(s), at, th) };
}
/** Some pieces side by side. */
function columnsOf(c: Ctx, lists: Unit[][], cols: number): Unit {
  const { th } = c, rows = Math.ceil(lists.length / cols), G = (s: number) => 18 * px(th, s), cw = (s: number, w: number) => (w - G(s) * (cols - 1)) / cols, tall = (s: number, w: number, r: number) => Math.max(...lists.slice(r * cols, r * cols + cols).map((l) => stackH(l, s, cw(s, w))));
  const each = Array.from({ length: rows }, (_, r) => r);
  return {
    kind: 'block', gap: near(th, 0.6), most: cols > 2 ? 24 : undefined, h: (s, w) => each.reduce((n, r) => n + tall(s, w, r) + (r ? G(s) : 0), 0),
    draw: (s, at, mode) => { const w = cw(s, at.w); let y = at.y; return each.flatMap((r) => { const h = tall(s, at.w, r), els = lists.slice(r * cols, r * cols + cols).flatMap((l, k) => drawStack(l, s, { x: at.x + k * (w + G(s)), y, w, h }, mode, th)); y += h + G(s); return els; }); },
    ...(rows > 1 ? { split: (s, w, room) => { let k = 0, used = 0; while (k < rows && used + tall(s, w, k) <= room) used += tall(s, w, k++) + G(s); return k && k < rows ? [columnsOf(c, lists.slice(0, k * cols), cols), columnsOf(c, lists.slice(k * cols), cols)] : null; } } : {}),
  };
}
const linesOfPart = (b: Callout) => { const of = (as: string) => b.blocks.filter((x): x is P => x.kind === 'p' && x.as === as); return { title: of('title')[0], note: of('note')[0], options: of('option'), rest: b.blocks.filter((x) => !(x.kind === 'p' && ['title', 'note', 'option'].includes(x.as ?? ''))) }; };

/** One part of a box: a quotation, a person, a question and its answers, a place. */
export async function partUnits(c: Ctx, b: Callout): Promise<Unit[]> {
  const { th } = c, part = b.part!, inner = await unitsOf(c, b.blocks);
  if (part.kind === 'quote') return [quote(c, inner, part.style === 'feature' || part.style === 'interview')];
  const p = linesOfPart(b), tone = toneOf(th, (toneOfPart.get(b) ?? 'grey')), deep = tone.deep, rest = await unitsOf(c, p.rest);
  switch (part.style) {
    case 'quiz': {
      if (part.kind === 'result') return [boxed(c, (s) => [say(th, `MOSTLY ${String.fromCharCode(64 + Math.max(1, part.n))}`, small(s, 0.9), { bold: true, color: deep })], inner, { fill: th.surface, pad: [10, 13], radius: 10 })];
      return [...(p.title ? [words(c, p.title.runs, { kind: 'question', bold: true, marker: { text: String(part.n), tone: 'accent', hang: 1.2 }, keep: true, gap: 0.8 })] : []), ...(p.options.length ? [{ ...indented(c, lettersOf(c, p.options.map((o) => o.runs)), 20), gap: 0.25 }] : []), ...rest];
    }
    case 'interview': return [...(p.title ? [words(c, p.title.runs, { bold: true, marker: { text: 'Q', tone: 'accent', hang: 1.3 }, keep: true, gap: 0.75 })] : []), ...rest.map((u, i) => (i || !u.paras || p.rest[i]?.kind !== 'p' ? u : words(c, (p.rest[0] as P).runs, { marker: { text: 'A', tone: 'soft', hang: 1.3 }, gap: 0.2 })))];
    case 'profiles': {
      const has = hasPhoto(c, part.src);
      return [
        fixed((s) => (has ? 100 * px(th, s) : 0.01), (s, at) => { const D = 100 * px(th, s); return has ? photo(c, part.src, part.alt, { x: at.x + (at.w - D) / 2, y: at.y, w: D, h: D }, true) : []; }, { keep: true }),
        line((s) => [{ runs: [{ t: p.title ? plainRuns(p.title.runs) : '', ...hand(th, s * 1.2), color: deep, bold: true }], lead: Math.round(s * 1.45), align: 'center' }], { gap: 0.15 })(c),
        fixed((s, w) => (p.note ? heightOf([{ ...kicker(th, plainRuns(p.note.runs), s, th.soft), align: 'center' }], w) : 0.01), (s, at) => (p.note ? textEls('About', [{ ...kicker(th, plainRuns(p.note.runs), s, th.soft), align: 'center' }], at, th) : []), { gap: 0.05, keep: true }),
        { kind: 'text', gap: 0.35, h: (s, w) => stackH(rest, s, w), draw: (s, at, mode) => drawStack(rest, s, at, mode, th) },
      ];
    }
    case 'guide': {
      const all = [...(p.title ? [words(c, p.title.runs, { bold: true, label: true, caps: true, scale: 0.84, color: deep, keep: true })] : []), ...rest.map((u) => ({ ...u, gap: 0.15 })), ...(p.note ? [words(c, [{ t: 'Tip: ', bold: true }, ...p.note.runs], { label: true, scale: 0.84, gap: 0.2 })] : [])];
      return [{ kind: 'text', gap: near(th, 0.8), h: (s, w) => stackH(all, s, w - 42 * px(th, s)), draw: (s, at, mode) => { const P = px(th, s), D = Math.max(0.36, 28 * P); return [disc(th, String(part.n), at.x + D / 2, at.y + D / 2 + 1 * P, D, { fill: deep, color: '#ffffff' }), ...drawStack(all, s, { x: at.x + 42 * P, y: at.y, w: at.w - 42 * P, h: at.h }, mode, th)]; } }];
    }
  }
  return [boxed(c, null, inner, { fill: th.card, line: th.hair })];
}
/** The colours of the box a part is in. */
const toneOfPart = new WeakMap<object, unknown>();
export const partsKnow = (b: Callout) => { const walk = (list: Block[]) => list.forEach((x) => { if (x.kind === 'callout' && x.part) toneOfPart.set(x, b.box?.tone); }); walk(b.blocks); };

/** Options with a letter in a circle: the letters matter in a quiz. */
function lettersOf(c: Ctx, list: Run[][]): Unit {
  const { th } = c, D = (s: number) => Math.max(0.36, 23 * px(th, s)), paras = (r: Run[], s: number) => [paraOf(c, r, s, 'ask')], tall = (r: Run[], s: number, w: number) => Math.max(D(s), heightOf(paras(r, s), w - D(s) - 0.14)) + 3 * px(th, s);
  return { kind: 'question', gap: 0.3, h: (s, w) => list.reduce((n, r) => n + tall(r, s, w), 0), draw: (s, at) => { let y = at.y; return list.flatMap((r, i): El[] => { const h = tall(r, s, at.w), d = D(s), els = [disc(th, String.fromCharCode(97 + i), at.x + d / 2, y + h / 2, d, { line: '#8f8a83', color: th.soft }), ...textEls('Option', paras(r, s), { x: at.x + d + 0.14, y, w: at.w - d - 0.14, h }, th, { valign: 'middle' })]; y += h; return els; }); } };
}
/** Words someone said, apart from the text: between two lines in a magazine, else with a line at the left. */
export function quote(c: Ctx, inner: Unit[], ruled = false): Unit {
  const { th } = c, pad = (s: number) => (ruled ? 0 : 18 * px(th, s)), v = (s: number) => (ruled ? 9 : 2) * px(th, s);
  return { kind: 'text', gap: near(th, 0.75), h: (s, w) => stackH(inner, s, w - pad(s)) + v(s) * 2, draw: (s, at, mode) => [...(ruled ? [at.y, at.y + at.h].map((y): El => ({ k: 'line', name: 'Rule', x1: at.x, y1: y, x2: at.x + at.w, y2: y, color: th.ink, lw: 1.5 })) : [{ k: 'line' as const, name: 'Quotation', x1: at.x + 0.02, y1: at.y, x2: at.x + 0.02, y2: at.y + at.h, color: th.line, lw: 1.75 }]), ...drawStack(inner, s, { x: at.x + pad(s), y: at.y + v(s), w: at.w - pad(s), h: at.h }, mode, th)] };
}

/** Part of a menu: its name, then each dish with its price at the end of a line of dots. */
function menuSection(c: Ctx, b: Callout, deep: string): Unit {
  const { th } = c, ps = b.blocks.filter((x): x is P => x.kind === 'p');
  type Row = { as: string; runs: Run[]; price?: Run[] };
  const rows: Row[] = [];
  ps.forEach((p) => { if (p.as === 'price' && rows[rows.length - 1]?.as === 'dish') rows[rows.length - 1].price = p.runs; else rows.push({ as: p.as ?? '', runs: p.runs }); });
  const para = (r: Row, s: number) => (r.as === 'title' ? { ...kicker(th, plainRuns(r.runs), s, deep) } : r.as === 'desc' ? paraOf(c, r.runs, small(s, 0.86), 'ask', { italic: true, color: th.soft }) : paraOf(c, r.runs, s, 'ask', { bold: true }));
  const price = (r: Row, s: number) => paraOf(c, r.price!, s, 'ask', { bold: true, label: true, align: 'right' });
  const pw = (r: Row, s: number) => (r.price ? widest([price(r, s)]) + 0.08 : 0), tall = (r: Row, s: number, w: number) => heightOf([para(r, s)], w - pw(r, s) - (r.price ? 0.4 : 0)) + (r.as === 'title' ? 4 : 1) * px(th, s);
  return {
    kind: 'text', gap: near(th, 0.75), h: (s, w) => rows.reduce((n, r) => n + tall(r, s, w), 0),
    draw: (s, at) => { let y = at.y; return rows.flatMap((r): El[] => {
      const h = tall(r, s, at.w), p = para(r, s), w = at.w - pw(r, s) - (r.price ? 0.4 : 0), els = textEls(r.as === 'title' ? 'Section' : 'Dish', [p], { x: at.x, y, w, h }, th), dw = widest([p], w);
      if (r.price) els.push({ k: 'line', name: 'Dots', x1: at.x + dw + 0.08, y1: y + h - 0.12, x2: at.x + at.w - pw(r, s) - 0.04, y2: y + h - 0.12, color: '#a9a49d', lw: 1.25, dots: true }, ...textEls('Price', [price(r, s)], { x: at.x + at.w - pw(r, s) - 0.02, y: y + h - p.lead / 72 - 0.01, w: pw(r, s) + 0.02, h: p.lead / 72 }, th));
      y += h;
      return els;
    }); },
  };
}

/** A board with notes pinned to it. */
function board(c: Ctx, notes: Callout[], cork: string, deep: string): Unit {
  const { th } = c, cols = notes.length > 1 ? 2 : 1, PAPERS = ['#ffffff', '#fffdf8', '#ffffff', '#f8f1c9'];
  const paras = (b: Callout, i: number, s: number): Para[] => { const p = linesOfPart(b), body = p.rest.filter((x): x is P => x.kind === 'p'), first = i % 4; return [...(p.title ? [{ runs: [{ t: first ? plainRuns(p.title.runs) : plainRuns(p.title.runs).toUpperCase(), ...(first === 3 ? hand(th, s * 1.25) : { face: first ? th.read : th.label, size: Math.round(s * 1.22) }), bold: true, ...(first === 2 ? { italic: true } : {}), color: first ? '#33302c' : deep }], lead: Math.round(s * 1.5) }] : []), ...body.map((x) => ({ ...paraOf(c, x.runs, s, 'ask', { color: '#33302c' }), before: 3 })), ...(p.note ? [{ ...paraOf(c, p.note.runs, small(s, 0.86), 'ask', { label: true, bold: true, color: '#33302c' }), before: 6 }] : [])]; };
  const plan = (s: number, w: number) => { const P = px(th, s), pad = 24 * P, g = 22 * P, cw = (w - pad * 2 - g * (cols - 1)) / cols, rows = Array.from({ length: Math.ceil(notes.length / cols) }, (_, r) => Math.max(...notes.slice(r * cols, r * cols + cols).map((b, k) => heightOf(paras(b, r * cols + k, s), cw - 36 * P))) + 36 * P); return { P, pad, g, cw, rows }; };
  return {
    kind: 'block', gap: near(th, 0.75),
    h: (s, w) => { const p = plan(s, w); return p.rows.reduce((a, b) => a + b, 0) + p.g * (p.rows.length - 1) + p.pad * 2; },
    draw: (s, at) => {
      const p = plan(s, at.w), out: El[] = [{ k: 'shape', name: 'Board', shape: 'rect', ...at, fill: cork }];
      let y = at.y + p.pad;
      p.rows.forEach((h, r) => { notes.slice(r * cols, r * cols + cols).forEach((b, k) => {
        const i = r * cols + k, x = at.x + p.pad + k * (p.cw + p.g), D = 13 * p.P;
        out.push(...textEls('Note', paras(b, i, s), { x, y, w: p.cw, h }, th, { shape: 'rect', fill: PAPERS[i % 4], shadow: true, pad: [20 * p.P, 18 * p.P, 12 * p.P, 18 * p.P] }), { k: 'shape', name: 'Pin', shape: 'ellipse', x: x + p.cw / 2 - D / 2, y: y - D * 0.4, w: D, h: D, fill: deep });
      }); y += h + p.g; });
      return out;
    },
    split: (s, w, room) => { const p = plan(s, w); let k = 0, used = p.pad * 2; while (k < p.rows.length && used + p.rows[k] <= room) used += p.rows[k++] + p.g; return k && k < p.rows.length ? [board(c, notes.slice(0, k * cols), cork, deep), board(c, notes.slice(k * cols), cork, deep)] : null; },
  };
}

// ------------------------------------------------------------------ boxes

/** A box in a text: a note, a page, a web page, an email, a notebook, a sticky note, or something said. */
export function textBox(c: Ctx, b: Callout, label: Run[] | null, inner: Unit[], round = false): Unit[] {
  const { th } = c, a = b.box ?? {}, tone = toneOf(th, b.tone), grey = !th.look.tones[b.tone] || b.tone === 'grey', young = th.style === 'young', title = (gap = 0) => (label ? [words(c, label, { bold: true, scale: 1.06, keep: true, gap })] : []);
  const kick = label ? (s: number) => [{ ...paraOf(c, label.map((r) => (r.t && th.style !== 'exam' ? { ...r, t: r.t.toUpperCase() } : r)), th.style === 'exam' ? s : small(s, 0.7), 'ask', { bold: true, label: true, color: th.style === 'exam' ? th.accent : tone.ink, ...(th.style === 'exam' ? { align: 'center' as const } : {}) }) }].map((p) => (th.style === 'exam' ? p : { ...p, runs: p.runs.map((r) => ({ ...r, track: r.size * 0.07 })) })) : null;
  const fill = young ? th.tint : tone.fill;
  switch (b.style) {
    case 'speech': return [spoken(c, label ?? [], inner, { right: a.side === 'right', fill: th.tint2, ink: th.accent, round })];
    case 'message': return [bubble(c, label ?? [], inner, { right: a.side === 'right', fill: young ? '' : tone.fill, ink: tone.ink, time: b.style === 'message' ? String(a.meta ?? '') : '' })];
    case 'paper': return [boxed(c, null, [...title(), ...inner], { fill: grey ? PAPER.fill : tone.fill, line: PAPER.line, radius: 0, pad: [22, 26], shadow: true, torn: th.style !== 'exam' })];
    case 'browser': return [boxed(c, null, [...title(), ...inner], { fill: grey ? th.card : tone.fill, line: th.line, pad: [14, 20], shadow: true, head: chrome(c, String(a.meta ?? ''), grey ? th.surface : mix(tone.fill, '#e8e8e6', 0.3), true) })];
    case 'email': {
      const m = moreOf(a), from = String(a.meta ?? '').trim();
      if (m.look === 'window') {
        const who = from || m.extra ? [fixed((s) => 34 * px(th, s), (s, at) => { const D = 30 * px(th, s), t = small(s, 0.8); return [disc(th, (from || 'S')[0].toUpperCase(), at.x + D / 2, at.y + at.h / 2, D, { fill: tone.deep, color: '#ffffff' }), ...textEls('From', [{ runs: [{ t: from, face: th.label, size: t, bold: true, color: th.ink }, { t: m.extra ? '   ' + m.extra : '', face: th.label, size: t, color: th.soft }], lead: leadOf(th, t, th.label) }], { x: at.x + D + 0.12, y: at.y, w: at.w - D - 0.12, h: at.h }, th, { valign: 'middle' })]; }, { gap: 0.4, keep: true })] : [];
        return [boxed(c, null, [...title(), ...who, ...inner], { fill: th.card, line: th.line, pad: [12, 18], head: chrome(c, 'Inbox', tone.fill, false) })];
      }
      const rows: [string, Run[]][] = [...(from ? [['From', [{ t: from }]] as [string, Run[]]] : []), ...(label ? [['Subject', label] as [string, Run[]]] : [])], t = (s: number) => small(s, 0.82), lh = (s: number) => leadOf(th, t(s), th.label) / 72 + 3 * px(th, s);
      return [boxed(c, null, inner, { fill: grey ? th.card : tone.fill, line: th.line, pad: [12, 18], head: rows.length ? { h: (s) => rows.length * lh(s) + 16 * px(th, s), draw: (s, at) => { const P = px(th, s), kw = Math.max(...rows.map(([k]) => widest([say(th, k, t(s))]))) + 12 * P; return [{ k: 'line', name: 'Rule', x1: at.x, y1: at.y + at.h, x2: at.x + at.w, y2: at.y + at.h, color: th.hair, lw: 1 }, ...rows.flatMap(([k, v], i) => { const y = at.y + 8 * P + i * lh(s); return [...textEls(k, [say(th, k, t(s), { color: th.soft })], { x: at.x + 18 * P, y, w: kw, h: lh(s) }, th, { valign: 'middle' }), ...textEls(k + ' name', [paraOf(c, v, t(s), 'ask', { bold: true, label: true })], { x: at.x + 18 * P + kw, y, w: at.w - 36 * P - kw, h: lh(s) }, th, { valign: 'middle' })]; })]; } } : undefined })];
    }
    case 'notebook': return [boxed(c, null, [...title(), ...inner.map((u, i) => (i || label ? { ...u, gap: 0 } : u))], { fill: grey ? th.card : tone.fill, line: th.hair, radius: 6, pad: [14, 18], inset: 28, ruled: '#dfe6ee' })];
    case 'sticky': return [narrow(c, (cc) => boxed(cc, kick, inner, { fill: tone.fill === th.look.tones.grey.fill ? '#f8f1c9' : tone.fill, pad: [18, 20], radius: 2, shadow: true }), inner, 380)];
    case 'exam': return [{ ...boxed(c, label ? (s: number) => [paraOf(c, label, s, 'ask', { bold: true, label: true, color: th.ink, align: 'center' })] : null, inner, { fill: th.card, line: '#111111', radius: 0 }), stands: true }];
    case 'info': return [{ ...boxed(c, kick, inner, { fill: grey && !young ? '#f6f6f4' : fill, bar: tone.ink, ...(b.symbol ? { symbol: { t: b.symbol, color: tone.ink } } : {}) }), stands: true }];
    default: return [{ ...boxed(c, kick, inner, { fill }), stands: true }];
  }
}
/** The top of a window: three dots, and where it is. */
const chrome = (c: Ctx, t: string, fill: string, url: boolean): NonNullable<Frame['head']> => ({
  h: (s) => 36 * px(c.th, s),
  draw: (s, at) => {
    const { th } = c, P = px(th, s), d = 9 * P, x = at.x + 13 * P + 3 * 14 * P + 8 * P, size = 18, words1 = [say(th, t, size, { color: th.soft, bold: !url, align: url ? 'left' : 'center' })];
    return [{ k: 'shape', name: 'Window', shape: 'top', radius: 12 * P, ...at, fill }, { k: 'line', name: 'Rule', x1: at.x, y1: at.y + at.h, x2: at.x + at.w, y2: at.y + at.h, color: th.hair, lw: 1 }, ...[0, 1, 2].map((i): El => ({ k: 'shape', name: 'Dot', shape: 'ellipse', x: at.x + 13 * P + i * 14 * P, y: at.y + (at.h - d) / 2, w: d, h: d, fill: '#d9d9d7' })),
      ...(t ? textEls('Address', words1, url ? { x, y: at.y + 4 * P, w: at.w - (x - at.x) - 12 * P, h: at.h - 8 * P } : at, th, { valign: 'middle', ...(url ? { shape: 'round', radius: at.h / 2, fill: th.card, line: th.hair, lw: 1, pad: [0, 0.12, 0, 0.14] } : {}) }) : [])];
  },
});
/** Only as wide as its words need, up to so many of the lesson's pixels. */
function narrow(c: Ctx, make: (c: Ctx) => Unit, inner: Unit[], most: number): Unit {
  const u = make(c), wide = (s: number, w: number) => { const P = px(c.th, s), flat = inner.every((x) => x.paras) ? Math.max(...inner.map((x) => widest(x.paras!(s, 99, 'ask')))) : 99; return Math.min(w, most * P * 1.15, Math.max(3, flat + 44 * P)); };
  return { ...u, split: undefined, h: (s, w) => u.h(s, wide(s, w)), draw: (s, at, mode) => u.draw(s, { ...at, w: wide(s, at.w) }, mode) };
}

/** The same words in bold. */
const strong = (u: Unit, th: Ctx['th']): Unit => {
  if (!u.paras) return u;
  const paras: NonNullable<Unit['paras']> = (s, w, m) => u.paras!(s, w, m).map((p) => ({ ...p, runs: p.runs.map((r) => (r.mark || r.face === th.hand || r.t === '\t' ? r : { ...r, bold: true })) }));
  return { ...u, paras, split: undefined, h: (s, w) => Math.max(heightOf(paras(s, w, 'ask'), w), heightOf(paras(s, w, 'answers'), w)), draw: (s, at, m) => textEls('Text', paras(s, at.w, m), at, th) };
};
/** A speech bubble: a pale tint with its point at the side towards the other speaker, and the name, if any, over the words. */
function spoken(c: Ctx, name: Run[], inner: Unit[], o: { right: boolean; fill: string; ink: string; round: boolean }): Unit {
  const { th } = c;
  const plan = (s: number, w: number) => {
    const P = px(th, s), ph = (o.round ? 20 : 14) * P, pv = (o.round ? 12 : 9) * P, tail = 11 * P, step = 104 * P, most = Math.min(w * 0.76, 640 * P) - ph * 2, said = name.length ? [paraOf(c, name, small(s, 0.8), 'ask', { bold: true, label: true, color: o.ink })] : [];
    const words = inner.every((u) => u.paras) ? inner.flatMap((u) => (['ask', 'answers'] as Mode[]).map((m) => widest(u.paras!(s, most, m), most))) : [most], iw = Math.min(most, Math.max(step + 12 * P - ph * 2, ...words, said.length ? widest(said, most) : 0) + 0.05), nh = said.length ? heightOf(said, iw) : 0;
    return { P, ph, pv, tail, step, iw, said, nh, h: nh + stackH(inner, s, iw) + pv * 2 };
  };
  return {
    kind: 'text', gap: near(th, 0.5), h: (s, w) => plan(s, w).h,
    draw: (s, at, mode) => {
      const p = plan(s, at.w), w = p.iw + p.ph * 2, x = o.right ? at.x + Math.min(p.step, at.w - w) : at.x, y = at.y;
      return [
        { k: 'shape', name: 'Point', shape: 'path', x: o.right ? x - p.tail : x + w - 0.01, y, w: p.tail + 0.01, h: 14 * p.P, fill: o.fill, paths: [o.right ? [[0, 0], [1, 0], [1, 1]] : [[0, 0], [1, 0], [0, 1]]] },
        { k: 'shape', name: 'Corner', shape: 'rect', x: o.right ? x : x + w / 2, y, w: w / 2, h: p.h / 2, fill: o.fill },
        { k: 'shape', name: 'Speech bubble', shape: 'round', radius: (o.round ? 20 : 4) * p.P, x, y, w, h: p.h, fill: o.fill },
        ...(p.said.length ? textEls('Speaker', p.said, { x: x + p.ph, y: y + p.pv, w: p.iw, h: p.nh }, th) : []),
        ...drawStack(inner, s, { x: x + p.ph, y: y + p.pv + p.nh, w: p.iw, h: p.h - p.pv * 2 - p.nh }, mode, th),
      ];
    },
  };
}
/** What someone says, in a speech bubble with their name: above it, or on its edge for a Young learner. */
function bubble(c: Ctx, name: Run[], said1: Unit[], o: { right: boolean; fill: string; ink: string; time: string }): Unit {
  const { th } = c, young = th.style === 'young', inner = young ? said1.map((u) => strong(u, th)) : said1, exam = th.style === 'exam', color = o.right ? th.ink : th.accent;
  const plan = (s: number, w: number) => {
    const P = px(th, s), ph = (young ? 18 : 16) * P, pv = (young ? (name.length ? 19 : 14) : 11) * P, most = Math.min(w * (young ? 0.86 : 0.78), 640 * P), flat = inner.every((u) => u.paras), iw = Math.min(most - ph * 2, flat ? Math.max(1, ...inner.flatMap((u) => (['ask', 'answers'] as Mode[]).map((m) => widest(u.paras!(s, most - ph * 2, m), most - ph * 2)))) + 0.05 : most - ph * 2);
    const said = name.length ? [paraOf(c, name, small(s, 0.72), 'ask', { bold: true, label: true, color: young ? '#ffffff' : exam ? th.accent : o.ink })] : [], nh = said.length ? (young ? 13 * P : heightOf(said, w) + 2 * P) : 0;
    return { P, ph, pv, iw, said, nh, h: stackH(inner, s, iw) + pv * 2, time: o.time.trim() ? 0.36 : 0 };
  };
  return {
    kind: 'text', gap: near(th, young ? 0.45 : 0.5), h: (s, w) => { const p = plan(s, w); return p.nh + p.h + p.time + (young ? 0 : 6 * p.P); },
    draw: (s, at, mode) => {
      const p = plan(s, at.w), w = p.iw + p.ph * 2, x = young ? at.x + (o.right ? 60 * p.P : 0) : o.right ? at.x + at.w - w : at.x, y = at.y + p.nh, tail = 9 * p.P, tx = o.right && !young ? x + w - 40 * p.P : x + 22 * p.P;
      return [
        ...(young || exam || !o.fill ? [] : [{ k: 'shape' as const, name: 'Tail', shape: 'path' as const, x: tx, y: y + p.h - 0.02, w: tail * 2, h: tail, fill: o.fill, paths: [[[0, 0], [1, 0], [0.5, 1]]] as [number, number][][] }]),
        { k: 'shape', name: 'Speech bubble', shape: exam ? 'rect' : 'round', radius: 17 * p.P, x, y, w, h: p.h, fill: young || exam ? th.card : o.fill || th.surface, ...(young ? { line: o.right ? th.ink : th.bright, lw: 1.75 } : exam ? { line: th.ink, lw: 1 } : {}) },
        ...drawStack(inner, s, { x: x + p.ph, y: y + p.pv, w: p.iw, h: p.h - p.pv * 2 }, mode, th),
        ...(p.said.length ? (young ? textEls('Speaker', p.said.map((q) => ({ ...q, align: 'center' as const })), { x: x + 14 * p.P, y: y - 13 * p.P, w: widest(p.said) + 22 * p.P, h: 26 * p.P }, th, { shape: 'round', radius: 13 * p.P, fill: color, valign: 'middle' }) : textEls('Speaker', p.said, { x: x + 12 * p.P, y: at.y, w: at.w - 12 * p.P - (x - at.x), h: p.nh }, th)) : []),
        ...(p.time ? textEls('Time', [say(th, o.time, 18, { color: th.soft })], { x: x + 8 * p.P, y: y + p.h + 0.04, w: 2.5, h: 0.32 }, th) : []),
      ];
    },
  };
}
