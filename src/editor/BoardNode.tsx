import { PCheck, PRich, PSeg } from './ElementPanel';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import type { BoardAttrs } from '../components/Board';
import { registerElement } from './elementKinds';
import { withRest } from './AtRest';

// Message board or post-it wall: learners post live, the class sees it straight away.

function BoardSettings({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const a = attrs as unknown as BoardAttrs;
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PRich label="Question or instruction" field="prompt" attrs={attrs} update={update} placeholder="What would you take to a desert island?" />
        <PSeg label="Looks like" value={a.mode === 'postits' ? 'postits' : 'board'} options={[['board', 'Messages'], ['postits', 'Post-it notes']]} set={(v) => update({ mode: v })} />
      </div></section>
      <section className="el-sec" aria-label="Learners can"><h3 className="el-sec-title">Learners can</h3><div className="el-sec-body">
        <PCheck on={!!a.replies} set={(v) => update({ replies: v })}>Reply to a message</PCheck>
        <PCheck on={!!a.reactions} set={(v) => update({ reactions: v })}>React with a heart, a like or a clap</PCheck>
        <PCheck on={a.tagging !== false} tip="That person gets a notification" set={(v) => update({ tagging: v })}>Type @ to tag someone</PCheck>
        <PSeg label="Their names" value={a.anonymous ? 'hidden' : 'shown'} options={[['shown', 'Shown'], ['hidden', 'Hidden']]} set={(v) => update({ anonymous: v === 'hidden' })} />
      </div></section>
    </>
  );
}
function BoardView({ node, updateAttributes, selected }: NodeViewProps) {
  return <NodeViewWrapper className={'block-node board-node' + (selected ? ' is-selected' : '')} contentEditable={false}><div className="el-panel"><BoardSettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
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
  addNodeView: () => ReactNodeViewRenderer(withRest(BoardView, 'Message board', { ownPanel: true })),
});

export const newBoard = (mode: 'board' | 'postits' = 'board') => ({ type: 'board', attrs: { id: newId(), mode, prompt: '', replies: true, reactions: true, anonymous: false } });

registerElement('board', {
  name: (n) => (n.attrs.mode === 'postits' ? 'Post-it wall' : 'Message board'),
  Panel: ({ node, update }) => <BoardSettings attrs={node.attrs} update={update} />,
  placesChoices: true,
  choices: ({ node, update }) => [
    { type: 'seg', label: 'Type', value: node.attrs.mode === 'postits' ? 'postits' : 'board', options: [{ value: 'board', label: 'Message board' }, { value: 'postits', label: 'Post-it wall' }], set: (v) => update({ mode: v }) },
  ],
});
