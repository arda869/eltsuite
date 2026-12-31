import { useEffect, useRef } from 'react';
import { Mark, mergeAttributes, Node } from '@tiptap/core';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import Placeholder from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import type { EmailDef, Run } from '../../functions/emails/render.js';
import { safeLink } from '../../functions/emails/render.js';
import { MentionMenu, useMentionMenu } from '../editor/Mention';
import { composing } from '../lib/keys';

// The words of one block of an email, with its chips in the text. What is typed is kept as runs (functions/emails/render.js),
// never as HTML. @ lists the chips.

const Chip = Node.create({
  name: 'chip', group: 'inline', inline: true, atom: true, selectable: true,
  addAttributes: () => ({ c: { default: '' }, p: { default: '' }, e: { default: '' }, a: { default: '' }, label: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-chip]', getAttrs: (el) => ({ c: (el as HTMLElement).dataset.chip, p: (el as HTMLElement).dataset.before, e: (el as HTMLElement).dataset.empty, a: (el as HTMLElement).dataset.address, label: (el as HTMLElement).dataset.label }) }],
  renderHTML: ({ node: { attrs: x }, HTMLAttributes: _ }) => ['span', { class: 'em-chip' + (x.a ? ' is-link' : ''), 'data-chip': x.c, 'data-before': x.p, 'data-empty': x.e, 'data-label': x.label, 'data-address': x.a }, x.p + x.label],
  renderText: ({ node }) => node.attrs.p + node.attrs.label,
});
const Goes = Mark.create({
  name: 'goes', inclusive: false,
  addAttributes: () => ({ l: { default: null }, u: { default: null } }),
  parseHTML: () => [{ tag: 'a[href]', getAttrs: (el) => { const u = safeLink((el as HTMLAnchorElement).getAttribute('href')); return u ? { u } : false; } }],
  renderHTML: ({ mark, HTMLAttributes: _ }) => ['span', mergeAttributes({ class: 'em-goes', title: mark.attrs.u ?? '' }), 0],
});

const nameOf = (def: EmailDef, r: { c?: string; a?: string }) => (r.a ? def.links?.find((x) => x.k === r.a) : def.chips.find((x) => x.k === r.c))?.label ?? 'Chip';
const marksOf = (r: Run) => [...(r.b ? [{ type: 'bold' }] : []), ...(r.i ? [{ type: 'italic' }] : []), ...(r.l || r.u ? [{ type: 'goes', attrs: { l: r.l ?? null, u: r.u ?? null } }] : [])];
const toDoc = (def: EmailDef, runs: Run[]): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', content: runs.flatMap((r): JSONContent[] => {
  const marks = marksOf(r);
  if (r.c || r.a) return [{ type: 'chip', attrs: { c: r.c ?? '', a: r.a ?? '', p: r.p ?? '', e: r.e ?? '', label: nameOf(def, r) }, marks }];
  return (r.s ?? '').split('\n').flatMap((s, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...(s ? [{ type: 'text', text: s, marks }] : [])]);
}) }] });
function toRuns(doc: JSONContent): Run[] {
  const out: Run[] = [];
  (doc.content ?? []).forEach((p, i) => {
    if (i) out.push({ s: '\n' });
    for (const n of p.content ?? []) {
      const b = n.marks?.some((m) => m.type === 'bold'), it = n.marks?.some((m) => m.type === 'italic'), go = n.marks?.find((m) => m.type === 'goes')?.attrs;
      const look = { ...(b ? { b: true } : {}), ...(it ? { i: true } : {}) };
      if (n.type === 'chip') out.push(n.attrs?.a ? { a: n.attrs.a } : { c: n.attrs?.c, ...(n.attrs?.p ? { p: n.attrs.p } : {}), ...(n.attrs?.e ? { e: n.attrs.e } : {}), ...look });
      else {
        const r: Run = { s: n.type === 'hardBreak' ? '\n' : n.text ?? '', ...look, ...(go?.l ? { l: go.l } : go?.u ? { u: go.u } : {}) }, last = out.at(-1), { s: a, ...x } = last ?? {}, { s: c, ...y } = r;
        if (last?.s !== undefined && n.type !== 'hardBreak' && JSON.stringify(x) === JSON.stringify(y)) last.s = a! + c; else out.push(r);
      }
    }
  });
  // One run where the look is the same on both sides of a new line.
  return out.reduce<Run[]>((all, r) => { const last = all.at(-1); if (last?.s !== undefined && r.s !== undefined && last.b === r.b && last.i === r.i && last.l === r.l && last.u === r.u) last.s += r.s; else all.push({ ...r }); return all; }, []);
}

export type ChipAt = { editor: Editor; pos: number; c: string; a: string; p: string; e: string };
export type WordsAt = { editor: Editor; look: boolean; chip: ChipAt | null };
type Props = {
  def: EmailDef; runs: Run[]; onRuns: (r: Run[]) => void; label: string; placeholder?: string; className?: string;
  /** Bold, italic, links and new lines. */ look?: boolean;
  /** Which chips it can take: a button's words have none. */ chips?: boolean;
  onAt: (at: WordsAt) => void; onEnter?: () => void; onEmptied?: () => void; id?: string;
};
export function Words({ def, runs, onRuns, label, placeholder, className = '', look = false, chips = true, onAt, onEnter, onEmptied, id }: Props) {
  const now = useRef({ onRuns, onAt, onEnter, onEmptied }), told = useRef(JSON.stringify(runs));
  now.current = { onRuns, onAt, onEnter, onEmptied };
  const at = (editor: Editor) => {
    const s = editor.state.selection, n = s instanceof NodeSelection && s.node.type.name === 'chip' ? s.node : null;
    now.current.onAt({ editor, look, chip: n ? { editor, pos: s.from, c: n.attrs.c, a: n.attrs.a, p: n.attrs.p, e: n.attrs.e } : null });
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false, strike: false, history: false, dropcursor: false, gapcursor: false, ...(look ? {} : { bold: false, italic: false, hardBreak: false }) }),
      Chip, ...(look ? [Goes] : []), Placeholder.configure({ placeholder: placeholder ?? '', showOnlyCurrent: false }),
    ],
    content: toDoc(def, runs),
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': label, 'aria-multiline': String(look), class: 'em-words' },
      handleKeyDown: (view, e) => {
        if (composing(e)) return false;
        if (e.key === 'Enter' && !e.shiftKey) { now.current.onEnter?.(); return true; }
        if (e.key === 'Enter' && !look) return true;
        if (e.key === 'Backspace' && view.state.doc.textContent === '' && view.state.doc.content.size <= 2 && now.current.onEmptied) { now.current.onEmptied(); return true; }
        return false;
      },
      transformPastedText: (t) => (look ? t : t.replace(/\s+/g, ' ')),
    },
    onUpdate: ({ editor: e }) => { const r = toRuns(e.getJSON()); told.current = JSON.stringify(r); now.current.onRuns(r); },
    onFocus: ({ editor: e }) => at(e as Editor),
    onSelectionUpdate: ({ editor: e }) => { if (e.isFocused) at(e as Editor); },
  });
  // Undo, an earlier version, or somebody else's change.
  useEffect(() => { const s = JSON.stringify(runs); if (editor && s !== told.current) { told.current = s; editor.commands.setContent(toDoc(def, runs), false); } }, [runs, editor, def]);
  const items = chips ? [...def.chips.map((c) => ({ id: 'c:' + c.k, name: c.label })), ...(look ? (def.links ?? []).map((l) => ({ id: 'a:' + l.k, name: l.label, note: 'The address, written out' })) : [])] : [];
  const menu = useMentionMenu(editor, items, false, (x) => chipNode(def, x));
  return <div className={'em-w ' + className} id={id} data-words=""><EditorContent editor={editor} /><MentionMenu menu={menu} things="Chips" /></div>;
}
export const chipNode = (def: EmailDef, x: string): JSONContent => { const [w, k] = [x.slice(0, 1), x.slice(2)], r = w === 'a' ? { a: k } : { c: k }; return { type: 'chip', attrs: { c: '', a: '', p: '', e: '', ...r, label: nameOf(def, r) } }; };
export const chipName = nameOf;
/** The words before a chip, or the ones for when it is empty. The chip stays chosen. */
export function setChip({ editor, pos }: ChipAt, words: { p?: string; e?: string }) {
  editor.commands.command(({ tr }) => { const n = tr.doc.nodeAt(pos); if (n?.type.name !== 'chip') return false; tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...words }); tr.setSelection(NodeSelection.create(tr.doc, pos)); return true; });
}
