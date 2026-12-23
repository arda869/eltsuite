import type { Corrections, Own } from './settings';

// What is put right as you type (autoCorrect.ts does it in the editor). Pure: the words up to the cursor go in,
// what to change comes out. Common misspellings are the spelling check's own job (src/spelling), everywhere.

export type Kind = 'quotes' | 'dashes' | 'ellipsis' | 'arrows' | 'fractions' | 'capitals' | 'own';
/** Replace `before` from `from` to `to` with `text`. */
export type Fix = { from: number; to: number; text: string; kind: Kind };

const FRACTIONS: Record<string, string> = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔' };
const SHORT = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|approx|no|nos|p|pp|mr|mrs|ms|dr|prof|st|fig|ex|sb|sth|adj|adv|a\.m|p\.m|dept|min|max|incl|esp|[a-z])\.$/i;
const AFTER_APOSTROPHE = /^(?:em|til|cause|cos|tis|twas|n|bout|cuz|\d0s)$/i;
const ENDS = /[\s.,;:!?)\]”’…]/;

/** Words nobody should put right: phonemic text, a web or email address, a sentence marked wrong with an asterisk. */
export function leaveAlone(before: string): boolean {
  const line = before.slice(before.lastIndexOf('\n') + 1), token = /\S*$/.exec(line.replace(/\s$/, ''))?.[0] ?? '';
  if (/[@\\]|:\/\/|^www\.|^[\w-]+\.(?:com|org|net|co|uk|edu)\b/i.test(token)) return true;
  if (/[\u0250-\u02af\u02c8\u02cc\u02d0θðŋæɪʊ]/.test(token)) return true;
  // Inside slashes or square brackets that are still open: /sɪn/ or [sɪn].
  if (/(?:^|\s)\/[^/\s\d][^/\s]*$/.test(line) || /(?:^|\s)\[[^\]\s]*$/.test(line)) return true;
  const last = line.split(/(?<=[.!?…])\s+/).pop() ?? '';
  return /^\s*[*✗✘]/.test(last) || /^[*✗✘]/.test(line.trimStart()) && !/[.!?]\s/.test(line);
}

export type Where = { /** The start of this text is the start of a sentence too (a paragraph, not a list item or a cell). */ opens: boolean };
/** The change for the character just typed, the last one of `before`. A gap or a picture in the text is \uFFFC. */
export function fixFor(before: string, on: Corrections, where: Where): Fix | null {
  const n = before.length, c = before[n - 1];
  if (!c || leaveAlone(c === ' ' ? before.slice(0, -1) : before)) return null;
  const prev = before[n - 2] ?? '';
  if (on.ellipsis && c === '.') {
    if (prev === '…') return { from: n - 2, to: n, text: '....', kind: 'ellipsis' }; // a dotted line to write on, not a pause
    if (/(?:^|[^.])\.\.\.$/.test(before)) return { from: n - 3, to: n, text: '…', kind: 'ellipsis' };
  }
  if (on.arrows) {
    if (/(?:^|[^-])->$/.test(before)) return { from: n - 2, to: n, text: '→', kind: 'arrows' };
    if (/←>$/.test(before)) return { from: n - 2, to: n, text: '↔', kind: 'arrows' };
    if (before.endsWith('<-')) return { from: n - 2, to: n, text: '←', kind: 'arrows' };
    if (/(?:^|[^=])=>$/.test(before)) return { from: n - 2, to: n, text: '⇒', kind: 'arrows' };
  }
  if (on.dashes) {
    // A line of hyphens is a line, and word -- word or word--word is a dash.
    if (c === '-' && /[^\s-]\s?--$/.test(before)) return { from: n - 2, to: n, text: '–', kind: 'dashes' };
    if (c === '-' && prev === '–') return { from: n - 2, to: n, text: '—', kind: 'dashes' };
    if (c === ' ' && /[^\s-] - $/.test(before)) return { from: n - 2, to: n - 1, text: '–', kind: 'dashes' };
  }
  if (on.quotes && /(?:^|\s)‘n'$/i.test(before)) return { from: n - 3, to: n, text: `’${prev}’`, kind: 'quotes' }; // rock ’n’ roll
  if (on.quotes && (c === '"' || c === "'")) {
    const opens = !prev || /[\s([{<—–“‘\uFFFC/]/.test(prev);
    // 5'10" and 6" are feet and inches.
    if (!opens && /\d/.test(prev) && (c === '"' ? !before.slice(0, -1).includes('“') || /\d['’′]\d+"$/.test(before) : false)) return null;
    return { from: n - 1, to: n, text: c === '"' ? (opens ? '“' : '”') : opens ? '‘' : '’', kind: 'quotes' };
  }
  if (!ENDS.test(c)) return null;
  const head = before.slice(0, -1);
  if (on.quotes) {
    const m = /‘(\w+)$/.exec(head);
    if (m && AFTER_APOSTROPHE.test(m[1])) return { from: m.index, to: m.index + 1, text: '’', kind: 'quotes' };
  }
  if (on.fractions) {
    const m = /(?:^|[\s(])(\d\/\d)$/.exec(head);
    if (m && FRACTIONS[m[1]]) return { from: head.length - 3, to: head.length, text: FRACTIONS[m[1]], kind: 'fractions' };
  }
  const own = ownFor(head, on.own);
  if (own) return own;
  if (on.capitals) {
    if (/(?:^|[\s“‘(])i$/.test(head) && /[\s,;!?]/.test(c)) return { from: head.length - 1, to: head.length, text: 'I', kind: 'capitals' };
    const m = /(^|[.!?]["”’')\]]*\s+)(["“‘(]*)([a-z][a-z’'-]*)$/.exec(head);
    if (m && c !== ')' && (m[1] || where.opens)) {
      const lead = before.slice(0, m.index + m[1].length).trimEnd();
      if (!SHORT.test(lead) && !lead.endsWith('...') && !(m[3].length === 1 && c !== ' ') && !/^i[A-Z]/.test(m[3])) { const at = m.index + m[1].length + m[2].length; return { from: at, to: at + 1, text: before[at].toUpperCase(), kind: 'capitals' }; }
    }
  }
  return null;
}
function ownFor(head: string, own: Own[]): Fix | null {
  for (const o of own) {
    if (!o.from || head.length < o.from.length) continue;
    const at = head.length - o.from.length, got = head.slice(at);
    if (/[\p{L}\p{N}]/u.test(o.from[0]) && /[\p{L}\p{N}’'\uFFFC]/u.test(head[at - 1] ?? '')) continue;
    if (got !== o.from && got.toLowerCase() !== o.from.toLowerCase()) continue;
    const up = got !== o.from && got[0] !== o.from[0] && got[0] === got[0].toUpperCase();
    return { from: at, to: head.length, text: up ? o.to[0].toUpperCase() + o.to.slice(1) : o.to, kind: 'own' };
  }
  return null;
}
