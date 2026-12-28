import { useEffect, useState } from 'react';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel } from './ElementPanel';
import './TablePanel';
import { listLabel, parseListStart } from '../lib/listLabel';

// Numbered lists: their tools are in their tab beside the page, like every other element's. Tables: TablePanel.tsx.

// "Start at" for a numbered list: type 4, d, D, iv or IV.
function ListStart({ editor, node, update }: ElementProps) {
  const type = (node.attrs.listType as string) ?? '1';
  const cur = listLabel((node.attrs.start as number) ?? 1, type);
  const [v, setV] = useState(cur);
  useEffect(() => setV(cur), [cur]);
  const apply = () => {
    const p = parseListStart(v, type);
    if (!p) return setV(cur);
    update(p);
  };
  return (
    <label className="el-field">
      <span className="el-label">First number</span>
      <input
        aria-label="Start numbering at"
        value={v}
        placeholder="1"
        onChange={(e) => setV(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
            editor.commands.focus();
          }
        }}
      />
      <span className="el-hint">Type a number or a letter: 4, d, D, iv or IV.</span>
    </label>
  );
}

registerElement('orderedList', {
  name: 'Numbered list',
  within: true,
  choices: ({ node, update }) => [
    {
      type: 'seg',
      label: 'Numbering',
      value: (node.attrs.listType as string) ?? '1',
      options: [
        { value: '1', label: '1', tip: '1, 2, 3' },
        { value: 'a', label: 'a', tip: 'a, b, c' },
        { value: 'A', label: 'A', tip: 'A, B, C' },
        { value: 'i', label: 'i', tip: 'i, ii, iii' },
        { value: 'I', label: 'I', tip: 'I, II, III' },
      ],
      set: (v) => update({ listType: v }),
    },
  ],
  Panel: (p) => <ElementPanel look={<ListStart {...p} />} />,
});
