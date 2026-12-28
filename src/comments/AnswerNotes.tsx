import { pressed, useShortcutPlace } from '../lib/shortcuts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Annotation, Code } from '../lib/annotations';
import { CodesPanel, useCodeSide } from '../components/CodesPanel';
import { OnPage } from './OnPage';
import { joinLines, keepUnsent, paperOf, scrollerOf, unsentIn, type Box, type Place, type Who } from './model';

// A learner's written answer with the teacher's comments as notes on it. Choosing words opens one note for both: a
// correction code, or a comment. Where the codes have a place beside the writing (CodesPanel.tsx), a press there does it.

export type Talking = { me: Who; reply?: (id: string, text: string) => Promise<unknown> };
type Give = { start: number; end: number; quote: string; kind: Annotation['kind']; code?: string; comment?: string };
type Props = { /** Whose answer to what: unsent words are kept for it. */ of: string; anns: Annotation[]; codes: Code[]; editable?: boolean; onAdd?: (a: Give) => void; onRemove?: (id: string) => void; talking?: Talking; children: ReactNode };

// Only the learner's words count: a code written over them is ours.
const words = (root: HTMLElement) => { const out: Text[] = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.am-code, .hint') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n as Text); return out; };
function rangeOf(root: HTMLElement, start: number, end: number) {
  const r = document.createRange(); let at = 0, on = false;
  for (const t of words(root)) { if (!on && start < at + t.length) { r.setStart(t, Math.max(0, start - at)); on = true; } if (on && end <= at + t.length) { r.setEnd(t, end - at); return r; } at += t.length; }
  return null;
}
const lines = (r: Range | null): Box[] => joinLines(r?.getClientRects() ?? []);

export function AnswerNotes({ of, anns, codes, editable, onAdd, onRemove, talking, children }: Props) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null), [open, setOpen] = useState<string | null>(null), [text, setNow] = useState(() => unsentIn({ key: of }, 'draft'));
  const setText = (t: string) => { keepUnsent({ key: of }, 'draft', t); setNow(t); };
  const [sel, setSel] = useState<{ start: number; end: number; quote: string } | null>(null), [draft, setDraft] = useState<{ n: number; start: number; end: number; quote: string } | null>(null), scroller = useRef<HTMLElement | null>(null);
  const side = useCodeSide(), beside = editable && side ? side : null, firstCode = useRef<HTMLButtonElement>(null), word = useRef<[number, number] | null>(null);
  useShortcutPlace(editable ? ['marking'] : null);
  if (root && !scroller.current) scroller.current = scrollerOf(root.parentElement);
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
  const begin = () => { if (sel) { setDraft({ ...sel, n: Date.now() }); setOpen(null); } };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (!e.repeat && pressed(e, 'comment', root) && sel) { e.preventDefault(); begin(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); });
  const comments = anns.filter((a) => a.kind === 'comment'), me = talking?.me ?? { id: 'learner', name: 'You' };
  const end = () => { setDraft(null); setSel(null); setText(''); window.getSelection()?.removeAllRanges(); };
  const give = (g: Pick<Give, 'kind' | 'code' | 'comment'>, on: { start: number; end: number; quote: string } = draft!) => {
    const keys = !!document.activeElement?.closest('.mk-codes');
    onAdd?.({ start: on.start, end: on.end, quote: on.quote, ...g });
    // A comment begun on other words keeps waiting.
    if (draft && (draft.start !== on.start || draft.end !== on.end)) { setSel(null); window.getSelection()?.removeAllRanges(); } else end();
    if (keys) root?.focus(); // back to the words, for the next ones
  };
  const gives = !editable ? undefined : [...codes.map((c) => ({ ...c, give: () => give({ kind: 'code', code: c.code }, sel ?? draft!) })), { code: 'Highlight', meaning: 'Highlight the words', give: () => give({ kind: 'highlight' }, sel ?? draft!) }];
  // Without a mouse: the arrows choose a word, with Shift more of them, and Enter goes to the codes.
  const byKeys = (e: React.KeyboardEvent) => {
    if (!root || e.target !== root || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && sel) { e.preventDefault(); e.stopPropagation(); window.getSelection()?.removeAllRanges(); return setSel(null); }
    if (e.key === 'Enter' && (sel || !window.getSelection()?.isCollapsed)) { // the browser tells us of chosen words a moment later
      e.preventDefault(); return firstCode.current?.closest('.mk-codes-all')?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); }
    const way = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'Home' || e.key === 'End' ? 0 : null;
    if (way === null) return;
    const all = [...words(root).map((t) => t.data).join('').matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)];
    if (!all.length) return;
    e.preventDefault();
    const was = word.current, last = all.length - 1, to = e.key === 'Home' ? 0 : e.key === 'End' ? last : !was ? 0 : Math.max(0, Math.min(last, was[1] + way)), from = e.shiftKey && was ? Math.min(was[0], last) : to;
    word.current = [from, to];
    const a = all[Math.min(from, to)], z = all[Math.max(from, to)], range = rangeOf(root, a.index, z.index + z[0].length), s = window.getSelection();
    if (range && s) { s.removeAllRanges(); s.addRange(range); range.startContainer.parentElement?.scrollIntoView({ block: 'nearest' }); }
  };
  const place: Place = {
    key: of, me, people: [me], light: true, canReply: !!talking?.reply,
    notes: comments.map((a) => ({ id: a.id, colour: paperOf(a.replies[0]?.teacher && a.replies[0].by === 'teacher' ? me.id : a.replies[0]?.by ?? ''), quote: a.quote, said: a.replies.map((r, i) => ({ key: String(i), id: r.by === 'teacher' ? me.id : r.by, name: r.by === 'teacher' && talking ? me.name : r.name, text: r.text, at: r.at, mayDelete: !!editable && !!onRemove && i === 0 })) })),
    draft, text, setText, cancel: end, send: (t) => { give({ kind: 'comment', comment: t }); },
    codes: beside ? undefined : gives,
    chosen: sel && !draft && root ? lines(rangeOf(root, sel.start, sel.end))[0] ?? null : null, begin, beginKey: 'comment', open, setOpen,
    linesOf: (id) => { const a = id === 'draft' ? draft : comments.find((x) => x.id === id); return a && root ? lines(rangeOf(root, a.start, a.end)) : []; },
    ground: () => { const sheet = root!.getBoundingClientRect(), css = getComputedStyle(root!), win = root!.closest('.wn')?.getBoundingClientRect(); return { sheet, text: { left: sheet.left + parseFloat(css.paddingLeft), right: sheet.right - parseFloat(css.paddingRight), top: sheet.top, bottom: sheet.bottom }, limit: Math.min(document.documentElement.clientWidth, win?.right ?? 1e5) }; },
    typing: {}, setTyping: () => {}, reply: (id, t) => (talking?.reply ? talking.reply(id, t).then(() => true, () => false) : Promise.resolve(false)),
    remove: editable && onRemove ? (id) => onRemove(id) : undefined, back: () => {},
  };
  return <><div className="am-text" ref={setRoot} {...(beside ? { tabIndex: 0, role: 'group', 'aria-label': 'The writing. Use the arrow keys to choose words, and Shift to choose more. Press Enter to go to the codes.', onKeyDown: byKeys } : {})}>{children}</div>
    {beside && <CodesPanel side={beside} codes={gives!} ready={!!(sel ?? draft)} onComment={begin} onLeave={() => root?.focus()} first={firstCode} />}{root && <OnPage place={place} host={root} scroller={scroller.current} />}</>;
}
