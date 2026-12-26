// The plain form of a task: ordinary text, with the questions and other elements in curly brackets.
//
//   I’d like to make a {gap: booking / reservation}, please.
//   Room {choose: 14 / 40 / 44; correct: 40}.
//   {match:
//   Do you have = a booking?
//   Could you fill in = this form?
//   }
//
// One grammar for everything: a name, a colon, then what it holds. “/” stands between options, “;” before a
// setting, “=” between two things that go together, and a new line (or “|”) between lines. “\” before a sign
// means the sign itself. This file only takes text apart: what each name means is in forms.ts.

const ESC = 0xe100;
export const OPEN = '\ue000', CLOSE = '\ue001';
/** The place of the element numbered n, while the text around it is read. */
export const holder = (n: number) => `${OPEN}${n}${CLOSE}`;
export const HOLDER = /\ue000(\d+)\ue001/;

// Curly quotes can follow a “\” too.
const CURLY = '“”';
const isSign = '[\ue100-\ue181]', plainSign = (c: string) => { const n = c.charCodeAt(0) - ESC; return n < 0x80 ? String.fromCharCode(n) : CURLY[n - 0x80]; };
/** Signs after a “\” become private characters, so nothing that takes the text apart sees them. Our own
 *  emoji (ee10 to eeff) are private characters too, and stay. */
export const protect = (text: string) => text.replace(/[\ue000-\uee0f\uef00-\uf8ff]/g, '').replace(/\r\n?/g, '\n').replace(/\\([!-/:-@[-`{-~“”])/g, (_, c: string) => String.fromCharCode(ESC + (CURLY.includes(c) ? 0x80 + CURLY.indexOf(c) : c.charCodeAt(0))));
/** The text as it is meant. */
export const signs = (text: string) => text.replace(new RegExp(isSign, 'g'), plainSign);
/** The text as it was typed. */
export const typed = (text: string) => text.replace(new RegExp(isSign, 'g'), (c) => '\\' + plainSign(c));

/** A name without its capitals, accents and signs, so “True/False”, “true or false” and “TRUE OR FALSE” meet. */
export const nameKey = (text: string) => signs(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Where the bracket that opens at `at` closes, or -1. */
export function closeOf(text: string, at: number, open = '{', close = '}'): number {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && !--depth) return i;
  }
  return -1;
}

/** Splits at a separator (a sticky pattern), but never inside an element’s own brackets. */
export function split(text: string, sep: RegExp, most = Infinity): string[] {
  const out: string[] = [], find = new RegExp(sep.source, sep.flags.includes('y') ? sep.flags : sep.flags + 'y');
  let from = 0, depth = 0;
  for (let i = 0; i < text.length;) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') depth = Math.max(0, depth - 1);
    if (!depth && out.length < most - 1) {
      find.lastIndex = i;
      const m = find.exec(text);
      if (m?.[0]) { out.push(text.slice(from, i)); i += m[0].length; from = i; continue; }
    }
    i++;
  }
  out.push(text.slice(from));
  return out;
}

const SLASH = /(?<![^\s])\/(?=\s|$)/;
// Words and numbers that hold a slash of their own.
const OWN_SLASH = /\d\/\d|\/\/|\b(?:and\/or|n\/a|w\/o|km\/h|m\/s|he\/she|she\/he|his\/her|him\/her|s\/he|either\/or|24\/7)\b/i;
/** The options in “a / b / c”. Without spaces, “a/b/c” is read the same way, unless the slash belongs to a word. */
export function optionsOf(text: string, bare = true): string[] {
  if (!text.trim()) return [];
  let parts = split(text, SLASH);
  if (parts.length === 1) parts = split(text, /\n/);
  if (parts.length === 1 && bare && text.includes('/') && !OWN_SLASH.test(text)) parts = split(text, /\//);
  return parts.map((x) => unquoted(x.trim()));
}
// An AI chat may put an answer in quotes: “booking” is booking. A “\” before the first one keeps them.
const unquoted = (text: string) => /^(["“])([^"“”]+)(["”])$/.exec(text)?.[2].trim() || text;

/** The two halves of “left = right” (or an arrow). The second is null when there is only one. */
export function halvesOf(text: string): [string, string | null] {
  for (const sep of [/\s=(?=\s|$)/, /(?:^)=(?=\s)/, /\s*(?:→|=>|->)\s*/, /\t+/, /(?<!=)=(?!=)/]) {
    const parts = split(text, sep, 2);
    if (parts.length === 2) return [parts[0].trim(), parts[1].trim()];
  }
  return [text.trim(), null];
}

/** How an element inside plain words was typed: read.ts fills this in. */
export const held = { text: (n: number): string => `${n}` };
/** One field of plain words: “ // ” starts a new line in it, and bold signs an AI chat added are left out. */
export const field = (text: string) => signs(text.replace(/\ue000(\d+)\ue001/g, (_, n: string) => held.text(Number(n))).replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s*<br\s*\/?>\s*/gi, '\n').replace(/(?:^|[ \t]+)\/\/(?=[ \t]|$)[ \t]*/g, '\n')
  .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1').replace(/^`([^`]+)`$/, '$1')).trim();

/** A line without the bullet or number an AI chat may have put before it. */
export const unbullet = (line: string) => line.replace(/^\s*(?:[-•–]\s+|\*\s+|\d{1,2}[.)]\s+)/, '').trim();

const yes = new Set(['yes', 'on', 'true', '']), no = new Set(['no', 'off', 'false', 'none']);
export const yesNo = (text: string | true): boolean | undefined => (text === true || yes.has(nameKey(text)) ? true : no.has(nameKey(text)) ? false : undefined);

/** How far apart two names are, for “did you mean”. */
export function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let was = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, was + (a[i - 1] === b[j - 1] ? 0 : 1)); was = up; }
  }
  return row[b.length];
}

/** Words as they are written in a field, a line or a paragraph. How carefully (0 to 2) is what the writer needs
 *  for them to read back the same: most words need nothing. */
export type Care = 0 | 1 | 2;
const escape = (text: string, what: RegExp) => text.replace(what, '\\$&');
export function words(text: string, care: Care, inItem = true, brackets = true): string {
  let t = text.replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\');
  if (brackets || care) t = escape(t, /[{}]/g);
  if (care === 1) t = inItem ? escape(t, /[;|=]|\/|<br|\*\*|\[(?=[^\]]*:)|^["“](?=[^"“”]+["”]$)/g) : t.replace(/^(\s*)([-*•+>#|~]|```|\d+(?=[.)]))/, (_, s: string, c: string) => (/\d/.test(c) ? s + c + '\\' : s + '\\' + c)).replace(/\[(?=[^\]]*[:(])|\*\*|==|~~|<(?=\/?(?:u|b|i|br|em|strong)\b)/g, '\\$&').replace(/\]\(/g, '\\](');
  if (care === 2) t = escape(t, /[;|=/*_~[\]<>`#:•–+-]|^["“](?=[^"“”]+["”]$)/g).replace(/^(\s*\d+)([.)])/, '$1\\$2');
  return t;
}
/** The same for one field of an element: a new line in it is “ // ”. */
export const fieldWords = (text: string, care: Care, brackets = true) => text.trim().split('\n').map((x) => words(x.trim(), care, true, brackets)).join(' // ').trim();
