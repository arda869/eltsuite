import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { Awareness } from 'y-protocols/awareness';
import { NodeSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import type { Thread } from '../collab/Comments';
import type { Suggestion } from '../collab/suggest';
import { colorOf } from '../collab/people';
import { COMMENT_HOLD, heldRange } from '../editor/holdSelection';
import { OnPage } from './OnPage';
import type { Box, Note, Place, Way, Who } from './model';

// A Collab document's comments and suggestions, as notes on its page.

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
  if (n && !n.isText && from + n.nodeSize === to) { const el = editor.view.nodeDOM(from) as HTMLElement | null, b = (el?.querySelector?.('table, img, svg') ?? el)?.getBoundingClientRect?.(); return b?.width ? [b] : []; }
  try {
    const a = editor.view.domAtPos(from, 1), z = editor.view.domAtPos(to, -1), r = document.createRange();
    r.setStart(a.node, a.offset); r.setEnd(z.node, z.offset);
    const all = [...r.getClientRects()].filter((b) => b.width > 1 && b.height > 1 && b.height < 80);
    // The pieces of a line are one box.
    return all.reduce<Box[]>((out, b) => { const l = out.at(-1); if (l && b.top < l.bottom - 4 && b.bottom > l.top + 4) { l.left = Math.min(l.left, b.left); l.right = Math.max(l.right, b.right); l.bottom = Math.max(l.bottom, b.bottom); l.top = Math.min(l.top, b.top); } else out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }); return out; }, []);
  } catch { return []; }
}

type Props = {
  way: Way; host: HTMLElement; editor: Editor; aw: Awareness; me: Who; threads: Record<string, Thread>; spots: { id: string; from: number; to: number }[]; sugg: Suggestion[]; people: Who[];
  draft: { quote: string; from: number; to: number } | null; text: string; setText: (t: string) => void; post: (t: string) => void; cancel: () => void; begin: () => void;
  open: string | null; setOpen: (id: string | null) => void;
  reply: (id: string, t: string) => Promise<boolean>; edit: (id: string, rid: string | null, t: string) => Promise<boolean>; remove: (id: string, rid: string | null) => void; react: (id: string, rid: string | null, emoji: string | null) => void;
  done?: (id: string) => void; reopen: (id: string) => void; accept?: (parts: Suggestion[], yes: boolean) => void; canComment: boolean; paneOpen: boolean; out: boolean; lane: boolean;
};

export function DocComments(p: Props) {
  const { editor, aw, me } = p, [typing, setTyping] = useState<Record<string, Who[]>>({});
  useEffect(() => {
    const f = () => { const by: Record<string, Who[]> = {}; aw.getStates().forEach((s, id) => { const x = s as { user?: { name: string; uid?: string }; note?: string }; if (id !== aw.clientID && x.note && x.user) (by[x.note] ??= []).push({ id: x.user.uid ?? '', name: x.user.name }); }); setTyping((was) => (JSON.stringify(was) === JSON.stringify(by) ? was : by)); };
    aw.on('change', f); f();
    return () => aw.off('change', f);
  }, [aw]);
  const changes = changesOf(p.sugg), at = new Map(p.spots.map((s) => [s.id, s]));
  // Pressing a suggested change opens it, as pressing commented words does.
  const press = p.setOpen;
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement, f = (e: MouseEvent) => { const t = (e.target as HTMLElement).closest?.('.sg-ins, .sg-del'); if (!t || (e.target as HTMLElement).closest('[data-comment]')) return; const pos = editor.view.posAtDOM(t, 0), c = changes.find((x) => pos >= x.from && pos <= x.to); if (c) press(c.id); };
    dom.addEventListener('click', f);
    return () => dom.removeEventListener('click', f);
  });
  const notes: Note[] = [
    ...Object.entries(p.threads).filter(([id, t]) => !t.resolved && at.has(id)).map(([id, t]): Note => ({
      id, colour: colorOf(t.by), quote: t.quote || wholeName(t.about),
      said: [['', t] as const, ...Object.entries(t.r ?? {}).sort((a, b) => a[1].at - b[1].at)].map(([key, m]) => ({ key, id: m.by, name: m.name, text: m.text, at: m.at, edited: !!m.edited, mine: m.by === me.id, re: m.re, from: m.from ? 'From the Word file' : undefined })),
    })),
    ...changes.map((c): Note => ({ id: c.id, colour: colorOf(c.parts[0].by), said: [{ key: '', id: c.parts[0].by, name: c.parts[0].name, text: '', at: 0, mine: false }], change: { out: c.parts.filter((x) => x.kind === 'del').map((x) => x.text).join(''), put: c.parts.filter((x) => x.kind === 'ins').map((x) => x.text).join('') } })),
  ];
  const sel = editor.state.selection, whole = wholeChosen(editor), can = p.canComment && !p.draft && editor.view.hasFocus() && (whole || (!sel.empty && !!editor.state.doc.textBetween(sel.from, sel.to, ' ').trim()));
  const chosen = can ? linesAt(editor, whole?.from ?? sel.from, whole?.to ?? sel.to)[0] ?? null : null;
  const box = p.host.ownerDocument.querySelector('.cd-panes > .task-side .cd-side')?.getBoundingClientRect(), tabs = p.host.ownerDocument.querySelector('.cd-panes > .task-side .cd-side > .cd-tabs')?.getBoundingClientRect();
  const place: Place = {
    me, notes, people: p.people, draft: p.draft, text: p.text, setText: p.setText, send: p.post, cancel: p.cancel, chosen, begin: p.begin, open: p.open, setOpen: p.setOpen,
    linesOf: (id) => {
      if (id === 'draft') { const r = heldRange(editor, COMMENT_HOLD) ?? p.draft; return r ? linesAt(editor, r.from, r.to) : []; }
      const r = at.get(id) ?? changes.find((c) => c.id === id); return r ? linesAt(editor, r.from, r.to) : [];
    },
    ground: () => {
      const text = editor.view.dom.getBoundingClientRect(), sheet = (editor.view.dom.closest('.pg-paper') ?? p.host).getBoundingClientRect(), css = getComputedStyle(editor.view.dom), limit = document.documentElement.clientWidth, z = text.width / ((editor.view.dom as HTMLElement).offsetWidth || 1);
      return { sheet, text: { left: text.left + parseFloat(css.paddingLeft) * z, right: text.right - parseFloat(css.paddingRight) * z, top: text.top, bottom: text.bottom }, limit, free: p.paneOpen ? 20 : limit - sheet.right };
    },
    typing, setTyping: (id) => aw.setLocalStateField('note', id === 'draft' ? null : id),
    reply: p.reply, react: p.canComment ? (id, key, e) => p.react(id, key || null, e) : undefined, edit: (id, key, t) => p.edit(id, key || null, t), remove: (id, key) => p.remove(id, key || null),
    done: p.done, accept: p.accept ? (id, yes) => { const c = changes.find((x) => x.id === id); if (c) { p.setOpen(null); p.accept!(c.parts, yes); } } : undefined,
    canReply: p.canComment, back: () => editor.view.focus(),
  };
  return <OnPage place={place} way={p.way} host={p.host} out={p.out} lane={p.lane && box ? { left: box.left + 16, width: box.width - 32, top: (tabs?.bottom ?? box.top) + 8 } : null} onUndo={p.reopen} />;
}
