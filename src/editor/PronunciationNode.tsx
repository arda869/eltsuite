import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { SayActivity } from '../pronunciation/SayActivity';
import { SayForm } from '../pronunciation/SayForm';
import { newSay, sayMissing, sayNode, sayOf } from '../pronunciation/model';
import { useEditorClass } from './context';
import { registerElement, type ElementProps } from './elementKinds';

// Pronunciation in a lesson: it shows as learners see it, and its settings hold the rest (src/pronunciation/).

function PronunciationView({ node, selected }: NodeViewProps) {
  const { classId } = useEditorClass(), lack = sayMissing(sayOf(node.attrs));
  return <NodeViewWrapper className={'block-node sy-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
    {lack ? <section className="sy"><h3 className="sy-title">{node.attrs.title || 'Pronunciation'}</h3><p className="sy-note">{lack} Its settings are at the right.</p></section> : <SayActivity attrs={node.attrs} classId="" space={classId ?? ''} teacher disabled />}
  </NodeViewWrapper>;
}
export const PronunciationBlock = Node.create({
  name: 'pronunciation', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ id: { default: '' }, title: { default: '' }, pairs: { default: [] }, text: { default: '' }, main: { default: '' }, stress: { default: {} }, say: { default: {} }, talk: { default: '' }, questions: { default: [] }, language: { default: '' }, level: { default: 'B1' }, sounds: { default: [] }, feedback: { default: { kind: 'general', areas: [], guide: null } } }),
  parseHTML: () => [{ tag: 'div[data-pronunciation]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pronunciation': '' })],
  addNodeView: () => ReactNodeViewRenderer(PronunciationView),
});
export const newPronunciation = () => sayNode({ ...newSay(), title: 'Pronunciation' }, newId());

function PronunciationPanel({ node, update }: ElementProps) {
  const { classId } = useEditorClass(), a = sayOf(node.attrs);
  // The words as they are typed: a space at the end stays until the next word.
  const typed = { ...a, title: String(node.attrs.title ?? ''), text: String(node.attrs.text ?? ''), talk: String(node.attrs.talk ?? ''), pairs: (node.attrs.pairs ?? []) as typeof a.pairs };
  return <section className="el-sec"><div className="el-sec-body"><SayForm value={typed} space={classId ?? ''} onChange={update} name={<label className="field"><span>Title</span><input value={typed.title} maxLength={120} onChange={(e) => update({ title: e.target.value })} /></label>} /></div></section>;
}
registerElement('pronunciation', { name: 'Pronunciation', Panel: PronunciationPanel });
