import { useRef, useState } from 'react';
import { useDismiss } from '../../lib/useDismiss';
import type { JSONContent } from '@tiptap/react';
import { GONE, listOf, pageList, refText, type RefNode, type Refs, type Show } from '../refs';
import { EndnoteList, listNodes, ListView, type Head } from './ListView';
import { pageLabel, pageOf, usePaged } from './pageNumbers';
import { PhoneSheet } from '../../components/phone/PhoneSheet';
import { usePhone } from '../../lib/useMedia';
import '../doc-sheet.css';
import '../text-pane.css';

// The same references for someone who only reads the document (Viewing, and learners): cross-references and contents
// that go where they point when clicked, and notes that open.
const rootOf = (el: Element | null) => el?.closest('.cd-view') ?? null;
/** Each part that can be found again carries a key (viewRef below). */
const find = (root: Element | null, key: string | undefined) => (key ? root?.querySelector(`[data-ref-id="${key}"]`) ?? null : null);
const go = (from: Element | null, key: string | undefined) => {
  const el = find(rootOf(from), key) as HTMLElement | null;
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (!el.matches('button, a')) el.tabIndex = -1;
  el.focus({ preventScroll: true });
};
export type ReadKeys = Map<RefNode, string>;
export function readKeys(refs: Refs, heads: Head[]): ReadKeys {
  const out: ReadKeys = new Map();
  for (const n of [...refs.all.map((t) => t.node), ...refs.entries.map((e) => e.node), ...heads.map((h) => h.node)]) if (!out.has(n)) out.set(n, 'k' + out.size);
  return out;
}
const pagesIn = (from: Element | null, keys: ReadKeys, nodes: RefNode[]) => {
  const root = rootOf(from), els = nodes.map((n) => find(root, keys.get(n))).filter(Boolean) as Element[], pages = els.map((e) => pageOf(e));
  return !els.length || pages[0] === null ? null : pageList(pages as number[], (p) => pageLabel(els[0], p) ?? '');
};
export function ReadXref({ node, refs, keys }: { node: JSONContent; refs: Refs; keys: ReadKeys }) {
  const ref = useRef<HTMLButtonElement>(null), a = node.attrs ?? {}, t = refs.byId.get(String(a.target ?? '')), show = (a.show ?? 'num') as Show;
  const text = usePaged(() => refText(t, show, () => pagesIn(ref.current, keys, [t!.node])), [t, show]);
  if (!t || text === null) return <span className="doc-xref is-gone">{GONE}</span>;
  const note = (t.kind === 'footnote' || t.kind === 'endnote') && show === 'num';
  return <button ref={ref} type="button" className="doc-xref" title="Go to it" onClick={(e) => go(e.currentTarget, keys.get(t.node))}>{note ? <sup>{text}</sup> : text}</button>;
}
export function ReadList({ node, refs, heads, keys }: { node: JSONContent; refs: Refs; heads: Head[]; keys: ReadKeys }) {
  const ref = useRef<HTMLElement>(null), of = listOf(node.attrs?.of), nodes = listNodes(of, heads, refs), wants = of === 'index' || !!node.attrs?.pages;
  const paged = usePaged(() => (wants ? nodes.map((n) => pagesIn(ref.current, keys, [n]) && pageOf(find(rootOf(ref.current), keys.get(n)))) : null), [nodes.length, wants, refs]);
  return <nav ref={ref} className="doc-toc" aria-label={of === 'index' ? 'Index' : of === 'headings' ? 'Table of contents' : `List of ${of.toLowerCase()}s`}>
    <ListView of={of} heads={heads} refs={refs} paged={!!paged?.some((p) => p !== null)} pages={(n) => (paged ? pagesIn(ref.current, keys, n) : null)} go={(n) => go(ref.current, keys.get(n))} /></nav>;
}
export function ReadNote({ node, refs, id }: { node: RefNode; refs: Refs; id?: string }) {
  const [open, setOpen] = useState(false), phone = usePhone(), note = refs.notes.get(node), ref = useDismiss<HTMLSpanElement>(open && !phone, () => setOpen(false)), what = node.attrs?.kind === 'end' ? 'Endnote' : 'Footnote';
  if (!note) return null;
  return <span className="doc-fn-wrap" ref={ref}>
    <button type="button" data-ref-id={id} className="doc-fn is-read" aria-expanded={open} aria-label={`${what} ${note.label}`} onClick={() => setOpen((v) => !v)}>{note.label}</button>
    {open && phone && <PhoneSheet title={`${what} ${note.label}`} clear className="note-sheet" onClose={() => setOpen(false)}><p>{note.text || 'This note is empty.'}</p></PhoneSheet>}
    {open && !phone && <span className="doc-fn-pop" role="dialog" aria-label={`${what} ${note.label}`}><b>{what} {note.label}</b><span className="doc-fn-words">{note.text || 'This note is empty.'}</span></span>}
  </span>;
}
export function ReadEnds({ refs, keys }: { refs: Refs; keys: ReadKeys }) {
  const ref = useRef<HTMLElement>(null);
  return refs.end.length ? <section ref={ref} className="doc-ends" aria-label="Endnotes"><EndnoteList refs={refs} go={(n) => go(ref.current, keys.get(n))} /></section> : null;
}
