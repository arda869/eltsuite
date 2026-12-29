import { zoomOf } from '../lib/zoom';
import { dragBlock } from './liftDrag';
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { TableMap } from '@tiptap/pm/tables';
import { HOVER_HIDE_MS } from './hoverTiming';
import { choose, columnEdges, dragColumn, fitColumn, LEAST, moveLine, roomFor, setRowHeight, setTableWidth, tableDom, toCm } from './tableOps';

// Tools on a table while the pointer is on it. A click only selects: the row, the column or, at the top left
// corner, the whole table. Drag a row or column's handle to move it, a line between cells to change a size, the
// bottom right corner for the whole table. Double-click a column's line to fit its words. Right-click a handle
// for everything else (the shared menu). Nothing changes until the button is let go.

type Spot = { tablePos: number; row: number; col: number; top: number; left: number; right: number; bottom: number; cell: { top: number; left: number; w: number; h: number } };
type Edge = { kind: 'col' | 'row'; index: number; tablePos: number; table: HTMLTableElement };
type Drawn = { guide?: { kind: 'row' | 'col'; at: number; drop?: boolean }; ghost?: { w: number; h: number }; says?: { x: number; y: number; text: string }; box: { top: number; left: number; w: number; h: number } };
const dots = (across: boolean) => (
  <svg width={across ? 16 : 10} height={across ? 10 : 16} viewBox={across ? '0 0 16 10' : '0 0 10 16'} aria-hidden="true">
    {[3, 8, 13].map((a) => [2.5, 7.5].map((b) => <circle key={`${a}-${b}`} cx={across ? a : b} cy={across ? b : a} r="1.4" fill="currentColor" />))}
  </svg>
);
const NEAR = 4;

/** The table a cell on the page is in, and the cell's place in it, counting merged cells. */
export function cellAt(editor: Editor, cell: HTMLElement) {
  let inside: number;
  try { inside = editor.view.posAtDOM(cell, 0); } catch { return null; }
  const $p = editor.state.doc.resolve(inside);
  for (let d = $p.depth; d > 1; d--) if ($p.node(d).type.spec.tableRole === 'cell' || $p.node(d).type.spec.tableRole === 'header_cell') {
    const tablePos = $p.before(d - 2), rect = TableMap.get($p.node(d - 2)).findCell($p.before(d) - tablePos - 1);
    return { tablePos, node: $p.node(d - 2), rect };
  }
  return null;
}
const ownCell = (editor: Editor, el: EventTarget | null) => { const c = (el as HTMLElement | null)?.closest?.('td, th') as HTMLElement | null; return c && editor.view.dom.contains(c) && !c.closest('[contenteditable="false"]') ? c : null; };

export function TableHandles({ editor, host }: { editor: Editor; host: HTMLElement | null }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const hide = useRef(0), busy = useRef(false);

  const boxOf = (el: Element) => { const h = host!.getBoundingClientRect(), r = el.getBoundingClientRect(), z = zoomOf(host); return { top: (r.top - h.top) / z, left: (r.left - h.left) / z, w: r.width / z, h: r.height / z }; };
  /** Follow the pointer until it is let go. Escape gives up. */
  const follow = (e: PointerEvent | React.PointerEvent, cursor: string, move: (dx: number, dy: number, ev: PointerEvent) => void, done: (moved: boolean) => void) => {
    let moved = false;
    const x0 = e.clientX, y0 = e.clientY;
    const mv = (ev: PointerEvent) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = busy.current = true; if (cursor) host?.classList.add(cursor); else document.body.classList.add('is-dragging-table'); move(ev.clientX - x0, ev.clientY - y0, ev); };
    const end = (keep: boolean) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', no); window.removeEventListener('keydown', key, true);
      if (cursor) host?.classList.remove(cursor); document.body.classList.remove('is-dragging-table');
      busy.current = false; setDrawn(null);
      if (keep) done(moved);
      if (moved) setSpot(null);
    };
    const up = () => end(true), no = () => end(false);
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', no); window.addEventListener('keydown', key, true);
  };

  useEffect(() => {
    if (!host) return;
    const edgeAt = (e: MouseEvent): Edge | null => {
      const cell = ownCell(editor, e.target), table = cell?.closest('table') as HTMLTableElement | null;
      if (!cell || !table) return null;
      const c = cell.getBoundingClientRect(), right = c.right - e.clientX <= NEAR, left = e.clientX - c.left <= NEAR, bottom = c.bottom - e.clientY <= NEAR, top = e.clientY - c.top <= NEAR;
      if (!right && !left && !bottom && !top) return null;
      const at = cellAt(editor, cell);
      if (!at) return null;
      if (right || (left && at.rect.left > 0)) return { kind: 'col', index: right ? at.rect.right : at.rect.left, tablePos: at.tablePos, table };
      if (bottom || (top && at.rect.top > 0)) return { kind: 'row', index: bottom ? at.rect.bottom : at.rect.top, tablePos: at.tablePos, table };
      return null;
    };
    const mark = (k: Edge['kind'] | null) => { host.classList.toggle('tbl-on-col', k === 'col'); host.classList.toggle('tbl-on-row', k === 'row'); };
    const away = () => { window.clearTimeout(hide.current); hide.current = window.setTimeout(() => setSpot(null), HOVER_HIDE_MS); };
    const mv = (e: MouseEvent) => {
      if (busy.current || !editor.isEditable) return;
      if ((e.target as HTMLElement).closest?.('.tbl-handle, .tbl-corner, .tbl-size')) { mark(null); return window.clearTimeout(hide.current); }
      const cell = ownCell(editor, e.target), table = cell?.closest('table');
      mark(e.buttons ? null : edgeAt(e)?.kind ?? null);
      const info = cell && table ? cellAt(editor, cell) : null;
      if (!cell || !table || !info) return away();
      window.clearTimeout(hide.current);
      const t = boxOf(table);
      setSpot({ tablePos: info.tablePos, row: info.rect.top, col: info.rect.left, top: t.top, left: t.left, right: t.left + t.w, bottom: t.top + t.h, cell: boxOf(cell) });
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === 'touch' || !editor.isEditable) return;
      const g = edgeAt(e);
      if (!g) return;
      // The line is held, not the words beside it: the selection stays as it was.
      e.preventDefault();
      e.stopPropagation();
      const z = zoomOf(g.table), hz = zoomOf(host), box = boxOf(g.table);
      if (g.kind === 'col') {
        const edges = columnEdges(g.table).map((x) => (x - g.table.getBoundingClientRect().left) / z), last = g.index === edges.length - 1, was = edges[g.index];
        const least = edges[g.index - 1] + LEAST, most = last ? Math.max(was, roomFor(g.table)) : edges[g.index + 1] - LEAST;
        let to = was;
        follow(e, 'tbl-on-col', (dx) => { to = Math.max(least, Math.min(was + dx / z, most)); setDrawn({ box, guide: { kind: 'col', at: box.left + (to * z) / hz }, says: { x: box.left + (to * z) / hz, y: box.top, text: `${toCm(to - edges[g.index - 1])} cm` } }); }, (moved) => { if (moved) dragColumn(editor, g.tablePos, g.index, to - was); });
      } else {
        const row = g.table.rows[g.index - 1].getBoundingClientRect(), h = row.height / z, y = boxOf(g.table.rows[g.index - 1]).top;
        let to = h;
        follow(e, 'tbl-on-row', (_dx, dy) => { to = Math.max(12, h + dy / z); const at = y + (to * z) / hz; setDrawn({ box, guide: { kind: 'row', at }, says: { x: box.left, y: at, text: `${toCm(to)} cm` } }); }, (moved) => { if (moved) setRowHeight(editor, to, { pos: g.tablePos, row: g.index - 1 }); });
      }
    };
    const twice = (e: MouseEvent) => {
      const g = editor.isEditable ? edgeAt(e) : null;
      if (!g) return;
      e.preventDefault(); e.stopPropagation();
      if (g.kind === 'col') fitColumn(editor, g.tablePos, g.index - 1);
      else setRowHeight(editor, null, { pos: g.tablePos, row: g.index - 1 });
    };
    const lv = () => { mark(null); away(); };
    host.addEventListener('mousemove', mv); host.addEventListener('mouseleave', lv);
    host.addEventListener('pointerdown', down, true); host.addEventListener('dblclick', twice, true);
    return () => { mark(null); window.clearTimeout(hide.current); host.removeEventListener('mousemove', mv); host.removeEventListener('mouseleave', lv); host.removeEventListener('pointerdown', down, true); host.removeEventListener('dblclick', twice, true); };
  }, [editor, host]);

  // The table changes size under the handles (another width, a new row, more words): they go with it.
  const held = spot?.tablePos;
  useEffect(() => {
    const table = held === undefined || !host ? null : tableDom(editor, held);
    if (!table) return;
    const watch = new ResizeObserver(() => setSpot((was) => {
      const node = was && editor.state.doc.nodeAt(was.tablePos);
      if (!was || node?.type.name !== 'table' || !table.isConnected) return null;
      const map = TableMap.get(node);
      if (was.row >= map.height || was.col >= map.width) return null;
      const cell = editor.view.nodeDOM(was.tablePos + 1 + map.map[was.row * map.width + was.col]) as HTMLElement | null;
      if (!cell?.getBoundingClientRect) return null;
      const t = boxOf(table);
      return { ...was, top: t.top, left: t.left, right: t.left + t.w, bottom: t.top + t.h, cell: boxOf(cell) };
    }));
    watch.observe(table);
    return () => watch.disconnect();
  }, [editor, host, held]);

  const startMove = (e: React.PointerEvent, kind: 'row' | 'column') => {
    const s = spot, table = s && tableDom(editor, s.tablePos);
    if (!s || !table || e.button !== 0) return;
    e.preventDefault();
    const shift = e.shiftKey, row = kind === 'row', i = row ? s.row : s.col, box = boxOf(table);
    let to = i;
    follow(e, '', (_x, _y, ev) => {
      const h = host!.getBoundingClientRect(), z = zoomOf(host);
      const lines = row ? [...[...table.rows].map((r) => r.getBoundingClientRect().top), table.getBoundingClientRect().bottom] : columnEdges(table), p = row ? ev.clientY : ev.clientX;
      to = lines.reduce((best, x, n) => (Math.abs(x - p) < Math.abs(lines[best] - p) ? n : best), 0);
      setDrawn({ box, guide: { kind: row ? 'row' : 'col', at: (lines[to] - (row ? h.top : h.left)) / z, drop: true } });
    }, (moved) => { if (!moved) choose(editor, kind, { pos: s.tablePos, r: s.row, c: s.col, extend: shift }); else moveLine(editor, s.tablePos, kind, i, to); });
  };
  const startSize = (e: React.PointerEvent) => {
    const s = spot, table = s && tableDom(editor, s.tablePos);
    if (!s || !table || e.button !== 0) return;
    e.preventDefault();
    const box = boxOf(table), z = zoomOf(table), hz = zoomOf(host), r = table.getBoundingClientRect(), most = roomFor(table), least = LEAST * (columnEdges(table).length - 1);
    let w = r.width / z, h = r.height / z;
    follow(e, '', (dx, dy) => { w = Math.max(least, Math.min((r.width + dx) / z, most)); h = Math.max(20, (r.height + dy) / z); setDrawn({ box, ghost: { w: (w * z) / hz, h: (h * z) / hz }, says: { x: box.left + (w * z) / hz, y: box.top + (h * z) / hz, text: `${toCm(w)} × ${toCm(h)} cm` } }); }, (moved) => { if (moved) setTableWidth(editor, w, s.tablePos, h / (r.height / z)); });
  };
  // A right-click on a handle is a right-click on what it stands for: it is chosen before the menu opens.
  const menu = (part: 'row' | 'column' | 'table') => (e: React.PointerEvent) => { if (spot && e.button === 2) choose(editor, part, { pos: spot.tablePos, r: spot.row, c: spot.col }); };

  const s = spot && editor.state.doc.nodeAt(spot.tablePos)?.type.name === 'table' ? spot : null;
  const g = drawn?.guide;
  return (
    <>
      {s && !drawn && (
        <>
          <button type="button" tabIndex={-1} className="tbl-corner" style={{ top: s.top, left: s.left - 23 }} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(editor, 'table', { pos: s.tablePos, r: 0, c: 0 })} onPointerDown={(e) => { menu('table')(e); if (e.button === 0) dragBlock(editor, s.tablePos, e, { onStart: () => setSpot(null) }); }} aria-label="Table: click to select, drag to move" data-tip="Click to select the table · drag to move it">{dots(false)}</button>
          <button type="button" tabIndex={-1} className="tbl-handle row" style={{ top: s.cell.top + s.cell.h / 2, left: s.left - 23 }} onPointerDown={(e) => { menu('row')(e); startMove(e, 'row'); }} aria-label="Row: click to select, drag to move" data-tip="Click to select the row · drag to move it">{dots(false)}</button>
          <button type="button" tabIndex={-1} className="tbl-handle col" style={{ top: s.top - 13, left: s.cell.left + s.cell.w / 2 }} onPointerDown={(e) => { menu('column')(e); startMove(e, 'column'); }} aria-label="Column: click to select, drag to move" data-tip="Click to select the column · drag to move it">{dots(true)}</button>
          <span className="tbl-size" style={{ top: s.bottom, left: s.right }} onPointerDown={startSize} aria-hidden="true" />
        </>
      )}
      {drawn && g && <span className={g.drop ? 'tbl-drop' : 'tbl-guide'} style={g.kind === 'row' ? { top: g.at - 1, left: drawn.box.left, width: drawn.box.w, height: g.drop ? 3 : 2 } : { left: g.at - 1, top: drawn.box.top, height: drawn.box.h, width: g.drop ? 3 : 2 }} />}
      {drawn?.ghost && <span className="tbl-ghost" style={{ top: drawn.box.top, left: drawn.box.left, width: drawn.ghost.w, height: drawn.ghost.h }} />}
      {drawn?.says && <span className="tbl-cm" style={{ top: drawn.says.y, left: drawn.says.x }}>{drawn.says.text}</span>}
    </>
  );
}
