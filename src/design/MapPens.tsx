import { useEffect, useRef, type FocusEvent, type PointerEvent } from 'react';
import type { MapItem, MapItemKind, Point } from './figures';
import { drawPlan } from './mapRender';

/** A pen draws one kind of line in one look. The first pen of each kind draws the kind's usual look. */
export type MapPen = { id: string; kind: MapItemKind; style?: string; name: string; about: string };

// The names of the first pen of each kind stay the names of the old line tools (Road, Footpath…).
export const MAP_PENS: readonly MapPen[] = [
  { id: 'road', kind: 'road', style: 'outline', name: 'Road', about: 'Two lines, like a street on a town plan.' },
  { id: 'road-main', kind: 'road', style: 'main', name: 'Main road', about: 'Black, with a dashed white line down the middle.' },
  { id: 'road-grey', kind: 'road', style: 'grey', name: 'Grey road', about: 'A grey band. Quiet on a busy plan.' },
  { id: 'road-track', kind: 'road', style: 'track', name: 'Narrow track', about: 'A lane, or a track across fields.' },
  { id: 'river', kind: 'river', style: 'band', name: 'River', about: 'A grey band that runs under roads and bridges.' },
  { id: 'river-waves', kind: 'river', style: 'waves', name: 'River with waves', about: 'Small waves along both banks.' },
  { id: 'river-line', kind: 'river', style: 'line', name: 'Stream', about: 'One thin line, for a stream or a canal.' },
  { id: 'footpath', kind: 'footpath', style: 'single', name: 'Footpath', about: 'A dashed line for a walk or a route.' },
  { id: 'footpath-double', kind: 'footpath', style: 'double', name: 'Path with two lines', about: 'Two dashed lines, for a wider path.' },
  { id: 'wall', kind: 'wall', style: 'thick', name: 'Wall', about: 'A thick wall with hatching, like a castle wall.' },
  { id: 'wall-thin', kind: 'wall', style: 'thin', name: 'Thin wall', about: 'A thin wall with hatching, like a garden wall.' },
  { id: 'fence', kind: 'fence', name: 'Fence', about: 'A line with posts.' },
  { id: 'bridge', kind: 'bridge', name: 'Bridge', about: 'Draw it across a river or a road.' },
  { id: 'area', kind: 'area', name: 'Area or field', about: 'Click round the edge of a park, a field or a square.' },
];

export const pensFor = (kind: MapItemKind) => MAP_PENS.filter(pen => pen.kind === kind);
/** The pen a line was drawn with. Older lines with no look use the kind's first pen. */
export const penOf = (kind: MapItemKind, style?: string) => {
  const pens = pensFor(kind);
  return pens.find(pen => pen.style === (style || pens[0]?.style)) ?? pens[0];
};
export const isFirstPen = (pen: MapPen) => pensFor(pen.kind)[0]?.id === pen.id;

// Where the sample line runs, across and down the sample (0 to 1). Wide pens get a gentle curve.
const WIDE: Point[] = [{ x: 0, y: .62 }, { x: .3, y: .4 }, { x: .64, y: .62 }, { x: 1, y: .4 }];
const NARROW: Point[] = [{ x: 0, y: .72 }, { x: .33, y: .3 }, { x: .66, y: .72 }, { x: 1, y: .3 }];
function sample(pen: MapPen): MapItem[] {
  const line = (points: Point[]): MapItem => ({ id: pen.id, kind: pen.kind, style: pen.style, points });
  if (pen.kind === 'bridge') return [{ id: 'under', kind: 'river', style: 'band', points: [{ x: .5, y: 0 }, { x: .5, y: 1 }] }, line([{ x: .16, y: .5 }, { x: .84, y: .5 }])];
  if (pen.kind === 'area') return [line([{ x: .06, y: .24 }, { x: .5, y: .1 }, { x: .94, y: .3 }, { x: .84, y: .88 }, { x: .2, y: .82 }])];
  return [line(pen.kind === 'road' || (pen.kind === 'river' && pen.style !== 'line') ? WIDE : NARROW)];
}

/**
 * A pen's line, drawn by the same code that draws the map, so what you see is what you get.
 * `width` and `height` are in map units; the canvas keeps twice as many pixels for sharp lines.
 */
export function PenSample({ pen, width = 150, height = 52, ink }: { pen: MapPen; width?: number; height?: number; ink?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, width, height);
    g.fillStyle = '#fff'; g.fillRect(0, 0, width, height);
    drawPlan(g, { kind: 'map', title: '', items: sample(pen), showBorder: false, ink }, { x: 0, y: 0, w: width, h: height });
  }, [pen, width, height, ink]);
  return <canvas ref={ref} className="dz-pen-sample" width={width * 2} height={height * 2} aria-hidden="true" />;
}

export type PenPeek = { pen: MapPen; target: HTMLElement } | null;

/** A pen to choose: its real line, then its name. */
export function PenButton({ pen, on, onChoose, onPeek, role, ink }: { pen: MapPen; on: boolean; onChoose: (pen: MapPen) => void; onPeek?: (peek: PenPeek) => void; role?: 'radio'; ink?: string }) {
  const peek = (event: PointerEvent<HTMLButtonElement> | FocusEvent<HTMLButtonElement>) => {
    if ('pointerType' in event && event.pointerType !== 'mouse') return;
    if (!('pointerType' in event) && !event.currentTarget.matches(':focus-visible')) return;
    onPeek?.({ pen, target: event.currentTarget });
  };
  const state = role === 'radio' ? { role, 'aria-checked': on } : { 'aria-pressed': on };
  return <button type="button" className={'dz-map-pen' + (on ? ' on' : '')} {...state} onClick={() => onChoose(pen)}
    onPointerEnter={peek} onPointerLeave={() => onPeek?.(null)} onFocus={peek} onBlur={() => onPeek?.(null)}>
    <PenSample pen={pen} ink={ink} /><span>{pen.name}</span>
  </button>;
}
