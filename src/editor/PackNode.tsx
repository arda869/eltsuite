import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { newId } from '../lib/tasks';
import { newPackData, PACK_LABELS, type PackKind } from '../lib/pack';
import { PIC_SIZES, PictureDialog, type PicSize } from './Picture';
import { useEditorClass } from './context';
import { registerElement } from './elementKinds';
import { PACK_EMPTY, PackForm, PackPanel } from './PackPanel';
import { PackText } from './PackText';
import { withRest } from './AtRest';

// A picture for a question, chosen in the one picture window (Picture.tsx). With
// size, the teacher also chooses how big it shows (on screen and on paper).
// `own`: a picture of an activity's own, kept private to it (src/communicative).
export function PictureField({ value, onChange, label = 'Picture', size, onSize, own = false }: { value: string; onChange: (v: string) => void; label?: string; size?: PicSize; onSize?: (s: PicSize) => void; own?: boolean }) {
  const { classId } = useEditorClass();
  const [choosing, setChoosing] = useState(false);
  return (
    <span className="pq-pic-wrap">
      <span className="pq-pic">
        <span className="pq-lab">{label}</span>
        <span className={'pq-pic-state' + (value ? ' has' : '')} aria-live="polite">{value ? 'Picture added' : 'No picture yet'}</span>
        <button type="button" className="btn small-btn" disabled={!classId} onClick={() => setChoosing(true)}>{value ? 'Change' : 'Add a picture'}</button>
        {value && (
          <button type="button" className="icon-btn" aria-label="Remove picture" onClick={() => onChange('')}>
            ×
          </button>
        )}
      </span>
      {onSize && (
        <span className="pq-pic-size" role="radiogroup" aria-label={`${label} size`}>
          <span className="pq-lab">Size</span>
          {PIC_SIZES.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={(size ?? 'l') === o.k} className={(size ?? 'l') === o.k ? 'on' : ''} onClick={() => onSize(o.k)}>
              {o.label}
            </button>
          ))}
        </span>
      )}
      {choosing && <PictureDialog classId={classId} onClose={() => setChoosing(false)} pick={{ title: value ? 'Change the picture' : 'Add a picture', options: null, task: !own, onPick: (src) => onChange(src) }} />}
    </span>
  );
}

// The task shows only what learners see (AtRest.tsx); everything a teacher writes for one is in its settings
// (PackPanel.tsx). Away from a page with settings, the same form stands in the text.
function PackView({ node, updateAttributes, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={'block-node q-block pq-node' + (selected ? ' is-selected' : '')} contentEditable={false} data-kind={node.attrs.kind}>
      <div className="el-panel"><PackForm attrs={node.attrs} update={updateAttributes} /></div>
    </NodeViewWrapper>
  );
}

const Resting = withRest(PackView, 'Question', { ownPanel: true, empty: (n) => PACK_EMPTY[n.attrs.kind as PackKind]?.(n.attrs.data ?? {}) ?? '' });
// Gapped text and Highlight are long texts: they are written in the task itself (PackText.tsx).
const IN_TASK: PackKind[] = ['gapped', 'highlight'];
const PackItem = (p: NodeViewProps) => (IN_TASK.includes(p.node.attrs.kind as PackKind) && p.editor.isEditable ? <PackText {...p} /> : <Resting {...p} />);

export const PackNode = Node.create({
  name: 'pq',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'fix' }, data: { default: null }, hint: { default: '' }, feedback: { default: '' }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-pq]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pq': '' })],
  addNodeView: () => ReactNodeViewRenderer(PackItem),
});

export const newPack = (kind: PackKind) => ({ type: 'pq', attrs: { id: newId(), kind, data: newPackData(kind) } });

registerElement('pq', {
  name: (n) => PACK_LABELS[n.attrs.kind as PackKind] ?? 'Question',
  example: (n) => n.attrs.kind !== 'speaking',
  noAnswer: (n) => n.attrs.kind !== 'speaking',
  placesFlags: true,
  Panel: PackPanel,
});
