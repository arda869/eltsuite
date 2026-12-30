import { PhoneTool } from '../components/phone/PhoneTool';
import { usePhone } from '../lib/useMedia';
import { Mark, mergeAttributes, Node } from '@tiptap/core';
import { Glyph } from '../components/CommandIcons';
import '../lib/extras.css';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps, type Editor } from '@tiptap/react';
import { usePopPos } from './usePopPos';
import { registerElement } from './elementKinds';
import { ElementPanel } from './ElementPanel';
import { OPEN_MARK } from './markClicks';
import { ToolSheet } from '../components/phone/ToolSheet';
import { useEffect, useRef, useState } from 'react';

// Small marks used in language teaching: + − ? in a box, parts of speech in a circle, etc.

export type SymShape = 'box' | 'circle' | 'pill' | 'plain' | 'mont';
export type SymAttrs = { text: string; shape: SymShape; tone: string };

const SIGNS = ['+', '−', '?', '!', '✓', '✗', '→', '↔', '≈', '≠', '*', '…'];

export const POS_SYSTEMS: { key: string; label: string; hint: string; shape: SymShape; items: { text: string; label: string }[] }[] = [
  {
    key: 'letters',
    label: 'Letters in circles',
    hint: 'Short and clear: N for noun, V for verb',
    shape: 'circle',
    items: [
      { text: 'N', label: 'noun' },
      { text: 'V', label: 'verb' },
      { text: 'Adj', label: 'adjective' },
      { text: 'Adv', label: 'adverb' },
      { text: 'Prep', label: 'preposition' },
      { text: 'Pron', label: 'pronoun' },
      { text: 'Conj', label: 'conjunction' },
      { text: 'Det', label: 'determiner' },
      { text: 'PV', label: 'phrasal verb' },
    ],
  },
  {
    key: 'dictionary',
    label: 'Dictionary style',
    hint: 'Like a learner’s dictionary: n. v. adj.',
    shape: 'pill',
    items: [
      { text: 'n.', label: 'noun' },
      { text: 'v.', label: 'verb' },
      { text: 'adj.', label: 'adjective' },
      { text: 'adv.', label: 'adverb' },
      { text: 'prep.', label: 'preposition' },
      { text: 'pron.', label: 'pronoun' },
      { text: 'conj.', label: 'conjunction' },
      { text: 'det.', label: 'determiner' },
      { text: 'phr v.', label: 'phrasal verb' },
    ],
  },
  {
    key: 'mont',
    label: 'Grammar shapes',
    hint: 'Montessori shapes: a triangle for a noun, a circle for a verb',
    shape: 'mont',
    items: [
      { text: 'noun', label: 'noun' },
      { text: 'verb', label: 'verb' },
      { text: 'adjective', label: 'adjective' },
      { text: 'adverb', label: 'adverb' },
      { text: 'article', label: 'article' },
      { text: 'pronoun', label: 'pronoun' },
      { text: 'preposition', label: 'preposition' },
      { text: 'conjunction', label: 'conjunction' },
    ],
  },
];

// Verb forms, numbered or named. V2 is the past simple, V3 the past participle.
export const VERB_FORMS: { key: string; label: string; hint: string; shape: SymShape; items: { text: string; label: string }[] }[] = [
  {
    key: 'numbered',
    label: 'Numbered',
    hint: 'V1 base form, V2 past simple, V3 past participle',
    shape: 'circle',
    items: [
      { text: 'V1', label: 'base form' },
      { text: 'V2', label: 'past simple' },
      { text: 'V3', label: 'past participle' },
      { text: 'V-ing', label: '-ing form' },
      { text: 'to V', label: 'to + infinitive' },
      { text: 'V-s', label: 'third person -s' },
    ],
  },
  {
    key: 'named',
    label: 'Named',
    hint: 'The full names, for learners who know the terms',
    shape: 'pill',
    items: [
      { text: 'base form', label: 'V1' },
      { text: 'past simple', label: 'V2' },
      { text: 'past participle', label: 'V3' },
      { text: '-ing form', label: 'present participle or gerund' },
      { text: 'to + infinitive', label: 'to V' },
      { text: 'bare infinitive', label: 'infinitive without to' },
    ],
  },
];

// Montessori grammar symbols, drawn in the app's quiet palette.
const MONT: Record<string, JSX.Element> = {
  noun: <path d="M12 3.5L21 20H3z" fill="#2f2e2d" />,
  verb: <circle cx="12" cy="12" r="8.5" fill="#b4483c" />,
  adjective: <path d="M12 7l6.5 11h-13z" fill="#2f4e7a" />,
  adverb: <circle cx="12" cy="12" r="5.5" fill="#d7863e" />,
  article: <path d="M12 9l4.5 8h-9z" fill="#7aa5c8" />,
  pronoun: <path d="M12 5l7.5 13h-15z" fill="#6f4b8b" />,
  preposition: <path d="M3.5 17Q12 1 20.5 17Q12 9.5 3.5 17z" fill="#4f7a55" />,
  conjunction: <rect x="5" y="10.5" width="14" height="3.2" rx="0.6" fill="#c97a95" />,
};

export function Sym({ text, shape, tone = 'ink' }: SymAttrs) {
  if (shape === 'mont') {
    return (
      <svg className="sym sym-mont" width="1.05em" height="1.05em" viewBox="0 0 24 24" role="img" aria-label={text}>
        <title>{text}</title>
        {MONT[text] ?? <circle cx="12" cy="12" r="6" fill="#999" />}
      </svg>
    );
  }
  return (
    <span className={`sym sym-${shape} tone-${tone}` + (text.length > 2 ? ' wide' : '')} title={text}>
      {text}
    </span>
  );
}

// onSubst: the Substitution slot tab (in a task's text): put a substitution slot in, or null where one can't go.
export function SymbolPicker({ onPick, onClose, onSubst }: { onPick: (a: SymAttrs) => void; onClose?: () => void; onSubst?: (() => void) | null }) {
  const [tab, setTab] = useState<'signs' | 'pos' | 'verbs' | 'own' | 'subst'>('signs');
  const [system, setSystem] = useState(POS_SYSTEMS[0].key);
  const [vsys, setVsys] = useState(VERB_FORMS[0].key);
  const vs = VERB_FORMS.find((s) => s.key === vsys)!;
  const [own, setOwn] = useState('');
  const [shape, setShape] = useState<SymShape>('box');
  const [tone, setTone] = useState('ink');
  const sys = POS_SYSTEMS.find((s) => s.key === system)!;
  const pick = (a: SymAttrs) => (onPick(a), onClose?.());
  return (
    <span className="sym-picker">
      <span className="seg small-seg" role="tablist">
        {([
          ['signs', 'Signs'],
          ['pos', 'Word class'],
          ['verbs', 'Verb forms'],
          ['own', 'Your own'],
          ...(onSubst !== undefined ? [['subst', 'Substitution slot'] as const] : []),
        ] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </span>
      {tab === 'signs' && (
        <>
          <span className="sym-row">
            {SIGNS.map((t) => (
              <button key={t} type="button" className="sym-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => pick({ text: t, shape: 'box', tone })}>
                <Sym text={t} shape="box" tone={tone} />
              </button>
            ))}
          </span>
          <span className="hint">For example: + positive, − negative, ? question.</span>
        </>
      )}
      {tab === 'pos' && (
        <>
          <span className="sym-systems">
            {POS_SYSTEMS.map((s) => (
              <button key={s.key} type="button" className={'sym-system' + (system === s.key ? ' on' : '')} onClick={() => setSystem(s.key)}>
                <span className="sym-sys-demo">
                  {s.items.slice(0, 3).map((i) => (
                    <Sym key={i.text} text={i.text} shape={s.shape} tone={tone} />
                  ))}
                </span>
                <span className="sym-sys-label">{s.label}</span>
              </button>
            ))}
          </span>
          <span className="hint">{sys.hint}. Use one system in each lesson, so learners know what the labels mean.</span>
          <span className="sym-row">
            {sys.items.map((i) => (
              <button key={i.text} type="button" className="sym-btn labelled" title={i.label} onMouseDown={(e) => e.preventDefault()} onClick={() => pick({ text: i.text, shape: sys.shape, tone })}>
                <Sym text={i.text} shape={sys.shape} tone={tone} />
                <span className="sym-lab">{i.label}</span>
              </button>
            ))}
          </span>
        </>
      )}
      {tab === 'verbs' && (
        <>
          <span className="seg small-seg" role="radiogroup" aria-label="How to show verb forms">
            {VERB_FORMS.map((s) => (
              <button key={s.key} type="button" role="radio" aria-checked={vsys === s.key} className={vsys === s.key ? 'on' : ''} onClick={() => setVsys(s.key)}>
                {s.label}
              </button>
            ))}
          </span>
          <span className="hint">{vs.hint}.</span>
          <span className="sym-row">
            {vs.items.map((i) => (
              <button key={i.text} type="button" className="sym-btn labelled" title={i.label} onMouseDown={(e) => e.preventDefault()} onClick={() => pick({ text: i.text, shape: vs.shape, tone })}>
                <Sym text={i.text} shape={vs.shape} tone={tone} />
                <span className="sym-lab">{i.label}</span>
              </button>
            ))}
          </span>
        </>
      )}
      {tab === 'own' && (
        <span className="sym-own">
          <input aria-label="Up to 5 letters, e.g. S, O, Q" value={own} maxLength={5} placeholder="Up to 5 letters, e.g. S, O, Q" onChange={(e) => setOwn(e.target.value)} />
          <span className="seg small-seg" role="radiogroup" aria-label="Shape">
            {(['box', 'circle', 'pill', 'plain'] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={shape === k} className={shape === k ? 'on' : ''} onClick={() => setShape(k)}>
                {k === 'box' ? 'Box' : k === 'circle' ? 'Circle' : k === 'pill' ? 'Rounded' : 'No border'}
              </button>
            ))}
          </span>
          <span className="sym-own-prev">{own.trim() && <Sym text={own.trim()} shape={shape} tone={tone} />}</span>
          <button type="button" className="btn small-btn primary" disabled={!own.trim()} onClick={() => pick({ text: own.trim(), shape, tone })}>
            Add
          </button>
        </span>
      )}
      {tab === 'subst' && (
        <span className="sym-subst">
          <span className="hint">{onSubst ? 'Words that can fill the same place, between two lines: I go / went / will go.' : 'Put the cursor in the task’s text first, then add a substitution slot.'}</span>
          <button type="button" className="btn small-btn primary" disabled={!onSubst} onMouseDown={(e) => e.preventDefault()} onClick={() => (onSubst?.(), onClose?.())}>
            Add a substitution slot
          </button>
        </span>
      )}
      {tab === 'subst' ? null : tab !== 'pos' || sys.shape !== 'mont' ? (
        <span className="seg small-seg" role="radiogroup" aria-label="Colour">
          {[
            ['ink', 'Text colour'],
            ['accent', 'Class colour'],
            ['soft', 'Grey'],
          ].map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={tone === k} className={tone === k ? 'on' : ''} onClick={() => setTone(k)}>
              {l}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}

// A symbol in the text: click it, and its bar sets its colour; Settings holds the full picker.
function SymView({ node, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className={'emo-node' + (selected ? ' is-selected' : '')}>
      <span contentEditable={false} className="emo-chip">
        <Sym {...(node.attrs as SymAttrs)} />
      </span>
    </NodeViewWrapper>
  );
}
const TONES = [
  { value: 'ink', label: 'Text colour' },
  { value: 'accent', label: 'Class colour' },
  { value: 'soft', label: 'Grey' },
];
registerElement('sym', {
  name: 'Symbol',
  choices: ({ node, update }) => [{ type: 'seg', label: 'Colour', value: node.attrs.tone ?? 'ink', options: TONES, set: (v) => update({ tone: v }) }],
  Panel: ({ update }) => <ElementPanel look={<SymbolPicker onPick={(a) => update(a)} onClose={() => {}} />} />,
});

// One icon button, the same in a lesson's tools and in Collab's (the tag icon), named “Grammar” for screen readers.
/** `sheet`: on a phone, only what the button opens, as a sheet, and what closes it. */
export function SymbolTool({ editor, sheet }: { editor: Editor; sheet?: () => void }) {
  const phone = usePhone();
  return phone && !sheet ? <PhoneTool editor={editor} label="Grammar" icon="labels" on={editor.isActive('glabel')}>{(close) => <SymbolPanel editor={editor} sheet={close} />}</PhoneTool> : <SymbolPanel editor={editor} sheet={sheet} />;
}
function SymbolPanel({ editor, sheet }: { editor: Editor; sheet?: () => void }) {
  const [popped, setPopped] = useState(false), open = !!sheet || popped, setOpen = (on: boolean) => (sheet ? !on && sheet() : setPopped(on));
  const [at, setAt] = useState<'above' | 'below' | 'inline'>(() => {
    try {
      const v = localStorage.getItem('ll.labelAt');
      return v === 'below' || v === 'inline' ? v : 'above';
    } catch {
      return 'above';
    }
  });
  const [, tick] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const popStyle = usePopPos(ref, open, 480);
  // Clicking labelled words opens this panel for their label (MarkClicks).
  useEffect(() => {
    if (sheet) return;
    const dom = editor.view.dom;
    const show = (e: Event) => (e as CustomEvent<string>).detail === 'glabel' && setOpen(true);
    dom.addEventListener(OPEN_MARK, show);
    return () => dom.removeEventListener(OPEN_MARK, show);
  }, [editor]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !sheet && ref.current && !ref.current.contains(e.target as globalThis.Node) && setOpen(false);
    const sel = () => tick((x) => x + 1);
    document.addEventListener('mousedown', close);
    editor.on('selectionUpdate', sel);
    return () => {
      document.removeEventListener('mousedown', close);
      editor.off('selectionUpdate', sel);
    };
  }, [open, editor]);
  // With words selected, the symbol labels them (above or below); otherwise it goes in the text.
  const labelling = !editor.state.selection.empty || editor.isActive('glabel');
  const pickAt = (v: 'above' | 'below' | 'inline') => {
    setAt(v);
    try {
      localStorage.setItem('ll.labelAt', v);
    } catch {
      /* fine */
    }
    if (editor.isActive('glabel')) editor.chain().focus().extendMarkRange('glabel').updateAttributes('glabel', { at: v }).run();
  };
  const body = <>
          {labelling ? (
            <span className="sym-label-head">
              <span>
                <b>Label the selected words</b>
                <span className="hint">Labels appear on the words, with light shading</span>
              </span>
              <span className="seg small-seg" role="radiogroup" aria-label="Position of the label">
                {(['above', 'below', 'inline'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={at === k} className={at === k ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => pickAt(k)}>
                    {k === 'above' ? 'Above' : k === 'below' ? 'Below' : 'In the line'}
                  </button>
                ))}
              </span>
              {editor.isActive('glabel') && (
                <button type="button" className="btn link small" onMouseDown={(e) => e.preventDefault()} onClick={() => (editor.chain().focus().extendMarkRange('glabel').unsetMark('glabel').run(), setOpen(false))}>
                  Remove the label
                </button>
              )}
            </span>
          ) : null}
          <SymbolPicker
            onPick={(a) =>
              labelling
                ? editor.chain().focus().extendMarkRange('glabel').setMark('glabel', { ...a, at }).run()
                : editor.chain().focus().insertContent({ type: 'sym', attrs: a }).run()
            }
            onClose={() => setOpen(false)}
            onSubst={editor.schema.nodes.subst && !editor.view.dom.hasAttribute('data-one-line') && editor.isEditable ? () => editor.chain().focus().insertContent({ type: 'subst', attrs: { options: [] } }).run() : null}
          />
  </>;
  if (sheet) return <ToolSheet editor={editor} title="Symbols and grammar labels" onClose={sheet}>{body}</ToolSheet>;
  return (
    <span className="hl-tool" ref={ref}>
      <button type="button" className={'tool' + (editor.isActive('glabel') ? ' on' : '')} data-tip="Grammar: signs, word classes, verb forms and substitution slots" aria-label="Grammar" aria-haspopup="dialog" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <Glyph icon="labels" />
      </button>
      {open && <span className="hl-pop sym-pop" style={popStyle}>{body}</span>}
    </span>
  );
}

// A grammar label on words: the symbol sits above or below them, and the words get a soft
// bracket in the class colour.
export const GrammarLabel = Mark.create({
  name: 'glabel',
  inclusive: false,
  excludes: 'glabel',
  addAttributes: () => ({
    text: { default: 'V', parseHTML: (el) => el.getAttribute('data-text') || '', renderHTML: (a) => ({ 'data-text': a.text }) },
    shape: { default: 'circle', parseHTML: (el) => el.getAttribute('data-shape') || 'circle', renderHTML: (a) => ({ 'data-shape': a.shape }) },
    tone: { default: 'accent', parseHTML: (el) => el.getAttribute('data-tone') || 'accent', renderHTML: (a) => ({ 'data-tone': a.tone }) },
    at: { default: 'above', parseHTML: (el) => el.getAttribute('data-at') || 'above', renderHTML: (a) => ({ 'data-at': a.at }) },
  }),
  parseHTML: () => [{ tag: 'span.pr-gl' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'pr-gl' }), 0],
});
export const glabelAttrs = (a: Record<string, unknown> = {}) => ({ className: 'pr-gl', 'data-text': String(a.text ?? ''), 'data-shape': String(a.shape ?? 'circle'), 'data-tone': String(a.tone ?? 'accent'), 'data-at': String(a.at ?? 'above') });

export const SymNode = Node.create({
  name: 'sym',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ text: { default: '+' }, shape: { default: 'box' }, tone: { default: 'ink' } }),
  parseHTML: () => [{ tag: 'span[data-sym]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-sym': '' })],
  addNodeView: () => ReactNodeViewRenderer(SymView),
});
