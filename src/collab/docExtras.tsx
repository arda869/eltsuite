import { localDay } from '../lib/days';
import { Window } from '../components/Window';
import { ParagraphStyle } from './word/paragraphStyle';
import { ListStyles } from './word/listStyles';
import { REF_NODES } from './word/refNodes';
import { LineParts } from './word/PageExtras';
import { ParagraphBox } from './word/paragraphBox';
import { BUILDING_BLOCKS } from './buildingBlocks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './document-windows.css';
import { PeoplePicker, WinCloseIcon, initialsOf, type PersonOption } from '../components/Window';
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from '@tiptap/react';
import { DateField } from '../components/DateField';
import { deleteWithUndo } from '../editor/deleteWithUndo';

// Collab's Insert and Format additions, as in Google Docs: a date chip, a person chip, bookmarks,
// special characters, building blocks, and spacing for each paragraph.

const fmtDate = (iso: string) => {
  const d = new Date(iso + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
};
const today = () => localDay();

// ---------------------------------------------------------------------------------- date chip
function DateView({ node, updateAttributes, editor }: NodeViewProps) {
  const [open, setOpen] = useState(false);
  return (
    <NodeViewWrapper as="span" className="dx-chip dx-date" contentEditable={false}>
      <button type="button" className="dx-chip-btn" onClick={() => editor.isEditable && setOpen((v) => !v)} aria-label={`Date: ${fmtDate(node.attrs.date)}${editor.isEditable ? '. Change the date' : ''}`}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="1.8" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
        {fmtDate(node.attrs.date)}
      </button>
      {open && <DateField className="dx-date-in" label="Date" autoFocus startOpen required value={node.attrs.date} onChange={(d) => d && updateAttributes({ date: d })} onDone={() => setOpen(false)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') setOpen(false); }} />}
    </NodeViewWrapper>
  );
}
export const DateChip = Node.create({
  name: 'dateChip',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ date: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-date-chip]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes, { 'data-date-chip': '' }), fmtDate(node.attrs.date)],
  renderText: ({ node }) => fmtDate(node.attrs.date),
  addNodeView: () => ReactNodeViewRenderer(DateView),
});

// ---------------------------------------------------------------------------------- person chip
function PersonView({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="dx-chip dx-person" contentEditable={false} title={node.attrs.name}>
      <span className="dx-av" aria-hidden="true" style={{ background: node.attrs.color || 'var(--accent, #c8764a)' }}>{String(node.attrs.name || '?').slice(0, 1).toUpperCase()}</span>
      {node.attrs.name}
    </NodeViewWrapper>
  );
}
export const PersonChip = Node.create({
  name: 'personChip',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ uid: { default: '' }, name: { default: '' }, color: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-person-chip]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes, { 'data-person-chip': '' }), '@' + node.attrs.name],
  renderText: ({ node }) => '@' + node.attrs.name,
  addNodeView: () => ReactNodeViewRenderer(PersonView),
});

// ---------------------------------------------------------------------------------- bookmarks
// A bookmark is a small flag in the text. The sidebar lists them; a link to one opens the document
// there (#bm-<id>).
function BookmarkView({ node, editor, updateAttributes, deleteNode }: NodeViewProps) {
  const [open, setOpen] = useState(false);
  const copy = () => {
    const u = new URL(location.href);
    u.hash = 'bm-' + node.attrs.id;
    void navigator.clipboard?.writeText(u.toString());
    setOpen(false);
  };
  return (
    <NodeViewWrapper as="span" className="dx-bm" contentEditable={false} id={'bm-' + node.attrs.id} data-bm={node.attrs.id}>
      <button type="button" className="dx-bm-btn" aria-label={`Bookmark: ${node.attrs.label || 'bookmark'}`} title={node.attrs.label || 'Bookmark'} onClick={() => setOpen((v) => !v)}>
        <svg width="12" height="14" viewBox="0 0 20 24" fill="currentColor" aria-hidden="true"><path d="M3 2h14v20l-7-5-7 5z" /></svg>
      </button>
      {open && (
        <span className="dx-pop" role="dialog" aria-label="Bookmark">
          {editor.isEditable ? <input className="dx-in" defaultValue={node.attrs.label} placeholder="Name the bookmark" aria-label="Bookmark name" autoFocus onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { updateAttributes({ label: (e.target as HTMLInputElement).value.trim().slice(0, 80) }); setOpen(false); } if (e.key === 'Escape') setOpen(false); }} onBlur={(e) => updateAttributes({ label: e.target.value.trim().slice(0, 80) })} /> : <b>{node.attrs.label || 'Bookmark'}</b>}
          <span className="dx-pop-row">
            <button type="button" className="btn small-btn" onClick={copy}>Copy link</button>
            {editor.isEditable && <button type="button" className="btn link small" onClick={() => deleteWithUndo(deleteNode, editor)}>Delete</button>}
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
}
export const Bookmark = Node.create({
  name: 'bookmark',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ id: { default: '' }, label: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-bookmark]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes, { 'data-bookmark': '', id: 'bm-' + node.attrs.id })],
  addNodeView: () => ReactNodeViewRenderer(BookmarkView),
});
export function bookmarksOf(doc: { descendants: (f: (n: { type: { name: string }; attrs: Record<string, unknown> }, pos: number) => void) => void }) {
  const out: { id: string; label: string; pos: number }[] = [];
  doc.descendants((n, pos) => { if (n.type.name === 'bookmark') out.push({ id: String(n.attrs.id), label: String(n.attrs.label || ''), pos }); });
  return out;
}

// ---------------------------------------------------------------------------------- spacing
// Each paragraph or heading can have its own line spacing and space before and after (in pt).
// A Word file can say “no space at all”, which a pasted margin of 0 does not (lib/docxImport.ts).
const space = (el: HTMLElement, side: string) => { const v = el.getAttribute('data-space-' + side); return v !== null && Number.isFinite(Number(v)) ? Number(v) : null; };
export const ParagraphSpacing = Extension.create({
  name: 'paragraphSpacing',
  addGlobalAttributes: () => [{
    types: ['paragraph', 'heading'],
    attributes: {
      lineHeight: { default: null, parseHTML: (el) => el.style.lineHeight || null, renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}) },
      spaceBefore: { default: null, parseHTML: (el) => space(el, 'before') ?? (parseFloat(el.style.marginTop) || null), renderHTML: (a) => (a.spaceBefore != null ? { style: `margin-top: ${a.spaceBefore}pt` } : {}) },
      spaceAfter: { default: null, parseHTML: (el) => space(el, 'after') ?? (parseFloat(el.style.marginBottom) || null), renderHTML: (a) => (a.spaceAfter != null ? { style: `margin-bottom: ${a.spaceAfter}pt` } : {}) },
    },
  }],
});
/** A Word file’s list keeps its lines close and has room only under the last one. Going on writing after the last, the
 * room goes down to the new last line, so the lines stay as even as they were. */
export const ListRoom = Extension.create<{ on: () => boolean }>({
  name: 'listRoom',
  priority: 1050,
  addOptions: () => ({ on: () => true }),
  addKeyboardShortcuts() {
    return { Enter: () => {
      const { $from, empty } = this.editor.state.selection, d = $from.depth - 1, item = d > 0 ? $from.node(d) : null, list = item ? $from.node(d - 1) : null;
      if (!this.options.on() || !empty || !item || !list || !['listItem', 'taskItem'].includes(item.type.name) || item.childCount > 1 || !$from.parent.content.size) return false;
      const i = $from.index(d - 1), above = i && i === list.childCount - 1 ? list.child(i - 1).firstChild : null, { spaceAfter } = $from.parent.attrs;
      if (above?.type !== $from.parent.type || above.attrs.spaceAfter === spaceAfter) return false;
      const pos = $from.before();
      return this.editor.chain().splitListItem(item.type.name).command(({ tr }) => { const p = tr.doc.nodeAt(pos)!; tr.setNodeMarkup(pos, undefined, { ...p.attrs, spaceAfter: above.attrs.spaceAfter }); return true; }).run();
    } };
  },
});
export function setSpacing(editor: Editor, attrs: { lineHeight?: string | null; spaceBefore?: number | null; spaceAfter?: number | null }) {
  const { from, to } = editor.state.selection;
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (n, pos) => {
    if (n.type.name === 'paragraph' || n.type.name === 'heading') tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...attrs });
  });
  editor.view.dispatch(tr);
  editor.commands.focus();
}
export const currentSpacing = (editor: Editor) => {
  const n = editor.state.selection.$from.parent;
  return { lineHeight: (n.attrs.lineHeight as string | null) ?? null, spaceBefore: (n.attrs.spaceBefore as number | null) ?? null, spaceAfter: (n.attrs.spaceAfter as number | null) ?? null };
};

// ---------------------------------------------------------------------------------- special characters
const CHARS: { group: string; list: [string, string][] }[] = [
  { group: 'Punctuation', list: [['“', 'left double quote'], ['”', 'right double quote'], ['‘', 'left single quote'], ['’', 'apostrophe right single quote'], ['…', 'ellipsis'], ['–', 'en dash'], ['—', 'em dash'], ['·', 'middle dot'], ['•', 'bullet'], ['«', 'left guillemet'], ['»', 'right guillemet'], ['¡', 'inverted exclamation'], ['¿', 'inverted question'], ['§', 'section'], ['¶', 'pilcrow paragraph'], ['†', 'dagger'], ['№', 'numero number']] },
  { group: 'Accents', list: [['á', 'a acute'], ['à', 'a grave'], ['â', 'a circumflex'], ['ä', 'a umlaut'], ['ã', 'a tilde'], ['å', 'a ring'], ['ç', 'c cedilla'], ['é', 'e acute'], ['è', 'e grave'], ['ê', 'e circumflex'], ['ë', 'e umlaut'], ['í', 'i acute'], ['ì', 'i grave'], ['î', 'i circumflex'], ['ï', 'i umlaut'], ['ñ', 'n tilde'], ['ó', 'o acute'], ['ò', 'o grave'], ['ô', 'o circumflex'], ['ö', 'o umlaut'], ['õ', 'o tilde'], ['ø', 'o slash'], ['ú', 'u acute'], ['ù', 'u grave'], ['û', 'u circumflex'], ['ü', 'u umlaut'], ['ß', 'sharp s eszett'], ['ğ', 'g breve turkish'], ['ı', 'dotless i turkish'], ['ş', 's cedilla turkish'], ['İ', 'capital dotted i turkish'], ['æ', 'ae'], ['œ', 'oe'], ['ł', 'l stroke polish'], ['ś', 's acute'], ['ż', 'z dot'], ['č', 'c caron'], ['š', 's caron'], ['ž', 'z caron']] },
  { group: 'Arrows and symbols', list: [['→', 'right arrow'], ['←', 'left arrow'], ['↑', 'up arrow'], ['↓', 'down arrow'], ['↔', 'left right arrow'], ['⇒', 'implies double arrow'], ['✓', 'tick check'], ['✗', 'cross'], ['★', 'star'], ['☆', 'empty star'], ['♥', 'heart'], ['☺', 'smile'], ['♪', 'music note'], ['☐', 'empty box'], ['☑', 'ticked box'], ['©', 'copyright'], ['®', 'registered'], ['™', 'trade mark'], ['°', 'degree']] },
  { group: 'Numbers and money', list: [['½', 'half'], ['⅓', 'third'], ['¼', 'quarter'], ['¾', 'three quarters'], ['×', 'times multiply'], ['÷', 'divide'], ['±', 'plus minus'], ['≈', 'about approximately'], ['≠', 'not equal'], ['≤', 'less or equal'], ['≥', 'greater or equal'], ['²', 'squared'], ['³', 'cubed'], ['€', 'euro'], ['£', 'pound'], ['$', 'dollar'], ['¥', 'yen'], ['₺', 'lira turkish'], ['₹', 'rupee'], ['¢', 'cent']] },
];
export function SpecialChars({ onPick, onClose }: { onPick: (c: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = useMemo(() => CHARS.map((g) => ({ ...g, list: g.list.filter(([c, name]) => !words.length || words.every((w) => name.includes(w) || c === w)) })).filter((g) => g.list.length), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Window steady title="Special characters" className="dx-dialog" onClose={onClose}>
      <input className="dx-in dx-search" type="search" autoFocus placeholder="Find a character, for example arrow or e acute" aria-label="Find a character" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="dx-chars">
        {groups.map((g) => (
          <section key={g.group}>
            <h3>{g.group}</h3>
            <div className="dx-char-row">{g.list.map(([c, name]) => <button key={c} type="button" className="dx-char" title={name} aria-label={name} onClick={() => onPick(c)}>{c}</button>)}</div>
          </section>
        ))}
        {!groups.length && <p className="hint">Nothing matches “{q}”.</p>}
      </div>
    </Window>
  );
}

// ---------------------------------------------------------------------------------- building blocks
export const insertBlock = (editor: Editor, key: string) => {
  const b = BUILDING_BLOCKS.find((x) => x.key === key);
  if (!b) return;
  // Dates in a block are today's date as a chip.
  const withDates = b.content().map((n) => (n.type === 'paragraph' && n.content?.[0]?.text === 'Date: ' && n.content.length === 1 ? { ...n, content: [...n.content, { type: 'dateChip', attrs: { date: today() } }] } : n));
  editor.chain().focus().insertContent(withDates).run();
};

// Choose someone who has this document open or has opened it.
export type MentionPerson = { uid: string; name: string; color: string; online?: boolean };
export function PersonPicker({ people, onPick, onClose, anchor, initialQuery = '' }: { people: MentionPerson[]; onPick: (person: MentionPerson) => void; onClose: () => void; anchor?: {left:number;top:number;bottom?:number}; initialQuery?: string }) {
  // “Add a person” uses the shared people picker (board 08, row 27) in a small window by the text:
  // type to find, Up and Down, Enter adds; Escape clears the search, then closes.
  const ref = useRef<HTMLDivElement>(null);
  const [place,setPlace] = useState({left:24,top:80});
  useEffect(() => {
    const selection = window.getSelection();
    const rect = anchor ?? (selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : undefined);
    setPlace({left:Math.max(12,Math.min(rect?.left || window.innerWidth / 2 - 170,window.innerWidth - 352)),top:Math.max(12,Math.min((rect?.bottom ?? rect?.top ?? 80) + 6,window.innerHeight - 380))});
  }, [anchor?.left,anchor?.top,anchor?.bottom]);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as globalThis.Node)) onClose(); };
    document.addEventListener('pointerdown',outside);
    return () => document.removeEventListener('pointerdown',outside);
  }, [onClose]);
  const sorted = [...people].sort((a,b) => Number(!!b.online) - Number(!!a.online) || a.name.localeCompare(b.name));
  const options: PersonOption[] = sorted.map((person) => ({ key: person.uid, name: person.name, sub: person.online ? 'Here now' : 'Opened this document', face: <span className="wpp-av mention-face" style={{ background: person.color, width: 28, height: 28, fontSize: 11 }} aria-hidden="true">{initialsOf(person.name)}{person.online && <i />}</span> }));
  return createPortal(<div ref={ref} className="mention-picker" role="dialog" aria-label="Add a person" style={place} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {event.preventDefault();event.stopPropagation();onClose();}
  }}>
    <div className="mention-head"><span className="win-kicker">Add a person</span><button type="button" className="win-x" aria-label="Close person picker" onClick={onClose}><WinCloseIcon /></button></div>
    <PeoplePicker single autoFocus label="Find a name" placeholder="Find a name…" initialQuery={initialQuery} options={options} onPick={(o) => { const person = people.find((x) => x.uid === o.key); if (person) onPick(person); }} empty={people.length ? 'No one to choose yet.' : 'No one yet. People are listed here once they’ve opened this document.'} />
  </div>,document.body);
}

export const EXTRA_NODES = [DateChip, PersonChip, Bookmark, ParagraphSpacing, ParagraphStyle, ListStyles, ParagraphBox, LineParts, ...REF_NODES];
export { BUILDING_BLOCKS };
export const newBookmarkId = () => Math.random().toString(36).slice(2, 9);
export { today };
