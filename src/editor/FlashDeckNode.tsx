import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { DeckPlayer, DeckSetup } from '../flash/DeckPlayer';
import { NEW_USE, inlineKind, inlineLabel, type Deck, type DeckUse } from '../flash/deck';
import { BAR_EDITORS, registerElement, type ElementProps } from './elementKinds';
import { withRest } from './AtRest';

// The set, the ways learners use the cards and who works together. Without a set yet it is in the element
// itself, to start it; with one it is in the edit window, and the element shows what learners get.
function Setup({ node, update }: Pick<ElementProps, 'node' | 'update'>) {
  const use = (node.attrs.use ?? null) as DeckUse | null;
  return <>
    {use?.race && <p className="hint deck-race-note">In Teach live, open Tools, then Flashcards race. Teams see the race on the classroom screen and answer on their phones.</p>}
    <DeckSetup deck={(node.attrs.deck ?? null) as Deck | null} use={use} onDeck={(d) => update({ deck: d, ...(node.attrs.use ? {} : { use: NEW_USE }) })} onUse={(u) => update({ use: u })} />
  </>;
}

// A flashcard set brought into a task. The teacher chooses the set, how learners use the cards
// and who works together; learners get the player (see TaskRenderer).
function FlashDeckView({ node, editor, getPos, updateAttributes, selected }: NodeViewProps) {
  const deck = (node.attrs.deck ?? null) as Deck | null;
  // Bringing the set in moves its setup to the edit window, so the element is chosen and the window opens.
  const start = (attrs: Record<string, unknown>) => {
    updateAttributes(attrs);
    const at = typeof getPos === 'function' ? getPos() : undefined;
    if (attrs.deck && typeof at === 'number') editor.commands.setNodeSelection(at);
  };
  return (
    <NodeViewWrapper className={'block-node deck-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      {deck && BAR_EDITORS.has(editor)
        ? <DeckPlayer deck={deck} use={(node.attrs.use ?? null) as DeckUse | null} deckKey={'n_' + (node.attrs.id ?? 'preview')} preview />
        : <Setup node={node} update={start} />}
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
  addNodeView: () => ReactNodeViewRenderer(withRest(FlashDeckView, 'Flashcards', { /* With a set, the pane has its settings only: the cards are on the page already. */ panelHas: (n) => !!n.attrs.deck })),
});

// A new element: the plain one (every way the teacher picks), or one of the kinds in the Flashcards
// group of Add to the task, which starts with its own way (deck.ts, INLINE).
export const newFlashDeck = (key = 'flashdeck') => ({ type: 'flashDeck', attrs: { id: 'd' + newId(), deck: null, use: inlineKind(key)?.use ?? NEW_USE } });

registerElement('flashDeck', {
  // Its ways are chosen with the set.
  ownStart: true,
  name: (n) => inlineLabel((n.attrs.use ?? null) as DeckUse | null),
  hasPanel: (n) => !!n.attrs.deck,
  Panel: Setup,
});
