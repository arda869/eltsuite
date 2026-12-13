// A game inside a lesson task, from before the Game element was retired. There is no way to add one now.
// Lessons that have one keep its questions (the block's own content), shown and edited as ordinary
// questions in the task, on screen and on paper.
import { Node, mergeAttributes } from '@tiptap/core';

export const GameBlock = Node.create({
  name: 'gameBlock',
  group: 'block',
  content: 'block*',
  draggable: true,
  addAttributes: () => ({ id: { default: '' }, title: { default: 'Game' }, sizes: { default: [] }, settings: { default: [] }, source: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-game-block]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-game-block': '', class: 'game-as-list' }), 0],
});
