import type { Editor } from '@tiptap/core';
import type { MenuItem } from '../../components/ContextMenu';
import { INK_COLORS, MARK_COLORS, inkColor } from '../colours';
import { SHAPES, THICK, changeItem, chosenItem, deleteItem } from '../PdfNodes';
import { Swatches } from '../Swatches';
import { Panel, Seg, type IconName } from './ui';

// A highlight, a pen line or a shape that is already on the page: it can be changed as easily as it was made.
type Item = NonNullable<ReturnType<typeof chosenItem>>;
export const itemName = ({ node }: Item): [string, IconName] => (node.type.name === 'pdfMark' ? ['Highlight', 'mark'] : node.type.name === 'pdfInk' ? ['Drawing', 'draw'] : [SHAPES.find((s) => s.k === node.attrs.kind)?.label ?? 'Shape', 'shape']);
const strong = MARK_COLORS.map((c) => ({ ...c, c: c.bg.replace(/[\d.]+\)$/, '.85)') }));
export function ItemPanel({ editor, item, onClose }: { editor: Editor; item: Item; onClose: () => void }) {
  const [title, icon] = itemName(item), a = item.node.attrs as { color: string; t?: number }, mark = item.node.type.name === 'pdfMark';
  // Somebody's own colour, or one from before, is offered too: nothing changes until another is pressed.
  const own = !mark && !INK_COLORS.some((c) => c.k === (a.color || 'ink')) ? [{ k: a.color, c: inkColor(a.color), label: 'Its own colour' }] : [];
  return (
    <Panel icon={icon} title={title} onClose={onClose}>
      <h3>Colour</h3>
      <Swatches label="Colour" ink={!mark} of={mark ? strong : [...own, ...INK_COLORS]} on={a.color || (mark ? 'yellow' : 'ink')} set={(color) => changeItem(editor, { color })} />
      {item.node.type.name === 'pdfInk' && <><h3>Thickness</h3><Seg label="Thickness" value={String(a.t || 1)} set={(t) => changeItem(editor, { t: +t })} options={THICK.map((t) => ({ ...t }))} /></>}
      <button type="button" className="btn link small pte-del" onMouseDown={(e) => e.preventDefault()} onClick={() => deleteItem(editor)}>{mark ? 'Delete the highlight' : `Delete the ${title.toLowerCase().replace('learner ', 'Learner ')}`}</button>
    </Panel>
  );
}
/** The same on its right-click menu. */
export function itemRows(editor: Editor): MenuItem[] {
  const item = chosenItem(editor);
  if (!item) return [];
  const mark = item.node.type.name === 'pdfMark', a = item.node.attrs as { color: string };
  return [
    ...(mark ? strong : INK_COLORS).map((c): MenuItem => ({ label: c.label, checked: (a.color || (mark ? 'yellow' : 'ink')) === c.k, drawn: <i className="pdf-sw menu" style={{ background: c.c }} aria-hidden="true" />, onClick: () => changeItem(editor, { color: c.k }) })),
    'sep',
    { label: 'Delete', icon: 'trash', danger: true, onClick: () => deleteItem(editor) },
  ];
}
