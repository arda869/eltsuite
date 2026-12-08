import { useState, type ReactNode } from 'react';

export function SpotSurface({ children, points, onMark, enabled, label }: { children: ReactNode; points: Record<string, { x: number; y: number }>; onMark: (x: number, y: number) => void; enabled: boolean; label: string }) {
  const [cursor, setCursor] = useState({ x: 50, y: 50 }), [focused, setFocused] = useState(false);
  return <div className="ca-spot ca-spot-interactive" role="group" aria-label={`${label}. Use arrow keys to move the marker and Enter to mark or remove a point.`} tabIndex={enabled ? 0 : -1} onFocus={e => setFocused(e.target === e.currentTarget)} onBlur={() => setFocused(false)} onClick={e => { if (!enabled || e.target !== e.currentTarget && (e.target as HTMLElement).closest('button')) return; const r = e.currentTarget.getBoundingClientRect(); onMark((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); }} onKeyDown={e => {
    if (!enabled || e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onMark(cursor.x, cursor.y); return; }
    const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (move) { e.preventDefault(); const step = e.shiftKey ? 1 : 5; setCursor(p => ({ x: Math.max(0, Math.min(100, p.x + move[0] * step)), y: Math.max(0, Math.min(100, p.y + move[1] * step)) })); }
  }}>{children}{Object.entries(points).map(([id, point], n) => <button key={id} type="button" className="ca-ring" disabled={!enabled} style={{ left: `${point.x}%`, top: `${point.y}%` }} aria-label={`Remove mark ${n + 1}`} onClick={e => { e.stopPropagation(); onMark(point.x, point.y); }}>{n + 1}</button>)}{focused && <span className="ca-spot-cursor" aria-hidden="true" style={{ left: `${cursor.x}%`, top: `${cursor.y}%` }} />}</div>;
}
