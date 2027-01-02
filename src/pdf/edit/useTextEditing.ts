import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import { yUndoPluginKey } from 'y-prosemirror';
import type { Editor } from '@tiptap/core';
import type { CollabSession } from '../../collab/session';
import { ask, tell } from '../../lib/ask';
import { showToast } from '../../components/Window';
import { FROM_EDITS, bindEdits, blockCover, blockLetters, editsMap, savePicture, setOpenBlock, useEdits, type EditStore } from './records';
import { EditError, listBlocks, makeEdit, makeFit, makeScan, type PdfRef } from './client';
import { hiddenWords, type OcrPage, type OcrWord } from '../ocr';
import { lineBlock, scanBlocks, scanClash, scanEdits, wasOf, type Size } from './scan';
import { marksAfter, putMarks } from './keepMarks';
import { dress, textOf, within } from './runs';
import type { Align } from './blocks';
import type { Block, Change, EditRun, Made, PageBlocks, PagePicture, PdfEdit, PictureEdit, ScanEdit, TextEdit } from './types';

// Editing a PDF's own words: what is chosen, what is being typed, and saving it. The outlines and the
// box to type in are in TextLayer.tsx, the controls in FormatPanel.tsx; both can go anywhere on a
// screen and take what this returns.

export type Draft = { runs: EditRun[]; align: Align; lead: number; width?: number; moveX: number; moveY: number; fit?: number };
export type Chosen = { page: number; id: string; kind: 'text' | 'picture' };
export type TextEditing = ReturnType<typeof useTextEditing>;
const SMALLEST = 0.75; // how small words are made by themselves, as a share of their size
const pageSig = (edits: PdfEdit[], n: number) => JSON.stringify(edits.filter((e) => e.page === n));

// The records of an open PDF, whether or not anyone is changing its words.
export function useEditStore(session: CollabSession, editor: Editor | null, fileId: string, me: string, canEdit: boolean): EditStore | null {
  const [store, setStore] = useState<EditStore | null>(null);
  useEffect(() => {
    if (!editor) return;
    let s: EditStore | null = null, live = true;
    session.provider.whenSynced(() => {
      if (!live || editor.isDestroyed) return;
      s = bindEdits(session.doc, fileId, () => (editor.isDestroyed ? 0 : Number(editor.state.doc.firstChild?.attrs.rev) || 0), me, canEdit);
      // One Undo for everything on the page: boxes, highlights and the PDF's own words.
      const um = yUndoPluginKey.getState(editor.state)?.undoManager;
      if (um) { um.addToScope(editsMap(session.doc)); um.trackedOrigins.add(FROM_EDITS); }
      setStore(s);
    });
    return () => { live = false; s?.stop(); setStore(null); };
  }, [session, editor, fileId, me, canEdit]);
  return store;
}

export function useTextEditing({ src, rev, pageCount, cur, active, store, editor, awareness, me, ocr }: { ocr: Record<number, OcrPage>; src: string; rev: number; pageCount: number; cur: number; active: boolean; store: EditStore | null; editor: Editor | null; awareness: Awareness; me: { uid: string; name: string } }) {
  const edits = useEdits(src);
  const file: PdfRef = useMemo(() => ({ src, rev }), [src, rev]);
  const [found, setPages] = useState<Record<number, PageBlocks & { sig: string }>>({});
  const [hiddenIn, setHidden] = useState<Record<number, OcrWord[]>>({}); // words whoever scanned a page put under its picture
  const [looking, setLooking] = useState(''); // a line of a scan being looked at before it opens
  // The lines of a scan come from the words read on it (scan.ts), not from the page's own letters.
  const pages = useMemo(() => Object.fromEntries(Object.entries(found).map(([n, p]) => { const words = p.kind === 'scan' ? ocr[+n]?.words ?? hiddenIn[+n] : undefined; return [n, words ? { ...p, conf: ocr[+n]?.conf ?? 100, read: true, blocks: scanBlocks(+n, words, scanEdits(edits, +n), { w: p.width, h: p.height }, ocr[+n]?.turn, ocr[+n]?.conf) } : p]; })) as Record<number, PageBlocks & { sig: string }>, [found, hiddenIn, ocr, edits]);
  const [problem, setProblem] = useState('');
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [made, setMade] = useState<(Made & { mx: number }) | null>(null); // mx: the move it was worked out with
  const [opened, setOpened] = useState<Block | null>(null); // the block as it was when it was opened: its box is placed from there
  const saved = useRef<[number, number]>([0, 0]); // the part of the move already in the record
  const [redraw, setRedraw] = useState(0); // the box to type in is filled again
  const [ghost, setGhost] = useState<{ page: number; block: Block; draft: Draft; made: (Made & { mx: number }) | null } | null>(null);
  const [others, setOthers] = useState<Record<string, string>>({}); // blocks colleagues are in
  const range = useRef<[number, number]>([0, 0]);
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const now = useRef({ edits, chosen, draft, pages });
  now.current = { edits, chosen, draft, pages };
  const shown = useRef({ opened, made });
  shown.current = { opened, made };
  const written = useRef(false), clashes = useRef<Made['clash']>(null); // typed in since it was opened · what it runs into now
  const dirty = useRef(false), timer = useRef(0), turn = useRef(0);
  const history = useRef<{ past: Draft[]; next: Draft[]; at: number }>({ past: [], next: [], at: 0 });

  // The blocks of the pages in view, again when anyone changes them.
  const near = [cur - 1, cur, cur + 1].filter((n) => n >= 0 && n < pageCount);
  const want = near.map((n) => `${n}:${pageSig(edits, n)}`).join('|');
  useEffect(() => { setPages({}); setHidden({}); setProblem(''); }, [file]);
  useEffect(() => {
    if (!active || !src || problem) return;
    let live = true;
    void (async () => {
      for (const n of [cur, ...near.filter((x) => x !== cur)]) {
        const sig = pageSig(now.current.edits, n);
        if (!live || now.current.pages[n]?.sig === sig) continue;
        try { const p = await listBlocks(file, n, now.current.edits.filter((e) => e.page === n)); if (live) setPages((all) => ({ ...all, [n]: { ...p, sig } })); }
        catch (e) { if (!live) return; if (!(e instanceof EditError)) console.error(e); return setProblem(e instanceof EditError ? e.why : 'failed'); }
      }
    })();
    return () => { live = false; };
  }, [active, file, want, problem]); // eslint-disable-line react-hooks/exhaustive-deps

  // A scan: its picture and our fonts are fetched before a line is clicked, and the words its own file has.
  const scanHere = active && found[cur]?.kind === 'scan', ownWords = scanHere && found[cur].ocr && !ocr[cur];
  useEffect(() => { if (scanHere) void import('./scanLook').then((m) => m.readyScan(src, rev, cur)); }, [scanHere, src, rev, cur]);
  useEffect(() => { if (!ownWords) return; let live = true; void hiddenWords(src, rev, cur).then((w) => { if (live) setHidden((all) => ({ ...all, [cur]: w })); }).catch((e) => console.error('hidden words', e)); return () => { live = false; }; }, [ownWords, src, rev, cur]);
  useEffect(() => () => void import('./scanLook').then((m) => m.forgetScan()), []);

  // Who else is in which block.
  useEffect(() => {
    const f = () => {
      const out: Record<string, string> = {};
      awareness.getStates().forEach((s, id) => { const at = (s as { pdfEdit?: string }).pdfEdit, u = (s as { user?: { name?: string } }).user; if (id !== awareness.clientID && at) out[at] = u?.name || 'A colleague'; });
      setOthers((was) => (JSON.stringify(was) === JSON.stringify(out) ? was : out));
    };
    awareness.on('change', f);
    f();
    return () => awareness.off('change', f);
  }, [awareness]);

  const blockAt = (c: Chosen | null) => (c?.kind === 'text' ? now.current.pages[c.page]?.blocks.find((b) => b.id === c.id) ?? null : null);
  const pictureAt = (c: Chosen | null) => (c?.kind === 'picture' ? now.current.pages[c.page]?.pictures.find((b) => b.id === c.id) ?? null : null);
  const change = (d: Draft): Change => ({ runs: d.runs, align: d.align, lead: d.lead, ...(d.width ? { width: d.width } : {}), moveX: d.moveX - saved.current[0], moveY: d.moveY - saved.current[1], ...(d.fit ? { fit: d.fit } : {}) });
  const others4 = (page: number) => now.current.edits.filter((e) => e.page === page);
  // One Undo, once a block is closed, takes back everything done to it while it was open; while it is
  // open, Undo goes back through the typing itself (history).
  const joined = useRef(false);
  const step = (join = false) => {
    const um = editor && !editor.isDestroyed ? yUndoPluginKey.getState(editor.state)?.undoManager : null;
    if (um) { if (join && joined.current) um.lastChange = Date.now(); else um.stopCapturing(); }
    joined.current = join;
  };

  // A line of a scan: worked out from the line itself, then held against the lines round it.
  const sizeOf = (page: number): Size => ({ w: now.current.pages[page]?.width ?? 1, h: now.current.pages[page]?.height ?? 1 });
  const madeScan = async (b: Block, d: Draft, page: number, fit = d.fit): Promise<Made> => {
    const r = await makeScan(b.scan!, d.runs, { mx: (b.scanEdit?.mx ?? 0) + d.moveX, my: (b.scanEdit?.my ?? 0) + d.moveY, lead: d.lead, ...(fit ? { fit } : {}) }, rev);
    return r.scan ? { ...r, clash: scanClash(r.scan, now.current.pages[page]?.blocks ?? [], sizeOf(page)) } : r;
  };
  // Work out the changed block; `keep` saves it too. The engine counts moves from what is saved.
  const settle = useCallback(async (keep: boolean): Promise<boolean> => {
    const c = now.current.chosen, d = now.current.draft;
    if (!c || c.kind !== 'text' || !d || !store) return true;
    const mine = ++turn.current;
    try {
      const scan = shown.current.opened?.scan ? shown.current.opened : null, r = scan ? await madeScan(scan, d, c.page) : await makeEdit(file, c.page, c.id, change(d), others4(c.page));
      if (mine !== turn.current) return true;
      setMade({ ...r, mx: d.moveX });
      clashes.current = r.clash;
      if (r.noLetters?.length) return false;
      if (!keep || !dirty.current) return true;
      // The highlights on these words go with them, in the same step.
      const rows = r.scan ? [] : await marksAfter(editor, file, c.page, c.id, others4(c.page), r.edit).catch((x) => { console.error('highlights', x); return []; });
      if (mine !== turn.current) return true;
      dirty.current = false;
      step(true);
      const e: TextEdit | ScanEdit | null = r.scan ?? r.edit;
      if (e) store.save(e); else store.remove(c.id);
      if (editor && !editor.isDestroyed) putMarks(editor, rows);
      saved.current = r.edit ? [d.moveX, d.moveY] : [0, 0];
      return true;
    } catch (e) {
      console.error(e);
      if (mine === turn.current) void tell('We couldn’t make that change. Try again. The rest of your PDF is safe.');
      return false;
    }
  }, [file, store]); // eslint-disable-line react-hooks/exhaustive-deps
  const later = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void settle(false).then((ok) => { if (ok) timer.current = window.setTimeout(() => void settle(true), 900); }), 250);
  };
  const put = (d: Draft, fill: boolean, remember = true) => {
    const h = history.current, was = now.current.draft;
    if (remember && was) { if (Date.now() - h.at > 600 || fill) h.past.push(was); h.at = Date.now(); h.next = []; }
    dirty.current = written.current = true;
    now.current.draft = d;
    setDraft(d);
    if (fill) setRedraw((n) => n + 1);
    later();
  };
  // The biggest letters with which it runs into nothing, as a share of its size.
  const fitOf = async (c: Chosen, d: Draft): Promise<number | null> => {
    const scan = shown.current.opened?.scan ? shown.current.opened : null;
    if (!scan) return (await makeFit(file, c.page, c.id, change(d), others4(c.page)).catch(() => null))?.edit?.fit ?? null;
    for (let s = 0.98; s >= 0.6; s = +(s - 0.02).toFixed(2)) { const q = await madeScan(scan, d, c.page, s).catch(() => null); if (q?.scan && !q.clash) return s; }
    return null;
  };
  // Words that grew into what is under them are made a little smaller as they are left, so nothing is
  // written over. Much smaller would be hard to read: then it is said, and the teacher chooses.
  const makeRoom = async (c: Chosen, d: Draft) => {
    const b = shown.current.opened, clash = clashes.current;
    if (!written.current || !clash || clash === 'picture' || !b || b.clash || d.moveX || d.moveY || textOf(d.runs).length <= textOf(b.runs).length) return;
    written.current = false;
    const fit = await fitOf(c, d);
    if (now.current.chosen !== c) return;
    if (!fit || fit < (d.fit ?? 1) * SMALLEST) return showToast('This text is too long. Click the text to shorten or move it.');
    now.current.draft = { ...d, fit };
    dirty.current = true;
    if (await settle(true)) showToast('We made the letters a little smaller to fit the text on the page.');
  };
  const close = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    const c = now.current.chosen;
    let d = now.current.draft;
    if (!c) return true;
    if (c.kind === 'text' && d) {
      if (dirty.current && !(await settle(true))) return false;
      await makeRoom(c, d);
      d = now.current.draft ?? d;
      const { opened: block, made: m } = shown.current;
      setGhost(block && textOf(d.runs) ? { page: c.page, block, draft: d, made: m } : null);
    }
    awareness.setLocalStateField('pdfEdit', null);
    setOpenBlock(src, null);
    now.current = { ...now.current, chosen: null, draft: null };
    setChosen(null); setDraft(null); setMade(null); setOpened(null);
    return true;
  }, [settle, src, awareness]); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving the tool, the page view or the file keeps what was typed.
  useEffect(() => { if (!active) void close(); }, [active, close]);
  useEffect(() => () => { window.clearTimeout(timer.current); setOpenBlock(src, null); awareness.setLocalStateField('pdfEdit', null); }, [src, awareness]);
  // The words just typed stay in view until the page is drawn with them.
  useEffect(() => { if (!ghost) return; const t = window.setTimeout(() => setGhost(null), 20000); return () => window.clearTimeout(t); }, [ghost]);

  // Before a line of a scan opens: the colours round it, and the font and size nearest to its letters.
  const looks = useRef(0);
  const lookFirst = async (page: number, b: Block): Promise<Block | null> => {
    if (b.scanEdit) return b;
    const mine = ++looks.current, size = sizeOf(page);
    setLooking(b.id);
    try {
      const m = await import('./scanLook'), near = (now.current.pages[page]?.blocks ?? []).flatMap((x) => (x.scan ? [x.scan] : [])), { line, photo } = await m.lookAt(src, rev, b.scan!, near, size);
      if (mine !== looks.current) return null; // another line was clicked meanwhile
      if (photo) return void tell('These words are on a photo or a pattern, so covering them would show. Add a text box on top instead.'), null;
      return lineBlock(line, size);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t open that line. Try again. Your PDF is safe.');
      return null;
    } finally { if (mine === looks.current) setLooking(''); }
  };
  const open = async (page: number, b: Block) => {
    if (b.locked || others[b.id] || !store) return;
    if (now.current.chosen && !(await close())) return;
    let fresh = blockAt({ page, id: b.id, kind: 'text' }) ?? b;
    if (fresh.scan) {
      const got = await lookFirst(page, fresh);
      if (!got) return;
      fresh = got;
      const l = fresh.scan!, pad = 0.24 * l.size;
      blockCover(b.id, { k: 'scan', id: l.id, page, base: rev, line: l, runs: [], from: 0, to: 0, cover: [-pad, l.w + pad], x: 0, wide: [0], tail: null, mx: 0, my: 0, lead: l.size });
    } else blockLetters(b.id, b.g);
    dirty.current = written.current = false;
    clashes.current = null;
    joined.current = false;
    history.current = { past: [], next: [], at: 0 };
    const d: Draft = { runs: fresh.runs, align: fresh.align, lead: fresh.lead, width: fresh.edit?.w, moveX: 0, moveY: 0, fit: fresh.edit?.fit ?? fresh.scanEdit?.fit }, c: Chosen = { page, id: b.id, kind: 'text' };
    now.current = { ...now.current, chosen: c, draft: d };
    saved.current = [0, 0];
    shown.current = { opened: fresh, made: null };
    setGhost(null); setChosen(c); setDraft(d); setMade(null); setOpened(fresh); setRedraw((n) => n + 1);
    range.current = [0, 0]; setSel([0, 0]);
    setOpenBlock(src, { page, id: b.id });
    awareness.setLocalStateField('pdfEdit', b.id);
    if (fresh.edit || fresh.scanEdit) void settle(false);
  };
  const choosePicture = async (page: number, p: PagePicture) => { if (await close()) { const c: Chosen = { page, id: p.id, kind: 'picture' }; now.current.chosen = c; setChosen(c); } };
  const savePic = (p: PagePicture, page: number, more: Partial<PictureEdit>) => { step(); store?.save({ ...(p.edit ?? { k: 'picture', id: p.id, page, base: rev, n: p.n }), ...more }); };
  const undo = (back: boolean) => {
    const h = history.current, d = now.current.draft, to = back ? h.past.pop() : h.next.pop();
    if (!to || !d) return false;
    (back ? h.next : h.past).push(d);
    put(to, true, false);
    return true;
  };
  return {
    src, rev, cur, pages, looking, problem, chosen, draft, made, redraw, ghost, others, sel, edits, near, editor, me,
    block: opened, picture: pictureAt(chosen),
    // Where the original words of a block can be read, for “You changed”.
    original: (page: number, id: string) => opened?.scan ? Promise.resolve(wasOf(opened.scan)) : listBlocks(file, page, []).then((p) => p.blocks.find((b) => b.id === id)?.text ?? ''),
    // The line as it was scanned, for the panel.
    scanned: async () => (opened?.scan ? (await import('./scanLook')).pictureOf(src, rev, opened.scan, sizeOf(opened.page)) : ''),
    clearGhost: (page: number) => setGhost((g) => (g?.page === page ? null : g)),
    open, choosePicture, close, undo,
    // fill: the box is filled again (a new line); typing itself leaves it alone.
    typed: (runs: EditRun[], fill = false) => { const d = now.current.draft; if (d) put({ ...d, runs }, fill); },
    // How the chosen words look now (the first of them, when they differ).
    look: () => {
      const d = now.current.draft, b = opened;
      if (!d || !b) return null;
      const r = within(d.runs, sel[0], sel[1] > sel[0] ? sel[1] : sel[0])[0], st = r && (b.styles[r.s] ?? Object.values(b.styles)[0]);
      return r ? { bold: r.b ?? st?.bold ?? false, italic: r.i ?? st?.italic ?? false, u: !!r.u, size: r.z ?? st?.size ?? b.size, colour: r.c, own: st?.color ?? '#000000', font: r.f } : null;
    },
    select: (from: number, to: number) => { range.current = [from, to]; setSel((s) => (s[0] === from && s[1] === to ? s : [from, to])); },
    setProblemAgain: () => setProblem(''),
    range,
    dress: (look: Partial<EditRun>) => { const d = now.current.draft; if (d) put({ ...d, runs: dress(d.runs, ...range.current, look) }, true); },
    // moving: still being dragged, so not a step to undo yet.
    shape: (part: Partial<Draft>, moving = false) => { const d = now.current.draft; if (d) put({ ...d, ...part }, !moving); },
    fit: async () => {
      const c = now.current.chosen, d = now.current.draft;
      if (!c || !d) return;
      const fit = await fitOf(c, d);
      if (!fit) return void tell(opened?.scan ? 'The text is too long to fit, even with smaller letters. Shorten or move it.' : 'The text is too long to fit, even with smaller letters. Shorten, widen or move it.');
      put({ ...d, fit }, true);
    },
    // Delete the block, or put its old words back.
    drop: () => { const c = now.current.chosen, d = now.current.draft; if (!c || !d) return; dirty.current = true; now.current.draft = { ...d, runs: [] }; void close().then(() => setGhost(null)); },
    putBack: () => { const c = now.current.chosen; if (!c) return; window.clearTimeout(timer.current); turn.current++; dirty.current = false; void close(); step(); store?.remove(c.id); },
    movePicture: (p: PagePicture, page: number, m: [number, number, number, number]) => savePic(p, page, { m }),
    dropPicture: (p: PagePicture, page: number) => { savePic(p, page, { del: true }); setChosen(null); },
    replacePicture: async (p: PagePicture, page: number, f: Blob) => {
      try { savePic(p, page, { src: await savePicture(src, f), m: p.m }); }
      catch (e) { console.error(e); void tell(e instanceof Error && e.message === 'large' ? 'That picture is too big. Try a smaller one.' : 'We couldn’t use that picture. Try a JPG or PNG.'); }
    },
    revert: async () => {
      const ok = await ask('Go back to the original? You’ll lose your changes to the words and pictures. Your boxes, highlights, drawings and comments stay.', { ok: 'Go back to the original' });
      if (!ok) return;
      window.clearTimeout(timer.current); turn.current++; dirty.current = false;
      await close();
      step();
      store?.clear();
    },
    changedText: (e: TextEdit) => textOf(e.runs),
  };
}
