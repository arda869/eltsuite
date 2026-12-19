import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NSelect } from '../components/Select';
import { Grip } from './nodes';
import { newId } from '../lib/tasks';
import { drawFigure, type ChartFigure, type Figure, type MapFigure } from '../design/figures';
import { blankChart, blankMap, CHART_PRESETS, cloneFigure, MAP_PRESETS } from '../design/figureTemplates';
import { ChartEditor } from '../design/FigureProps';
import MapEditor from '../design/MapEditor';
import type { El } from '../design/model';
import type { Ctx } from '../design/Editor';
import '../design/figures.css';
import './figure-nodes.css';
import { deleteWithUndo } from './deleteWithUndo';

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
export function FigureBlock({ figure, caption }: { figure?: Figure; caption?: string }) {
  if (!figure) return null;
  return (
    <figure className={'fig-block fig-block-' + figure.kind}>
      <FigureCanvas figure={figure} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

// The Designer editors expect a design element; here the element is the node itself.
const asEl = (figure: Figure) => ({ id: 'inline', t: 'figure', figure } as unknown as El);
const inlineCtx = { d: { id: '' }, imgs: new Map() } as unknown as Ctx;

function FigureView({ node, updateAttributes, deleteNode, editor, getPos, selected }: NodeViewProps) {
  const kind = node.type.name as 'chart' | 'map';
  const figure = node.attrs.figure as Figure | undefined;
  const fig = figure && figure.kind === kind ? figure : kind === 'chart' ? blankChart() : blankMap();
  const [editing, setEditing] = useState(false);
  const presets = kind === 'chart' ? CHART_PRESETS : MAP_PRESETS;
  const set = (patch: Partial<El>) => { if (patch.figure) updateAttributes({ figure: cloneFigure(patch.figure as Figure) }); };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const name = kind === 'chart' ? 'Chart' : 'Map';
  return (
    <NodeViewWrapper className={'block-node fig-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <div className="mcq-tools">
        <Grip editor={editor} getPos={getPos} />
        <span className="block-label">{name}</span>
        {kind === 'chart' && (
          <NSelect value={(fig as ChartFigure).chart} aria-label="Chart type" onChange={(e) => updateAttributes({ figure: { ...fig, chart: e.target.value as ChartFigure['chart'] } })}>
            <option value="bars">Bar chart</option>
            <option value="lines">Line graph</option>
            <option value="pie">Pie chart</option>
            <option value="table">Table</option>
          </NSelect>
        )}
        <NSelect value="" aria-label={`Start from a ready-made ${kind}`} onChange={(e) => { const p = presets.find((x) => x.id === e.target.value); if (p) updateAttributes({ figure: cloneFigure(p.figure) }); }}>
          <option value="">Start from a ready-made {kind}…</option>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </NSelect>
        {editor.isEditable && <button type="button" className="btn small-btn fig-edit" onClick={() => setEditing(true)}>{kind === 'chart' ? 'Edit the data' : 'Edit the map'}</button>}
        <button type="button" className="remove" style={{ marginLeft: 'auto' }} onClick={() => deleteWithUndo(deleteNode, editor)}>Delete</button>
      </div>
      <button type="button" className="fig-preview" onClick={() => editor.isEditable && setEditing(true)} aria-label={`Edit this ${kind}`}>
        <FigureCanvas figure={fig} />
      </button>
      <input className="fig-caption-in" value={(node.attrs.caption as string) ?? ''} placeholder={kind === 'chart' ? 'Caption (optional), for example: Source: a class survey' : 'Caption (optional), for example: Our town centre'} aria-label="Caption" onChange={(e) => updateAttributes({ caption: e.target.value })} onKeyDown={stop} />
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
