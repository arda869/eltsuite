import { onPhone } from '../lib/useMedia';
import { mergeAttributes, Node } from '@tiptap/core';
import { PersonFace } from '../components/avatars';
import { apart } from '../lib/tagPicks';
import type { Editor, JSONContent } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { useHeldHeight } from '../components/heldHeight';
import { composing } from '../lib/keys';
import { registerElement } from './elementKinds';

// @tags for the teacher or a learner. The tagged person sees their tag highlighted.
export const TEACHER_TAG = 'teacher';

export const Mention = Node.create({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    id: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-id') || '', renderHTML: (a: { id: string }) => ({ 'data-id': a.id }) },
    label: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-label') || '', renderHTML: (a: { label: string }) => ({ 'data-label': a.label }) },
  }),
  parseHTML: () => [{ tag: 'span[data-mention]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-mention': '', class: 'mention' }), '@' + node.attrs.label],
  renderText: ({ node }) => '@' + node.attrs.label,
});

export function MentionTag({ label, me }: { label: string; me?: boolean }) {
  return <span className={'mention' + (me ? ' me' : '')}>@{label}</span>;
}

// The first name, or the whole one when somebody else has the same first name.
const firstName = (n: string) => n.split(' ')[0];
const callThem = (p: { id: string; name: string }, people: { id: string; name: string }[]) => (people.some((x) => x.id !== p.id && firstName(x.name).toLowerCase() === firstName(p.name).toLowerCase()) ? p.name : firstName(p.name));

// Suggestion list while typing @ in the editor.
export function useMentionMenu(editor: Editor | null, people: { id: string; name: string; /** Beside a name that two people have. */ note?: string }[], teacherTag = true, /** Something else than people behind the @, such as an email’s chips: what goes in the text. */ put?: (id: string) => JSONContent) {
  const [state, setState] = useState<{ from: number; query: string; top: number; left: number } | null>(null);
  const [index, setIndex] = useState(0);
  // Closed with Escape: it stays closed for this @ until a new one is typed.
  const dismissed = useRef(-1);
  useEffect(() => {
    if (!editor) return;
    const check = () => {
      const { $from, empty } = editor.state.selection;
      if (!empty || !$from.parent.isTextblock) return setState(null);
      const before = $from.parent.textBetween(0, $from.parentOffset, '\u0000', '\u0000');
      const m = /(?:^|[\s(])@([\p{L}' ]{0,24})$/u.exec(before);
      if (!m || m[1].includes('  ')) return (dismissed.current = -1), setState(null);
      const from = $from.pos - m[1].length - 1;
      if (dismissed.current === from) return setState(null);
      // By the @, so the list doesn’t follow the words as you type.
      const c = editor.view.coordsAtPos(from);
      setState({ from, query: m[1], top: c.bottom + 6, left: c.left });
      setIndex(0);
    };
    editor.on('selectionUpdate', check);
    editor.on('update', check);
    return () => {
      editor.off('selectionUpdate', check);
      editor.off('update', check);
    };
  }, [editor]);
  // In a lesson, @Teacher reaches the class teacher; in a chat everyone is named.
  const all: typeof people = teacherTag ? [{ id: TEACHER_TAG, name: 'Teacher' }, ...people] : people;
  const q = state?.query.trim().toLowerCase() ?? '';
  const items = state ? all.filter((p) => p.name.toLowerCase().split(' ').some((w) => w.startsWith(q)) || p.name.toLowerCase().startsWith(q)).slice(0, put ? 24 : 8) : [];
  const choose = (p: { id: string; name: string }) => {
    if (!editor || !state) return;
    const to = editor.state.selection.from;
    setState(null);
    if (put) return void editor.chain().focus().insertContentAt({ from: state.from, to }, put(p.id)).run();
    editor.chain().focus().insertContentAt({ from: state.from, to }, [{ type: 'mention', attrs: { id: p.id, label: p.id === TEACHER_TAG ? 'Teacher' : callThem(p, people) } }, { type: 'text', text: ' ' }]).run();
  };
  useEffect(() => {
    if (!state || !items.length) return;
    const key = (e: KeyboardEvent) => {
      // Only keys typed in this editor, and never half-way through a word typed with an IME.
      if (composing(e) || !editor?.view.dom.contains(e.target as globalThis.Node)) return;
      if (e.key === 'ArrowDown') setIndex((i) => (i + 1) % items.length);
      else if (e.key === 'ArrowUp') setIndex((i) => (i - 1 + items.length) % items.length);
      else if (e.key === 'Enter' || e.key === 'Tab') choose(items[index]);
      else if (e.key === 'Escape') (dismissed.current = state.from), setState(null);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    if (state && items.length) dom.setAttribute('aria-activedescendant', 'mention-o-' + index);
    else if (dom.getAttribute('aria-activedescendant')?.startsWith('mention-')) dom.removeAttribute('aria-activedescendant');
  });
  return { state, items, people, index, choose, setIndex };
}

export function MentionMenu({ menu, things }: { menu: ReturnType<typeof useMentionMenu>; /** What is listed when it isn’t people: its heading. */ things?: string }) {
  const mouse = useRef(false);
  const list = useRef<HTMLDivElement>(null), people = menu.people;
  const from = menu.state?.from, open = from !== undefined && menu.items.length > 0;
  useHeldHeight(list, open && from + 1);
  // As many as it opened with: it keeps that height and place while you type.
  const first = useRef({ from: -1, n: 0 });
  if (open && first.current.from !== from) first.current = { from, n: menu.items.length };
  if (!open) first.current.from = -1;
  if (!menu.state || !menu.items.length) return null;
  // Below the @, or above it when there is no room below.
  // Rows can be taller (a second line, a finger's room), so above it stands on the line being written.
  const h = 34 + first.current.n * 46;
  // On a phone above whenever a few names fit there: what is below can be behind the keyboard, which the window's height doesn't know of.
  const up = menu.state.top - 38, phone = onPhone();
  const place = (phone && up > 140) || menu.state.top + h > (window.visualViewport?.height ?? window.innerHeight) - 8 ? { bottom: window.innerHeight - menu.state.top + 30, ...(phone ? { maxHeight: up, overflowY: 'auto' as const, boxSizing: 'border-box' as const } : {}) } : { top: menu.state.top };
  return (
    <div ref={list} className={'mention-menu' + (things ? ' of-things' : '')} id="mention-list" style={{ position: 'fixed', ...place, left: Math.max(8, Math.min(menu.state.left, window.innerWidth - 238)) }} role="listbox" aria-label={things ?? 'Tag someone'} onMouseMove={() => (mouse.current = true)}>
      <span className="slash-group" aria-hidden="true">{things ?? 'Tag someone'}</span>
      {menu.items.map((p, i) => (
        <div
          key={p.id}
          id={'mention-o-' + i}
          role="option"
          aria-selected={i === menu.index}
          className={'mention-item' + (i === menu.index ? ' on' : '')}
          onMouseDown={(e) => {
            e.preventDefault();
            menu.choose(p);
          }}
          onMouseMove={() => mouse.current && i !== menu.index && menu.setIndex(i)}
        >
          {things ? null : p.id === TEACHER_TAG ? <span className="rf-av" aria-hidden="true">T</span> : <span aria-hidden="true"><PersonFace id={p.id} name={p.name} size={24} /></span>}
          <span className="mention-who">{p.name}{(p.note || apart(p, people)) && <small>{p.note || apart(p, people)}</small>}</span>
        </div>
      ))}
    </div>
  );
}

registerElement('mention', { name: 'Mention' });
