// Where pages break in a Collab document: one set of rules for the editor's Pages view, the PDF
// download and, through the matching CSS and Word settings, Print and the Word download.
//
// The text is measured as one long flow with no page breaks. Between any two things that can go on
// different pages there is a gap: where the last one ends and where the next one starts. A gap can
// be a good place to break (ok), a place to avoid (keep with next, keep lines together, widow and
// orphan control, a table's heading row) or a place that must break (page break before).
// paginate() fills each page as far as it can, breaking at the last good gap that fits.

// A paragraph's line and page break settings (Format → Paragraph). Every paragraph keeps its lines
// together and controls widows and orphans unless the teacher turns that off; headings keep with
// the next paragraph, as in Word, so a heading or instruction never ends a page.
export type PageFlow = { keepNext: boolean; keepLines: boolean; widowControl: boolean; breakBefore: boolean };
export const FLOW_ATTRS = ['keepNext', 'keepLines', 'widowControl', 'breakBefore'] as const;
export function flowOf(type: string, attrs?: Record<string, unknown> | null): PageFlow {
  const a = attrs ?? {};
  return {
    keepNext: a.keepNext === true || (type === 'heading' && a.keepNext !== false),
    keepLines: a.keepLines !== false,
    widowControl: a.widowControl !== false,
    breakBefore: a.breakBefore === true,
  };
}

// A short paragraph just before a table, list, picture or task is that exercise's instructions:
// it goes on the page where the exercise starts. Turning Keep with next off for it lets it go.
export const INSTRUCTION_MAX = 200;
const NOT_EXERCISE = new Set(['paragraph', 'heading', 'blockquote', 'horizontalRule', 'docPageBreak', 'docSection', 'toc', 'refList', 'footnotes']);
export function leadsExercise(type: string, attrs: Record<string, unknown> | null | undefined, text: string, next?: string): boolean {
  const t = text.trim().length;
  return type === 'paragraph' && attrs?.keepNext !== false && t > 0 && t <= INSTRUCTION_MAX && !!next && !NOT_EXERCISE.has(next);
}

export type Gap = {
  end: number; // where what comes before ends (px in the flow)
  start: number; // where what comes next starts
  ok: boolean; // a good place for a page to end
  forced?: boolean; // a page break before what comes next
  repeat?: { top: number; height: number }; // a table's heading rows, repeated at the top of the next page
};
export type Cut = { end: number; start: number; repeat: { top: number; height: number } | null; gap: number };

// Breaks the flow into pages of `size` px. Returns where each page ends and the next one starts. When
// pages differ (a taller header on the first page, say), `size` gives the room on page `page`, which
// starts at the gap `gap` (-1: at no gap).
export function paginate(total: number, size: number | ((page: number, gap: number) => number), gaps: Gap[]): Cut[] {
  if (typeof size === 'number' && !(size > 0)) throw Error('A page needs room for text');
  const sorted = gaps.map((g, i) => ({ ...g, i })).sort((a, b) => a.start - b.start || a.end - b.end);
  const cuts: Cut[] = [];
  let from = 0, carry = 0;
  for (let guard = 0; guard < 10000; guard++) {
    const room = typeof size === 'number' ? size : Math.max(24, size(cuts.length, cuts[cuts.length - 1]?.gap ?? -1));
    const limit = from + room - carry;
    const ahead = sorted.filter((g) => g.start > from + 0.5);
    // A page break before something already at the top of a page adds no empty page.
    const forced = ahead.find((g) => g.forced && g.end > from + 1 && g.end <= limit + 0.5);
    let cut: Cut;
    if (forced) cut = { end: forced.end, start: forced.start, repeat: null, gap: forced.i };
    else if (total <= limit + 0.5) break;
    else {
      const fits = ahead.filter((g) => g.end <= limit + 0.5 && g.end > from + 0.5);
      const best = [...fits].reverse().find((g) => g.ok) ?? fits[fits.length - 1];
      // Something taller than a page and no gap inside it: the page ends where it is full.
      cut = best ? { end: best.end, start: best.start, repeat: best.repeat && best.repeat.height < room / 2 ? best.repeat : null, gap: best.i } : { end: limit, start: limit, repeat: null, gap: -1 };
    }
    cuts.push(cut);
    from = cut.start;
    carry = cut.repeat?.height ?? 0;
  }
  return cuts;
}

// The gaps inside a paragraph, between its lines. `lines` are each line's top and bottom.
export function lineGaps(lines: { top: number; bottom: number }[], flow: PageFlow): Gap[] {
  const out: Gap[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const before = i + 1, after = lines.length - before;
    const ok = !flow.keepLines && (!flow.widowControl || (before >= 2 && after >= 2));
    out.push({ end: lines[i].bottom, start: lines[i + 1].top, ok });
  }
  return out;
}

// Line boxes from the rectangles of a paragraph's text: rectangles on the same line become one.
export function linesOf(rects: { top: number; bottom: number; width: number }[]): { top: number; bottom: number }[] {
  const lines: { top: number; bottom: number }[] = [];
  for (const r of [...rects].filter((x) => x.width > 0.5 && x.bottom > x.top).sort((a, b) => a.top - b.top)) {
    const last = lines[lines.length - 1];
    // Same line when it overlaps the line by more than half of the smaller height.
    if (last && Math.min(last.bottom, r.bottom) - Math.max(last.top, r.top) > Math.min(last.bottom - last.top, r.bottom - r.top) / 2) { last.top = Math.min(last.top, r.top); last.bottom = Math.max(last.bottom, r.bottom); }
    else lines.push({ top: r.top, bottom: r.bottom });
  }
  return lines;
}

// The number of pages the cuts make.
export const pageCount = (cuts: Cut[]) => cuts.length + 1;
