import { cellAt } from './sentences';
import { WHICH, type Corners, type GridView, type Which } from './three/view';

// The two boards drawn plainly, for a device without 3D and for anyone who likes it better: the same places, the
// same game, clear lines and marks that don't need colour.
export function PlainBoards({ view: v, corners }: { view: GridView; corners: Corners }) {
  return <svg className="gg-flat" width="100%" height="100%" aria-hidden="true">{WHICH.map((w) => <One key={w} v={v} w={w} at={corners[w]} />)}</svg>;
}
export function One({ v, w, at }: { v: GridView; w: Which; at: { x: number; y: number }[] }) {
  const { rows, cols, foot } = v, p = at[0], q = at[at.length - 1]; if (!p || !q) return null;
  const cw = (q.x - p.x) / cols, ch = (q.y - p.y) / rows, row = (r: number) => (foot ? rows - 1 - r : r), mid = (id: string): [number, number] => { const [r, c] = cellAt(id); return [p.x + (c + 0.5) * cw, p.y + (row(r) + 0.5) * ch]; }, thin = Math.max(1, cw * 0.03);
  const sea = v.seas?.[w], art = v.lines?.[w], pick = v.big === w && v.pick ? mid(v.pick) : null, path = (all: string[]) => all.map((c) => mid(c).join(',')).join(' ');
  return <g className="gg-board">
    <rect className="gg-sheet" x={p.x} y={p.y} width={q.x - p.x} height={q.y - p.y} rx={4} />
    {sea && <>{Array.from({ length: cols - 1 }, (_, i) => <line key={`c${i}`} className="gg-rule" x1={p.x + (i + 1) * cw} x2={p.x + (i + 1) * cw} y1={p.y} y2={q.y} />)}{Array.from({ length: rows - 1 }, (_, i) => <line key={`r${i}`} className="gg-rule" y1={p.y + (i + 1) * ch} y2={p.y + (i + 1) * ch} x1={p.x} x2={q.x} />)}</>}
    {sea?.shut.map((c) => { const [x, y] = mid(c); return <path key={c} className="gg-shut" d={`M${x - cw * 0.3} ${y - ch * 0.3}L${x + cw * 0.3} ${y + ch * 0.3}M${x + cw * 0.3} ${y - ch * 0.3}L${x - cw * 0.3} ${y + ch * 0.3}`} />; })}
    {sea?.ships.map((s) => { const [r, c] = cellAt(s.cell), x = p.x + c * cw + cw * 0.1, y = p.y + r * ch + ch * 0.12, W = (s.down ? 1 : s.long) * cw - cw * 0.2, H = (s.down ? s.long : 1) * ch - ch * 0.24, n = Math.min(W, H) * 0.5; return <path key={s.id} className={`gg-ship${s.sunk ? ' is-sunk' : ''}${s.bad ? ' is-bad' : ''}`} d={s.down ? `M${x + W / 2} ${y}Q${x + W} ${y + n} ${x + W} ${y + n * 2}V${y + H - n * 0.5}Q${x + W} ${y + H} ${x + W * 0.7} ${y + H}H${x + W * 0.3}Q${x} ${y + H} ${x} ${y + H - n * 0.5}V${y + n * 2}Q${x} ${y + n} ${x + W / 2} ${y}Z` : `M${x} ${y + H / 2}Q${x + n} ${y} ${x + n * 2} ${y}H${x + W - n * 0.5}Q${x + W} ${y} ${x + W} ${y + H * 0.3}V${y + H * 0.7}Q${x + W} ${y + H} ${x + W - n * 0.5} ${y + H}H${x + n * 2}Q${x + n} ${y + H} ${x} ${y + H / 2}Z`} />; })}
    {sea && Object.entries(sea.shots).map(([c, is]) => { const [x, y] = mid(c), r = Math.min(cw, ch) * 0.26; return is === 'miss' ? <circle key={c} className="gg-miss" cx={x} cy={y} r={r * 0.7} strokeWidth={thin * 2} /> : <path key={c} className="gg-hit" strokeWidth={thin * 3.4} d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`} />; })}
    {sea?.air && (([x, y]) => <circle className="gg-air" cx={x} cy={y} r={cw * 0.3} strokeWidth={thin * 2} />)(mid(sea.air))}
    {art && <>
      {Array.from({ length: rows * cols }, (_, i) => <circle key={i} className="gg-dot" cx={p.x + ((i % cols) + 0.5) * cw} cy={p.y + (Math.floor(i / cols) + 0.5) * ch} r={Math.max(1, cw * 0.05)} />)}
      {art.guide.length > 1 && <polyline className="gg-guide" points={path(art.guide)} strokeWidth={thin * 1.6} />}
      <polyline className="gg-thread" points={path(art.cells)} strokeWidth={thin * 3} />
      {art.done && art.more.map((m, i) => <polyline key={i} className="gg-thread" strokeWidth={thin * 2} points={m.split(' ').map((o) => { const [a, b] = o.split(',').map(Number); return `${p.x + (a + 0.5) * cw},${p.y + ((foot ? rows - 1 - b : b) + 0.5) * ch}`; }).join(' ')} />)}
      {art.cells.map((c, i) => { const [x, y] = mid(c); return <circle key={i} className="gg-knot" cx={x} cy={y} r={cw * 0.13} />; })}
      {art.next && (([x, y]) => <circle className="gg-next" cx={x} cy={y} r={cw * 0.32} strokeWidth={thin * 2.4} />)(mid(art.next))}
      {art.wrong && (([x, y]) => <path className="gg-hit" strokeWidth={thin * 2.6} d={`M${x - cw * 0.2} ${y - ch * 0.2}L${x + cw * 0.2} ${y + ch * 0.2}M${x + cw * 0.2} ${y - ch * 0.2}L${x - cw * 0.2} ${y + ch * 0.2}`} />)(mid(art.wrong))}</>}
    {pick && <rect className="gg-pick" x={pick[0] - cw * 0.46} y={pick[1] - ch * 0.46} width={cw * 0.92} height={ch * 0.92} rx={3} strokeWidth={thin * 3} />}
  </g>;
}
