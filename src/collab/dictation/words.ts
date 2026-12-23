// What was said, ready to go into the text at the cursor. Pure.
export type Piece = string | 'line' | 'paragraph';
const BREAK = /(^|[.,!?;:…]\s*|\n)new (line|paragraph)(?=\s*[.,!?;:…]|\s*$|\n)[.,!?;:…]*\s*/gi;
/** Said on their own, “new line” and “new paragraph” start one. */
export function piecesOf(said: string): (string | { break: 'line' | 'paragraph' })[] {
  const out: (string | { break: 'line' | 'paragraph' })[] = [], text = said.replace(/[ \t]+/g, ' ').trim();
  let at = 0;
  for (const m of text.matchAll(BREAK)) {
    const before = (text.slice(at, m.index) + m[1]).trim();
    if (before && !/^[.,;:]+$/.test(before)) out.push(before.replace(/[,;:]$/, '.'));
    out.push({ break: m[2].toLowerCase() as 'line' | 'paragraph' });
    at = m.index + m[0].length;
  }
  const rest = text.slice(at).trim();
  if (rest) out.push(rest);
  return out;
}
/** With a space before it where the words there need one, and no capital in the middle of a sentence. */
export function joined(before: string, text: string): string {
  const last = before[before.length - 1] ?? '';
  const mid = !!before.trim() && !/[.!?…:\n]["”’)]*\s*$/.test(before), first = /^[\p{L}’']+/u.exec(text)?.[0] ?? '';
  const small = mid && COMMON.has(first.toLowerCase()) ? text[0].toLowerCase() + text.slice(1) : text;
  return (last && !/[\s([{“‘/–—-]/.test(last) && !/^[.,;:!?…)\]”’]/.test(small) ? ' ' : '') + small;
}
// Words that have a capital only because we stopped listening before them: names keep theirs.
const COMMON = new Set('a an the and but or so because if when while then that this these those it he she we they you there in on at to of for with from by as is are was were do does did have has had will would can could should may might must not no my your his her our their its what which who where why how all some any each every'.split(' '));

/** When to send what was said: at a pause once there is enough of it, and never more than 40 seconds at once. Each
 * piece counts once towards the day’s transcriptions, so short pieces are not sent one by one. */
export const ENOUGH = 14, MOST = 40, PAUSE = 0.65, FORGOTTEN = 90;
export const shouldSend = (o: { length: number; spoken: number; quiet: number }) => o.spoken > 0.3 && ((o.length >= ENOUGH && o.quiet >= PAUSE) || o.length >= MOST || (o.quiet >= 2.5 && o.length >= 4));
