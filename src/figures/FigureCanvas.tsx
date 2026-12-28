import { useEffect, useRef } from 'react';
import { drawFigure, type Figure } from './figures';
import '../editor/figure-nodes.css';

const SIZE = { chart: [800, 560], map: [1000, 720] } as const;

/** The figure, drawn crisp for the screen it is on. */
export function FigureCanvas({ figure, label }: { figure: Figure; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [w, h] = SIZE[figure.kind];
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const scale = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    drawFigure(g, figure, canvas.width, canvas.height);
  }, [figure, w, h]);
  return <canvas ref={ref} className={'fig-canvas fig-' + figure.kind} style={{ aspectRatio: `${w} / ${h}` }} role="img" aria-label={label || figure.title || (figure.kind === 'chart' ? 'Chart' : 'Map')} />;
}

/** A sharp picture of the figure for print and downloads (PNG data URL, about 300 dpi at print size). */
export function figureDataUrl(figure: Figure): string {
  if (typeof document === 'undefined') return '';
  const [w, h] = SIZE[figure.kind];
  const canvas = document.createElement('canvas');
  canvas.width = w * 2.5;
  canvas.height = h * 2.5;
  const g = canvas.getContext('2d');
  if (!g) return '';
  drawFigure(g, figure, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
