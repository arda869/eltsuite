import { useRef, useState } from 'react';
import { fromStack, toStack, useSpread } from '../PdfStack';
import { inkColor, MARK_COLORS } from '../colours';
import type { PageSize } from '../pdfData';
import type { Line } from './given';
import { atEdge } from '../../lib/touch';
import './given.css';

// A pen over the pages of a PDF a class has: the learner's highlighter and pen, and the teacher's red one.
// Lines are kept in shares of the page, so they stay on their words at every size.

export type PenTool = Line['k'] | 'erase' | null;
export type PenHand = { tool: PenTool; colour: string; thick: number };
const STAMP = 0.045;
/** A tick or a cross where somebody pressed. */
const stamp = (k: 'tick' | 'cross', x: number, y: number, size: PageSize): number[] => {
  const w = STAMP, h = (STAMP * size.w) / size.h;
  return k === 'tick' ? [x - w / 2, y, x - w / 8, y + h / 2, x + w / 2, y - h / 2] : [x - w / 2.6, y - h / 2.6, x + w / 2.6, y + h / 2.6, x + w / 2.6, y - h / 2.6, x - w / 2.6, y + h / 2.6];
};
const pathOf = (l: Line, s: PageSize) => {
  const p = (i: number) => `${(l.pts[i] * s.w).toFixed(1)} ${(l.pts[i + 1] * s.h).toFixed(1)}`;
  if (l.k === 'cross') return `M${p(0)}L${p(2)}M${p(4)}L${p(6)}`;
  let d = `M${p(0)}`;
  for (let i = 2; i < l.pts.length; i += 2) d += `L${p(i)}`;
  return l.pts.length === 2 ? d + `l.1 .1` : d;
};
const far = (l: Line, x: number, y: number, s: PageSize) => {
  let best = Infinity;
  for (let i = 0; i + 1 < l.pts.length; i += 2) {
    const ax = l.pts[i] * s.w, ay = l.pts[i + 1] * s.h, bx = (l.pts[i + 2] ?? l.pts[i]) * s.w, by = (l.pts[i + 3] ?? l.pts[i + 1]) * s.h, X = x * s.w, Y = y * s.h;
    const n = (bx - ax) ** 2 + (by - ay) ** 2, t = n ? Math.max(0, Math.min(1, ((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / n)) : 0;
    best = Math.min(best, Math.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)));
  }
  return best;
};

function OnePage({ page, pages, lines, label }: { page: number; pages: PageSize[]; lines: Line[]; label: string }) {
  const at = toStack(pages, page, 0, 0), s = pages[page];
  return (
    <svg className="gv-ink" role="img" aria-label={`${label}, page ${page + 1}`} viewBox={`0 0 ${s.w} ${s.h}`} preserveAspectRatio="none" style={{ top: `${at.top}%`, left: `${at.pageLeft}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }}>
      {lines.map((l, i) => <path key={i} d={pathOf(l, s)} stroke={l.k === 'mark' ? MARK_COLORS.find((m) => m.k === l.c)?.bg ?? MARK_COLORS[0].bg : inkColor(l.c)} strokeWidth={l.k === 'mark' ? 13 : 1.7 * l.t} />)}
    </svg>
  );
}

/** The lines on the pages, and the place to draw while a pen is in the hand. `sets`: somebody else's lines first, then these. */
export function PenLayer({ pages, sets, hand, onLines }: { pages: PageSize[]; sets: { label: string; lines: Line[] }[]; hand: PenHand; /** The last set, changed. */ onLines?: (lines: Line[]) => void }) {
  useSpread();
  const [now, setNow] = useState<Line | null>(null), ref = useRef<HTMLDivElement>(null), line = useRef<{ l: Line; id: number } | null>(null), gone = useRef<Line[] | null>(null);
  const mine = sets[sets.length - 1].lines, on = hand.tool && onLines;
  const at = (e: React.PointerEvent | PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return fromStack(pages, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  const rub = (e: React.PointerEvent) => { const a = at(e), list = gone.current ?? mine, left = list.filter((l) => l.p !== a.page || far(l, a.x, a.y, pages[a.page]) > (l.k === 'mark' ? 9 : 7)); if (left.length !== list.length) { gone.current = left; onLines!(left); } };
  const down = (e: React.PointerEvent) => {
    // A second finger moves the page: what the first one began to draw is not a line.
    if (on && e.pointerType === 'touch' && !e.isPrimary) { if (gone.current && line.current) onLines!(mine); line.current = null; gone.current = null; return setNow(null); }
    if (!on || line.current || e.button || (e.pointerType === 'touch' && atEdge(e.clientX, window.innerWidth))) return; // the edges are the phone's own
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const a = at(e), t = hand.tool!;
    if (t === 'erase') { gone.current = mine; line.current = { id: e.pointerId, l: { p: a.page, k: 'pen', c: '', t: 1, pts: [] } }; return rub(e); }
    if (t === 'tick' || t === 'cross') return onLines!([...mine, { p: a.page, k: t, c: hand.colour, t: Math.max(1.4, hand.thick), pts: stamp(t, a.x, a.y, pages[a.page]).map((n) => +n.toFixed(4)) }]);
    line.current = { id: e.pointerId, l: { p: a.page, k: t, c: hand.colour, t: hand.thick, pts: [+a.x.toFixed(4), +a.y.toFixed(4)] } };
    setNow(line.current.l);
  };
  const move = (e: React.PointerEvent) => {
    const w = line.current;
    if (!w || e.pointerId !== w.id) return;
    if (hand.tool === 'erase') return rub(e);
    const a = at(e), n = w.l.pts.length;
    if (a.page !== w.l.p || Math.hypot(a.x - w.l.pts[n - 2], a.y - w.l.pts[n - 1]) < 0.0015) return;
    w.l = { ...w.l, pts: [...w.l.pts, +a.x.toFixed(4), +a.y.toFixed(4)] };
    setNow(w.l);
  };
  const up = (e: React.PointerEvent) => {
    const w = line.current;
    if (!w || e.pointerId !== w.id) return;
    line.current = null; gone.current = null; setNow(null);
    if (w.l.pts.length && (w.l.k === 'pen' || w.l.pts.length > 2)) onLines!([...mine, w.l]);
  };
  return (
    <div ref={ref} className={'gv-pen' + (on ? ' on' : '')} data-tool={hand.tool ?? ''} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {sets.flatMap((s, k) => pages.map((_, p) => { const l = s.lines.filter((x) => x.p === p); if (k === sets.length - 1 && now?.p === p) l.push(now); return l.length ? <OnePage key={`${k}-${p}`} page={p} pages={pages} lines={l} label={s.label} /> : null; }))}
    </div>
  );
}
