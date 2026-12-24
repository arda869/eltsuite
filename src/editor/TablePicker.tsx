import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { leaveSelection } from './fromWords';
import { insertTable, MAX_COLS, MAX_ROWS } from './tableOps';
import { usePopPos } from './usePopPos';

// How a table's size is picked, everywhere: point at (or drag over) the squares, or type the exact size.
// The Table button, Insert → Table, Table → Insert table and Split cells all show this.

const COLS = 10, ROWS = 8;
export function TablePicker({ onPick, action = 'Insert', what = 'table' }: { onPick: (rows: number, cols: number) => void; action?: string; what?: string }) {
  const [at, light] = useState<[number, number]>([0, 0]);
  const [cols, setCols] = useState('3'), [rows, setRows] = useState('3');
  // The squares and the two boxes always say the same size.
  const setAt = (n: [number, number]) => { light(n); setRows(String(n[0])); setCols(String(n[1])); };
  const typed = (r: string, c: string) => { setRows(r); setCols(c); light([Math.max(0, Number(r) || 0), Math.max(0, Number(c) || 0)]); };
  const grid = useRef<HTMLDivElement>(null);
  const exact: [number, number] = [Number(rows), Number(cols)];
  const good = Number.isInteger(exact[0]) && Number.isInteger(exact[1]) && exact[0] >= 1 && exact[1] >= 1 && exact[0] <= MAX_ROWS && exact[1] <= MAX_COLS;
  const under = (e: React.PointerEvent): [number, number] | null => {
    const s = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-sz]');
    return s && grid.current?.contains(s) ? (s.dataset.sz!.split(' ').map(Number) as [number, number]) : null;
  };
  const go = (r: number, c: number) => { const n: [number, number] = [Math.max(1, Math.min(ROWS, r)), Math.max(1, Math.min(COLS, c))]; setAt(n); grid.current?.querySelector<HTMLElement>(`[data-sz="${n[0]} ${n[1]}"]`)?.focus({ preventScroll: true }); };
  return (
    <div className="tbl-pick" onKeyDown={(e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); }} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); }}>
      <div className="tp-grid" ref={grid} role="group" aria-label={`Size of the ${what}`} onPointerMove={(e) => { const s = under(e); if (s) setAt(s); }} onPointerUp={(e) => { const s = under(e); if (s && e.button === 0) { e.preventDefault(); onPick(...s); } }}
        onKeyDown={(e) => {
          const [r, c] = at, step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
          if (step) { e.preventDefault(); go(r + step[0], c + step[1]); }
          if ((e.key === 'Enter' || e.key === ' ') && r && c) { e.preventDefault(); onPick(r, c); }
        }}>
        {Array.from({ length: ROWS * COLS }, (_, i) => { const r = Math.floor(i / COLS) + 1, c = (i % COLS) + 1; return <button key={i} type="button" tabIndex={Math.min(ROWS, at[0] || 1) === r && Math.min(COLS, at[1] || 1) === c ? 0 : -1} data-sz={`${r} ${c}`} aria-label={`${c} × ${r}`} className={r <= at[0] && c <= at[1] ? 'on' : ''} onFocus={() => setAt([r, c])} />; })}
      </div>
      <p className="tp-size" aria-live="polite">{at[0] && at[1] ? <><b>{at[1]} × {at[0]}</b> columns × rows</> : 'Point at the size you want'}</p>
      <form className="tp-exact" onSubmit={(e) => { e.preventDefault(); if (good) onPick(...exact); }}>
        <label>Columns<input type="number" min={1} max={MAX_COLS} value={cols} onChange={(e) => typed(rows, e.target.value)} /></label>
        <label>Rows<input type="number" min={1} max={MAX_ROWS} value={rows} onChange={(e) => typed(e.target.value, cols)} /></label>
        <button type="submit" className="btn" disabled={!good}>{action}</button>
      </form>
    </div>
  );
}

/** The toolbar's Table button, in lessons and in Collab. */
export function TableTool({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null), pop = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); editor.commands.focus(); } };
    document.addEventListener('mousedown', away, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', esc, true); };
  }, [open, editor]);
  const style = usePopPos(ref, open, 264, 6, pop);
  return (
    <span className="hl-tool" ref={ref}>
      <button type="button" className={'tool' + (open || editor.isActive('table') ? ' on' : '')} data-tip="Table" aria-label="Table" aria-haspopup="dialog" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)}><Glyph icon="table" /></button>
      {open && <span className="hl-pop tp-pop" role="dialog" aria-label="Insert a table" ref={pop} style={style}>
        <TablePicker onPick={(r, c) => { setOpen(false); leaveSelection(editor); insertTable(editor, r, c); }} />
      </span>}
    </span>
  );
}
