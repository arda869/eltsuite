import { memo, useId } from 'react';
import { CARD, SLIDE, type Cell, type El, type Para, type Shape, type Slide } from './deck';
import type { Face } from './metrics';
import { heightOf, linesOf, RAISED } from './text';

// One slide, drawn from the same measurements as the PowerPoint file. A point is a point here, so nothing is
// laid out by the browser: every word stands where the file has it.
const FAMILY: Record<Face, string> = {
  georgia: 'Georgia, Gelasio, Fraunces, serif', arial: 'Arial, "Liberation Sans", sans-serif', segoe: '"Segoe Print", Kalam, cursive',
  fraunces: 'Fraunces, Georgia, serif', karla: 'Karla, Arial, sans-serif', kalam: 'Kalam, "Segoe Print", cursive', atkinson: '"Atkinson Hyperlegible", Arial, sans-serif',
};
const P = 72;

function Words({ paras, x, y, w, h, valign = 'top', align }: { paras: Para[]; x: number; y: number; w: number; h: number; valign?: Cell['valign']; align?: Para['align'] }) {
  const need = heightOf(paras, w);
  let top = y + (valign === 'middle' ? (h - need) / 2 : valign === 'bottom' ? h - need : 0);
  return <>{paras.map((p, i) => {
    if (i) top += (p.before ?? 0) / P;
    const lead = p.lead / P, side = p.align ?? align ?? 'left';
    return <g key={i}>{linesOf(p, w).map((line, k) => {
      const at = top; top += lead;
      const start = x + (side === 'center' ? (w - line.real) / 2 : side === 'right' ? w - line.real : 0), base = at + lead * 0.5 + (Math.max(18, ...line.bits.map((b) => b.r.size * (b.r.sup ? RAISED : 1))) / P) * 0.31;
      return <g key={k}>
        {line.bits.map((b, n) => {
          const size = b.r.size * (b.r.sup ? RAISED : 1), bx = (start + b.x) * P, by = base * P - (b.r.sup ? b.r.size * 0.3 : 0), wide = b.w * P, text = b.r.t.trim();
          return <g key={n}>
            {b.r.hl && <rect x={bx} y={by - size * 0.92} width={wide} height={size * 1.2} fill={b.r.hl} />}
            {text && <text x={bx} y={by} fontFamily={FAMILY[b.r.face]} fontSize={size} fontWeight={b.r.bold ? 700 : 400} fontStyle={b.r.italic ? 'italic' : undefined} fill={b.r.color} letterSpacing={b.r.track} textLength={b.r.track ? undefined : wide} lengthAdjust="spacingAndGlyphs" style={{ whiteSpace: 'pre' }}>{b.r.t}</text>}
            {(b.r.u || b.r.uc) && <line x1={bx} x2={bx + wide} y1={by + size * 0.14} y2={by + size * 0.14} stroke={b.r.uc ?? b.r.color} strokeWidth={Math.max(1, size * 0.05)} />}
            {b.r.strike && <line x1={bx} x2={bx + wide} y1={by - size * 0.28} y2={by - size * 0.28} stroke={b.r.color} strokeWidth={Math.max(1, size * 0.05)} />}
          </g>;
        })}
      </g>;
    })}</g>;
  })}</>;
}

/** Round only at the top. */
const topPath = (X: number, Y: number, W: number, H: number, r: number) => `M${X} ${Y + H}V${Y + r}Q${X} ${Y} ${X + r} ${Y}H${X + W - r}Q${X + W} ${Y} ${X + W} ${Y + r}V${Y + H}Z`;
/** The points of a star, as PowerPoint draws it. */
const STAR = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.526; return [0.5 + r * Math.cos(a), 0.553 + r * Math.sin(a)]; });

function Outline({ shape, x, y, w, h, radius = 0.1, fill, fade, line, lw = 1, dash, clear = 0, turn, shadow, paths }: { shape: Shape; x: number; y: number; w: number; h: number; radius?: number; fill?: string; fade?: string; line?: string; lw?: number; dash?: boolean; clear?: number | [number, number]; turn?: number; shadow?: boolean; paths?: [number, number][][] }) {
  const id = useId(), X = x * P, Y = y * P, W = w * P, H = h * P, r = Math.min(radius, w / 2, h / 2) * P, two = Array.isArray(clear), soft = !!fill && ((!!fade && fade !== fill) || two);
  const look = { fill: soft ? `url(#${id})` : fill ?? 'none', fillOpacity: two ? 1 : 1 - (clear as number) / 100, stroke: line ?? 'none', strokeWidth: line ? lw : undefined, strokeDasharray: dash ? `${lw * 4} ${lw * 3}` : undefined, transform: turn ? `rotate(${turn} ${X + W / 2} ${Y + H / 2})` : undefined, ...(shadow ? { style: { filter: 'drop-shadow(0 1.5px 3px rgba(40, 34, 28, .13))' } } : {}) };
  const at = (list: number[][]) => list.map(([px, py], i) => `${i ? 'L' : 'M'}${X + px * W} ${Y + py * H}`).join('') + 'Z';
  const drawn = shape === 'ellipse' ? <ellipse cx={X + W / 2} cy={Y + H / 2} rx={W / 2} ry={H / 2} {...look} />
    : shape === 'triangle' ? <path d={`M${X + W / 2} ${Y}L${X + W} ${Y + H}H${X}Z`} {...look} />
    : shape === 'down' ? <path d={`M${X + W * 0.25} ${Y}H${X + W * 0.75}V${Y + H * 0.5}H${X + W}L${X + W / 2} ${Y + H}L${X} ${Y + H * 0.5}H${X + W * 0.25}Z`} {...look} />
    : shape === 'arrow' ? <path d={`M${X} ${Y + H * 0.25}H${X + W * 0.5}V${Y}L${X + W} ${Y + H / 2}L${X + W * 0.5} ${Y + H}V${Y + H * 0.75}H${X}Z`} {...look} />
    : shape === 'bubble' ? <g><path d={`M${X + W * 0.17} ${Y + H - 1}L${X + W * 0.29} ${Y + H * 1.125}L${X + W * 0.42} ${Y + H - 1}`} {...look} /><rect x={X} y={Y} width={W} height={H} rx={Math.min(W, H) * 0.167} {...look} /></g>
    : shape === 'top' ? <path d={topPath(X, Y, W, H, r)} {...look} />
    : shape === 'star' ? <path d={at(STAR)} {...look} />
    : shape === 'path' ? <path d={(paths ?? []).map(at).join('')} {...look} />
    : <rect x={X} y={Y} width={W} height={H} rx={shape === 'round' ? r : 0} {...look} />;
  return <>{soft && <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={fill} stopOpacity={two ? 1 - clear[0] / 100 : 1} /><stop offset="1" stopColor={fade ?? fill} stopOpacity={two ? 1 - clear[1] / 100 : 1} /></linearGradient>}{drawn}</>;
}

function Picture({ el }: { el: Extract<El, { k: 'pic' }> }) {
  const id = useId(), X = el.x * P, Y = el.y * P, W = el.w * P, H = el.h * P, r = Math.min(el.radius ?? 0, el.w / 2, el.h / 2) * P, [l, t, right, b] = el.crop ?? [0, 0, 0, 0], iw = W / (1 - l - right), ih = H / (1 - t - b);
  return <>{(el.radius || el.crop) && <clipPath id={id}>{el.top ? <path d={topPath(X, Y, W, H, r)} /> : <rect x={X} y={Y} width={W} height={H} rx={r} />}</clipPath>}<image href={el.data} x={X - l * iw} y={Y - t * ih} width={iw} height={ih} preserveAspectRatio="none" clipPath={el.radius || el.crop ? `url(#${id})` : undefined} /></>;
}

function Thing({ el }: { el: El }) {
  switch (el.k) {
    case 'text': {
      const [t, r, b, l] = el.pad ?? [0, 0, 0, 0];
      return <>{(el.fill || el.line) && <Outline {...el} shape={el.shape ?? 'rect'} />}<Words paras={el.paras} x={el.x + l} y={el.y + t} w={el.w - l - r} h={el.h - t - b} valign={el.valign} /></>;
    }
    case 'shape': return <Outline {...el} />;
    case 'line': {
      const a = Math.atan2(el.y2 - el.y1, el.x2 - el.x1), tip = (x: number, y: number, dir: number) => { const s = Math.max(6, el.lw * 4), X = x * P, Y = y * P; return <path d={`M${X} ${Y}L${X - s * Math.cos(dir - 0.42)} ${Y - s * Math.sin(dir - 0.42)}L${X - s * Math.cos(dir + 0.42)} ${Y - s * Math.sin(dir + 0.42)}Z`} fill={el.color} />; };
      return <><line x1={el.x1 * P} y1={el.y1 * P} x2={el.x2 * P} y2={el.y2 * P} stroke={el.color} strokeWidth={el.lw} strokeDasharray={el.dots ? `${el.lw} ${el.lw * 2}` : el.dash ? `${el.lw * 4} ${el.lw * 3}` : undefined} />{el.arrow && tip(el.x2, el.y2, a)}{el.arrow === 'both' && tip(el.x1, el.y1, a + Math.PI)}</>;
    }
    case 'table': {
      const xs = el.cols.reduce((a, w) => [...a, a[a.length - 1] + w], [el.x]), ys = el.rows.reduce((a, h) => [...a, a[a.length - 1] + h], [el.y]), [py, px] = el.pad;
      return <>{el.cells.map((c, i) => {
        const x = xs[c.c], y = ys[c.r], r = xs[Math.min(xs.length - 1, c.c + c.cs)], b = ys[Math.min(ys.length - 1, c.r + c.rs)], [lt, lr, lb, ll] = c.lines, left = c.flush ? 0 : px;
        return <g key={i}>
          {c.fill && <rect x={x * P} y={y * P} width={(r - x) * P} height={(b - y) * P} fill={c.fill} />}
          {([[lt, x, y, r, y], [lr, r, y, r, b], [lb, x, b, r, b], [ll, x, y, x, b]] as const).map(([color, x1, y1, x2, y2], n) => color && <line key={n} x1={x1 * P} y1={y1 * P} x2={x2 * P} y2={y2 * P} stroke={color} strokeWidth={c.lw?.[n] ?? 1} />)}
          <Words paras={c.paras} x={x + left} y={y + py} w={r - x - px - left} h={b - y - py * 2} valign={c.valign} align={c.align} />
        </g>;
      })}</>;
    }
    case 'pic': return <Picture el={el} />;
    case 'media': return <image href={el.cover} x={el.x * P} y={el.y * P} width={el.w * P} height={el.h * P} preserveAspectRatio="xMidYMid slice" />;
  }
}

export const SlideView = memo(function SlideView({ slide, n, soft }: { slide: Slide; n: number; soft: string }) {
  return (
    <svg className="sld" viewBox={`0 0 ${SLIDE.w * P} ${SLIDE.h * P}`} role="img" aria-label={`Slide ${n}: ${slide.name}`}>
      <rect width={SLIDE.w * P} height={SLIDE.h * P} fill={slide.back} />
      {slide.els.map((el, i) => <Thing key={i} el={el} />)}
      {slide.number && <text x={(CARD.x + CARD.w - 0.22) * P} y={(CARD.y + CARD.h - 0.14) * P} textAnchor="end" fontFamily={FAMILY.arial} fontSize={18} fill={soft}>{n}</text>}
    </svg>
  );
});
