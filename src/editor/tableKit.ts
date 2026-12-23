import type { Editor } from '@tiptap/core';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { CellSelection, TableMap } from '@tiptap/pm/tables';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { cellCss, cssText, inkOn, resolveTable, SIDES, tableClass, tableCss, tone } from '../lib/tableModel';
import { textColor } from '../lib/textColours';
import { tabCell } from './tableOps';
import './table.css';

// Tables in every editor: lessons, Collab documents, cards. What a setting means is in
// src/lib/tableModel.ts; what the buttons do is in tableOps.ts.

type Spec = Record<string, { default: unknown; parseHTML: (el: HTMLElement) => unknown; renderHTML: (a: any) => Record<string, string> }>;
const flag = (name: string, attr: string) => ({ default: null, parseHTML: (el: HTMLElement) => (el.hasAttribute(attr) ? true : null), renderHTML: (a: any) => (a[name] ? { [attr]: '' } : {}) as Record<string, string> });
const word = (name: string, attr: string) => ({ default: null, parseHTML: (el: HTMLElement) => el.getAttribute(attr) || null, renderHTML: (a: any) => (a[name] ? { [attr]: String(a[name]) } : {}) as Record<string, string> });
const amount = (name: string, attr: string) => ({ default: null, parseHTML: (el: HTMLElement) => (el.hasAttribute(attr) && Number.isFinite(Number(el.getAttribute(attr))) ? Number(el.getAttribute(attr)) : null), renderHTML: (a: any) => (a[name] === null || a[name] === undefined ? {} : { [attr]: String(a[name]) }) as Record<string, string> });

export const TABLE_ATTRS: Spec = {
  striped: { default: false, parseHTML: (el) => el.hasAttribute('data-striped'), renderHTML: (a) => (a.striped ? { 'data-striped': '' } : {}) as Record<string, string> },
  lines: { default: 'all', parseHTML: (el) => el.getAttribute('data-lines') || 'all', renderHTML: (a) => ({ 'data-lines': a.lines, class: 'lines-' + a.lines }) },
  // Repeat heading rows: the heading rows again at the top of each page the table reaches.
  repeatHeader: { default: true, parseHTML: (el) => el.getAttribute('data-repeat-header') !== 'false', renderHTML: (a) => (a.repeatHeader === false ? { 'data-repeat-header': 'false' } : {}) as Record<string, string> },
  fit: word('fit', 'data-fit'),
  look: word('look', 'data-look'),
  bandCols: flag('bandCols', 'data-band-cols'),
  firstCol: flag('firstCol', 'data-first-col'),
  lastCol: flag('lastCol', 'data-last-col'),
  tableAlign: word('tableAlign', 'data-table-align'),
  padY: amount('padY', 'data-pad-y'),
  padX: amount('padX', 'data-pad-x'),
};
export const CELL_ATTRS: Spec = {
  bg: { default: '', parseHTML: (el) => el.getAttribute('data-bg') || '', renderHTML: (a) => (a.bg ? { 'data-bg': a.bg, style: `background-color: ${tone(a.bg)}${inkOn(a.bg) ? `; color: ${inkOn(a.bg)}` : ''}` } : {}) as Record<string, string> },
  align: { default: '', parseHTML: (el) => el.getAttribute('data-align') || '', renderHTML: (a) => (a.align ? { 'data-align': a.align, style: `text-align: ${a.align}` } : {}) as Record<string, string> },
  valign: { default: null, parseHTML: (el) => el.getAttribute('data-valign') || null, renderHTML: (a) => (a.valign ? { 'data-valign': a.valign, style: `vertical-align: ${a.valign}` } : {}) as Record<string, string> },
  ink: { default: null, parseHTML: (el) => el.getAttribute('data-ink') || null, renderHTML: (a) => (a.ink ? { 'data-ink': a.ink, style: `color: ${textColor(a.ink) ?? tone(a.ink)}` } : {}) as Record<string, string> },
  ...Object.fromEntries(SIDES.map((s) => [s, word(s, `data-${s}`)])),
};
const ROW_ATTRS: Spec = {
  height: { ...amount('height', 'data-height'), renderHTML: (a) => (a.height ? { 'data-height': String(a.height), style: `height: ${a.height}px` } : {}) as Record<string, string> },
};

// The table on the page. Its width, place and column widths change in place, so nothing is drawn again.
class TableNode {
  dom: HTMLTableElement;
  contentDOM: HTMLElement;
  private group: HTMLElement;
  private own: string[] = [];
  private css: string[] = [];
  constructor(node: PMNode) {
    this.dom = document.createElement('table');
    this.group = this.dom.appendChild(document.createElement('colgroup'));
    this.contentDOM = this.dom.appendChild(document.createElement('tbody'));
    this.draw(node);
  }
  private draw(node: PMNode) {
    const t = resolveTable(node as never), classes: string[] = tableClass(t).split(' ').filter(Boolean);
    for (const [k, spec] of Object.entries(TABLE_ATTRS)) {
      const out = spec.renderHTML(node.attrs);
      if (out.class) classes.push(out.class);
      for (const [name, v] of Object.entries(out)) if (name !== 'class') { if (this.dom.getAttribute(name) !== v) this.dom.setAttribute(name, v); }
      if (!Object.keys(out).length) this.dom.removeAttribute(NAMES[k]);
    }
    for (const c of this.own) if (!classes.includes(c)) this.dom.classList.remove(c);
    this.dom.classList.add(...classes);
    this.own = classes;
    const css = tableCss(t);
    for (const k of this.css) if (!(k in css)) this.dom.style.removeProperty(k);
    for (const [k, v] of Object.entries(css)) this.dom.style.setProperty(k, v);
    this.css = Object.keys(css);
    // Templates from before a table's width could be chosen say how wide some columns are: a hint, as it always was.
    const cols = t.cols?.map((w) => `${w}%`) ?? (t.fit === null && t.colPx.some((w) => w) ? t.colPx.map((w) => (w ? `${w}px` : '')) : []);
    while (this.group.children.length > cols.length) this.group.lastChild!.remove();
    cols.forEach((w, i) => { const c = (this.group.children[i] ?? this.group.appendChild(document.createElement('col'))) as HTMLElement; if (c.style.width !== w) c.style.width = w; });
  }
  update(node: PMNode) {
    if (node.type.name !== 'table') return false;
    this.draw(node);
    return true;
  }
  ignoreMutation(m: MutationRecord | { type: 'selection'; target: Node }) {
    return m.type !== 'selection' && (!this.contentDOM.contains(m.target) || (m.type === 'attributes' && m.target === this.contentDOM));
  }
}
const NAMES: Record<string, string> = { striped: 'data-striped', lines: 'data-lines', repeatHeader: 'data-repeat-header', fit: 'data-fit', look: 'data-look', bandCols: 'data-band-cols', firstCol: 'data-first-col', lastCol: 'data-last-col', tableAlign: 'data-table-align', padY: 'data-pad-y', padX: 'data-pad-x' };

// A table's style is drawn cell by cell: each cell's colours and lines come from its place in the table.
// They are decorations, never part of the shared text. Tables that didn't change are not worked out again.
const inTable = new WeakMap<PMNode, { off: number; css: string }[]>();
const inBlock = new WeakMap<PMNode, { off: number; node: PMNode }[]>();
function cellsOf(table: PMNode) {
  let out = inTable.get(table);
  if (out) return out;
  out = [];
  const t = resolveTable(table as never);
  if (t.set) {
    const css = new Map(t.rows.flatMap((r) => r.cells.map((c) => [c.source as unknown as PMNode, c] as const)));
    // One node can stand in two places (a copied row), so its look is read in order, not by the node alone.
    const flat = t.rows.flatMap((r) => r.cells);
    let i = 0;
    table.forEach((row, rowOff) => row.forEach((cell, off) => { const c = flat[i++] ?? css.get(cell); if (c) out!.push({ off: rowOff + 1 + off + 1, css: cssText(cellCss(c)) }); }));
  }
  inTable.set(table, out);
  return out;
}
function tablesIn(block: PMNode) {
  let out = inBlock.get(block);
  if (out) return out;
  out = [];
  if (block.type.name === 'table') out.push({ off: 0, node: block });
  block.descendants((n, pos) => { if (n.isTextblock) return false; if (n.type.name === 'table') out!.push({ off: pos + 1, node: n }); return true; });
  inBlock.set(block, out);
  return out;
}
const LOOK = new PluginKey<DecorationSet>('tableLook');
function looks(doc: PMNode): DecorationSet {
  const list: Decoration[] = [];
  doc.forEach((block, at) => {
    if (block.isTextblock) return;
    for (const t of tablesIn(block)) for (const c of cellsOf(t.node)) {
      const from = at + t.off + c.off, cell = doc.nodeAt(from);
      if (cell) list.push(Decoration.node(from, from + cell.nodeSize, { style: c.css }));
    }
  });
  return list.length ? DecorationSet.create(doc, list) : DecorationSet.empty;
}

// In a shared document, someone else's change (or the text drawn again) comes in as a new text, and the chosen
// cells would be let go. They are chosen again: the same places in the same table.
const tablesOf = (doc: PMNode) => { const out: { pos: number; node: PMNode }[] = []; doc.descendants((n, pos) => { if (n.type.name === 'table') out.push({ pos, node: n }); return !n.isTextblock; }); return out; };
function keepCells(trs: readonly Transaction[], was: EditorState, now: EditorState) {
  const sel = was.selection;
  if (!(sel instanceof CellSelection) || now.selection instanceof CellSelection || !trs.some((t) => t.getMeta('y-sync$'))) return null;
  const at = sel.$anchorCell.start(-1) - 1, before = tablesOf(was.doc), i = before.findIndex((t) => t.pos === at), after = tablesOf(now.doc)[i];
  if (!after || i < 0) return null;
  const a = TableMap.get(before[i].node), b = TableMap.get(after.node);
  if (a.width !== b.width || a.height !== b.height) return null;
  const place = (p: number) => after.pos + 1 + b.map[a.map.indexOf(p - at - 1)];
  return now.tr.setSelection(CellSelection.create(now.doc, place(sel.$anchorCell.pos), place(sel.$headCell.pos)) as never);
}

/** The table, its rows and its cells, for an editor's list of extensions. */
export const TABLE_NODES = [
  Table.extend({
    addAttributes() { return { ...this.parent?.(), ...TABLE_ATTRS }; },
    addNodeView() { return ({ node }: { node: PMNode }) => new TableNode(node) as never; },
    addKeyboardShortcuts() {
      return { ...this.parent?.(), Tab: () => tabCell(this.editor as Editor) };
    },
    addProseMirrorPlugins() {
      return [
        ...(this.parent?.() ?? []),
        new Plugin<DecorationSet>({
          key: LOOK,
          state: { init: (_c, s) => looks(s.doc), apply: (tr, was) => (tr.docChanged ? looks(tr.doc) : was) },
          props: { decorations(s) { return LOOK.getState(s); } },
          appendTransaction: keepCells,
        }),
      ];
    },
  }).configure({ resizable: false }),
  TableRow.extend({ addAttributes() { return { ...this.parent?.(), ...ROW_ATTRS }; } }),
  TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...CELL_ATTRS }; } }),
  TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...CELL_ATTRS }; } }),
];
