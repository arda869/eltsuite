// The task card as learners see it, in the lesson's own pixels. This is the one place the slides take their look
// from. In the browser it is read from the lesson's style sheets (lookOnScreen, below), so a change to the card
// there changes the slides too; the values here are what those style sheets say now, for when there is no page.
import { strongAccent, type LessonStyle } from '../lib/lessonStyle';
import { THEMES } from '../lib/themes';

export type Words = { size: number; color: string; bold?: boolean; italic?: boolean; face: 'read' | 'label' };
export type CardLook = {
  /** Behind the card, the card and its edge. */
  page: string; card: string; edge: string; radius: number;
  head: { from: string; to: string; line: string; lineWidth: number; pad: [top: number, side: number, bottom: number]; gap: number };
  title: Words; instr: Words;
  /** What learners read: its size, its lines, the room between paragraphs, and the room round all of it. */
  text: Words & { lead: number; gap: number }; body: [top: number, bottom: number];
  /** Labels and question numbers; the class colour as it is; dark enough for white on it. */
  label: string; accent: string; strong: string;
  muted: string; hair: string; hairStrong: string; surface: string; tint: string; tint2: string;
  /** What a learner writes. */
  pen: string; found: string;
  /** The box in the middle of a young learners' diagram. */
  sun: string;
  /** Dense: how much of the room between things, and of the lines, is left. */
  dense: { space: number; line: number };
  /** The colours a text box can have: grey, mist, sand, sage, sky and rose. */
  tones: Record<string, Tone>;
};
/** fill, line and ink: a plain box. deep and paper: a text that looks like the real thing. */
export type Tone = { fill: string; line: string; ink: string; deep: string; paper: string };
const TONES: Record<string, Tone> = {
  grey: { fill: '#f4f4f3', line: '#e6e6e5', ink: '#5a5a5a', deep: '#33302c', paper: '#efebe2' }, mist: { fill: '#f8f8f7', line: '#ebebe9', ink: '#5f5e5a', deep: '#5f5e5a', paper: '#fbfaf7' },
  sand: { fill: '#f6f1e8', line: '#e6dccb', ink: '#9a5130', deep: '#9a5130', paper: '#ecdfc0' }, sage: { fill: '#eef3ef', line: '#d5e2d8', ink: '#4e6b55', deep: '#4e6b55', paper: '#e6eee7' },
  sky: { fill: '#eef2f6', line: '#d6e0ea', ink: '#2f4a78', deep: '#2f4a78', paper: '#e7edf4' }, rose: { fill: '#f7eeec', line: '#ead6d2', ink: '#a03d5e', deep: '#a03d5e', paper: '#f3dfd6' },
};

const mixed = (a: string, b: string, much: number) => { const at = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map((i) => Math.round(at(a, i) * (1 - much) + at(b, i) * much).toString(16).padStart(2, '0')).join(''); };
export const accentText = (accent: string) => THEMES.find((t) => t.accent === accent.toLowerCase())?.text ?? strongAccent(accent);

/** The card of a lesson style in a class colour, as the style sheets have it. */
export function lookOf(accentHex: string, style: LessonStyle): CardLook {
  const accent = /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex.toLowerCase() : THEMES[0].accent, white = '#ffffff', text = accentText(accent), strong = strongAccent(accent);
  const ink = style === 'exam' ? '#111111' : '#262420', tint = mixed(accent, white, 0.92), label = style === 'adult' ? text : strong;
  const words = (size: number, more: Partial<Words> = {}): Words => ({ size, color: ink, face: 'read', ...more });
  return {
    page: '#f4f4f5', card: white, edge: '#e5e4e4', radius: 16,
    head: style === 'exam' ? { from: white, to: white, line: ink, lineWidth: 1.5, pad: [16, 24, 14], gap: 8 } : style === 'young' ? { from: tint, to: white, line: '', lineWidth: 0, pad: [20, 24, 14], gap: 12 } : { from: tint, to: white, line: mixed(accent, white, 0.82), lineWidth: 1, pad: [14, 24, 12], gap: 4 },
    title: style === 'young' ? words(26, { bold: true, face: 'label' }) : words(18, { bold: true }),
    instr: style === 'exam' ? words(15.5, { italic: true }) : style === 'young' ? words(20, { bold: true, face: 'label' }) : words(16, { bold: true, face: 'label', color: text }),
    text: { ...words(style === 'young' ? 20 : style === 'exam' ? 16 : 17), lead: style === 'exam' ? 1.7 : 1.6, gap: 12 }, body: [16, 24],
    label, accent, strong, muted: style === 'exam' ? '#4a4a4a' : '#66615b', hair: '#e5e4e4', hairStrong: style === 'exam' ? '#a9a49d' : '#d6d3cd', surface: style === 'exam' ? '#f2f2f2' : '#f4f4f3', tint, tint2: mixed(accent, white, 0.84),
    pen: '#2b4c9e', found: '#fceca4', sun: '#f6c34f', tones: TONES, dense: style === 'young' ? { space: 0.7, line: 0.925 } : style === 'exam' ? { space: 0.68, line: 0.92 } : { space: 0.6, line: 0.875 },
  };
}

/** The same, read from the lesson's own style sheets: a card is put on a light page nobody sees, and measured. */
export async function lookOnScreen(accentHex: string, style: LessonStyle): Promise<CardLook> {
  const now = lookOf(accentHex, style);
  try {
    const { lessonPage } = await import('./lessonPage');
    const page = await lessonPage(now, style, 1024);
    try { return measured(page.doc, now); } finally { page.close(); }
  } catch (e) { console.warn('The slides use the look they were made with.', e); return now; }
}

function measured(d: Document, now: CardLook): CardLook {
  const win = d.defaultView!, frame = d.querySelector<HTMLElement>('.task-frame')!;
  frame.innerHTML = '<div class="frame-inner"><div class="frame-head"><h1 class="task-title">T</h1><div class="task-instr">I</div></div><div class="frame-body"><div class="task-body"><p class="para">One</p><p class="para">Two</p></div></div></div>';
  const css = (s: string) => win.getComputedStyle(s ? frame.querySelector<HTMLElement>(s)! : frame), px = (v: string, or: number) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : or);
  // A colour as it is seen: any see-through part on the card's own colour.
  const g = d.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const seen = (v: string, or: string, on = '#ffffff') => { if (!v.trim()) return or; g.globalCompositeOperation = 'source-over'; g.fillStyle = on; g.fillRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = v; if (g.fillStyle === '#010203') return or; g.fillRect(0, 0, 1, 1); return '#' + [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  // A variable is a sum until something uses it.
  const probe = frame.querySelector('.task-body')!.appendChild(d.createElement('i'));
  const named = (name: string, or: string) => { probe.style.color = ''; probe.style.color = `var(${name}, ${or})`; return seen(win.getComputedStyle(probe).color, or); };
  const card = seen(css('').backgroundColor, now.card), head = css('.frame-head'), title = css('.task-title'), instr = css('.task-instr'), para = css('.para'), paras = [...frame.querySelectorAll<HTMLElement>('.para')], body = css('.frame-body');
  const stops = head.backgroundImage.match(/(?:rgba?|color|oklab|oklch|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/gi) ?? [], plain = seen(head.backgroundColor, card, card);
  const words = (s: CSSStyleDeclaration, was: Words): Words => ({ size: px(s.fontSize, was.size), color: seen(s.color, was.color), bold: Number(s.fontWeight) >= 600, italic: s.fontStyle === 'italic', face: /karla/i.test(s.fontFamily.split(',')[0]) ? 'label' : 'read' });
  const toned = (key: string, was: Tone): Tone => {
    probe.className = `tbox bx s-review t-${key}`;
    const own = { fill: named('--tone', was.fill), line: named('--tone-line', was.line), deep: named('--bx-deep', was.deep), paper: named('--bx-page', was.paper), ink: named('--tone-ink', was.ink) };
    probe.className = '';
    return own;
  };
  const size = px(para.fontSize, now.text.size), lead = px(para.lineHeight, now.text.lead * size) / size, line = px(head.borderBottomWidth, 0), side = px(head.paddingLeft, 24);
  return {
    ...now, page: named('--page', now.page), card, edge: seen(css('').borderTopColor, now.edge), radius: px(css('').borderTopLeftRadius, now.radius),
    head: { from: seen(stops[0] ?? '', plain, card), to: seen(stops[stops.length - 1] ?? '', plain, card), line: line ? seen(head.borderBottomColor, now.head.line, card) : '', lineWidth: line, pad: [px(head.paddingTop, 14), side, px(head.paddingBottom, 12)], gap: now.head.gap },
    title: words(title, now.title), instr: words(instr, now.instr),
    text: { ...words(para, now.text), size, lead: Math.min(now.text.lead, lead), gap: Math.max(6, paras[1].getBoundingClientRect().top - paras[0].getBoundingClientRect().bottom) }, body: [px(body.paddingTop, 16), px(body.paddingBottom, 24)],
    muted: named('--muted', now.muted), hair: named('--hair', now.hair), hairStrong: named('--hair-strong', now.hairStrong), surface: named('--x-soft', named('--surface', now.surface)), tint: named('--tint', now.tint), tint2: named('--tint-strong', now.tint2), pen: named('--pen', now.pen), sun: named('--yl-sun', now.sun),
    tones: Object.fromEntries(Object.entries(now.tones).map(([key, was]) => [key, toned(key, was)])),
  };
}
