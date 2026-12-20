import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { newId } from '../lib/tasks';
import { drawFigure, type ChartFigure, type Figure, type MapFigure } from '../design/figures';
import { blankChart, blankMap, CHART_PRESETS, cloneFigure, MAP_PRESETS } from '../design/figureTemplates';
import { ChartEditor } from '../design/FigureProps';
import MapEditor from '../design/MapEditor';
import type { El } from '../design/model';
import type { Ctx } from '../design/Editor';
import '../design/figures.css';
import './figure-nodes.css';
import { elementAct, registerElement, useElementAct } from './elementKinds';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';

// Charts and maps as their own elements in a task, a lesson, a Collab document or a Resource Hub
// resource. They use the same drawing as Designer, so they are sharp on screen and on paper.
// A chart and a map are two different elements, each with its own SuiteScript command.

export type ChartAttrs = { id: string; figure: ChartFigure; caption: string };
export type MapAttrs = { id: string; figure: MapFigure; caption: string };
const SIZE = { chart: [800, 560], map: [1000, 720] } as const;

export const newChart = () => ({ type: 'chart', attrs: { id: newId(), figure: blankChart(), caption: '' } });
export const newMap = () => ({ type: 'map', attrs: { id: newId(), figure: blankMap(), caption: '' } });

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

/** What learners see: the figure and its caption. */
// attrs: the element's own, for the caption with its marks (src/editor/richWords.ts).
export function FigureBlock({ figure, caption, attrs }: { figure?: Figure; caption?: string; attrs?: Record<string, unknown> }) {
  if (!figure) return null;
  return (
    <figure className={'fig-block fig-block-' + figure.kind}>
      <FigureCanvas figure={figure} />
      {caption && <figcaption><AttrWords attrs={attrs} field="caption" text={caption} /></figcaption>}
    </figure>
  );
}

// The Designer editors expect a design element; here the element is the node itself.
const asEl = (figure: Figure) => ({ id: 'inline', t: 'figure', figure } as unknown as El);
const inlineCtx = { d: { id: '' }, imgs: new Map() } as unknown as Ctx;

function FigureView({ node, updateAttributes, editor, getPos, selected }: NodeViewProps) {
  const kind = node.type.name as 'chart' | 'map';
  const figure = node.attrs.figure as Figure | undefined;
  const fig = figure && figure.kind === kind ? figure : kind === 'chart' ? blankChart() : blankMap();
  const [editing, setEditing] = useState(false);
  useElementAct(getPos, { edit: () => setEditing(true) });
  const set = (patch: Partial<El>) => { if (patch.figure) updateAttributes({ figure: cloneFigure(patch.figure as Figure) }); };
  return (
    <NodeViewWrapper className={'block-node fig-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <button type="button" className="fig-preview" onClick={() => editor.isEditable && setEditing(true)} aria-label={`Edit this ${kind}`}>
        <FigureCanvas figure={fig} />
      </button>
      <RichAttrField attrs={node.attrs} field="caption" update={updateAttributes} className="fig-caption-in" label="Caption" placeholder={kind === 'chart' ? 'Caption (optional), for example: Source: a class survey' : 'Caption (optional), for example: Our town centre'} />
      {editing && createPortal(
        <div className="fig-modal-host">
          {kind === 'chart'
            ? <ChartEditor e={asEl(fig)} set={set} onClose={() => setEditing(false)} />
            : <MapEditor cx={inlineCtx} e={asEl(fig)} set={set} onClose={() => setEditing(false)} allowImage={false} />}
        </div>,
        document.body,
      )}
    </NodeViewWrapper>
  );
}

const figureNode = (name: 'chart' | 'map') => Node.create({
  name,
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: '' },
    figure: { default: null },
    caption: { default: '' },
  }),
  parseHTML: () => [{ tag: `div[data-${name}-figure]` }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { [`data-${name}-figure`]: '' })],
  addNodeView: () => ReactNodeViewRenderer(FigureView),
});

export const ChartNode = figureNode('chart');
export const MapNode = figureNode('map');

for (const kind of ['chart', 'map'] as const)
  registerElement(kind, {
    name: kind === 'chart' ? 'Chart' : 'Map',
    choices: ({ node, pos, update }) => {
      const figure = node.attrs.figure as Figure | undefined;
      const fig = figure && figure.kind === kind ? figure : kind === 'chart' ? blankChart() : blankMap();
      const presets = kind === 'chart' ? CHART_PRESETS : MAP_PRESETS;
      return [
        ...(kind === 'chart'
          ? [{ type: 'select' as const, label: 'Chart type', value: (fig as ChartFigure).chart, options: [{ value: 'bars', label: 'Bar chart' }, { value: 'lines', label: 'Line graph' }, { value: 'pie', label: 'Pie chart' }, { value: 'table', label: 'Table' }], set: (v: string) => update({ figure: { ...fig, chart: v as ChartFigure['chart'] } }) }]
          : []),
        { type: 'button' as const, label: kind === 'chart' ? 'Edit the data' : 'Edit the map', run: () => elementAct(pos, 'edit') },
        { type: 'select' as const, label: `Start from a ready-made ${kind}`, value: '', options: [{ value: '', label: `Start from a ready-made ${kind}…` }, ...presets.map((p) => ({ value: p.id, label: p.name }))], set: (v: string) => { const p = presets.find((x) => x.id === v); if (p) update({ figure: cloneFigure(p.figure) }); } },
      ];
    },
  });
