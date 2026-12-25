import { justPasted } from './justPasted';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { updateKeep } from './keepSelected';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PField, PHint } from './ElementPanel';
import '../lib/extras.css';

// A substitution slot: the words that can go in one place of a sentence, stacked between two
// vertical lines, as teachers write them on the board.
//   I want to go to | Lisbon    | this summer.
//                   | Istanbul  |
//                   | Hong Kong |

export type SubstLines = 'both' | 'left' | 'right' | 'none';
export const SUBST_LINES: [SubstLines, string][] = [
  ['both', 'Both'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['none', 'None'],
];
export function SubstSlot({ options, lines = 'both', hint = false }: { options: string[]; lines?: SubstLines; /** While editing: say what goes here while it is empty. */ hint?: boolean }) {
  const list = options.filter((o) => o.trim());
  if (!list.length && !hint) return null;
  return (
    <span className={'subs subs-' + lines} role="group" aria-label={list.length ? `One of: ${list.join(', ')}` : 'Substitution slot'}>
      {list.length ? list.map((o, i) => <span key={i} className="subs-o">{o}</span>) : <span className="subs-o subs-empty">options</span>}
    </span>
  );
}

function SubstView(p: NodeViewProps) {
  const { node, selected } = p;
  const options: string[] = node.attrs.options ?? [];
  // The words are typed in place, one on each line, stacked as learners see them.
  const [fresh, setFresh] = useState(options.length === 0 && !justPasted());
  const [focused, setFocused] = useState(false);
  // Chosen, the slot keeps the look learners see; its words are typed in its settings (or here, while it is new).
  const editing = fresh || focused;
  const [text, setText] = useState(options.join('\n'));
  const joined = options.join('\n');
  useEffect(() => {
    if (!focused) setText(joined);
  }, [joined, focused]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const clicked = useRef(false);
  useEffect(() => {
    if (!editing) return;
    const t = window.setTimeout(() => {
      if ((fresh || clicked.current) && inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
      clicked.current = false;
    }, 20);
    return () => window.clearTimeout(t);
  }, [editing, fresh]);
  const set = (v: string) => {
    setText(v);
    updateKeep(p, { options: v.split('\n').map((s) => s.trim()).filter(Boolean) });
  };
  const rows = Math.max(2, text.split('\n').length);
  return (
    <NodeViewWrapper as="span" className={'sub-node' + (selected ? ' is-selected' : '')}>
      {editing ? (
        <span className={'subs subs-' + (node.attrs.lines ?? 'both') + ' is-editing'} contentEditable={false}>
          <textarea
            ref={inputRef}
            className="subs-in"
            aria-label="The words that can go here, one on each line"
            rows={rows}
            value={text}
            placeholder={'Lisbon\nIstanbul\nHong Kong'}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); setFresh(false); }}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
          />
        </span>
      ) : (
        <span contentEditable={false} onMouseDown={() => { clicked.current = true; }} title="Click to choose it">
          <SubstSlot options={options} lines={node.attrs.lines} hint />
        </span>
      )}
    </NodeViewWrapper>
  );
}

function SubstPanel({ node, update }: ElementProps) {
  return (
    <ElementPanel
      answer={
        <>
          <PField label="The words" area rows={4} value={((node.attrs.options ?? []) as string[]).join('\n')} placeholder={'Lisbon\nIstanbul\nHong Kong'} aria="The words that can go here, one on each line" set={(v) => update({ options: v.split('\n').map((x) => x.trim()).filter(Boolean) })} />
          <PHint>One on each line.</PHint>
        </>
      }
    />
  );
}

registerElement('subst', {
  name: 'Substitution slot',
  Panel: SubstPanel,
  choices: ({ node, update }) => [
    { type: 'seg', label: 'Lines', value: node.attrs.lines ?? 'both', options: SUBST_LINES.map(([k, l]) => ({ value: k, label: l === 'Both' ? 'Both lines' : l })), set: (v) => update({ lines: v }) },
  ],
});

export const Subst = Node.create({
  name: 'subst',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({
    lines: { default: 'both', parseHTML: (el: HTMLElement) => el.getAttribute('data-lines') || 'both', renderHTML: (a: { lines: string }) => ({ 'data-lines': a.lines }) },
    options: {
      default: [],
      parseHTML: (el: HTMLElement) => (el.getAttribute('data-options') ?? '').split('|').filter(Boolean),
      renderHTML: (a: { options: string[] }) => ({ 'data-options': (a.options ?? []).join('|') }),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-subst]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-subst': '' })],
  addNodeView: () => ReactNodeViewRenderer(SubstView),
});
