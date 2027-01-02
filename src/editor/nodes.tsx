import { useFitGap } from '../pdf/fitWords';
import { tapWords } from '../lib/tapWords';
import { E, T, lessMotion } from '../lib/motion';
import { justPasted } from './justPasted';
import { withRest } from './AtRest';
import { BlockMenu } from './BlockMenu';
import { useEditorClass } from './context';
import { InputRule, mergeAttributes, Node } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../lib/tasks';
import { makePattern } from '../components/LetterGap';
import { updateKeep } from './keepSelected';
import { dressCard, nodeAtSafe, noClickAfter, stillCopy } from './liftDrag';
import { zoomOf } from '../lib/zoom';
import { BAR_EDITORS, elementKind, registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PField, PHint, PNotes, PRich } from './ElementPanel';
import { RichAttrField } from './RichAttrField';
import { movedOption, shiftRichList } from './richWords';
import { openMenuAt } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { AttrWords } from '../communicative/richText';
import { addGapAfter, gapToText, looksLikeSentence, wordBoxForGaps } from './gapQuick';
import './element-bar.css';
import './element-tab.css';
import '../communicative/card-editor.css';
import { keyAnswers } from '../lib/questions';

const LETTERS = 'abcdefghij';

// Six-dot handle used for everything that can be dragged (tasks, sections, questions).
export const DOTS = (
  <svg className="dots6" width="8" height="13" viewBox="0 0 8 13" aria-hidden="true">
    {[0, 1].map((c) => [0, 1, 2].map((r) => <circle key={c + '' + r} cx={1.5 + c * 5} cy={1.5 + r * 5} r="1.5" fill="currentColor" />))}
  </svg>
);

// Moves an inline item (a gap, a choice, a word) with the pointer, so it can go anywhere in a line, not
// only between lines. A press that doesn't move selects the item and runs `onClick`.
export function dragInline(editor: NodeViewProps['editor'], from: number, e: { clientX: number; clientY: number; /** Already moving. */ now?: boolean }, onClick: () => void) {
    const node = nodeAtSafe(editor.state.doc, from);
    const dom = editor.view.nodeDOM(from);
    if (!node || !(dom instanceof HTMLElement)) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moving = false;
    let target: number | null = null;
    const caret = document.createElement('div');
    caret.className = 'drag-caret';
    const ghost = document.createElement('div');
    ghost.className = 'drag-card is-inline';
    const start = () => {
      moving = true;
      dressCard(ghost, editor.view, stillCopy(dom));
      (ghost.firstElementChild as HTMLElement).style.zoom = String(zoomOf(editor.view.dom));
      document.body.append(caret, ghost);
      document.body.classList.add('is-dragging-inline');
      dom.animate([{ opacity: 0.3 }, { opacity: 0.3 }], { duration: 1, fill: 'forwards', id: 'lifted' });
    };
    const move = (ev: { clientX: number; clientY: number }) => {
      if (!moving && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moving) start();
      ghost.style.transform = `translate(${ev.clientX + 10}px, ${ev.clientY + 8}px)`;
      const hit = editor.view.posAtCoords({ left: ev.clientX, top: ev.clientY });
      if (!hit) return;
      const $p = editor.state.doc.resolve(hit.pos);
      if (!$p.parent.inlineContent || (hit.pos >= from && hit.pos <= from + node.nodeSize)) {
        target = null;
        caret.classList.remove('is-on');
        return;
      }
      target = hit.pos;
      const c = editor.view.coordsAtPos(hit.pos);
      caret.classList.add('is-on');
      caret.style.left = c.left - 1.5 + 'px';
      caret.style.top = c.top - 2 + 'px';
      caret.style.height = c.bottom - c.top + 4 + 'px';
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', key, true);
      caret.remove();
      ghost.remove();
      dom.getAnimations().forEach((a) => a.id === 'lifted' && a.cancel());
      document.body.classList.remove('is-dragging-inline');
    };
    const key = (ev: KeyboardEvent) => {
      if (!moving || ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      stop();
    };
    const up = () => {
      const was = ghost.getBoundingClientRect();
      stop();
      if (!moving) {
        editor.chain().setNodeSelection(from).run();
        editor.view.focus();
        onClick();
        return;
      }
      noClickAfter();
      if (target === null || nodeAtSafe(editor.state.doc, from) !== node) return;
      const tr = editor.state.tr;
      const insertAt = target > from ? target - node.nodeSize : target;
      tr.delete(from, from + node.nodeSize);
      tr.insert(insertAt, node);
      editor.view.dispatch(tr.scrollIntoView());
      editor.chain().setNodeSelection(insertAt).run();
      editor.view.focus();
      const landed = editor.view.nodeDOM(insertAt);
      if (!(landed instanceof HTMLElement) || lessMotion()) return;
      const r = landed.getBoundingClientRect();
      landed.animate([{ translate: `${was.left - r.left}px ${was.top - r.top}px` }, { translate: '0 0' }], { duration: T.move, easing: E.move });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', key, true);
    if (e.now) { start(); move(e); }
}

// Grip on the left of a question: drag to move it, click to select it (then Backspace deletes it).
// Inline items (gaps, choices, words) are moved with our own pointer drag so they can go
// anywhere in a line, not only between lines. Block items use the editor's own dragging.
export function Grip({ editor, getPos }: { editor: NodeViewProps['editor']; getPos: NodeViewProps['getPos'] }) {
  const pos0 = () => (typeof getPos === 'function' ? getPos() : undefined);
  const { classId } = useEditorClass();
  const [menu, setMenu] = useState<{ pos: number; anchor: DOMRect } | null>(null);
  const openMenu = (el: Element) => {
    const p = pos0();
    if (typeof p === 'number' && editor.isEditable) setMenu({ pos: p, anchor: el.getBoundingClientRect() });
  };
  const inline = (() => {
    const p = pos0();
    return typeof p === 'number' ? !!editor.state.doc.nodeAt(p)?.isInline : false;
  })();
  // Where the element bar is shown, it carries the element's one grip.
  const type = (() => {
    const p = pos0();
    return typeof p === 'number' ? editor.state.doc.nodeAt(p)?.type.name ?? '' : '';
  })();

  const startInlineDrag = (e: React.PointerEvent) => {
    const from = pos0();
    if (typeof from !== 'number') return;
    const gripEl = e.currentTarget;
    dragInline(editor, from, e, () => openMenu(gripEl));
  };

  if (type && BAR_EDITORS.has(editor) && elementKind(type)) return null;
  return (
    <>
    <span
      className="grip"
      {...(inline ? { draggable: false } : { 'data-drag-handle': '' })}
      contentEditable={false}
      title="Drag to move · click for options"
      onDragStart={inline ? (e) => e.preventDefault() : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (inline) {
          e.preventDefault();
          e.stopPropagation();
          startInlineDrag(e);
          return;
        }
      }}
      onMouseDown={(e) => {
        if (e.button !== 0 || inline) {
          if (inline) e.preventDefault();
          return;
        }
        const pos = pos0();
        if (typeof pos === 'number') {
          editor.chain().setNodeSelection(pos).run();
          editor.view.focus();
        }
      }}
      onClick={(e) => !inline && openMenu(e.currentTarget)}
    >
      {DOTS}
    </span>
    {menu && <BlockMenu editor={editor} pos={menu.pos} anchor={menu.anchor} space={classId} onClose={() => setMenu(null)} />}
    </>
  );
}

// Gap fill ---------------------------------------------------------------------

// Gaps made by typing ___: the cursor stays in the sentence, so the teacher can finish it first.
const typedGaps = new Set<string>();

function GapView(p: NodeViewProps) {
  const { node, selected } = p;
  const answers: string[] = node.attrs.answers ?? [];
  // A new gap is ready to type in at once. Afterwards a click selects it and its answers are typed
  // where they stand, in the gap; everything else is in Settings (GapPanel), from its bar.
  const [fresh, setFresh] = useState(answers.length === 0 && !typedGaps.has(node.attrs.id) && !justPasted());
  const [focused, setFocused] = useState(false);
  // A letter gap shows lines, not its answer: chosen, it keeps them, and its answer is typed in its settings.
  const editing = fresh || focused || (selected && !node.attrs.letters);
  const [value, setValue] = useState(answers.join(' | '));
  const inputRef = useRef<HTMLInputElement>(null), chipRef = useRef<HTMLSpanElement>(null);
  useFitGap(chipRef, `${editing}|${editing ? value : answers.join('|')}`);
  const joined = answers.join(' | ');
  useEffect(() => {
    if (!focused) setValue(joined);
  }, [joined, focused]);
  useEffect(() => {
    if (!editing) return;
    let gone = false;
    const go = () => {
      const el = inputRef.current;
      if (gone || !el || document.activeElement === el) return;
      // A teacher already writing somewhere else keeps the cursor: an empty gap that has just loaded never takes it.
      if (fresh && !clickedRef.current && p.editor.view.hasFocus()) {
        const pos = p.getPos(), { $from } = p.editor.state.selection;
        if (typeof pos === 'number' && $from.parent !== p.editor.state.doc.resolve(pos).parent) { setFresh(false); return; }
      }
      // A gap selected with the keyboard stays selected; a click or a new gap puts the cursor in it.
      if (fresh || clickedRef.current) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
      clickedRef.current = false;
    };
    // As soon as this press is dealt with, so a letter typed next goes in the gap. Where the page doesn't have the cursor
    // yet (a button in the bar put the gap in), it comes back to the page on the next frame: after that.
    queueMicrotask(() => { if (!gone && p.editor.view.hasFocus()) go(); });
    const t = window.setTimeout(go, 20);
    return () => { gone = true; window.clearTimeout(t); };
  }, [editing, fresh]);
  const clickedRef = useRef(false);
  const commit = (v: string) => {
    const list = v.split('|').map((x) => x.trim()).filter(Boolean);
    const pattern = node.attrs.letters ? makePattern(list[0] ?? '', !!node.attrs.firstLetter) : undefined;
    if (list.length !== answers.length || list.some((a, n) => a !== answers[n]) || (pattern !== undefined && pattern !== node.attrs.pattern)) {
      updateKeep(p, { answers: list, ...(pattern !== undefined ? { pattern } : {}) });
    }
  };
  const leave = (back = false) => {
    const pos = p.getPos();
    if (typeof pos !== 'number') return;
    p.editor.commands.setTextSelection(back ? pos : pos + node.nodeSize); p.editor.view.focus(); // at once: a focus in the next frame lost the first letters typed
  };
  const preview = node.attrs.letters && node.attrs.pattern ? <span className="lg-preview">{Array.from(String(node.attrs.pattern)).map((c, i) => (c === '_' ? <i key={i} /> : <b key={i}>{c === ' ' ? '\u00a0' : c}</b>))}</span> : answers.length ? keyAnswers(node.attrs).join(' / ') : node.attrs.letters ? 'word or sentence' : 'answer';
  return (
    <NodeViewWrapper as="span" className={'gap-node' + (selected ? ' is-selected' : '') + (editing ? ' is-editing' : '') + (node.attrs.example ? ' is-example' : '')}>
      {editing ? (
        // A gap that already has its answer keeps its size and place while the answer is typed: the words stay
        // under the typing box, unseen, and give the gap its width. A new gap has none yet.
        <span ref={chipRef} className={'gap-chip is-editing' + (!fresh && answers.length ? ' keeps-size' : '')} contentEditable={false}>
          {!fresh && answers.length > 0 && <span className="gap-under" aria-hidden="true">{value.trim() ? value.split('|').map((x) => x.trim()).filter(Boolean).join(' / ') || '\u00a0' : '\u00a0'}</span>}
          <input
            ref={inputRef}
            className="gap-in"
            value={value}
            size={Math.max(6, value.length + 1)}
            aria-label="Right answers, separated by |"
            enterKeyHint="done"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
            placeholder="answer | other answer"
            onFocus={() => setFocused(true)}
            onBlur={() => { commit(value); setFocused(false); setFresh(false); }}
            onChange={(e) => { setValue(e.target.value); commit(e.target.value); }}
            onKeyDown={(e) => {
              // Past either end of the answer, an arrow key goes on into the sentence, as in any text.
              const at = e.currentTarget.selectionStart, one = at === e.currentTarget.selectionEnd && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
              const back = e.key === 'ArrowLeft' && one && at === 0;
              if (e.key === 'Enter' || back || (e.key === 'ArrowRight' && one && at === value.length)) {
                e.preventDefault();
                commit(value);
                setFresh(false);
                leave(back);
              }
              if (e.key !== 'Escape') e.stopPropagation();
            }}
          />
        </span>
      ) : (
        <span ref={chipRef} className={'gap-chip' + (answers.length ? '' : ' empty')} contentEditable={false} onMouseDown={() => { clickedRef.current = true; }} title="Click to type the answers">
          {preview}
        </span>
      )}
      {(node.attrs.stem || node.attrs.stem === null) && <StemWord p={p} leave={() => leave()} />}
    </NodeViewWrapper>
  );
}

// Word formation: the word in capitals beside the gap is typed where it stands. Emptied there, its place stays (null)
// for another word; emptied in Settings, the gap is an ordinary one again ('').
function StemWord({ p, leave }: { p: NodeViewProps; leave: () => void }) {
  const stem = String(p.node.attrs.stem ?? '');
  const [value, setValue] = useState(stem);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setValue(stem); }, [stem, focused]);
  if (!p.editor.isEditable) return stem ? <span className="wf-stem" contentEditable={false}>{stem}</span> : null;
  return (
    <span className={'wf-stem wf-stem-edit' + (value ? '' : ' is-empty')} contentEditable={false}>
      <span className="wf-stem-under" aria-hidden="true">{value.toUpperCase() || STEM_HINT}</span>
      <input
        className="wf-stem-in"
        value={value}
        aria-label="Word to change, in capitals beside the gap"
        placeholder={STEM_HINT}
        enterKeyHint="done"
        autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
        onFocus={() => {
          setFocused(true);
          const pos = p.getPos();
          if (typeof pos === 'number') p.editor.commands.setNodeSelection(pos); // its settings show, as for the gap itself
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => { setValue(e.target.value); updateKeep(p, { stem: e.target.value.trim().toUpperCase() || null }); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); leave(); }
          if (e.key !== 'Escape') e.stopPropagation();
        }}
      />
    </span>
  );
}
const STEM_HINT = 'word to change';

// A gap's Settings: the answer rules, help, and word formation under More.
export function GapPanel({ editor, node, pos, update }: ElementProps) {
  const first = () => ((node.attrs.answers ?? []) as string[])[0] ?? '', also = ((node.attrs.also ?? []) as string[]).filter((x) => node.attrs.answers?.includes(x));
  return (
    <ElementPanel
      answer={
        <>
          {node.attrs.letters
            ? <PField label="Right answers" value={((node.attrs.answers ?? []) as string[]).join(' | ')} placeholder="answer | other answer" aria="Right answers, separated by |" set={(v) => { const list = v.split('|').map((x) => x.trim()).filter(Boolean); update({ answers: list, pattern: makePattern(list[0] ?? '', !!node.attrs.firstLetter) }); }} />
            : <PHint>Type the answers in the gap. Put | between other accepted answers.</PHint>}
          {!node.attrs.letters && looksLikeSentence(first()) && <div className="el-warn" role="status"><p>Learners would have to type this whole sentence. Put it in the text, then select the word to hide and press Gap.</p><button type="button" className="btn small-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => gapToText(editor, pos, node)}>Put it in the text</button></div>}
          {node.attrs.letters && <PHint>Put | between other accepted answers. The lines follow the first one.</PHint>}
          {also.length > 0 && <PHint>{`You accepted ${also.map((x) => `“${x}”`).join(', ')} in learners’ work. ${also.length > 1 ? 'They get' : 'It gets'} the point, and the answer key doesn’t show ${also.length > 1 ? 'them' : 'it'}. To stop, take ${also.length > 1 ? 'them' : 'it'} out of the gap.`}</PHint>}
          <PCheck on={!!node.attrs.caseSensitive} set={(v) => update({ caseSensitive: v })}>Capital letters must match</PCheck>
          <PCheck on={!!node.attrs.letters} set={(v) => update({ letters: v, pattern: v ? makePattern(first(), !!node.attrs.firstLetter) : '' })}>One line for each letter</PCheck>
          {node.attrs.letters && <PCheck on={!!node.attrs.firstLetter} set={(v) => update({ firstLetter: v, pattern: makePattern(first(), v) })}>Show the first letter of each word</PCheck>}
        </>
      }
      help={<PNotes attrs={node.attrs} update={update} />}
      more={<PField label="Word formation: the stem word" value={node.attrs.stem ?? ''} placeholder="For example, DECIDE" aria="Stem word, for example DECIDE" set={(v) => update({ stem: v.toUpperCase() })} />}
      moreOpen={!!node.attrs.stem || node.attrs.stem === null}
    />
  );
}

registerElement('gap', {
  name: (n) => (n.attrs.stem || n.attrs.stem === null ? 'Word formation' : 'Gap'),
  example: true,
  noAnswer: true,
  choices: ({ editor, node, pos }) => [
    // An answer box on a PDF holds one answer: the next one is a box of its own.
    ...(Number(editor.state.doc.resolve(pos).node(-1)?.attrs.h) > 0 ? [] : [{ type: 'button' as const, label: 'Add a gap', quick: true, onPage: true, tip: 'Add another gap after this one', run: () => addGapAfter(editor, pos, node) }]),
    // Only where a box can stand above the text (not on a PDF's page, which has word boxes of its own).
    ...(!editor.schema.nodes.textBox || editor.state.doc.canReplaceWith(0, 0, editor.schema.nodes.textBox) ? [{ type: 'button' as const, label: 'Word box', quick: true, tip: 'A box above the text, with the words for the gaps', run: () => wordBoxForGaps(editor) }] : []),
  ],
  Panel: GapPanel,
});

export const Gap = Node.create({
  name: 'gap',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      id: { default: null },
      answers: { default: [] },
      also: { default: null }, // those of the answers that were accepted in learners' work: not in the answer key
      caseSensitive: { default: false },
      exactForms: { default: false }, // only the form in the answer is right, short or long (set for the whole task)
      stem: { default: '' }, // word formation: the word in capitals beside the gap; null until it is written
      example: { default: false }, // an example: the answer is shown and it is not marked
      letters: { default: false }, // one short line per letter
      firstLetter: { default: false }, // with letter lines: show the first letter of each word
      pattern: { default: '' }, // with letter lines: "_" for each hidden letter (learners see it)
      hint: { default: '' },
      feedback: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-gap]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-gap': '' })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(GapView);
  },
  // Three underscores make a gap, as teachers draw one by hand; any typed after them join it. Undo brings the
  // underscores back.
  addInputRules() {
    return [
      new InputRule({
        find: /_$/,
        handler: ({ state, range }) => {
          // Above a multiple choice in the question window, a blank is only a blank: the options are its answers.
          if (this.editor.view.dom.closest('[data-plain-blanks]')) return null;
          const { nodeBefore, parent, parentOffset } = state.doc.resolve(range.from);
          if (nodeBefore?.type === this.type) return null;
          if (!parent.textBetween(0, parentOffset, undefined, '\ufffc').endsWith('__')) return null;
          const $from = state.doc.resolve(range.from - 2);
          if (!$from.parent.canReplaceWith($from.index(), $from.index(), this.type)) return null;
          const id = newId();
          typedGaps.add(id);
          closeHistory(state.tr).replaceWith(range.from - 2, range.to, this.type.create({ id, answers: [] }));
        },
      }),
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleTextInput: (view, from, _to, text) => text === '_' && typedGaps.has(view.state.doc.resolve(from).nodeBefore?.attrs.id),
        },
      }),
    ];
  },
});

// Multiple choice ------------------------------------------------------------------

function McqView({ node, updateAttributes, selected }: NodeViewProps) {
  const options: string[] = node.attrs.options ?? [];
  const correct: number = node.attrs.correct ?? -1;
  const setOption = (i: number, v: string) => updateAttributes({ options: options.map((o, k) => (k === i ? v : o)) });

  return (
    <NodeViewWrapper className={'mcq-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <input className="mcq-prompt" value={node.attrs.prompt} placeholder="Question" aria-label="Question" onChange={(e) => updateAttributes({ prompt: e.target.value })} />
      <div className="mcq-options">
        {options.map((o, i) => (
          <div key={i} className="mcq-option">
            <button
              type="button"
              className={'letter' + (i === correct ? ' right' : '')}
              title={i === correct ? 'Correct answer' : 'Mark as correct'}
              aria-label={i === correct ? 'Correct answer' : 'Mark as correct'}
              onClick={() => updateAttributes({ correct: i })}
            >
              {LETTERS[i]}
            </button>
            <input
              value={o}
              style={{ width: `${Math.max(14, o.length + 2)}ch` }}
              placeholder={`Option ${LETTERS[i]}`}
              aria-label={`Option ${LETTERS[i]}`}
              enterKeyHint="next"
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
              onChange={(e) => setOption(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && options.length < 8) {
                  e.preventDefault();
                  updateAttributes({ options: [...options.slice(0, i + 1), '', ...options.slice(i + 1)] });
                }
                if (e.key === 'Backspace' && !o && options.length > 2) {
                  e.preventDefault();
                  updateAttributes({
                    options: options.filter((_, k) => k !== i),
                    correct: correct === i ? -1 : correct > i ? correct - 1 : correct,
                  });
                }
              }}
            />
            {i === correct && <span className="right-note">correct</span>}
          </div>
        ))}
        <span className="hint">{tapWords('Enter adds an option · click a letter to mark it correct')}</span>
      </div>
    </NodeViewWrapper>
  );
}

export const Mcq = Node.create({
  name: 'mcq',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      id: { default: null },
      prompt: { default: '' },
      options: { default: ['', '', ''] },
      correct: { default: -1 },
      example: { default: false },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-mcq]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-mcq': '' })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(withRest(McqView, 'Multiple choice'));
  },
});

// Older multiple choice blocks can't be added any more. A lesson opened for editing makes them today's
// multiple choice (oldChoice.ts); anywhere else they keep their look and get the same bar as everything else.
registerElement('mcq', { name: 'Multiple choice (older kind)', example: true, noAnswer: true });

export const newGap = () => ({ type: 'gap', attrs: { id: newId(), answers: [] } });
export const newMcq = () => ({ type: 'mcq', attrs: { id: newId(), prompt: '', options: ['', '', ''], correct: -1 } });

// Inline choice (multiple choice inside the sentence) -------------------------------

export type ChoiceDisplay = 'letters' | 'radio' | 'dropdown';
const DISPLAYS: { key: ChoiceDisplay; label: string }[] = [
  { key: 'dropdown', label: 'In line' },
  { key: 'radio', label: 'As a list' },
];

function ChoiceView(p: NodeViewProps) {
  const { node, selected } = p;
  const updateAttributes = (attrs: Record<string, unknown>) => updateKeep(p, attrs);
  const options: string[] = node.attrs.options ?? [];
  const multi: boolean = !!node.attrs.multi;
  const correctList: number[] = multi ? (Array.isArray(node.attrs.correct) ? node.attrs.correct : []) : typeof node.attrs.correct === 'number' && node.attrs.correct >= 0 ? [node.attrs.correct] : [];
  const correct: number = correctList[0] ?? -1;
  const isRight = (i: number) => correctList.includes(i);
  const mark = (i: number) =>
    multi ? updateAttributes({ correct: isRight(i) ? correctList.filter((x) => x !== i) : [...correctList, i] }) : updateAttributes({ correct: i });
  const display: ChoiceDisplay = node.attrs.display ?? 'letters';
  const filled = options.filter((o) => o.trim());
  // New choices are ready to type in. Afterwards a click selects them and puts the cursor in the
  // option clicked; the settings are in its bar and Settings (ChoicePanel).
  const { asking } = useEditorClass();
  // In the question window of Messages a list is always open to type in: the options stand in boxes, as learners get them.
  const roomy = !!asking && display === 'radio';
  const [fresh, setFresh] = useState(filled.length === 0 && !justPasted() && !roomy);
  const [focused, setFocused] = useState(false);
  // The option the cursor is on its way to. The question stays open until it is there.
  const [goTo, setGoTo] = useState<{ at: number; made?: boolean } | null>(null);
  const open = selected || fresh || focused || roomy || goTo !== null;
  const inputs = useRef<(HTMLElement | null)[]>([]);
  // Each option is a card editor field: the focus goes to its editable words.
  const field = (i: number) => inputs.current[i]?.querySelector<HTMLElement>('[contenteditable="true"]') ?? null;
  const focusEnd = (el: HTMLElement | null) => {
    if (!el) return;
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  };
  const clicked = useRef(false);
  const chip = useRef<HTMLSpanElement>(null);
  // The options as they are at this moment: the page can be drawn a letter behind somebody who types fast.
  const optionsNow = (): string[] => { const at = typeof p.getPos === 'function' ? p.getPos() : undefined; return (typeof at === 'number' ? p.editor.state.doc.nodeAt(at)?.attrs.options as string[] | undefined : undefined) ?? options; };

  // Opening puts the cursor at the end of the option that was clicked (the first one otherwise).
  const opening = useRef(0);
  useEffect(() => {
    if (!open) return;
    // The options are editors of their own and can take a moment to be there: wait for them, for a second at most.
    let t = 0, tries = 0;
    const words = () => { const { $from } = p.editor.state.selection; return `${$from.pos} ${$from.parent.textContent}`; }, began = words();
    const go = () => {
      if (!fresh && !clicked.current) return;
      // A teacher who has gone on writing somewhere else keeps the cursor: empty options that have just loaded never take it.
      if (!clicked.current && p.editor.view.hasFocus() && words() !== began) { setFresh(false); return; }
      const el = field(opening.current) ?? field(0);
      if (!el) { if (++tries < 30) t = window.setTimeout(go, 30); return; }
      clicked.current = false;
      if (!el.contains(document.activeElement)) focusEnd(el);
    };
    t = window.setTimeout(go, 30);
    return () => window.clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Enter or Backspace moves the cursor to another option. One just made is an editor of its own, which takes a moment to be
  // there and can be made twice: the cursor is put in it until it stays, for a second at most, and letters typed meanwhile
  // wait for it. Somebody who clicks somewhere else keeps the cursor there.
  useEffect(() => {
    if (!goTo) return;
    const old = field(goTo.at);
    if (!goTo.made && old) { focusEnd(old); setGoTo(null); return; }
    const from = document.activeElement;
    let t = 0, tries = 0, held = 0, typed = '';
    const wait = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      e.preventDefault(); e.stopImmediatePropagation(); typed += e.key;
    };
    const stop = () => { window.clearTimeout(t); window.removeEventListener('keydown', wait, true); };
    const go = () => {
      const el = field(goTo.at) as (HTMLElement & { editor?: typeof p.editor }) | null, now = document.activeElement;
      if (el?.contains(now)) held++;
      else if (now && now !== document.body && now !== from && !chip.current?.contains(now)) { stop(); setGoTo(null); return; }
      else if (el) { held = 0; focusEnd(el); }
      if (held > 2 || ++tries > 50) {
        stop();
        if (typed && el?.editor) el.editor.view.dispatch(el.editor.state.tr.insertText(typed));
        setGoTo(null);
        return;
      }
      t = window.setTimeout(go, 20);
    };
    window.addEventListener('keydown', wait, true);
    go();
    return stop;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo]);


  const removeOption = (i: number) => updateAttributes({
    options: options.filter((_, k) => k !== i),
    correct: multi ? correctList.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) : correct === i ? -1 : correct > i ? correct - 1 : correct,
    optFeedback: ((node.attrs.optFeedback ?? []) as string[]).filter((_, k) => k !== i),
    richWords: shiftRichList(shiftRichList(node.attrs.richWords, 'options', i, -1), 'feedback', i, -1),
  });
  const moveOption = (from: number, to: number) => updateAttributes(movedOption(node.attrs, from, to));

  const summary = filled.length ? (
    filled.map((o, i) => (
      <span key={i} data-i={options.indexOf(o)} className={isRight(i) ? 'c-opt right' : 'c-opt'}>
        {display === 'letters' && <span className="c-letter">{LETTERS[i]}</span>}
        {display === 'radio' && <span className="c-radio" data-letter={LETTERS[i]} />}
        <AttrWords attrs={node.attrs} field={`options.${options.indexOf(o)}`} text={o} />
        {display === 'dropdown' && i < filled.length - 1 && <span className="c-sep">/</span>}
      </span>
    ))
  ) : (
    <span className="c-empty">choices</span>
  );

  return (
    <NodeViewWrapper as="span" className={'choice-node' + (roomy ? ' is-roomy' : '') + (selected ? ' is-selected' : '') + ' d-' + display + (node.attrs.example ? ' is-example' : '')}>
      {open ? (
        // The options are typed where they stand, in the sentence or the list, as learners will see them.
        <span
          ref={chip}
          className="choice-chip is-editing"
          contentEditable={false}
          onFocus={() => setFocused(true)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node)) { setFocused(false); setFresh(false); } }}
          onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
        >
          {options.map((o, i) => (
            <span key={i} className={'c-opt c-opt-edit' + (isRight(i) ? ' right' : '')} data-option={roomy ? i : undefined}>
              {!node.attrs.noCorrectAnswer && display !== 'dropdown' && (
                <button type="button" className={'c-mark' + (isRight(i) ? ' right' : '')} title={isRight(i) ? 'Correct answer' : 'Mark as correct'} aria-label={isRight(i) ? `Option ${LETTERS[i]} is correct` : `Mark option ${LETTERS[i]} as correct`} onMouseDown={(e) => e.preventDefault()} onClick={() => mark(i)}>
                  {display === 'radio' ? <span className="c-radio" data-letter={LETTERS[i]} /> : LETTERS[i]}
                </button>
              )}
              <span className="c-opt-in-wrap" ref={(el) => { inputs.current[i] = el; }}>
                <RichAttrField attrs={node.attrs} field={`options.${i}`} text={o} update={updateAttributes} className="c-opt-in"
                  label={`Option ${LETTERS[i]}`} name={`option ${LETTERS[i]}`} placeholder={`Option ${LETTERS[i]}`}
                  set={(words, richWords) => updateAttributes({ options: optionsNow().map((x, k) => (k === i ? words : x)), richWords })}
                  onKey={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (i === options.length - 1 && options.length < 8) {
                        updateAttributes({ options: [...optionsNow(), ''] });
                        setGoTo({ at: i + 1, made: true });
                      } else if (i < options.length - 1) setGoTo({ at: i + 1 });
                      return true;
                    }
                    if (e.key === 'Backspace' && !options[i] && options.length > 2) {
                      e.preventDefault();
                      removeOption(i);
                      setGoTo({ at: Math.max(0, i - 1) });
                      return true;
                    }
                    return false;
                  }} />
              </span>
              {display === 'dropdown' && i < options.length - 1 && <span className="c-sep">/</span>}
              {roomy && isRight(i) && <span className="c-says">Right answer</span>}
              {roomy && <OptionGrip letter={LETTERS[i]} at={i} of={options.length} onMove={moveOption} onRemove={options.length > 2 ? () => removeOption(i) : undefined} />}
            </span>
          ))}
          {roomy && options.length < 8 && <button type="button" className="c-add" onMouseDown={(e) => e.preventDefault()} onClick={() => { updateAttributes({ options: [...options, ''] }); setGoTo({ at: options.length, made: true }); }}><UiIcon name="plus" size={16} />Add an option</button>}
        </span>
      ) : (
        <span className="choice-chip" contentEditable={false} onMouseDown={(e) => {
          // The circle (or the letter) is a control: one click marks the answer, and the question opens with it.
          const own = e.button === 0 && !node.attrs.noCorrectAnswer && (e.target as HTMLElement).closest('.c-radio, .c-letter')?.closest<HTMLElement>('[data-i]');
          if (own) mark(Number(own.dataset.i));
          clicked.current = true; opening.current = Number((e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i ?? 0) || 0; }} title="Click to type the options">
          {summary}
        </span>
      )}
    </NodeViewWrapper>
  );
}

// The six dots at the end of an option, in the question window: drag to move it, press for what else can be done.
function OptionGrip({ letter, at, of, onMove, onRemove }: { letter: string; at: number; of: number; onMove: (from: number, to: number) => void; onRemove?: () => void }) {
  const drag = useRef<{ at: number; y: number; moved: boolean } | null>(null);
  // One move at a time: the next waits until the options are drawn in their new places.
  const busy = useRef(false);
  useEffect(() => { busy.current = false; });
  const over = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || busy.current || (!d.moved && Math.abs(e.clientY - d.y) < 5)) return;
    d.moved = true;
    const rows = [...(e.currentTarget.closest('.choice-chip')?.querySelectorAll<HTMLElement>('[data-option]') ?? [])];
    const to = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; });
    // The button that was pressed stays where it is on the page, and the words move past it: `at` is what is being carried.
    if (to >= 0 && to !== d.at) { busy.current = true; onMove(d.at, to); d.at = to; }
  };
  return (
    <button type="button" className="c-grip" aria-label={`Move option ${letter}`} aria-haspopup="menu" data-tip="Drag to move · click for the menu"
      onPointerDown={(e) => { if (e.button) return; drag.current = { at, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={over} onPointerCancel={() => { drag.current = null; }}
      onClick={(e) => {
        const moved = drag.current?.moved;
        drag.current = null;
        if (moved) return;
        openMenuAt(e.currentTarget, [
          { label: 'Move up', icon: 'moveUp', disabled: at === 0, onClick: () => onMove(at, at - 1) },
          { label: 'Move down', icon: 'moveDown', disabled: at === of - 1, onClick: () => onMove(at, at + 1) },
          'sep',
          { label: 'Delete the option', icon: 'trash', danger: true, disabled: !onRemove, onClick: () => onRemove?.() },
        ]);
      }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{[4, 8, 12].map((y) => <g key={y}><circle cx="5.500" cy={y} r="1.200" /><circle cx="10.500" cy={y} r="1.200" /></g>)}</svg>
    </button>
  );
}

// Multiple choice's Settings: more than one answer, and feedback.
export function ChoicePanel({ editor, node, update }: ElementProps) {
  const { asking } = useEditorClass();
  const options: string[] = node.attrs.options ?? [];
  const multi = !!node.attrs.multi;
  const correctList: number[] = multi ? (Array.isArray(node.attrs.correct) ? node.attrs.correct : []) : typeof node.attrs.correct === 'number' && node.attrs.correct >= 0 ? [node.attrs.correct] : [];
  const filled = options.filter((o) => o.trim());
  return (
    <ElementPanel
      answer={
        <>
          {!(asking && node.attrs.display === 'radio') && <PHint>{node.attrs.noCorrectAnswer ? 'Type the options here. Press Enter for the next one.' : (node.attrs.display ?? 'letters') === 'dropdown' ? 'Type the options here. Press Enter for the next one. Choose the right one with Mark the answer.' : tapWords('Type the options here. Press Enter for the next one. Click ') + (node.attrs.display === 'radio' && !editor.view.dom.closest('[data-lesson-style="exam"]') ? 'the circle' : 'the letter') + ' beside the right one to mark it correct.'}</PHint>}
          <PCheck on={multi} set={() => update(multi ? { multi: false, correct: correctList[0] ?? -1 } : { multi: true, correct: correctList })}>More than one correct answer</PCheck>
          {!node.attrs.noCorrectAnswer && correctList.length === 0 && filled.length > 0 && <span className="error small">Mark the correct option.</span>}
        </>
      }
      help={
        <>
          <PNotes attrs={node.attrs} update={update} />
          {options.map((o, i) => !correctList.includes(i) && o.trim() && (
            <PRich
              key={i}
              label={`Feedback if they choose ${LETTERS[i]}: ${o}`}
              name={`feedback for option ${LETTERS[i]}`}
              field={`feedback.${i}`}
              attrs={node.attrs}
              update={update}
              text={(node.attrs.optFeedback ?? [])[i] ?? ''}
              placeholder="Feedback if a learner chooses this option"
              set={(v, richWords) => {
                const fb = [...(node.attrs.optFeedback ?? [])];
                while (fb.length < options.length) fb.push('');
                fb[i] = v;
                update({ optFeedback: fb, richWords });
              }}
            />
          ))}
        </>
      }
    />
  );
}

registerElement('choice', {
  // “Show as” also has the other ways a new one can start (True or false), so there is no “Start as” beside it.
  ownStart: { choice: 'Show as', same: { radio: 'radio', dropdown: 'dropdown' } },
  name: (n) => {
    const o = ((n.attrs.options ?? []) as string[]).map((x) => x.trim().toLowerCase()).join('|');
    return o === 'true|false' ? 'True or false' : o === 'true|false|not given' ? 'True, false or not given' : 'Multiple choice';
  },
  choices: ({ node, update }) => {
    const onPage = node.attrs.display === 'radio';
    const options = (node.attrs.options ?? []) as string[];
    const multi = !!node.attrs.multi;
    const right: number[] = multi ? (Array.isArray(node.attrs.correct) ? node.attrs.correct : []) : typeof node.attrs.correct === 'number' && node.attrs.correct >= 0 ? [node.attrs.correct] : [];
    return [
      { type: 'button', label: 'Add an option', quick: true, onPage, tip: 'Add an option at the end', run: () => update({ options: [...options, ''] }) },
      // The answer, chosen from the options as they are written. With more than one answer, choosing one adds it or takes it away.
      { type: 'select', label: 'Mark the answer', quick: true, onPage, value: multi || !right.length ? '' : String(right[0]),
        options: options.map((o, i) => ({ value: String(i), label: (o.trim() || `Option ${i + 1}`) + (multi && right.includes(i) ? ' (an answer)' : '') })),
        set: (v) => { const i = Number(v); if (!Number.isInteger(i) || i < 0) return; update({ correct: multi ? (right.includes(i) ? right.filter((x) => x !== i) : [...right, i].sort((x, y) => x - y)) : i, noCorrectAnswer: false }); } },
      { type: 'select', label: 'Show as', value: node.attrs.display === 'radio' ? 'radio' : 'dropdown', options: DISPLAYS.map((d) => ({ value: d.key, label: d.label })), set: (v) => update({ display: v }) },
    ];
  },
  example: true,
  noAnswer: true,
  Panel: ChoicePanel,
});

export const Choice = Node.create({
  name: 'choice',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      example: { default: false },
      id: { default: null },
      options: { default: ['', '', ''] },
      optFeedback: { default: [] },
      correct: { default: -1 },
      multi: { default: false },
      display: { default: 'letters' },
      hint: { default: '' },
      feedback: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-choice]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-choice': '' })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ChoiceView);
  },
});

export const newChoice = (display: ChoiceDisplay = 'dropdown', options: string[] = ['', '', '']) => ({
  type: 'choice',
  attrs: { id: newId(), options, correct: -1, multi: false, display },
});
