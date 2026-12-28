import { RowRemove } from './rowKeys';
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { withoutSpeaker } from './dialogueSpeakers';
import type { CSSProperties } from 'react';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PSeg } from './ElementPanel';
import './element-bar.css';
import './element-tab.css';

// A dialogue: lines said by A and B (or by named people). Each line can hold gaps, choices and
// anything else that sits in a sentence. One line under the other, or the speakers side by side.
// It can go anywhere, also as an item of a numbered list.

export type DialogueLayout = 'stacked' | 'side';
// The names, for the labels (drawn by the style sheet), and a label column as wide as the longest name.
export const speakerVars = (speakers: string[]) => {
  const list = speakers.length ? speakers : ['A', 'B'];
  const longest = Math.max(1, ...list.map((s) => s.length));
  return { ...Object.fromEntries(list.map((s, i) => [`--s${i}`, JSON.stringify(s || ' ')])), '--dw': longest <= 2 ? '28px' : `calc(${longest} * .55em + 18px)` } as CSSProperties;
};

function DialogueView({ node, editor }: NodeViewProps) {
  const speakers: string[] = Array.isArray(node.attrs.speakers) && node.attrs.speakers.length ? node.attrs.speakers : ['A', 'B'];
  const layout: DialogueLayout = node.attrs.layout === 'side' ? 'side' : 'stacked';
  // A click on a speaker's name in a line only puts the cursor in that line: who says it is chosen in the
  // dialogue's settings (“This line”), with the speakers' names.
  const onClick = (e: React.MouseEvent) => {
    const who = (e.target as HTMLElement).closest('.dl-who');
    if (!who || !editor.isEditable) return;
    e.preventDefault();
    const line = who.closest('[data-dline]') as HTMLElement | null;
    if (!line) return;
    const pos = editor.view.posAtDOM(line, 0);
    try { editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos))); editor.view.focus(); } catch { /* the line has no place for the cursor */ }
  };
  return (
    <NodeViewWrapper className={'dialogue-node'}>
      <div className={'dialogue layout-' + layout + ' n' + speakers.length} style={speakerVars(speakers)} onMouseDown={onClick}>
        <NodeViewContent className="dlg-lines" />
      </div>
    </NodeViewWrapper>
  );
}

export const DialogueNode = Node.create({
  name: 'dialogue',
  group: 'block',
  content: 'dialogueLine+',
  defining: true,
  draggable: true,
  addAttributes: () => ({
    speakers: { default: ['A', 'B'] },
    layout: { default: 'stacked' },
  }),
  parseHTML: () => [{ tag: 'div[data-dialogue]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-dialogue': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(DialogueView),
});

export const DialogueLine = Node.create({
  name: 'dialogueLine',
  priority: 1000, // its Enter comes before the list's
  content: 'inline*',
  defining: true,
  addAttributes: () => ({ who: { default: 0, parseHTML: (el: HTMLElement) => Number(el.getAttribute('data-who')) || 0, renderHTML: (a: { who: number }) => ({ 'data-who': a.who }) } }),
  parseHTML: () => [{ tag: 'div[data-dline]', contentElement: '.dl-text' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-dline': '', class: 'dl' }), ['span', { class: 'dl-who', contenteditable: 'false', title: 'Who says this line. Change it in the dialogue’s settings' }], ['div', { class: 'dl-text' }, 0]],
  addKeyboardShortcuts() {
    return {
      // Enter: a new line for the next speaker. Enter on an empty last line: leave the dialogue.
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== 'dialogueLine') return false;
        const dlg = $from.node(-1);
        const count = Math.max(2, (dlg.attrs.speakers as string[] | undefined)?.length ?? 2);
        if ($from.parent.content.size === 0 && $from.index(-1) === dlg.childCount - 1 && dlg.childCount > 1) {
          const tr = editor.state.tr;
          const start = $from.before();
          tr.delete(start, start + $from.parent.nodeSize);
          // In a list, the next item; anywhere else, a new line under the dialogue.
          const inItem = $from.depth >= 3 && $from.node(-2).type.name === 'listItem' && $from.index(-2) === $from.node(-2).childCount - 1;
          const after = tr.mapping.map(inItem ? $from.after(-2) : $from.after(-1));
          const para = editor.schema.nodes.paragraph.create();
          tr.insert(after, inItem ? editor.schema.nodes.listItem.create(null, para) : para);
          tr.setSelection(TextSelection.create(tr.doc, after + (inItem ? 2 : 1)));
          editor.view.dispatch(tr.scrollIntoView());
          return true;
        }
        const next = ((Number($from.parent.attrs.who) || 0) + 1) % count;
        return editor.chain().splitBlock().updateAttributes('dialogueLine', { who: next }).run();
      },
      'Shift-Enter': ({ editor }) => editor.state.selection.$from.parent.type.name === 'dialogueLine' && editor.commands.setHardBreak(),
    };
  },
});

// Put a dialogue at the cursor, with the cursor in its first line.
export function insertDialogue(editor: import('@tiptap/react').Editor) {
  editor
    .chain()
    .focus()
    .insertContent(newDialogue())
    .command(({ tr }) => {
      const $p = tr.selection.$from;
      for (let d = $p.depth; d > 0; d--)
        if ($p.node(d).type.name === 'dialogue') {
          tr.setSelection(TextSelection.create(tr.doc, $p.start(d) + 1));
          return true;
        }
      return true;
    })
    .run();
}

export const newDialogue = () => ({
  type: 'dialogue',
  attrs: { speakers: ['A', 'B'], layout: 'stacked' },
  content: [{ type: 'dialogueLine', attrs: { who: 0 } }],
});

/** Take a speaker away, and say who says each line now, as one change (one Undo). */
function removeSpeaker(editor: Editor, pos: number, gone: number) {
  const { doc, selection, tr } = editor.state, node = doc.nodeAt(pos);
  if (node?.type.name !== 'dialogue') return;
  const lines: { at: number; who: number }[] = [];
  node.forEach((n, off) => lines.push({ at: pos + 1 + off, who: Number(n.attrs.who) || 0 }));
  const next = withoutSpeaker(node.attrs.speakers as string[], lines.map((l) => l.who), gone);
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, speakers: next.speakers });
  lines.forEach((l, i) => { if (l.who !== next.who[i]) tr.setNodeMarkup(l.at, undefined, { ...doc.nodeAt(l.at)!.attrs, who: next.who[i] }); });
  if (selection instanceof NodeSelection && selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
}

// The dialogue's settings: who says the line the cursor is in, then the speakers' names.
function DialoguePanel({ node, pos, editor, update }: ElementProps) {
  const speakers: string[] = Array.isArray(node.attrs.speakers) && node.attrs.speakers.length ? node.attrs.speakers : ['A', 'B'];
  // The line the cursor is in, if it is one of this dialogue's.
  const $from = editor.state.selection.$from;
  let line = -1;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'dialogueLine' && $from.before(d) > pos && $from.before(d) < pos + node.nodeSize) { line = $from.before(d); break; }
  const lineNode = line >= 0 ? editor.state.doc.nodeAt(line) : null;
  const who = lineNode ? Math.min(speakers.length - 1, Number(lineNode.attrs.who) || 0) : -1;
  const say = (v: string) => { if (lineNode) editor.view.dispatch(editor.state.tr.setNodeMarkup(line, undefined, { ...lineNode.attrs, who: Number(v) })); };
  return (
    <ElementPanel
      look={
        <>
          {lineNode && <PSeg label="This line is said by" value={String(who)} options={speakers.map((s, i) => [String(i), s || String.fromCharCode(65 + i)] as const)} set={say} />}
          <div className="el-field dlg-speakers" data-rows>
            <span className="el-label">Speakers</span>
            {speakers.map((s, i) => (
              <span key={i} className="el-row dlg-speaker" data-row>
                <input className="el-input" value={s} aria-label={`Speaker ${i + 1}`} placeholder={String.fromCharCode(65 + i)} onChange={(e) => update({ speakers: speakers.map((x, k) => (k === i ? e.target.value : x)) })} onKeyDown={(e) => e.stopPropagation()} />
                {speakers.length > 2 && <RowRemove name="speaker" label="Remove this speaker" className="ne-btn" onRemove={() => removeSpeaker(editor, pos, i)} />}
              </span>
            ))}
          </div>
        </>
      }
    />
  );
}

registerElement('dialogue', {
  name: 'Dialogue',
  within: true,
  choices: ({ node, update }) => {
    const speakers: string[] = Array.isArray(node.attrs.speakers) && node.attrs.speakers.length ? node.attrs.speakers : ['A', 'B'];
    return [
      { type: 'seg', label: 'Layout', value: node.attrs.layout === 'side' ? 'side' : 'stacked', options: [{ value: 'stacked', label: 'One under the other' }, { value: 'side', label: 'Side by side' }], set: (v) => update({ layout: v }) },
      { type: 'button', label: 'Add a speaker', tip: 'Up to four people', disabled: speakers.length >= 4, run: () => update({ speakers: [...speakers, String.fromCharCode(65 + speakers.length)] }) },
    ];
  },
  Panel: DialoguePanel,
});
