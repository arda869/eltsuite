import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { Awareness } from 'y-protocols/awareness';
import { onPhone } from '../lib/useMedia';
import { NodeSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import type { Thread } from '../collab/Comments';
import type { Suggestion } from '../collab/suggest';
import { COMMENT_HOLD, heldRange } from '../editor/holdSelection';
import { OnPage } from './OnPage';
import { commentLink, joinLines, paperOf, scrollerOf, type Box, type Note, type Place, type Who } from './model';

// A Collab document's comments and suggestions: on its page (DocComments) and in the list of its pane (docNotes).

/** The whole picture or table that is chosen, when a comment can be about it. */
export function wholeChosen(editor: Editor): { from: number; to: number; about: 'picture' | 'table' } | null {
  const s = editor.state.selection;
  if (s instanceof CellSelection) { const $c = s.$anchorCell; for (let d = $c.depth; d > 0; d--) if ($c.node(d).type.name === 'table') return { from: $c.before(d), to: $c.after(d), about: 'table' }; }
  if (s instanceof NodeSelection && !s.node.isInline) return { from: s.from, to: s.to, about: s.node.type.name === 'table' ? 'table' : 'picture' };
  return null;
}
export const wholeName = (about?: string) => (about === 'table' ? 'The table' : about ? 'The picture' : '');

/** A change of words is one card: what goes out and what comes in its place. */
export function changesOf(list: Suggestion[]) {
  const out: { id: string; parts: Suggestion[]; from: number; to: number }[] = [];
  for (const s of list) {
    const last = out.at(-1);
    if (last && last.to === s.from && last.parts[0].by === s.by && last.parts.at(-1)!.kind !== s.kind && last.parts.length < 2) { last.parts.push(s); last.to = s.to; }
    else out.push({ id: 's-' + s.from, parts: [s], from: s.from, to: s.to });
  }
  return out;
}

function linesAt(editor: Editor, from: number, to: number): Box[] {
  if (editor.isDestroyed || to > editor.state.doc.content.size) return [];
  const n = editor.state.doc.nodeAt(from);
  if (n && !n.isText && from + n.nodeSize === to) { const el = editor.view.nodeDOM(from) as HTMLElement | null, b = (el?.querySelector?.('table, img, svg') ?? el)?.getBoundingClientRect?.(); return b?.width ? [{ left: b.left, top: b.top, right: b.right, bottom: b.bottom }] : []; }
  try {
    const a = editor.view.domAtPos(from, 1), z = editor.view.domAtPos(to, -1), r = document.createRange();
    r.setStart(a.node, a.offset); r.setEnd(z.node, z.offset);
    return joinLines([...r.getClientRects()].filter((b) => b.height < 80));
  } catch { return []; }
}

/** What the page and the list show: the open tab’s comments and suggestions first, in the order of the text. */
export function docNotes(o: { threads: Record<string, Thread>; spots: { id: string; from: number }[]; sugg: Suggestion[]; me: string; canComment: boolean; tabOf: (id: string) => string | null }): Note[] {
  const at = new Map(o.spots.map((s) => [s.id, s.from])), changes = changesOf(o.sugg);
  const all: { from: number; n: Note }[] = [
    ...Object.entries(o.threads).map(([id, t]) => {
      const tab = at.has(id) || t.resolved ? null : o.tabOf(id);
      return { from: at.get(id) ?? 1e9, n: {
        id, colour: paperOf(t.by), quote: t.quote || wholeName(t.about), done: !!t.resolved, where: at.has(id) || t.resolved ? undefined : tab ? `In “${tab}”` : 'The words this comment was about have been deleted',
        said: [['', t] as const, ...Object.entries(t.r ?? {}).sort((a, b) => a[1].at - b[1].at)].map(([key, m]) => ({ key, id: m.by, name: m.name, text: m.text, at: m.at, edited: !!m.edited, mayEdit: o.canComment && m.by === o.me && !m.from, mayDelete: o.canComment && m.by === o.me, re: m.re, from: m.from ? 'From the Word file' : undefined })),
      } };
    }),
    ...changes.map((c) => ({ from: c.from, n: { id: c.id, colour: paperOf(c.parts[0].by), said: [{ key: '', id: c.parts[0].by, name: c.parts[0].name, text: '', at: 0 }], change: { out: c.parts.filter((x) => x.kind === 'del').map((x) => x.text).join(''), put: c.parts.filter((x) => x.kind === 'ins').map((x) => x.text).join('') } } })),
  ];
  return all.sort((a, b) => (a.n.done && b.n.done ? (o.threads[b.n.id]?.resolvedAt ?? 0) - (o.threads[a.n.id]?.resolvedAt ?? 0) : a.from - b.from)).map((x) => x.n);
}

/** Who is writing an answer, by the comment they write it in. */
export function useWriting(aw: Awareness | undefined): Record<string, Who[]> {
  const [typing, setTyping] = useState<Record<string, Who[]>>({});
  useEffect(() => {
    if (!aw) return;
    const f = () => { const by: Record<string, Who[]> = {}; aw.getStates().forEach((s, id) => { const x = s as { user?: { name: string; uid?: string }; note?: string }; if (id !== aw.clientID && x.note && x.user) (by[x.note] ??= []).push({ id: x.user.uid ?? '', name: x.user.name }); }); setTyping((was) => (JSON.stringify(was) === JSON.stringify(by) ? was : by)); };
    aw.on('change', f); f();
    return () => aw.off('change', f);
  }, [aw]);
  return typing;
}

type Props = {
  host: HTMLElement; /** On its own page the faces are part of it; inside a lesson the document scrolls by itself. */ page: boolean; editor: Editor; aw: Awareness; me: Who; notes: Note[]; spots: { id: string; from: number; to: number }[]; sugg: Suggestion[]; people: Who[]; typing: Record<string, Who[]>;
  /** Only looking: the page is a clean copy, so conversations open from the list. */ viewing: boolean;
  draft: { n: number; quote: string; from: number; to: number } | null; text: string; setText: (t: string) => void; post: (t: string) => void; cancel: () => void; begin: () => void;
  open: string | null; setOpen: (id: string | null) => void;
  reply: (id: string, t: string) => Promise<boolean>; edit: (id: string, rid: string | null, t: string) => Promise<boolean>; remove: (id: string, rid: string | null) => void; react: (id: string, rid: string | null, emoji: string | null) => void;
  done?: (id: string) => void; reopen?: (id: string) => void; accept?: (id: string, yes: boolean) => void; canComment: boolean; docKey: string; tab: string;
};

export function DocComments(p: Props) {
  const { editor, aw, me, viewing } = p, changes = changesOf(p.sugg), at = new Map(p.spots.map((s) => [s.id, s]));
  // Pressing a suggested change opens it, as pressing commented words does.
  const press = p.setOpen;
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement, f = (e: MouseEvent) => { const t = (e.target as HTMLElement).closest?.('.sg-ins, .sg-del'); if (!t || (e.target as HTMLElement).closest('[data-comment]') || !editor.state.selection.empty) return; const pos = editor.view.posAtDOM(t, 0), c = changes.find((x) => pos >= x.from && pos <= x.to); if (c) press(c.id); };
    dom.addEventListener('click', f);
    return () => dom.removeEventListener('click', f);
  });
  const sel = editor.state.selection, whole = wholeChosen(editor), can = p.canComment && !p.draft && !onPhone() && editor.view.hasFocus() && (whole || (!sel.empty && !!editor.state.doc.textBetween(sel.from, sel.to, ' ').trim()));
  const chosen = can ? linesAt(editor, whole?.from ?? sel.from, whole?.to ?? sel.to)[0] ?? null : null;
  const place: Place = {
    key: p.docKey, me, notes: p.notes, people: p.people, draft: p.draft, text: p.text, setText: p.setText, send: p.post, cancel: p.cancel, chosen, begin: p.begin, open: p.open, setOpen: p.setOpen,
    linesOf: (id) => {
      if (viewing) return [];
      if (id === 'draft') { const r = heldRange(editor, COMMENT_HOLD) ?? p.draft; return r ? linesAt(editor, r.from, r.to) : []; }
      const r = at.get(id) ?? changes.find((c) => c.id === id); return r ? linesAt(editor, r.from, r.to) : [];
    },
    ground: () => {
      const text = editor.view.dom.getBoundingClientRect(), css = getComputedStyle(editor.view.dom), z = text.width / ((editor.view.dom as HTMLElement).offsetWidth || 1);
      const sheet = ((p.page && editor.view.dom.closest('.pg-paper')) || p.host).getBoundingClientRect(), limit = p.page ? document.documentElement.clientWidth : sheet.right;
      // The text itself, or the page while there is only a clean copy of it.
      const box = text.width ? { left: text.left + parseFloat(css.paddingLeft) * z, right: text.right - parseFloat(css.paddingRight) * z, top: text.top, bottom: text.bottom } : sheet;
      const pane = p.page ? document.querySelector('.cd-panes:not(.no-right) > .task-side')?.getBoundingClientRect() : null, nav = p.page ? document.querySelector('.cd-main > .dn:not(.dn-collapsed)')?.getBoundingClientRect() : null;
      return { sheet, text: box, limit, view: { ...(pane?.width && pane.left > box.left ? { right: pane.left - 4 } : {}), ...(nav?.width && nav.right < box.left ? { left: nav.right + 4 } : {}) } };
    },
    typing: p.typing, setTyping: (id) => aw.setLocalStateField('note', id === 'draft' ? null : id),
    reply: p.reply, react: p.canComment ? (id, key, e) => p.react(id, key || null, e) : undefined, edit: (id, key, t) => p.edit(id, key || null, t), remove: (id, key) => p.remove(id, key || null),
    done: p.done, reopen: p.reopen, accept: p.accept, link: p.page ? (id) => commentLink(id, { tab: p.tab === 'default' ? undefined : p.tab }) : undefined,
    canReply: p.canComment, back: () => { if (!viewing) editor.view.focus(); },
  };
  return <OnPage place={place} host={p.host} scroller={p.page ? undefined : scrollerOf(p.host)} />;
}
