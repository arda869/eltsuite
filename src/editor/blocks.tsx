import { FeedbackChoice } from '../feedback/FeedbackChoice';
import { cleanFeedback, newFeedback } from '../../functions/ai/feedback-choice.js';
import { AREAS, writeOf } from '../tools/model';
import { feedbackAttrs } from '../tools/nodes';
import { SavedFiles } from '../tools/SavedFiles';
import { taskFrom } from '../tools/toLesson';
import type { SharedDoc } from '../lib/sharedDocs';
import { justPasted } from './justPasted';
import { RowRemove } from './rowKeys';
import { withRest } from './AtRest';
import { WRITE_FIRST } from './emptyQuestion';
import { onPhone } from '../lib/useMedia';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type JSONContent, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../lib/tasks';
import { updateKeep } from './keepSelected';
import { registerElement, type ElementProps } from './elementKinds';
import { RichWordField } from './RichAttrField';
import { keepRichWords } from './richWords';
import { ElementPanel, PCheck, PFold, PHint, PNotes, PRich, PRichList, PRow, PRows, PSelect, PStep } from './ElementPanel';
import { CAMBRIDGE, criteriaOf, GENRES, genreLabel, maxOf, type Criterion } from '../lib/rubric';
import './element-bar.css';
import './element-tab.css';
import '../communicative/card-editor.css';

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
    <NodeViewWrapper as="span" className={'gap-node drop-node' + (selected ? ' is-selected' : '') + (node.attrs.example ? ' is-example' : '')}>
      {editing ? (
        // With its word already there it keeps its size and place while the word is typed (as a gap does).
        <span className={'drop-chip is-editing' + (!fresh && node.attrs.answer ? ' keeps-size' : '') + (node.attrs.example ? ' is-example' : '')} contentEditable={false}>
          {!fresh && !!node.attrs.answer && <span className="gap-under" aria-hidden="true">{value || '\u00a0'}</span>}
          <input
            ref={input}
            className="gap-in"
            value={value}
            size={Math.max(6, value.length + 1)}
            aria-label="Correct word"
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
  if (at < 0) return <PHint>This task has no word bank. Add one from the Add window, and it will use the words from your gaps.</PHint>;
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
  name: 'Gap',
  example: true,
  noAnswer: true,
  Panel: ({ editor, node, update }) => (
    <ElementPanel
      answer={
        <>
          <PHint>{node.attrs.example ? 'An example: learners see the word in the gap, and it isn’t in the word bank.' : 'Type the word in the gap. It’s added to the word bank.'}</PHint>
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
        {answers.length === 0 && <span className="hint">Add drag-and-drop gaps to the text and their words will appear here.</span>}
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
      <span className="hint">Write the correct pairs. Learners see the right side shuffled.</span>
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
  addNodeView: () => ReactNodeViewRenderer(withRest(MatchView, 'Matching', { empty: (n) => (n.attrs.pairs.some((x: { left: string; right: string }) => (x.left + x.right).trim()) ? '' : onPhone() ? 'Nothing to match yet. Tap Settings to write the pairs.' : WRITE_FIRST.match) })),
});

// Word order -----------------------------------------------------------------------------

function OrderView(props: NodeViewProps) {
  const { node, updateAttributes } = props;
  const sentence: string = node.attrs.sentence ?? '';
  return (
    <NodeViewWrapper className="block-node q-block" contentEditable={false}>
      <input className="mcq-prompt" value={sentence} placeholder="Type the correct sentence, for example: I have never been to Japan." aria-label="The correct sentence" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => updateAttributes({ sentence: e.target.value })} />
      <span className="hint">Learners see the words shuffled and put them in order.</span>
    </NodeViewWrapper>
  );
}

registerElement('order', {
  name: 'Put in order',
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
  addNodeView: () => ReactNodeViewRenderer(withRest(OrderView, 'Put in order', { empty: (n) => (String(n.attrs.sentence).trim() ? '' : onPhone() ? 'Nothing to put in order yet. Tap Settings to write the sentence.' : WRITE_FIRST.order) })),
});

// Long answer ------------------------------------------------------------------------------

const MARKED = [['none', 'One mark for the whole text'], ['cambridge', 'Cambridge-style, 4 × 5'], ['custom', 'My own criteria']] as const;
type WritingForm = { attrs: Record<string, any>; update: (p: Record<string, unknown>) => void; /** Puts what learners read above the writing. */ before?: (content: JSONContent[]) => void }; // eslint-disable-line @typescript-eslint/no-explicit-any
function WritingSettings({ attrs, update, before }: WritingForm) {
  const gets = cleanFeedback(attrs.getsBack), [saved, setSaved] = useState(false);
  const use = async (d: SharedDoc) => {
    setSaved(false);
    const w = writeOf(d.tool), made = await taskFrom('write', d.title, d.tool, 'write', async (src) => (src?.startsWith('media:') ? undefined : src));
    before?.((made.content.content ?? []).filter((n) => n.type !== 'writing').slice(0, -1));
    update({ minWords: w.minWords, ...feedbackAttrs(w.feedback) });
  };
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.min(2000, parseInt(v, 10) || 0)));
  const criteria: Criterion[] = attrs.criteria ?? [];
  const setCriteria = (next: Criterion[]) => update({ criteria: next, points: maxOf(next) });
  const all = criteriaOf(attrs);
  const total = all ? maxOf(all) : Number(attrs.points ?? 5);
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PSelect label="Kind of text" value={(attrs.genre ?? '') as string} options={[['', 'Any'], ...GENRES.map((g) => [g, genreLabel(g)] as const)]} set={(v) => update({ genre: v })} />
        <div className="el-field">
          <span className="el-label">Number of words</span>
          <span className="el-range"><input inputMode="numeric" aria-label="Fewest words" placeholder="Any" value={attrs.minWords ?? ''} onChange={(e) => update({ minWords: num(e.target.value) })} />to<input inputMode="numeric" aria-label="Most words" placeholder="Any" value={attrs.maxWords ?? ''} onChange={(e) => update({ maxWords: num(e.target.value) })} /></span>
        </div>
      </div></section>
      {before && <section className="el-sec"><div className="el-sec-body"><button type="button" className="btn small-btn el-wide" onClick={() => setSaved(true)}>Use one of my writing tasks…</button></div></section>}
      {saved && <SavedFiles kinds={['write']} title="Your writing tasks" onClose={() => setSaved(false)} onPick={(d) => void use(d)} />}
      <section className="el-sec" aria-label="Marking"><div className="el-sec-body">
        {gets ? <FeedbackChoice kind="write" areas={AREAS.write} value={gets} onChange={(f) => update(feedbackAttrs(f))} /> : <>
        <PSelect label="Marking criteria" aria="Marking scale" value={(attrs.rubric ?? 'none') as string} options={MARKED} set={(r) => {
          const crit = r === 'cambridge' ? CAMBRIDGE : r === 'custom' ? (criteria.length ? criteria : [{ name: 'Ideas', max: 5 }, { name: 'Language', max: 5 }]) : null;
          update({ rubric: r, ...(r === 'custom' ? { criteria: crit } : {}), ...(crit ? { points: maxOf(crit) } : {}) });
        }} />
        {attrs.rubric === 'custom' && (
          <PRows label="Your criteria, and the marks for each" add="Add a criterion" onAdd={() => setCriteria([...criteria, { name: '', max: 5 }])}>
            {criteria.map((c, i) => (
              <PRow key={i} name="criterion" fixed={criteria.length <= 1} onRemove={() => setCriteria(criteria.filter((_, k) => k !== i))}>
                <span className="el-crit">
                  <span><input aria-label={`Criterion ${i + 1}`} value={c.name} placeholder="Ideas" onChange={(e) => setCriteria(criteria.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} /></span>
                  <span className="is-n"><input aria-label={`Points for criterion ${i + 1}`} inputMode="numeric" value={c.max} onChange={(e) => setCriteria(criteria.map((x, k) => (k === i ? { ...x, max: Math.max(1, Math.min(20, Number(e.target.value.replace(/\D/g, '')) || 1)) } : x)))} /></span>
                </span>
              </PRow>
            ))}
          </PRows>
        )}
        {all ? <PHint>{attrs.rubric === 'custom' ? '' : `${all.map((c) => c.name).filter(Boolean).join(', ')}: `}{total} marks in all.</PHint>
          : <div className="el-field"><span className="el-label">Marks</span><PStep value={String(total)} less="One mark fewer" more="One mark more" down={total > 1 ? () => update({ points: total - 1 }) : undefined} up={total < 100 ? () => update({ points: total + 1 }) : undefined} /></div>}
        <button type="button" className="btn small-btn el-wide" onClick={() => update(feedbackAttrs(newFeedback()))}>Choose the feedback learners get</button></>}
        <PCheck on={!!attrs.example} tip="Learners see the model answer, and it isn’t marked" set={(v) => update({ example: v })}>This is an example, so it isn’t marked</PCheck>
        {!!attrs.noCorrectAnswer && <PCheck on set={(v) => update({ noCorrectAnswer: v })}>No correct answer</PCheck>}
      </div></section>
      <PFold title="Model answer" now={String(attrs.model ?? '').trim() ? 'Added' : 'None'}>
        <PRich label="Learners see it after you mark their writing" name="model answer" field="model" attrs={attrs} update={update} placeholder="Dear Mrs Hall, …" />
      </PFold>
      <PFold title="While they write" now={[attrs.rich && 'formatting', attrs.spellcheck && 'spell check'].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()) || 'No help'}>
        <PCheck on={!!attrs.rich} set={(v) => update({ rich: v })}>Bold, italics and lists</PCheck>
        <PCheck on={!!attrs.spellcheck} set={(v) => update({ spellcheck: v })}>Spell check</PCheck>
      </PFold>
    </>
  );
}
function WritingView({ node, updateAttributes }: NodeViewProps) {
  return <NodeViewWrapper className="block-node q-block" contentEditable={false}><div className="el-panel"><WritingSettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
}

// Long answers are always marked by you, so they don't offer “No correct answer”. The task shows what learners
// see; how long it is and how it is marked are in its settings.
registerElement('writing', { name: 'Writing', example: true, noAnswer: (n) => !!n.attrs.noCorrectAnswer, placesFlags: true, Panel: ({ node, update, editor, pos }) => <WritingSettings attrs={node.attrs} update={update} before={(content) => void editor.commands.insertContentAt(pos, content)} /> });

export const Writing = Node.create({
  name: 'writing',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, minWords: { default: null }, maxWords: { default: null }, model: { default: '' }, rich: { default: false }, spellcheck: { default: false }, points: { default: 5 }, genre: { default: '' }, rubric: { default: 'none' }, criteria: { default: [] }, getsBack: { default: null }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-writing]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-writing': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(WritingView, 'Writing', { ownPanel: true })),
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
