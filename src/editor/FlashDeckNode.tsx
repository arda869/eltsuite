import { useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { DeckPlayer, DeckSetup } from '../flash/DeckPlayer';
import { DEFAULT_USE, inlineKind, inlineLabel, type Deck, type DeckUse } from '../flash/deck';
import { elementAct, registerElement, useElementAct, viewState } from './elementKinds';
import { withRest } from './AtRest';

// A flashcard set brought into a task. The teacher chooses the set, how learners use the cards
// and who works together; learners get the player (see TaskRenderer).
function FlashDeckView({ node, updateAttributes, getPos, selected }: NodeViewProps) {
  const deck = (node.attrs.deck ?? null) as Deck | null;
  const use = (node.attrs.use ?? null) as DeckUse | null;
  const [preview, setPreview] = useState(false);
  useElementAct(getPos, { preview: () => setPreview((v) => !v) }, [preview]);
  return (
    <NodeViewWrapper className={'block-node deck-node' + (selected ? ' is-selected' : '')} contentEditable={false} data-el-preview={preview ? '1' : ''}>
      {preview && deck
        ? <DeckPlayer deck={deck} use={use} deckKey={'n_' + (node.attrs.id ?? 'preview')} preview />
        : <>
          {use?.race && <p className="hint deck-race-note">In Teach live, choose Activities, then Flashcards race. Teams see the race on the classroom screen and answer on their phones.</p>}
          <DeckSetup deck={deck} use={use} onDeck={(d) => updateAttributes({ deck: d, ...(node.attrs.use ? {} : { use: DEFAULT_USE }) })} onUse={(u) => updateAttributes({ use: u })} />
        </>}
    </NodeViewWrapper>
  );
}

export const FlashDeckNode = Node.create({
  name: 'flashDeck',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, deck: { default: null }, use: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-flash-deck]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-flash-deck': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(FlashDeckView, 'Flashcards')),
});

// A new element: the plain one (every way the teacher picks), or one of the kinds in the Flashcards
// group of Add to the task, which starts with its own way (deck.ts, INLINE).
export const newFlashDeck = (key = 'flashdeck') => ({ type: 'flashDeck', attrs: { id: 'd' + newId(), deck: null, use: inlineKind(key)?.use ?? DEFAULT_USE } });

registerElement('flashDeck', {
  // Its ways are chosen in the element itself.
  ownStart: true,
  name: (n) => inlineLabel((n.attrs.use ?? null) as DeckUse | null),
  choices: ({ editor, node, pos }) => (node.attrs.deck ? [{ type: 'button', label: 'As a learner', pressed: viewState(editor, pos, 'preview') === '1', run: () => elementAct(pos, 'preview') }] : []),
});
