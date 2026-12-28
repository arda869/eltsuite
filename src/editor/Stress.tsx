import { justPasted } from './justPasted';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { updateKeep } from './keepSelected';
import { registerElement } from './elementKinds';
import { ElementPanel, PField, PHint, PSeg } from './ElementPanel';

// A word with its stressed syllable marked: bold, a small box above it, or slightly bigger.

export type StressStyle = 'bold' | 'box' | 'big';
export const STRESS_STYLES: { key: StressStyle; label: string }[] = [
  { key: 'box', label: 'Box above' },
  { key: 'bold', label: 'Bold' },
  { key: 'big', label: 'Bigger' },
];

export const splitSyllables = (s: string) => s.split(/[·.\-|/]/).filter((x) => x.length);

export function StressedWord({ syllables, stressed, style }: { syllables: string[]; stressed: number; style: StressStyle }) {
  return (
    <span className={'stress-word st-' + style} aria-label={syllables.map((s, i) => (i === stressed ? s.toUpperCase() : s)).join('')}>
      {syllables.map((s, i) => (
        <span key={i} className={'syl' + (i === stressed ? ' stressed' : '')} aria-hidden="true">
          {s}
        </span>
      ))}
    </span>
  );
}

function StressView(p: NodeViewProps) {
  const { node, selected } = p;
  const syllables: string[] = node.attrs.syllables ?? [];
  const style = (node.attrs.style ?? 'box') as StressStyle;
  const stressed = Number(node.attrs.stressed ?? 0);
  // The word is typed in place, with dots between syllables; the stressed syllable and the look are
  // chosen in its bar.
  const [fresh, setFresh] = useState(syllables.length === 0 && !justPasted());
  const [focused, setFocused] = useState(false);
  // Chosen, the word keeps the look learners see; it is typed in its settings (or here, when it is new).
  const editing = fresh || focused;
  const [text, setText] = useState(syllables.join('·'));
  const inputRef = useRef<HTMLInputElement>(null);
  const clicked = useRef(false);
  const joined = syllables.join('·');
  useEffect(() => {
    if (!focused) setText(joined);
  }, [joined, focused]);
  useEffect(() => {
    if (!editing) return;
    const t = window.setTimeout(() => {
      if ((fresh || clicked.current) && inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
      clicked.current = false;
    }, 20);
    return () => window.clearTimeout(t);
  }, [editing, fresh]);
  const setWord = (v: string) => {
    setText(v);
    const parts = splitSyllables(v);
    updateKeep(p, { syllables: parts, stressed: Math.min(stressed, Math.max(0, parts.length - 1)) });
  };
  return (
    <NodeViewWrapper as="span" className={'stress-node' + (selected ? ' is-selected' : '')}>
      {editing ? (
        <span className="stress-chip is-editing" contentEditable={false}>
          <input
            ref={inputRef}
            className="gap-in"
            aria-label="Word, with a dot between syllables"
            value={text}
            size={text ? Math.max(8, text.length + 1) : 14}
            placeholder="pho·to·graph"
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); setFresh(false); }}
            onChange={(e) => setWord(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setFresh(false);
                const pos = p.getPos();
                if (typeof pos === 'number') p.editor.chain().focus().setTextSelection(pos + node.nodeSize).run();
              }
              if (e.key !== 'Escape') e.stopPropagation();
            }}
          />
        </span>
      ) : (
        <span className="stress-chip" contentEditable={false} onMouseDown={() => { clicked.current = true; }} title="Click to change the word">
          {syllables.length ? <StressedWord syllables={syllables} stressed={stressed} style={style} /> : <span className="stress-empty">word stress</span>}
        </span>
      )}
    </NodeViewWrapper>
  );
}

registerElement('stress', {
  name: 'Word stress',
  choices: ({ node, update }) => {
    const syl: string[] = node.attrs.syllables ?? [];
    return syl.length > 1
      ? [{ type: 'seg', label: 'Stressed syllable', value: String(node.attrs.stressed ?? 0), options: syl.map((x, i) => ({ value: String(i), label: x, tip: 'The stressed syllable' })), set: (v) => update({ stressed: Number(v) }) }]
      : [];
  },
  Panel: ({ node, update }) => (
    <ElementPanel
      answer={
        <>
          <PField label="The word" value={((node.attrs.syllables ?? []) as string[]).join('·')} placeholder="pho·to·graph" aria="Word, with a dot between syllables" set={(v) => { const parts = splitSyllables(v); update({ syllables: parts, stressed: Math.min(Number(node.attrs.stressed ?? 0), Math.max(0, parts.length - 1)) }); }} />
          <PHint>Put . or - between syllables, then choose the stressed syllable.</PHint>
        </>
      }
      look={
        <>
          <PSeg label="How to show the stress" value={(node.attrs.style ?? 'box') as StressStyle} options={STRESS_STYLES.map((x) => ({ value: x.key, label: x.label }))} set={(v) => update({ style: v })} />
          <PHint>Choose one way to show stress all through this task, so learners know what the marks mean.</PHint>
        </>
      }
    />
  ),
});

export const Stress = Node.create({
  name: 'stress',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({
    syllables: {
      default: [],
      parseHTML: (el: HTMLElement) => splitSyllables(el.getAttribute('data-syllables') ?? ''),
      renderHTML: (a: { syllables: string[] }) => ({ 'data-syllables': (a.syllables ?? []).join('·') }),
    },
    stressed: { default: 0 },
    style: { default: 'box' },
  }),
  parseHTML: () => [{ tag: 'span[data-stress]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-stress': '' })],
  addNodeView: () => ReactNodeViewRenderer(StressView),
});

// New word stress items use the style the teacher used last in this task, so it stays consistent.
export const newStress = (style: StressStyle = 'box') => ({ type: 'stress', attrs: { syllables: [], stressed: 0, style } });
