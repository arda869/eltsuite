import { deleteItem } from './PdfNodes';
import { tapWords } from '../lib/tapWords';
import { SaveState } from '../components/SaveState';
import { BUILD, NewerGuard, OlderCopyBanner } from '../collab/guard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import Document from '@tiptap/extension-document';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import { CaretKept } from '../collab/caretKept';
import { useAuth } from '../lib/auth';
import type { SharedDoc } from '../lib/sharedDocs';
import type { FileRows } from '../pages/fileRows';
import { useCollabSaveStatus, useCollabSession, type CollabSession } from '../collab/session';
import { claimStart } from '../collab/provider';
import { colorOf, PeopleHere } from '../collab/CollabDoc';
import { docCommands, DOC_GROUPS, DOC_NODES } from '../collab/docKit';
import { SlashMenu, useSlash } from '../editor/TaskEditor';
import { EditorClassContext } from '../editor/context';
import { HighlightTool } from '../editor/Highlight';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { DefinitionPop } from '../editor/Definition';
import { SeesAnswers } from './seesAnswers';
import { ElementBar } from '../editor/ElementBar';
import { ElementPaneOpener, ElementTabs } from '../editor/ElementTab';
import { Guard, drawSafely, safeNodes } from '../editor/drawSafely';
import { tell } from '../lib/ask';
import { keyLabel } from '../lib/keys';
import { covered, hintOf, pressed, useShortcutPlace } from '../lib/shortcuts';
import { usePageKeys } from './screen/pageKeys';
import { PAGE_PRESSED, PDF_NODES, PEN_USED, chooseNothing, chosenItem, holdPages, markChosen, pdfQuestions, pointAt, wordsChosen, pdfStore, setPdfTool, toolHint, TOOLS } from './PdfNodes';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { COMMENT_WORDS } from '../comments/PdfNotes';
import { copyText } from '../lib/copyText';
import { PageNotes } from './PageNotes';
import { KeyPlace } from './screen/KeyPlace';
import { ItemPanel, itemName, itemRows } from './screen/ItemPanel';
import { MAX_PDF, filePdfInfo, openPdf, pageSizes, saveFilePdf, type PageSize } from './pdfData';
import { notePages } from './PdfList';
import { getPdf, setPdfSpread, toStack } from './PdfStack';
import { ocrWordsOf, readPage, saveOcrPage, scannedPages, useOcr, type OcrPage } from './ocr';
import { useScanReading, type ScanReading } from './useScanReading';
import { keepPdfWords } from './pdfWords';
import { scanEdits, wordsLeft } from './edit/scan';
import { findHits, forgetTexts, markHits, pageTexts, type Hit } from './pdfSearch';
import { ProtectedPdf, stillPictures } from './protected';
import { PagesBusy } from './versions';
import { useDrawn, useWaiting } from '../components/Opening';
import { changePages, joinPdfs, newPdf, pagesToNewFile, trailOf, usePageHistory, type PageOp } from './pageTools';
import type { Unit } from './pagePlan';
import { openMenu, usePagePrint, type MenuItem } from '../components/ContextMenu';
import { DocumentMenuBar } from '../components/DocumentMenuBar';
import { offerUndo } from './offerUndo';
import { showToast } from '../components/Window';
import { command } from '../lib/editorCommands';
import { useNavigate } from 'react-router-dom';
import { PdfPageComments } from './PdfComments';
import { useFileComments, type FileTalk } from '../comments/fileNotes';
import { RegionPicker, RegionToTaskDialog } from './RegionToTask';
import { MediaBlock } from '../editor/MediaNode';
import { useCopyMaker, useGiven, type LearnersCopy } from './given/given';
import { hasAnswers } from './answerBox';
import { LearnerCopy, LearnersTab, MarkingPanel, useGivenClass, useMarking } from './given/Learners';
import { goLive } from './edit/records';
import { useEditStore, useTextEditing } from './edit/useTextEditing';
import { TextLayer } from './edit/TextLayer';
import { FormatPanel } from './edit/FormatPanel';
import { QuickBar, addItems, ownItems, questionItems, shapeItems, zoomItems, type ArtKind, type Pick } from './screen/QuickBar';
import { ToolList, type Group } from './screen/ToolList';
import { BoxPanel, CommentsTab, Palette, Resting, type SideTab, ToolPanel } from './screen/SidePanel';
import { ArrangeGrid, AddPages } from './screen/ArrangePages';
import { GapLayer, GapsPanel, useGaps } from './screen/MakeGaps';
import { ScanLayer, ScanPanel, cleanPage, useScan } from './screen/CleanScan';
import { HeaderLayer, HeaderPanel } from './screen/HeaderTool';
import { KeepPages, healPages } from './keepPages';
import { headerStamps, hasHeader } from './screen/header';
import { edgesOf, useEdges } from './screen/edges';
import { AddPdfToLesson } from './screen/AddPdfToLesson';
import type { Into } from '../tools/model';
import { CopiesPanel, CopiesView, useCopies } from './screen/Copies';
import { AbLayer, AbPanel, useAb } from './screen/AbCopies';
import { SaversPanel, SheetsView, useSavers } from './screen/PrintSavers';
import { QrWindow } from './screen/QrWindow';
import { PictureDialog } from '../editor/Picture';
import { placeArt, placeWords, readPicture } from './Art';
import { SignatureWindow, forgetSignature, mySignature, type Sign } from './screen/Signature';
import { LargerPanel, useLarger } from './screen/LargerPrint';
import { ExplainPanel, PickLayer, WordsLayer, useExplain } from './screen/ExplainWords';
import { wordStamps } from './screen/explain';
import { SmallerPanel } from './screen/SmallerFile';
import { PagesPane } from './screen/PagesPane';
import { hasQuestion } from './learnerBox';
import { PrintPanel } from './screen/PrintPanel';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { PaneResizer, usePaneWidths } from '../components/PaneResizer';
import { PANE_WIDTHS } from '../components/SettingsPane';
import { ShowInClass } from './screen/ShowInClass';
import { isTeachersPage, toShowOf, type Exercise } from './screen/exercises';
import { useSetup } from './screen/setup';
import { useZoom } from './screen/useZoom';
import { PageChip, PagesSheet, useCloseWriting, usePhoneTouch } from './screen/PhonePdf';
import { usePhone } from '../lib/useMedia';
import { useBackCloses, usePullDown } from '../lib/touch';
import '../collab/phone-file.css';
import { Ic, PaneHead, Panel, useWide, type Head } from './screen/ui';
import { toView } from './toView';
import './edit/edit.css';
import './screen/screen.css';

// A PDF in My Files: its pages, with text boxes and highlights everyone it is shared with sees and
// changes live. The boxes hold anything a lesson can: text, IPA, gaps, choices.

const PdfDocument = Document.extend({ content: 'pdfBlock' });
const NODES = safeNodes([...DOC_NODES.slice(1), PdfDocument, ...PDF_NODES, MediaBlock]);

type Slots = { menuSlot?: HTMLElement | null; besideSlot?: HTMLElement | null; toolSlot?: HTMLElement | null };
type Props = { d: SharedDoc; /** From a class's Add menu: that class already. */ into?: Into; canEdit: boolean; canComment?: boolean; me: { uid: string; name: string }; /** Who has the file, and how somebody named with @ in a comment hears of it. */ known?: FileTalk['known']; onNamed?: FileTalk['onNamed']; /** What File does with the file itself. */ fileRows?: FileRows; /** Add to a lesson, chosen in the bar or here; none when it can’t go in one. */ adding?: boolean; setAdding?: (on: boolean) => void } & Slots;
export function PdfFile({ canComment, ...p }: Props) {
  const { d, me } = p;
  const session = useCollabSession(d.docKey, me.uid);
  // From the first page drawn, changes to the PDF's own words come live from this session.
  useState(() => goLive('file:' + d.id));
  useEffect(() => goLive('file:' + d.id), [d.id]);
  if (!session) return <PdfSkeleton />;
  return <Inner {...p} canComment={canComment ?? p.canEdit} session={session} />;
}

type Open = 'print' | 'gaps' | 'header' | 'arrange' | 'copies' | 'ab' | 'savers' | 'larger' | 'smaller' | 'words' | 'task' | 'scan' | null;
function Inner({ d, into, adding: placing = false, setAdding: setPlacing, canEdit, canComment, me, known, onNamed, fileRows, menuSlot, besideSlot, toolSlot, session }: Props & { canComment: boolean; session: CollabSession }) {
  const nav = useNavigate();
  const wide = useWide('(min-width: 1181px)'), side = useWide('(min-width: 1101px)'), hand = usePhone(), phone = useWide('(max-width: 700px)') || hand;
  // A phone opens the PDF to be read. The pen (Edit) brings the tools; Done, or Back, puts the tools away.
  const overRef = useRef<HTMLElement>(null), [pen, setPen] = useState(false), justRead = hand && !pen;
  // On a wide screen: the pages on the left, and one pane on the right, both to fold away.
  const panels = usePanels('pdf'), widths = usePaneWidths(PANE_WIDTHS);
  // The tool from the list that is open, and what the panel shows when none is.
  const [open, setOpen] = useState<Open>(null), [tabNow, setTab] = useState<SideTab>('pages'), tab = tabNow === 'comments' && !canComment ? 'pages' : tabNow, [head, setHead] = useState<Head>(null), [drawer, setDrawer] = useState(false);
  const [picked, setPicked] = useState<number[]>([]), [adding, setAdding] = useState(true), [showing, setShowing] = useState(false), [art, setArt] = useState<'pic' | 'qr' | 'sign' | null>(null), [showAnswers, setShowAnswers] = useState(true), [noOcr, setNoOcr] = useState(false);
  useBackCloses(hand && pen, () => { setPen(false); if (editor) { setPlacingComment(false); setPdfTool(editor, 'select'); editor.commands.blur(); } });
  const saved = useCollabSaveStatus(session.provider);
  const [placingComment, setPlacingComment] = useState(false);
  const [region, setRegion] = useState<{ page: number; x: number; y: number; w: number; h: number } | null>(null), [regionEx, setRegionEx] = useState<Exercise | undefined>();
  const { profile } = useAuth();
  const [people, setPeople] = useState<{ name: string; color: string; uid?: string }[]>([]);
  const [ready, setReady] = useState(false);
  useWaiting(!ready, undefined, 8000);
  useDrawn(ready);
  const [missing, setMissing] = useState(false), [again, setAgain] = useState(0);
  const [defOpen, setDefOpen] = useState(false);
  const [showKey, setShowKey] = useState(true);
  // One page under another, or two side by side for reading. Every tool works in both.
  const [spread, setSpread] = useState(() => { try { return localStorage.getItem('pdf.view') === 'two'; } catch { return false; } });
  useEffect(() => {
    setPdfSpread(spread);
    try { localStorage.setItem('pdf.view', spread ? 'two' : 'one'); } catch { /* the view still changes */ }
    return () => setPdfSpread(false);
  }, [spread]);
  const [exporting, setExporting] = useState<'' | 'download' | 'print'>('');
  // Scanned pages (no text of their own) and reading them with OCR.
  const [scans, setScans] = useState<{ rev: number; pages: number[] } | null>(null);
  const [exportError, setExportError] = useState('');
  const [exportNote, setExportNote] = useState('');
  // Reading a long scan as it downloads takes a while: Download now stops after the page being read.
  const exportSkip = useRef(false);
  const [exportSkipping, setExportSkipping] = useState(false);
  const [pageBusy, setPageBusy] = useState('');
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [cur, setCur] = useState(0);
  // The page in view: the last one whose top has passed the upper part of the pages' own window.
  useEffect(() => {
    if (!stage) return;
    const f = () => { const list = [...stage.querySelectorAll<HTMLElement>('.pdf-page')], y = stage.getBoundingClientRect().top + stage.clientHeight * 0.4; let best = 0; list.forEach((c, i) => void (c.getBoundingClientRect().top < y && (best = i))); setCur(best); };
    stage.addEventListener('scroll', f, { passive: true });
    return () => stage.removeEventListener('scroll', f);
  }, [stage]);
  const editor = useEditor(
    {
      extensions: [
        // The shared starter kit without its document: here the document is one PDF.
        StarterKit.configure({ document: false, history: false, heading: { levels: [1, 2, 3] }, codeBlock: false, orderedList: false, listItem: false }),
        ...NODES,
        Placeholder.configure({ placeholder: 'Write here, or type /' }),
        Collaboration.configure({ document: session.doc }),
        CaretKept.configure({ awareness: session.provider.awareness }),
        CollaborationCursor.configure({ provider: session.provider, user: { name: me.name || 'Someone', color: colorOf(me.uid), uid: me.uid, build: BUILD } }),
        NewerGuard,
        KeepPages,
      ],
      editable: canEdit,
      onBeforeCreate: ({ editor: e }) => drawSafely(e),
      editorProps: { attributes: { class: 'pdf-doc', spellcheck: 'true', 'aria-label': 'Notes on the PDF' } },
    },
    [session],
  );
  // Drawing together: everyone but the owner draws in their own colour to begin with.
  useEffect(() => {
    if (editor && d.owner !== me.uid) pdfStore(editor).ink = colorOf(me.uid);
  }, [editor, d.owner, me.uid]);
  // The first person to open it puts the PDF in place.
  useEffect(() => {
    if (!editor) return;
    let placeLater = 0, stopHeal = () => {}, gone = false;
    session.provider.whenSynced(async () => {
      if (gone) return;
      setReady(true);
      const frag = session.doc.getXmlFragment('default');
      if (frag.length > 0) {
        if (canEdit) stopHeal = healPages(editor, d.id, () => d.title);
        return;
      }
      const info = await filePdfInfo(d.id).catch(() => null);
      if (!info) return setMissing(true);
      if (!canEdit) return;
      const place = () => {
        if (editor.isDestroyed) return;
        if (session.doc.getXmlFragment('default').length > 0) return void (stopHeal = healPages(editor, d.id, () => d.title)); // somebody else did
        editor
          .chain()
          .command(({ tr }) => (tr.setMeta('collab-ok', true).setMeta('addToHistory', false), true)) // Undo never goes back past the pages
          .setContent({ type: 'doc', content: [{ type: 'pdfBlock', attrs: { src: 'file:' + d.id, pages: info.pages, rev: info.rev ?? 0, title: d.title }, content: [] }] })
          .run();
        stopHeal = healPages(editor, d.id, () => d.title);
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
    return () => { gone = true; window.clearTimeout(placeLater); stopHeal(); aw.off('change', f); };
  }, [editor, session, d.id, d.docKey, d.title, canEdit, again]);
  useShortcutPlace(['pdf']);
  usePageKeys(stage);
  const escape = useRef<() => boolean>(() => false), pickRef = useRef<Pick>(() => {});
  // Keys for the tools when you aren't writing, and Esc to stop.
  useEffect(() => {
    if (!editor || !canEdit) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [role=dialog], [role=menu]')) return;
      const writing = !!t.closest('.pdf-doc') && !t.closest('.pdf-pages') && editor.isActive('pdfBox');
      if (e.key === 'Escape') {
        if (closeEdit.current) return closeEdit.current();
        if (escape.current()) return;
        if (pdfStore(editor).tool !== 'select' || pdfStore(editor).pending) return void setPdfTool(editor, 'select');
        if (writing) return void (editor.commands.blur(), window.getSelection()?.removeAllRanges());
        return;
      }
      if (writing || e.defaultPrevented) return;
      const tool = TOOLS.find((x) => x.key && pressed(e, x.key));
      if (tool) (e.preventDefault(), pickRef.current(tool.k));
    };
    // A question that is on goes off with the first Escape, which also ends the answer being written in the box just made.
    const off = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape' && pdfStore(editor).pending && !covered() && !t.closest('[role=dialog], [role=menu]') && (!t.closest('input, textarea, select') || t.closest('.pdf-doc'))) setPdfTool(editor, 'select');
    };
    window.addEventListener('keydown', key); window.addEventListener('keydown', off, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keydown', off, true); };
  }, [editor, canEdit]);
  const teacher = profile?.role === 'teacher';
  const cmds = useMemo(() => docCommands().filter((c) => teacher || (!c.key.startsWith('tt-') && c.key !== 'cite' && (d.owner === me.uid || c.group !== 'Questions'))), [teacher, d.owner, me.uid]);
  // Answers are for teachers, and for whoever made the file. Anyone else sees the questions without them.
  const sees = teacher || d.owner === me.uid;
  const slash = useSlash(editor, cmds, false, true, () => true);
  // Search (Ctrl+F): matches on every page, stepped through with Enter.
  const [findOpen, setFindOpen] = useState(false);
  // Again while our box is open: the browser's own Find.
  const finds = useRef(false);
  finds.current = findOpen;
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [hitAt, setHitAt] = useState(0);
  const [finding, setFinding] = useState(false);
  const findInput = useRef<HTMLInputElement>(null);
  const shownHit = useRef(false); // the first Enter goes to the first match, then on
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && pressed(e, 'find') && !finds.current && !covered() && !(e.target as HTMLElement).closest?.('.pdf-doc .pdf-box')) {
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
  const editingText = toolNow === 'edit' && canEdit && srcNow === 'file:' + d.id;
  const te = useTextEditing({ src: srcNow || 'file:' + d.id, rev: revNow, pageCount, cur, active: editingText, store, editor, awareness: session.provider.awareness, me, ocr });
  const { setup, put } = useSetup(session, editor, canEdit);
  const undoing = usePageHistory(editor, d.id, canEdit);
  const comments = useFileComments(d.id, canComment), [openComment, setOpenComment] = useState<string | null>(null), talk: FileTalk = { d, list: comments, me, canWrite: canComment, canResolve: canEdit, known, onNamed }, trail = useMemo(() => trailOf(session.doc), [session, revNow]);
  const pagesNow = ((editor?.state.doc.firstChild?.attrs.pages as PageSize[] | undefined) ?? NONE);
  const zoom = useZoom(stage, pagesNow[cur] ?? pagesNow[0], spread, hand ? `${me.uid}:${d.id}` : '');
  usePhoneTouch(hand, stage, zoom, toolNow === 'select' && !placingComment);
  useEffect(() => { editor?.setEditable(canEdit && !justRead); }, [editor, canEdit, justRead]);
  const isFile = srcNow === 'file:' + d.id;
  const scanned = scans?.rev === revNow ? scans.pages : null;
  const toRead = useMemo(() => (scanned ?? []).filter((n) => !ocr[n]), [scanned, ocr]);
  const reading = useScanReading({ fileId: d.id, src: srcNow, rev: revNow, unread: isFile ? toRead : NO_PAGES, cur, canEdit, hold: !!pageBusy || undoing, stage, awareness: session.provider.awareness });
  // What was read and still shows: words changed on a scan are real words of the page now.
  const ocrLeft = useMemo(() => { const all = scanEdits(te.edits); return all.length ? (Object.fromEntries(Object.entries(ocr).map(([n, p]) => { const size = pagesNow[+n], mine = all.filter((e) => e.page === +n); return [n, size && mine.length ? { ...p, words: wordsLeft(p.words, mine, size) } : p]; })) as Record<number, OcrPage>) : ocr; }, [ocr, te.edits, pagesNow]);
  const fileRef = useMemo(() => ({ src: srcNow || 'file:' + d.id, rev: revNow }), [srcNow, revNow, d.id]);
  // The Share window asks for the learners’ copy when this PDF is given to a class: it is made as in Copies for learners.
  const [giving, setGiving] = useState(false), askedFor = useRef<{ ok: (c: LearnersCopy) => void; no: (e: unknown) => void } | null>(null), sawBusy = useRef(false);
  const edges = useEdges(fileRef, pagesNow, te.edits, ocr, isFile && (hasHeader(setup.header) || open === 'header' || open === 'copies' || giving));
  const gaps = useGaps({ file: fileRef, pages: pagesNow, cur, active: isFile && open === 'gaps', all: isFile && (open === 'print' || open === 'copies' || open === 'ab' || open === 'savers' || open === 'larger' || open === 'arrange' || open === 'task' || open === 'words' || showing || giving), edits: te.edits, store, editor, setup });
  const scan = useScan(srcNow, revNow, cur, isFile && open === 'scan' && !!scanned?.includes(cur));
  const copyOf = editor && isFile && (giving || open === 'print' || open === 'copies' || open === 'ab' || open === 'savers' || open === 'larger' || open === 'words') ? { file: { src: srcNow, rev: revNow }, editor, edits: te.edits, pages: pagesNow, ocr: ocrLeft, header: setup.header, words: setup.words } : null;
  const forCopies = copyOf ? JSON.stringify([revNow, te.edits.map((e) => [e.id, e.at]), setup.words, docSig(editor!)]) : '';
  const copies = useCopies(open === 'copies' || open === 'print' || giving ? copyOf : null, gaps.titles, gaps.ready, forCopies, edges, open !== 'print' || giving);
  const makeCopy = useMemo(() => (canEdit && isFile && pagesNow.length && editor ? () => new Promise<LearnersCopy>((ok, no) => { askedFor.current?.no(new Error('asked again')); askedFor.current = { ok, no }; void te.close().then(() => setGiving(true)); }) : null), [canEdit, isFile, !!pagesNow.length, editor]); // eslint-disable-line react-hooks/exhaustive-deps
  useCopyMaker(d.id, makeCopy);
  useEffect(() => {
    const a = askedFor.current;
    if (!giving) sawBusy.current = false; else if (copies.busy) sawBusy.current = true;
    // What was made for something else, before this was asked for, may be old.
    if (!giving || !a || !editor || (!copies.error && (copies.busy || !copies.out)) || (!sawBusy.current && open !== 'copies')) return;
    askedFor.current = null;
    void (async () => {
      if (!copies.out) throw new Error('no copy');
      const kept = copies.kept(), hidden: LearnersCopy['hidden'] = [];
      editor.state.doc.firstChild?.forEach((n) => { const at = kept.indexOf(Number(n.attrs.page) || 0); if (n.type.name === 'pdfBox' && n.attrs.key && at >= 0) hidden.push({ page: at, x: Number(n.attrs.x) || 0, y: Number(n.attrs.y) || 0, w: Number(n.attrs.w) || 0.3, h: Number(n.attrs.h) || 1 - (Number(n.attrs.y) || 0), text: n.textBetween(0, n.content.size, ' ', ' ') }); });
      a.ok({ bytes: copies.out.learner.bytes, sizes: copies.out.learner.sizes, boxes: await copies.boxes(), hidden });
    })().catch(a.no).finally(() => setGiving(false));
  }, [giving, copies, editor]);
  const given = useGivenClass(useGiven(d.id, canEdit && isFile)), marking = useMarking(given, me.uid);
  const abGone = useMemo(() => pagesNow.map((_, i) => i).filter((i) => isTeachersPage(gaps.titles[i] ?? '')), [pagesNow, gaps.titles]);
  const ab = useAb({ of: open === 'ab' ? copyOf : null, ab: setup.ab, put: (v) => put({ ab: v }), titles: gaps.titles, gone: abGone, ready: gaps.ready, sig: forCopies, words: gaps.words });
  const larger = useLarger(open === 'larger' ? copyOf : null, abGone, gaps.ready, forCopies);
  const savers = useSavers(open === 'savers' ? copyOf : null, abGone, gaps.ready, forCopies);
  useEffect(() => { const f = () => showToast('Use the pen to write and your finger to move the page.'); window.addEventListener(PEN_USED, f); return () => window.removeEventListener(PEN_USED, f); }, []);
  const undoAll = async (back: boolean) => {
    if (te.draft && te.undo(back)) return;
    if (te.chosen) await te.close();
    if (!editor) return;
    // The pages stay where they are; only something changed out of sight brings them to it.
    const notes = () => { const l: PMNode[] = []; editor.state.doc.firstChild?.forEach((n) => void l.push(n)); return l; }, was = notes(), rev = editor.state.doc.firstChild?.attrs.rev;
    holdPages();
    if (back) editor.commands.undo(); else editor.commands.redo();
    const now = notes(), size = editor.state.doc.firstChild?.attrs.pages as PageSize[] | undefined, other = (l: PMNode[], from: PMNode[]) => l.find((n) => !from.some((o) => o === n || o.eq(n))), one = other(now, was) ?? other(was, now);
    if (!one || !size || !stage || rev !== editor.state.doc.firstChild?.attrs.rev) return;
    const stack = stage.querySelector('.pdf-stack')?.getBoundingClientRect(), view = stage.getBoundingClientRect(), a = one.attrs, up = a.pts ? Math.min(...(a.pts as [number, number][]).map((p) => p[1])) : Math.min(Number(a.y1 ?? a.y ?? 0), Number(a.y2 ?? a.y ?? 0));
    if (!stack) return;
    const top = stack.top + (toStack(size, Number(a.page) || 0, 0, up).top / 100) * stack.height;
    if (top < view.top + 8 || top > view.bottom - 48) stage.scrollBy({ top: top - view.top - view.height * 0.3, behavior: 'smooth' });
  };
  const undoRef = useRef(undoAll);
  undoRef.current = undoAll;
  const closeEdit = useRef<(() => void) | null>(null);
  closeEdit.current = te.chosen ? () => void te.close() : null;
  useEffect(() => {
    if (!canEdit) return;
    const key = (e: KeyboardEvent) => {
      const back = pressed(e, 'undo');
      if (!(back || pressed(e, 'redo')) || (e.target as HTMLElement).closest('input, textarea, .pte-box, .pdf-box, [role=dialog]')) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat || !undoing) void undoRef.current(back);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [canEdit, undoing]);
  useEffect(() => {
    if (!srcNow || !pageCount) return;
    let live = true;
    void getPdf(srcNow, '', revNow, true).then(async (pdf) => {
      const out = await scannedPages(pdf, () => live);
      if (live) setScans({ rev: revNow, pages: out });
    }).catch(() => {});
    return () => { live = false; };
  }, [srcNow, pageCount, revNow]);
  // Its words, for Search everything, once it has been open a moment and nothing is being changed.
  const editsNow = useMemo(() => JSON.stringify(te.edits), [te.edits]);
  useEffect(() => {
    if (!canEdit || !isFile || !pageCount || editingText || pageBusy || undoing) return;
    let live = true;
    const t = window.setTimeout(() => void getPdf(srcNow, '', revNow).then((pdf) => keepPdfWords(d.id, pdf, `${revNow}~${editsNow}`, () => live)).catch(() => {}), 3000);
    return () => { live = false; window.clearTimeout(t); };
  }, [canEdit, isFile, srcNow, pageCount, revNow, editsNow, editingText, !!pageBusy, undoing, d.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstNow = Number(editor?.state.doc.firstChild?.attrs.first) || 0;
  const ocrCount = Object.keys(ocr).length;
  // The list of PDFs says how many pages this one has.
  const changedAt = d.updatedAt?.toMillis?.() ?? 0;
  useEffect(() => { if (isFile && pageCount && changedAt) notePages(d.id, changedAt, pageCount); }, [isFile, pageCount, changedAt, d.id]);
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
  const printPdf = useRef(() => {});
  usePagePrint(() => printPdf.current());
  if (!editor) return <PdfSkeleton />;
  // The cursor always rests in some box; leaving one is a matter of not writing in it any more.
  const [left, setLeft] = useState(false), inBox = editor.isActive('pdfBox') && !left, leaveBox = () => { chooseNothing(editor); editor.commands.blur(); window.getSelection()?.removeAllRanges(); setLeft(true); };
  useEffect(() => { const f = () => setLeft(true); window.addEventListener(PAGE_PRESSED, f); return () => window.removeEventListener(PAGE_PRESSED, f); }, []);
  const chosen = canEdit ? chosenItem(editor) : null;
  useCloseWriting(hand && pen && inBox && editor.isFocused, stage, zoom, editor);
  useCloseWriting(hand && !!te.block, stage, zoom, editor, te.block?.id);
  useEffect(() => { const back = () => setLeft(false); editor.on('focus', back); return () => { editor.off('focus', back); }; }, [editor]);
  const block = editor.state.doc.firstChild;
  const pages = ((block?.attrs.pages as PageSize[]) ?? []) as PageSize[];
  const hasKey = (() => {
    let k = false;
    block?.forEach((c) => void (c.attrs.key && (k = true)));
    return k;
  })();
  // What answers are on it: in boxes, which show when it is printed, and words cut out by Make gaps, which are left empty.
  const boxed = (() => { let k = false; block?.forEach((c) => void (c.type.name === 'pdfBox' && hasQuestion(c) && (k = true))); return k; })(), cutOut = te.edits.some((e) => e.k === 'text' && !!e.gaps?.length);
  const units = ((block?.attrs.units as Unit[]) ?? []) as Unit[];
  const setUnits = (u: Unit[]) => editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...block?.attrs, units: [...u].sort((a, b) => a.from - b.from) }));
  // Page tools: for a PDF file of your own pages (not a few pages shown in a lesson).
  const pageEdit = canEdit && srcNow.startsWith('file:') && firstNow === 0;
  const pageOp = async (op: PageOp, busy: string, done?: string, going = false): Promise<boolean> => {
    if ((pageBusy && !going) || undoing || !(await te.close())) return false;
    setPageBusy(busy);
    try { await changePages(editor, d.id, op); if (done) offerUndo(editor, done); return true; }
    catch (e) { console.error(e); void tell(e instanceof Error && /at least one page/.test(e.message) ? e.message : e instanceof ProtectedPdf || e instanceof PagesBusy ? e.message : 'We couldn’t change the pages. Check your connection and try again. Your PDF is safe.'); return false; }
    finally { setPageBusy(''); }
  };
  const explain = useExplain({ of: open === 'words' ? copyOf : null, words: setup.words, put: (words) => put({ words }), pageOp, empty: (n) => { let none = true; editor?.state.doc.firstChild?.forEach((x) => { if (x.attrs.page === n) none = false; }); return none; }, active: open === 'words' });
  const cleanUp = async (these: number[]) => {
    if (pageBusy || undoing) return;
    const made: Uint8Array[] = [];
    try {
      for (const [k, n] of these.entries()) { setPageBusy(these.length > 1 ? `Cleaning up page ${k + 1} of ${these.length}…` : 'Cleaning up the page…'); made.push((await cleanPage(srcNow, revNow, n, pagesNow[n], scan.what)).bytes); }
      const bytes = made.length > 1 ? await joinPdfs(made) : made[0];
      setPageBusy('');
      if (!(await pageOp({ kind: 'replace', pages: these, bytes }, 'Saving the page…', these.length > 1 ? `${these.length} pages cleaned up.` : 'Page cleaned up.', true))) return;
      await openTool(null);
      if (scan.read) reading.start();
    } catch (e) { console.error('clean up', e); void tell('We couldn’t clean up the page. Try again. Your PDF is safe.'); }
    finally { setPageBusy(''); }
  };
  const saveAsNew = async (list: number[]) => {
    const w = window.open('about:blank', '_blank');
    setPageBusy('Making the new PDF…');
    try {
      const id = await pagesToNewFile(srcNow, revNow, me, `${d.title || 'PDF'} (${list.length === 1 ? 'page' : 'pages'} ${ranges(list)})`, list);
      if (w) w.location.href = `/doc/${id}`; else nav(`/doc/${id}`);
    } catch (e) { console.error(e); w?.close(); void tell(e instanceof ProtectedPdf ? e.message : 'We couldn’t make the new PDF. Try again. This PDF is safe.'); }
    finally { setPageBusy(''); }
  };
  const canvases = () => Array.from(stage?.querySelectorAll<HTMLElement>('.pdf-page') ?? []);
  // Only the pages move: the screen round them has its bars, which must stay where they are.
  const goPage = (i: number) => {
    const c = canvases()[i];
    if (!c || !stage) return;
    const at = c.getBoundingClientRect(), top = stage.getBoundingClientRect().top, all = c.closest('.pdf-block')?.getBoundingClientRect();
    // On a phone the pages change their width as each is drawn and its margins are known, which stops a smooth scroll half
    // way. So it goes there at once, and that page stays at the top while they do.
    if (hand && all?.height) zoom.hold({ x: 0.5, y: (at.top - all.top) / all.height, sy: top });
    stage.scrollBy({ top: at.top - top, behavior: hand ? 'instant' : 'smooth' });
  };
  const goHit = (k: number) => {
    if (!hits.length) return;
    const n = (k + hits.length) % hits.length;
    shownHit.current = true;
    setHitAt(n);
    goPage(hits[n].page);
    // Then bring the lit words into view, once the page is drawn.
    window.setTimeout(() => toView('.pdf-hit-on'), 700);
  };
  const B = (label: React.ReactNode, on: boolean, run: () => void, tip: string, disabled = false) => (
    <button type="button" className={'ne-btn' + (on ? ' on' : '')} data-tip={tip} aria-label={tip} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );
  const src = String(block?.attrs.src ?? '');
  const first = Number(block?.attrs.first) || 0;
  // Download or print: the original pages with the notes drawn on, sharp at any size.
  const exportPdf = async (how: 'download' | 'print') => {
    if (!src || !(await te.close())) return;
    setExporting(how);
    setExportError('');
    try {
      const [{ annotatedPdf, savePdf, printPdf: openForPrint }, { loadPdf }] = await Promise.all([import('./pdfExport'), import('./pdfData')]);
      // A downloaded PDF is always searchable: scanned pages not read yet are read now, here on this
      // computer, and their words go in as invisible text. What is read is kept for next time.
      const words = { ...ocrLeft };
      if (how === 'download' && toRead.length) {
        exportSkip.current = false;
        setExportSkipping(false);
        setExportNote(`Reading scanned page 1 of ${toRead.length}, so you can search the PDF…`);
        const goOn = await reading.pause();
        try {
          const pdf = await getPdf(src, '', revNow, true);
          for (const [k, n] of toRead.entries()) {
            if (exportSkip.current) break;
            setExportNote(`Reading scanned page ${k + 1} of ${toRead.length}, so you can search the PDF…`);
            const had = ocrWordsOf(src, n); // read while we waited
            words[n] = had.length ? { text: '', words: had, conf: 100 } : await readPage(pdf, n);
            if (canEdit && !had.length) void saveOcrPage(d.id, n, words[n]).catch(() => { /* read again next time */ });
          }
        } catch (e) {
          console.error(e); // the PDF is still made; pages not read have no hidden text
        } finally {
          setExportNote('');
          goOn();
        }
      }
      const more = hasHeader(setup.header) || !!setup.words;
      let bytes = await annotatedPdf(await loadPdf(src, '', revNow), editor, { answers: sees && (!hasKey || showKey), ocr: words, asItIs: !more });
      if (more) bytes = stillPictures(bytes, await (await import('./edit/client')).finishPdf(bytes, null, [...headerStamps(setup.header, pages, undefined, await edgesOf(fileRef, pages, te.edits)), ...wordStamps(setup.words, pages)]));
      if (how === 'download') savePdf(bytes, d.title || 'PDF');
      else openForPrint(bytes);
    } catch (e) {
      console.error(e);
      setExportError(e instanceof Error && /pop-ups/.test(e.message) ? e.message : 'We couldn’t prepare the PDF. Try again. Your notes are safe.');
    } finally {
      setExporting('');
    }
  };
  const fmt = (
    <span className="pdff-fmt" role="group" aria-label="More for the words">
      <HighlightTool editor={editor} />
      {B(<span className="ne-def">Aa</span>, editor.isActive('definition'), () => setDefOpen(true), 'Definition: select a word first', editor.state.selection.empty)}
      <ProsodyTool editor={editor} />
      <SymbolTool editor={editor} />
    </span>
  );
  // One tool at a time: choosing one closes the other, and what was typed is kept.
  // Something for the teacher's own PDF was chosen in a menu: the page changes, and says so.
  const leaveCopy = () => { if (!given.open) return; showToast(`This is your own PDF again. ${given.open.name.split(' ')[0]}’s copy is in the Learners tab.`); given.setWho(null); };
  const openTool = async (k: Open) => {
    if (!(await te.close())) return;
    setPdfTool(editor, 'select'); setPlacingComment(false); setFindOpen(false); gaps.setChosen(null);
    editor.commands.blur();
    if (k) { leaveCopy(); setTab('pages'); if (wide && !panels.right) panels.toggleRight(); }
    setOpen(k); setPicked([]); setAdding(!hand); setDrawer(k !== null && k !== 'task' && !(hand && (k === 'arrange' || ON_PAGE.includes(k))));
  };
  // A picture or a QR code goes on the page that is on the screen, chosen and ready to drag.
  const sign = (s: Sign) => placeArt(editor, { kind: 'pic', ...s, alt: 'Signature', sign: true }, cur, pages);
  const addArt = (k: ArtKind) => void openTool(null).then(async () => {
    if (hand) { setPen(true); editor.setEditable(true); }
    if (k === 'date') return placeWords(editor, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), cur, pages);
    if (k !== 'sign') return setArt(k);
    const kept = await mySignature(me.uid).catch(() => null);
    if (kept) sign(kept); else setArt('sign');
  });
  const pick: Pick = (t, more) => {
    // On a learner's copy, Draw is the red pen.
    if (given.open) { if (t === 'draw' && marking.on) return redPen(); leaveCopy(); }
    // Words chosen with Select are what Highlight and Comment are for.
    if (t === 'mark' && canEdit && markChosen(editor)) return;
    if (t === 'comment' && wordsChosen()) { setTab('comments'); return void window.dispatchEvent(new CustomEvent(COMMENT_WORDS)); }
    void te.close().then((ok) => {
      if (!ok) return;
      if (hand && canEdit && t !== 'select' && t !== 'comment') { setPen(true); editor.setEditable(true); }
      leaveBox();
      if (t === 'comment') setTab('comments');
      setOpen(null); gaps.setChosen(null); setDrawer(t === 'edit' && !hand);
      setPlacingComment(t === 'comment');
      setPdfTool(editor, t === 'comment' ? 'select' : t, undefined, more?.question ?? null);
    });
  };
  pickRef.current = pick;
  // A tool chosen with the keyboard: the pages have the focus next, and the arrows place it (KeyPlace).
  const byKey = useRef(false), placeKind = placingComment ? 'comment' as const : placedByKey(editor);
  useEffect(() => { const k = (e: KeyboardEvent) => { byKey.current = !e.ctrlKey && !e.metaKey && !e.altKey; }, p = () => { byKey.current = false; }; window.addEventListener('keydown', k, true); window.addEventListener('pointerdown', p, true); return () => { window.removeEventListener('keydown', k, true); window.removeEventListener('pointerdown', p, true); }; }, []);
  useEffect(() => { if (placeKind && byKey.current) stage?.focus({ preventScroll: true }); }, [placeKind, stage]);
  // Edit text, asked for at some words: their paragraph opens as soon as it has been found.
  const editAt = useRef<{ page: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const at = editAt.current, here = at && te.pages[at.page];
    if (!at || !editingText || !here) return;
    editAt.current = null;
    const b = here.blocks.find((k) => at.x >= k.view.x - 0.004 && at.x <= k.view.x + k.view.w + 0.004 && at.y >= k.view.y - 0.004 && at.y <= k.view.y + k.view.h + 0.004);
    if (b) void te.open(at.page, b);
  }, [editingText, te.pages]); // eslint-disable-line react-hooks/exhaustive-deps
  // The same menu on any words of the page; on a highlight, a pen line or a shape, what can be done with it.
  const pageMenuAt = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (open || editingText || !t.closest('.pdf-pages')) return;
    const got = pointAt(editor, e.clientX, e.clientY);
    if (!got) return;
    if (got.item) return void openMenu(e, itemRows(editor));
    if (!got.words) return;
    openMenu(e, [
      { label: 'Copy', icon: 'copyall', hint: keyLabel('Mod+C'), onClick: () => void copyText(got.words) },
      ...(canEdit || canComment ? ['sep' as const] : []),
      ...(canEdit ? [{ label: 'Highlight', drawn: <Ic n="mark" size={16} />, onClick: () => void markChosen(editor) }] : []),
      ...(canComment ? [{ label: 'Comment', drawn: <Ic n="comment" size={16} />, onClick: () => pick('comment') }] : []),
      ...(pageEdit ? [{ label: 'Edit text', icon: 'pen', onClick: () => { editAt.current = got.at; pick('edit'); } }] : []),
    ]);
  };
  escape.current = () => { if (window.getSelection()?.toString() && document.querySelector('.pdf-pages')?.contains(window.getSelection()!.anchorNode)) { window.getSelection()!.removeAllRanges(); return true; } if (chosen) { leaveBox(); return true; } if (showing || region || document.querySelector('.wn-back')) return false; if (gaps.chosen) { gaps.setChosen(null); return true; } if (placingComment) { setPlacingComment(false); return true; } if (open) { void openTool(null); return true; } if (drawer) { setDrawer(false); return true; } if (inBox && !document.querySelector('.ctx, [role=menu], [role=listbox]')) { leaveBox(); return true; } return false; };
  // A tool that works on the page itself (a phone): its settings are a sheet over it, and closing that leaves the tool on.
  const onPage = hand && (editingText || (!!open && (open === 'arrange' || ON_PAGE.includes(open)))), endEdit = () => void te.close().then((ok) => { if (ok) { setPdfTool(editor, 'select'); setDrawer(false); } });
  useBackCloses(hand && (open !== null || drawer || editingText) && !(onPage && drawer), () => { if (editingText) endEdit(); else if (open) void openTool(null); else setDrawer(false); });
  useBackCloses(onPage && drawer, () => setDrawer(false));
  usePullDown(overRef, () => { if (open && !onPage) void openTool(null); else setDrawer(false); }, hand && drawer);
  // A word chosen to be explained: its meaning is written in the sheet.
  useEffect(() => { if (hand && open === 'words' && explain.fresh) setDrawer(true); }, [explain.fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useBackCloses(hand && !!given.open && !drawer, () => given.setWho(null));
  useBackCloses(hand && findOpen, () => setFindOpen(false));
  const rest = () => pick('select'), st = pdfStore(editor);
  const undo = given.open ? { can: marking.canUndo, run: marking.undo } : { can: !!te.draft || editor.can().undo(), run: () => void undoAll(true) }, redo = given.open ? { can: false, run: () => {} } : { can: !!te.draft || editor.can().redo(), run: () => void undoAll(false) };
  // Beside the pages the pens are always there; on a small screen they are taken out and put away.
  const redPen = () => { setTab('pages'); if (side) { if (wide && !panels.right) panels.toggleRight(); } else { marking.take(!marking.out); setDrawer(!marking.out); } };
  const find = () => { setFindOpen((v) => !v); window.setTimeout(() => findInput.current?.focus(), 0); };
  const busy = pageBusy || (undoing ? 'Restoring the pages…' : '');
  const teach = async () => { if (await te.close()) { setOpen(null); setShowing(true); } };
  const toShow = gaps.list.filter((e) => !isTeachersPage(gaps.titles[e.page] ?? '')), onShow = toShowOf(toShow);
  const showPane = (t: SideTab) => { setTab(t); if (wide && !panels.right) panels.toggleRight(); if (!side) setDrawer(true); };
  const T = (k: string, label: string, icon: Group['icon'], run: () => void, disabled = false) => ({ k, label, icon, run, disabled });
  const toggle = (k: NonNullable<Open>) => () => void openTool(open === k ? null : k);
  const busyOut = !!exporting || !src, own = canEdit && pageEdit, asTeacher = teacher && isFile;
  // Every tool there is. The lists, the bar and the menus all take theirs from here.
  const tools = [
    ...(own ? [T('edit', 'Edit text', 'draw', () => pick(editingText ? 'select' : 'edit'))] : []), ...(own ? [T('arrange', 'Arrange pages', 'pages', toggle('arrange')), T('scan', 'Clean up a scan', 'scan', toggle('scan')), T('header', 'Header and footer', 'header', toggle('header'))] : []),
    ...(asTeacher ? [...(canEdit ? [T('gaps', 'Make gaps', 'gap', toggle('gaps')), T('words', 'Explain words', 'words', toggle('words'))] : []), T('task', 'Make a lesson task', 'task', toggle('task')), T('show', 'Show in class', 'show', () => void teach())] : []),
    T('out', 'Print or download', 'print', toggle('print')), T('print', exporting === 'print' ? 'Preparing…' : 'Print', 'print', () => void exportPdf('print'), busyOut), T('download', exporting === 'download' ? 'Preparing…' : 'Download PDF', 'download', () => void exportPdf('download'), busyOut),
    ...(asTeacher ? [T('copies', 'Copies for learners', 'copies', toggle('copies')), ...(canEdit ? [T('ab', 'Learner A and B', 'ab', toggle('ab'))] : []), T('savers', 'Save paper and ink', 'savers', toggle('savers')), T('larger', 'Larger print', 'larger', toggle('larger')), ...(canEdit ? [T('smaller', 'Smaller file', 'smaller', toggle('smaller'))] : [])] : []),
  ];
  const the = (...ks: string[]) => ks.flatMap((k) => tools.filter((t) => t.k === k));
  // Wide: what isn't in the bar or beside the pages, in the pane. A tablet's rail has them all.
  const groups: Group[] = !pages.length ? [] : ([
    ...(hand && !own ? [] : [{ k: 'prepare', label: 'Prepare', icon: 'prepare' as const, tools: wide ? the('header', ...(scanned?.length ? ['scan'] : [])) : the('edit', 'arrange', 'scan', 'header') }]),
    { k: 'teach', label: 'Teach', icon: 'show', tools: the('gaps', 'words', 'task', 'show') },
    { k: 'share', label: hand ? 'Print' : 'Print and copies', icon: 'print', tools: wide ? the('out', 'copies', 'ab') : the(...(boxed || hasKey || cutOut ? ['copies'] : []), 'print', 'download', ...(boxed || hasKey || cutOut ? [] : ['copies']), 'ab', 'savers', 'larger', 'smaller') },
  ] satisfies Group[]).filter((g) => g.tools.length);
  // A phone: the pen comes first, on its own.
  if (hand && canEdit && pages.length) groups.unshift({ k: 'pen', label: 'Edit', icon: 'draw', tools: [], run: () => { void openTool(null).then(() => { given.setWho(null); setPen(true); }); } });
  printPdf.current = () => { if (src && !exporting) void exportPdf('print'); };
  const pageMenu = (i: number): MenuItem[] => [
    { label: 'Turn right', drawn: <Ic n="right" size={16} />, onClick: () => void pageOp({ kind: 'rotate', pages: [i], dir: 1 }, 'Turning the page…') },
    { label: 'Turn left', drawn: <Ic n="left" size={16} />, onClick: () => void pageOp({ kind: 'rotate', pages: [i], dir: -1 }, 'Turning the page…') },
    'sep',
    { label: 'Move up', icon: 'moveUp', disabled: i <= 0, onClick: () => void pageOp({ kind: 'move', pages: [i], to: i - 1 }, 'Moving the page…') },
    { label: 'Move down', icon: 'moveDown', disabled: i >= pages.length - 1, onClick: () => void pageOp({ kind: 'move', pages: [i], to: i + 2 }, 'Moving the page…') },
    'sep',
    { label: 'Copy page', icon: 'copyall', onClick: () => void pageOp({ kind: 'copy', pages: [i] }, 'Copying the page…') },
    { label: 'Add a blank page after', icon: 'plus', onClick: () => void pageOp({ kind: 'blank', after: i }, 'Adding a page…') },
    { label: 'Arrange pages', icon: 'pages', onClick: () => void openTool('arrange') },
    'sep',
    { label: 'Delete page', icon: 'trash', danger: true, disabled: pages.length < 2, onClick: () => void pageOp({ kind: 'delete', pages: [i] }, 'Deleting the page…', `Page ${i + 1} deleted.`) },
  ];
  const C = (id: Parameters<typeof command>[0], run: () => void, disabled = false) => command(id, run, { disabled });
  const clip = (k: 'cut' | 'copy' | 'paste') => () => { if (k === 'paste') { void navigator.clipboard?.readText().then((t) => { if (te.block) document.execCommand('insertText', false, t); else if (inBox) editor.chain().focus().insertContent(t).run(); }).catch(() => tell(`Your browser didn’t allow that. Press ${keyLabel('Mod+V')} instead.`)); } else document.execCommand(k); };
  const fromList = (k: string) => (pages.length ? the(k) : []).map((t) => ({ label: t.label, icon: ({ arrange: 'pages', header: 'headerFooter', print: 'print', download: 'download', gaps: 'gap', words: 'script', task: 'task', copies: 'groups', ab: 'groups', savers: 'print', larger: 'print', smaller: 'download', scan: 'script', edit: 'pen', show: 'present' } as Record<string, string>)[k], disabled: t.disabled, run: t.run }));
  const comment = () => pick('comment');
  const row = (m: Exclude<MenuItem, 'sep'>) => ({ label: m.label, icon: m.icon, drawn: m.drawn, run: m.onClick });
  const menus = [
    { label: 'File', items: [...(fileRows ? [...fileRows.first, 'sep' as const] : []), ...(pageEdit ? [{ label: 'Save some pages as a new PDF…', icon: 'copy', run: () => void openTool('arrange') }] : []), ...(setPlacing ? [{ label: 'Add to a class…', icon: 'classes', disabled: !ready, run: () => setPlacing(true) }] : []), ...fromList('download'), ...fromList('print'), ...fromList('savers'), ...fromList('larger'), ...fromList('smaller')] },
    { label: 'Edit', items: [C('undo', undo.run, !canEdit || !undo.can || !!busy), C('redo', redo.run, !canEdit || !redo.can || !!busy), 'sep' as const, C('cut', clip('cut'), !inBox && !te.block), C('copy', clip('copy')), C('paste', clip('paste'), !inBox && !te.block), 'sep' as const, { label: 'Search the PDF…', icon: 'find', hint: hintOf('find'), keys: ['find'], run: () => { setFindOpen(true); window.setTimeout(() => findInput.current?.focus(), 0); } }, ...(te.edits.length && canEdit && sees ? ['sep' as const, { label: 'Go back to the original words…', icon: 'history', run: () => void te.revert() }] : [])] },
    { label: 'View', items: [{ label: 'Size', icon: 'search', items: zoomItems(zoom).map((z) => ({ label: z.label, checked: z.checked, run: z.onClick })) }, { label: 'One page', checked: !spread, run: () => setSpread(false) }, { label: 'Two pages side by side', checked: spread, run: () => setSpread(true) }, 'sep' as const, { label: 'Pages', icon: 'pages', ...(wide ? { checked: panels.left } : {}), run: () => { if (wide) return panels.toggleLeft(); void openTool(null).then(() => { setTab('pages'); setDrawer(true); }); } }, ...(canComment ? [{ label: 'Comments', icon: 'comment', run: () => { void openTool(null).then(() => showPane('comments')); } }] : []), ...(teacher && hasKey ? [{ label: 'Show the answer key boxes', checked: showKey, run: () => setShowKey((v) => !v) }] : []), 'sep' as const, { ...command('fullscreen', () => {}), run: () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => tell('Your browser didn’t allow full screen.')); } }] },
    ...(canEdit || canComment ? [{ label: 'Insert', items: [...(canEdit ? [{ label: 'Text box', drawn: <Ic n="text" size={16} />, run: () => pick('text') }] : []), ...(canComment ? [{ label: 'Comment', drawn: <Ic n="comment" size={16} />, run: comment }] : []), ...(canEdit ? addItems(editor, pick, teacher && isFile ? addArt : undefined).map(row) : []), ...(canEdit && sees ? [{ label: 'Question', drawn: <Ic n="ask" size={16} />, items: questionItems(pick).map(row) }] : []), ...(canEdit ? [{ label: 'Shape', drawn: <Ic n="shapes" size={16} />, items: shapeItems(editor, pick).map(row) }, ...(asTeacher ? ownItems(addArt).map(row) : [])] : []), ...(pageEdit ? ['sep' as const, { label: 'Pages from another PDF, or photos…', icon: 'pages', run: () => void openTool('arrange') }] : [])] }] : []),
    ...(canEdit ? [{ label: 'Format', items: [...(['bold', 'italic', 'underline'] as const).map((k) => C(k, () => { if (te.block) { const l = te.look(); te.dress(k === 'bold' ? { b: !l?.bold } : k === 'italic' ? { i: !l?.italic } : { u: !l?.u }); } else editor.chain().focus().toggleMark(k).run(); }, !inBox && !te.block))] }] : []),
    ...(pages.length > 0 && asTeacher ? [{ label: 'Teach', items: [...fromList('gaps'), ...fromList('words'), ...fromList('task'), ...fromList('show'), 'sep' as const, ...fromList('copies'), ...fromList('ab'), ...(given.list.length ? ['sep' as const, { label: 'Learners’ copies', icon: 'groups', run: () => showPane('learners') }] : [])] }] : []),
    ...(canEdit ? [{ label: 'Tools', items: [...fromList('edit'), ...fromList('arrange'), ...fromList('scan'), ...fromList('header'), ...(toRead.length ? ['sep' as const, { label: 'Read all the scanned pages', icon: 'script', disabled: reading.on !== null && !reading.long, run: reading.start }] : [])] }] : []),
  ];
  const toolOn = !placingComment && !['select', 'edit'].includes(st.tool);
  const shut = side ? undefined : () => setDrawer(false);
  // The signature kept in the teacher's account: written again, or forgotten. Ones already on a page stay.
  const signing = { again: () => setArt('sign'), forget: () => void forgetSignature(me.uid).then(() => showToast('Your saved signature is deleted.'), () => tell('We couldn’t delete your saved signature. Check your connection and try again.')) };
  const gapBox = pdfQuestions().find((q) => q.key === 'gap');
  // Closing a panel ends its tool; on a phone, where the tool works on the page, it only puts the sheet away.
  const endTool = () => (onPage ? setDrawer(false) : void openTool(null)), leaveItem = () => (hand ? setDrawer(false) : leaveBox());
  const panel = given.open ? <MarkingPanel g={given} m={marking} onClose={() => (side ? given.setWho(null) : setDrawer(false))} />
    : editingText ? <FormatPanel te={te} sees={sees} onClose={() => (hand ? setDrawer(false) : void te.close().then((ok) => ok && setPdfTool(editor, 'select')))} onReadText={toRead.includes(cur) ? reading.start : undefined} reading={reading.on !== null || (reading.mode !== 'off' && toRead.includes(cur))} onTextBox={() => pick('text')} onClean={() => void openTool('scan')} />
    : open === 'gaps' ? <GapsPanel gaps={gaps} cur={cur} show={showAnswers} setShow={setShowAnswers} setup={setup} put={put} onClose={endTool} copies={() => void openTool('copies')} addGap={gapBox && (() => pick('text', { question: gapBox }))} />
    : open === 'print' ? <PrintPanel holds={!sees || !(boxed || hasKey || cutOut) ? 'none' : !(boxed || hasKey) || (hasKey && !showKey) ? 'without' : cutOut ? 'some' : 'with'} copies={asTeacher && (boxed || hasKey || cutOut) ? { ready: copies.can, one: copies.one, title: d.title || 'PDF', more: () => void openTool('copies') } : undefined} print={the('print')[0]} download={the('download')[0]} answers={teacher && hasKey ? { on: showKey, set: setShowKey } : undefined} onClose={() => void openTool(null)}
      more={the('savers', 'larger', 'smaller').map((t) => ({ ...t, say: { savers: 'Two or four pages on a sheet, or less ink', larger: 'For a learner who needs larger print', smaller: 'Easier to email or upload' }[t.k]! }))} />
    : open === 'scan' ? <ScanPanel scan={scan} scanned={!scanned || scanned.includes(cur)} others={scanned ?? []} busy={!!busy} clean={(l) => void cleanUp(l)} goScan={() => goPage(scanned![0])} onClose={endTool} />
    : open === 'header' ? <HeaderPanel header={setup.header} set={(header) => put({ header })} pages={pages} edges={edges} onClose={() => void openTool(null)} />
    : open === 'copies' ? <CopiesPanel c={copies} title={d.title || 'PDF'} count={pages.length} titles={gaps.titles} onAdd={setPlacing && (() => setPlacing(true))} onClose={() => void openTool(null)} />
    : open === 'ab' ? <AbPanel s={ab} cur={cur} title={d.title || 'PDF'} onClose={endTool} />
    : open === 'larger' ? <LargerPanel s={larger} title={d.title || 'PDF'} onClose={() => void openTool(null)} />
    : open === 'words' ? <ExplainPanel s={explain} words={setup.words} gaps={gaps} cur={cur} many={pages.length > 1} onClose={endTool} />
    : open === 'smaller' ? <SmallerPanel id={d.id} rev={revNow} scanned={!!scanned?.length} note={setup.smaller} put={put} busy={!!pageBusy || undoing} onClose={() => void openTool(null)}
      apply={(bytes, note, done) => pageOp({ kind: 'smaller', bytes, note }, note ? 'Making the file smaller…' : 'Restoring the original…', done)}
      saveOriginal={async (bytes) => { try { nav(`/doc/${await newPdf(me, `${d.title || 'PDF'} (original)`, bytes)}`); } catch (e) { console.error(e); void tell('We couldn’t make the new PDF. Try again. This PDF is safe.'); } }} />
    : open === 'savers' ? <SaversPanel s={savers} title={d.title || 'PDF'} scanned={!!scanned?.length} onClose={() => void openTool(null)} />
    : open === 'arrange' && adding ? <AddPages me={me.uid} fileId={d.id} count={pages.length} pick={picked} run={pageOp} busy={busy} onClose={() => (side ? void openTool(null) : setDrawer(false))} />
    : open === 'task' ? <Panel icon="task" title="Make a lesson task" onClose={() => void openTool(null)}><p className="pds-lead">{tapWords('Click an exercise on the page, or drag round the part you want. Then choose a lesson.')}</p><p className="hint">Your gaps and their answers will be added to the task.</p></Panel>
    : chosen ? <ItemPanel editor={editor} item={chosen} onClose={leaveItem} />
    : inBox && canEdit && !placingComment ? (wide ? <BoxPanel editor={editor} fmt={fmt} sign={signing} onClose={leaveItem} /> : <section className="pds-panel pds-item" aria-label="The box"><ElementTabs first="Box"><BoxPanel editor={editor} fmt={fmt} sign={signing} onClose={leaveItem} /></ElementTabs></section>)
    : toolOn ? <ToolPanel editor={editor} colours={wide} onClose={rest} /> : null;
  const pagesProps = { src, rev: revNow, first, pages, units, cur, go: (i: number) => { goPage(i); if (!side) setDrawer(false); }, menu: pageEdit ? pageMenu : undefined, busy }, commentsProps = { talk, trail, rev: revNow, open: openComment, setOpen: (id: string | null) => { setOpenComment(id); if (id && phone) setDrawer(false); }, placing: placingComment };
  // A learner's copy stands over the pages. What was in the hand is put down first.
  const learnersTab = given.list.length > 0 && { g: given, onOpen: (id: string) => void (async () => { await openTool(null); given.setWho(id); if (!side) setDrawer(false); })(), onMark: () => { marking.take(true); setTab('pages'); if (!side) setDrawer(true); } };
  const resting = <Resting tab={tab} setTab={setTab} onClose={shut} pages={pagesProps} comments={canComment ? commentsProps : undefined} learners={learnersTab && <LearnersTab {...learnersTab} />} />;
  // What is in the hand has the pane's first tab; choosing something else brings that tab forward again.
  const inHand = editingText ? 'edit' : open ?? (chosen ? 'item' : inBox && canEdit && !placingComment ? 'box' : toolOn ? st.tool : ''), wasIn = useRef('');
  useEffect(() => { if (inHand && inHand !== wasIn.current) setTab('pages'); if (hand && !inHand && ['item', 'box'].includes(wasIn.current)) setDrawer(false); wasIn.current = inHand; }, [inHand]);
  const waiting = comments.filter((c) => !c.done && !c.parent).length;
  const overPages = !!given.open || open === 'arrange' || open === 'copies' || open === 'savers' || open === 'larger' || (open === 'ab' && !!ab.see);
  // A phone: what is in the hand, at the foot of the page, with its settings and the way out.
  const work = !hand || drawer || given.open ? null : editingText ? { say: te.block || te.picture ? '' : 'Tap the words you want to change.', more: te.block ? 'How it looks' : te.picture ? 'Picture' : 'About', end: endEdit }
    : open === 'gaps' ? { say: 'Tap a word to make a gap.', more: 'Answer key', end: () => void openTool(null) }
    : open === 'words' ? { say: 'Tap a word to explain it.', more: explain.list.length ? `Words (${explain.list.length})` : 'Words', end: () => void openTool(null) }
    : open === 'ab' ? { say: ab.see ? 'Both copies' : `Tap an exercise, or draw round a part, for ${ab.who === 'a' ? 'Learner A' : 'Learner B'}.`, more: ab.see ? 'Print' : 'A and B', end: () => void openTool(null) }
    : open === 'scan' ? { say: !scanned || scanned.includes(cur) ? 'Move the line to compare.' : 'This page isn’t a scan.', more: 'Clean up', end: () => void openTool(null) }
    : open || !canEdit ? null : chosen ? { say: itemName(chosen)[0], more: 'Colour', end: () => deleteItem(editor), last: 'Delete' }
    : inBox && !placingComment ? { say: '', more: 'Text box settings', end: () => { leaveBox(); } } : null;
  const saveNow = !canEdit ? 'saved' : undoing || pageBusy ? 'pending' : saved === 'error' || saved === 'refused' || saved === 'closed' ? 'problem' : saved;
  return (
    <SeesAnswers.Provider value={sees}><PageNotes.Provider value={{ block: block ?? null, keys: sees && (!teacher || showKey) }}>
    <div className={'pdff pds' + (spread ? ' spread' : '') + (editingText ? ' editing-text' : '') + (wide ? '' : ' small') + (hand ? ' is-phone' : '') + (hand && pen ? ' is-pen' : '')}>
      {besideSlot && createPortal(<SaveState className={'cd-saved' + (saveNow === 'problem' ? ' error' : '')} status={saveNow}>Not saved</SaveState>, besideSlot)}
      {toolSlot && createPortal(hand && pen ? <button type="button" className="cd-done" onClick={() => { rest(); editor.commands.blur(); setPen(false); }}>Done</button> : <PeopleHere people={people} me={me.uid} max={4} />, toolSlot)}
      {menuSlot && createPortal(<DocumentMenuBar editor={editor} menus={menus} label="PDF menus" oneButton={phone} />, menuSlot)}
      <QuickBar copy={given.open ? { name: given.open.name.split(' ')[0], ...(marking.on ? { pen: { on: side || marking.out, run: redPen } } : {}) } : undefined} editor={editor} art={teacher && isFile ? addArt : undefined} canEdit={canEdit && pages.length > 0} canComment={canComment && pages.length > 0} asks={sees} edit={wide && own} pick={pick} plain={!open} placing={placingComment} busy={!!busy} undo={undo} redo={redo} finding={findOpen} find={find} cur={cur} count={pages.length} go={goPage} zoom={zoom} />
      <OlderCopyBanner editor={editor} aw={session.provider.awareness} />
      <div className={'pds-body' + (wide ? ' lesson-layout' + panels.cls : '')} style={wide ? { ['--lw' as string]: '200px', ['--rw' as string]: `${Math.max(PANE_WIDTHS.right, widths.widths.right)}px` } : undefined}>
        {wide ? (panels.left || panels.moving) && <PagesPane pages={pagesProps} arranging={open === 'arrange'} arrange={own ? toggle('arrange') : undefined} /> : <ToolList groups={groups} on={showing ? 'show' : editingText ? 'edit' : open ?? ''} small />}
        <div className="pds-mid">
        <div className="pds-stage">
          <div ref={setStage} className={'pdff-page' + (showKey && teacher ? '' : ' no-key')} tabIndex={0} role="region" aria-label="Pages" onContextMenu={pageMenuAt} style={{ overflowX: zoom.words ? 'hidden' : undefined, ['--pdf-width' as string]: zoom.width ? `${zoom.width}px` : '100%' }}>
            <EditorClassContext.Provider value={{ classId: 'doc:' + d.id, classmates: [] }}>
              {!pages.length && !missing && <div className="pdff-skel-pages" aria-hidden="true"><span className="sk-page" /></div>}
              {missing && !pages.length && <UploadAgain id={d.id} mine={canEdit && d.owner === me.uid} done={() => { setMissing(false); setAgain((n) => n + 1); }} />}
              <EditorContent editor={editor} />
              {pages.length > 0 && <HeaderLayer header={setup.header} pages={pages} edges={edges} />}
              {pages.length > 0 && <WordsLayer words={setup.words} pages={pages} />}
              {pages.length > 0 && open === 'words' && <PickLayer s={explain} gaps={gaps} pages={pages} />}
              {pages.length > 0 && <RegionPicker pages={pages} active={open === 'task'} exercises={toShow} onExercise={(e) => { setRegionEx(e); setRegion({ page: e.page, ...e.view }); }} onPick={(r) => { setRegionEx(undefined); setRegion(r); }} />}
              {pages.length > 0 && open === 'ab' && !ab.see && <AbLayer s={ab} pages={pages} exercises={toShow} />}
              {pages.length > 0 && open === 'scan' && <ScanLayer scan={scan} pages={pages} />}
              {pages.length > 0 && open === 'gaps' && <GapLayer gaps={gaps} pages={pages} show={showAnswers} focus={() => stage?.focus({ preventScroll: true })} />}
              {canComment && pages.length > 0 && !overPages && <PdfPageComments talk={talk} pages={pages} trail={trail} rev={revNow} open={openComment} setOpen={(id) => { if (id) { leaveBox(); setTab('comments'); } setOpenComment(id); }} placing={placingComment} />}
              {stage && placeKind && !open && pages.length > 0 && <KeyPlace stage={stage} kind={placeKind} editor={editor} pages={pages} />}
              {pages.length > 0 && <TextLayer te={te} pages={pages} active={editingText} />}
            </EditorClassContext.Provider>
          </div>
          {open === 'arrange' && <ArrangeGrid src={src} rev={revNow} first={first} pages={pages} titles={gaps.titles} units={units} setUnits={setUnits} run={pageOp} save={(l) => void saveAsNew(l)} busy={busy} onClose={() => void openTool(null)} pick={picked} setPick={setPicked} addPages={hand ? () => { setAdding(true); setDrawer(true); } : undefined} />}
          {given.open && <LearnerCopy g={given} m={marking} pens={side ? undefined : () => { setTab('pages'); setDrawer(true); }} />}
          {open === 'copies' && <CopiesView c={copies} />}
          {open === 'savers' && <SheetsView s={savers} />}
          {open === 'larger' && <SheetsView s={larger} one="Page" />}
          {open === 'ab' && ab.see && <CopiesView c={ab.copies} show={AB_COPIES} />}
          {hand && !open && !editingText && !findOpen && !given.open && <PageChip cur={cur} count={pages.length} stage={stage} zoom={zoom} pages={() => { leaveBox(); setTab('pages'); setDrawer(true); }} />}
          {findOpen && (
            <div className="pdff-find" role="search">
              <input ref={findInput} className="pdff-find-in" type="search" aria-label="Search the PDF" placeholder="Search the PDF" value={query} autoFocus onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); if (shownHit.current) goHit(hitAt + (e.shiftKey ? -1 : 1)); else goHit(hitAt); }
                  if (e.key === 'Escape') { e.preventDefault(); setFindOpen(false); }
                }} />
              <span className="pdff-find-n" aria-live="polite">{query.trim().length < 2 ? '' : finding ? 'Searching…' : hits.length ? `${hitAt + 1} of ${hits.length}` : 'No matches'}</span>
              {([['prev', 'Previous match (Shift+Enter)', () => goHit(hitAt - 1), !hits.length], ['next', 'Next match (Enter)', () => goHit(hitAt + 1), !hits.length], ['close', 'Close search (Esc)', () => setFindOpen(false), false]] as const).map(([n, l, run, off]) => <button key={n} type="button" className="pds-ib" aria-label={l} data-tip={l} disabled={off} onClick={run}><Ic n={n} size={16} /></button>)}
              {hits.length > 0 && hits[hitAt] && <span className="pdff-find-snip">Page {hits[hitAt].page + 1}: {hits[hitAt].line.before}<b>{hits[hitAt].line.hit}</b>{hits[hitAt].line.after}</span>}
              {toRead.length > 0 && <span className="pdff-find-note">{reading.on !== null ? 'Scanned pages are still being read, so you may get more matches.' : 'You can search scanned pages once their text has been read.'}</span>}
            </div>
          )}
          {(!wide || !panels.right) && canEdit && !open && !justRead && !(hand && drawer) && <Palette editor={editor} />}
          <div className="pds-foot">
            {!ready && <span className="pdff-wait" role="status"><span className="pdff-spin" aria-hidden="true" />Opening the pages…</span>}
            {work && <p className="pds-say pds-work" role="status">{work.say && <span>{work.say}</span>}<button type="button" aria-haspopup="dialog" onClick={() => { setTab('pages'); setDrawer(true); }}>{work.more}</button><button type="button" onClick={work.end}>{work.last ?? 'Done'}</button></p>}
            {!side && ((toolOn && (!hand || !!st.pending || st.tool === 'text' || st.tool === 'shape')) || placingComment || open === 'task') && <p className="pds-say" role="status"><span>{open === 'task' ? hand ? 'Tap an exercise, or draw round the part you want.' : 'Click an exercise, or drag round the part you want.' : placingComment ? hand ? 'Tap the page where the comment goes.' : 'Click the page to place the comment.' : toolHint(editor)}</span><button type="button" onClick={() => (open ? void openTool(null) : rest())}>Done</button></p>}
            {into?.fresh && setPlacing && ready && !open && !toolOn && !placingComment && <p className="pds-say" role="status"><span>This PDF isn’t in your class yet. Put in the boxes for the answers, then add the PDF.</span><button type="button" aria-haspopup="dialog" onClick={() => setPlacing(true)}>Add to a class</button></p>}
            {exportError && <p className="pds-say bad" role="alert"><span>{exportError}</span><button type="button" onClick={() => setExportError('')}>Close</button></p>}
            {exportNote && <p className="pds-say pdff-reading" role="status"><span>{exportSkipping ? 'Finishing this page. Then your download will start…' : exportNote}</span>{!exportSkipping && <button type="button" data-tip="Download now. You won’t be able to search the pages we haven’t read yet." onClick={() => { exportSkip.current = true; setExportSkipping(true); }}>Download now</button>}</p>}
            {busy && open !== 'arrange' && <p className="pds-say pdff-busy" role="status">{busy}</p>}
            {canEdit && !open && !exportNote && !editingText && (reading.on !== null || reading.say || (reading.mode === 'off' && toRead.length > 0 && !noOcr)) && <ReadingNote change={pageEdit} r={reading} left={toRead.length} all={toRead.length === scanned?.length} close={() => { reading.close(); setNoOcr(true); }} />}
          </div>
        </div>
        {/* After the pages, so that Tab from the bar comes to the pages first. */}
        {wide && <div className="panel-toggles"><PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the pages" /><PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label="the side panel" /></div>}
        </div>
        {wide && panels.right && <PaneResizer side="right" width={Math.max(PANE_WIDTHS.right, widths.widths.right)} onWidth={(w) => widths.set('right', Math.max(PANE_WIDTHS.right, w))} onReset={() => widths.reset('right')} />}
        {wide ? (panels.right || panels.moving) && (
          <aside className="task-side folds pds-side in-tabs" aria-label="Details">
            <PaneHead.Provider value={setHead}>
              <ElementTabs first={head?.title ?? 'Tools'} off={!panels.right} end={head?.close && tab === 'pages' && <button type="button" className="pds-ib" aria-label={`Close ${head.title}`} data-tip="Close (Esc)" onClick={head.close}><Ic n="close" size={16} /></button>}
                also={[...(learnersTab ? [{ name: 'Learners', on: tab === 'learners', pick: (on: boolean) => setTab(on ? 'learners' : 'pages'), children: <div className="pds-panel-b" tabIndex={0}><LearnersTab {...learnersTab} /></div> }] : []), ...(canComment ? [{ name: 'Comments', count: waiting, on: tab === 'comments', pick: (on: boolean) => setTab(on ? 'comments' : 'pages'), children: <div className="pds-panel-b" tabIndex={0}><CommentsTab {...commentsProps} /></div> }] : [])]}>
                {panel ?? <div className="pds-panel-b" tabIndex={0}><ToolList groups={groups} on={showing ? 'show' : ''} small={false} /></div>}
              </ElementTabs>
            </PaneHead.Provider>
          </aside>
        ) : hand && drawer && !panel && tab === 'pages' ? <PagesSheet pages={pagesProps} find={find} onClose={() => setDrawer(false)} />
          : (side || drawer) && <aside ref={overRef} className={'pds-side' + (side ? '' : ' over')} aria-label="Details">{hand && <span className="pho-grab" aria-hidden="true" />}{given.open && tab === 'learners' ? resting : panel ?? resting}</aside>}
        {!side && !drawer && !phone && <button type="button" className="pds-more" onClick={() => setDrawer(true)}><Ic n={chosen ? itemName(chosen)[1] : inBox && canEdit ? 'text' : 'pages'} /><span>{chosen ? itemName(chosen)[0] : inBox && canEdit ? 'Text box' : tab === 'comments' ? 'Comments' : 'Pages'}</span></button>}
      </div>
      {showing && editor && <ShowGate ready={gaps.ready} onClose={() => setShowing(false)}><ShowInClass of={{ file: { src: srcNow, rev: revNow }, editor, edits: te.edits, pages, ocr: ocrLeft }} list={onShow} start={Math.max(0, onShow.findIndex((e) => e.page >= cur && (e.gaps.length > 0 || !onShow.some((x) => x.page === e.page && x.gaps.length))))} title={d.title || 'PDF'} onClose={() => setShowing(false)} /></ShowGate>}
      {region && <RegionToTaskDialog key={regionEx?.key ?? 'part'} region={region} exercise={regionEx} src={src} rev={revNow} first={first} title={d.title || 'PDF'} onClose={() => { setRegion(null); setRegionEx(undefined); }} />}
      {placing && setPlacing && <AddPdfToLesson d={d} into={into} boxes={hasAnswers(editor?.getJSON().content?.[0] ?? {}) || te.edits.some((e) => e.k === 'text' && !!e.gaps?.length)} onClose={() => setPlacing(false)} />}
      {art === 'pic' && <PictureDialog classId="" onClose={() => setArt(null)} pick={{ title: 'Add a picture to the page', options: null, onPick: (src, about) => { setArt(null); void readPicture(src).then((p) => placeArt(editor, { kind: 'pic', ...p, alt: about.alt, credit: about.credit }, cur, pages)).catch(() => showToast('We couldn’t add that picture. Save the picture to your device, then upload it.')); } }} />}
      {art === 'sign' && <SignatureWindow uid={me.uid} name={me.name} onClose={() => setArt(null)} onAdd={(s) => { setArt(null); sign(s); }} />}
      {art === 'qr' && <QrWindow uid={me.uid} onClose={() => setArt(null)} onAdd={(a) => { setArt(null); placeArt(editor, a, cur, pages); }} />}
      {canEdit && sees && <><Guard quiet what={editor.state.selection}><ElementBar editor={editor} host={stage} space={'doc:' + d.id} skip={OWN_TOOLS} still /></Guard>{!side && <ElementPaneOpener open={() => setDrawer(true)} />}</>}
      {canEdit && <SlashMenu editor={editor} slash={slash} groups={DOC_GROUPS} />}
      <EditorClassContext.Provider value={{ classId: 'doc:' + d.id, classmates: [] }}>
        <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
      </EditorClassContext.Provider>
    </div>
    </PageNotes.Provider></SeesAnswers.Provider>
  );
}
// The file is there and its pages aren't: its upload stopped part way. Whoever put it there gives it its pages here.
function UploadAgain({ id, mine, done }: { id: string; mine: boolean; done: () => void }) {
  const pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const take = async (f: File) => {
    setBusy(true); setError('');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      await saveFilePdf(id, bytes, await pageSizes(await openPdf(bytes.slice())));
      done();
    } catch (e) { console.error('upload again', e); setError('We couldn’t upload that PDF. Check that it opens on your computer, then try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="dp-msg" role="alert">
      <p>{mine ? 'The upload didn’t finish, so this PDF has no pages yet. Upload the file again.' : 'The upload of this PDF didn’t finish. Ask the owner to upload it again.'}</p>
      {error && <p className="error">{error}</p>}
      {mine && <button type="button" className="btn primary" disabled={busy} onClick={() => pick.current?.click()}>{busy ? 'Uploading…' : 'Upload the PDF again'}</button>}
      <input ref={pick} type="file" accept="application/pdf,.pdf" hidden aria-label="Choose the PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f && f.size > MAX_PDF) setError('That PDF is larger than 30 MB. Make it smaller first.'); else if (f) void take(f); }} />
    </div>
  );
}
// Show in class opens once every page has been read, so its exercises are all there.
function ShowGate({ ready, onClose, children }: { ready: boolean; onClose: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(ready);
  useEffect(() => { if (ready) setOn(true); }, [ready]);
  return on ? <>{children}</> : createPortal(<div className="sic wait" role="status"><p className="sic-say">Finding the exercises…</p><button type="button" className="btn" onClick={onClose}>Cancel</button></div>, document.body);
}

// The tool that is on, when it can be placed with the keyboard.
const placedByKey = (e: Editor) => { const s = pdfStore(e); return s.tool === 'mark' || s.tool === 'text' ? s.tool : null; };
function useToolName(editor: Editor | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    window.addEventListener('ll:pdf-tool', f);
    return () => window.removeEventListener('ll:pdf-tool', f);
  }, []);
  return editor && !editor.isDestroyed ? pdfStore(editor).tool : 'select';
}

// While the PDF opens: the toolbar and the first pages as quiet shapes, so the page doesn't jump when
// they arrive.
function PdfSkeleton() {
  useWaiting(true);
  return (
    <div className="pdff pdff-skel" role="status" aria-label="Opening the PDF…">
      <div className="pdff-bar pds-quick"><span className="sk w1" /><span className="sk w2" /><span className="pdff-grow" /><span className="sk w3" /></div>
      <span className="pdff-wait"><span className="pdff-spin" aria-hidden="true" />Opening the PDF…</span>
      <div className="pdff-skel-pages"><span className="sk-page" /><span className="sk-page" /></div>
    </div>
  );
}
// Quietly, at the foot of the pages: the scanned pages being read. Nothing waits for it.
function ReadingNote({ r, change, left, all, close }: { r: ScanReading; change: boolean; left: number; all: boolean; close: () => void }) {
  const total = r.done + left;
  if (r.on !== null) return (
    <div className="pdff-ocr quiet">
      <span role="status">Reading the words on {r.long ? 'the scanned pages near this one' : left + r.done === 1 ? 'the scanned page' : 'the scanned pages'}…</span>
      {!r.long && total > 1 && <><span className="pdff-ocr-n">{Math.min(r.done + 1, total)} of {total}</span><span className="pdff-ocr-bar" aria-hidden="true"><i style={{ width: `${(r.done / total) * 100}%` }} /></span></>}
      {r.long && <button type="button" className="btn small-btn" onClick={r.start}>Read all {left}</button>}
      <button type="button" className="btn small-btn" onClick={r.stop}>Stop</button>
    </div>
  );
  return (
    <div className="pdff-ocr" role="status">
      <span>{r.say === 'done' ? `You can now ${change ? 'select, search and change' : 'select and search'} the words on the scanned pages.`
        : r.say === 'failed' ? 'We couldn’t read the scanned pages. Check your connection and try again. Your PDF is safe.'
        : r.say === 'stopped' ? `Stopped. ${left} ${left === 1 ? 'page isn’t' : 'pages aren’t'} read yet. You can carry on later.`
        : all ? `This PDF is a scan, so you can’t ${change ? 'select, search or change' : 'select or search'} the words yet.` : `${left} scanned ${left === 1 ? 'page hasn’t' : 'pages haven’t'} been read yet.`}</span>
      {left > 0 && r.say !== 'done' && <button type="button" className="btn small-btn primary" onClick={r.start}>{r.say === 'failed' ? 'Try again' : r.say === 'stopped' ? 'Carry on' : 'Read the text'}</button>}
      <button type="button" className="pds-ib" aria-label="Close this message" onClick={close}><Ic n="close" size={16} /></button>
    </div>
  );
}
// The PDF itself has the bar over the pages; its boxes have the pane.
const OWN_TOOLS = ['pdfBlock', 'pdfMark', 'pdfInk', 'pdfShape'];
const NO_PAGES: number[] = [];
// These are worked with on the page itself.
const ON_PAGE: string[] = ['gaps', 'words', 'ab', 'scan'];
const NONE: PageSize[] = [];
const AB_COPIES = [['a', 'Learner A', ''], ['b', 'Learner B', '']] as const;
const docSig = (e: Editor) => JSON.stringify(e.state.doc.firstChild?.toJSON() ?? '');
// [0, 1, 2, 4] → "1-3, 5"
const ranges = (l: number[]) => l.reduce<[number, number][]>((o, n) => { const z = o[o.length - 1]; if (z && z[1] === n - 1) z[1] = n; else o.push([n, n]); return o; }, []).map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}-${b + 1}`)).join(', ');
