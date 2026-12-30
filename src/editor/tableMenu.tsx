import type { Editor } from '@tiptap/core';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import { TABLE_STYLES } from '../lib/tableModel';
import { openElementSettings } from './elementKinds';
import { leaveSelection } from './fromWords';
import { CommandIcon } from '../components/CommandIcons';
import { openMenuAt, openNext, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { TablePicker } from './TablePicker';
import { addLines, canMerge, canMoveTable, canSort, canSplitTable, choose, deleteLines, duplicateLine, evenColumns, evenRows, headingOn, insertTable, merge, moveLine, moveTable, movedWith, setCells, setFit, setLook, setTable, sortRows, splitInto, splitTable, tableHere, toggleHeading } from './tableOps';

// The Table menu in Collab and the table rows of the right-click menu, in lessons and Collab: one list.

/** “Insert table”, with the size picker beside it. Where a menu can only be a list (a phone, Search the menus), sizes to choose from. */
export const insertTableItem = (editor: Editor, label: string, disabled = false): DocumentMenuItem => {
  const make = (rows: number, cols: number) => { leaveSelection(editor); insertTable(editor, rows, cols); };
  return { label, icon: 'table', disabled, items: [2, 3, 4, 5].map((cols) => ({ label: `${cols} columns × 3 rows`, icon: 'table', run: () => make(3, cols) })), panel: (close) => <TablePicker onPick={(r, c) => { close(); make(r, c); }} /> };
};

/** The same rows as a sheet, from a button: on a phone nothing is right-clicked. */
export const openTableRows = (editor: Editor, el: HTMLElement) => openMenuAt(el, asRows(tableItems(editor).filter((x) => x === 'sep' || x.label !== 'Table settings')));
const asRows = (items: DocumentMenuItem[]): MenuItem[] => items.map((x): MenuItem => {
  if (x === 'sep') return x;
  const drawn = x.icon === 'duplicate' ? <UiIcon name="copyall" size={16} /> : <CommandIcon label={x.label} icon={x.icon ?? 'table'} />;
  return 'items' in x ? { label: x.label, drawn, disabled: x.disabled, next: true, onClick: () => openNext(asRows(x.items)) } : { label: x.label, drawn, checked: x.checked, danger: x.danger, disabled: x.disabled, onClick: x.run };
});

export function tableItems(editor: Editor, can = true): DocumentMenuItem[] {
  const t = tableHere(editor.state), off = !can || !t, a = t?.node.attrs ?? {}, heading = !!t && headingOn(t.node);
  const move = (kind: 'row' | 'column', by: 1 | -1) => {
    if (!t) return { disabled: true, run: () => {} };
    const i = kind === 'row' ? t.rect.top : t.rect.left, end = kind === 'row' ? t.node.childCount : t.node.firstChild!.content.content.reduce((n, c) => n + (c.attrs.colspan as number), 0), [from, to] = movedWith(t.node, kind, i);
    const next = by < 0 ? (from > 0 ? movedWith(t.node, kind, from - 1)[0] : -1) : to < end ? movedWith(t.node, kind, to)[1] : -1;
    return { disabled: off || next < 0, run: () => { moveLine(editor, t.pos, kind, i, next); } };
  };
  // Several rows or columns with a chosen cell in them: all of them go.
  const several = (kind: 'row' | 'column') => !!t && (kind === 'row' ? t.rect.bottom - t.rect.top : t.rect.right - t.rect.left) > 1;
  const fit = (a.fit as string | null) ?? 'content';
  return [
    { label: 'Insert row above', icon: 'rowAdd', disabled: off, run: () => { addLines(editor, 'row', false); } },
    { label: 'Insert row below', icon: 'rowAdd', disabled: off, run: () => { addLines(editor, 'row', true); } },
    { label: 'Insert column left', icon: 'colAdd', disabled: off, run: () => { addLines(editor, 'column', false); } },
    { label: 'Insert column right', icon: 'colAdd', disabled: off, run: () => { addLines(editor, 'column', true); } },
    'sep',
    { label: several('row') ? 'Delete rows' : 'Delete row', icon: 'rowDelete', disabled: off, run: () => { deleteLines(editor, 'row'); } },
    { label: several('column') ? 'Delete columns' : 'Delete column', icon: 'rowDelete', disabled: off, run: () => { deleteLines(editor, 'column'); } },
    { label: 'Delete table', icon: 'trash', danger: true, disabled: off, run: () => { deleteLines(editor, 'table'); } },
    'sep',
    { label: 'Merge cells', icon: 'merge', disabled: off || !canMerge(editor), run: () => { merge(editor); } },
    { label: 'Split cell', icon: 'merge', disabled: off, items: [{ label: 'Into 2 columns', icon: 'colAdd', run: () => { splitInto(editor, 2, 1); } }, { label: 'Into 2 rows', icon: 'rowAdd', run: () => { splitInto(editor, 1, 2); } }], panel: (close) => <TablePicker what="split" action="Split" onPick={(r, c) => { close(); splitInto(editor, c, r); }} /> },
    { label: 'Split table', icon: 'table', disabled: off || !canSplitTable(t!), run: () => { splitTable(editor); } },
    'sep',
    { label: 'Select', icon: 'selectAll', disabled: off, items: (['cell', 'row', 'column', 'table'] as const).map((p) => ({ label: `Select the ${p}`, icon: 'selectAll', run: () => { choose(editor, p); } })) },
    { label: 'Move or copy', icon: 'duplicate', disabled: off, items: [
      { label: 'Move the row up', icon: 'moveUp', ...move('row', -1) }, { label: 'Move the row down', icon: 'moveDown', ...move('row', 1) },
      { label: 'Move the column left', icon: 'indentLess', ...move('column', -1) }, { label: 'Move the column right', icon: 'indentMore', ...move('column', 1) },
      'sep',
      { label: 'Duplicate the row', icon: 'duplicate', run: () => { if (t) duplicateLine(editor, t.pos, 'row', t.rect.top); } },
      { label: 'Duplicate the column', icon: 'duplicate', run: () => { if (t) duplicateLine(editor, t.pos, 'column', t.rect.left); } },
      'sep',
      { label: 'Move the table up', icon: 'moveUp', disabled: !t || !canMoveTable(editor, t.pos, -1), run: () => { if (t) moveTable(editor, t.pos, -1); } },
      { label: 'Move the table down', icon: 'moveDown', disabled: !t || !canMoveTable(editor, t.pos, 1), run: () => { if (t) moveTable(editor, t.pos, 1); } },
    ] },
    { label: 'Sort by this column', icon: 'numberedList', disabled: off || !canSort(t!), items: [
      { label: 'A to Z, or smallest first', icon: 'numberedList', run: () => { sortRows(editor); } },
      { label: 'Z to A, or largest first', icon: 'numberedList', run: () => { sortRows(editor, true); } },
    ] },
    { label: 'Table size', icon: 'table', disabled: off, items: [
      { label: 'Fit the page width', checked: fit === 'page', run: () => { setFit(editor, 'page'); } },
      { label: 'Fit the content', checked: fit === 'content', run: () => { setFit(editor, 'content'); } },
      { label: 'Fixed width', checked: fit === 'fixed', run: () => { setFit(editor, 'fixed'); } },
      'sep',
      { label: 'Even out columns', icon: 'colAdd', run: () => { evenColumns(editor); } },
      { label: 'Even out rows', icon: 'rowAdd', run: () => { evenRows(editor); } },
      'sep',
      ...([['left', 'Table on the left'], ['center', 'Table in the centre'], ['right', 'Table on the right']] as const).map(([v, label]) => ({ label, checked: ((a.tableAlign as string) ?? 'left') === v, disabled: fit === 'page', run: () => { setTable(editor, { tableAlign: v === 'left' ? null : v }); } })),
    ] },
    { label: 'Table style', icon: 'styles', disabled: off, items: TABLE_STYLES.map((s) => ({ label: s.label, checked: ((a.look as string) ?? 'simple') === s.key, run: () => { setLook(editor, s.key); } })) },
    { label: 'Align in the cell', icon: 'alignLeft', disabled: off, items: [
      { label: 'Left', icon: 'alignLeft', run: () => { setCells(editor, { align: 'left' }); } }, { label: 'Centre', icon: 'alignCentre', run: () => { setCells(editor, { align: 'center' }); } }, { label: 'Right', icon: 'alignRight', run: () => { setCells(editor, { align: 'right' }); } },
      'sep',
      ...([['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] as const).map(([v, label]) => ({ label, icon: 'table', run: () => { setCells(editor, { valign: v }); } })),
    ] },
    'sep',
    { label: 'Heading row', checked: heading, disabled: off, keys: ['header row', 'table headings'], run: () => { toggleHeading(editor); } },
    { label: 'Repeat heading rows on each page', checked: heading && a.repeatHeader !== false, disabled: off || !heading, keys: ['repeat header', 'repeat row', 'heading rows'], run: () => { setTable(editor, { repeatHeader: a.repeatHeader === false }); } },
    { label: 'Table settings', icon: 'table', disabled: off, keys: ['borders', 'shading', 'cell colour', 'column width'], run: () => { if (t) openElementSettings(editor as never, t.pos); } },
  ];
}
