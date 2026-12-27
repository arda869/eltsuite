// What an emoji is, in plain logic: finding them in text, the name of each one's picture, skin tones, and what
// typing a colon or a :) means. Text always keeps the real characters; the rest of src/emoji only draws them.

// Emoji newer than the browser are found by their place in the tables that Unicode keeps for emoji.
const NEW = '\\u{1F6D5}-\\u{1F6DF}\\u{1FA70}-\\u{1FAFF}', TONE = '[\\u{1F3FB}-\\u{1F3FF}]', NOT_ALONE = '(?![0-9#*\\u{1F1E6}-\\u{1F1FF}])';
const BASE = '[\\p{Emoji_Modifier_Base}\\u{1FAC3}-\\u{1FAC5}\\u{1FAF0}-\\u{1FAFF}]', PART = `${NOT_ALONE}[\\p{Emoji}${NEW}](?:\\uFE0F|${TONE})?`;
const ONE = [
  '[0-9#*]\\uFE0F?\\u20E3', // keycaps
  '[\\u{1F1E6}-\\u{1F1FF}]{2}', // flags of countries
  '\\u{1F3F4}[\\u{E0030}-\\u{E007A}]+\\u{E007F}', // and of England, Scotland and Wales
  `${PART}(?:\\u200D${PART})+`, // joined: a teacher, a family, a heart on fire
  `${BASE}\\uFE0F?${TONE}`,
  `${NOT_ALONE}[\\p{Emoji}]\\uFE0F`, // a sign that is asked to be an emoji
  `${NOT_ALONE}[\\p{Emoji_Presentation}${NEW}](?!\\uFE0E)`,
  '[\\uee10-\\ueeff]', // our own (functions/emoji/teaching.js)
  '\\u2764(?!\\uFE0E)', // a heart copied without its “as an emoji” mark; ✓ ☺ ★ and the other plain signs stay text
].join('|');
const ALL = new RegExp(ONE, 'gu'), ANY = new RegExp(ONE, 'u'), WHOLE = new RegExp(`^(?:${ONE})$`, 'u');
// Almost no text has one, and this is asked of every piece of text the app draws.
const MAYBE = /[\u00a9\u00ae\u203c-\u3299\ud83c-\ud83e\uee10-\ueeff]/;

export type Piece = { t: string; code?: string };
export const hasEmoji = (s: string) => MAYBE.test(s) && ANY.test(s);
export const isEmoji = (s: string) => MAYBE.test(s) && WHOLE.test(s);
/** The name of its picture: its code points without the “as an emoji” mark (1f44d-1f3fd). */
export const codeOf = (emoji: string) => [...emoji].map((c) => c.codePointAt(0)!.toString(16)).filter((c) => c !== 'fe0f').join('-');
/** The text in order, each emoji apart with the name of its picture. */
export function piecesOf(s: string): Piece[] {
  if (!MAYBE.test(s)) return [{ t: s }];
  const out: Piece[] = [];
  let at = 0;
  for (const m of s.matchAll(ALL)) {
    if (m.index > at) out.push({ t: s.slice(at, m.index) });
    out.push({ t: m[0], code: codeOf(m[0]) });
    at = m.index + m[0].length;
  }
  if (at < s.length || !out.length) out.push({ t: s.slice(at) });
  return out;
}

const HAS_TONES = new RegExp(`^${BASE}$`, 'u'), TONES = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
/** An emoji that has skin tones, in one of them (1 light to 5 dark, 0 none). Everyone in it has the same. */
export function toned(emoji: string, tone: number): string {
  if (!TONES[tone]) return emoji;
  const parts = emoji.split('\u200d');
  return parts.map((p) => { const base = String.fromCodePoint(p.codePointAt(0)!); return HAS_TONES.test(base) && !(parts.length > 1 && base === '\u{1F91D}') ? base + TONES[tone] : p; }).join('\u200d');
}

// ------------------------------------------------------------------ typing
const AS_TYPED: Record<string, string> = { ':)': '🙂', ':-)': '🙂', ';)': '😉', ';-)': '😉', ':(': '🙁', ':-(': '🙁', ':D': '😃', ':-D': '😃', ':P': '😛', ':-P': '😛', ":'(": '😢', ':’(': '😢' };
export type Typed = { from: number; to: number; emoji: string };
/** A :) just finished, on its own at the start or after a space. <3 waits for a space or Enter: it may be “<30 words”. */
export function smileyBefore(before: string, enter = false): Typed | null {
  const m = enter ? null : /(?:^|\s)([:;]['’]?-?[()DP])$/.exec(before), emoji = m && AS_TYPED[m[1]];
  if (emoji) return { from: before.length - m[1].length, to: before.length, emoji };
  const heart = enter ? /(?:^|\s)<3$/.test(before) : /(?:^|\s)<3\s$/.test(before);
  return heart ? { from: before.length - (enter ? 2 : 3), to: before.length - (enter ? 0 : 1), emoji: '❤️' } : null;
}
// A colon that may start a name: the first thing on the line, or after a space, an opening bracket or quote, or another
// emoji. So 10:30, 3:2, “Anna: hello”, https: and C: are left alone.
const START = `(?:^|[\\s(\\[“‘"'\\uFFFC\\uFE0F]|${TONE}|[\\p{Emoji_Presentation}${NEW}\\uee10-\\ueeff])`;
const OPEN = new RegExp(`${START}(:([+-]1?|\\p{L}[\\p{L}\\p{N}_+'’-]*))$`, 'u'), SHUT = new RegExp(`${START}(:([\\p{L}\\p{N}+-][\\p{L}\\p{N}_+'’-]{0,40}):)$`, 'u');
/** The name being typed after a colon: two letters or more (or +1, -1). */
export function nameBefore(before: string): { from: number; name: string } | null {
  const m = OPEN.exec(before);
  return m && m[2].length > 1 ? { from: before.length - m[1].length, name: m[2] } : null;
}
/** A name closed with a colon (:thumbsup:). */
export function closedName(before: string): { from: number; name: string } | null {
  const m = SHUT.exec(before);
  return m ? { from: before.length - m[1].length, name: m[2] } : null;
}

/** How many emoji a message is made of when it is nothing else, up to three; otherwise 0. */
export function onlyEmoji(s: string): number {
  const all = piecesOf(s.trim()).filter((p) => p.code || p.t.trim());
  return all.length <= 3 && all.every((p) => p.code) ? all.length : 0;
}
