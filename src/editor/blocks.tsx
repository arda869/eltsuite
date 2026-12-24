import { justPasted } from './justPasted';
import { RowRemove } from './rowKeys';
import { NSelect } from '../components/Select';
import { withRest } from './AtRest';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../lib/tasks';
import { updateKeep } from './keepSelected';
import { registerElement, type ElementProps } from './elementKinds';
import { RichAttrField, RichWordField } from './RichAttrField';
import { keepRichWords } from './richWords';
import { ElementPanel, PHint, PNotes, PRichList } from './ElementPanel';
import { CAMBRIDGE, criteriaOf, GENRES, genreLabel, maxOf, type Criterion } from '../lib/rubric';

const LETTERS = 'abcdefghijklmnop';

// Drag-and-drop gap (word from the word bank) -----------------------------------------

function DropGapView(p: NodeViewProps) {
  const { node, selected } = p;
  // Like a gap: the word is typed in the gap itself; a new one is ready to type in.
  const [fresh, setFresh] = useState(!node.attrs.answer && !justPasted());
  const [focused, setFocused] = useState(false);
  const editing = selected || fresh || focused;
  const [value, setValue] = useState<string>(node.attrs.answer ?? '');
  useEffect(() => {
    if (!focused) setValue(node.attrs.answer ?? '');
  }, [node.attrs.answer, focused]);
  const input = useRef<HTMLInputElement>(null);
  const clicked = useRef(false);
  useEffect(() => {
    if (!editing) return;
    const t = window.setTimeout(() => {
      if ((fresh || clicked.current) && input.current && document.activeElement !== input.current) input.current.focus();
      clicked.current = false;
    }, 20);
    return () => window.clearTimeout(t);
  }, [editing, fresh]);
  const commit = (v: string) => v.trim() !== (node.attrs.answer ?? '') && updateKeep(p, { answer: v.trim() });
  return (
    <NodeViewWrapper as="span" className={'gap-node drop-node' + (selected ? ' is-selected' : '')}>
      {editing ? (
        // With its word already there it keeps its size and place while the word is typed (as a gap does).
        <span className={'drop-chip is-editing' + (!fresh && node.attrs.answer ? ' keeps-size' : '') + (node.attrs.example ? ' is-example' : '')} contentEditable={false}>
          {!fresh && !!node.attrs.answer && <span className="gap-under" aria-hidden="true">{value || '\u00a0'}</span>}
          <input
            ref={input}
            className="gap-in"
            value={value}
            size={Math.max(6, value.length + 1)}
            aria-label="The word that goes here"
            enterKeyHint="done"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
            placeholder="word"
            onFocus={() => setFocused(true)}
            onBlur={() => { commit(value); setFocused(false); setFresh(false); }}
            onChange={(e) => { setValue(e.target.value); commit(e.target.value); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit(value);
                setFresh(false);
                const pos = p.getPos();
                if (typeof pos === 'number') p.editor.chain().focus().setTextSelection(pos + node.nodeSize).run();
              }
              if (e.key !== 'Escape') e.stopPropagation();
            }}
          />
        </span>
      ) : (
        <span className={'drop-chip' + (node.attrs.answer ? '' : ' empty') + (node.attrs.example ? ' is-example' : '')} contentEditable={false} onMouseDown={() => { clicked.current = true; }} title="Word from the word bank: click to type it">
          {node.attrs.answer || 'word'}
        </span>
      )}
    </NodeViewWrapper>
  );
}

// The words that don't belong, kept on the task's word bank. Drag-and-drop gaps and the bank show the same box.
function ExtraWords({ editor }: { editor: ElementProps['editor'] }) {
  let at = -1;
  let extras: string[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (at < 0 && n.type.name === 'wordbank') {
      at = pos;
      extras = n.attrs.extras ?? [];
    }
  });
  if (at < 0) return <PHint>This task has no word bank. Add one from the Add window, and its words will come from the gaps.</PHint>;
  const bank = editor.state.doc.nodeAt(at);
  return (
    <PRichList
      label="Extra words in the word bank"
      list="word"
      attrs={bank?.attrs ?? {}}
      parts={extras}
      placeholder="Words that don’t belong, separated by commas"
      set={(v, richWords) => {
        const n = editor.state.doc.nodeAt(at);
        if (n?.type.name === 'wordbank') editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...n.attrs, extras: v, richWords }));
      }}
    />
  );
}

registerElement('dropgap', {
  name: 'Drag-and-drop gap',
  example: true,
  noAnswer: true,
  Panel: ({ editor, node, update }) => (
    <ElementPanel
      answer={
        <>
          <PHint>{node.attrs.example ? 'An example: the word is shown in the gap and isn’t in the word bank.' : 'Type the word in the gap. It goes into the word bank by itself.'}</PHint>
          <ExtraWords editor={editor} />
        </>
      }
      help={<PNotes attrs={node.attrs} update={update} />}
    />
  ),
});

export const DropGap = Node.create({
  name: 'dropgap',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, answer: { default: '' }, hint: { default: '' }, feedback: { default: '' }, example: { default: false } }),
  parseHTML: () => [{ tag: 'span[data-dropgap]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-dropgap': '' })],
  addNodeView: () => ReactNodeViewRenderer(DropGapView),
});

// Word bank -------------------------------------------------------------------------

function WordBankView(props: NodeViewProps) {
  const { node, editor } = props;
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    editor.on('update', f);
    return () => {
      editor.off('update', f);
    };
  }, [editor]);
  const answers: string[] = [];
  editor.state.doc.descendants((n) => {
    if (n.type.name === 'dropgap' && n.attrs.answer) answers.push(n.attrs.answer);
  });
  const extras: string[] = node.attrs.extras ?? [];
  // The bank shows its words as learners see them; extra words are added in its Settings.
  return (
    <NodeViewWrapper className="block-node" contentEditable={false}>
      <div className="bank-preview">
        {answers.map((w, i) => (
          <span key={'a' + i} className="bank-chip">
            {w}
          </span>
        ))}
        {extras.map((w, i) => (
          <span key={'e' + i} className="bank-chip extra">
            {w}
          </span>
        ))}
        {answers.length === 0 && <span className="hint">Add drag-and-drop gaps to the text; their words appear here.</span>}
      </div>
    </NodeViewWrapper>
  );
}

registerElement('wordbank', {
  name: 'Word bank',
  Panel: ({ editor }) => <ElementPanel answer={<><ExtraWords editor={editor} /><PHint>Learners see these words in alphabetical order.</PHint></>} />,
});

export const WordBank = Node.create({
  name: 'wordbank',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ extras: { default: [] } }),
  parseHTML: () => [{ tag: 'div[data-wordbank]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-wordbank': '' })],
  addNodeView: () => ReactNodeViewRenderer(WordBankView),
});

// Matching ----------------------------------------------------------------------------

type Pair = { left: string; right: string };

function MatchView(props: NodeViewProps) {
  const { node, updateAttributes } = props;
  const pairs: Pair[] = node.attrs.pairs ?? [];
  const extras: string[] = node.attrs.extras ?? [];
  const setPair = (i: number, patch: Partial<Pair>, richWords: unknown) => updateAttributes({ pairs: pairs.map((p, k) => (k === i ? { ...p, ...patch } : p)), richWords });
  // A pair taken away takes its words' marks with it (unless other parts have the same words).
  const removePair = (i: number) => {
    const next = pairs.filter((_, k) => k !== i);
    updateAttributes({ pairs: next, richWords: keepRichWords({ richWords: keepRichWords(node.attrs, 'left', next.map((p) => p.left)) }, 'right', [...next.map((p) => p.right), ...extras]) });
  };
  return (
    <NodeViewWrapper className="block-node q-block" style={{ ['--rows' as string]: Math.max(1, pairs.length) }} contentEditable={false}>
      <div className="match-edit" data-rows>
        {pairs.map((p, i) => (
          <div key={i} className="match-row" data-row>
            <span className="match-n">{i + 1}</span>
            <RichWordField attrs={node.attrs} list="left" text={p.left} others={pairs.filter((_, k) => k !== i).map((x) => x.left)} className="match-in" label={`Pair ${i + 1}, left side`} placeholder="Left side" set={(words, richWords) => setPair(i, { left: words }, richWords)} />
            <span className="match-arrow" aria-hidden="true">
              →
            </span>
            {/* A match typed that is also an extra option stops being an extra one when you leave it. */}
            <span className="match-in-wrap" onBlur={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as globalThis.Node)) return;
              const option = extras.findIndex((value) => value === p.right.trim());
              if (option >= 0) updateAttributes({ extras: extras.filter((_, index) => index !== option) });
            }}>
              <RichWordField attrs={node.attrs} list="right" text={p.right} others={[...pairs.filter((_, k) => k !== i).map((x) => x.right), ...extras]} className="match-in" label={`Pair ${i + 1}, its match`} placeholder="Its match"
                set={(words, richWords) => setPair(i, { right: words }, richWords)}
                onKey={(e) => {
                  if (e.key !== 'Enter' || e.shiftKey) return false;
                  e.preventDefault();
                  updateAttributes({ pairs: [...pairs.slice(0, i + 1), { left: '', right: '' }, ...pairs.slice(i + 1)] });
                  return true;
                }} />
            </span>
            <RowRemove name="pair" disabled={pairs.length <= 2} onRemove={() => removePair(i)} />
          </div>
        ))}
        <button type="button" className="btn link small" data-row-add style={{ alignSelf: 'flex-start' }} onClick={() => updateAttributes({ pairs: [...pairs, { left: '', right: '' }] })}>
          + Add pair
        </button>
      </div>
      <span className="hint">Write the pairs in the right order. Learners see the right side shuffled.</span>
    </NodeViewWrapper>
  );
}

registerElement('match', {
  name: 'Matching',
  example: true,
  noAnswer: true,
  Panel: ({ node, update }) => (
    <ElementPanel
      answer={<PRichList label="Extra right-side options" list="right" attrs={node.attrs} parts={(node.attrs.extras ?? []) as string[]} others={((node.attrs.pairs ?? []) as Pair[]).map((p) => p.right)} placeholder="Options or distractors, separated by commas" set={(v, richWords) => update({ extras: v, richWords })} />}
      help={<PNotes attrs={node.attrs} update={update} />}
    />
  ),
});

export const Match = Node.create({
  name: 'match',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: null },
    pairs: { default: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }] },
    extras: { default: [] },
    hint: { default: '' },
    feedback: { default: '' },
    example: { default: false },
  }),
  parseHTML: () => [{ tag: 'div[data-match]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-match': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(MatchView, 'Matching')),
});

// Word order -----------------------------------------------------------------------------

function OrderView(props: NodeViewProps) {
  const { node, updateAttributes } = props;
  const sentence: string = node.attrs.sentence ?? '';
  return (
    <NodeViewWrapper className="block-node q-block" contentEditable={false}>
      <input className="mcq-prompt" value={sentence} placeholder="Type the correct sentence, for example: I have never been to Japan." aria-label="The correct sentence" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => updateAttributes({ sentence: e.target.value })} />
      <span className="hint">Learners see the words shuffled and put them back in order.</span>
    </NodeViewWrapper>
  );
}

registerElement('order', {
  name: 'Word order',
  example: true,
  noAnswer: true,
  Panel: ({ node, update }) => <ElementPanel help={<PNotes attrs={node.attrs} update={update} />} />,
});

export const Order = Node.create({
  name: 'order',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, sentence: { default: '' }, hint: { default: '' }, feedback: { default: '' }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-order]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-order': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(OrderView, 'Word order')),
});

// Long answer ------------------------------------------------------------------------------

function WritingView(props: NodeViewProps) {
  const { node, updateAttributes } = props;
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.min(2000, parseInt(v, 10) || 0)));
  return (
    <NodeViewWrapper className="block-node q-block" contentEditable={false}>
      <div className="writing-edit">
        <label className="inline-field small-field">
          Minimum words
          <input aria-label="Fewest words" inputMode="numeric" value={node.attrs.minWords ?? ''} placeholder="80" onChange={(e) => updateAttributes({ minWords: num(e.target.value) })} />
        </label>
        <label className="inline-field small-field">
          Maximum words
          <input aria-label="Most words" inputMode="numeric" value={node.attrs.maxWords ?? ''} placeholder="No limit" onChange={(e) => updateAttributes({ maxWords: num(e.target.value) })} />
        </label>
      </div>
      <div className="writing-edit">
        <label className="check-row">
          <input type="checkbox" checked={!!node.attrs.rich} onChange={() => updateAttributes({ rich: !node.attrs.rich })} />
          Formatting (bold, italics, lists)
        </label>
        <label className="check-row">
          <input type="checkbox" checked={!!node.attrs.spellcheck} onChange={() => updateAttributes({ spellcheck: !node.attrs.spellcheck })} />
          Spell check
        </label>
        {!criteriaOf(node.attrs) && (
          <label className="check-row">
            Marked out of
            <input inputMode="numeric" style={{ width: 44 }} value={node.attrs.points ?? 5} onChange={(e) => updateAttributes({ points: Math.max(1, Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 1)) })} />
          </label>
        )}
      </div>
      <div className="writing-edit">
        <label className="check-row">
          Type of writing
          <NSelect value={node.attrs.genre ?? ''} onChange={(e) => updateAttributes({ genre: e.target.value })}>
            <option value="">Any</option>
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {genreLabel(g)}
              </option>
            ))}
          </NSelect>
        </label>
        <label className="check-row">
          Marking scale
          <NSelect
            value={node.attrs.rubric ?? 'none'}
            onChange={(e) => {
              const r = e.target.value;
              const crit = r === 'cambridge' ? CAMBRIDGE : r === 'custom' ? (node.attrs.criteria?.length ? node.attrs.criteria : [{ name: 'Ideas', max: 5 }, { name: 'Language', max: 5 }]) : null;
              updateAttributes({ rubric: r, ...(r === 'custom' ? { criteria: crit } : {}), ...(crit ? { points: maxOf(crit) } : {}) });
            }}
          >
            <option value="none">One mark</option>
            <option value="cambridge">Cambridge-style (4 × 0–5)</option>
            <option value="custom">My own criteria</option>
          </NSelect>
        </label>
      </div>
      {node.attrs.rubric === 'custom' && (
        <div className="rubric-edit" data-rows>
          {(node.attrs.criteria ?? []).map((c: Criterion, i: number) => (
            <span key={i} className="pq-line" data-row>
              <input value={c.name} placeholder="Criterion, for example: Task achievement" aria-label={`Criterion ${i + 1}`} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => { const next = node.attrs.criteria.map((x: Criterion, k: number) => (k === i ? { ...x, name: e.target.value } : x)); updateAttributes({ criteria: next }); }} />
              <span className="hint">0 to</span>
              <input inputMode="numeric" aria-label={`Points for criterion ${i + 1}`} style={{ width: 44 }} value={c.max} onChange={(e) => { const next = node.attrs.criteria.map((x: Criterion, k: number) => (k === i ? { ...x, max: Math.max(1, Math.min(20, Number(e.target.value.replace(/\D/g, '')) || 1)) } : x)); updateAttributes({ criteria: next, points: maxOf(next) }); }} />
              <RowRemove name="criterion" disabled={node.attrs.criteria.length <= 1} onRemove={() => { const next = node.attrs.criteria.filter((_: Criterion, k: number) => k !== i); updateAttributes({ criteria: next, points: maxOf(next) }); }} />
            </span>
          ))}
          <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => { const next = [...(node.attrs.criteria ?? []), { name: '', max: 5 }]; updateAttributes({ criteria: next, points: maxOf(next) }); }}>
            + Criterion
          </button>
        </div>
      )}
      {criteriaOf(node.attrs) && <span className="hint">Marked out of {maxOf(criteriaOf(node.attrs)!)}: {criteriaOf(node.attrs)!.map((c) => c.name).join(', ')}.</span>}
      <div className="inline-field" style={{ alignItems: 'flex-start' }}>
        <span aria-hidden="true">Model answer</span>
        <RichAttrField attrs={node.attrs} field="model" update={updateAttributes} className="el-field-box" label="Model answer" placeholder="Optional. Learners see it after you mark their writing." />
      </div>
      <span className="hint">You mark long answers yourself. They don’t count towards the automatic score.</span>
    </NodeViewWrapper>
  );
}

// Long answers are always marked by you, so they don't offer “No correct answer”.
registerElement('writing', { name: 'Long answer', example: true, noAnswer: (n) => !!n.attrs.noCorrectAnswer });

export const Writing = Node.create({
  name: 'writing',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, minWords: { default: null }, maxWords: { default: null }, model: { default: '' }, rich: { default: false }, spellcheck: { default: false }, points: { default: 5 }, genre: { default: '' }, rubric: { default: 'none' }, criteria: { default: [] }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-writing]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-writing': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(WritingView, 'Long answer')),
});

// Column break (for two-column layouts) ------------------------------------------------------

function ColumnBreakView({ selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={'column-break' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <span>Next column</span>
    </NodeViewWrapper>
  );
}
registerElement('columnBreak', { name: 'Next column' });

export const ColumnBreak = Node.create({
  name: 'columnBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML: () => [{ tag: 'div[data-column-break]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-column-break': '' })],
  addNodeView: () => ReactNodeViewRenderer(ColumnBreakView),
});

export const newDropGap = () => ({ type: 'dropgap', attrs: { id: newId(), answer: '' } });
export const newWordBank = () => ({ type: 'wordbank', attrs: { extras: [] } });
export const newMatch = () => ({ type: 'match', attrs: { id: newId(), pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }], extras: [] } });
export const newOrder = () => ({ type: 'order', attrs: { id: newId(), sentence: '' } });
export const newWriting = () => ({ type: 'writing', attrs: { id: newId(), minWords: null, maxWords: null, model: '', rich: false, spellcheck: false } });
export const newColumnBreak = () => ({ type: 'columnBreak' });
export { LETTERS };
