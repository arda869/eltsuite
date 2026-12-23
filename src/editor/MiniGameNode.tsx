import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { MiniOptions, MiniWords, miniNeeds } from '../minigames/MiniFields';
import { miniOf, MiniTask } from '../minigames/MiniTask';
import { miniLabels, miniName, newMini, type MiniGame, type MiniKind } from '../minigames/model';
import { PField, PSection } from './ElementPanel';
import { BAR_EDITORS, registerElement, type ElementProps } from './elementKinds';
import { withRest } from './AtRest';

// A minigame in a task. Away from it and chosen, it shows the game as learners first see it; its words and how it
// is played are in its settings on the right (src/minigames/MiniFields.tsx, the same as in a minigame's own file).

function Setup({ node, update }: Pick<ElementProps, 'node' | 'update'>) {
  const game = miniOf(node.attrs), change = (mini: MiniGame) => update({ mini });
  const [word, clue] = miniLabels(game.game), needs = miniNeeds(game);
  return <>
    <PSection title={`${word}s and ${clue.toLowerCase()}s`}>
      {needs && <p className="hint">{needs}</p>}
      <MiniWords game={game.items.length ? game : { ...game, items: newMini().items }} onChange={change} />
    </PSection>
    <PSection title="Game">
      <MiniOptions game={game} onChange={change} first={<PField label="Title" value={game.title} placeholder={miniName(game.game)} set={(title) => change({ ...game, title })} />} />
    </PSection>
  </>;
}

function MiniGameView({ node, editor, updateAttributes, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={'block-node mini-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      {BAR_EDITORS.has(editor) ? <MiniTask attrs={node.attrs} value={null} still /> : <Setup node={node} update={updateAttributes} />}
    </NodeViewWrapper>
  );
}

export const MiniGameNode = Node.create({
  name: 'miniGame',
  group: 'block',
  atom: true,
  draggable: true,
  // board: the class leaderboard, while learners play on their own (MiniTeach.tsx).
  addAttributes: () => ({ id: { default: null }, mini: { default: null }, board: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-mini-game]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-mini-game': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(MiniGameView, 'Minigame', { ownPanel: true })),
});

export const newMiniGame = (game: MiniKind = 'bridge') => ({ type: 'miniGame', attrs: { id: 'm' + newId(), mini: newMini(game), board: false } });

registerElement('miniGame', {
  // Which game it is stands in its settings, with the pictures.
  ownStart: true,
  name: (n) => miniName((n.attrs.mini as MiniGame | null)?.game ?? 'bridge'),
  Panel: Setup,
  empty: (n) => !!miniNeeds(miniOf(n.attrs)),
});
