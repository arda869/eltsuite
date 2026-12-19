import { NoCorrectAnswer } from './NoCorrectAnswer';
import { withRest } from './AtRest';
import { BlockMenu } from './BlockMenu';
import { useEditorClass } from './context';
import { ExampleToggle } from './ExampleToggle';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../lib/tasks';
import { usePopPos } from './usePopPos';
import { makePattern } from '../components/LetterGap';
import { NoteFields } from './NoteFields';
import { deleteWithUndo } from './deleteWithUndo';

const LETTERS = 'abcdefghij';

// Six-dot handle used for everything that can be dragged (tasks, sections, questions).
export const DOTS = (
  <svg className="dots6" width="8" height="13" viewBox="0 0 8 13" aria-hidden="true">
    {[0, 1].map((c) => [0, 1, 2].map((r) => <circle key={c + '' + r} cx={1.5 + c * 5} cy={1.5 + r * 5} r="1.5" fill="currentColor" />))}
  </svg>
);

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

  const startInlineDrag = (e: React.PointerEvent) => {
    const from = pos0();
    if (typeof from !== 'number') return;
    const node = editor.state.doc.nodeAt(from);
    if (!node) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moving = false;
    let target: number | null = null;
    const caret = document.createElement('div');
    caret.className = 'drag-caret';
    const gripEl = e.currentTarget;
    const ghost = (e.currentTarget.parentElement?.cloneNode(true) as HTMLElement) ?? document.createElement('span');
    ghost.classList.add('drag-ghost');
    const move = (ev: PointerEvent) => {
      if (!moving && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moving) {
        moving = true;
        document.body.append(caret, ghost);
        document.body.classList.add('is-dragging-inline');
      }
      ghost.style.left = ev.clientX + 8 + 'px';
      ghost.style.top = ev.clientY + 8 + 'px';
      const hit = editor.view.posAtCoords({ left: ev.clientX, top: ev.clientY });
      if (!hit) return;
      const $p = editor.state.doc.resolve(hit.pos);
      if (!$p.parent.inlineContent || (hit.pos >= from && hit.pos <= from + node.nodeSize)) {
        target = null;
        caret.style.display = 'none';
        return;
      }
      target = hit.pos;
      const c = editor.view.coordsAtPos(hit.pos);
      caret.style.display = 'block';
      caret.style.left = c.left - 1 + 'px';
      caret.style.top = c.top + 'px';
      caret.style.height = c.bottom - c.top + 'px';
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      caret.remove();
      ghost.remove();
      document.body.classList.remove('is-dragging-inline');
      if (!moving) {
        editor.chain().setNodeSelection(from).run();
        editor.view.focus();
        openMenu(gripEl);
        return;
      }
      if (target === null) return;
      const tr = editor.state.tr;
      const insertAt = target > from ? target - node.nodeSize : target;
      tr.delete(from, from + node.nodeSize);
      tr.insert(insertAt, node);
      editor.view.dispatch(tr.scrollIntoView());
      editor.chain().setNodeSelection(insertAt).run();
      editor.view.focus();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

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

function GapView({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const answers: string[] = node.attrs.answers ?? [];
  const [open, setOpen] = useState(answers.length === 0);
  const [value, setValue] = useState(answers.join(' | '));
  const ref = useRef<HTMLSpanElement>(null);
  const popStyle = usePopPos(ref, open, 270);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as globalThis.Node)) save();
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  });

  function save() {
    const list = value.split('|').map((s) => s.trim()).filter(Boolean);
    const pattern = node.attrs.letters ? makePattern(list[0] ?? '', !!node.attrs.firstLetter) : undefined;
    // Closing unchanged settings must not replace inline nodes during another item's click.
    if (list.length !== answers.length || list.some((answer, n) => answer !== answers[n]) || (pattern !== undefined && pattern !== node.attrs.pattern)) {
      updateAttributes({ answers: list, ...(pattern !== undefined ? { pattern } : {}) });
    }
    setOpen(false);
  }
  const first = () => value.split('|').map((s) => s.trim()).filter(Boolean)[0] ?? '';

  return (
    <NodeViewWrapper as="span" className={'gap-node' + (selected ? ' is-selected' : '') + (node.attrs.example ? ' is-example' : '')} ref={ref}>
      <Grip editor={editor} getPos={getPos} />
      <span className={'gap-chip' + (answers.length ? '' : ' empty')} contentEditable={false} onClick={() => setOpen(true)} title="Edit accepted answers">
        {node.attrs.letters && node.attrs.pattern ? <span className="lg-preview">{Array.from(String(node.attrs.pattern)).map((c, i) => (c === '_' ? <i key={i} /> : <b key={i}>{c === ' ' ? '\u00a0' : c}</b>))}</span> : answers.length ? answers.join(' / ') : node.attrs.letters ? 'word or sentence' : 'answer'}
      </span>
      {node.attrs.stem && <span className="wf-stem" contentEditable={false}>{node.attrs.stem}</span>}
      {open && (
        <span className="gap-pop" contentEditable={false} style={popStyle}>
          <span className="pop-type">Gap fill</span>
          <input
            ref={inputRef}
            value={value}
            aria-label="Right answers, separated by |"
            enterKeyHint="done"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
            placeholder="have been | 've been"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                save();
              }
              if (e.key === 'Escape') setOpen(false);
              e.stopPropagation();
            }}
          />
          <span className="hint">Separate other accepted answers with |</span>
          <label className="pop-check">
            <input type="checkbox" checked={!!node.attrs.caseSensitive} onChange={() => updateAttributes({ caseSensitive: !node.attrs.caseSensitive })} />
            Capital letters must match
          </label>
          <label className="pop-check">
            <input type="checkbox" checked={!!node.attrs.letters} onChange={() => updateAttributes({ letters: !node.attrs.letters, pattern: !node.attrs.letters ? makePattern(first(), !!node.attrs.firstLetter) : '' })} />
            One line for each letter (shows how long the answer is)
          </label>
          {node.attrs.letters && (
            <label className="pop-check">
              <input type="checkbox" checked={!!node.attrs.firstLetter} onChange={() => updateAttributes({ firstLetter: !node.attrs.firstLetter, pattern: makePattern(first(), !node.attrs.firstLetter) })} />
              Show the first letter of each word
            </label>
          )}
          <label className="pop-check">
            <input type="checkbox" checked={!!node.attrs.example} onChange={() => updateAttributes({ example: !node.attrs.example })} />
            Example: learners see the answer, and it isn’t marked
          </label>
          <label className="pop-stem">
            <span>Word formation</span>
            <input aria-label="Stem word, for example DECIDE" value={node.attrs.stem ?? ''} placeholder="Stem word, for example DECIDE" onChange={(e) => updateAttributes({ stem: e.target.value.toUpperCase() })} onKeyDown={(e) => e.stopPropagation()} />
          </label>
          <><NoCorrectAnswer on={!!node.attrs.noCorrectAnswer} onChange={v => updateAttributes({ noCorrectAnswer: v })} /><NoteFields hint={node.attrs.hint ?? ''} feedback={node.attrs.feedback ?? ''} onSave={(p) => updateAttributes(p)} /></>
        </span>
      )}
    </NodeViewWrapper>
  );
}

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
      caseSensitive: { default: false },
      stem: { default: '' }, // word formation: the word in capitals beside the gap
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
});

// Multiple choice ------------------------------------------------------------------

function McqView({ node, updateAttributes, selected, deleteNode, editor }: NodeViewProps) {
  const options: string[] = node.attrs.options ?? [];
  const correct: number = node.attrs.correct ?? -1;
  const setOption = (i: number, v: string) => updateAttributes({ options: options.map((o, k) => (k === i ? v : o)) });

  return (
    <NodeViewWrapper className={'mcq-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <div className={'mcq-tools' + (node.attrs.example ? ' is-example' : '')}>
        <span>Multiple choice</span>
        <ExampleToggle on={!!node.attrs.example} onChange={(v) => updateAttributes({ example: v })} />
        <NoCorrectAnswer on={!!node.attrs.noCorrectAnswer} onChange={v => updateAttributes({ noCorrectAnswer: v })} />
        <button type="button" onClick={() => deleteWithUndo(deleteNode, editor)}>
          Delete
        </button>
      </div>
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
        <span className="hint">Enter adds an option · click a letter to mark it correct</span>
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

export const newGap = () => ({ type: 'gap', attrs: { id: newId(), answers: [] } });
export const newMcq = () => ({ type: 'mcq', attrs: { id: newId(), prompt: '', options: ['', '', ''], correct: -1 } });

// Inline choice (multiple choice inside the sentence) -------------------------------

export type ChoiceDisplay = 'letters' | 'radio' | 'dropdown';
const DISPLAYS: { key: ChoiceDisplay; label: string }[] = [
  { key: 'dropdown', label: 'In line' },
  { key: 'radio', label: 'As a list' },
];

function ChoiceView({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const options: string[] = node.attrs.options ?? [];
  const multi: boolean = !!node.attrs.multi;
  const correctList: number[] = multi ? (Array.isArray(node.attrs.correct) ? node.attrs.correct : []) : typeof node.attrs.correct === 'number' && node.attrs.correct >= 0 ? [node.attrs.correct] : [];
  const correct: number = correctList[0] ?? -1;
  const isRight = (i: number) => correctList.includes(i);
  const mark = (i: number) =>
    multi ? updateAttributes({ correct: isRight(i) ? correctList.filter((x) => x !== i) : [...correctList, i] }) : updateAttributes({ correct: i });
  const display: ChoiceDisplay = node.attrs.display ?? 'letters';
  const filled = options.filter((o) => o.trim());
  const [open, setOpen] = useState(filled.length === 0);
  const ref = useRef<HTMLSpanElement>(null);
  const popStyle = usePopPos(ref, open, 330);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [showOptFb, setShowOptFb] = useState<boolean>(() => ((node.attrs.optFeedback ?? []) as string[]).some((x) => !!x?.trim()));

  // Opening puts the cursor at the end of the option that was clicked (the first one otherwise).
  const opening = useRef(0);
  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => { const el = inputs.current[opening.current] ?? inputs.current[0]; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 30);
  }, [open]);

  useEffect(() => {
    if (focusIndex !== null) {
      inputs.current[focusIndex]?.focus();
      setFocusIndex(null);
    }
  }, [focusIndex, options.length]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as globalThis.Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const setOption = (i: number, v: string) => updateAttributes({ options: options.map((o, k) => (k === i ? v : o)) });

  const summary = filled.length ? (
    filled.map((o, i) => (
      <span key={i} data-i={options.indexOf(o)} className={isRight(i) ? 'c-opt right' : 'c-opt'}>
        {display === 'letters' && <span className="c-letter">{LETTERS[i]}</span>}
        {display === 'radio' && <span className="c-radio" />}
        {o}
        {display === 'dropdown' && i < filled.length - 1 && <span className="c-sep">/</span>}
      </span>
    ))
  ) : (
    <span className="c-empty">choices</span>
  );

  return (
    <NodeViewWrapper as="span" className={'choice-node' + (selected ? ' is-selected' : '') + ' d-' + display + (node.attrs.example ? ' is-example' : '')} ref={ref}>
      <Grip editor={editor} getPos={getPos} />
      {open ? (
        // The options are typed where they stand, in the sentence or the list, as learners will see them.
        <span className="choice-chip is-editing" contentEditable={false} onKeyDown={(e) => e.stopPropagation()}>
          {options.map((o, i) => (
            <span key={i} className={'c-opt c-opt-edit' + (isRight(i) ? ' right' : '')}>
              {!node.attrs.noCorrectAnswer && (
                <button type="button" className={'c-mark' + (isRight(i) ? ' right' : '')} title={isRight(i) ? 'Correct answer' : 'Mark as correct'} aria-label={isRight(i) ? `Option ${LETTERS[i]} is correct` : `Mark option ${LETTERS[i]} as correct`} onClick={() => mark(i)}>
                  {display === 'radio' ? <span className="c-radio" /> : LETTERS[i]}
                </button>
              )}
              <input
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                className="c-opt-in"
                value={o}
                size={Math.max(6, o.length + 1)}
                placeholder={`Option ${LETTERS[i]}`}
                aria-label={`Option ${LETTERS[i]}`}
                enterKeyHint="next"
                autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
                onChange={(e) => setOption(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (i === options.length - 1 && options.length < 8) {
                      updateAttributes({ options: [...options, ''] });
                      setFocusIndex(i + 1);
                    } else if (i < options.length - 1) setFocusIndex(i + 1);
                  }
                  if (e.key === 'Backspace' && !o && options.length > 2) {
                    e.preventDefault();
                    updateAttributes({
                      options: options.filter((_, k) => k !== i),
                      correct: multi ? correctList.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) : correct === i ? -1 : correct > i ? correct - 1 : correct,
                    });
                    setFocusIndex(Math.max(0, i - 1));
                  }
                  if (e.key === 'Escape') setOpen(false);
                }}
              />
              {display === 'dropdown' && i < options.length - 1 && <span className="c-sep">/</span>}
            </span>
          ))}
        </span>
      ) : (
        <span className="choice-chip" contentEditable={false} onClick={(e) => { opening.current = Number((e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i ?? 0) || 0; setOpen(true); }} title="Edit choices">
          {summary}
        </span>
      )}
      {open && (
        // Only the settings: how it shows, feedback, more than one answer, example, hint.
        <span className="choice-pop" contentEditable={false} style={popStyle} onKeyDown={(e) => e.stopPropagation()}>
          <span className="pop-type">{multi ? 'Multiple choice · more than one answer' : 'Multiple choice'}</span>
          <span className="seg" role="radiogroup" aria-label="Show as">
            {DISPLAYS.map((d) => (
              <button key={d.key} type="button" role="radio" aria-checked={display === d.key} className={display === d.key ? 'on' : ''} onClick={() => updateAttributes({ display: d.key })}>
                {d.label}
              </button>
            ))}
          </span>
          {showOptFb && options.map((o, i) => !isRight(i) && o.trim() && (
            <label key={i} className="opt-fb-row">
              <span className="opt-fb-for">{LETTERS[i]} {o}</span>
              <input
                className="opt-fb"
                value={(node.attrs.optFeedback ?? [])[i] ?? ''}
                placeholder="Feedback if a learner picks this"
                aria-label={`Feedback for option ${LETTERS[i]}`}
                onChange={(e) => {
                  const fb = [...(node.attrs.optFeedback ?? [])];
                  while (fb.length < options.length) fb.push('');
                  fb[i] = e.target.value;
                  updateAttributes({ optFeedback: fb });
                }}
              />
            </label>
          ))}
          <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => setShowOptFb((v) => !v)}>
            {showOptFb ? 'Hide feedback for each option' : '+ Feedback for each wrong option'}
          </button>
          <label className="check-row">
            <input
              type="checkbox"
              checked={multi}
              onChange={() => updateAttributes(multi ? { multi: false, correct: correctList[0] ?? -1 } : { multi: true, correct: correctList })}
            />
            More than one correct answer
          </label>
          <label className="check-row">
            <input type="checkbox" checked={!!node.attrs.example} onChange={() => updateAttributes({ example: !node.attrs.example })} />
            Example: learners see the answer, and it isn’t marked
          </label>
          <span className="hint">{node.attrs.noCorrectAnswer ? 'Type the options where they are. Enter for the next option.' : 'Type the options where they are. Enter for the next option. Click a letter to mark it correct.'}</span>
          <><NoCorrectAnswer on={!!node.attrs.noCorrectAnswer} onChange={v => updateAttributes({ noCorrectAnswer: v })} /><NoteFields hint={node.attrs.hint ?? ''} feedback={node.attrs.feedback ?? ''} onSave={(p) => updateAttributes(p)} /></>
          {!node.attrs.noCorrectAnswer && correctList.length === 0 && filled.length > 0 && <span className="error small">Mark the correct option.</span>}
          <button type="button" className="btn small-btn" style={{ alignSelf: 'flex-end' }} onClick={() => setOpen(false)}>
            Done
          </button>
        </span>
      )}
    </NodeViewWrapper>
  );
}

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
