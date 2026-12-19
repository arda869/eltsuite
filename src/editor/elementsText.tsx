import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PSeg } from './ElementPanel';
import { CELL_COLORS } from './tableStyle';
import { listLabel, parseListStart } from '../lib/listLabel';

// Tables and numbered lists: their tools are in the element bar above them, like every other element.

const cellAttr = (editor: Editor, name: 'bg' | 'align') => (editor.getAttributes('tableCell')[name] || editor.getAttributes('tableHeader')[name] || '') as string;

function TablePanel({ editor, node, update }: ElementProps) {
  const run = (f: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => f(editor.chain().focus()).run();
  const bg = cellAttr(editor, 'bg');
  return (
    <ElementPanel
      look={
        <>
          <div className="el-field">
            <span className="el-label">Rows</span>
            <span className="el-row">
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.addRowBefore())}>Add above</button>
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.addRowAfter())}>Add below</button>
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.deleteRow())}>Delete row</button>
            </span>
          </div>
          <div className="el-field">
            <span className="el-label">Columns</span>
            <span className="el-row">
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.addColumnBefore())}>Add left</button>
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.addColumnAfter())}>Add right</button>
              <button type="button" className="btn small-btn" onClick={() => run((c) => c.deleteColumn())}>Delete column</button>
            </span>
          </div>
          <span className="el-row">
            <button type="button" className="btn small-btn" disabled={!editor.can().mergeCells()} onClick={() => run((c) => c.mergeCells())}>Merge cells</button>
            <button type="button" className="btn small-btn" disabled={!editor.can().splitCell()} onClick={() => run((c) => c.splitCell())}>Split cell</button>
          </span>
          {!editor.can().mergeCells() && !editor.can().splitCell() && <p className="el-hint">Drag across cells to merge them.</p>}
          <PSeg label="Lines" value={(node.attrs.lines ?? 'all') as string} options={[['all', 'All'], ['rows', 'Between rows'], ['none', 'None']]} set={(v) => update({ lines: v })} />
          <div className="el-field">
            <span className="el-label">Cell colour</span>
            <span className="hl-swatches el-swatches" role="radiogroup" aria-label="Cell colour">
              {CELL_COLORS.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={bg === c.key} aria-label={c.label} data-tip={c.label} className={'hl-sw' + (bg === c.key ? ' on' : '')} style={{ background: c.bg }} onClick={() => run((x) => x.setCellAttribute('bg', c.key))} />
              ))}
              <button type="button" role="radio" aria-checked={!bg} className="hl-none" aria-label="No colour" data-tip="No colour" onClick={() => run((x) => x.setCellAttribute('bg', ''))}>
                ×
              </button>
            </span>
          </div>
          <PSeg label="Text in the cell" value={cellAttr(editor, 'align') === 'center' ? 'center' : 'left'} options={[['left', 'Left'], ['center', 'Centre']]} set={(v) => run((c) => c.setCellAttribute('align', v))} />
          <PCheck on={!!node.attrs.striped} set={(v) => update({ striped: v })}>Striped rows</PCheck>
        </>
      }
    />
  );
}

registerElement('table', {
  name: 'Table',
  within: true,
  choices: ({ editor }) => [
    { type: 'button', label: 'Add row', tip: 'Add a row below this one', run: () => void editor.chain().focus().addRowAfter().run() },
    { type: 'button', label: 'Add column', tip: 'Add a column to the right', run: () => void editor.chain().focus().addColumnAfter().run() },
    { type: 'button', label: 'Header row', tip: 'Make the first row a header, or plain', pressed: editor.isActive('tableHeader'), run: () => void editor.chain().focus().toggleHeaderRow().run() },
  ],
  Panel: TablePanel,
});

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
      <span className="el-label">Start at</span>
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
