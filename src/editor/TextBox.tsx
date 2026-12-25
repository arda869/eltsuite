import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PSeg } from './ElementPanel';
import { useEditorClass } from './context';
import { BoxMedia, ReadingFrame } from './ReadingFrame';
import { ReadingPanel } from './ReadingPanel';
import { addPiece, PhotoPlace, piecesIn, setBoxStyle } from './ReadingPart';
import { firstWords, isReading, moreOf, READING, startContent, type BoxMore, type ReadingStyle } from './readingLooks';

// A container for reading texts and model answers, shown in one of several styles. The ones that look
// like a page of a magazine, a menu or a postcard are drawn in ReadingFrame.tsx.

export type BoxStyle = 'info' | 'box' | 'paper' | 'browser' | 'email' | 'notebook' | 'sticky' | 'speech' | 'message' | ReadingStyle;
export type BoxTone = 'grey' | 'mist' | 'sand' | 'sage' | 'sky' | 'rose';

export const BOX_STYLES: { key: BoxStyle; label: string }[] = [
  { key: 'info', label: 'Information box' },
  { key: 'box', label: 'Plain box' },
  { key: 'paper', label: 'Reading text' },
  { key: 'browser', label: 'Web page' },
  { key: 'email', label: 'Email' },
  { key: 'notebook', label: 'Notebook' },
  { key: 'sticky', label: 'Sticky note' },
  { key: 'speech', label: 'Speech bubble' },
  { key: 'message', label: 'Text message' },
  ...(Object.keys(READING) as ReadingStyle[]).map((key) => ({ key, label: READING[key].label })),
];
/** The styles offered. A speech bubble does the same job as a text message, so it is only here for a box that already is one. */
export const boxStylesFor = (now?: string) => BOX_STYLES.filter((s) => s.key !== 'speech' || now === 'speech');
/** Six colours for every style, each with a light shade and a deep one for labels, bands, numbers and rules. */
export const BOX_TONES: { key: BoxTone; label: string; bg: string; deep: string }[] = [
  { key: 'grey', label: 'Grey', bg: '#f4f4f3', deep: '#33302c' },
  { key: 'mist', label: 'Very light grey', bg: '#f8f8f7', deep: '#5f5e5a' },
  { key: 'sand', label: 'Sand', bg: '#f6f1e8', deep: '#9a5130' },
  { key: 'sage', label: 'Sage', bg: '#eef3ef', deep: '#4e6b55' },
  { key: 'sky', label: 'Sky', bg: '#eef2f6', deep: '#2f4a78' },
  { key: 'rose', label: 'Rose', bg: '#f7eeec', deep: '#a03d5e' },
];

export const SYMBOLS = ['!', '?', 'i', '✓', '★', '✎', '→', '≠', '＋'];

export type BoxAttrs = { style: BoxStyle; tone: BoxTone; label: string; meta: string; side: 'left' | 'right'; symbol: string; numbering?: 'none' | 'paras' | 'lines'; width?: 'full' | 'fit'; src?: string; more?: BoxMore | null };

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
export function BoxFrame({ attrs, children: kids, editable, onMeta, counts, photoPlace, paper, preview }: { attrs: BoxAttrs; children: ReactNode; editable?: boolean; onMeta?: (patch: Partial<BoxAttrs>) => void; counts?: { items: number; results: number }; photoPlace?: ReactNode; paper?: boolean; /** A small picture of it: nothing in it can be pressed. */ preview?: boolean }) {
  let children = kids;
  const setMore = (patch: BoxMore) => onMeta?.({ more: { ...moreOf(attrs as never), ...patch } });
  if (isReading(attrs.style)) {
    if (attrs.numbering === 'lines' && !editable && READING[attrs.style].numbering) children = <LineNumbered>{children}</LineNumbered>;
    return <ReadingFrame attrs={attrs} counts={counts ?? { items: 1, results: 0 }} photoPlace={photoPlace} paper={paper} preview={preview} set={editable ? onMeta : undefined} setMore={editable ? setMore : undefined}>{children}</ReadingFrame>;
  }
  const ce = editable ? { contentEditable: false as const } : {};
  const field = (key: 'label' | 'meta', placeholder: string, className: string) =>
    editable ? (
      <input aria-label={placeholder} contentEditable={false} className={className + ' box-input'} value={attrs[key] ?? ''} placeholder={placeholder} onChange={(e) => onMeta?.({ [key]: e.target.value })} />
    ) : attrs[key] ? (
      <span className={className}>{attrs[key]}</span>
    ) : null;

  const cls = `tbox s-${attrs.style} t-${attrs.tone ?? 'grey'} side-${attrs.side ?? 'left'}` + (attrs.numbering && attrs.numbering !== 'none' ? ' num-' + attrs.numbering : '') + (attrs.width === 'fit' ? ' w-fit' : '')
    + (['info', 'box', 'sticky', 'speech'].includes(attrs.style) ? ' one-look' : ''); // these look the same in every lesson style (postcss.config.mjs)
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
      if (moreOf(attrs as never).look === 'window') {
        const time = moreOf(attrs as never).extra ?? '';
        return (
          <div className={cls + ' mail-window'}>
            <div className="tbox-chrome" {...ce}><span className="dots" aria-hidden="true"><i /><i /><i /></span><span className="mail-in">Inbox</span></div>
            {field('label', 'Greetings from Lisbon', 'tbox-title')}
            {(editable || attrs.meta || time) && (
              <div className="mail-from" {...ce}>
                <span className="mail-face" aria-hidden="true">{(attrs.meta || 'S').trim().charAt(0).toUpperCase()}</span>
                {field('meta', 'Sara', 'v')}
                {editable ? <input aria-label="To whom, and when" className="mail-when box-input" value={time} placeholder="to me · 09:14" onChange={(e) => setMore({ extra: e.target.value })} /> : time && <span className="mail-when">{time}</span>}
              </div>
            )}
            <div className="tbox-body">{children}</div>
          </div>
        );
      }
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
  const { classId } = useEditorClass();
  const media = useMemo(() => ({ classId }), [classId]);
  const look = isReading(attrs.style) ? READING[attrs.style] : null;
  const at = () => { const p = getPos(); return typeof p === 'number' ? p : null; };
  // Enter in the last single line of the frame goes on to the text.
  useEffect(() => {
    const el = wrap.current;
    const go = () => { const p = at(); if (p !== null) editor.chain().focus(p + 1).run(); };
    el?.addEventListener('bx-enter', go);
    return () => el?.removeEventListener('bx-enter', go);
  });
  const counts = look ? { items: piecesIn(node).length, results: piecesIn(node, 'result').length } : undefined;
  const live = editor.isEditable;
  return (
    <NodeViewWrapper ref={wrap} onFocus={room} className={'tbox-node' + (selected ? ' is-selected' : '') + (caret ? ' has-caret' : '') + (below ? ' tools-below' : '')}>
      <BoxMedia.Provider value={media}>
        <BoxFrame
          attrs={attrs}
          editable
          counts={counts}
          onMeta={(p) => updateAttributes(p)}
          photoPlace={look?.photo && live ? <PhotoPlace label={look.photo === 'Picture side' ? 'Add the picture side' : `Add a ${look.photo.toLowerCase()}`} onPick={(src, alt, credit) => updateAttributes({ src, suiteRef: '', more: { ...moreOf(node.attrs), alt, credit } })} /> : null}
        >
          <NodeViewContent className="tbox-content" />
        </BoxFrame>
      </BoxMedia.Provider>
    </NodeViewWrapper>
  );
}

export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: '(block | textBoxPart)+',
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
    // The photo of a look that has one.
    src: { default: '' },
    // Where that photo came from in My Files, from an older text form of the task.
    suiteRef: { default: '', renderHTML: () => ({}) },
    // What only the newer looks need (readingLooks.ts), and an email's window. Older boxes have none.
    more: {
      default: null,
      parseHTML: (el) => { try { const v = JSON.parse(el.getAttribute('data-more') || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } },
      renderHTML: (a) => (a.more ? { 'data-more': JSON.stringify(a.more) } : {}),
    },
  }),
  parseHTML: () => [{ tag: 'div[data-text-box]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-text-box': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(TextBoxView),
});

export const newTextBox = (style: BoxStyle = 'box', tone: BoxTone = isReading(style) ? READING[style].tone : 'grey', label = '', symbol = '!') => ({
  type: 'textBox',
  attrs: { style, tone, label, meta: firstWords(style), side: 'left', symbol },
  content: isReading(style) ? startContent(style) : [{ type: 'paragraph' }],
});

// The styles the Add window offers by name, beside Reading text and Information box, and a new box of each.
export const READ_STYLES = BOX_STYLES.map((s) => s.key).filter((k) => !['info', 'paper', 'speech'].includes(k));
export const READ_NAMES = Object.fromEntries(BOX_STYLES.map((s) => [s.key, s.label])) as Record<BoxStyle, string>;
export const readingBox = (style: BoxStyle) => { const box = newTextBox(style); return style === 'email' ? { ...box, attrs: { ...box.attrs, more: { look: 'window' } } } : box; };

function Colours({ value, set }: { value: BoxTone; set: (t: BoxTone) => void }) {
  return (
    <div className="el-field">
      <span className="el-label">Colour</span>
      <span className="hl-swatches el-swatches" role="radiogroup" aria-label="Colour">
        {BOX_TONES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={value === t.key} aria-label={t.label} data-tip={t.label} className={'hl-sw' + (value === t.key ? ' on' : '')} style={{ background: `linear-gradient(135deg, ${t.bg} 0 50%, ${t.deep} 50% 100%)` }} onClick={() => set(t.key)} />
        ))}
      </span>
    </div>
  );
}

// The box's Settings: its look. The style is chosen in its bar.
function TextBoxPanel(p: ElementProps) {
  const { node, update } = p;
  const attrs = node.attrs as BoxAttrs;
  const colour = <Colours value={attrs.tone} set={(tone) => update({ tone })} />;
  if (isReading(attrs.style)) return <ReadingPanel {...p} colour={colour} />;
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
          {colour}
          {attrs.style === 'email' && <PSeg label="Look" value={moreOf(node.attrs).look ?? 'simple'} options={[['simple', 'Simple'], ['window', 'In a window']] as const} set={(look) => update({ more: { ...moreOf(node.attrs), look } })} />}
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
  // A box added under a name of its own keeps it while its label says so.
  name: (n) => ({ 'Word box': 'Word box', Glossary: 'Glossary', Pronunciation: 'Pronunciation box' } as Record<string, string>)[String(n.attrs.label ?? '').trim()]
    ?? (n.attrs.style === 'info' ? 'Information box' : isReading(n.attrs.style) ? READING[n.attrs.style].label : 'Reading text'),
  within: true,
  // The lesson boxes join its Style list while it is new; a reading text is the Reading text style.
  ownStart: { choice: 'Style', same: { textbox: 'paper', info: 'info', ...Object.fromEntries(READ_STYLES.map((k) => ['read-' + k, k])) } },
  choices: ({ editor, node, pos }) => [
    { type: 'select', label: 'Style', value: String(node.attrs.style ?? 'box'), options: boxStylesFor(String(node.attrs.style)).map((s) => ({ value: s.key, label: s.label })), set: (v) => setBoxStyle(editor, pos, v) },
    // One more question, person, ad…: on the small bar and in the settings, never a button on the text itself.
    ...(isReading(node.attrs.style) && READING[node.attrs.style as ReadingStyle].part && piecesIn(node).length < READING[node.attrs.style as ReadingStyle].part!.max
      ? [{ type: 'button' as const, label: READING[node.attrs.style as ReadingStyle].part!.add, run: () => addPiece(editor, pos) }] : []),
  ],
  Panel: TextBoxPanel,
});
