// Tools → Check accessibility: what makes a Collab document hard to use with a screen reader, a
// keyboard or weak eyesight, each with a way to fix it. Pictures with no description (unless marked
// as decorative), skipped heading levels, links that don't say where they go, tables with no
// headings and text colours too faint to read. Pure functions: test/collab-word.test.mjs.

export type CheckBlock = { id: string; from?: number; to?: number } & (
  | { kind: 'image'; alt?: string; decorative?: boolean }
  | { kind: 'heading'; level: number; text?: string }
  | { kind: 'table'; dataTable?: boolean; headerRow?: boolean; headerColumn?: boolean }
  | { kind: 'link'; text: string; href?: string }
  | { kind: 'text'; text: string; colour: string; background: string; large?: boolean }
);
export type Rule = 'image' | 'heading' | 'table' | 'link' | 'contrast';
export type Issue = { id: string; rule: Rule; title: string; fix: string; from?: number; to?: number; level?: number; ratio?: number; text?: string };

// Link text that says nothing about where the link goes.
export const UNCLEAR_LINK = /^(?:click here|click|here|more|read more|learn more|link|this link|this|go|open|see here)?$/iu;
// Link text that is only a web address: a screen reader spells it out and it says nothing.
export const BARE_ADDRESS = /^(?:(?:https?:\/\/|www\.)\S+|[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?)$/iu;

// The checks, in document order. Never changes what it is given.
export function reviewBlocks(blocks: readonly CheckBlock[]): Issue[] {
  const issues: Issue[] = [];
  let level = 0;
  for (const b of blocks) {
    const at = { id: b.id, from: b.from, to: b.to };
    if (b.kind === 'image' && !b.decorative && !b.alt?.trim()) issues.push({ ...at, rule: 'image', title: 'A picture has no description', fix: 'Describe it for people who can’t see it, or mark it as decorative.' });
    if (b.kind === 'heading') {
      if (b.level > level + 1) issues.push({ ...at, rule: 'heading', title: `Heading ${b.level} comes after ${level ? `heading ${level}` : 'the title'}`, fix: 'Check the skipped heading level.', level: level + 1, text: b.text });
      level = b.level;
    }
    if (b.kind === 'table' && b.dataTable && !b.headerRow && !b.headerColumn) issues.push({ ...at, rule: 'table', title: 'A table has no headings', fix: 'Identify the row or column headings.' });
    if (b.kind === 'link' && (UNCLEAR_LINK.test(b.text.trim()) || BARE_ADDRESS.test(b.text.trim()))) issues.push({ ...at, rule: 'link', title: b.text.trim() ? `The link “${b.text.trim()}” doesn’t say where it goes` : 'A link has no words', fix: 'Describe where this link goes.', text: b.text });
    if (b.kind === 'text') {
      const ratio = contrastRatio(b.colour, b.background);
      if (ratio !== null && ratio < (b.large ? 3 : 4.5)) issues.push({ ...at, rule: 'contrast', title: 'Text is hard to read against its background', fix: `Use a darker colour. These colours have a contrast of ${ratio.toFixed(1)} to 1; ${b.large ? 'large text needs 3' : 'text needs 4.5'} to 1.`, ratio, text: b.text });
    }
  }
  return issues;
}

// ------------------------------------------------------------------ contrast (WCAG 2.2)
export function parseColour(c: string): [number, number, number] | null {
  const s = c.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return [...m[1]].map((x) => parseInt(x + x, 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as [number, number, number];
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  if (s === 'white') return [255, 255, 255];
  if (s === 'black') return [0, 0, 0];
  return null;
}
const channel = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: [number, number, number]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
export function contrastRatio(a: string, b: string): number | null {
  const x = parseColour(a), y = parseColour(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

// ------------------------------------------------------------------ from the document
type PMNode = {
  type: { name: string }; attrs: Record<string, unknown>; nodeSize: number; childCount: number; isText: boolean; isTextblock: boolean; text?: string; textContent: string;
  marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[];
  child: (i: number) => PMNode;
  descendants: (f: (n: PMNode, pos: number, parent: PMNode | null) => boolean | void) => void;
};
export type CheckOptions = { colour: (key: string) => string | null; highlight: (key: string) => string | null; page: string; pt?: number };

// The blocks the checks look at, with where each is in the document.
export function checkBlocks(doc: PMNode, o: CheckOptions): CheckBlock[] {
  const out: CheckBlock[] = [];
  let link: Extract<CheckBlock, { kind: 'link' }> | null = null;
  let run: Extract<CheckBlock, { kind: 'text' }> | null = null;
  doc.descendants((n, pos, parent) => {
    const name = n.type.name;
    if (name === 'image' || name === 'picture') { out.push({ id: `image-${pos}`, kind: 'image', alt: String(n.attrs.alt ?? ''), decorative: !!n.attrs.decorative, from: pos, to: pos + n.nodeSize }); return false; }
    if (name === 'heading') out.push({ id: `heading-${pos}`, kind: 'heading', level: Number(n.attrs.level) || 1, text: n.textContent, from: pos, to: pos + n.nodeSize });
    if (name === 'table') {
      const rows = Array.from({ length: n.childCount }, (_, i) => n.child(i));
      const cells = (r: PMNode) => Array.from({ length: r.childCount }, (_, i) => r.child(i));
      const cols = rows.length ? Math.max(...rows.map((r) => r.childCount)) : 0;
      out.push({ id: `table-${pos}`, kind: 'table', dataTable: rows.length >= 2 && cols >= 2, headerRow: !!rows.length && cells(rows[0]).every((c) => c.type.name === 'tableHeader'), headerColumn: !!rows.length && rows.every((r) => r.childCount > 0 && r.child(0).type.name === 'tableHeader'), from: pos, to: pos + n.nodeSize });
    }
    if (n.isTextblock) { link = null; run = null; }
    if (!n.isText) return;
    const mark = (k: string) => n.marks.find((m) => m.type.name === k);
    const href = mark('link')?.attrs.href as string | undefined;
    if (href) {
      if (link && link.href === href && link.to === pos) { link.text += n.text ?? ''; link.to = pos + n.nodeSize; }
      else { link = { id: `link-${pos}`, kind: 'link', text: n.text ?? '', href, from: pos, to: pos + n.nodeSize }; out.push(link); }
    } else link = null;
    const colourKey = mark('textColor')?.attrs.color as string | undefined;
    const highlightKey = mark('highlight')?.attrs.color as string | undefined;
    if (colourKey || highlightKey) {
      const colour = colourKey ? o.colour(colourKey) : '#262420';
      const background = highlightKey ? o.highlight(highlightKey) : o.page;
      if (!colour || !background) { run = null; return; }
      const pt = Number(mark('fontStyle')?.attrs.pt) || o.pt || 12;
      const large = parent?.type.name === 'heading' || pt >= 18 || (!!mark('bold') && pt >= 14);
      if (run && run.colour === colour && run.background === background && run.to === pos) { run.text += n.text ?? ''; run.to = pos + n.nodeSize; run.large = run.large && large; }
      else { run = { id: `text-${pos}`, kind: 'text', text: n.text ?? '', colour, background, large, from: pos, to: pos + n.nodeSize }; out.push(run); }
    } else run = null;
  });
  return out;
}
