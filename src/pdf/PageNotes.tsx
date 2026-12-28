import { createContext, memo, useContext } from 'react';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { Art } from './Art';
import { MARK_COLORS, inkColor } from './colours';
import type { PageSize } from './pdfData';
import type { ShapeKind } from './PdfNodes';
import { shapeInner } from './shapeDraw';
import './stack.css';

// What was added to a PDF's pages, on the small pictures of them: highlights, drawings, shapes, boxes and pictures. Only
// a likeness: a question shows as its words, and nothing in it can be pressed.
export const PageNotes = createContext<{ block: PMNode | null; /** Boxes of the answer key are shown too. */ keys: boolean } | null>(null);
export function NotesOver({ page, size }: { page: number; size: PageSize }) {
  const of = useContext(PageNotes), nodes: PMNode[] = [];
  of?.block?.forEach((n) => { if (Number(n.attrs.page) === page && (of.keys || !n.attrs.key)) nodes.push(n); });
  return nodes.length ? <Notes nodes={nodes} size={size} /> : null;
}
const pc = (v: unknown) => `${(Number(v) || 0) * 100}%`;
const Notes = memo(function Notes({ nodes, size }: { nodes: PMNode[]; size: PageSize }) {
  const ratio = size.h / size.w;
  return (
    <span className="pdf-over" aria-hidden="true">
      {nodes.map((n, i) => {
        const a = n.attrs;
        if (n.type.name === 'pdfMark') return <i key={i} style={{ left: pc(a.x), top: pc(a.y), width: pc(a.w), height: pc(a.h), background: MARK_COLORS.find((c) => c.k === a.color)?.bg ?? MARK_COLORS[0].bg }} />;
        if (n.type.name === 'pdfInk') return <svg key={i} viewBox={`0 0 1 ${ratio}`} preserveAspectRatio="none"><path d={((a.pts ?? []) as [number, number][]).map((p, k) => `${k ? 'L' : 'M'}${p[0]} ${p[1] * ratio}`).join('')} fill="none" stroke={inkColor(String(a.color))} strokeWidth={0.0045 * (Number(a.t) || 1)} strokeLinecap="round" strokeLinejoin="round" /></svg>;
        // The lines of a shape are thinner here, as the page is.
        if (n.type.name === 'pdfShape') return <svg key={i} viewBox={`0 0 1 ${ratio}`} preserveAspectRatio="none" className="thin" dangerouslySetInnerHTML={{ __html: shapeInner(a as { kind: ShapeKind; x1: number; y1: number; x2: number; y2: number }, ratio, inkColor(String(a.color || 'ink'))) }} />;
        const art = a.art as Art | null;
        return (
          <span key={i} className={'pdf-over-b' + (art ? '' : ' tone-' + (a.tone || 'paper'))} style={{ left: pc(a.x), top: pc(a.y), width: pc(a.w), ...(a.h ? { height: pc(a.h) } : {}), fontSize: `${((Number(a.fs) || 12) / size.w) * 100}cqw` }}>
            {art?.kind === 'pic' ? <img src={art.src} alt="" /> : art ? <b className="qr" /> : n.textBetween(0, n.content.size, '\n', ' ')}
          </span>
        );
      })}
    </span>
  );
}, (a, b) => a.size.w === b.size.w && a.size.h === b.size.h && a.nodes.length === b.nodes.length && a.nodes.every((n, i) => n === b.nodes[i]));
