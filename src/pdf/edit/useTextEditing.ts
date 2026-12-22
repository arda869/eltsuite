import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import { yUndoPluginKey } from 'y-prosemirror';
import type { Editor } from '@tiptap/core';
import type { CollabSession } from '../../collab/session';
import { ask, tell } from '../../lib/ask';
import { FROM_EDITS, bindEdits, blockLetters, editsMap, savePicture, setOpenBlock, useEdits, type EditStore } from './records';
import { EditError, listBlocks, makeEdit, makeFit, type PdfRef } from './client';
import { dress, textOf, within } from './runs';
import type { Align } from './blocks';
import type { Block, Change, EditRun, Made, PageBlocks, PagePicture, PdfEdit, PictureEdit, TextEdit } from './types';

// Editing a PDF's own words: what is chosen, what is being typed, and saving it. The outlines and the
// box to type in are in TextLayer.tsx, the controls in FormatPanel.tsx; both can go anywhere on a
// screen and take what this returns.

export type Draft = { runs: EditRun[]; align: Align; lead: number; width?: number; moveX: number; moveY: number; fit?: number };
export type Chosen = { page: number; id: string; kind: 'text' | 'picture' };
export type TextEditing = ReturnType<typeof useTextEditing>;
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

export function useTextEditing({ src, rev, pageCount, cur, active, store, editor, awareness, me }: { src: string; rev: number; pageCount: number; cur: number; active: boolean; store: EditStore | null; editor: Editor | null; awareness: Awareness; me: { uid: string; name: string } }) {
  const edits = useEdits(src);
  const file: PdfRef = useMemo(() => ({ src, rev }), [src, rev]);
  const [pages, setPages] = useState<Record<number, PageBlocks & { sig: string }>>({});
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
  const dirty = useRef(false), timer = useRef(0), turn = useRef(0);
  const history = useRef<{ past: Draft[]; next: Draft[]; at: number }>({ past: [], next: [], at: 0 });

  // The blocks of the pages in view, again when anyone changes them.
  const near = [cur - 1, cur, cur + 1].filter((n) => n >= 0 && n < pageCount);
  const want = near.map((n) => `${n}:${pageSig(edits, n)}`).join('|');
  useEffect(() => { setPages({}); setProblem(''); }, [file]);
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

  // Work out the changed block; `keep` saves it too. The engine counts moves from what is saved.
  const settle = useCallback(async (keep: boolean): Promise<boolean> => {
    const c = now.current.chosen, d = now.current.draft;
    if (!c || c.kind !== 'text' || !d || !store) return true;
    const mine = ++turn.current;
    try {
      const r = await makeEdit(file, c.page, c.id, change(d), others4(c.page));
      if (mine !== turn.current) return true;
      setMade({ ...r, mx: d.moveX });
      if (r.noLetters?.length) return false;
      if (!keep || !dirty.current) return true;
      dirty.current = false;
      step(true);
      if (r.edit) store.save(r.edit); else store.remove(c.id);
      saved.current = r.edit ? [d.moveX, d.moveY] : [0, 0];
      return true;
    } catch (e) {
      console.error(e);
      if (mine === turn.current) void tell('We couldn’t change that just now. Try again. The rest of your PDF is safe.');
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
    dirty.current = true;
    now.current.draft = d;
    setDraft(d);
    if (fill) setRedraw((n) => n + 1);
    later();
  };
  const close = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    const c = now.current.chosen, d = now.current.draft;
    if (!c) return true;
    if (c.kind === 'text' && d) {
      if (dirty.current && !(await settle(true))) return false;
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

  const open = async (page: number, b: Block) => {
    if (b.locked || others[b.id] || !store) return;
    if (now.current.chosen && !(await close())) return;
    const fresh = blockAt({ page, id: b.id, kind: 'text' }) ?? b;
    blockLetters(b.id, b.g);
    dirty.current = false;
    joined.current = false;
    history.current = { past: [], next: [], at: 0 };
    const d: Draft = { runs: fresh.runs, align: fresh.align, lead: fresh.lead, width: fresh.edit?.w, moveX: 0, moveY: 0, fit: fresh.edit?.fit }, c: Chosen = { page, id: b.id, kind: 'text' };
    now.current = { ...now.current, chosen: c, draft: d };
    saved.current = [0, 0];
    setGhost(null); setChosen(c); setDraft(d); setMade(null); setOpened(fresh); setRedraw((n) => n + 1);
    range.current = [0, 0]; setSel([0, 0]);
    setOpenBlock(src, { page, id: b.id });
    awareness.setLocalStateField('pdfEdit', b.id);
    if (fresh.edit) void settle(false);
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
    src, rev, cur, pages, problem, chosen, draft, made, redraw, ghost, others, sel, edits, near, editor, me,
    block: opened, picture: pictureAt(chosen),
    // Where the original words of a block can be read, for “You changed”.
    original: (page: number, id: string) => listBlocks(file, page, []).then((p) => p.blocks.find((b) => b.id === id)?.text ?? ''),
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
      const r = await makeFit(file, c.page, c.id, change(d), others4(c.page)).catch(() => null);
      if (!r?.edit) return void tell('It’s too long to fit, even with smaller letters. Make it shorter, widen it or move it.');
      put({ ...d, fit: r.edit.fit }, true);
    },
    // Delete the block, or put its old words back.
    drop: () => { const c = now.current.chosen, d = now.current.draft; if (!c || !d) return; dirty.current = true; now.current.draft = { ...d, runs: [] }; void close().then(() => setGhost(null)); },
    putBack: () => { const c = now.current.chosen; if (!c) return; window.clearTimeout(timer.current); turn.current++; dirty.current = false; void close(); step(); store?.remove(c.id); },
    movePicture: (p: PagePicture, page: number, m: [number, number, number, number]) => savePic(p, page, { m }),
    dropPicture: (p: PagePicture, page: number) => { savePic(p, page, { del: true }); setChosen(null); },
    replacePicture: async (p: PagePicture, page: number, f: Blob) => {
      try { savePic(p, page, { src: await savePicture(src, f), m: p.m }); }
      catch (e) { console.error(e); void tell(e instanceof Error && e.message === 'large' ? 'That picture is too big. Try a smaller one.' : 'We couldn’t use that picture. Try a JPG or PNG. Your PDF is unchanged.'); }
    },
    revert: async () => {
      const ok = await ask('Go back to the original? The words and pictures of the PDF you’ve changed go back to how they were when it was uploaded. Your boxes, highlights, drawings and comments stay.', { ok: 'Go back to the original' });
      if (!ok) return;
      window.clearTimeout(timer.current); turn.current++; dirty.current = false;
      await close();
      step();
      store?.clear();
    },
    changedText: (e: TextEdit) => textOf(e.runs),
  };
}
