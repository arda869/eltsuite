// Picture panels: a row of pictures, each with what is said under it. A panel can carry a time badge
// (like a digital clock: 7:30), a speech bubble over the picture (“Good morning!”) and a “You” line
// for the learner's reply. Gaps, choices and any other question go inside a panel as usual.
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, useEditorState, type NodeViewProps } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { useRef, type ReactNode } from 'react';
import { newId } from '../lib/tasks';
import { panelsAttrs, type PanelLook } from '../lib/picturePanels';
import './picture-panels.css';
import { PCheck, PSeg } from './ElementPanel';
import { PanePicture } from './PanePicture';
import { registerElement, type ElementProps } from './elementKinds';
import { changeWithUndo } from './rowKeys';
import './element-bar.css';
import './element-tab.css';
export * from '../lib/picturePanels';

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
  return <div className={`pic-panels pp-${a.look}`} style={{ ['--pp-cols' as string]: a.cols }}>{children}</div>;
}

// ---- Editing -------------------------------------------------------------------------------------

function PanelsView({ node, selected }: NodeViewProps) {
  const a = panelsAttrs(node.attrs);
  return (
    <NodeViewWrapper className={'block-node pp-node' + (selected ? ' is-selected' : '')}>
      <NodeViewContent className={`pic-panels pp-${a.look}`} style={{ ['--pp-cols' as string]: a.cols }} />
    </NodeViewWrapper>
  );
}

// A panel in the editor looks as learners see it. Its words are typed in it; its picture, its time and its
// speech bubble are set at the right, for the panel the cursor is in.
function PanelView({ node, editor, getPos }: NodeViewProps) {
  const { badge, bubble, reply } = node.attrs as { badge: string; bubble: string; reply: boolean };
  // A press on the time, the bubble or “You” chooses the panel: the cursor goes into it.
  const choose = (e: React.MouseEvent) => {
    const pos = getPos();
    if (!editor.isEditable || typeof pos !== 'number') return;
    e.preventDefault();
    intoPanel(editor, pos);
  };
  return (
    <NodeViewWrapper className={'pp-panel' + (bubble ? ' has-bubble' : '') + (reply ? ' has-reply' : '')}>
      <div className="pp-top" contentEditable={false} onMouseDown={choose}><TimeBadge text={badge} />{bubble && <span className="pp-bubble">{bubble}</span>}</div>
      <div className="pp-body">
        {reply && <span className="pp-you" contentEditable={false} onMouseDown={choose}>You</span>}
        <NodeViewContent className="pp-content" />
      </div>
    </NodeViewWrapper>
  );
}

function intoPanel(editor: Editor, pos: number) {
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 2))));
  editor.view.focus();
}

/** Which panel the cursor is in, of the panels at `pos` (the one it was in last, when it is somewhere else). */
function usePanelAt(editor: Editor, pos: number, count: number) {
  const last = useRef(0);
  const read = () => {
    const { $from } = editor.state.selection;
    for (let d = $from.depth; d > 0; d--) if ($from.before(d) === pos) return $from.index(d);
    return last.current;
  };
  const at = useEditorState({ editor, selector: read });
  last.current = Math.min(at ?? 0, Math.max(0, count - 1));
  return [last.current, (i: number) => { last.current = i; }] as const;
}

function PanelsSettings({ editor, node, pos, update }: ElementProps) {
  const a = panelsAttrs(node.attrs), [at, setAt] = usePanelAt(editor, pos, node.childCount);
  const starts: number[] = [];
  node.forEach((_, offset) => starts.push(pos + 1 + offset));
  const panel = node.child(at), start = starts[at];
  const set = (patch: Record<string, unknown>) => editor.view.dispatch(editor.state.tr.setNodeMarkup(start, undefined, { ...panel.attrs, ...patch }));
  // The panel's picture is the first one in it.
  let picture: { pos: number; node: typeof node } | null = null;
  panel.descendants((n, p) => { if (!picture && n.type.name === 'picture') picture = { pos: start + 1 + p, node: n }; return !picture; });
  const pic = picture as { pos: number; node: typeof node } | null;
  const setPicture = (src: string, alt = '') => {
    const { tr, schema } = editor.state;
    if (pic && src) tr.setNodeMarkup(pic.pos, undefined, { ...pic.node.attrs, src, alt: alt || '', crop: '', ar: 0, generatedBrief: null });
    else if (pic) {
      const $p = tr.doc.resolve(pic.pos), alone = $p.parent.childCount === 1 && panel.childCount > 1;
      if (alone) tr.delete($p.before(), $p.after()); else tr.delete(pic.pos, pic.pos + pic.node.nodeSize);
    } else tr.insert(start + 1, schema.nodes.paragraph.create(null, schema.nodes.picture.create({ src, alt })));
    editor.view.dispatch(tr);
  };
  const { badge, bubble, reply } = panel.attrs as { badge: string; bubble: string; reply: boolean };
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PSeg label="Looks like" value={a.look} options={[['panels', 'A time above'], ['bubbles', 'A speech bubble']]} set={(v) => update({ look: v })} />
        <PSeg label="In a row" value={String(a.cols)} options={[['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]} set={(v) => update({ cols: Number(v) })} />
        <button type="button" className="el-add" onClick={() => { editor.chain().insertContentAt(pos + node.nodeSize - 1, newPanel(a.look)).run(); setAt(node.childCount); intoPanel(editor, pos + node.nodeSize - 1); }}>+ Add a panel</button>
      </div></section>
      <section className="el-sec pp-one" aria-label={`Panel ${at + 1}`}><h3 className="el-sec-title">Panel {at + 1} of {node.childCount}</h3><div className="el-sec-body" key={at}>
        <div className="el-field"><PanePicture value={String(pic?.node.attrs.src ?? '')} label="The picture" add="Add a picture" onChange={setPicture} /></div>
        <div className="el-field"><span className="el-label">Time on a clock</span><input aria-label="Time on a clock" value={badge} placeholder="7:30" onChange={(e) => set({ badge: e.target.value })} /></div>
        <div className="el-field"><span className="el-label">Speech bubble</span><input aria-label="Speech bubble" value={bubble} placeholder="Good morning!" onChange={(e) => set({ bubble: e.target.value })} /></div>
        <PCheck on={!!reply} tip="A “You” label before the last line of the panel" set={(v) => set({ reply: v })}>The learner answers</PCheck>
        {node.childCount > 1 && <button type="button" className="btn small-btn el-wide" onClick={() => changeWithUndo(editor, 'Panel removed.', () => { editor.view.dispatch(editor.state.tr.delete(start, start + panel.nodeSize)); const next = Math.max(0, at - 1); setAt(next); intoPanel(editor, next < at ? starts[next] : pos + 1); })}>Remove this panel</button>}
      </div></section>
    </>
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
  Panel: PanelsSettings,
});
