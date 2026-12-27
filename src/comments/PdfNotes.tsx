import { pressed } from '../lib/shortcuts';
import { useEffect, useRef, useState } from 'react';
import { fromStack, toStack } from '../pdf/PdfStack';
import type { PageSize } from '../pdf/pdfData';
import type { Trail } from '../pdf/pagePlan';
import { spotNow } from '../pdf/PdfComments';
import { OnPage } from './OnPage';
import { fileTalk, type FileComment, type FileTalk, type Spot } from './fileNotes';
import { joinLines, keepUnsent, scrollerOf, unsentIn, type Box, type Place } from './model';

// A PDF's comments on its pages: on words chosen with Select, or on the place pressed with Comment.

type Props = { talk: FileTalk; stack: HTMLElement; pages: PageSize[]; trail: Trail; rev: number; open: string | null; setOpen: (id: string | null) => void; placing: boolean; onPlaced: () => void };
/** Where a comment is, in words, for the list. */
export const pdfWhere = (trail: Trail, rev: number) => (c: FileComment) => { const s = spotNow(c, trail, rev); return s ? `On page ${s.page + 1}` : c.spot ? 'On a page that was deleted' : 'About the whole PDF'; };

export function PdfNotes({ talk, stack, pages, trail, rev, open, setOpen, placing, onPlaced }: Props) {
  const { list, me, canWrite } = talk, key = 'file:' + talk.d.id, { notes, people, post, acts } = fileTalk(talk, pdfWhere(trail, rev));
  const [draft, setDraft] = useState<{ n: number; quote: string; spot: Spot } | null>(null), [text, setTextNow] = useState(() => unsentIn({ key }, 'draft')), [chosen, setChosen] = useState<{ quote: string; lines: Box[] } | null>(null);
  const setText = (t: string) => { keepUnsent({ key }, 'draft', t); setTextNow(t); };
  const scroller = useRef<HTMLElement | null>(null);
  if (!scroller.current) scroller.current = scrollerOf(stack.parentElement);
  // The words chosen on the page.
  useEffect(() => {
    if (!canWrite) return;
    const f = () => {
      const s = window.getSelection();
      if (document.activeElement?.closest?.('.cx-layer')) return;
      if (!s || s.isCollapsed || !s.rangeCount || !stack.contains(s.anchorNode) || !s.toString().trim()) return setChosen(null);
      const lines = joinLines([...s.getRangeAt(0).getClientRects()].filter((b) => b.width > 2 && b.height > 4 && b.height < 90));
      setChosen(lines.length ? { quote: s.toString().replace(/\s+/g, ' ').trim().slice(0, 160), lines } : null);
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, [stack, canWrite]);
  const frac = (x: number, y: number) => { const r = stack.getBoundingClientRect(); return fromStack(pages, (x - r.left) / r.width, (y - r.top) / r.height); };
  const start = (quote: string, spot: Spot) => { setDraft({ n: Date.now(), quote, spot }); setOpen(null); };
  const begin = () => {
    if (!chosen) return;
    const lines = chosen.lines.map((b) => { const a = frac(b.left, b.top + 1), z = frac(b.right, b.bottom - 1); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; }), first = frac(chosen.lines[0].left, chosen.lines[0].top + 1);
    start(chosen.quote, { page: first.page, x: first.x, y: first.y, lines });
  };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (!e.repeat && pressed(e, 'comment', stack) && chosen) { e.preventDefault(); begin(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); });
  const boxes = (s: Spot): Box[] => {
    const r = stack.getBoundingClientRect(), one = (x: number, y: number) => { const p = toStack(pages, s.page, x, y); return { left: r.left + (p.left / 100) * r.width, top: r.top + (p.top / 100) * r.height }; };
    if (s.lines?.length) return s.lines.map((l) => { const a = one(l.x, l.y), z = one(l.x + l.w, l.y + l.h); return { left: a.left, top: a.top, right: z.left, bottom: z.top }; });
    const p = one(s.x, s.y); return [{ left: p.left - 9, top: p.top - 9, right: p.left + 9, bottom: p.top + 9 }];
  };
  const spots = new Map(list.filter((c) => c.spot && !c.parent && !c.done).flatMap((c) => { const s = spotNow(c, trail, rev); return s ? [[c.id, { ...c.spot!, ...s }] as const] : []; }));
  const place: Place = {
    key, me: { id: me.uid, name: me.name }, people, light: true, notes, ...acts,
    draft, text, setText, cancel: () => { setDraft(null); setText(''); },
    send: (t) => { const d = draft!; setDraft(null); setText(''); setChosen(null); window.getSelection()?.removeAllRanges(); void post(t, { spot: d.spot, rev, ...(d.quote ? { quote: d.quote } : {}) }).then((ok) => { if (!ok) { setDraft(d); setText(t); } }); },
    chosen: !draft && chosen ? chosen.lines[0] : null, begin, beginKey: 'comment', open, setOpen,
    linesOf: (id) => { const s = id === 'draft' ? draft?.spot : spots.get(id); return s ? boxes(s) : []; },
    ground: () => {
      const wraps = [...stack.querySelectorAll('.pdf-pagewrap')].map((e) => e.getBoundingClientRect()), sheet = wraps[0] ?? stack.getBoundingClientRect(), side = scroller.current?.getBoundingClientRect(), limit = Math.min(document.documentElement.clientWidth, side?.right ?? 1e5);
      return { sheet, text: { left: sheet.left + sheet.width * .08, right: sheet.right - sheet.width * .08, top: sheet.top, bottom: sheet.bottom }, limit, view: { left: Math.max(8, side?.left ?? 8), right: limit - 8 } };
    },
    typing: {}, setTyping: () => {}, back: () => {},
  };
  return <>
    {placing && <div className="cx-catch" onPointerDown={(e) => { e.preventDefault(); start('', frac(e.clientX, e.clientY)); onPlaced(); }} aria-label="Click where the comment goes" />}
    <OnPage place={place} host={stack} scroller={scroller.current} />
  </>;
}
