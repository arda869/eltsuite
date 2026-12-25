import { useEffect, useMemo, useRef } from 'react';
import { Mark, mergeAttributes, Node, type Editor } from '@tiptap/core';
import { EditorContent, NodeViewWrapper, useEditor, type JSONContent, type NodeViewProps } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { NodeSelection } from '@tiptap/pm/state';
import { newPackData, splitPack, type PackKind } from '../lib/pack';
import { ListWords } from '../communicative/richText';
import { gapsHint } from '../components/PackRender';
import { useEditorClass } from './context';
import { keepRichWords } from './richWords';
import { numberFromDecorations } from './questionNumbering';
import { setPackWriting } from './packWriting';

/* eslint-disable @typescript-eslint/no-explicit-any */
// Gapped text and Highlight: the text is written where learners read it. Select a sentence and take it out, or
// select words and mark them; a gap shows as learners see it, with its number. The {{ }} that says where a gap
// or a word to find is stands only in what is saved (src/lib/pack.ts reads it), never on the screen.
type Data = Record<string, any>;

// A gap holds the sentence that was taken out, so it can go back, move with its paragraph and be numbered in order.
const GapChip = Node.create({
  name: 'packGap', inline: true, group: 'inline', atom: true, selectable: true,
  addAttributes: () => ({ sentence: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-pack-gap]', getAttrs: (el) => ({ sentence: (el as HTMLElement).getAttribute('data-pack-gap') ?? '' }) }],
  renderHTML: ({ node }) => ['span', { 'data-pack-gap': node.attrs.sentence }, ' '],
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('span');
    dom.className = 'pq-gslot filled'; dom.title = String(node.attrs.sentence);
    dom.innerHTML = '<span class="pq-gslot-n"></span><span class="pq-gslot-letter"></span>';
    return { dom, update: (next) => { if (next.type !== node.type) return false; dom.title = String(next.attrs.sentence); return true; } };
  },
});
const HitMark = Mark.create({
  name: 'packHit', inclusive: false,
  parseHTML: () => [{ tag: 'mark[data-pack-hit]' }],
  renderHTML: ({ HTMLAttributes }) => ['mark', mergeAttributes(HTMLAttributes, { 'data-pack-hit': '', class: 'pq-hit' }), 0],
});

/** The saved words as the text on the page. */
export function packDoc(kind: PackKind, text: string, removed: string[] = []): JSONContent {
  const words = (t: string): JSONContent[] => t.split(/(\{\{[^}]*\}\})/).flatMap((part): JSONContent[] => {
    const inside = /^\{\{([^}]*)\}\}$/.exec(part)?.[1];
    if (inside === undefined) return part ? [{ type: 'text', text: part }] : [];
    if (kind === 'gapped') return /^\d+$/.test(inside) ? [{ type: 'packGap', attrs: { sentence: removed[Number(inside) - 1] ?? '' } }] : [{ type: 'text', text: part }];
    return inside ? [{ type: 'text', text: inside, marks: [{ type: 'packHit' }] }] : [];
  });
  const paras = kind === 'gapped' ? text.split(/\n{2,}/) : text.split('\n');
  return { type: 'doc', content: paras.map((para) => {
    const content = para.split('\n').flatMap((line, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...words(line)]);
    return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
  }) };
}
/** The text on the page as it is saved: gaps numbered in the order they stand, and their sentences in that order. */
export function packSaved(kind: PackKind, doc: JSONContent): { text: string; removed: string[] } {
  const removed: string[] = [];
  const inline = (nodes: JSONContent[] = []) => {
    let out = '', hit = '';
    const close = () => { const w = hit.trim(); out += w ? hit.replace(w, () => `{{${w}}}`) : hit; hit = ''; };
    for (const n of nodes) {
      if (n.marks?.some((m) => m.type === 'packHit')) { hit += n.text ?? ''; continue; }
      close();
      if (n.type === 'packGap') { removed.push(String(n.attrs?.sentence ?? '')); out += `{{${removed.length}}}`; }
      else out += n.type === 'hardBreak' ? '\n' : n.text ?? '';
    }
    close();
    return out;
  };
  return { text: (doc.content ?? []).map((p) => inline(p.content)).join(kind === 'gapped' ? '\n\n' : '\n'), removed };
}

/** The words chosen, without the spaces at their ends; null where they can't be one gap or one mark. */
function chosen(editor: Editor): { from: number; to: number; words: string } | null {
  const { from, to, $from, $to } = editor.state.selection;
  if (from === to || !$from.sameParent($to) || editor.state.selection instanceof NodeSelection) return null;
  const raw = editor.state.doc.textBetween(from, to, '', '\u0000');
  if (!raw.trim() || raw.includes('\u0000') || /[{}]/.test(raw)) return null;
  const start = from + (raw.length - raw.trimStart().length);
  return { from: start, to: start + raw.trim().length, words: raw.trim() };
}

export function PackText(p: NodeViewProps) {
  const { node, editor: outer, getPos, selected } = p;
  const { classId } = useEditorClass();
  const kind = node.attrs.kind as 'gapped' | 'highlight', id = String(node.attrs.id ?? '');
  const d: Data = node.attrs.data ?? newPackData(kind);
  const text = String(d.text ?? '');
  const latest = useRef({ d, attrs: node.attrs, update: p.updateAttributes });
  latest.current = { d, attrs: node.attrs, update: p.updateAttributes };
  const sent = useRef('');
  const sign = (t: string, removed: string[]) => JSON.stringify([t, removed]);
  const inText = (removed: string[]) => removed.filter((_, i) => text.includes(`{{${i + 1}}}`));
  // Sentences an older lesson has with no gap in the text: they are kept, after the ones that have one.
  const loose = useRef<string[]>([]);
  const choose = () => {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const sel = outer.state.selection;
    if (!(sel instanceof NodeSelection && sel.from === pos)) outer.view.dispatch(outer.state.tr.setSelection(NodeSelection.create(outer.state.doc, pos)));
  };
  const inner = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false, bold: false, italic: false, strike: false, history: false }),
      Placeholder.configure({ placeholder: kind === 'gapped' ? 'Write or paste the text here.' : 'Write or paste the text here. Then select the words learners should find.' }),
      GapChip, HitMark,
    ],
    content: packDoc(kind, text, d.removed),
    editorProps: {
      attributes: { 'aria-label': 'The text learners read', role: 'textbox', 'aria-multiline': 'true' },
      transformPastedHTML: (html) => html.replace(/<(?!\/?(p|br|div)\b)[^>]+>/gi, ''),
      handleKeyDown: (_, e) => {
        // The lesson's own Undo and Redo: what is typed here is part of the lesson.
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
        const k = e.key.toLowerCase();
        if (k === 'z' || k === 'y') { e.preventDefault(); if (k === 'y' || e.shiftKey) outer.commands.redo(); else outer.commands.undo(); return true; }
        return false;
      },
    },
    onFocus: choose,
    onUpdate: ({ editor }) => {
      const saved = packSaved(kind, editor.getJSON()), now = latest.current;
      const removed = kind === 'gapped' ? [...saved.removed, ...loose.current] : undefined;
      sent.current = sign(saved.text, saved.removed);
      now.update({ data: { ...now.d, text: saved.text, ...(removed ? { removed } : {}) }, ...(removed ? { richWords: keepRichWords(now.attrs, 'sent', [...removed, ...(now.d.extras ?? [])]) } : {}) });
    },
  });
  // Changed from outside (Undo, a sentence rewritten in the settings, a colleague): show it.
  useEffect(() => {
    if (!inner || inner.isDestroyed) return;
    const removed: string[] = kind === 'gapped' ? d.removed ?? [] : [];
    loose.current = kind === 'gapped' ? removed.filter((s, i) => s.trim() && !text.includes(`{{${i + 1}}}`)) : [];
    const mine = packSaved(kind, inner.getJSON());
    if (sign(text, inText(removed)) === sent.current || sign(text, inText(removed)) === sign(mine.text, mine.removed)) return;
    const { from, to } = inner.state.selection;
    inner.commands.setContent(packDoc(kind, text, removed), false);
    const end = inner.state.doc.content.size;
    inner.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
    sent.current = '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inner, text, JSON.stringify(d.removed ?? [])]);

  // Each gap shows its number, and the letter of the sentence that goes there, as learners will write it.
  const learner = useMemo(() => (kind === 'gapped' ? splitPack('gapped', d, id) : null), [kind, d, id]);
  const options: string[] = learner?.pub.options ?? [], map: number[] = learner?.key?.map ?? [];
  useEffect(() => {
    inner?.view.dom.querySelectorAll('.pq-gslot').forEach((el, i) => {
      el.children[0].textContent = String(i + 1);
      el.children[1].textContent = map[i] >= 0 ? 'ABCDEFGHIJKLMNOP'[map[i]] : '';
    });
  });

  // What the button in the settings does, and when it can.
  useEffect(() => {
    if (!inner) return;
    const act = () => {
      const c = chosen(inner);
      if (kind === 'highlight') {
        if (inner.isActive('packHit')) inner.chain().focus().extendMarkRange('packHit').unsetMark('packHit').run();
        else if (c) inner.chain().focus().setTextSelection(c).setMark('packHit').setTextSelection(c.to).run();
      } else if (c) inner.chain().focus().insertContentAt({ from: c.from, to: c.to }, { type: 'packGap', attrs: { sentence: c.words } }).run();
    };
    const back = (i: number) => {
      let n = -1;
      inner.state.doc.descendants((g, pos) => {
        if (g.type.name !== 'packGap' || ++n !== i) return;
        const words = String(g.attrs.sentence);
        inner.view.dispatch(words ? inner.state.tr.replaceWith(pos, pos + 1, inner.schema.text(words)) : inner.state.tr.delete(pos, pos + 1));
      });
    };
    // Only the text that is on the page speaks for the item: while a task changes from reading to writing there are two.
    const say = () => inner.view.dom.isConnected && setPackWriting({ id, from: latest, ready: !!chosen(inner), marked: kind === 'highlight' && inner.isActive('packHit'), act, back });
    const soon = selected ? requestAnimationFrame(say) : 0;
    inner.on('selectionUpdate', say); inner.on('update', say);
    return () => { cancelAnimationFrame(soon); inner.off('selectionUpdate', say); inner.off('update', say); };
  }, [inner, id, kind, selected]);
  useEffect(() => () => setPackWriting(null, latest), []);

  const n = numberFromDecorations(p.decorations);
  const example = !!node.attrs.example;
  const number = example ? <span className="q-num">0</span> : n && !n.qnListed && <span className="q-num">{n.qnN}</span>;
  const extras = options.length - map.length;
  return (
    <NodeViewWrapper className={'ar-rest ar-lesson pq-write' + (selected ? ' is-selected' : '')} contentEditable={false} data-kind={kind} onMouseDown={(e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('.ProseMirror .ProseMirror')) { e.preventDefault(); choose(); } }}>
      <div className={'pq-write-in' + (example ? ' example-block' : '')}>
        {example && <span className="ex-tag">Example</span>}
        {kind === 'gapped'
          ? <span className="pq-instr-line">{number}<span className="hint">{gapsHint(extras)}</span></span>
          : <p className="pq-instr">{number}{String(d.instruction ?? '')}</p>}
        <EditorContent editor={inner} className={kind === 'gapped' ? 'pq-gapped-text' : 'pq-hl-text'} />
        {options.length > 0 && <ol className="pq-options">{options.map((o, i) => <li key={i}><span className="pq-option"><span className="letter">{'ABCDEFGHIJKLMNOP'[i]}</span><span><ListWords attrs={node.attrs} list="sent" text={o} classId={classId} /></span></span></li>)}</ol>}
      </div>
    </NodeViewWrapper>
  );
}
