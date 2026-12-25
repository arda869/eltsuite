import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Emoji } from '../emoji/Emoji';
import { EmojiPicker } from '../emoji/EmojiPicker';
import { oldIcon } from '../emoji/icons';
import { registerElement } from './elementKinds';
import { ElementPanel } from './ElementPanel';

// The icons teachers added before there were emoji (an `icon` in the text, by name). They stay as they were saved and
// are drawn as the emoji that took their place (src/emoji/icons.ts). New ones are real emoji in the words themselves.

/** One of them by name, also for the app's own reactions and signals. */
export function Icon({ name, size = '1.15em' }: { name: string; size?: string }) {
  const [emoji, label] = oldIcon(name) ?? [];
  return emoji ? <Emoji char={emoji} label={label} size={size} /> : null;
}

function IconView({ node, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className={'emo-node' + (selected ? ' is-selected' : '')}>
      <span contentEditable={false} className="emo-chip"><Icon name={node.attrs.name} /></span>
    </NodeViewWrapper>
  );
}
registerElement('icon', {
  name: 'Emoji',
  Panel: ({ editor, pos }) => <ElementPanel look={<EmojiPicker onPick={(emoji) => editor.chain().focus().insertContentAt({ from: pos, to: pos + 1 }, { type: 'text', text: emoji }).run()} />} />,
});

export const IconNode = Node.create({
  name: 'icon',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ name: { default: 'smile' }, tone: { default: 'ink' } }),
  parseHTML: () => [{ tag: 'span[data-icon]' }],
  // The emoji goes with it when it is copied into something else.
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-icon': '' }), oldIcon(node.attrs.name)?.[0] ?? ''],
  renderText: ({ node }) => oldIcon(node.attrs.name)?.[0] ?? '',
  addNodeView: () => ReactNodeViewRenderer(IconView),
});
