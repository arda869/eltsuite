import { useTaskHasWay } from '../lib/followWay';
import { NSelect } from '../components/Select';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { useAuth } from '../lib/auth';
import { useEditorClass } from './context';
import { BoardTask, type BoardAttrs2 } from '../components/BoardTask';
import { useGroupSets } from '../lib/groups';
import { registerElement, type ElementProps } from './elementKinds';
import { PHint, PSeg } from './ElementPanel';

// A drawing board in the task text. The teacher can draw, write and add pictures before class;
// it is live during the lesson, and the teacher decides who may draw.

function DrawBoardView({ node, updateAttributes, selected }: NodeViewProps) {
  const { classId, classmates } = useEditorClass();
  const { user } = useAuth();
  return (
    <NodeViewWrapper className={'block-node drawboard-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <input className="r-title" value={node.attrs.prompt ?? ''} placeholder="Title or instruction (optional)" onChange={(e) => updateAttributes({ prompt: e.target.value })} />
      {classId && user && node.attrs.id ? (
        <BoardTask a={node.attrs as BoardAttrs2} me={{ classId, taskId: '', uid: user.uid, name: 'Teacher', teacher: true }} classmates={classmates} />
      ) : (
        <p className="hint">The board will appear here.</p>
      )}
    </NodeViewWrapper>
  );
}

export const DrawBoardNode = Node.create({
  name: 'drawBoard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, prompt: { default: '' }, scope: { default: 'class' }, groupSet: { default: '' }, display: { default: 'expand' } }),
  parseHTML: () => [{ tag: 'div[data-drawboard]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-drawboard': '' })],
  // Drawing on the board must not move the editor's cursor or drag the block.
  addNodeView: () => ReactNodeViewRenderer(DrawBoardView, { stopEvent: ({ event }) => !!(event.target as HTMLElement | null)?.closest?.('.wb, .cd-top') }),
});

export const newDrawBoard = () => ({ type: 'drawBoard', attrs: { id: 'b' + newId(), prompt: '' } });

// Who draws together and how the board shows are set in its settings, not above the board.
function DrawBoardPanel({ node, space, update }: ElementProps) {
  const sets = useGroupSets(space);
  const hasWay = useTaskHasWay();
  const scope = (node.attrs.scope ?? 'class') as 'class' | 'group' | 'solo';
  return (
    <>
      {/* In a lesson taught live this is the task's own choice, under Teach live. */}
      {!hasWay && <section className="el-sec" aria-label="Who draws together">
        <h4 className="el-sec-title">Who draws together</h4>
        <PSeg label="One board for" value={scope} options={[['class', 'The class'], ['group', 'Each group'], ['solo', 'Each learner']] as const} set={(v) => update({ scope: v })} />
        {scope !== 'class' && (
          <label className="el-field">
            <span className="el-label">Groups</span>
            <NSelect value={node.attrs.groupSet ?? ''} onChange={(e) => update({ groupSet: e.target.value })}>
              <option value="">{sets.length ? 'The first group set' : 'No groups yet'}</option>
              {sets.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </NSelect>
          </label>
        )}
        <PHint>{scope === 'class' ? 'Draw, type or add pictures now. In the lesson you choose who draws, or lock the board.' : (scope === 'group' ? 'Each group gets its own board' : 'Each learner gets their own board') + '; they can draw unless you lock the board.'}</PHint>
      </section>}
      <section className="el-sec" aria-label="How it shows">
        <h4 className="el-sec-title">How it shows</h4>
        <label className="el-field">
          <span className="el-label">Shows</span>
          <NSelect value={node.attrs.display ?? 'expand'} onChange={(e) => update({ display: e.target.value })}>
            <option value="inline">In the task</option>
            <option value="expand">In the task, with a full-screen button</option>
            <option value="full">Full screen</option>
          </NSelect>
        </label>
      </section>
    </>
  );
}

registerElement('drawBoard', { name: 'Drawing board', Panel: DrawBoardPanel });
