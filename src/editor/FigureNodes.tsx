import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type JSONContent, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { newId } from '../lib/tasks';
import { FigureCanvas } from '../figures/FigureCanvas';
import { type ChartFigure, type Figure, type MapFigure } from '../figures/figures';
import { blankChart, blankMap, CHART_PRESETS, cloneFigure, MAP_PRESETS } from '../figures/figureTemplates';
import { Enlarge } from '../components/Enlarge';
import { later } from '../components/later';
import '../figures/figures.css';
import './figure-nodes.css';
import { elementAct, registerElement, useElementAct } from './elementKinds';
import { RichAttrField } from './RichAttrField';
import { chartSays, keepChartAnswers } from '../figures/chartAnswers';
import { showDone } from '../components/UndoToast';
import { figureQuestions, writingNode } from '../tools/nodes';
import { AttrWords } from '../communicative/richText';

const ChartEditor = later(() => import('../figures/ChartEditor').then((m) => m.ChartEditor)), MapEditor = later(() => import('../figures/MapEditor').then((m) => m.default));
const SavedFigures = later(() => import('../tools/SavedFiles').then((m) => m.SavedFigures));

// Charts and maps as their own elements in a task, a lesson, a Collab document or a Resource Hub
// resource. They are drawn by src/figures, so they are sharp on screen and on paper.
// A chart and a map are two different elements, each with its own name in text.

export type ChartAttrs = { id: string; figure: ChartFigure; caption: string };
export type MapAttrs = { id: string; figure: MapFigure; caption: string };

export const newChart = () => ({ type: 'chart', attrs: { id: newId(), figure: blankChart(), caption: '' } });
export const newMap = () => ({ type: 'map', attrs: { id: newId(), figure: blankMap(), caption: '' } });

// A chart or map just added opens its editor by itself: the empty frame says nothing about how to fill it. Closing the
// editor without making anything takes the figure out again.
let newest = '';
export const drawNow = <T extends { attrs: { id: string } }>(node: T): T => { newest = node.attrs.id; return node; };

export { FigureCanvas, figureDataUrl } from '../figures/FigureCanvas';

/** What learners see: the figure and its caption. */
// attrs: the element's own, for the caption with its marks (src/editor/richWords.ts).
export function FigureBlock({ figure, caption, attrs }: { figure?: Figure; caption?: string; attrs?: Record<string, unknown> }) {
  if (!figure) return null;
  return (
    <figure className={'fig-block fig-block-' + figure.kind}>
      <Enlarge name={figure.title || (figure.kind === 'chart' ? 'Chart' : 'Map')} view={<FigureCanvas figure={figure} />}><FigureCanvas figure={figure} /></Enlarge>
      {caption && <figcaption><AttrWords attrs={attrs} field="caption" text={caption} /></figcaption>}
    </figure>
  );
}

/** A chart changed: its questions change with it, and a line says so. */
function sayChart(editor: NodeViewProps['editor'], pos: number, was: Figure, now?: Figure) {
  const said = now ? chartSays(keepChartAnswers(editor, pos, was, now)) : '';
  if (said) showDone(said, 'Got it', () => {});
}

function FigureView({ node, updateAttributes, deleteNode, editor, getPos, selected }: NodeViewProps) {
  const kind = node.type.name as 'chart' | 'map';
  const figure = node.attrs.figure as Figure | undefined;
  const fig = figure && figure.kind === kind ? figure : kind === 'chart' ? blankChart() : blankMap();
  const [added] = useState(() => !!newest && newest === node.attrs.id);
  const [editing, setEditing] = useState(added);
  useEffect(() => { if (added) newest = ''; }, [added]);
  const made = useRef(!added);
  const [choosing, setChoosing] = useState(false);
  useElementAct(getPos, { edit: () => setEditing(true), mine: () => setChoosing(true) });
  // The questions made from a chart keep to its figures: looked at once, when its window closes.
  const opened = useRef<Figure | null>(null);
  useEffect(() => { opened.current = editing ? cloneFigure(fig) : null; }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (next: Figure) => { made.current = true; updateAttributes({ figure: cloneFigure(next) }); };
  // `kept`: the teacher pressed Done, so a chart left as it came stays too.
  const close = (kept?: boolean) => { const was = opened.current, at = getPos(); if (was && at !== undefined) sayChart(editor, at, was, editor.state.doc.nodeAt(at)?.attrs.figure as Figure | undefined); setEditing(false); if (kept) made.current = true; if (!made.current) deleteNode(); };
  return (
    <NodeViewWrapper className={'block-node fig-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <button type="button" className="fig-preview" onClick={() => editor.isEditable && setEditing(true)} aria-label={`Edit this ${kind}`}>
        <FigureCanvas figure={fig} />
      </button>
      <RichAttrField attrs={node.attrs} field="caption" update={updateAttributes} className="fig-caption-in" label="Caption" placeholder={kind === 'chart' ? 'Caption (optional), for example: Source: a class survey' : 'Caption (optional), for example: Our town centre'} />
      {choosing && <SavedFigures kinds={[kind]} onPick={(next) => { save(next); setChoosing(false); }} onClose={() => setChoosing(false)} />}
      {editing && createPortal(
        <div className="fig-modal-host">
          {kind === 'chart'
            ? <ChartEditor figure={fig as ChartFigure} onSave={save} onClose={close} />
            : <MapEditor figure={fig as MapFigure} onSave={save} onClose={() => close()} />}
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
    choices: ({ editor, node, pos, update }) => {
      const figure = node.attrs.figure as Figure | undefined;
      const fig = figure && figure.kind === kind ? figure : kind === 'chart' ? blankChart() : blankMap();
      const presets = kind === 'chart' ? CHART_PRESETS : MAP_PRESETS, asks = figureQuestions(fig);
      const under = (content: JSONContent[]) => { editor.chain().insertContentAt(pos + node.nodeSize, content).run(); requestAnimationFrame(() => (editor.view.nodeDOM(pos + node.nodeSize) as Element | null)?.scrollIntoView?.({ block: 'center' })); };
      return [
        ...(kind === 'chart'
          ? [{ type: 'select' as const, label: 'Chart type', value: (fig as ChartFigure).chart, options: [{ value: 'bars', label: 'Bar chart' }, { value: 'lines', label: 'Line graph' }, { value: 'pie', label: 'Pie chart' }, { value: 'table', label: 'Table' }], set: (v: string) => update({ figure: { ...fig, chart: v as ChartFigure['chart'] } }) }]
          : []),
        { type: 'button' as const, first: true, label: kind === 'chart' ? 'Edit chart' : 'Edit map', run: () => elementAct(pos, 'edit') },
        { type: 'button' as const, label: `Use one of my ${kind}s…`, run: () => elementAct(pos, 'mine') },
        { type: 'select' as const, label: `Start from a ready-made ${kind}`, value: '', options: [{ value: '', label: `Start from a ready-made ${kind}…` }, ...presets.map((p) => ({ value: p.id, label: p.name }))], set: (v: string) => { const p = presets.find((x) => x.id === v); if (!p) return; update({ figure: cloneFigure(p.figure) }); sayChart(editor, pos, fig, p.figure); } },
        // What learners do with it goes under it, ready to change: only where a task can hold it.
        ...(editor.schema.nodes.gap && editor.schema.nodes.mcq ? [{ type: 'button' as const, label: 'Add questions', disabled: !asks.length, tip: asks.length ? undefined : kind === 'chart' ? 'Type two or more figures first' : 'Put letters on the map first', run: () => under(asks) }] : []),
        ...(editor.schema.nodes.writing ? [{ type: 'button' as const, label: 'Add a writing task', run: () => under([writingNode({ minWords: 150 })]) }] : []),
        { type: 'button' as const, label: 'Download a picture', run: () => void import('../tools/output').then((m) => m.downloadFigure(fig, fig.title || (kind === 'chart' ? 'Chart' : 'Map'))) },
      ];
    },
  });
