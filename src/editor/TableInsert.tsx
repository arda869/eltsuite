import { zoomOf } from '../lib/zoom';
import { useEffect, useRef, useState } from 'react';
import { HOVER_HIDE_MS } from './hoverTiming';
import type { Editor } from '@tiptap/react';

type Spot = { kind: 'col' | 'row'; x: number; y: number; len: number; cell: HTMLElement; after: boolean; table: HTMLElement };

// Hover near the line between two cells to get a + that inserts a column or a row there.
// The + stays put while the pointer is near its line, and waits a moment before it hides, so it
// doesn't jump between a row and a column at a corner.
export function TableInsert({ editor, host }: { editor: Editor; host: HTMLElement | null }) {
  const [spot, setSpotNow] = useState<Spot | null>(null);
  const current = useRef<Spot | null>(null);
  const later = useRef(0);

  useEffect(() => {
    if (!host) return;
    const near = 7;
    const hold = 12;
    const show = (next: Spot) => { window.clearTimeout(later.current); current.current = next; setSpotNow(next); };
    const hide = () => {
      window.clearTimeout(later.current);
      later.current = window.setTimeout(() => { current.current = null; setSpotNow(null); }, HOVER_HIDE_MS);
    };
    const move = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.tbl-insert')) return window.clearTimeout(later.current);
      const cell = t.closest('td, th') as HTMLElement | null;
      const table = cell?.closest('table') as HTMLElement | null;
      if (!cell || !table || !host.contains(table)) return hide();
      const h = host.getBoundingClientRect();
      const c = cell.getBoundingClientRect();
      const tb = table.getBoundingClientRect();
      const z = zoomOf(host);
      const x = (e.clientX - h.left) / z;
      const y = (e.clientY - h.top) / z;
      // Still near the line of the + already showing: keep it where it is.
      const was = current.current;
      if (was && was.table === table && (was.kind === 'col' ? Math.abs(x - was.x) <= hold : Math.abs(y - was.y) <= hold)) return window.clearTimeout(later.current);
      const nearLeft = e.clientX - c.left < near, nearRight = c.right - e.clientX < near;
      const nearTop = e.clientY - c.top < near, nearBottom = c.bottom - e.clientY < near;
      const firstCol = Math.abs(c.left - tb.left) < 2;
      const nearCol = nearLeft || nearRight, nearRow = nearTop || nearBottom;
      // At a corner: along the table's left edge a row wins; anywhere else (the top edge too) a column.
      const kind = nearCol && nearRow ? (firstCol && nearLeft ? 'row' : 'col') : nearCol ? 'col' : nearRow ? 'row' : null;
      if (kind === 'col') {
        const after = nearRight && !nearLeft;
        return show({ kind, x: ((after ? c.right : c.left) - h.left) / z, y: (tb.top - h.top) / z, len: tb.height / z, cell, after, table });
      }
      if (kind === 'row') {
        const after = nearBottom && !nearTop;
        return show({ kind, x: (tb.left - h.left) / z, y: ((after ? c.bottom : c.top) - h.top) / z, len: tb.width / z, cell, after, table });
      }
      hide();
    };
    const leave = (e: MouseEvent) => {
      if (!(e.relatedTarget as HTMLElement | null)?.closest?.('.tbl-insert')) hide();
    };
    host.addEventListener('mousemove', move);
    host.addEventListener('mouseleave', leave);
    return () => {
      host.removeEventListener('mousemove', move);
      host.removeEventListener('mouseleave', leave);
      window.clearTimeout(later.current);
    };
  }, [host]);

  if (!spot) return null;
  const insert = () => {
    const pos = editor.view.posAtDOM(spot.cell, 0);
    const chain = editor.chain().focus().setTextSelection(pos);
    if (spot.kind === 'col') (spot.after ? chain.addColumnAfter() : chain.addColumnBefore()).run();
    else (spot.after ? chain.addRowAfter() : chain.addRowBefore()).run();
    current.current = null;
    setSpotNow(null);
  };
  return (
    <>
      <span className="tbl-line" style={spot.kind === 'col' ? { left: spot.x - 1, top: spot.y, width: 2, height: spot.len } : { left: spot.x, top: spot.y - 1, height: 2, width: spot.len }} />
      <button
        type="button"
        className="tbl-insert"
        style={spot.kind === 'col' ? { left: spot.x, top: spot.y } : { left: spot.x, top: spot.y }}
        title={spot.kind === 'col' ? 'Add a column here' : 'Add a row here'}
        aria-label={spot.kind === 'col' ? 'Add a column here' : 'Add a row here'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={insert}
      >
        +
      </button>
    </>
  );
}
