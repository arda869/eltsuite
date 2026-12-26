// The typefaces words with formatting are drawn in, one for each look (dressDraw.ts), and colours that can be read on any sign.

/** How the words look round here. css: the typeface at this size, for words that are bold, slanted or neither. beside: some of the words
 * next to them are bold, so these are lighter than they usually are here, and the bold ones can be told apart. */
export type Hand = { css: (size: number, bold: boolean, slant: boolean, beside: boolean) => string; accent: string; /** Bold is drawn round with a line this thick, where the typeface has no weight heavy enough. */ round?: number };
const quiet = (name: string, usual: number, most: number): Hand['css'] => (n, b, i, beside) => `${i ? 'italic ' : ''}${b ? most : beside ? 400 : usual} ${n}px ${name}`;
export const HANDS: Record<'young' | 'adult' | 'simple', Hand> = {
  young: { css: (n, _, i) => `${i ? 'italic ' : ''}${n}px "Lilita One", Karla, sans-serif`, accent: '#c8372f', round: 0.055 },
  adult: { css: quiet('Karla, sans-serif', 700, 800), accent: '#a8481f' },
  simple: { css: quiet('Fraunces, Georgia, serif', 600, 600), accent: '#c24f33', round: 0.022 },
};

const rgb = (c: string) => { const n = parseInt(c.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** How light a colour is, from 0 to 1. */
export const lum = (c: string) => { const [r, g, b] = rgb(c).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const mix = (a: string, b: string, k: number) => { const [x, y] = [rgb(a), rgb(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** A colour that can be read where this ink can: lighter on a dark board, darker on a pale one. */
export function readable(c: string, ink: string) { const pale = lum(ink) > 0.4; let out = c; for (let i = 0; i < 6 && (pale ? lum(out) < 0.32 : lum(out) > 0.24); i++) out = mix(out, pale ? '#ffffff' : '#000000', 0.22); return out; }
