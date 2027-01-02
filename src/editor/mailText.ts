// Plain text copied from an email: every line broken at the same width, “>” in front of what was quoted, and lists
// typed with stars. It becomes paragraphs and lists again. A poem, a dialogue or a list of words keeps its lines: a
// line is joined to the next only when the next word had no room on it.

export type MailBlock = { list: string[] } | { text: string };

const QUOTE = /^\s*(?:>\s?)+/, STAR = /^\s*[*•]\s+(?=\S)/, END = /[.?!:…]["'”’)\]]*$/;
// Somebody speaking, a numbered line, or a dash: the start of a line of its own.
const OWN = /^(?:[\p{Lu}][\p{L}.’' -]{0,20}:\s|\(?\d{1,3}[.)]\s|\(?[a-zA-Z][.)]\s|[-–—]\s|_{3,}|={3,}|-{2,})/u;
const MIN = 55, MAX = 110;

/** The text put right, or null when there is nothing in it to put right. */
export function tidyMail(raw: string): MailBlock[] | null {
  let lines = raw.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map((l) => l.trimEnd());
  const full = lines.filter((l) => l.trim());
  if (full.length < 2) return null;
  const quoted = full.filter((l) => QUOTE.test(l)).length;
  if (quoted >= 2) lines = lines.map((l) => l.replace(QUOTE, ''));
  const stars = lines.filter((l) => STAR.test(l)).length >= 2;
  const width = Math.max(...lines.map((l) => l.length));
  // The next word didn't fit: the program that sent the email broke the line, not the writer.
  const broken = (i: number) => {
    const a = lines[i], b = lines[i + 1];
    if (width < MIN || width > MAX || !a?.trim() || !b?.trim() || STAR.test(b) || OWN.test(b.trim())) return false;
    return a.length >= width * 0.7 && a.length + 1 + b.trim().split(/\s/)[0].length > width - 2;
  };
  const middle = lines.map((l, i) => i).filter((i) => broken(i) && !END.test(lines[i]));
  // Lines of a poem start with a capital. The middle of a sentence mostly doesn't.
  const prose = middle.length > 0 && middle.filter((i) => !/^\p{Lu}/u.test(lines[i + 1].trim())).length >= middle.length * 0.6;
  const joins = (i: number) => prose && broken(i) && (!END.test(lines[i]) || middle.length > 1);
  if (!prose && !stars && quoted < 2) return null;
  const out: MailBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const star = stars && STAR.test(lines[i]);
    let text = lines[i].replace(star ? STAR : /^\s+/, '').trim();
    while (joins(i)) text += ' ' + lines[++i].trim();
    const last = out[out.length - 1];
    if (!star) out.push({ text });
    else if (last && 'list' in last) last.list.push(text);
    else out.push({ list: [text] });
  }
  return out;
}
