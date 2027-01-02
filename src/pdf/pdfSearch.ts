import { getPdf } from './PdfStack';
import { ocrText } from './ocr';
import { fold, placesOf } from './hitPlaces';
import { editsVersion } from './edit/records';

// Searching a PDF: each page's own text, or the words OCR found on a scanned page.
// Accents and capitals don't matter ("cafe" finds "café").

export { fold };

// The same, with where each letter came from: `at[i]` is the place in `s` of letter i of `text`.
function foldAt(s: string): { text: string; at: number[] } {
  let text = '';
  const at: number[] = [];
  for (let i = 0; i < s.length; ) {
    const c = String.fromCodePoint(s.codePointAt(i)!), f = fold(c);
    if (f && !(f === ' ' && text.endsWith(' '))) { text += f; for (let k = 0; k < f.length; k++) at.push(i); }
    i += c.length;
  }
  at.push(s.length);
  return { text, at };
}

const cache = new Map<string, Promise<string[]>>();
export function pageTexts(src: string, first: number, count: number, rev = 0): Promise<string[]> {
  const key = `${src}|${first}|${count}|${rev}|${editsVersion(src)}`;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const pdf = await getPdf(src, '', rev);
      const out: string[] = [];
      for (let i = 0; i < count; i++) {
        const n = i + first;
        if (n >= pdf.numPages) break;
        const page = await pdf.getPage(n + 1), tc = await page.getTextContent(), { width: w, height: h } = page.getViewport({ scale: 1 });
        const own = (tc.items as { str?: string; hasEOL?: boolean }[]).map((t) => (t.str ?? '') + (t.hasEOL ? '\n' : ' ')).join('');
        out.push(ocrText(src, n, { w, h }) || own);
      }
      return out;
    })().catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key)!;
}
// Scanned pages get their words later (after Read the text): start again then.
export const forgetTexts = () => cache.clear();

/** `line`: the words round a match, for the line under the search box, with the match itself in the middle. */
export type Hit = { page: number; at: number; line: { before: string; hit: string; after: string } };
// A title set with its letters apart is read one letter at a time: “U N I T” is UNIT again.
const tidy = (s: string) => s.replace(/(?<![\p{L}\p{N}])(?:\p{L} ){2,}\p{L}(?![\p{L}\p{N}])/gu, (w) => w.replace(/ /g, '')).replace(/\s+/g, ' ');
export function findHits(texts: string[], query: string, max = 500): Hit[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const hits: Hit[] = [];
  texts.forEach((t, page) => {
    const { text, at } = foldAt(t);
    let i = text.indexOf(q);
    while (i >= 0 && hits.length < max) {
      const from = at[i], to = at[i + q.length];
      // A few words before the match, from the start of a word, so the match is always in sight.
      const back = Math.max(0, from - 28), cut = back ? back + t.slice(back, from).search(/\s/) + 1 : 0;
      const end = Math.min(t.length, to + 60);
      hits.push({ page, at: i, line: { before: (cut ? '…' : '') + tidy(t.slice(cut, from)).trimStart(), hit: tidy(t.slice(from, to)), after: tidy(t.slice(to, end)).trimEnd() + (end < t.length ? '…' : '') } });
      i = text.indexOf(q, i + q.length);
    }
  });
  return hits;
}

// The letters of a match are lit where they stand (the browser's own highlights); one that can't lights the whole piece
// of text the match is in, as .pdf-hit in styles.css.
const ALL = 'pdf-hits', NOW = 'pdf-hit-now';
const lights = () => ('highlights' in CSS && typeof Highlight === 'function' ? CSS.highlights : null);

// Match the rendered text in reading order so Next highlights the selected occurrence, including
// when a page contains several matches or a phrase runs across text-layer spans.
export function markHits(root: ParentNode, query: string, hits: Hit[], selected: number) {
  const q = fold(query.trim()), m = lights();
  root.querySelectorAll('.pdf-hit, .pdf-hit-on').forEach((el) => el.classList.remove('pdf-hit', 'pdf-hit-on', 'lit'));
  m?.delete(ALL); m?.delete(NOW);
  if (q.length < 2 || !hits.length) return;
  const others: Range[] = [], now: Range[] = [];
  const current = hits[selected]?.page;
  const currentOrdinal = hits.slice(0, selected).filter((h) => h.page === current).length;
  const layers = [...root.querySelectorAll<HTMLElement>('.textLayer')];
  layers.forEach((layer, page) => {
    if (!hits.some((h) => h.page === page)) return;
    const spans = [...layer.querySelectorAll<HTMLElement>('span')].filter((s) => !s.children.length);
    const pieces: { span: HTMLElement; from: number; to: number; at: number[] }[] = [];
    let text = '';
    for (const span of spans) {
      if (text) text += ' ';
      const from = text.length, piece = foldAt(span.textContent ?? '');
      text += piece.text;
      pieces.push({ span, from, to: text.length, at: piece.at });
    }
    const here = hits.filter((h) => h.page === page);
    placesOf(here, text, q).forEach(({ at, near }, ordinal) => {
      const on = page === current && ordinal === currentOrdinal;
      // A word read from a scan that has no place of its own: the words on its line are lit instead.
      if (at === null) {
        const by = near === null ? undefined : pieces.find((p) => p.to > near)?.span, row = by && spans.filter((s) => Math.abs(s.offsetTop - by.offsetTop) < by.offsetHeight * 0.6);
        row?.forEach((s) => s.classList.add(on ? 'pdf-hit-on' : 'pdf-hit'));
        return;
      }
      for (const piece of pieces) {
        if (piece.from < at + q.length && piece.to > at) {
          piece.span.classList.add(on ? 'pdf-hit-on' : 'pdf-hit');
          const words = piece.span.firstChild;
          if (!m || !(words instanceof Text)) continue;
          piece.span.classList.add('lit');
          const r = document.createRange();
          r.setStart(words, piece.at[Math.max(0, at - piece.from)]);
          r.setEnd(words, piece.at[Math.min(piece.to, at + q.length) - piece.from]);
          (on ? now : others).push(r);
        }
      }
    });
  });
  if (others.length) m?.set(ALL, new Highlight(...others));
  if (now.length) m?.set(NOW, new Highlight(...now));
}
