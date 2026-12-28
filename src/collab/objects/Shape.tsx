import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { NodeSelection } from '@tiptap/pm/state';
import { zoomOf } from '../../lib/zoom';
import { openElementSettings, registerElement, type ElementProps } from '../../editor/elementKinds';
import { ElementPanel, PField, PSeg } from '../../editor/ElementPanel';
import { newPlace, readPlace, type Place } from './place';
import { isOpen, SHAPE_COLOURS, SHAPE_DEFAULT, SHAPES, shapeHtml, shapeName, fillCss, lineCss, type ShapeAttrs, type ShapeKind } from './shapeDraw';
import { CmField } from './fields';

// A shape in a document: a line, an arrow, a box, an oval… with words in it. Only documents have it.
export function ShapeFace({ a, children }: { a: ShapeAttrs; children?: React.ReactNode }) {
  return <span className="shp-host"><span dangerouslySetInnerHTML={{ __html: shapeHtml(a) }} />{children}</span>;
}
function ShapeView({ node, editor, getPos, selected }: NodeViewProps) {
  const a = node.attrs as ShapeAttrs & { place: Place | null };
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const at = () => (typeof getPos === 'function' ? getPos() : undefined);
  const select = () => {
    const pos = at();
    if (typeof pos !== 'number' || !editor.isEditable) return;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
    editor.view.focus();
  };
  // Its corners make it bigger or smaller; the opposite corner stays where it is. Shift keeps its shape.
  const resize = (e: React.PointerEvent, c: string) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    const z = zoomOf(e.currentTarget as HTMLElement), x0 = e.clientX, y0 = e.clientY, sx = c.includes('e') ? 1 : -1, sy = c.includes('s') ? 1 : -1, flat = isOpen(a.kind) && a.kind !== 'bracePair';
    let now = { w: a.w, h: a.h }, moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      moved = true;
      let w = Math.max(12, Math.min(1400, a.w + (sx * (ev.clientX - x0)) / z)), h = flat ? a.h : Math.max(12, Math.min(1800, a.h + (sy * (ev.clientY - y0)) / z));
      if (ev.shiftKey && !flat) { const k = Math.max(w / a.w, h / a.h); w = a.w * k; h = a.h * k; }
      now = { w: Math.round(w), h: Math.round(h) };
      setSize(now);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setSize(null);
      const pos = at();
      if (!moved || typeof pos !== 'number') return;
      const place = a.place ? { ...a.place, x: a.place.x + (sx < 0 ? a.w - now.w : 0), y: a.place.y + (sy < 0 ? a.h - now.h : 0) } : null;
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...now, place });
      editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <NodeViewWrapper as="span" className={'shp-node' + (selected ? ' is-selected' : '')} contentEditable={false} onClick={select} onDoubleClick={() => { const pos = at(); if (typeof pos === 'number' && editor.isEditable) openElementSettings(editor, pos); }}>
      <ShapeFace a={{ ...a, ...(size ?? {}) }}>
        {editor.isEditable && (isOpen(a.kind) && a.kind !== 'bracePair' ? ['w', 'e'] : ['nw', 'ne', 'sw', 'se']).map((c) => <i key={c} className={'pic-corner shp-c c-' + c} onPointerDown={(e) => resize(e, c)} aria-hidden="true" />)}
      </ShapeFace>
    </NodeViewWrapper>
  );
}
const num = (el: HTMLElement, k: string, or: number) => Number(el.getAttribute(k)) || or;
export const DocShape = Node.create({
  name: 'docShape',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({
    ...Object.fromEntries(Object.entries(SHAPE_DEFAULT).map(([k, v]) => [k, { default: v, parseHTML: (el: HTMLElement) => (typeof v === 'number' ? num(el, `data-${k}`, v) : el.getAttribute(`data-${k}`) ?? v), renderHTML: (a: Record<string, unknown>) => ({ [`data-${k}`]: String(a[k] ?? '') }) }])),
    kind: { default: 'rect', parseHTML: (el: HTMLElement) => { const k = el.getAttribute('data-kind'); return SHAPES.some((s) => s.value === k) ? k : 'rect'; }, renderHTML: (a: { kind: string }) => ({ 'data-kind': a.kind }) },
    place: { default: null, parseHTML: (el: HTMLElement) => readPlace(el.getAttribute('data-place')), renderHTML: (a: { place?: Place | null }) => (a.place ? { 'data-place': JSON.stringify(a.place) } : {}) },
  }),
  parseHTML: () => [{ tag: 'span[data-doc-shape]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-doc-shape': '' })],
  renderText: ({ node }) => String(node.attrs.text ?? ''),
  addNodeView: () => ReactNodeViewRenderer(ShapeView, { as: 'span' }),
});
export function insertShape(editor: Editor, kind: ShapeKind) {
  const flat = kind === 'line' || kind === 'arrow' || kind === 'arrow2';
  const attrs = { ...SHAPE_DEFAULT, kind, ...(flat ? { w: 200, h: 16 } : kind === 'star5' ? { w: 120, h: 116 } : kind === 'triangle' ? { w: 130, h: 110 } : {}), place: newPlace('front', { x: 40, y: 8 }) };
  const { from } = editor.state.selection;
  editor.chain().focus().insertContent({ type: 'docShape', attrs }).run();
  const pos = editor.state.doc.nodeAt(from)?.type.name === 'docShape' ? from : editor.state.selection.from - 1;
  if (editor.state.doc.nodeAt(pos)?.type.name === 'docShape') editor.commands.setNodeSelection(pos);
}

function Dots({ label, value, list, css, set }: { label: string; value: string; list: { value: string; label: string }[]; css: (v: string) => string; set: (v: string) => void }) {
  return (
    <div className="el-field"><span className="el-label">{label}</span>
      <span className="hl-swatches el-swatches" role="radiogroup" aria-label={label}>
        {list.map((c) => <button key={c.value || 'none'} type="button" role="radio" aria-checked={value === c.value} aria-label={c.label} data-tip={c.label} className={'hl-sw' + (value === c.value ? ' on' : '') + (css(c.value) === 'none' ? ' shp-none' : '')} style={{ background: css(c.value) === 'none' ? undefined : css(c.value) }} onClick={() => set(c.value)} />)}
      </span>
    </div>
  );
}
function ShapePanel({ node, update }: ElementProps) {
  const a = node.attrs as ShapeAttrs, open = isOpen(a.kind);
  return (
    <ElementPanel
      look={<>
        {!open && <PField label="Text inside the shape" value={a.text} area rows={2} set={(text) => update({ text })} />}
        {!open && <Dots label="Fill" value={a.fill} css={fillCss} list={[{ value: '', label: 'No fill' }, { value: 'white', label: 'White' }, ...SHAPE_COLOURS.map((c) => ({ value: c.value, label: `Light ${c.label.toLowerCase()}` })).filter((c) => c.value !== 'ink')]} set={(fill) => update({ fill })} />}
        <Dots label="Line" value={a.line} css={lineCss} list={[...(open ? [] : [{ value: 'none', label: 'No line' }]), ...SHAPE_COLOURS]} set={(line) => update({ line })} />
        <PSeg label="Line width" value={String(a.lw)} options={[['0.75', 'Thin'], ['1.5', 'Medium'], ['3', 'Thick'], ['5', 'Heavy']]} set={(v) => update({ lw: Number(v) })} />
        <PSeg label="Line style" value={a.dash} options={[['', 'Solid'], ['dash', 'Dashes'], ['dot', 'Dots']]} set={(dash) => update({ dash })} />
        <div className="tp-two">
          <CmField label={a.kind === 'line' || a.kind === 'arrow' || a.kind === 'arrow2' ? 'Length' : 'Width'} value={a.w} min={12} max={1400} set={(w) => update({ w })} />
          {!(open && a.kind !== 'bracePair') && <CmField label="Height" value={a.h} min={12} max={1800} set={(h) => update({ h })} />}
        </div>
        <PField label="Description for screen readers" value={a.alt} placeholder={shapeName(a.kind)} set={(alt) => update({ alt })} />
      </>}
    />
  );
}
registerElement('docShape', {
  name: 'Shape',
  choices: ({ node, update }) => [{ type: 'select', label: 'Shape', quick: true, value: String(node.attrs.kind), options: SHAPES.map((s) => ({ value: s.value, label: s.label })), set: (kind) => update({ kind, ...(['line', 'arrow', 'arrow2'].includes(kind) ? { h: 16 } : Number(node.attrs.h) < 24 ? { h: 100 } : {}) }) }],
  Panel: ShapePanel,
});
