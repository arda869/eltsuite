import { RichAttrField } from './RichAttrField';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { Board, type BoardAttrs } from '../components/Board';
import { registerElement } from './elementKinds';
import { withRest } from './AtRest';

// Message board or post-it wall: learners post live, the class sees it straight away.

function BoardView({ node, updateAttributes, selected }: NodeViewProps) {
  const a = node.attrs as BoardAttrs;
  const toggle = (k: 'replies' | 'reactions' | 'anonymous', label: string, hint: string) => (
    <label className="r-share">
      <input type="checkbox" checked={!!a[k]} onChange={() => updateAttributes({ [k]: !a[k] })} />
      {label}
      <span className="hint">{hint}</span>
    </label>
  );
  return (
    <NodeViewWrapper className={'block-node board-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <RichAttrField attrs={node.attrs} field="prompt" update={updateAttributes} className="el-field-box r-title" label="Question or instruction" placeholder="Question or instruction, for example: What would you take to a desert island?" />
      <div className="board-settings">
        {toggle('replies', 'Replies', 'Learners can reply to a message')}
        {toggle('reactions', 'Reactions', 'Hearts, likes, claps and ideas')}
        {toggle('anonymous', 'Anonymous', 'Learners’ names aren’t shown')}
        <label className="r-share">
          <input type="checkbox" checked={a.tagging !== false} onChange={() => updateAttributes({ tagging: a.tagging === false })} />
          Tagging
          <span className="hint">Learners can type @ to tag a classmate or you, and that person gets a notification</span>
        </label>
      </div>
      <div className="board-preview">
        <Board attrs={a} preview />
      </div>
    </NodeViewWrapper>
  );
}

export const BoardNode = Node.create({
  name: 'board',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: null },
    mode: { default: 'board' },
    prompt: { default: '' },
    replies: { default: true },
    reactions: { default: true },
    anonymous: { default: false },
    tagging: { default: true },
  }),
  parseHTML: () => [{ tag: 'div[data-board]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-board': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(BoardView, 'Message board')),
});

export const newBoard = (mode: 'board' | 'postits' = 'board') => ({ type: 'board', attrs: { id: newId(), mode, prompt: '', replies: true, reactions: true, anonymous: false } });

registerElement('board', {
  name: (n) => (n.attrs.mode === 'postits' ? 'Post-it wall' : 'Message board'),
  choices: ({ node, update }) => [
    { type: 'seg', label: 'Type', value: node.attrs.mode === 'postits' ? 'postits' : 'board', options: [{ value: 'board', label: 'Message board' }, { value: 'postits', label: 'Post-it wall' }], set: (v) => update({ mode: v }) },
  ],
});
