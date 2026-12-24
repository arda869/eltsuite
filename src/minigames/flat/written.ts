import { C, type Sheet } from './sheet';

// What the sentence games of the simple look share: the strip of paper the sentence is written on as it grows, and words that
// are all one size.

/** Words, a gap still to fill, or the mark that closes the sentence. ink: 'none' keeps its room and shows nothing. */
export type Bit = { text: string; ink?: string; gap?: boolean };
/** Words given away when a sentence is missed: dark enough to read on cream paper. */
export const GIVEN = '#ab3d22';
const stuck = (b: Bit) => /^[.,!?;:…]/.test(b.text);

/** The strip, with its middle in the middle of this box (fractions of the frame). `like`: the longest it will have to hold, so the letters keep one size. */
export function strip(s: Sheet, box: { x: number; y: number; w: number; h: number }, bits: Bit[], like = '') {
  const w = box.w * s.w, h = box.h * s.h;
  s.put(s.piece(`strip${Math.round(w)}|${JSON.stringify(bits)}|${like}`, [-w / 2, -h / 2, w / 2, h / 2], (c) => {
    const { g } = c, sp = s.wide('a a', 1) - s.wide('aa', 1), wide = (b: Bit) => (b.gap ? 1.6 : s.wide(b.text, 1)), W = w - 44;
    const wrap = (list: Bit[], size: number) => { const rows: Bit[][] = [[]]; let at = 0; for (const b of list) { const n = wide(b) * size; if (at && !stuck(b) && at + n > W) { rows.push([]); at = 0; } rows[rows.length - 1].push(b); at += n + sp * size; } return rows; };
    const long = (row: Bit[]) => row.reduce((n, b, i) => n + wide(b) + (i && !stuck(b) ? sp : 0), 0), fits = (list: Bit[], size: number) => { const r = wrap(list, size); return r.length * size * 1.16 <= h * 0.94 && r.every((q) => long(q) * size <= W); };
    let size = Math.min(58, h * 0.5); const whole = like.split(' ').filter(Boolean).map((text) => ({ text })); while (size > 15 && !(fits(whole, size) && fits(bits, size))) size -= 1;
    c.rect(-w / 2, -h / 2, w, h, C.cream, 8, 3); g.font = `600 ${size}px Fraunces, Georgia, serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const rows = wrap(bits, size); rows.forEach((row, r) => { let x = (-long(row) * size) / 2; const y = (r - (rows.length - 1) / 2) * size * 1.16 + size * 0.3; row.forEach((b, i) => { if (i && !stuck(b)) x += sp * size; g.fillStyle = b.ink ?? C.ink; if (b.gap) g.fillRect(x, y + size * 0.1, 1.6 * size, Math.max(3, size * 0.07)); else if (b.ink !== 'none') g.fillText(b.text, x, y); x += wide(b) * size; }); });
  }), box.x * s.w, box.y * s.h);
}
/** The size every one of these words can have: as large as the rows were laid out for, and never wider than its own place. */
export const alike = (s: Sheet, size: number, words: { text: string; room: number }[]) => Math.min(size, ...words.map((w) => w.room / Math.max(0.3, s.wide(w.text, 1))));
/** The first letter of a word finds it: the one that comes next, if it can be that one. */
export const startsWith = (word: string, k: string) => word.toLocaleLowerCase('en').startsWith(k.toLocaleLowerCase('en'));
