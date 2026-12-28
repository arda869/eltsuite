import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { later } from '../components/later';
import { miniNeeds } from '../minigames/needs';
import { miniOf, MiniTask } from '../minigames/MiniTask';
import { miniName, newMini, type MiniGame, type MiniKind } from '../minigames/model';
import { GamePicture } from '../components/GameCard';
import { useEditorClass } from './context';
import { BAR_EDITORS, registerElement } from './elementKinds';
import { withRest } from './AtRest';

// A minigame in a task. Away from it and chosen, it shows the game as learners first see it; its words and how it
// is played are in its settings on the right (src/minigames/MiniFields.tsx, the same as in a minigame's own file).

const Setup = later(() => import('./MiniGameSetup').then((m) => m.Setup), true);

function MiniGameView({ node, editor, updateAttributes, selected }: NodeViewProps) {
  const { classId } = useEditorClass();
  return (
    <NodeViewWrapper className={'block-node mini-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      {/* In a message it is sent as it is: its words are changed in its own file. */}
      {classId.startsWith('chat:') ? <GamePicture game={miniOf(node.attrs)} /> : BAR_EDITORS.has(editor) ? <MiniTask attrs={node.attrs} space={classId} value={null} still /> : <Setup node={node} update={updateAttributes} />}
    </NodeViewWrapper>
  );
}

export const MiniGameNode = Node.create({
  name: 'miniGame',
  group: 'block',
  atom: true,
  draggable: true,
  // board: the class leaderboard, while learners play on their own. final: the final scores at the end (MiniTeach.tsx).
  addAttributes: () => ({ id: { default: null }, mini: { default: null }, board: { default: false }, final: { default: true } }),
  parseHTML: () => [{ tag: 'div[data-mini-game]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-mini-game': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(MiniGameView, 'Minigame', { ownPanel: true })),
});

/** A new game, or a copy of one from My Files (src/minigames/fromFile.ts). */
export const newMiniGame = (game: MiniKind = 'bridge', mini: MiniGame = newMini(game)) => ({ type: 'miniGame', attrs: { id: 'm' + newId(), mini, board: false } });

registerElement('miniGame', {
  // Which game it is stands in its settings, with the pictures.
  ownStart: true,
  name: (n) => miniName((n.attrs.mini as MiniGame | null)?.game ?? 'bridge'),
  Panel: Setup,
  empty: (n) => !!miniNeeds(miniOf(n.attrs)),
});
