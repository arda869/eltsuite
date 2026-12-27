import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { MiniOptions, MiniWords } from '../minigames/MiniFields';
import { miniNeeds } from '../minigames/needs';
import { MiniLink } from '../minigames/MiniLink';
import { MiniSoundFields } from '../minigames/MiniSoundFields';
import { miniOf, MiniTask } from '../minigames/MiniTask';
import { miniName, miniSection, newMini, type MiniGame, type MiniKind } from '../minigames/model';
import { GamePicture } from '../components/GameCard';
import { OfflineGame } from '../offline/OfflineGame';
import { PField, PSection } from './ElementPanel';
import { useEditorClass } from './context';
import { BAR_EDITORS, registerElement, type ElementProps } from './elementKinds';
import { withRest } from './AtRest';

// A minigame in a task. Away from it and chosen, it shows the game as learners first see it; its words and how it
// is played are in its settings on the right (src/minigames/MiniFields.tsx, the same as in a minigame's own file).

function Setup({ node, update }: Pick<ElementProps, 'node' | 'update'>) {
  const { classId, games, taskTitle } = useEditorClass(), game = miniOf(node.attrs), change = (mini: MiniGame) => update({ mini });
  const needs = miniNeeds(game);
  return <>
    <PSection title={miniSection(game.game)}>
      <MiniWords game={game.items.length ? game : { ...game, items: newMini().items }} onChange={change} space={classId} />
      <MiniSoundFields game={game} onChange={change} space={classId} />
      {/* Under the boxes: it comes and goes while somebody types, and would move them. */}
      {needs && <p className="hint">{needs}</p>}
    </PSection>
    <PSection title="Game">
      <MiniOptions game={game} onChange={change} first={<PField label="Title" value={game.title} placeholder={miniName(game.game)} set={(title) => change({ ...game, title })} />} />
    </PSection>
    {games && node.attrs.id && <PSection title="Link to play"><MiniLink place={games.place(node.attrs.id)} uid={games.uid} title={game.title} game={game.game} needs={needs} before={games.save} /></PSection>}
    <PSection title="Offline game"><OfflineGame game={() => ({ title: game.title || taskTitle || '', space: classId, mini: game })} /></PSection>
  </>;
}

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
