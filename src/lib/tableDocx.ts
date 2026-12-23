import type * as Docx from 'docx';
import { cellCss, tone, type Line, type ResolvedCell, type ResolvedTable } from './tableModel';

// A table in a Word download, from lessons and from Collab documents: its width, columns, merged cells, colours,
// lines and padding, as src/lib/tableModel.ts works them out.

const twips = (px: number) => Math.round(px * 15);
const plain = (hex: string | undefined) => (hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1).toUpperCase() : undefined);
const WORD_LINE = { solid: 'single', dashed: 'dashed', dotted: 'dotted', double: 'double' } as const;
const border = (l: Line | null, accent: string) => (l ? { style: WORD_LINE[l.s], size: Math.max(2, Math.round((l.s === 'double' ? l.w / 3 : l.w) * 8)), color: plain(tone(l.c, accent)) ?? '262420' } : { style: 'nil', size: 0, color: 'auto' }) as Docx.IBorderOptions;

/** How the words in a cell are written: their colour (six digits), weight and alignment. */
export function cellWords(c: ResolvedCell, accent: string): { color?: string; bold: boolean; align?: Docx.IParagraphOptions['alignment'] } {
  return { color: plain(cellCss(c, accent).color), bold: c.bold, align: (c.align === 'justify' ? 'both' : c.align || undefined) as Docx.IParagraphOptions['alignment'] };
}

export function docxTable(D: Pick<typeof Docx, 'Table' | 'TableRow' | 'TableCell'>, t: ResolvedTable, o: {
  accent: string;
  /** The width of the text, in px at 96 to the inch. */
  room: number;
  children: (c: ResolvedCell, row: number, index: number) => (Docx.Paragraph | Docx.Table)[];
  /** The look of a table that has no style of its own. */
  borders?: Docx.ITableBordersOptions; headFill?: string; margins?: { top: number; bottom: number; left: number; right: number };
}): Docx.Table {
  const width = t.fit === 'fixed' ? Math.min(t.width!, o.room) : o.room;
  const rows = t.rows.map((r, ri) => new D.TableRow({
    cantSplit: true, tableHeader: t.repeat && ri < t.heads, ...(r.height ? { height: { value: twips(r.height), rule: 'atLeast' as never } } : {}),
    children: r.cells.map((c, i) => {
      const fill = plain(tone(c.bg, o.accent)) ?? (!t.set && c.head ? o.headFill : undefined);
      return new D.TableCell({
        children: o.children(c, ri, i), columnSpan: c.cs, rowSpan: c.rs,
        ...(t.cols ? { width: { size: Math.round((t.cols.slice(c.c, c.c + c.cs).reduce((s, w) => s + w, 0) / 100) * twips(width)), type: 'dxa' as never } } : {}),
        ...(fill ? { shading: { type: 'clear' as never, color: 'auto', fill } } : {}),
        ...(c.valign ? { verticalAlign: (c.valign === 'middle' ? 'center' : c.valign) as never } : {}),
        ...(c.pad ? { margins: { top: twips(c.pad[0]), right: twips(c.pad[1]), bottom: twips(c.pad[2]), left: twips(c.pad[3]) } } : o.margins ? { margins: o.margins } : {}),
        ...(t.set ? { borders: { top: border(c.lines[0], o.accent), right: border(c.lines[1], o.accent), bottom: border(c.lines[2], o.accent), left: border(c.lines[3], o.accent) } } : {}),
      });
    }),
  }));
  const none = border(null, o.accent);
  return new D.Table({
    rows,
    width: t.fit === 'fixed' ? { size: twips(width), type: 'dxa' as never } : t.fit === 'content' ? { size: 0, type: 'auto' as never } : { size: 100, type: 'pct' as never },
    ...(t.cols ? { columnWidths: t.cols.map((w) => Math.round((w / 100) * twips(width))), layout: 'fixed' as never } : {}),
    ...(t.align !== 'left' ? { alignment: t.align as never } : {}),
    borders: t.set ? { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none } : o.borders,
  });
}
