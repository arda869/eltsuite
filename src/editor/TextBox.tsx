import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PSeg } from './ElementPanel';

// A container for reading texts and model answers, shown in one of several styles.

export type BoxStyle = 'info' | 'box' | 'paper' | 'browser' | 'email' | 'notebook' | 'sticky' | 'speech' | 'message';
export type BoxTone = 'grey' | 'mist' | 'sand' | 'sage' | 'sky' | 'rose';

export const BOX_STYLES: { key: BoxStyle; label: string }[] = [
  { key: 'info', label: 'Information box' },
  { key: 'box', label: 'Box' },
  { key: 'paper', label: 'Reading text' },
  { key: 'browser', label: 'Web page' },
  { key: 'email', label: 'Email' },
  { key: 'notebook', label: 'Notebook' },
  { key: 'sticky', label: 'Sticky note' },
  { key: 'speech', label: 'Speech bubble' },
  { key: 'message', label: 'Text message' },
];
export const BOX_TONES: { key: BoxTone; label: string; bg: string }[] = [
  { key: 'grey', label: 'Grey', bg: '#f4f4f3' },
  { key: 'mist', label: 'Very light grey', bg: '#f8f8f7' },
  { key: 'sand', label: 'Sand', bg: '#f6f1e8' },
  { key: 'sage', label: 'Sage', bg: '#eef3ef' },
  { key: 'sky', label: 'Sky', bg: '#eef2f6' },
  { key: 'rose', label: 'Rose', bg: '#f7eeec' },
];

export const SYMBOLS = ['!', '?', 'i', '✓', '★', '✎', '→', '≠', '＋'];

export type BoxAttrs = { style: BoxStyle; tone: BoxTone; label: string; meta: string; side: 'left' | 'right'; symbol: string; numbering?: 'none' | 'paras' | 'lines'; width?: 'full' | 'fit' };

// Line numbers every five lines, in the margin of a reading text.
function LineNumbered({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(0);
  const [lh, setLh] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const l = parseFloat(getComputedStyle(el).lineHeight) || 26;
      setLh(l);
      setLines(Math.round(el.scrollHeight / l));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="ln-wrap">
      <div className="ln-gutter" aria-hidden="true">
        {Array.from({ length: Math.floor(lines / 5) }, (_, i) => (
          <span key={i} style={{ top: (i + 1) * 5 * lh - lh }}>
            {(i + 1) * 5}
          </span>
        ))}
      </div>
      <div ref={ref} className="ln-text">
        {children}
      </div>
    </div>
  );
}

// Shared frame used by both the editor and the learner view.
export function BoxFrame({ attrs, children: kids, editable, onMeta }: { attrs: BoxAttrs; children: ReactNode; editable?: boolean; onMeta?: (patch: Partial<BoxAttrs>) => void }) {
  let children = kids;
  const ce = editable ? { contentEditable: false as const } : {};
  const field = (key: 'label' | 'meta', placeholder: string, className: string) =>
    editable ? (
      <input aria-label={placeholder} contentEditable={false} className={className + ' box-input'} value={attrs[key] ?? ''} placeholder={placeholder} onChange={(e) => onMeta?.({ [key]: e.target.value })} />
    ) : attrs[key] ? (
      <span className={className}>{attrs[key]}</span>
    ) : null;

  const cls = `tbox s-${attrs.style} t-${attrs.tone ?? 'grey'} side-${attrs.side ?? 'left'}` + (attrs.numbering && attrs.numbering !== 'none' ? ' num-' + attrs.numbering : '') + (attrs.width === 'fit' ? ' w-fit' : '');
  if (attrs.numbering === 'lines' && !editable) children = <LineNumbered>{children}</LineNumbered>;
  switch (attrs.style) {
    case 'info':
      return (
        <div className={cls}>
          <div className="tbox-ihead">
            {attrs.symbol && (
              <span className="tbox-symbol" aria-hidden="true" {...ce}>
                {attrs.symbol}
              </span>
            )}
            {field('label', 'Title, for example: Grammar', 'tbox-title')}
            <span className="tbox-rule" aria-hidden="true" {...ce} />
          </div>
          <div className="tbox-body">{children}</div>
        </div>
      );
    case 'browser':
      return (
        <div className={cls}>
          <div className="tbox-chrome" {...ce}>
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {field('meta', 'www.example.com', 'url')}
          </div>
          {field('label', 'Page title (optional)', 'tbox-title')}
          <div className="tbox-body">{children}</div>
        </div>
      );
    case 'email':
      return (
        <div className={cls}>
          <div className="tbox-mailhead" {...ce}>
            <span className="k">From</span>
            {field('meta', 'Sara', 'v')}
            <span className="k">Subject</span>
            {field('label', 'Greetings from Lisbon', 'v')}
          </div>
          <div className="tbox-body">{children}</div>
        </div>
      );
    case 'speech':
    case 'message':
      return (
        <div className={cls}>
          {field('label', 'Speaker’s name (optional)', 'speaker')}
          <div className="tbox-body bubble">{children}</div>
          {attrs.style === 'message' && field('meta', '19:42', 'time')}
        </div>
      );
    case 'paper':
      return (
        <div className="paper-wrap">
          <div className={cls}>
            {field('label', 'Title (optional)', 'tbox-title')}
            <div className="tbox-body">{children}</div>
          </div>
        </div>
      );
    default:
      return (
        <div className={cls}>
          {field('label', 'Label (optional)', 'tbox-title')}
          <div className="tbox-body">{children}</div>
        </div>
      );
  }
}

// Is the caret in this box? Its settings show while you work in it, not whenever the pointer passes over.
function useCaretInside(editor: NodeViewProps['editor'], getPos: NodeViewProps['getPos'], node: NodeViewProps['node']) {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    const check = () => {
      const pos = getPos();
      if (typeof pos !== 'number' || !editor.isEditable) { setInside(false); return; }
      const { from, to } = editor.state.selection;
      setInside(editor.isFocused && from > pos && to < pos + node.nodeSize);
    };
    check();
    editor.on('selectionUpdate', check);
    editor.on('focus', check);
    editor.on('blur', check);
    return () => { editor.off('selectionUpdate', check); editor.off('focus', check); editor.off('blur', check); };
  }, [editor, getPos, node]);
  return inside;
}

function TextBoxView({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const attrs = node.attrs as BoxAttrs;
  const caret = useCaretInside(editor, getPos, node);
  // With no room above the box (it is first in the task, right under the formatting bar), its
  // settings float just under the box instead, so they never cover the formatting bar.
  const wrap = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  const room = () => {
    const el = wrap.current;
    if (!el) return;
    const bar = el.closest('.task-editor')?.querySelector(':scope > .toolbar');
    const limit = bar ? bar.getBoundingClientRect().bottom : 0;
    setBelow(el.getBoundingClientRect().top - limit < 44);
  };
  useLayoutEffect(() => { if (selected || caret) room(); }, [selected, caret]);
  return (
    <NodeViewWrapper ref={wrap} onFocus={room} className={'tbox-node' + (selected ? ' is-selected' : '') + (caret ? ' has-caret' : '') + (below ? ' tools-below' : '')}>
      <BoxFrame attrs={attrs} editable onMeta={(p) => updateAttributes(p)}>
        <NodeViewContent className="tbox-content" />
      </BoxFrame>
    </NodeViewWrapper>
  );
}

export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  draggable: true,
  addAttributes: () => ({
    style: { default: 'box' },
    tone: { default: 'grey' },
    label: { default: '' },
    meta: { default: '' },
    side: { default: 'left' },
    symbol: { default: '!' },
    numbering: { default: 'none' },
    width: { default: 'full' },
  }),
  parseHTML: () => [{ tag: 'div[data-text-box]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-text-box': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(TextBoxView),
});

export const newTextBox = (style: BoxStyle = 'box', tone: BoxTone = 'grey', label = '', symbol = '!') => ({
  type: 'textBox',
  attrs: { style, tone, label, meta: '', side: 'left', symbol },
  content: [{ type: 'paragraph' }],
});

// The box's Settings: its look. The style is chosen in its bar.
function TextBoxPanel({ node, update }: ElementProps) {
  const attrs = node.attrs as BoxAttrs;
  return (
    <ElementPanel
      look={
        <>
          {attrs.style === 'info' && (
            <div className="el-field">
              <span className="el-label">Symbol</span>
              <span className="el-seg" role="radiogroup" aria-label="Symbol">
                {['', ...SYMBOLS].map((sy) => (
                  <button key={sy || 'none'} type="button" role="radio" aria-checked={(attrs.symbol ?? '') === sy} className={(attrs.symbol ?? '') === sy ? 'on' : ''} onClick={() => update({ symbol: sy })} aria-label={sy ? `Symbol ${sy}` : 'No symbol'}>
                    {sy || '–'}
                  </button>
                ))}
              </span>
            </div>
          )}
          <div className="el-field">
            <span className="el-label">Colour</span>
            <span className="hl-swatches el-swatches" role="radiogroup" aria-label="Colour">
              {BOX_TONES.map((t) => (
                <button key={t.key} type="button" role="radio" aria-checked={attrs.tone === t.key} aria-label={t.label} data-tip={t.label} className={'hl-sw' + (attrs.tone === t.key ? ' on' : '')} style={{ background: t.bg }} onClick={() => update({ tone: t.key })} />
              ))}
            </span>
          </div>
          {['box', 'paper', 'browser', 'email', 'notebook'].includes(attrs.style) && (
            <PSeg label="Numbering" value={attrs.numbering ?? 'none'} options={[['none', 'None'], ['paras', 'Paragraph letters'], ['lines', 'Line numbers']] as const} set={(v) => update({ numbering: v })} />
          )}
          {!['speech', 'message'].includes(attrs.style) && (
            <PSeg label="Width" value={attrs.width ?? 'full'} options={[['full', 'Full width'], ['fit', 'Fit the text']] as const} set={(v) => update({ width: v })} />
          )}
          {(attrs.style === 'speech' || attrs.style === 'message') && (
            <PSeg label="Bubble side" value={attrs.side ?? 'left'} options={[['left', 'From the left'], ['right', 'From the right']] as const} set={(v) => update({ side: v })} />
          )}
        </>
      }
    />
  );
}

registerElement('textBox', {
  name: (n) => (n.attrs.style === 'info' ? 'Information box' : 'Text box'),
  within: true,
  // The lesson boxes join its Style list while it is new; a reading text is the Reading text style.
  ownStart: { choice: 'Style', same: { textbox: 'paper', info: 'info' } },
  choices: ({ node, update }) => [
    { type: 'select', label: 'Style', value: String(node.attrs.style ?? 'box'), options: BOX_STYLES.map((s) => ({ value: s.key, label: s.label })), set: (v) => update({ style: v }) },
  ],
  Panel: TextBoxPanel,
});
