import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { fromStack, toStack } from '../pdf/PdfStack';
import type { PageSize } from '../pdf/pdfData';
import type { Trail } from '../pdf/pagePlan';
import { GOTO_SPOT, spotNow, type PdfComment } from '../pdf/PdfComments';
import { OnPage } from './OnPage';
import { paperOf, type Box, type Place, type Way } from './model';

// A PDF's comments as notes on its page: on words chosen with Select, or on the place pressed with Comment.

type Spot = NonNullable<PdfComment['spot']>;
type Props = { way: Way; stack: HTMLElement; fileId: string; pages: PageSize[]; me: { uid: string; name: string }; canWrite: boolean; canResolve: boolean; owner: boolean; trail: Trail; rev: number; list: PdfComment[]; placing: boolean; onPlaced: () => void };

export function PdfNotes({ way, stack, fileId, pages, me, canWrite, canResolve, owner, trail, rev, list, placing, onPlaced }: Props) {
  const [open, setOpen] = useState<string | null>(null), [draft, setDraft] = useState<{ quote: string; spot: Spot } | null>(null), [text, setText] = useState(''), [chosen, setChosen] = useState<{ quote: string; lines: Box[] } | null>(null);
  const col = collection(db, 'sharedDocs', fileId, 'comments'), at = (id: string) => doc(db, 'sharedDocs', fileId, 'comments', id);
  const scroller = useRef<HTMLElement | null>(null);
  if (!scroller.current) { let e: HTMLElement | null = stack.parentElement; while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; scroller.current = e; }
  // The words chosen on the page.
  useEffect(() => {
    if (!canWrite) return;
    const f = () => {
      const s = window.getSelection();
      if (document.activeElement?.closest?.('.cx-layer')) return;
      if (!s || s.isCollapsed || !s.rangeCount || !stack.contains(s.anchorNode) || !s.toString().trim()) return setChosen(null);
      const lines = [...s.getRangeAt(0).getClientRects()].filter((b) => b.width > 2 && b.height > 4 && b.height < 90).reduce<Box[]>((out, b) => { const l = out.at(-1); if (l && Math.abs(b.top - l.top) < 6) { l.right = Math.max(l.right, b.right); l.left = Math.min(l.left, b.left); } else out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }); return out; }, []);
      setChosen(lines.length ? { quote: s.toString().replace(/\s+/g, ' ').trim().slice(0, 160), lines } : null);
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, [stack, canWrite]);
  useEffect(() => { const f = (e: Event) => { const id = (e as CustomEvent<string>).detail; setOpen(id); }; window.addEventListener(GOTO_SPOT, f); return () => window.removeEventListener(GOTO_SPOT, f); }, []);
  const frac = (x: number, y: number) => { const r = stack.getBoundingClientRect(); return fromStack(pages, (x - r.left) / r.width, (y - r.top) / r.height); };
  const begin = () => {
    if (!chosen) return;
    const lines = chosen.lines.map((b) => { const a = frac(b.left, b.top + 1), z = frac(b.right, b.bottom - 1); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; }), first = frac(chosen.lines[0].left, chosen.lines[0].top + 1);
    setDraft({ quote: chosen.quote, spot: { page: first.page, x: first.x, y: first.y, lines } }); setText(''); setOpen(null);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'KeyM' && chosen) { e.preventDefault(); begin(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); });
  const boxes = (s: Spot): Box[] => {
    const r = stack.getBoundingClientRect(), one = (x: number, y: number) => { const p = toStack(pages, s.page, x, y); return { left: r.left + (p.left / 100) * r.width, top: r.top + (p.top / 100) * r.height }; };
    if (s.lines?.length) return s.lines.map((l) => { const a = one(l.x, l.y), z = one(l.x + l.w, l.y + l.h); return { left: a.left, top: a.top, right: z.left, bottom: z.top }; });
    const p = one(s.x, s.y); return [{ left: p.left - 9, top: p.top - 9, right: p.left + 9, bottom: p.top + 9 }];
  };
  const spots = new Map(list.filter((c) => c.spot && !c.parent && !c.done).flatMap((c) => { const s = spotNow(c, trail, rev); return s ? [[c.id, { ...c.spot!, ...s }] as const] : []; }));
  const said = (m: PdfComment) => ({ key: m.id, id: m.by, name: m.name, text: m.text, at: m.at, mine: m.by === me.uid || owner, re: m.re });
  const people = [...new Map([...list.map((c) => ({ id: c.by, name: c.name })), { id: me.uid, name: me.name }].map((p) => [p.id, p])).values()];
  const place: Place = {
    me: { id: me.uid, name: me.name }, people, light: true,
    notes: list.filter((c) => spots.has(c.id)).map((c) => ({ id: c.id, colour: paperOf(c.by), quote: c.quote, said: [c, ...list.filter((r) => r.parent === c.id)].map(said) })),
    draft: draft && { quote: draft.quote }, text, setText, cancel: () => { setDraft(null); setText(''); },
    send: (t) => { const d = draft!; setDraft(null); setText(''); setChosen(null); window.getSelection()?.removeAllRanges(); void addDoc(col, { by: me.uid, name: me.name || 'Someone', text: t.slice(0, 2000), at: Date.now(), spot: d.spot, rev, ...(d.quote ? { quote: d.quote } : {}) }).catch(() => { setDraft(d); setText(t); }); },
    chosen: !draft && chosen ? chosen.lines[0] : null, begin, open, setOpen,
    linesOf: (id) => { const s = id === 'draft' ? draft?.spot : spots.get(id); return s ? boxes(s) : []; },
    ground: () => {
      const wraps = [...stack.querySelectorAll('.pdf-pagewrap')].map((e) => e.getBoundingClientRect()), sheet = wraps[0] ?? stack.getBoundingClientRect(), side = scroller.current?.getBoundingClientRect(), limit = document.documentElement.clientWidth;
      return { sheet, text: { left: sheet.left + sheet.width * .08, right: sheet.right - sheet.width * .08, top: sheet.top, bottom: sheet.bottom }, limit, free: (side?.right ?? limit) - sheet.right };
    },
    typing: {}, setTyping: () => {},
    reply: (id, t) => addDoc(col, { by: me.uid, name: me.name || 'Someone', text: t.slice(0, 2000), at: Date.now(), parent: id }).then(() => true, () => false),
    react: canWrite ? (_, key, e) => { const m = list.find((c) => c.id === key), re = { ...m?.re }; if (e) re[me.uid] = e; else delete re[me.uid]; void updateDoc(at(key), { re }); } : undefined,
    remove: (_, key) => void deleteDoc(at(key)), done: canResolve ? (id) => void updateDoc(at(id), { done: true }) : undefined,
    canReply: canWrite, back: () => {},
  };
  return <>
    {placing && <div className="pcm-catch" onPointerDown={(e) => { e.preventDefault(); setDraft({ quote: '', spot: frac(e.clientX, e.clientY) }); setText(''); setOpen(null); onPlaced(); }} aria-label="Click where the comment goes" />}
    <OnPage place={place} way={way} host={stack} scroller={scroller.current ?? document.documentElement} onUndo={(id) => void updateDoc(at(id), { done: false })} />
  </>;
}
