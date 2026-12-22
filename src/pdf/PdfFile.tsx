import { BUILD, NewerGuard, OlderCopyBanner } from '../collab/guard';
import { pageScroller } from '../lib/pageScroll';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import Document from '@tiptap/extension-document';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import { useAuth } from '../lib/auth';
import type { SharedDoc } from '../lib/sharedDocs';
import { useCollabSession, type CollabSession } from '../collab/session';
import { claimStart } from '../collab/provider';
import { colorOf, PeopleHere } from '../collab/CollabDoc';
import { docCommands, DOC_GROUPS, DOC_NODES } from '../collab/docKit';
import { SlashMenu, useSlash } from '../editor/TaskEditor';
import { EditorClassContext } from '../editor/context';
import { TextColorTool } from '../editor/TextColor';
import { HighlightTool } from '../editor/Highlight';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { DefinitionPop } from '../editor/Definition';
import { UiIcon } from '../components/UiIcon';
import { ask, askText, tell } from '../lib/ask';
import { keyLabel } from '../lib/keys';
import { PDF_NODES, ToolButtons, ToolOptions, pdfStore, setPdfTool, toolHint, usePdfTool, TOOLS } from './PdfNodes';
import type { Editor } from '@tiptap/core';
import { filePdfInfo, type PageSize } from './pdfData';
import { PdfThumb, getPdf, setPdfSpread } from './PdfStack';
import { pageHasText, readPage, readScannedPages, saveOcrPage, stopOcr, useOcr } from './ocr';
import { findHits, forgetTexts, markHits, pageTexts, type Hit } from './pdfSearch';
import { changePages, pagesToNewFile, parsePages, type PageOp } from './pageTools';
import { openMenuAt } from '../components/ContextMenu';
import { PdfCommentPins } from './PdfComments';
import { RegionPicker, RegionToTaskDialog } from './RegionToTask';
import { MediaBlock } from '../editor/MediaNode';
import { goLive } from './edit/records';
import { useEditStore, useTextEditing } from './edit/useTextEditing';
import { TextLayer } from './edit/TextLayer';
import { FormatPanel } from './edit/FormatPanel';
import './edit/edit.css';

// A PDF in My Files: its pages, with text boxes and highlights everyone it is shared with sees and
// changes live. The boxes hold anything a lesson can: text, IPA, gaps, choices.

const PdfDocument = Document.extend({ content: 'pdfBlock' });
const NODES = [...DOC_NODES.slice(1), PdfDocument, ...PDF_NODES, MediaBlock];

export function PdfFile({ d, canEdit, canComment = canEdit, me }: { d: SharedDoc; canEdit: boolean; canComment?: boolean; me: { uid: string; name: string } }) {
  const session = useCollabSession(d.docKey, me.uid);
  // From the first page drawn, changes to the PDF's own words come live from this session.
  useState(() => goLive('file:' + d.id));
  useEffect(() => goLive('file:' + d.id), [d.id]);
  if (!session) return <PdfSkeleton />;
  return <Inner d={d} canEdit={canEdit} canComment={canComment} me={me} session={session} />;
}

function Inner({ d, canEdit, canComment, me, session }: { d: SharedDoc; canEdit: boolean; canComment: boolean; me: { uid: string; name: string }; session: CollabSession }) {
  const [placingComment, setPlacingComment] = useState(false);
  const [picking, setPicking] = useState(false);
  const [region, setRegion] = useState<{ page: number; x: number; y: number; w: number; h: number } | null>(null);
  const { profile } = useAuth();
  const [people, setPeople] = useState<{ name: string; color: string; uid?: string }[]>([]);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [defOpen, setDefOpen] = useState(false);
  const [showKey, setShowKey] = useState(true);
  // One page under another, or two side by side for reading. Writing on the pages is in the one-page view.
  const [spread, setSpread] = useState(() => { try { return localStorage.getItem('pdf.view') === 'two'; } catch { return false; } });
  useEffect(() => {
    setPdfSpread(spread);
    try { localStorage.setItem('pdf.view', spread ? 'two' : 'one'); } catch { /* the view still changes */ }
    return () => setPdfSpread(false);
  }, [spread]);
  const [exporting, setExporting] = useState<'' | 'download' | 'print'>('');
  // Scanned pages (no text of their own) and reading them with OCR.
  const [scanned, setScanned] = useState<number[] | null>(null);
  const [ocrRun, setOcrRun] = useState<{ done: number; total: number } | null>(null);
  const [ocrMsg, setOcrMsg] = useState('');
  const ocrStop = useRef(false);
  const [exportError, setExportError] = useState('');
  const [exportNote, setExportNote] = useState('');
  // Reading a long scan as it downloads takes a while: Download now stops after the page being read.
  const exportSkip = useRef(false);
  const [exportSkipping, setExportSkipping] = useState(false);
  const [pageBusy, setPageBusy] = useState('');
  const [zoom, setZoomRaw] = useState(1);
  // Zooming keeps the middle of what you see in the middle, across and down.
  const setZoom = (f: (z: number) => number) =>
    setZoomRaw((z) => {
      const n = f(z);
      const box = document.querySelector<HTMLElement>('.pdff-page');
      if (box && n !== z) {
        const fx = (box.scrollLeft + box.clientWidth / 2) / Math.max(1, box.scrollWidth);
        const sc = pageScroller(box);
        const y = sc.scrollTop + sc.clientHeight / 2;
        requestAnimationFrame(() => {
          box.scrollLeft = fx * box.scrollWidth - box.clientWidth / 2;
          sc.scrollTo({ top: y * (n / z) - sc.clientHeight / 2 });
        });
      }
      return n;
    });
  // Ctrl (or ⌘) and the mouse wheel, or a pinch on a trackpad, zooms the pages.
  useEffect(() => {
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !(e.target as HTMLElement).closest?.('.pdff-page')) return;
      e.preventDefault();
      setZoom((z) => Math.min(2.5, Math.max(0.5, +(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)).toFixed(2))));
    };
    window.addEventListener('wheel', wheel, { passive: false });
    return () => window.removeEventListener('wheel', wheel);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [cur, setCur] = useState(0);
  // The page in view: the last one whose top has passed the upper part of the screen.
  useEffect(() => {
    const f = () => {
      const list = Array.from(document.querySelectorAll<HTMLElement>('.pdff .pdf-page'));
      let best = 0;
      list.forEach((c, i) => void (c.getBoundingClientRect().top < window.innerHeight * 0.4 && (best = i)));
      setCur(best);
    };
    window.addEventListener('scroll', f, true);
    return () => window.removeEventListener('scroll', f, true);
  }, []);
  const editor = useEditor(
    {
      extensions: [
        // The shared starter kit without its document: here the document is one PDF.
        StarterKit.configure({ document: false, history: false, heading: { levels: [1, 2, 3] }, codeBlock: false, orderedList: false, listItem: false }),
        ...NODES,
        Placeholder.configure({ placeholder: 'Write here. Type / to add IPA, a gap, a choice and more' }),
        Collaboration.configure({ document: session.doc }),
        CollaborationCursor.configure({ provider: session.provider, user: { name: me.name || 'Someone', color: colorOf(me.uid), uid: me.uid, build: BUILD } }),
        NewerGuard,
      ],
      editable: canEdit,
      editorProps: { attributes: { class: 'pdf-doc', spellcheck: 'true', 'aria-label': 'Notes on the PDF' } },
    },
    [session],
  );
  // The two-page view is for reading: writing on the pages comes back in the one-page view.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(canEdit && !spread);
    if (spread) setPdfTool(editor, 'select');
  }, [editor, canEdit, spread]);
  // Drawing together: everyone but the owner draws in their own colour to begin with.
  useEffect(() => {
    if (editor && d.owner !== me.uid) pdfStore(editor).ink = colorOf(me.uid);
  }, [editor, d.owner, me.uid]);
  // The first person to open it puts the PDF in place.
  useEffect(() => {
    if (!editor) return;
    let placeLater = 0;
    session.provider.whenSynced(async () => {
      setReady(true);
      const frag = session.doc.getXmlFragment('default');
      if (frag.length > 0) {
        // A copy of a PDF still names the file it was copied from. It has pages of its own: use those,
        // so changing its words, or deleting the first file, touches only one of them.
        const node = editor.state.doc.firstChild, own = 'file:' + d.id, from = String(node?.attrs.src ?? '');
        if (!canEdit || !from.startsWith('file:') || from === own || !(await filePdfInfo(d.id).catch(() => null))?.pages?.length || editor.isDestroyed) return;
        const now = editor.state.doc.firstChild;
        if (now?.attrs.src === from) editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...now.attrs, src: own }).setMeta('addToHistory', false).setMeta('collab-ok', true));
        return;
      }
      const info = await filePdfInfo(d.id).catch(() => null);
      if (!info) return setMissing(true);
      if (!canEdit) return;
      const place = () => {
        if (editor.isDestroyed || session.doc.getXmlFragment('default').length > 0) return;
        editor
          .chain()
          .command(({ tr }) => (tr.setMeta('collab-ok', true), true))
          .setContent({ type: 'doc', content: [{ type: 'pdfBlock', attrs: { src: 'file:' + d.id, pages: info.pages, title: d.title }, content: [] }] })
          .run();
      };
      if (await claimStart(d.docKey)) return place();
      // Someone else started putting the pages in place. If that stopped partway (a tab closed, the
      // connection dropped), the pages never arrive, so after a moment they are put in place here.
      placeLater = window.setTimeout(place, 3000);
    });
    const aw = session.provider.awareness;
    const f = () => {
      const all = [...aw.getStates().values()].map((s) => (s as { user?: { name: string; color: string; uid?: string } }).user).filter((u): u is { name: string; color: string; uid?: string } => !!u?.name);
      setPeople(all.filter((u, i) => all.findIndex((v) => (v.uid ?? v.name) === (u.uid ?? u.name)) === i));
    };
    aw.on('change', f);
    f();
    return () => (window.clearTimeout(placeLater), aw.off('change', f));
  }, [editor, session, d.id, d.docKey, d.title, canEdit]);
  // Keys for the tools (V, T, H, D, E) when you aren't writing, and Esc to stop.
  useEffect(() => {
    if (!editor || !canEdit) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [role=dialog], [role=menu]')) return;
      const writing = !!t.closest('.pdf-doc') && editor.isActive('pdfBox');
      if (e.key === 'Escape') {
        if (closeEdit.current) return closeEdit.current();
        if (pdfStore(editor).tool !== 'select' || pdfStore(editor).pending) return void setPdfTool(editor, 'select');
        if (writing) return void (editor.commands.blur(), window.getSelection()?.removeAllRanges());
        return;
      }
      if (writing) return;
      const tool = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (tool?.k === 'edit' && isPhone()) return;
      if (tool) (e.preventDefault(), setPdfTool(editor, tool.k));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [editor, canEdit]);
  const teacher = profile?.role === 'teacher';
  const cmds = useMemo(() => docCommands().filter((c) => teacher || (!c.key.startsWith('tt-') && c.key !== 'cite')), [teacher]);
  const slash = useSlash(editor, cmds, false, true, () => true);
  // Search (Ctrl+F): matches on every page, stepped through with Enter.
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [hitAt, setHitAt] = useState(0);
  const [finding, setFinding] = useState(false);
  const findInput = useRef<HTMLInputElement>(null);
  const shownHit = useRef(false); // the first Enter goes to the first match, then on
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f' && !(e.target as HTMLElement).closest?.('.pdf-doc .pdf-box')) {
        e.preventDefault();
        setFindOpen(true);
        window.setTimeout(() => findInput.current?.select(), 0);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  // Hooks before the early return: the file, its OCR words, and which pages are scanned.
  const srcNow = String(editor?.state.doc.firstChild?.attrs.src ?? '');
  const pageCount = ((editor?.state.doc.firstChild?.attrs.pages as PageSize[] | undefined) ?? []).length;
  const revNow = Number(editor?.state.doc.firstChild?.attrs.rev) || 0;
  const ocr = useOcr(d.id, srcNow);
  // Edit text: changing the PDF's own words (src/pdf/edit).
  const store = useEditStore(session, editor, d.id, me.uid, canEdit);
  const toolNow = useToolName(editor);
  const editingText = toolNow === 'edit' && canEdit && !spread && srcNow === 'file:' + d.id;
  const te = useTextEditing({ src: srcNow || 'file:' + d.id, rev: revNow, pageCount, cur, active: editingText, store, editor, awareness: session.provider.awareness, me });
  const undoAll = async (back: boolean) => {
    if (te.draft && te.undo(back)) return;
    if (te.chosen) await te.close();
    if (back) editor?.commands.undo(); else editor?.commands.redo();
  };
  const undoRef = useRef(undoAll);
  undoRef.current = undoAll;
  const closeEdit = useRef<(() => void) | null>(null);
  closeEdit.current = te.chosen ? () => void te.close() : null;
  useEffect(() => {
    if (!editingText) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || !/^[zy]$/i.test(e.key) || (e.target as HTMLElement).closest('input, textarea, .pte-box')) return;
      e.preventDefault();
      e.stopPropagation();
      void undoRef.current(e.key.toLowerCase() === 'z' && !e.shiftKey);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [editingText]);
  useEffect(() => {
    if (!srcNow || !pageCount) return;
    let live = true;
    void getPdf(srcNow, '', revNow, true).then(async (pdf) => {
      const out: number[] = [];
      for (let i = 0; i < pdf.numPages && live; i++) if (!(await pageHasText(pdf, i).catch(() => true))) out.push(i);
      if (live) setScanned(out);
    }).catch(() => {});
    return () => { live = false; };
  }, [srcNow, pageCount, revNow]);
  const firstNow = Number(editor?.state.doc.firstChild?.attrs.first) || 0;
  const ocrCount = Object.keys(ocr).length;
  useEffect(() => { forgetTexts(); }, [ocrCount]);
  useEffect(() => {
    if (!findOpen || !srcNow || query.trim().length < 2) { setHits([]); return; }
    let live = true;
    setFinding(true);
    const t = window.setTimeout(() => void pageTexts(srcNow, firstNow, pageCount, revNow).then((texts) => {
      if (!live) return;
      setHits(findHits(texts, query));
      setHitAt(0);
      shownHit.current = false;
    }).catch(() => live && setHits([])).finally(() => live && setFinding(false)), 200);
    return () => { live = false; window.clearTimeout(t); };
  }, [findOpen, query, srcNow, firstNow, pageCount, ocrCount, revNow, te.edits]);
  // Light the matches on the pages, again as pages are drawn.
  useEffect(() => {
    const root = document.querySelector('.pdff .pdf-pages');
    if (!root) return;
    const q = findOpen ? query : '';
    let raf = 0;
    const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => markHits(root, q, hits, hitAt)); };
    paint();
    const mo = new MutationObserver((m) => { if (m.some((r) => !(r.target as HTMLElement).classList?.contains('pdf-hit'))) paint(); });
    mo.observe(root, { childList: true, subtree: true });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); };
  }, [findOpen, query, hits, hitAt]);
  if (!editor) return <PdfSkeleton />;
  // The two-page view is for reading: tools come back in the one-page view.
  const inBox = editor.isActive('pdfBox');
  const block = editor.state.doc.firstChild;
  const pages = ((block?.attrs.pages as PageSize[]) ?? []) as PageSize[];
  const hasKey = (() => {
    let k = false;
    block?.forEach((c) => void (c.attrs.key && (k = true)));
    return k;
  })();
  type Unit = { name: string; from: number; to: number };
  const units = ((block?.attrs.units as Unit[]) ?? []) as Unit[];
  const setUnits = (u: Unit[]) => editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...block?.attrs, units: [...u].sort((a, b) => a.from - b.from) }));
  const addUnit = async () => {
    const name = (await askText('The unit’s name, for example “Unit 3 · Travel”', `Unit ${units.length + 1}`))?.trim();
    if (!name) return;
    const from = Math.min(pages.length, Math.max(1, Number(await askText(`First page of ${name}`, String(cur + 1))) || cur + 1));
    const to = Math.min(pages.length, Math.max(from, Number(await askText(`Last page of ${name}`, String(from))) || from));
    setUnits([...units, { name, from, to }]);
  };
  // Page tools: for a PDF file of your own pages (not a few pages shown in a lesson).
  const pageEdit = canEdit && srcNow.startsWith('file:') && firstNow === 0;
  const pageOp = async (op: PageOp, busy: string) => {
    if (!(await te.close())) return;
    setPageBusy(busy);
    try { await changePages(editor, d.id, op); }
    catch (e) { console.error(e); void tell(e instanceof Error && /at least one page/.test(e.message) ? e.message : 'We couldn’t change the pages just now. Check your connection and try again. Your PDF is unchanged.'); }
    finally { setPageBusy(''); }
  };
  const extractPages = async () => {
    const pick = await askText(`Which pages? For example 1-3, 5 (this PDF has ${pages.length})`, `${cur + 1}`);
    if (pick === null) return;
    const list = parsePages(pick, pages.length);
    if (!list.length) return void tell('Type page numbers from this PDF, for example 1-3, 5.');
    const w = window.open('about:blank', '_blank');
    setPageBusy('Making the new PDF…');
    try {
      const id = await pagesToNewFile(srcNow, revNow, me, `${d.title || 'PDF'} (pages ${pick.replace(/\s+/g, '')})`, list);
      if (w) w.location.href = `/doc/${id}`;
    } catch (e) { console.error(e); w?.close(); void tell('We couldn’t make the new PDF just now. Try again. This PDF is unchanged.'); }
    finally { setPageBusy(''); }
  };
  const canvases = () => Array.from(document.querySelectorAll<HTMLElement>('.pdff .pdf-page'));
  const goPage = (i: number) => canvases()[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const goHit = (k: number) => {
    if (!hits.length) return;
    const n = (k + hits.length) % hits.length;
    shownHit.current = true;
    setHitAt(n);
    goPage(hits[n].page);
    // Then bring the lit words into view, once the page is drawn.
    window.setTimeout(() => document.querySelector('.pdff .pdf-hit-on')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 700);
  };
  const B = (label: React.ReactNode, on: boolean, run: () => void, tip: string, disabled = false) => (
    <button type="button" className={'ne-btn' + (on ? ' on' : '')} data-tip={tip} aria-label={tip} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );
  const src = String(block?.attrs.src ?? '');
  const first = Number(block?.attrs.first) || 0;
  const toRead = (scanned ?? []).filter((n) => !ocr[n]);
  const runOcr = async () => {
    if (!src || !toRead.length) return;
    ocrStop.current = false;
    setOcrMsg('');
    setOcrRun({ done: 0, total: toRead.length });
    try {
      const pdf = await getPdf(src, '', revNow);
      const done = await readScannedPages(pdf, d.id, toRead, (k, total) => setOcrRun({ done: k, total }), () => ocrStop.current);
      setOcrMsg(ocrStop.current ? `Stopped. ${done} ${done === 1 ? 'page has' : 'pages have'} text now. You can carry on later.` : 'Done. You can now select and copy the words, and read the pages aloud.');
    } catch (e) {
      console.error(e);
      setOcrMsg('We couldn’t read the pages just now. Check your connection and try again. Your PDF is unchanged.');
    } finally {
      setOcrRun(null);
      if (ocrStop.current) void stopOcr();
    }
  };
  // Download or print: the original pages with the notes drawn on, sharp at any size.
  const exportPdf = async (how: 'download' | 'print') => {
    if (!src || !(await te.close())) return;
    setExporting(how);
    setExportError('');
    try {
      const [{ annotatedPdf, savePdf, printPdf: openForPrint }, { loadPdf }] = await Promise.all([import('./pdfExport'), import('./pdfData')]);
      // A downloaded PDF is always searchable: scanned pages not read yet are read now, here on this
      // computer, and their words go in as invisible text. What is read is kept for next time.
      const words = { ...ocr };
      if (how === 'download' && toRead.length) {
        exportSkip.current = false;
        setExportSkipping(false);
        try {
          const pdf = await getPdf(src, '', revNow);
          for (const [k, n] of toRead.entries()) {
            if (exportSkip.current) break;
            setExportNote(`Reading scanned page ${k + 1} of ${toRead.length}, so you can search the PDF…`);
            words[n] = await readPage(pdf, n);
            if (canEdit) void saveOcrPage(d.id, n, words[n]).catch(() => { /* read again next time */ });
          }
        } catch (e) {
          console.error(e); // the PDF is still made; pages not read have no hidden text
        } finally {
          setExportNote('');
        }
      }
      const bytes = await annotatedPdf(await loadPdf(src, '', revNow), editor, { answers: !hasKey || showKey, ocr: words });
      if (how === 'download') savePdf(bytes, d.title || 'PDF');
      else openForPrint(bytes);
    } catch (e) {
      console.error(e);
      setExportError(e instanceof Error && /pop-ups/.test(e.message) ? e.message : 'We couldn’t prepare the PDF just now. Try again. Your notes are safe.');
    } finally {
      setExporting('');
    }
  };
  const fmt = (
    <span className="pdff-fmt" role="group" aria-label="The text in the box">
      {B(<b>B</b>, editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), `Bold (${keyLabel('Mod+B')})`)}
      {B(<i>I</i>, editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), `Italic (${keyLabel('Mod+I')})`)}
      {B(<u>U</u>, editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), `Underline (${keyLabel('Mod+U')})`)}
      <TextColorTool editor={editor} />
      <HighlightTool editor={editor} />
      <span className="pb-sep" />
      {B(<span className="ne-def">Aa</span>, editor.isActive('definition'), () => setDefOpen(true), 'Definition: select a word first', editor.state.selection.empty)}
      <ProsodyTool editor={editor} />
      <SymbolTool editor={editor} />
    </span>
  );
  return (
    <div className={'pdff' + (spread ? ' spread' : '') + (editingText ? ' editing-text' : '')}>
      <div className="pdff-bar" role="toolbar" aria-label="PDF tools">
        {canEdit && <ToolButtons editor={editor} options={false} words={srcNow === 'file:' + d.id} />}
        {canEdit && <Context editor={editor} inBox={inBox} fmt={fmt} />}
        <span className="pdff-grow" />
        {canEdit && (
          <span className="pdff-grp" role="group" aria-label="Undo">
            {B(<Svg d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />, false, () => (editingText ? void undoAll(true) : void editor.chain().focus().undo().run()), `Undo (${keyLabel('Mod+Z')})`, !te.draft && !editor.can().undo())}
            {B(<Svg d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />, false, () => (editingText ? void undoAll(false) : void editor.chain().focus().redo().run()), `Redo (${keyLabel('Mod+Shift+Z')})`, !te.draft && !editor.can().redo())}
          </span>
        )}
        <span className="pdff-grp">
          {canEdit && teacher && (
            <button type="button" className={'pdff-act' + (picking ? ' on' : '')} aria-label="Make a task from part of a page" aria-pressed={picking} onClick={() => { setPicking((v) => !v); setPlacingComment(false); }} data-tip={picking ? 'Drag round the part of the page you want' : 'Make a task from part of a page: drag round it, then choose a lesson'}>
              <Svg d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 9v6M9 12h6" />
              <span className="pdff-act-l">Make a task</span>
            </button>
          )}
          {canComment && (
            <button type="button" className={'pdff-act' + (placingComment ? ' on' : '')} aria-label="Comment on the page" aria-pressed={placingComment} onClick={() => setPlacingComment((v) => !v)} data-tip={placingComment ? 'Click on the page where the comment goes' : 'Comment on a spot on the page'}>
              <Svg d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-7l-4.5 4v-4H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM12 8.5v5M9.5 11h5" />
              <span className="pdff-act-l">Comment</span>
            </button>
          )}
          <button type="button" className={'pdff-act' + (findOpen ? ' on' : '')} aria-label="Search the PDF" aria-pressed={findOpen} onClick={() => { setFindOpen((v) => !v); window.setTimeout(() => findInput.current?.focus(), 0); }} data-tip={`Search the PDF (${keyLabel('Mod+F')})`}>
            <Svg d="M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5" />
            <span className="pdff-act-l">Search</span>
          </button>
          {teacher && hasKey && (
            <button type="button" className={'pdff-act' + (showKey ? ' on' : '')} aria-pressed={showKey} onClick={() => setShowKey((v) => !v)} data-tip={showKey ? 'Hide the answer key: see the pages as learners do, or print without it' : 'Show the answer key: the boxes only teachers see'}>
              <Svg d="M15 7a4 4 0 1 1-3.9 4.8L4 19v-3h2v-2h2l3.1-3.1A4 4 0 0 1 15 7z" />
              <span className="pdff-act-l">Answer key</span>
            </button>
          )}
          <button type="button" className="pdff-act" aria-label="Download PDF" disabled={!!exporting || !src} onClick={() => void exportPdf('download')} data-tip={`Download the PDF with the boxes, highlights and drawings on it${hasKey ? (showKey ? ', answers included' : ', without the answers') : ''}`}>
            <UiIcon name="import" size={15} />
            <span className="pdff-act-l">{exporting === 'download' ? 'Preparing…' : 'Download PDF'}</span>
          </button>
          <button type="button" className="pdff-act" aria-label="Print" disabled={!!exporting || !src} onClick={() => void exportPdf('print')} data-tip="Print the PDF with everything on it">
            <UiIcon name="script" size={15} />
            <span className="pdff-act-l">{exporting === 'print' ? 'Preparing…' : 'Print'}</span>
          </button>
        </span>
        <PeopleHere people={people} me={me.uid} max={4} />
      </div>
      {canEdit && <Hint editor={editor} />}
      {findOpen && (
        <div className="pdff-find" role="search">
          <Svg d="M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5" />
          <input
            ref={findInput}
            className="pdff-find-in"
            type="search"
            aria-label="Search the PDF"
            placeholder="Search the PDF"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); if (shownHit.current) goHit(hitAt + (e.shiftKey ? -1 : 1)); else goHit(hitAt); }
              if (e.key === 'Escape') { e.preventDefault(); setFindOpen(false); }
            }}
          />
          <span className="pdff-find-n" aria-live="polite">{query.trim().length < 2 ? '' : finding ? 'Searching…' : hits.length ? `${hitAt + 1} of ${hits.length}` : 'No matches'}</span>
          {B(<Svg d="m6 15 6-6 6 6" />, false, () => goHit(hitAt - 1), 'Previous match (Shift+Enter)', !hits.length)}
          {B(<Svg d="m6 9 6 6 6-6" />, false, () => goHit(hitAt + 1), 'Next match (Enter)', !hits.length)}
          {B(<Svg d="M6 6l12 12M18 6 6 18" />, false, () => setFindOpen(false), 'Close search (Esc)')}
          {hits.length > 0 && hits[hitAt] && <span className="pdff-find-snip">Page {hits[hitAt].page + 1}: {hits[hitAt].snippet}</span>}
          {(scanned ?? []).some((n) => !ocr[n]) && <span className="pdff-find-note">Scanned pages are searched once their text has been read.</span>}
        </div>
      )}
      {exportError && <p className="rll-error pdff-err" role="alert">{exportError}</p>}
      {exportNote && (
        <p className="hint pdff-err pdff-reading" role="status">
          <span>{exportSkipping ? 'Finishing this page, then your download starts…' : exportNote}</span>
          {!exportSkipping && <button type="button" className="btn small-btn" data-tip="Download with the pages read so far. The rest can’t be searched in this copy." onClick={() => { exportSkip.current = true; setExportSkipping(true); }}>Download now</button>}
        </p>
      )}
      {canEdit && (ocrRun || toRead.length > 0 || ocrMsg) && (
        <div className="pdff-ocr" role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h8M8 12h8M8 15h5" /></svg>
          {ocrRun ? (
            <>
              <span>Reading page {Math.min(ocrRun.done + 1, ocrRun.total)} of {ocrRun.total}… This happens on your computer and can take a few seconds a page.</span>
              <span className="pdff-ocr-bar" aria-hidden="true"><i style={{ width: `${(ocrRun.done / Math.max(1, ocrRun.total)) * 100}%` }} /></span>
              <button type="button" className="btn small-btn" onClick={() => (ocrStop.current = true)}>Stop</button>
            </>
          ) : ocrMsg && toRead.length > 0 ? (
            <>
              <span>{ocrMsg}</span>
              <button type="button" className="btn small-btn primary" onClick={() => void runOcr()}>{/couldn’t/.test(ocrMsg) ? 'Try again' : 'Carry on'}</button>
            </>
          ) : toRead.length > 0 ? (
            <>
              <span>{toRead.length === (scanned?.length ?? 0) ? 'This PDF is a scan, so its words can’t be selected, copied or searched yet.' : `${toRead.length} ${toRead.length === 1 ? 'page is' : 'pages are'} scanned and not read yet.`}</span>
              <button type="button" className="btn small-btn primary" onClick={() => void runOcr()}>Read the text</button>
            </>
          ) : (
            <span>{ocrMsg}</span>
          )}
        </div>
      )}
      {!ready && <span className="pdff-wait" role="status"><span className="pdff-spin" aria-hidden="true" />Opening the pages…</span>}
      {missing && !pages.length && (
        <div className="dp-msg" role="alert">
          We couldn’t find the pages of this PDF. Its upload may not have finished. Upload the PDF again to My Files.
        </div>
      )}
      <OlderCopyBanner editor={editor} aw={session.provider.awareness} />
      <div className="pdff-body">
        {(pages.length > 1 || pageEdit) && (
          <nav className="pdff-rail" aria-label="Pages">
            {pages.map((p, i) => {
              const u = units.find((x) => x.from === i + 1);
              const inUnit = units.find((x) => i + 1 >= x.from && i + 1 <= x.to);
              return (
                <span key={i} className="pdff-rail-i">
                  {u && (
                    <span className="pdff-unit" title={`${u.name}: pages ${u.from}–${u.to}`}>
                      <span>{u.name}</span>
                      {canEdit && (
                        <button type="button" className="pdff-unit-x" aria-label={`Remove ${u.name}`} onClick={() => void ask(`Remove the unit “${u.name}”? The pages stay.`, { ok: 'Remove unit' }).then((ok) => ok && setUnits(units.filter((x) => x !== u)))}>
                          ×
                        </button>
                      )}
                    </span>
                  )}
                  <button type="button" className={'pdff-th' + (i === cur ? ' on' : '') + (inUnit ? ' in-unit' : '')} aria-current={i === cur ? 'page' : undefined} aria-label={`Page ${i + 1}`} onClick={() => goPage(i)}>
                    <PdfThumb src={src} n={i + first} size={p} rev={revNow} />
                    <span className="pdff-th-n">{i + 1}</span>
                  </button>
                  {pageEdit && (
                    <button type="button" className="pdff-th-more" aria-label={`Page ${i + 1}: more`} disabled={!!pageBusy} onClick={(e) => openMenuAt(e.currentTarget, [
                      { label: 'Turn right', icon: 'next', onClick: () => void pageOp({ kind: 'rotate', page: i, dir: 1 }, 'Turning the page…') },
                      { label: 'Turn left', icon: 'prev', onClick: () => void pageOp({ kind: 'rotate', page: i, dir: -1 }, 'Turning the page…') },
                      ...(i > 0 ? [{ label: 'Move up', icon: 'prev', onClick: () => void pageOp({ kind: 'move', page: i, to: i - 1 }, 'Moving the page…') }] : []),
                      ...(i < pages.length - 1 ? [{ label: 'Move down', icon: 'next', onClick: () => void pageOp({ kind: 'move', page: i, to: i + 1 }, 'Moving the page…') }] : []),
                      { label: 'Add a blank page after', icon: 'plus', onClick: () => void pageOp({ kind: 'blank', after: i }, 'Adding a page…') },
                      ...(pages.length > 1 ? [{ label: 'Delete page', icon: 'trash', onClick: () => void ask(`Delete page ${i + 1}? Its boxes, highlights and drawings go too. You can’t undo this.`, { ok: 'Delete page' }).then((ok) => ok && void pageOp({ kind: 'delete', page: i }, 'Deleting the page…')) }] : []),
                    ])}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="18.5" r="1.6" /></svg>
                    </button>
                  )}
                </span>
              );
            })}
            {pageEdit && (
              <button type="button" className="pdff-unit-add" disabled={!!pageBusy} onClick={() => void extractPages()} data-tip="Make a new PDF in Files from some of these pages">
                Save pages as a new PDF…
              </button>
            )}
            {pageBusy && <span className="hint pdff-busy" role="status">{pageBusy}</span>}
            {canEdit && (
              <button type="button" className="pdff-unit-add" onClick={() => void addUnit()} data-tip="Name a few pages as a unit, to put them into a lesson on their own">
                + Name a unit
              </button>
            )}
          </nav>
        )}
        <div className={'pdff-page' + (showKey && teacher ? '' : ' no-key')} style={{ ['--pdf-zoom' as string]: zoom }}>
          <EditorClassContext.Provider value={{ classId: 'doc:' + d.id, classmates: [] }}>
            {!pages.length && !missing && <div className="pdff-skel-pages" aria-hidden="true"><span className="sk-page" /></div>}
            <EditorContent editor={editor} />
            {pages.length > 0 && <RegionPicker pages={pages} active={picking} onPick={(r) => { setPicking(false); setRegion(r); }} />}
            {pages.length > 0 && <PdfCommentPins fileId={d.id} pages={pages} me={me} canWrite={canComment} canResolve={canEdit} owner={d.owner === me.uid} placing={placingComment} onPlaced={() => setPlacingComment(false)} showDone={false} />}
            {pages.length > 0 && <TextLayer te={te} pages={pages} active={editingText} />}
          </EditorClassContext.Provider>
        </div>
        {editingText && <FormatPanel te={te} onClose={() => void te.close().then((ok) => ok && setPdfTool(editor, 'select'))} onReadText={toRead.includes(cur) && !ocrRun ? () => void runOcr() : undefined} onTextBox={() => setPdfTool(editor, 'text')} />}
      </div>
      {region && <RegionToTaskDialog region={region} src={src} rev={revNow} first={first} title={d.title || 'PDF'} onClose={() => setRegion(null)} />}
      {picking && <p className="pdff-picking" role="status">Drag round the part of the page for the task. <button type="button" className="btn link small" onClick={() => setPicking(false)}>Cancel</button></p>}
      <div className="pdff-float" role="toolbar" aria-label="Pages and zoom">
        {pages.length > 1 && (
          <span className="pdff-pg" role="group" aria-label="Pages">
            {B(<Svg d="m15 6-6 6 6 6" />, false, () => goPage(cur - 1), 'Page before', cur === 0)}
            <span className="pdff-pgn" aria-live="polite">
              {cur + 1}
              <span className="pdff-of"> of {pages.length}</span>
            </span>
            {B(<Svg d="m9 6 6 6-6 6" />, false, () => goPage(cur + 1), 'Next page', cur >= pages.length - 1)}
          </span>
        )}
        {pages.length > 1 && (
          <span className="pdff-view" role="radiogroup" aria-label="Pages on screen">
            <button type="button" role="radio" aria-checked={!spread} className={!spread ? 'on' : ''} onClick={() => setSpread(false)} data-tip="One page under another. Write on the pages here.">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="3.5" width="10" height="17" rx="1.5" /></svg>
              <span>One page</span>
            </button>
            <button type="button" role="radio" aria-checked={spread} className={spread ? 'on' : ''} onClick={() => setSpread(true)} data-tip="Two pages side by side, for reading">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="8.5" height="15" rx="1.3" /><rect x="13" y="4.5" width="8.5" height="15" rx="1.3" /></svg>
              <span>Two pages</span>
            </button>
          </span>
        )}
        <span className="pdff-zoom" role="group" aria-label="Zoom">
          {B(<Svg d="M6 12h12" />, false, () => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2))), 'Smaller', zoom <= 0.5)}
          <button type="button" className="ne-btn pdff-zv" onClick={() => setZoom(() => 1)} data-tip={zoom === 1 ? 'The pages fit the width' : 'Fit the width again'}>
            {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
          </button>
          {B(<Svg d="M6 12h12M12 6v12" />, false, () => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(2))), 'Bigger', zoom >= 2.5)}
        </span>
      </div>
      {canEdit && <SlashMenu editor={editor} slash={slash} groups={DOC_GROUPS} />}
      <EditorClassContext.Provider value={{ classId: 'doc:' + d.id, classmates: [] }}>
        <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
      </EditorClassContext.Provider>
    </div>
  );
}

const Svg = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

// On a phone a PDF's own words can be read, not changed: there is no room for the page and the controls.
const isPhone = () => window.matchMedia('(max-width: 700px)').matches;
function useToolName(editor: Editor | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    window.addEventListener('ll:pdf-tool', f);
    return () => window.removeEventListener('ll:pdf-tool', f);
  }, []);
  return editor && !editor.isDestroyed ? pdfStore(editor).tool : 'select';
}

// The middle of the bar: the text tools while you write in a box, the colours of the highlighter or
// pen while you use them, and otherwise a word on what to do.
function Context({ editor, inBox, fmt }: { editor: Editor; inBox: boolean; fmt: React.ReactNode }) {
  const st = usePdfTool(editor);
  const colours = (st.tool === 'mark' && !st.pending) || st.tool === 'draw' || st.tool === 'shape';
  return (
    <span className="pdff-ctx">
      <span className="pb-sep" />
      {colours ? <ToolOptions editor={editor} /> : inBox && st.tool === 'select' ? fmt : <span className="pdff-ctx-t">{st.tool === 'select' && !st.pending ? 'Click in a box to write in it' : ''}</span>}
    </span>
  );
}

// What to do with the tool in use, over the page.
function Hint({ editor }: { editor: Editor }) {
  usePdfTool(editor);
  const h = toolHint(editor);
  if (!h) return null;
  return (
    <div className="pdff-hint" role="status">
      <span>{h}</span>
      <button type="button" onClick={() => setPdfTool(editor, 'select')}>
        Done <kbd>Esc</kbd>
      </button>
    </div>
  );
}

// Print the pages as they are, with the notes on them: canvases become pictures first.

// While the PDF opens: the toolbar and the first pages as quiet shapes, so the page doesn't jump when
// they arrive.
function PdfSkeleton() {
  return (
    <div className="pdff pdff-skel" role="status" aria-label="Opening the PDF…">
      <div className="pdff-bar"><span className="sk w1" /><span className="sk w2" /><span className="pdff-grow" /><span className="sk w3" /></div>
      <span className="pdff-wait"><span className="pdff-spin" aria-hidden="true" />Opening the PDF…</span>
      <div className="pdff-skel-pages"><span className="sk-page" /><span className="sk-page" /></div>
    </div>
  );
}
