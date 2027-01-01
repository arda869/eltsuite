import { Extension, Node, mergeAttributes, type Editor } from '@tiptap/core';
import { NodeSelection, Plugin, Selection, TextSelection } from '@tiptap/pm/state';
import { INDENT_STEP, indentCss, indentsOf, type Indents } from './indents';

export const PageBreak = Node.create({
  name: 'docPageBreak', group: 'block', atom: true, selectable: true,
  parseHTML: () => [{ tag: 'div[data-doc-page-break]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-doc-page-break': '', class: 'doc-page-break', role: 'separator', 'aria-label': 'Page break' }), ['span', { contenteditable: 'false' }, 'Page break']],
});
export const DocumentSection = Node.create({
  name: 'docSection', group: 'block', content: 'block+', defining: true, isolating: true,
  addAttributes: () => ({ columns: { default: 1, parseHTML: (el) => Number(el.getAttribute('data-columns')) || 1 }, newPage: { default: true, parseHTML: (el) => el.hasAttribute('data-new-page') }, orientation: { default: null, parseHTML: (el) => el.getAttribute('data-orient') || null },
    // A header or footer of this section's own (running.ts); none means the same as the section before.
    headerId: { default: null, parseHTML: (el) => el.getAttribute('data-header-id') || null }, footerId: { default: null, parseHTML: (el) => el.getAttribute('data-footer-id') || null } }),
  parseHTML: () => [{ tag: 'section[data-doc-section]' }],
  renderHTML: ({ HTMLAttributes }) => {
    const columns = Math.min(3, Math.max(1, Number(HTMLAttributes.columns) || 1));
    // A section can turn its pages: printed and in Word they are landscape (or portrait); on screen a label says so.
    return ['section', { 'data-doc-section': '', 'data-columns': columns, ...(HTMLAttributes.newPage ? { 'data-new-page': '' } : {}), ...(HTMLAttributes.orientation ? { 'data-orient': HTMLAttributes.orientation } : {}), ...(HTMLAttributes.headerId ? { 'data-header-id': HTMLAttributes.headerId } : {}), ...(HTMLAttributes.footerId ? { 'data-footer-id': HTMLAttributes.footerId } : {}), class: 'doc-section', style: `column-count:${columns};column-gap:24px;column-span:all` }, 0];
  },
});

export { INDENT_STEP, indentCss, indentsOf, type Indents } from './indents';
// The tab stops: the ones set on the ruler, then every 1.27 cm.
export function nextStop(x: number, tabs: number[] = [], back = false) {
  const set = [...tabs].sort((p, q) => p - q);
  // As in a word processor, the 1.27 cm stops only count after the last stop you set.
  const last = set.length ? set[set.length - 1] : -1;
  if (back) {
    const prev = [...set].reverse().find((t) => t < x - 1) ?? 0;
    const grid = Math.max(0, Math.ceil(x / INDENT_STEP) - 1) * INDENT_STEP;
    return grid > last && grid < x ? Math.max(prev, grid) : prev;
  }
  const next = set.find((t) => t > x + 1);
  return next ?? (Math.floor(x / INDENT_STEP) + 1) * INDENT_STEP;
}
// Set the indents of every paragraph in the selection.
export function setIndents(editor: Editor, change: (i: Indents) => Partial<Indents>) {
  const { from, to } = editor.state.selection;
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return;
    const cur = indentsOf(node.attrs);
    const n = { ...cur, ...change(cur) };
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: 0, indentPx: Math.max(0, n.left), firstLine: n.first || null, indentRight: Math.max(0, n.right) || null });
  });
  if (!tr.docChanged) return false;
  editor.view.dispatch(tr);
  return true;
}

export function changeIndent(editor: Editor, direction: number): boolean {
  if (editor.isActive('listItem')) return (direction > 0 ? editor.chain().focus().sinkListItem('listItem') : editor.chain().focus().liftListItem('listItem')).run();
  if (editor.isActive('taskItem')) return (direction > 0 ? editor.chain().focus().sinkListItem('taskItem') : editor.chain().focus().liftListItem('taskItem')).run();
  // The left edge moves to the next tab stop (or back to the one before).
  const tabs = (editor.storage as { documentIndent?: { tabs?: number[] } }).documentIndent?.tabs ?? [];
  return setIndents(editor, (i) => ({ left: nextStop(i.left, tabs, direction < 0) }));
}

// In a header or footer the first tab centres what follows it and the second takes it to the right edge.
function layRunning(spans: HTMLElement[], left: number, width: number, scale: number) {
  for (const sp of spans) {
    const line = sp.closest('p') ?? sp.parentElement!, mine = spans.filter((x) => line.contains(x)), i = mine.indexOf(sp);
    const range = document.createRange();
    range.setStartAfter(sp);
    if (mine[i + 1]) range.setEndBefore(mine[i + 1]); else range.setEndAfter(line.lastChild!);
    const after = range.getBoundingClientRect().width / scale, x = (sp.getBoundingClientRect().left - left) / scale;
    sp.style.width = Math.max(0, i === 0 ? width / 2 - x - after / 2 : width - x - after - 1) + 'px';
  }
}

// A tab in the text: it reaches to the next tab stop, measured on the page (see TabStops.ts).
export const DocTab = Node.create({
  name: 'docTab', group: 'inline', inline: true, atom: true, selectable: false,
  parseHTML: () => [{ tag: 'span[data-doc-tab]' }],
  renderHTML: () => ['span', { 'data-doc-tab': '', class: 'doc-tab' }, '\t'],
  renderText: () => '\t',
  addNodeView: () => () => {
    const dom = document.createElement('span');
    dom.className = 'doc-tab';
    dom.setAttribute('data-doc-tab', '');
    dom.contentEditable = 'false';
    dom.textContent = '\u200b';
    return { dom, ignoreMutation: () => true };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin({ view: (view) => {
      let frame = 0;
      const tabsOf = () => (editor.storage as { documentIndent?: { tabs?: number[] } }).documentIndent?.tabs ?? [];
      const lay = () => {
        const spans = [...view.dom.querySelectorAll<HTMLElement>('span.doc-tab')];
        if (!spans.length) return;
        const box = view.dom.getBoundingClientRect();
        const scale = view.dom.offsetWidth ? box.width / view.dom.offsetWidth : 1;
        const origin = box.left + (parseFloat(getComputedStyle(view.dom).paddingLeft) || 0) * scale;
        for (const sp of spans) sp.style.width = '0px';
        if ((editor.storage as { documentIndent?: { running?: boolean } }).documentIndent?.running) return layRunning(spans, box.left, view.dom.offsetWidth, scale);
        // One at a time, in order: each tab moves what comes after it on its line.
        for (const sp of spans) {
          const x = (sp.getBoundingClientRect().left - origin) / scale;
          sp.style.width = Math.max(4, nextStop(x, tabsOf()) - x) + 'px';
        }
      };
      const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(lay); };
      const ro = new ResizeObserver(schedule);
      ro.observe(view.dom);
      window.addEventListener('doc-tabs-changed', schedule);
      schedule();
      return { update: schedule, destroy: () => { cancelAnimationFrame(frame); ro.disconnect(); window.removeEventListener('doc-tabs-changed', schedule); } };
    } })];
  },
});

export const DocumentIndent = Extension.create({
  name: 'documentIndent',
  addStorage: () => ({ tabs: [] as number[], running: false }),
  addGlobalAttributes: () => [{
    types: ['paragraph', 'heading'],
    attributes: {
      indent: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-indent')) || 0,
        renderHTML: (a) => { const css = indentCss(a); return css ? { ...(a.indent ? { 'data-indent': a.indent } : {}), style: css } : {}; },
      },
      indentPx: { default: null, parseHTML: (el) => (el.hasAttribute('data-indent-px') ? Number(el.getAttribute('data-indent-px')) : null), renderHTML: (a) => (a.indentPx != null ? { 'data-indent-px': a.indentPx } : {}) },
      firstLine: { default: null, parseHTML: (el) => (el.hasAttribute('data-first-line') ? Number(el.getAttribute('data-first-line')) : null), renderHTML: (a) => (a.firstLine != null ? { 'data-first-line': a.firstLine } : {}) },
      indentRight: { default: null, parseHTML: (el) => (el.hasAttribute('data-indent-right') ? Number(el.getAttribute('data-indent-right')) : null), renderHTML: (a) => (a.indentRight != null ? { 'data-indent-right': a.indentRight } : {}) },
    },
  }],
  addKeyboardShortcuts() {
    const atStart = () => { const { selection } = this.editor.state; return selection.empty && selection.$from.parentOffset === 0; };
    const inText = () => { const { $from } = this.editor.state.selection; return ['paragraph', 'heading'].includes($from.parent.type.name) && !this.editor.isActive('listItem') && !this.editor.isActive('taskItem'); };
    return {
      // Tab at the start of a line moves the paragraph to the next stop; in the text it adds a tab.
      Tab: () => {
        if (this.editor.isActive('table')) return false;
        if (!atStart() && inText() && this.editor.schema.nodes.docTab) return this.editor.chain().insertContent({ type: 'docTab' }).run();
        // An item that can go no deeper stays, and the cursor with it.
        return changeIndent(this.editor, 1) || this.editor.isActive('listItem') || this.editor.isActive('taskItem');
      },
      'Shift-Tab': () => !this.editor.isActive('table') && changeIndent(this.editor, -1),
      'Mod-Enter': () => insertPageBreak(this.editor),
    };
  },
});

// On an empty line the break goes above it, so the line itself starts the new page with the cursor in it. (Put in its
// place, the break was left chosen, and the next letter wrote over it.) In the last line there is always a line after.
export function insertPageBreak(editor: Editor) {
  const { selection, schema } = editor.state, { $from } = selection, type = schema.nodes.docPageBreak;
  if (selection.empty && $from.parent.isTextblock && !$from.parent.content.size && $from.depth && $from.node(-1).canReplaceWith($from.index(-1), $from.index(-1), type))
    return editor.chain().focus().command(({ tr }) => { tr.insert($from.before(), type.create()).scrollIntoView(); return true; }).run();
  return editor.chain().focus().insertContent({ type: 'docPageBreak' }).command(({ tr }) => {
    const at = tr.selection;
    if (!(at instanceof NodeSelection) || at.node.type !== type) return true;
    const { $to } = at;
    if (!$to.nodeAfter) tr.insert($to.pos, schema.nodes.paragraph.create());
    tr.setSelection(Selection.near(tr.doc.resolve($to.pos), 1)).scrollIntoView();
    return true;
  }).run();
}

// Everything from the cursor on goes into a new section, whole. Inside a section the new one comes after it, so a section
// ends where the next begins: a landscape page can stand in the middle of a document. `orientation`: how its pages are
// turned (none: as the document's); the header and footer stay the ones these pages had.
export function insertDocumentSection(editor: Editor, columns: number, orientation: 'landscape' | 'portrait' | null = null) {
  const spot = () => { const { $from } = editor.state.selection, d = $from.depth; return d && $from.parent.isTextblock && (d === 1 || (d === 2 && $from.node(1).type.name === 'docSection')) ? { $from, d } : null; };
  let at = spot();
  if (!at) return false;
  // At the start of a line, with something above it, the line itself begins the section.
  if (!(editor.state.selection.empty && !at.$from.parentOffset && at.$from.index(at.d - 1))) { editor.commands.splitBlock(); at = spot()!; }
  const { doc, schema, tr } = editor.state, { $from, d } = at, start = $from.before(d), inside = d === 2 ? $from.node(1) : null;
  const end = inside ? $from.end(1) : doc.content.size, { headerId = null, footerId = null } = inside?.attrs ?? {};
  const section = schema.nodes.docSection.create({ columns, newPage: true, orientation, headerId, footerId }, doc.slice(start, end).content);
  if (inside) tr.delete(start, end).insert(start + 1, section); else tr.replaceWith(start, end, section);
  tr.setSelection(TextSelection.near(tr.doc.resolve(start + (inside ? 3 : 2))));
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
  return true;
}
export function sectionColumns(editor: Editor, columns: number) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'docSection') {
    editor.view.dispatch(editor.state.tr.setNodeMarkup($from.before(d), undefined, { ...$from.node(d).attrs, columns }));
    return true;
  }
  return false;
}

// The section the cursor is in: turn its pages (null: as the document).
export function sectionOrientation(editor: Editor, orientation: 'landscape' | 'portrait' | null) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'docSection') {
    editor.view.dispatch(editor.state.tr.setNodeMarkup($from.before(d), undefined, { ...$from.node(d).attrs, orientation }));
    return true;
  }
  return false;
}
// A section of its own header or footer, or the same as the section before (null). `at` counts the
// document's sections in order.
export function sectionRunning(editor: Editor, at: number, part: 'header' | 'footer', id: string | null) {
  let k = 0, pos = -1;
  editor.state.doc.descendants((n, p) => { if (n.type.name === 'docSection' && k++ === at) pos = p; return pos < 0; });
  const node = pos < 0 ? null : editor.state.doc.nodeAt(pos);
  if (!node) return false;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, [part + 'Id']: id }));
  return true;
}
export function currentSectionOrientation(editor: Editor): string | null | undefined {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'docSection') return ($from.node(d).attrs.orientation as string | null) ?? null;
  return undefined; // not in a section
}
