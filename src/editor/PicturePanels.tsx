// Picture panels: a row of pictures, each with what is said under it. A panel can carry a time badge
// (like a digital clock: 7:30), a speech bubble over the picture (“Good morning!”) and a “You” line
// for the learner's reply. Gaps, choices and any other question go inside a panel as usual.
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import type { ReactNode } from 'react';
import { newId } from '../lib/tasks';
import { panelsAttrs, type PanelLook } from '../lib/picturePanels';
import './picture-panels.css';
import { deleteWithUndo } from './deleteWithUndo';
import { registerElement } from './elementKinds';
export * from '../lib/picturePanels';

const stop = (e: React.KeyboardEvent) => e.stopPropagation();

/** The clock face of a time badge. */
export function TimeBadge({ text }: { text: string }) {
  return text ? <span className="pp-badge" aria-label={`Time: ${text}`}>{text}</span> : null;
}

/** One panel as learners see it. The picture and the words are the panel's own content. */
export function PanelFrame({ badge, bubble, reply, children }: { badge: string; bubble: string; reply: boolean; children: ReactNode }) {
  return (
    <div className={'pp-panel' + (bubble ? ' has-bubble' : '') + (reply ? ' has-reply' : '')}>
      <div className="pp-top">
        <TimeBadge text={badge} />
        {bubble && <span className="pp-bubble">{bubble}</span>}
      </div>
      <div className="pp-body">
        {reply && <span className="pp-you" aria-hidden="true">You</span>}
        {children}
      </div>
    </div>
  );
}

/** The panels' grid on screen (TaskRenderer) — the editor uses the same classes. */
export function PanelsGrid({ attrs, children }: { attrs: Record<string, unknown>; children: ReactNode }) {
  const a = panelsAttrs(attrs);
  return <div className={`pp pp-${a.look}`} style={{ ['--pp-cols' as string]: a.cols }}>{children}</div>;
}

// ---- Editing -------------------------------------------------------------------------------------

function PanelsView({ node, selected }: NodeViewProps) {
  const a = panelsAttrs(node.attrs);
  return (
    <NodeViewWrapper className={'block-node pp-node' + (selected ? ' is-selected' : '')}>
      <NodeViewContent className={`pp pp-${a.look}`} style={{ ['--pp-cols' as string]: a.cols }} />
    </NodeViewWrapper>
  );
}

function PanelView({ node, updateAttributes, editor, getPos, deleteNode }: NodeViewProps) {
  const pos = typeof getPos === 'function' ? getPos() : null;
  const parent = pos != null ? editor.state.doc.resolve(pos).parent : null;
  const count = parent?.childCount ?? 1;
  const editable = editor.isEditable;
  const addPicture = () => {
    if (pos == null) return;
    // Put the cursor at the start of the panel, then use the usual picture chooser.
    editor.chain().focus().command(({ tr }) => { tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 2))); return true; }).run();
    window.dispatchEvent(new CustomEvent('ll:add-picture', { detail: editor }));
  };
  const { badge, bubble, reply } = node.attrs as { badge: string; bubble: string; reply: boolean };
  return (
    <NodeViewWrapper className={'pp-panel' + (bubble ? ' has-bubble' : '') + (reply ? ' has-reply' : '')}>
      {editable && (
        <div className="pp-edit" contentEditable={false}>
          <input className="pp-badge-in" value={badge} placeholder="Time" aria-label="Time badge, for example 7:30" onChange={(e) => updateAttributes({ badge: e.target.value })} onKeyDown={stop} />
          <input className="pp-bubble-in" value={bubble} placeholder="Speech bubble (optional)" aria-label="Speech bubble" onChange={(e) => updateAttributes({ bubble: e.target.value })} onKeyDown={stop} />
          <label className="check-row"><input type="checkbox" checked={!!reply} onChange={(e) => updateAttributes({ reply: e.target.checked })} /> “You” reply</label>
          <button type="button" className="btn link small" onClick={addPicture}>Picture</button>
          {count > 1 && <button type="button" className="pp-x" aria-label="Delete this panel" data-tip="Delete this panel" onClick={() => deleteWithUndo(deleteNode, editor)}>×</button>}
        </div>
      )}
      {(badge || bubble) && <div className="pp-top" contentEditable={false}><TimeBadge text={badge} />{bubble && <span className="pp-bubble">{bubble}</span>}</div>}
      <div className="pp-body">
        {reply && <span className="pp-you" contentEditable={false}>You</span>}
        <NodeViewContent className="pp-content" />
      </div>
    </NodeViewWrapper>
  );
}

export function newPanel(look: PanelLook, p: { badge?: string; bubble?: string; reply?: boolean; text?: string } = {}) {
  return {
    type: 'picturePanel',
    attrs: { badge: p.badge ?? '', bubble: p.bubble ?? '', reply: p.reply ?? look === 'bubbles' },
    content: [{ type: 'paragraph', ...(p.text ? { content: [{ type: 'text', text: p.text }] } : {}) }],
  };
}

export function newPicturePanels(look: PanelLook = 'panels') {
  return {
    type: 'picturePanels',
    attrs: { id: newId(), look, cols: 3 },
    content: look === 'bubbles'
      ? [newPanel(look, { bubble: 'Good morning!' }), newPanel(look, { bubble: 'Goodbye!' }), newPanel(look, { bubble: 'Good night!' })]
      : [newPanel(look, { badge: '7:30', text: 'A: What time is it? B: It’s half past seven.' }), newPanel(look, { badge: '12:00', text: 'A: Is it lunchtime? B: Yes, it is.' }), newPanel(look, { badge: '9:15', text: 'A: What time is it? B: It’s quarter past nine.' })],
  };
}

export const PicturePanelNode = Node.create({
  name: 'picturePanel',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes: () => ({ badge: { default: '' }, bubble: { default: '' }, reply: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-pp-panel]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pp-panel': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(PanelView),
});

export const PicturePanelsNode = Node.create({
  name: 'picturePanels',
  group: 'block',
  content: 'picturePanel+',
  defining: true,
  isolating: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, look: { default: 'panels' }, cols: { default: 3 } }),
  parseHTML: () => [{ tag: 'div[data-picture-panels]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-picture-panels': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(PanelsView),
});

registerElement('picturePanels', {
  ownStart: true,
  name: 'Picture panels',
  within: true,
  choices: ({ editor, node, pos, update }) => {
    const a = panelsAttrs(node.attrs);
    return [
      { type: 'select', label: 'Look', value: a.look, options: [{ value: 'panels', label: 'Pictures and dialogue' }, { value: 'bubbles', label: 'Speech bubbles and replies' }], set: (v) => update({ look: v }) },
      { type: 'select', label: 'Across', value: String(a.cols), options: [1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} across` })), set: (v) => update({ cols: Number(v) }) },
      { type: 'button', label: 'Add a panel', run: () => void editor.chain().insertContentAt(pos + node.nodeSize - 1, newPanel(a.look)).run() },
    ];
  },
});
