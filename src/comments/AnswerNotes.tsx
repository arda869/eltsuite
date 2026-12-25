import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Annotation, Code } from '../lib/annotations';
import { OnPage } from './OnPage';
import { paperOf, type Box, type Place, type Way, type Who } from './model';

// A learner's written answer with the teacher's comments as notes on it. Choosing words opens one note for both: a
// correction code, or a comment.

export type Talking = { me: Who; reply?: (id: string, text: string) => Promise<unknown> };
type Give = { start: number; end: number; quote: string; kind: Annotation['kind']; code?: string; comment?: string };
type Props = { way: Way; anns: Annotation[]; codes: Code[]; editable?: boolean; onAdd?: (a: Give) => void; onRemove?: (id: string) => void; talking?: Talking; children: ReactNode };

// Only the learner's words count: a code written over them is ours.
const words = (root: HTMLElement) => { const out: Text[] = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.am-code, .hint') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n as Text); return out; };
function rangeOf(root: HTMLElement, start: number, end: number) {
  const r = document.createRange(); let at = 0, on = false;
  for (const t of words(root)) { if (!on && start < at + t.length) { r.setStart(t, Math.max(0, start - at)); on = true; } if (on && end <= at + t.length) { r.setEnd(t, end - at); return r; } at += t.length; }
  return null;
}
const lines = (r: Range | null): Box[] => [...(r?.getClientRects() ?? [])].filter((b) => b.width > 1).reduce<Box[]>((out, b) => { const l = out.at(-1); if (l && Math.abs(l.top - b.top) < 6) l.right = Math.max(l.right, b.right); else out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }); return out; }, []);

export function AnswerNotes({ way, anns, codes, editable, onAdd, onRemove, talking, children }: Props) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null), [open, setOpen] = useState<string | null>(null), [text, setText] = useState('');
  const [sel, setSel] = useState<{ start: number; end: number; quote: string } | null>(null), [draft, setDraft] = useState<typeof sel>(null), scroller = useRef<HTMLElement | null>(null);
  if (root && !scroller.current) { let e: HTMLElement | null = root.parentElement; while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; scroller.current = e ?? document.documentElement; }
  useEffect(() => {
    if (!root || !editable) return;
    const f = () => {
      if (document.activeElement?.closest?.('.cx-layer')) return;
      const s = window.getSelection();
      if (!s?.rangeCount || s.isCollapsed || !root.contains(s.getRangeAt(0).commonAncestorContainer)) return setSel(null);
      const r = s.getRangeAt(0); let at = 0, start = -1, end = -1;
      for (const t of words(root)) { if (r.intersectsNode(t)) { const a = t === r.startContainer ? r.startOffset : 0, z = t === r.endContainer ? r.endOffset : t.length; if (z > a) { if (start < 0) start = at + a; end = at + z; } } at += t.length; }
      const quote = words(root).map((t) => t.data).join('').slice(start, end);
      setSel(quote.trim() ? { start, end, quote } : null);
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, [root, editable]);
  const begin = () => { if (sel) { setDraft(sel); setText(''); setOpen(null); } };
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'KeyM' && sel) { e.preventDefault(); begin(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); });
  const comments = anns.filter((a) => a.kind === 'comment'), me = talking?.me ?? { id: 'learner', name: 'You' };
  const end = () => { setDraft(null); setSel(null); setText(''); window.getSelection()?.removeAllRanges(); };
  const place: Place = {
    me, people: [me], light: true, canReply: !!talking?.reply,
    notes: comments.map((a) => ({ id: a.id, colour: paperOf(a.replies[0]?.teacher && a.replies[0].by === 'teacher' ? me.id : a.replies[0]?.by ?? ''), quote: a.quote, said: a.replies.map((r, i) => ({ key: String(i), id: r.by === 'teacher' ? me.id : r.by, name: r.by === 'teacher' && talking ? me.name : r.name, text: r.text, at: r.at, mine: !!editable && i === 0 })) })),
    draft: draft && { quote: draft.quote }, text, setText, cancel: end, send: (t) => { onAdd?.({ ...draft!, kind: 'comment', comment: t }); end(); },
    codes: editable ? codes.map((c) => ({ ...c, give: () => { onAdd?.({ ...draft!, kind: 'code', code: c.code }); end(); } })) : undefined,
    chosen: sel && !draft && root ? lines(rangeOf(root, sel.start, sel.end))[0] ?? null : null, begin, open, setOpen,
    linesOf: (id) => { const a = id === 'draft' ? draft : comments.find((x) => x.id === id); return a && root ? lines(rangeOf(root, a.start, a.end)) : []; },
    ground: () => { const sheet = root!.getBoundingClientRect(), css = getComputedStyle(root!), win = root!.closest('.wn')?.getBoundingClientRect(), limit = Math.min(document.documentElement.clientWidth, win && win.right - sheet.right > 200 ? win.right : 1e5); return { sheet, text: { left: sheet.left + parseFloat(css.paddingLeft), right: sheet.right - parseFloat(css.paddingRight), top: sheet.top, bottom: sheet.bottom }, limit, free: 22 }; },
    typing: {}, setTyping: () => {}, reply: (id, t) => (talking?.reply ? talking.reply(id, t).then(() => true, () => false) : Promise.resolve(false)),
    remove: editable && onRemove ? (id) => onRemove(id) : undefined, back: () => {},
  };
  return <><div className="am-text" ref={setRoot}>{children}</div>{root && <OnPage place={place} way={way} host={root} scroller={scroller.current} />}</>;
}
