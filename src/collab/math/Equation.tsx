import { useEffect, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { openElementSettings, registerElement, type ElementProps } from '../../editor/elementKinds';
import { PSection, PSeg } from '../../editor/ElementPanel';
import { NSelect } from '../../components/Select';
import { equationHtml, mathml } from './mathml';
import { hasGap, parse } from './parse';
import { PALETTE, putPiece } from './palette';
import { FMT, keepLook } from '../keepLook';
import { useEquationCss } from './equationCss';
import './equation.css';

// An equation in a document, in a line of words or on a line of its own. Only documents have it. What is typed is
// kept as it is; the browser draws it (mathml.ts). It is written in the pane at the right, with buttons for people
// who don't know LaTeX.
export const Equation = Node.create({
  name: 'equation',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({
    fmt: FMT,
    source: { default: '', parseHTML: (el: HTMLElement) => (el.getAttribute('data-equation') ?? el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? '').slice(0, 4000), renderHTML: (a: { source: string }) => ({ 'data-equation': a.source }) },
    display: { default: false, parseHTML: (el: HTMLElement) => el.hasAttribute('data-display') || el.getAttribute('display') === 'block', renderHTML: (a: { display: boolean }) => (a.display ? { 'data-display': '' } : {}) },
  }),
  addProseMirrorPlugins() { return [keepLook(this.type)]; },
  parseHTML: () => [{ tag: 'span[data-equation]' }, { tag: 'math', getAttrs: (el) => ((el as HTMLElement).querySelector('annotation[encoding="application/x-tex"]') ? null : false) }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes), String(node.attrs.source)],
  renderText: ({ node }) => String(node.attrs.source ?? ''),
  addNodeView() {
    useEquationCss();
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('span');
      dom.className = 'eq-node'; dom.contentEditable = 'false';
      const draw = (n: PMNode) => { dom.innerHTML = equationHtml(n.attrs); dom.classList.toggle('is-new', !String(n.attrs.source).trim()); dom.classList.toggle('is-own', !!n.attrs.display); };
      draw(node);
      dom.addEventListener('dblclick', () => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number' && editor.isEditable) openElementSettings(editor, pos); });
      return { dom, update: (n) => { if (n.type.name !== 'equation') return false; draw(n); return true; }, ignoreMutation: () => true };
    };
  },
});
export function insertEquation(editor: Editor, source = '') {
  const { from, $from } = editor.state.selection, alone = $from.parent.type.name === 'paragraph' && !$from.parent.content.size;
  editor.chain().focus().insertContent({ type: 'equation', attrs: { source, display: alone } }).run();
  let at = -1;
  editor.state.doc.nodesBetween(Math.max(0, from - 1), Math.min(editor.state.doc.content.size, from + 2), (n, pos) => { if (n.type.name === 'equation' && at < 0) at = pos; });
  if (at < 0) return;
  editor.commands.setNodeSelection(at);
  if (alone) setOwnLine(editor, at, true);
  openElementSettings(editor, at);
}
/** On a line of its own, in the middle: the words before and after it become paragraphs of theirs. One step. */
export function setOwnLine(editor: Editor, pos: number, own: boolean) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== 'equation') return;
  let tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, display: own }), at = pos;
  const $p = tr.doc.resolve(pos), para = $p.parent;
  if (own && para.type.name === 'paragraph') {
    const before = para.textBetween(0, $p.parentOffset, undefined, '\uFFFC').trim(), after = para.textBetween($p.parentOffset + 1, para.content.size, undefined, '\uFFFC').trim();
    if (after) tr = tr.split(pos + 1);
    if (before) { tr = tr.split(pos); at = pos + 2; }
    const $n = tr.doc.resolve(at);
    tr.setNodeMarkup($n.before(), undefined, { ...$n.parent.attrs, textAlign: 'center' });
  } else if (!own && para.childCount === 1 && para.attrs.textAlign === 'center') tr.setNodeMarkup($p.before(), undefined, { ...para.attrs, textAlign: null });
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
}

const drawn = new Map<string, string>();
const face = (s: string) => { let h = drawn.get(s); if (!h) { h = mathml(s, false); drawn.set(s, h); } return h; };
function EquationPanel({ node, update, editor, pos }: ElementProps) {
  const source = String(node.attrs.source ?? ''), [text, setText] = useState(source), [group, setGroup] = useState('parts'), box = useRef<HTMLTextAreaElement>(null), typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(source); }, [source]);
  // A new one is ready to type in, once the pane has come to it.
  useEffect(() => { if (source.trim()) return; const t = window.setTimeout(() => box.current?.focus(), 80); return () => window.clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: string, from?: number, to?: number) => { setText(v); update({ source: v }); if (from !== undefined) requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(from, to ?? from); }); };
  const put = (piece: string) => { const el = box.current, a = el?.selectionStart ?? text.length, r = putPiece(text, a, el?.selectionEnd ?? a, piece); set(r.text, r.from, r.to); };
  const { of, problems } = parse(text), now = PALETTE.find((p) => p.k === group)!, unknown = problems.filter((p) => /^\\[a-z]/i.test(p) && !/^\\(right|end)/.test(p));
  return (
    <>
      <PSection title="Equation">
        <textarea ref={box} data-emoji="off" className="eq-source" aria-label="Equation" aria-describedby="eq-how" rows={3} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={text} maxLength={4000} placeholder="a^2 + b^2 = c^2"
          onFocus={() => { typing.current = true; }} onBlur={() => { typing.current = false; }} onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey) { const at = text.indexOf('□', e.currentTarget.selectionEnd), first = at < 0 ? text.indexOf('□') : at; if (first >= 0 && (e.currentTarget.selectionStart !== first || at > 0)) { e.preventDefault(); e.currentTarget.setSelectionRange(first, first + 1); } }
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); editor.chain().focus().setTextSelection(pos + 1).run(); }
          }} />
        <p className="hint" id="eq-how">{unknown.length ? `We don’t know ${unknown[0]}. Check its spelling, or use a button below.` : problems.length ? 'A bracket is still open.' : hasGap(of) && text ? 'Press Tab to go to the next box to fill in.' : 'Type 1/2, x^2, sqrt(x) or pi, or use the buttons. LaTeX works too.'}</p>
      </PSection>
      <PSection title="Add">
        <span className="el-field"><NSelect aria-label="What to add" value={group} onChange={(e) => setGroup(e.target.value)}>{PALETTE.map((p) => <option key={p.k} value={p.k}>{p.label}</option>)}</NSelect></span>
        <div className={'eq-keys' + (now.wide ? ' is-wide' : '')} role="group" aria-label={now.label}>
          {now.pieces.map((p) => <button key={p.say} type="button" aria-label={p.say} data-tip={p.say} onMouseDown={(e) => e.preventDefault()} onClick={() => put(p.put)}>{now.wide && <span className="eq-say">{p.say}</span>}<span className="eq" aria-hidden="true" dangerouslySetInnerHTML={{ __html: face(p.draw ?? p.put) }} /></button>)}
        </div>
      </PSection>
      <PSection title="Look">
        <PSeg label="Where it goes" value={node.attrs.display ? 'own' : 'line'} options={[['line', 'With the words'], ['own', 'On its own line']]} set={(v) => setOwnLine(editor, pos, v === 'own')} />
      </PSection>
    </>
  );
}
registerElement('equation', { name: 'Equation', choices: () => [], Panel: EquationPanel });
