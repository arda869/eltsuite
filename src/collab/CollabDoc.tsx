import { PictureCredits } from '../components/PictureCredits';
import { fetchDocumentWindows, fetchNextPage } from '../lib/fetchAhead';
import { later } from '../components/later';
import { WritingCredits } from './WritingCredits';
import { useDrawn, useWaiting } from '../components/Opening';
import { waiting as waitCover } from '../lib/waiting';
import type { Node as PMNode } from '@tiptap/pm/model';
import { SaveState } from '../components/SaveState';
import { FoldTop } from '../components/FoldTop';
import { useOffline } from '../lib/useOffline';
import { ElementBar, hasElementBar } from '../editor/ElementBar';
import { ElementPaneOpener, ElementTabs } from '../editor/ElementTab';
import { frontElementTab, useElementTab } from '../editor/elementTabCore';
import { PANE_WIDTHS, SettingsPane } from '../components/SettingsPane';
import { PaneResizer, usePaneWidths } from '../components/PaneResizer';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { TEXT_ALIGN, TextPane } from './TextPane';
import { isOwn, SHORT_LIST, stylesOf } from './styles';
import { setLayoutStep, undoLayout, undoOf } from './word/paragraphStyle';
import { setHeadNumbers, listNow, setListStart, setNumbering, setBullet } from './word/listStyles';
import { CrossRefDialog } from './word/RefPane';
import { addCaption, markEntry } from './word/refNodes';
import { CAP_KINDS } from './refs';
import { setBoxStyles } from './word/paragraphBox';
import { BULLETS, HEAD_SCHEMES, LIST_TYPES, numberingCss, numbersOf, SCHEMES } from './numbering';
import { DocLook } from './word/docLook';
import { styleActions, type StyleActions } from './word/styleActions';
import '../editor/elementsText';
import '../editor/elementsMore';
import { Toast } from '../components/Window';
import { DocumentMenuBar, type DocumentMenuItem } from '../components/DocumentMenuBar';
import type { FileRows } from '../pages/fileRows';
import { Glyph } from '../components/CommandIcons';
import { Chevron } from '../components/Chevron';
import { ADD_TIP, EDITOR_COMMANDS, command, commandHint, commandName, commandTip, type EditorCommandId } from '../lib/editorCommands';
import { ToolButton } from '../components/ToolButton';
import { clearTextFormatting, textColourItems } from '../editor/formatKeys';
import { moveBlock } from '../editor/editorKeys';
import { useDocumentTools } from './DocumentEditingTools';
import { useAccessibilityCheck } from './AccessibilityPanel';
import { useLineFocus } from './LineFocus';
import { ParagraphDialog } from './ParagraphDialog';
import { PAGED } from './word/pageNumbers';
import { PageBreak, DocumentSection, DocumentIndent, DocTab, changeIndent, insertDocumentSection, insertPageBreak, sectionColumns, sectionOrientation, currentSectionOrientation } from './DocumentStructure';
import { useDocumentHistory } from './DocumentHistory';
import { documentClipboard } from './documentClipboard';
import { ask, tell } from '../lib/ask';
import { download } from '../lib/fileJobs';
import { OverflowToolbar } from '../components/OverflowToolbar';
import { NSelect, Select } from '../components/Select';
import { BUILD, NewerGuard, OlderCopyBanner } from './guard';
import { contributions, markWords, WhoWrote } from './whoWrote';
import { HandInHere, OpensWhole } from '../beside/opens';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { doc as fsDoc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { openChat } from '../lib/chat';
import { createPortal, flushSync } from 'react-dom';
import { AnswerKey } from './AnswerKey';
import { shownThreads, type Thread } from './Comments';
import { coloursOf, colorOf } from './people';
import { PersonFace } from '../components/avatars';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import Placeholder from '@tiptap/extension-placeholder';
import { useEditorKeys } from '../editor/editorKeys';
import { cleanPastedHTML } from '../editor/pasteClean';
import { keyHint } from '../lib/keys';
import { keyFor, useShortcutPlace } from '../lib/shortcuts';
import Collaboration from '@tiptap/extension-collaboration';
import { Cursors } from './cursors';
import { CaretKept } from './caretKept';
import * as Y from 'yjs';
import { push, set, update } from 'firebase/database';
import { HighlightTool } from '../editor/Highlight';
import { suggestFor } from '../editor/addCatalogue';
import { NodeSelection } from '@tiptap/pm/state';
import { ChosenAgain } from './chosenAgain';
import type { Writer } from '../predict/live';
import { Predict } from '../predict/ghost';
import { AutoCorrect, isAsWritten, toggleAsWritten } from './writing/autoCorrect';
import { useCorrections } from './writing/settings';
import { OPEN_MARK } from '../editor/markClicks';
import { useThesaurus } from './thesaurus/Thesaurus';
import { useMailMerge } from './merge/MailMerge';
import { partsToRead, ReadBar } from './ReadAloud';
import { wakeVoice } from '../lib/aiVoice';
import { DictationBar } from './dictation/DictationBar';
import { CorrectionsWindow } from './writing/CorrectionsWindow';
import { docCommands, DOC_GROUPS, DOC_NODES, PRON_KEYS, PIC_EVENT, addPictures, pickPictures } from './docKit';
import { PictureDialog } from '../editor/Picture';
import { SlashMenu, TOP_ONLY, useSlash, SUITE_TYPES } from '../editor/TaskEditor';
import { usePasteThings } from '../things/paste';
import { questionFromWords } from '../editor/fromWords';
import { clickOnPage } from './pageClick';
import { isOldScript } from '../lib/oldScript';
import { asText, pasteAnswer, pastePlain } from '../editor/plainPaste';
import { SHAPES } from './objects/shapeDraw';
import { insertEquation } from './math/Equation';
import { insertShape } from './objects/Shape';
import { BlockHandles } from '../editor/BlockMenu';
import { TableHandles } from '../editor/TableHandles';
import { TableInsert } from '../editor/TableInsert';
import { TableTool } from '../editor/TablePicker';
import { insertTableItem, tableItems } from '../editor/tableMenu';
import { LinkPop } from '../editor/LessonLink';
import { EditorContextMenu } from '../editor/ContextMenu';
import { openMenuAt, usePagePrint } from '../components/ContextMenu';
import { TextColorTool } from '../editor/TextColor';
import { DefinitionPop } from '../editor/Definition';
import { newIpa } from '../editor/Ipa';
import { EmojiTool } from '../emoji/EmojiPicker';
import { SymbolTool } from '../editor/Symbols';
import { EditorClassContext } from '../editor/context';
import { KeepRedo } from './keepRedo';
import { wholeText } from './versions';
import { deleteComment, useDeleted } from '../comments/deleting';
import { changesOf, DocComments, docNotes, useWriting, wholeChosen, wholeName } from '../comments/DocComments';
import { CommentList } from '../comments/List';
import { seesComments } from './commentReaders';
import { useChangedAt } from './changedAt';
import { askedComment, mergePeople, namedIn, scrollerOf, type Who } from '../comments/model';
import { CommentPlaces, placesOf, spotAt, tabOfComment, unmarkComment, type Spot } from './commentPlaces';
import { COMMENT_HOLD, heldRange, holdSelection } from '../editor/holdSelection';
import { ProsodyTool } from '../editor/Prosody';
import { useToolGate } from '../lib/toolbarPrefs';
import { newId } from '../lib/tasks';
import { UiIcon } from '../components/UiIcon';
import { canRead, claimStart, collabRef, listen, setLock, wasDenied, watchFlags } from './provider';
import { NotSaved, useKept } from './KeptWords';
import { CantOpen } from '../components/CantOpen';
import { CompareWindow } from './word/CompareWindow';
import { DownloadWindow, reviewIn, reviewWords, type Review } from './word/DownloadWindow';
import { applyStart, forgetStart, unpackStart } from './word/start';
import { CommentMark, listSuggestions, resolveAll, resolveSuggestion, SuggestDel, SuggestIns, Suggestions, type Author, type CollabMode } from './suggest';
import { documentStats, wordCount } from './documentStats';
import { WordsNow } from './WordsNow';
import { useLook } from '../typing/later';
import { useSmoothTyping } from '../typing/smooth';
import { exportForRole, EXPORT_DEFAULT, FONTS, notPrinted, printWindow, type ExportOpts } from './exportOptions';
import type { CiteStyle } from '../lib/cite';
import { CiteTool, useCiteStyle } from '../editor/Cite';
import { useCollabSession, useCollabSaveStatus, type CollabSession } from './session';
import { guardUndo, rebaseSuggestions } from './onlySuggestions';
import { keepRefused } from './refused';
import { startDocument } from './saveSuggestions';
import { ShowMarks, marksKey } from './marks';
import { TaskRenderer } from '../components/TaskRenderer';
import { FontStyle, PageTools, Paper, useLayout } from './pages';
import { firstLayout, savedPageDefault, type Layout } from './documentLayout';
import { useRunningHeads } from './RunningHeads';
import { useOnePanel } from '../components/SidePanel';
import { RunningPane } from './RunningPane';
import { DocNav, DocTabStrip } from './DocNav';
import { NARROW, useMedia, usePhone } from '../lib/useMedia';
import { byTouch, useBackCloses } from '../lib/touch';
import { ToolSheet } from '../components/phone/ToolSheet';
import { BarEnd, RunningSheet, TabStops } from './PhoneDoc';
import { backToText } from './SideWindow';
import { EmojiPicker } from '../emoji/EmojiPicker';
import { insertEmoji } from '../emoji/EmojiText';
import { PhoneHead, PhoneMain, PhoneSheet, SheetRow, TextChoices, WritingBar } from '../components/phone';
import './narrow.css';
import './phone-file.css';
import './phone-task.css';
import { stylesCss } from './documentLayout';
import { textColor } from '../editor/TextColor';
import { CITE_STYLES } from '../lib/cite';
import { changeCase, downloadText, stepTextSize } from './wordFeatures';
import { BUILDING_BLOCKS, ListRoom, bookmarksOf, PersonPicker, SpecialChars, currentSpacing, insertBlock, newBookmarkId, setSpacing, today } from './docExtras';
import { placeNow, relOf, underBar, writesIn } from './heldPlace';
import { placeOf, takeUpAgain, type TabPlace } from './tabPlaces';
import { addTab, allTabsJSON, fieldOf, removeTab, tabFragments, unnamedTab, useDocTabs, type DocTab as OneTab } from './tabs';
import { dismissUndo, showUndo } from '../components/UndoToast';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import { PdfPreview } from '../components/PdfPreview';
import { pageOf, pdfJob, savePdf } from '../lib/pdfJob';
import { splitKey, type Responses } from '../lib/questions';
import { saidOr } from '../lib/saidOr';
const InsertGallery = later(() => import('../editor/InsertGallery').then((m) => m.InsertGallery));
const OwnAiWindow = later(() => import('../editor/OwnAiWindow').then((m) => m.OwnAiWindow));

// Comment on the selection: the key the document runs itself.
// Lists keep a document's own tools.
const DOC_OWN_TOOLS = ['orderedList'] as const;

// A document the class writes together, live: everyone's cursor and name, editing,
// suggesting (changes others accept or reject) and comments, as in Google Docs.

export { colorOf };
export const MODE_LABEL: Record<CollabMode, { label: string; about: string; icon: string }> = {
  edit: { label: 'Editing', about: 'Change the text directly', icon: 'edit' },
  suggest: { label: 'Suggesting', about: 'Suggest changes and add comments. Others accept or reject them.', icon: 'discuss' },
  comment: { label: 'Commenting', about: 'Add comments without changing the text', icon: 'discuss' },
  view: { label: 'Viewing', about: 'See the document as learners will when you present', icon: 'revealAll' },
};
// What Aa offers on a phone; the rest are in the menus.
const PHONE_STYLES = [{ k: 'title', label: 'Title', heading: true }, { k: 'h1', label: 'Heading', heading: true }, { k: 'p', label: 'Text' }];
// The modes offered: editing, then suggesting and commenting as one, then viewing.
export function modeChoices(modes: CollabMode[], teacher?: boolean): CollabMode[] {
  const base = (teacher ? (['edit', 'suggest'] as CollabMode[]) : modes).filter(Boolean);
  const one = base.includes('suggest') ? base.filter((m) => m !== 'comment') : base;
  return [...new Set([...one.filter((m) => m !== 'view'), 'view' as CollabMode])];
}
// The text as it stands: suggested additions left out, suggested deletions kept, no comment marks.
function withoutSuggestions(n: JSONContent): JSONContent {
  const marks = n.marks?.filter((m) => m.type !== 'suggestDel' && m.type !== 'comment');
  const content = n.content?.filter((c) => !c.marks?.some((m) => m.type === 'suggestIns')).map(withoutSuggestions);
  return { ...n, ...(n.marks ? { marks } : {}), ...(n.content ? { content } : {}) };
}

const withoutCommentMarks = (n: JSONContent): JSONContent => ({ ...n, ...(n.marks ? { marks: n.marks.filter((m) => m.type !== 'comment') } : {}), ...(n.content ? { content: n.content.map(withoutCommentMarks) } : {}) });

type DocumentMenus = { label: string; items: DocumentMenuItem[] }[];
const menuList = (menus: DocumentMenus) => menus;
type Heading = { level: number; text: string; pos: number; num?: string };
const headingsOf = (d: PMNode, numbers: string | null | undefined) => {
  const out: Heading[] = [], nums = numbersOf(d, numbers).heads;
  const walk = (within: PMNode, from: number) => within.forEach((n, o) => {
    const off = from + o;
    if (n.type.name === 'docSection') walk(n, off + 1);
    else if (n.type.name === 'heading' && n.textContent.trim()) out.push({ level: Number(n.attrs.level) || 1, text: n.textContent.trim(), pos: off, num: nums.get(off)?.label });
  });
  walk(d, 0);
  return out;
};


export type CollabProps = {
  docKey: string;
  title: string;
  template?: JSONContent | string | null; // a document made from a Word file starts as HTML
  modes: CollabMode[];
  teacher?: boolean;
  me: { uid: string; name: string };
  classId: string;
  mediaSpace?: string;
  display?: 'inline' | 'expand' | 'full';
  canDownload?: boolean;
  head?: ReactNode; // shown above the document (who it belongs to, a picker)
  page?: boolean; // its own page, like a Loop page: a wide canvas, tools on selection and "/"
  textSize?: number; // the size a document made since December 2026 starts at (documentLayout.ts)
  /** The references' style, and how to change it (nobody but editors can). */
  citation?: { style: CiteStyle; set?: (s: CiteStyle) => void };
  toolSlot?: HTMLElement | null; // on its own page: the tools go up into the page's top bar
  besideSlot?: HTMLElement | null; // whether it is saved, beside the title
  author?: string; // whose document it is, for the Author field in a header or footer
  menuSlot?: HTMLElement | null; // on its own page: the menus go up under the title in the top bar
  quiet?: boolean; // opened by itself, so the cursor stays where it is
  onlyShown?: boolean; // to look at here, whatever they are writing in it elsewhere
  fileRows?: FileRows; // on its own page: what File does with the file itself (copy, share, move)
  /** Who has this document, so a comment can name them with @, and how they hear of it. */
  known?: Who[];
  onNamed?: (people: Who[], text: string, comment: string, tab?: string) => void;
};

/** The list of the headings: from the Insert menu, the Add window and “/contents”. */
const addContents = (e: Editor) => void e.chain().focus().insertContent({ type: 'toc', attrs: { pages: true } }).run();

export function CollabDoc({ docKey, title, template, modes, teacher, me, classId, mediaSpace, display = 'inline', canDownload, head, page, textSize, citation, toolSlot, menuSlot, besideSlot, author, fileRows, quiet, onlyShown, known, onNamed }: CollabProps) {
  // Somebody who can only suggest (not somebody who can edit and has chosen Suggesting): the server saves what they write.
  const suggests = !teacher && !modes.includes('edit') && modes.includes('suggest');
  const [again, setAgain] = useState(0);
  // Refused, opened again and refused at once: something other than their words is in the way, so it is only for reading then.
  const [stopped, setStopped] = useState(false), last = useRef(0);
  // They can't open it any more, though the page is still here: a learner taken out of the class. It opens again when they can.
  const [closed, setClosed] = useState(false);
  const writes = !!teacher || modes.includes('edit') || (suggests && !stopped);
  const session = useCollabSession(docKey, me.uid, writes, suggests, again, closed);
  // What wasn't saved stays off the page: the shared text is opened again, and their words are offered to copy.
  const [here, setHere] = useState<CollabSession | null>(null);
  useEffect(() => { let on = true; session?.provider.whenSynced(() => { if (on) setHere(session); }); return () => { on = false; }; }, [session]);
  const kept = useKept(docKey, me.uid, !onlyShown && (closed || !writes), here && here === session && here.onlySaved ? here.doc : null);
  const [refused, setRefused] = useState(false);
  useEffect(() => setRefused(false), [docKey, me.uid]);
  useEffect(() => session?.provider.watchSave((s) => { if (s === 'closed') setClosed(true); if (s === 'refused') { setRefused(true); if (Date.now() - last.current < 15_000) setStopped(true); last.current = Date.now(); setAgain((n) => n + 1); } }), [session, docKey, me.uid]);
  useEffect(() => {
    if (!closed) return;
    const t = window.setInterval(() => { if (!document.hidden) void canRead(docKey).then((yes) => { if (yes) setClosed(false); }, () => {}); }, 4000);
    return () => window.clearInterval(t);
  }, [closed, docKey]);
  // Only the first time it opens does the cursor go into it by itself.
  const opened = useRef(0), shown = useRef<CollabSession | null>(null);
  if (session && shown.current !== session) { shown.current = session; opened.current++; }
  const notSaved = refused || kept.any;
  const note = notSaved ? <NotSaved words={kept.words} closed={closed} stopped={stopped} onDone={() => { kept.forget(); setRefused(false); }} /> : null;
  if (closed) return <>{note}<CantOpen part title="You can’t open this document any more">{classId ? 'You may not be in this class any more. Ask your teacher.' : 'This document isn’t shared with you any more. If you still need it, ask the person who shared it.'}</CantOpen></>;
  if (!session) return <>{note}<div className="cd cd-wait" /></>;
  return <>{note}<CollabInner key={again} {...{ docKey, title, template, modes: stopped ? ['view'] : modes, teacher, me, classId, mediaSpace, display, canDownload, head, page, textSize, citation, toolSlot, menuSlot, besideSlot, author, fileRows, known, onNamed, suggests: suggests && !stopped, notSaved, quiet: quiet || opened.current > 1 }} session={session} /></>;
}

function CollabInner({ docKey, title, template, modes, teacher, me, classId, mediaSpace, display = 'inline', canDownload, head, page, textSize, citation, toolSlot, menuSlot, besideSlot, author: author0, fileRows, session, suggests, notSaved, quiet, known, onNamed }: CollabProps & { session: CollabSession; suggests: boolean; notSaved: boolean }) {
  const saveStatus = useCollabSaveStatus(session.provider);
  const offline = useOffline();
  // Everybody who has been in the document, each in a colour of their own: on their cursor, in their circle and in Who wrote what.
  const [who, setWho] = useState<Record<string, { name: string; color: string }> | null>(null), colours = useMemo(() => coloursOf({ [me.uid]: undefined, ...who }), [who, me.uid]);
  const author: Author = { by: me.uid, name: me.name || 'Someone', color: colours[me.uid] };
  const allowed = modeChoices(modes, teacher);
  const [mode, setMode] = useState<CollabMode>(allowed[0] ?? 'view');
  const [viewResp, setViewResp] = useState<Responses>({});
  const [toc, setToc] = useState(false);
  const [viewEl, setViewEl] = useState<HTMLDivElement | null>(null);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => void (aliveRef.current = false); }, []);
  const [fileFor, setFileFor] = useState<{ doc: JSONContent; name: string; review: Review | null } | null>(null), [comparing, setComparing] = useState(false);
  const [pdfPrev, setPdfPrev] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  // When they may do less than this, and then as much again, they are back where they were.
  const before = useRef<CollabMode | null>(null);
  useEffect(() => {
    if (!allowed.includes(mode)) { before.current ??= mode; setMode(allowed[0] ?? 'view'); }
    else if (before.current && allowed.includes(before.current)) { setMode(before.current); before.current = null; }
  }, [allowed.join(), mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const [flags, setFlags] = useState<{ lock?: boolean; shared?: boolean }>({});
  useEffect(() => watchFlags(docKey, setFlags, classId), [docKey, classId]);
  const locked = !!flags.lock && !teacher;
  // Nothing here yet, and the text it starts with comes from somebody who can edit, or from the lesson in a moment.
  const [waiting, setWaiting] = useState(false);
  // On a phone a document opens to be read. The pen (Edit) brings the keyboard and the writing bar; Done, or Back, puts it down.
  // In a task the words are read where they stand, and written on a page of their own: the same one, the same way (`big`).
  const phone = usePhone(), own = phone && !page, opens = useContext(OpensWhole), handing = useContext(HandInHere), [big, setBig0] = useState(!!opens), setBig = (on: boolean) => (!on && typeof opens === 'function' ? opens() : setBig0(on)), under = typeof opens === 'function' ? 'your class' : 'the task', handheld = phone && (!!page || big), [pen, setPen] = useState(false), [textOpen, setTextOpen] = useState(false), [toolOpen, setToolOpen] = useState<ToolName | ''>(''), [allText, setAllText] = useState<'' | 'all' | 'Paragraph'>('');
  const eff: CollabMode = locked || waiting ? 'view' : mode, writes = eff === 'edit' || eff === 'suggest', reading = phone && writes && !(page ? pen : big);
  useBackCloses(!!page && phone && pen, () => setPen(false));
  useBackCloses(big, () => setBig(false));
  useEffect(() => { if (!pen && !big) setTextOpen(false); }, [pen, big]);
  useEffect(() => { if (!big && own) setSide('none'); }, [big]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = useRef(false); // an empty document opens to be written in
  const pasteRef = useRef({ teacher, eff, space: '' });
  pasteRef.current = { teacher, eff, space: mediaSpace || classId };
  const live = useRef({ mode: eff, author });
  live.current = { mode: eff, author };
  const [synced, setSynced] = useState(false);
  useWaiting(!!page && !synced, undefined, 8000); // then the page itself says that it isn't there yet
  const [defOpen, setDefOpen] = useState(false);
  const [paperAppearance, setPaperAppearance] = useState<'auto' | 'white' | 'black'>(() => {
    try { const v = localStorage.getItem('ll.paperAppearance'); return v === 'white' || v === 'black' ? v : 'auto'; } catch { return 'auto'; }
  });
  const choosePaper = (value: 'auto' | 'white' | 'black') => { setPaperAppearance(value); try { localStorage.setItem('ll.paperAppearance', value); } catch { /* optional preference */ } };
  const [gallery, setGallery] = useState<null | { query?: string }>(null);
  // Use your own AI, with the text as it was when the window opened.
  const [ownAi, setOwnAi] = useState<PMNode | null>(null);
  const [citationRequest, setCitationRequest] = useState(0);
  const [pageSetupRequest, setPageSetupRequest] = useState(0);
  const [wcOpen, setWcOpen] = useState(false);
  const [personAt, setPersonAt] = useState<{ p: { name: string; color: string; uid?: string }; r: DOMRect } | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [charsOpen, setCharsOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [personAnchor, setPersonAnchor] = useState<{ left: number; top: number; bottom?: number } | undefined>();
  const personTrigger = useRef<number | null>(null);
  const [copyToast, setCopyToast] = useState('');
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const citeStyle = useCiteStyle();
  const profileTeacher = useAuth().profile?.role === 'teacher';
  const [side, setSide] = useState<'none' | 'notes' | 'people'>('none');
  const [here, setHere] = useState<{ name: string; color: string; uid?: string }[]>([]), people = useMemo(() => here.map((p) => ({ ...p, color: colours[p.uid ?? ''] ?? p.color })), [here, colours]);
  const [everyThread, setThreads] = useState<Record<string, Thread>>({}), deleted = useDeleted();
  // Without the ones this person has just deleted.
  const mayRead = seesComments(docKey, modes, teacher), threads = useMemo(() => (mayRead ? shownThreads(everyThread, deleted) : {}), [mayRead, everyThread, deleted]);
  const threadsIn = useRef(false); // the comments have been read
  const [draft, setDraft] = useState<{ /** a new one each time */ n: number; quote: string; /** where the words are, should the comment be sent from another tab */ tab?: string; spot?: Spot | null; from: number; to: number; about?: 'picture' | 'table' } | null>(null);
  const [pageEl, setPageEl] = useState<HTMLDivElement | null>(null);
  const [draftText, setDraftText] = useState('');
  const [pointed, setPointed] = useState<string | null>(null), writingNow = useWriting(session.provider.awareness);
  const [activeComment, setActiveComment] = useState<string | null>(null);
  const [, tick] = useState(0);
  const gate = useToolGate();
  const [picFor, setPicFor] = useState<Editor | null>(null);
  const [layout, writeLayout, ownFont] = useLayout(session.doc);
  // The page and how it looks are for whoever is editing; a suggestion is a change of words (suggest.ts).
  const [leftOut, setLeftOut] = useState(0);
  const notWords = useRef(() => {});
  notWords.current = () => setLeftOut((n) => n + 1);
  useEffect(() => { if (!leftOut) return; const t = window.setTimeout(() => setLeftOut(0), 7000); return () => window.clearTimeout(t); }, [leftOut]);
  const setLayout = (p: Partial<Layout>) => { if (eff === 'edit') writeLayout(p); else notWords.current(); };
  // Document tabs: the open tab is remembered in the address (?tab=), so a link opens it.
  const tabs = useDocTabs(session.doc);
  const [tabWanted, setTabWanted] = useState(() => { try { return new URLSearchParams(location.search).get('tab') || 'default'; } catch { return 'default'; } });
  const tabId = tabs.some((t) => t.id === tabWanted) ? tabWanted : tabs[0].id;
  // Each tab opens where it was left, with its own Undo (tabPlaces.ts); one opened for the first time, at its top.
  const tabHeld = useRef<{ doc: Y.Doc; at: Map<string, TabPlace> }>({ doc: session.doc, at: new Map() });
  if (tabHeld.current.doc !== session.doc) tabHeld.current = { doc: session.doc, at: new Map() };
  // write: the cursor goes into its text. Not when a heading, a comment or a version asked for the tab: that is where it goes on to.
  const tabNext = useRef<{ id: string; write: boolean } | null>(null);
  const openTab = (id: string, write = false) => {
    const e = edRef.current;
    if (id !== tabId && e && !e.isDestroyed) tabHeld.current.at.set(tabId, placeOf(e, page ? document.querySelector<HTMLElement>('.cd-host') : null));
    tabNext.current = { id, write };
    if (id === tabId && write && e && !e.isDestroyed && e.isEditable && !phone) e.view.focus();
    setTabWanted(id);
    if (page) try { const u = new URL(location.href); if (id === 'default') u.searchParams.delete('tab'); else u.searchParams.set('tab', id); window.history.replaceState(window.history.state, '', u); } catch { /* address is a convenience */ }
  };
  // A new tab: its name is ready to type over, and Enter goes on to its text.
  const [nameTab, setNameTab] = useState('');
  const newTab = () => { const id = addTab(session.doc, undefined, tabId), list = !!page && !narrow; openTab(id, !list); if (list) { setNavCollapsed(false); setNameTab(id); } else setNavOver(false); };
  const lastTab = useRef(tabId);
  useLayoutEffect(() => {
    if (lastTab.current === tabId) return;
    lastTab.current = tabId;
    const host = page ? document.querySelector<HTMLElement>('.cd-host') : null;
    if (host) scrollerOf(host).scrollTop = 0;
  }, [tabId, page]);
  // A new document starts from your saved page setup (Page setup > Set as default) and at 10.5 pt. An older one, or
  // a copy of one, has no size on its file or already has words, and stays as it is (firstLayout).
  const beNew = useRef(() => {});
  beNew.current = () => {
    if (suggests || (eff !== 'edit' && eff !== 'suggest')) return;
    const m = session.doc.getMap('layout'), empty = !m.size && !session.doc.getXmlFragment('default').length;
    const first = firstLayout(textSize, empty, page ? savedPageDefault() : null);
    if (first) writeLayout(first);
  };
  useEffect(() => { if (synced) beNew.current(); }, [synced, eff]);
  const [showRuler, setShowRulerState] = useState(() => { try { return localStorage.getItem('cd.ruler') !== '0'; } catch { return true; } });
  const setShowRuler = (v: boolean) => { setShowRulerState(v); try { localStorage.setItem('cd.ruler', v ? '1' : '0'); } catch { /* fine */ } };
  const [navCollapsed, setNavCollapsedState] = useState(() => { try { return localStorage.getItem('cd.navCollapsed') === '1' || window.innerWidth <= 1100; } catch { return false; } });
  const setNavCollapsed = (v: boolean) => { setNavCollapsedState(v); if (!tight) try { localStorage.setItem('cd.navCollapsed', v ? '1' : ''); } catch { /* fine */ } };
  // On a phone the words fill the screen and flow, whatever the page setup, which printing and downloads keep.
  const narrow = useMedia(NARROW), tight = useMedia('(max-width: 1100px)'); // as in the lesson editor: no room for a pane beside the page
  // The tabs and outline lie over the text there, so they start folded; a wider window shows them as this person left them.
  useEffect(() => { try { setNavCollapsedState(tight || localStorage.getItem('cd.navCollapsed') === '1'); } catch { setNavCollapsedState(tight); } }, [tight]);
  // The pane at the right: its width is the lesson editor's, and whether it is open is remembered for this person here.
  const panels = usePanels(`cd.pane.${me.uid}`), panes = usePaneWidths(PANE_WIDTHS), elTab = useElementTab();
  // Where the comments lie over the page, they and the settings at the right take turns (SidePanel.tsx).
  useOnePanel(!!page && narrow && side !== 'none', () => setSide('none'));
  const paged = !!page && layout.paged && !phone, viewing0 = eff === 'view';
  // On narrow screens the tabs and outline are a panel over the page, opened from the bar and closed after a choice.
  const [navOver, setNavOver] = useState(false);
  useBackCloses(phone && navOver, () => setNavOver(false));
  useEffect(() => {
    if (!navOver) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setNavOver(false); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [navOver]);
  useEffect(() => {
    const f = (e: Event) => setPicFor((e as CustomEvent<Editor>).detail);
    window.addEventListener(PIC_EVENT, f);
    return () => window.removeEventListener(PIC_EVENT, f);
  }, []);

  const corrections = useCorrections(me.uid, !!profileTeacher), [correctionsOpen, setCorrectionsOpen] = useState(false), [aloud, setAloud] = useState<string[] | null>(null), [dictating, setDictating] = useState(false);
  // What the comments’ lights need to know (commentPlaces.ts).
  const places = useRef<{ tab: string; threads: Record<string, Thread & { spot?: Spot }> | null }>({ tab: tabId, threads: null });
  places.current = { tab: tabId, threads: threadsIn.current ? threads : null };
  const barRef = useRef<Editor | null>(null);
  // Predictive typing, for a teacher who is editing: never while suggesting, and never for learners.
  const predictRef = useRef<() => Writer | null>(() => null);
  predictRef.current = () => (profileTeacher && eff === 'edit' && !reading && !suggests ? { uid: me.uid, ctx: { kind: 'doc' }, about: { names: Object.values(everyone).map((x) => x.name) } } : null);
  const editor = useEditor(
    {
      extensions: [
        ...DOC_NODES,
        ChosenAgain,
        AutoCorrect.configure({ suggesting: () => (live.current.mode === 'suggest' ? live.current.author.by : null) }),
        Predict.configure({ writer: () => predictRef.current() }),
        SuggestIns,
        SuggestDel,
        CommentMark,
        Suggestions.configure({ get: () => live.current, denied: () => notWords.current() }),
        CommentPlaces.configure({ get: () => places.current }),
        Placeholder.configure({ placeholder: ({ node }) => (node.childCount ? '' /* a picture on its own has no words, but the line isn’t empty */ : node.type.name === 'heading' ? 'Heading' : byTouch() ? 'Tap + to add a heading, table or picture' : 'Type / to add a heading, table, picture, IPA and more'), showOnlyCurrent: true }),
        Collaboration.configure({ document: session.doc, field: fieldOf(tabId) }),
        KeepRedo,
        CaretKept.configure({ awareness: session.provider.awareness }),
        Cursors.configure({ provider: session.provider, user: { name: author.name, color: author.color, uid: me.uid, build: BUILD } }),
        WhoWrote,
        NewerGuard,
        ListRoom.configure({ on: () => live.current.mode === 'edit' }),
        ShowMarks,
        FontStyle,
        PageBreak, DocumentSection, DocumentIndent, DocTab,
      ],
      editable: eff !== 'view' && !reading,
      editorProps: {
        // The bar covers the top of the page, so the line being written stops below it, and a little above the bottom edge.
        scrollMargin: underBar(barRef, 24), scrollThreshold: underBar(barRef, 8),
        attributes: { class: 'cd-text', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document text' },
        // Word and Outlook: real lists and paragraphs, without Office markup or empty lines.
        transformPastedHTML: cleanPastedHTML,
        handleTextInput: (view, from, _to, text) => {
          if (text !== '@' || !edRef.current?.isEditable || edRef.current.isActive('codeBlock')) return false;
          const previous = from > 1 ? view.state.doc.textBetween(from - 1, from) : '';
          if (previous && !/\s/.test(previous)) return false;
          personTrigger.current = from;
          const at = view.coordsAtPos(from); setPersonAnchor({ left: at.left, top: at.top, bottom: at.bottom }); setPersonOpen(true);
          return false;
        },
        handlePaste: (_v, e) => {
          const plain = e.clipboardData?.getData('text/plain') ?? '';
          const { teacher: mine, eff: now, space } = pasteRef.current, ed = edRef.current;
          if (mine && ed && ['edit', 'suggest'].includes(now)) {
            const how = { space, shared: true, step: () => undoOf(ed)?.stopCapturing() };
            if (isOldScript(plain)) {
              e.preventDefault();
              void pasteAnswer(ed, plain, { ...how, types: SUITE_TYPES }).catch((error) => void tell(`We couldn’t paste that here. ${saidOr(error, 'Try again.')}`));
              return true;
            }
            // Text with elements in curly brackets, from an AI chat or from “Copy as text”.
            if (pastePlain(ed, plain, e.clipboardData?.getData('text/html') ?? '', how)) { e.preventDefault(); return true; }
          }
          // Cells copied from a spreadsheet come with a picture of themselves: the table is what was meant.
          if (/<table[\s>]/i.test(e.clipboardData?.getData('text/html') ?? '')) return false;
          const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
          if (!files.length || !edRef.current) return false;
          void addPictures(edRef.current, files);
          return true;
        },
        handleDrop: (v, e) => {
          const files = Array.from((e as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
          if (!files.length || !edRef.current) return false;
          e.preventDefault();
          const at = v.posAtCoords({ left: (e as DragEvent).clientX, top: (e as DragEvent).clientY })?.pos;
          void addPictures(edRef.current, files, at);
          return true;
        },
      },
      shouldRerenderOnTransaction: false,
    },
    [session, tabId],
  );
  useLook(editor);
  useSmoothTyping(editor);
  useEffect(() => {
    if (!editor || !synced || !mediaSpace?.startsWith('doc:') || eff !== 'edit') return;
    const docId = mediaSpace.slice(4);
    let timer = 0;
    let last: string | null = null;
    const saveWords = () => {
      if (session.provider.saveStatus !== 'saved') return;
      // Every tab's words, for search everywhere (src/search).
      const words = (n: JSONContent): string => (n.text ?? '') + (n.content ?? []).map(words).join('') + (['paragraph', 'heading', 'listItem', 'tableRow', 'tableCell'].includes(n.type ?? '') ? '\n' : '');
      const text = words(allTabsJSON(session.doc, (f) => yXmlFragmentToProsemirrorJSON(f)) as JSONContent).replace(/\n{3,}/g, '\n\n').slice(0, 200_000);
      if (text === last) return;
      last = text;
      void setDoc(fsDoc(db, 'sharedDocs', docId, 'index', 'text'), { text, at: Date.now() }).catch(() => {});
      void updateDoc(fsDoc(db, 'sharedDocs', docId), { searchAt: Date.now() }).catch(() => { last = null; });
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(saveWords, 1800); };
    editor.on('update', schedule);
    const stop = session.provider.watchSave(status => { if (status === 'saved') schedule(); });
    schedule();
    return () => { window.clearTimeout(timer); editor.off('update', schedule); stop(); };
  }, [editor, synced, mediaSpace, eff, session.provider]);
  const formAnchor=useRef('');
  useEffect(()=>{if(!editor||!synced)return;let frame=0;const go=()=>{const hash=location.hash;if(!/^#studio-form-[\w-]+$/.test(hash)||formAnchor.current===hash)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const target=document.getElementById(hash.slice(1));if(target){target.scrollIntoView({block:'start'});formAnchor.current=hash;}});};const changed=()=>{formAnchor.current='';go();};editor.on('update',go);window.addEventListener('hashchange',changed);go();return()=>{cancelAnimationFrame(frame);editor.off('update',go);window.removeEventListener('hashchange',changed);};},[editor,synced,docKey]);
  // A link to a bookmark (#bm-<id>) opens the document there, once the text is in.
  useEffect(() => {
    if (!synced || !editor || !/^#bm-[\w-]+$/.test(location.hash)) return;
    const id = location.hash.slice(4);
    window.setTimeout(() => document.getElementById('bm-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
  }, [synced, editor]);
  // An empty document is ready to write in: the cursor is in it.
  useEffect(() => {
    if (!editor || !synced || quiet || !page || phone || eff !== 'edit' || !editor.isEmpty || document.activeElement !== document.body) return;
    editor.commands.focus('start', { scrollIntoView: false });
  }, [editor, synced]); // eslint-disable-line react-hooks/exhaustive-deps
  const edRef = useRef(editor);
  // The selection, or the open tab, as text an AI chat can read and that pastes back (lib/plain).
  const plainText = () => {
    const nodes = editor!.state.selection.empty ? editor!.getJSON().content ?? [] : editor!.state.selection.content().content.toJSON() as JSONContent[];
    return asText(nodes.map(withoutSuggestions), mediaSpace || classId);
  };
  const copyAsText = () => { if (editor) void navigator.clipboard.writeText(plainText()).then(() => setCopyToast('Copied as text.'), () => void tell('We couldn’t copy the text. Allow clipboard access for this site and try again.')); };
  useEffect(() => {
    if (!editor) return;
    const copy = () => { if (teacher && editor.isFocused) copyAsText(); };
    window.addEventListener('ll:copy-as-text', copy);
    return () => window.removeEventListener('ll:copy-as-text', copy);
  }, [editor, teacher, eff]);
  edRef.current = barRef.current = editor;
  // Something copied with “Copy to paste later”, or a link to it (things/paste.ts).
  usePasteThings(editor, () => { const { teacher: mine, eff: now, space } = pasteRef.current; return mine && space && ['edit', 'suggest'].includes(now) ? { host: 'document', space, uid: me.uid, topOnly: (k) => TOP_ONLY.includes(k), step: () => undoOf(editor!)?.stopCapturing() } : null; });
  // Its new editor is on the page: the cursor, Undo and the place on the page as they were in this tab.
  useEffect(() => {
    const next = tabNext.current;
    if (!editor || editor.isDestroyed || !next || next.id !== tabId || !writesIn(editor, session.doc.getXmlFragment(fieldOf(tabId)))) return; // not the last tab's editor, which is there a moment longer
    tabNext.current = null;
    const was = tabHeld.current.at.get(tabId), host = page ? document.querySelector<HTMLElement>('.cd-host') : null;
    if (was) takeUpAgain(editor, was);
    // Typing goes on in the text, unless something else has been opened to type in since (a tab being renamed).
    const write = () => { if (!editor.isDestroyed && editor.isEditable && !editor.view.hasFocus() && !document.activeElement?.closest('input, textarea, [contenteditable="true"], [role="dialog"]')) editor.view.focus(); };
    if (next.write && !phone) { write(); requestAnimationFrame(write); window.setTimeout(write, 60); } // its page is still being put together, which can take the cursor out again
    if (!was?.top || !host || !next.write) return;
    // Pages and pictures take their places over the next moments; a scroll of your own ends it.
    const scroller = scrollerOf(host), put = () => { scroller.scrollTop = was.top; };
    put();
    const until = window.setTimeout(() => stop(), 1200), stop = () => { window.clearTimeout(until); window.removeEventListener(PAGED, put); ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((n) => window.removeEventListener(n, stop, true)); };
    window.addEventListener(PAGED, put);
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((n) => window.addEventListener(n, stop, true));
    return stop;
  }, [editor, tabId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Somebody who can only suggest: what their page sends is only ever that (onlySuggestions.ts).
  useEffect(() => {
    if (!editor || !suggests) return;
    const undo = undoOf(editor) as unknown as Y.UndoManager | undefined;
    if (undo) guardUndo(undo, session.doc, me.uid, () => true);
    session.provider.mend = (base) => rebaseSuggestions(base, session.doc, editor.schema, live.current.author);
    return () => { session.provider.mend = null; };
  }, [editor, suggests, session, me.uid]);
  useEffect(() => editor?.setEditable(eff !== 'view' && !reading), [editor, eff, reading]);
  useEffect(() => undoLayout(editor, session.doc), [editor, session.doc]);
  useEffect(() => { if (editor && !editor.isDestroyed) setHeadNumbers(editor, layout.headNumbers ?? null); }, [editor, layout.headNumbers]);
  useEffect(() => { if (editor && !editor.isDestroyed) setBoxStyles(editor, layout.styles); }, [editor, layout.styles]);
  // The tab stops set on the ruler, for Tab and for the tabs in the text.
  const tabKey = (layout.tabs ?? []).join(',');
  useEffect(() => {
    const st = (editor?.storage as { documentIndent?: { tabs: number[] } } | undefined)?.documentIndent;
    if (!st) return;
    st.tabs = layout.tabs ?? [];
    window.dispatchEvent(new Event('doc-tabs-changed'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, tabKey]);
  // The "/" menu: the lesson editor's elements, without learner tasks.
  const docCmds = useMemo(() => [...docCommands(), { key: 'toc', label: 'Table of contents', hint: 'A list of the headings, with links', group: 'Writing' as const, run: addContents }, ...BUILDING_BLOCKS.map((b) => ({ key: 'block-' + b.key, label: b.label, hint: b.about, group: 'Training' as const, run: (e: Editor) => insertBlock(e, b.key) }))].filter((c) => profileTeacher || !c.key.startsWith('block-')).filter((c) => (profileTeacher || (!c.key.startsWith('tt-')&&!c.key.startsWith('studio-'))) && (gate('pron') !== 'hide' || !PRON_KEYS.includes(c.key)) && (profileTeacher || c.key !== 'cite')), [profileTeacher, gate]);
  const written = !!editor;
  useEffect(() => (written ? fetchNextPage(fetchDocumentWindows) : undefined), [written]);
  const slash = useSlash(editor, docCmds, false, true, () => true, (query) => setGallery({ query }), 'document');
  // ⌘K: a link on the selected words; Alt+↑/↓ moves a paragraph, as in lessons.
  useEditorKeys(editor, () => {
    if (!editor || (editor.state.selection.empty && !editor.isActive('link'))) return false;
    setLinkOpen(true);
    return true;
  });

  // The words can be here before the rest has come (the copy this device keeps): the cover goes in the same frame as they come.
  useLayoutEffect(() => {
    if (!editor || !page) return;
    const text = session.doc.getXmlFragment('default'), look = () => { if (text.length) waitCover.drawn(); };
    text.observe(look); look();
    return () => { try { text.unobserve(look); } catch { /* let go already */ } };
  }, [editor, page, session]);
  useDrawn(!!page && synced);

  // Sync, the starting text, and who is here.
  useEffect(() => {
    if (!editor) return;
    session.provider.whenSynced(async () => {
      setSynced(true);
      beNew.current();
      if (suggests) {
        const text = session.doc.getXmlFragment('default'), here = () => { if (text.length) { setWaiting(false); text.unobserve(here); } };
        if (text.length) return;
        if (template) setWaiting(true);
        await startDocument(docKey, mediaSpace?.startsWith('doc:') ? '' : classId);
        if (text.length || !template) return setWaiting(false);
        text.observe(here);
        return here();
      }
      if (!template || tabId !== 'default') return;
      const word = typeof template === 'string' ? unpackStart(template) : null;
      const forget = () => { if (word?.start && live.current.mode === 'edit' && mediaSpace?.startsWith('doc:')) forgetStart(session.provider, mediaSpace.slice(4)); };
      if (session.doc.getXmlFragment('default').length > 0) return forget();
      if (!(await claimStart(docKey))) return;
      // From a Word file: its page, headers and comments come with its text (word/start.ts).
      editor
        .chain()
        .command(({ tr }) => (tr.setMeta('collab-ok', true), true))
        .setContent(word?.html ?? template, false, word?.start ? { preserveWhitespace: 'full' } : undefined)
        .run();
      // Undo goes back to the document as it was opened, never to the empty page before it.
      (undoOf(editor) as unknown as Y.UndoManager | undefined)?.clear();
      if (word?.start) { await applyStart(session.doc, docKey, word.start, me.uid); forget(); }
    });
    const aw = session.provider.awareness;
    const f = () => {
      const all = [...aw.getStates().values()].map((s) => (s as { user?: { name: string; color: string; uid?: string } }).user).filter((u): u is { name: string; color: string; uid?: string } => !!u?.name);
      // One circle a person, however many tabs they have open.
      setHere(all.filter((u, i) => all.findIndex((v) => (v.uid ?? v.name) === (u.uid ?? u.name)) === i));
    };
    aw.on('change', f);
    f();
    return () => aw.off('change', f);
  }, [editor, session, docKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Somebody who can only view has no comments: they aren’t asked for, and the marks of them stay out (commentReaders.ts).
  useEffect(() => {
    if (!mayRead) { threadsIn.current = true; setThreads({}); setSide('none'); setActiveComment(null); return; }
    return listen(docKey, 'c', (v) => { threadsIn.current = true; setThreads((v as Record<string, Thread>) ?? {}); });
  }, [docKey, mayRead]);
  useEffect(() => { (editor as unknown as { emit: (e: string) => void } | null)?.emit('commentThreads'); }, [editor, threads]);
  // A name pressed in Who wrote what: that person’s words are marked while the list is open, and stay right as people write.
  const [wrote, setWrote] = useState<string | null>(null), wroteNow = side === 'people' ? wrote : null;
  useEffect(() => {
    if (!editor || !session || wroteNow === null) return;
    let soon = 0;
    const mark = () => markWords(editor, session.pud, wroteNow, colours[wroteNow]), later = () => { window.clearTimeout(soon); soon = window.setTimeout(mark, 400); };
    const at = mark();
    if (at !== null) { const el = editor.view.domAtPos(at + 1).node; (el instanceof Element ? el : el.parentElement)?.scrollIntoView({ block: 'nearest' }); }
    editor.on('update', later);
    return () => { window.clearTimeout(soon); editor.off('update', later); if (!editor.isDestroyed) markWords(editor, session.pud, null); };
  }, [editor, session, wroteNow, colours[wroteNow ?? '']]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => listen(docKey, 'who', (v) => setWho((v as Record<string, { name: string; color: string }>) ?? {})), [docKey]);
  const mine = who?.[me.uid], noted = mine?.name === author.name && mine.color === author.color, told = useRef(''); // once: a refused one isn’t sent again
  useEffect(() => {
    if (!editor || !who) return;
    editor.commands.updateUser({ name: author.name, color: author.color, uid: me.uid, build: BUILD });
    const now = [docKey, author.name, author.color].join();
    if (noted || told.current === now) return;
    told.current = now;
    set(collabRef(docKey, `who/${me.uid}`), { name: author.name, color: author.color }).catch(() => {});
  }, [editor, !who, noted, author.color, author.name, docKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!wcOpen) return;
    const f = () => tick((n) => n + 1);
    // A click anywhere else closes it.
    const away = (e: MouseEvent) => !(e.target as HTMLElement).closest?.('.cd-wc-wrap, .pho-over') && setWcOpen(false);
    document.addEventListener('selectionchange', f);
    document.addEventListener('mousedown', away);
    return () => (document.removeEventListener('selectionchange', f), document.removeEventListener('mousedown', away));
  }, [wcOpen]);
  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [big]);

  // Headers and footers, written on the page itself (RunningHeads.tsx). While one is open the toolbar and menus work on it.
  const hf = useRunningHeads({
    session, layout, setLayout, body: editor, canEdit: !!page && eff === 'edit' && !locked, title, author: author0 ?? '', me, color: author.color, space: mediaSpace || classId, paged, phone,
    denied: !page || viewing0 || locked ? '' : allowed.includes('edit') ? 'To write in headers and footers, switch to Editing. You can’t suggest changes or add comments there.' : 'Only people who can edit this document can change its header and footer.',
  });
  const fullLayout = useMemo(() => ({ ...layout, running: hf.running }), [layout, hf.running]);
  const documentTools = useDocumentTools(editor, eff === 'edit' || eff === 'suggest', eff === 'edit', !!page && eff !== 'view', layout.font);
  const history = useDocumentHistory(editor, docKey, me.uid, author.name, fullLayout, hf.restore, !!page, eff === 'edit', synced, session.doc, tabId, tabs, openTab, () => people.some((x) => (x.uid ?? '') !== me.uid));
  useChangedAt(session, mediaSpace?.startsWith('doc:') && eff !== 'view' && eff !== 'comment' ? mediaSpace.slice(4) : '');
  // A tab goes at once, with Undo, and what it said is kept in the version history. Only when that can't be done does it ask first.
  const deleteTab = async (t: OneTab) => {
    const i = tabs.findIndex((x) => x.id === t.id), beside = tabs[i === 0 ? 1 : i - 1];
    if (i < 0 || !beside) return;
    const words = JSON.stringify(yXmlFragmentToProsemirrorJSON(session.doc.getXmlFragment(fieldOf(t.id)))).replace(/"(type|attrs)":/g, '').length > 60;
    if (words && !history.canKeep(t.id) && !(await ask(`Delete the tab “${t.title}”? The text inside will be deleted too, and it’s too long to keep in the version history.`, { ok: 'Delete tab', danger: true }))) return;
    if (words) void history.keep(`Before “${t.title}” was deleted`, t.id).catch(() => {});
    if (t.id === tabId) openTab(beside.id, true);
    tabHeld.current.at.delete(t.id);
    const back = removeTab(session.doc, t.id);
    showUndo(`Deleted the tab “${t.title}”.`, () => { if (!back()) throw new Error('We couldn’t restore the tab'); openTab(t.id, true); });
  };
  const [longSeen, setLongSeen] = useState(false);
  // Tools → Check accessibility: everyone can look; only editors can fix, checked when they do.
  const canEditNow = useRef(false);
  canEditNow.current = eff === 'edit' && !locked;
  const synonyms = useThesaurus(editor, () => (live.current.mode === 'edit' || live.current.mode === 'suggest') && !!editor?.isEditable);
  const canMerge = profileTeacher && !!teacher && !!page;
  const merge = useMailMerge(canMerge, { editor, doc: session.doc, fileId: (mediaSpace ?? '').startsWith('doc:') ? mediaSpace!.slice(4) : '', title, me: { uid: me.uid, name: author.name }, tabs: tabs.length > 1, canWrite: eff === 'edit' && !locked && !!editor?.isEditable, onPdf: (content, name) => makePdf({ ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, style: citeStyle, layout: fullLayout }, '', content, name) });
  const a11y = useAccessibilityCheck(editor, () => canEditNow.current && !!editor?.isEditable, { colour: layout.pageColour, pt: layout.pt });
  // View → Line focus: reading the text a few lines at a time, on this screen only.
  const focusRoot = useCallback(() => (eff === 'view' ? viewEl : (editor?.view.dom as HTMLElement | undefined) ?? null), [eff, viewEl, editor]);
  const canWriteNow = useRef(false);
  canWriteNow.current = eff !== 'view';
  const lineFocus = useLineFocus(editor, focusRoot, () => canWriteNow.current);
  // Format → Paragraph.
  const [paragraphOpen, setParagraphOpen] = useState<false | 'indents' | 'breaks'>(false);
  // Comments: clicking highlighted words opens their thread.
  const commentNow = useRef<() => void>(() => {});
  // The words stay marked while the comment about them is being written.
  useEffect(() => (draft && editor ? holdSelection(editor, COMMENT_HOLD) : undefined), [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom as HTMLElement;
    const click = (e: MouseEvent) => {
      const m = (e.target as HTMLElement).closest?.('[data-comment]');
      if (m) window.setTimeout(() => { if (window.getSelection()?.isCollapsed !== false) setActiveComment(m.getAttribute('data-comment')); }); // words still chosen from before are let go of just after the press
    };
    dom.addEventListener('click', click);
    return () => dom.removeEventListener('click', click);
  }, [editor]);
  // “Print…” in the right-click menu is the File menu's own Print.
  const printAll = useRef(() => {});
  useShortcutPlace(page ? ['collab', 'writing'] : null);
  usePagePrint(teacher || canDownload ? () => printAll.current() : null, page);
  // A link to a comment in another tab opens that tab.
  const askedFor = useRef(page ? askedComment() : null);
  useEffect(() => {
    const id = askedFor.current; if (!id || !editor || !synced || !threads[id]) return;
    askedFor.current = null;
    const tab = tabOfComment(session.doc, id, threads[id].spot);
    if (tab && tab !== tabId) openTab(tab);
  }, [editor, synced, threads]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!editor || !synced || started.current) return; started.current = true; if (page && phone && writes && editor.isEmpty) setPen(true); }, [editor, synced, writes]); // eslint-disable-line react-hooks/exhaustive-deps
  // A press on words with a pronunciation mark or a grammar label opens the tool they came from.
  useEffect(() => {
    if (!handheld || !editor) return;
    const dom = editor.view.dom, show = (e: Event) => { const m = (e as CustomEvent<string>).detail; if (m === 'glabel') setToolOpen('Grammar'); else if (['sstress', 'inton', 'speechSound'].includes(m)) setToolOpen('Pronunciation'); };
    dom.addEventListener(OPEN_MARK, show);
    return () => dom.removeEventListener(OPEN_MARK, show);
  }, [handheld, editor]);
  if (!editor) return <div className="cd cd-wait" />;
  // Viewing: the document as learners see it when it is presented, without suggestions still open.
  // An earlier version, chosen in Version history, stands on the page in place of the document until it is put away.
  const past = page ? history.shown : null;
  const viewing = eff === 'view' || !!past, styleScope = docKey.replace(/[^\w-]/g, '');
  const viewDoc = past ? splitKey(mayRead ? past.content : withoutCommentMarks(past.content)).content : viewing ? splitKey(withoutSuggestions(editor.getJSON())).content : null;
  const heads = headingsOf(editor.state.doc, layout.headNumbers);
  // Paragraph styles: the paragraph you are in becomes the look of every paragraph of its kind.
  // What is set for the whole document is one step to undo, as a change to its text is.
  const stepLayout = (p: Partial<Layout>) => { if (eff === 'edit') setLayoutStep(editor, session.doc, p); else notWords.current(); };
  const [refOpen, setRefOpen] = useState(false);
  const docLook = { headNumbers: layout.headNumbers ?? null, styles: layout.styles };
  const styles = styleActions(hf.editor ?? editor, session.doc, layout);
  const goBookmark = (id: string) => {
    const b = bookmarksOf(editor.state.doc).find((x) => x.id === id);
    if (!b) return;
    editor.chain().setTextSelection(b.pos).run();
    (editor.view.nodeDOM(b.pos) as HTMLElement | null)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const wholeDoc = () => allTabsJSON(session.doc, (f) => yXmlFragmentToProsemirrorJSON(f)) as JSONContent;
  // This tab on its own, called after the document and the tab’s name when it has one.
  const tabTitle = tabs.find((t) => t.id === tabId)?.title ?? '', tabName = !tabTitle || unnamedTab(tabTitle) ? title : `${title} – ${tabTitle}`;
  const print = (json: JSONContent, name = title) => {
    const w = printWindow();
    if (w) import('./export').then((m) => m.printDoc(json, name, exportForRole({ ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, style: citeStyle, layout: fullLayout }, !!teacher), editor.view.dom, w), () => notPrinted(w));
  };
  printAll.current = () => print(wholeDoc());
  const goHeading = (h: Heading, i: number) => {
    if (viewing) {
      const same = heads.slice(0, i).filter((x) => x.text === h.text).length;
      const el = [...(viewEl?.querySelectorAll('h1, h2, h3, h4, h5, h6') ?? [])].filter((x) => x.textContent?.replace(x.querySelector(':scope > .num')?.textContent ?? '', '').trim() === h.text)[same];
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const dom = editor.view.nodeDOM(h.pos) as HTMLElement | null;
    editor.chain().setTextSelection(h.pos + 1).run();
    dom?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const sugg = mayRead ? listSuggestions(editor.state.doc) : []; // the page of somebody who can only view is a clean copy
  const nSugg = changesOf(sugg).length; // a change of words is one
  const spots = placesOf(editor, tabId, threads);
  const open = Object.entries(threads).filter(([, t]) => !t.resolved);
  const canResolve = !!teacher || (allowed.includes('edit') && !locked);
  const canComment = eff !== 'view';
  const notes = docNotes({ threads, spots, sugg, me: me.uid, canComment, tabOf: (id) => tabs.find((t) => t.id === tabOfComment(session.doc, id, threads[id]?.spot) && t.id !== tabId)?.title ?? null });
  const everyone = mergePeople(known ?? [], Object.entries(who ?? {}).map(([id, w]) => ({ id, name: w.name })), people.filter((x) => x.uid).map((x) => ({ id: x.uid!, name: x.name })));
  const acceptChange = !past && writes && canResolve ? (id: string, yes: boolean) => { const c = changesOf(listSuggestions(editor.state.doc)).find((x) => x.id === id); setActiveComment(null); if (c) [...c.parts].reverse().forEach((x) => editor.view.dispatch(resolveSuggestion(editor.state, x, yes))); } : undefined;
  const sel = editor.state.selection;
  const quote = sel.empty ? '' : editor.state.doc.textBetween(sel.from, sel.to, ' ').slice(0, 160);

  // The document as a PDF, opened in the viewer to save in My Files or download.
  const makePdf = async (o: ExportOpts, password = '', filled?: JSONContent, name = title) => {
    o = exportForRole(o, !!teacher);
    const make = async (at: (part?: number, says?: string) => void) => {
      const [{ htmlToPdf }, { docBodyHtml, needsLogo, prepareDocumentPrint }, { orgMark }] = await Promise.all([import('../lib/folderExport'), import('./export'), import('../lib/brand')]);
      const content = filled ?? (allTabsJSON(session.doc, (f) => yXmlFragmentToProsemirrorJSON(f)) as JSONContent);
      await prepareDocumentPrint(content, mediaSpace || classId);
      return htmlToPdf(docBodyHtml(content, name, o), needsLogo(o.layout) ? await orgMark() : null, o.layout, name, { author: author0, space: mediaSpace || classId, at: pageOf(at) });
    };
    // With a password the window it was typed in says how it goes.
    if (password) return savePdf(await (await import('./word/pdfLock')).lockPdf(await make(() => {}), password), name || 'Document');
    await pdfJob(name, make, (made) => (aliveRef.current && setPdfPrev(made), aliveRef.current));
  };
  // A Word file can keep comments and suggestions, for people who can comment here (word/DownloadWindow.tsx).
  const mayReview = allowed.some((m) => m !== 'view');
  const reviewOf = (json: JSONContent): Review | null => { const r = mayReview ? reviewIn(json, threads) : null; return r && (r.comments || r.suggestions) ? r : null; };
  const wordFile = async (json: JSONContent, name: string, keep: boolean, password = '', o: ExportOpts = { ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, layout: fullLayout }) => (await import('./export')).downloadDocx(json, name, exportForRole({ ...o, style: citeStyle, review: keep ? { threads } : undefined }, !!teacher, mayReview), password);
  const wordNow = (...a: Parameters<typeof wordFile>) => void download((a[1] || 'Document') + '.docx', () => wordFile(...a), 'We couldn’t make the file. Your document is still here.');
  const downloadWord = (json: JSONContent, name: string) => { const review = reviewOf(json); if (review) setFileFor({ doc: json, name, review }); else wordNow(json, name, false); };
  const startComment = () => {
    const whole = wholeChosen(editor);
    // With only the cursor in a word, the comment is about that word.
    if (!quote && !whole && editor.state.selection.empty) {
      const { $from } = editor.state.selection, t = $from.parent.textBetween(0, $from.parent.content.size, ' ', ' '), i = $from.parentOffset, a = t.slice(0, i).search(/[\p{L}\p{N}’'-]+$/u), z = /^[\p{L}\p{N}’'-]*/u.exec(t.slice(i))![0].length, from = a < 0 ? i : a;
      if (i + z > from) { editor.commands.setTextSelection({ from: $from.start() + from, to: $from.start() + i + z }); window.setTimeout(() => commentNow.current(), 0); }
      return;
    }
    if (!quote && !whole) return;
    const { from, to } = whole ?? editor.state.selection;
    setDraft({ n: Date.now(), quote: whole ? '' : quote, tab: tabId, spot: spotAt(editor, tabId, from, to), from, to, ...(whole ? { about: whole.about } : {}) });
    setActiveComment(null); // words written for a comment that was never sent stay in the box
  };
  commentNow.current = startComment;
  // A section starts at the cursor. Turned pages are seen only on pages, so a pageless document gets them, with Undo beside it.
  const pagesTurned = currentSectionOrientation(editor) ?? layout.orientation;
  const newSection = (turn?: 'landscape' | 'portrait') => {
    if (!insertDocumentSection(editor, turn ? 1 : layout.columns, turn ?? (pagesTurned === layout.orientation ? null : layout.orientation))) return void tell('A new section can’t start inside a list, a table or a box. Put the cursor in a line of ordinary text or a heading, then try again.');
    if (turn) hf.needPages('Pages are on now, so you can see which ones are landscape.');
  };
  // The press itself can let go of the words chosen: a comment is about those there were as the finger went down.
  const near = useRef<{ from: number; to: number } | null>(null);
  // The Add window's Go to rows in a document: what the Insert menu does, found by search.
  const docGoTo = (() => {
    const go = (f: () => void) => () => { setGallery(null); window.setTimeout(f, 0); };
    const tool = (label: string) => go(() => handheld ? setToolOpen(label as ToolName) : document.querySelector<HTMLButtonElement>(`.cd-bar button[aria-label="${label}"], .pb-g button[aria-label="${label}"]`)?.click());
    const rows: { id: string; run: () => void }[] = [
      { id: 'page-break', run: go(() => { insertPageBreak(editor); }) },
      { id: 'section-break', run: go(() => newSection()) },
      { id: 'footnote', run: go(() => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'footnote', attrs: { text: '' } }).run(); }) },
      { id: 'table-of-contents', run: go(() => addContents(editor)) },
      { id: 'link', run: go(() => { if (editor.state.selection.empty) void tell('Select the words you want to link first.'); else setLinkOpen(true); }) },
      { id: 'bookmark', run: go(() => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'bookmark', attrs: { id: newBookmarkId(), label: editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to).slice(0, 80) } }).run(); }) },
      { id: 'date', run: go(() => { editor.chain().focus().insertContent({ type: 'dateChip', attrs: { date: today() } }).run(); }) },
      { id: 'person', run: go(() => { personTrigger.current = null; const at = editor.view.coordsAtPos(editor.state.selection.from); setPersonAnchor({ left: at.left, top: at.top, bottom: at.bottom }); setPersonOpen(true); }) },
      { id: 'special-characters', run: go(() => setCharsOpen(true)) },
      { id: 'symbols-and-grammar-labels', run: tool('Grammar') },
      { id: 'emoji', run: tool('Emoji') },
    ];
    if (page && eff === 'edit' && !locked) rows.push({ id: 'header-and-footer', run: go(() => void hf.write('header')) }, { id: 'page-numbers', run: go(() => void hf.write('footer', true)) });
    if (eff === 'edit' && !locked) rows.push({ id: 'tab', run: go(() => { newTab(); }) });
    if (canComment) rows.push({ id: 'comment', run: go(() => { if (quote) startComment(); else void tell('Select some text first, then add your comment.'); }) });
    return rows;
  })();
  /** People named with @ hear of it: the ones added, when a comment is changed. */
  const tellNamed = (text: string, id: string, was = '') => { const old = namedIn(was, everyone, me.uid), now = namedIn(text, everyone, me.uid).filter((p) => !old.includes(p)); if (now.length) onNamed?.(now, text, id, tabId === 'default' ? undefined : tabId); };
  const postComment = (said = draftText) => {
    const text = said.trim();
    if (!text || !draft) return;
    const id = newId();
    const words = draft.tab === tabId ? heldRange(editor, COMMENT_HOLD) ?? editor.state.selection : null;
    // The comment remembers its own place too (commentPlaces.ts): somebody who can only comment or suggest can’t mark the text.
    // One about a whole picture or table has only its place.
    const canMark = !!teacher || modes.includes('edit'), spot = words && !draft.about && !(words.from === words.to) ? spotAt(editor, tabId, words.from, words.to) : draft.spot, was = draft;
    if (canMark && words && !draft.about) editor.chain().setTextSelection(words)
      .command(({ tr }) => (tr.setMeta('collab-ok', true), true))
      .setMark('comment', { id })
      .run();
    set(collabRef(docKey, `c/${id}`), { by: author.by, name: author.name, color: author.color, text, at: Date.now(), quote: draft.quote, ...(spot ? { spot } : {}), ...(draft.about ? { about: draft.about } : {}) }).catch((e) => {
      if (canMark) unmarkComment(session.doc, id);
      if (wasDenied(e)) return keepRefused(docKey, me.uid, text);
      setDraft(was); setDraftText(text);
      void tell('We couldn’t save your comment. Check your connection and try again. Your words are still here.');
    });
    tellNamed(text, id);
    setDraft(null);
    setDraftText('');
  };
  // A comment half written when they stop being able to, or when the page closes under them, isn't lost either.
  const half = useRef('');
  half.current = draft ? draftText : '';
  useEffect(() => { if (canComment || locked || waiting || !half.current.trim()) return; keepRefused(docKey, me.uid, half.current); setDraft(null); setDraftText(''); }, [canComment]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const here = location.pathname, text = half.current; if (page && text.trim()) window.setTimeout(() => { if (location.pathname === here && !document.querySelector('.cd-host')) keepRefused(docKey, me.uid, text); }, 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = (job: Promise<unknown>, text: string) => job.then(() => true, (e) => { if (wasDenied(e)) keepRefused(docKey, me.uid, text); else void tell('We couldn’t save your comment. Check your connection and try again. Your words are still here.'); return false; });
  const reply = (id: string, text: string) => kept(set(push(collabRef(docKey, `c/${id}/r`)), { by: author.by, name: author.name, color: author.color, text: text.trim(), at: Date.now() }), text).then((ok) => { if (ok) tellNamed(text, id); return ok; });
  const unmark = (id: string) => (teacher || modes.includes('edit') ? unmarkComment(session.doc, id) : () => {});
  // Not saved after all: it is back as it was, on its words.
  const notDone = (what: string) => void tell(`${what}. It’s still here. Check your connection and try again.`);
  const markAgain = (id: string, spot?: Spot | null) => {
    const e = edRef.current, at = spot && spot.tab === tabId && e && !e.isDestroyed && (teacher || modes.includes('edit')) ? [placeNow(e, relOf(spot.a)), placeNow(e, relOf(spot.b))] : [];
    if (e && at[0] != null && at[1] != null && at[1] > at[0]) e.view.dispatch(e.state.tr.addMark(at[0], at[1], e.schema.marks.comment.create({ id })).setMeta('collab-ok', true).setMeta('addToHistory', false));
  };
  const resolve = (id: string) => {
    // Where its words are, for a comment kept without it: Undo brings it back to them.
    const now = !threads[id]?.spot ? spots.find((x) => x.id === id) : undefined, spot = now && spotAt(editor, tabId, now.from, now.to);
    unmark(id);
    if (activeComment === id) setActiveComment(null);
    update(collabRef(docKey, `c/${id}`), { resolved: true, resolvedBy: author.by, resolvedAt: Date.now(), ...(spot ? { spot } : {}) }).catch(() => { markAgain(id, spot ?? threads[id]?.spot); dismissUndo(); notDone('We couldn’t mark the comment as done'); });
  };
  const reopen = (id: string) => update(collabRef(docKey, `c/${id}`), { resolved: false }).catch(() => notDone('We couldn’t open the comment again'));
  const editComment = (id: string, rid: string | null, text: string) => kept(update(collabRef(docKey, rid ? `c/${id}/r/${rid}` : `c/${id}`), { text, edited: Date.now() }), text).then((ok) => { if (ok) tellNamed(text, id, (rid ? threads[id]?.r?.[rid] : threads[id])?.text); return ok; });
  const reactTo = (id: string, rid: string | null, emoji: string | null) => void kept(set(collabRef(docKey, `${rid ? `c/${id}/r/${rid}` : `c/${id}`}/re/${me.uid}`), emoji), '');
  const deleteThis = (id: string, rid: string | null) => {
    const where = { kind: 'doc' as const, key: docKey };
    if (rid) return deleteComment(where, { id, reply: rid }, 'reply');
    const back = unmark(id);
    setActiveComment(null);
    deleteComment(where, { id }, 'comment', { back });
  };
  // A comment’s words can be in another tab: it opens, and the conversation with it once its text is there.
  const openComment = (id: string) => {
    setActiveComment(id);
    // The list covers the lower part of a narrow screen: it makes way for the words.
    if (narrow && page && !viewing) setSide('none');
    if (spots.some((s) => s.id === id) || threads[id]?.resolved) return;
    const tab = tabOfComment(session.doc, id, threads[id]?.spot);
    if (tab && tab !== tabId) openTab(tab);
  };
  const wordCountRow: DocumentMenuItem = { label: 'Word count', icon: 'wordCount', keys: ['how many words', 'characters', 'details', 'reading time'], run: () => setWcOpen(true) };
  const readRow: DocumentMenuItem = { label: aloud ? 'Stop reading aloud' : 'Read aloud', icon: 'readAloud', run: () => {
    if (aloud) return setAloud(null);
    // Reading on a phone there is no cursor: from the first line on the screen.
    if (reading && editor.state.selection.empty) { const seen = editor.view.posAtCoords({ left: 24, top: 96 }); if (seen) editor.commands.setTextSelection(seen.pos); }
    const parts = partsToRead(editor);
    if (!parts.length) return void tell('Select some text, or put the cursor where you want to start.');
    wakeVoice(); setAloud(parts);
  } };
  // While you only comment, Edit has what can be done without changing the text. While you only look there is no Edit:
  // the page is a clean copy, and the browser finds and copies its words.
  const watching: DocumentMenus = viewing ? [] : [{ label: 'Edit', items: [
    command('copy', () => void documentClipboard(editor, 'copy'), { disabled: editor.state.selection.empty }),
    command('selectAll', () => { editor.chain().focus().selectAll().run(); }),
    { ...command('find', documentTools.openFind), label: 'Find…' },
    ...(canComment ? ['sep' as const, { label: 'Comment', icon: 'comment', disabled: !quote, run: startComment }] : []),
  ] }];
  // A tool that is one of the shared commands: its name, icon and shortcut come from the one list.
  const T = (id: EditorCommandId, run: () => void, on?: boolean, disabled = false) => (
    <ToolButton label={commandName(id)} tip={commandTip(id)} on={on} disabled={disabled} onClick={run}><Glyph icon={EDITOR_COMMANDS[id].icon} /></ToolButton>
  );
  const writing = !past && writes && !reading;
  // Words selected in the text, or anywhere else on the page (the title, say).
  const fieldSel = (() => {
    const a = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.selectionStart != null && a.selectionEnd != null ? a.value.slice(a.selectionStart, a.selectionEnd).trim() : '';
  })();
  const pageSel = fieldSel || (window.getSelection()?.toString().trim() ?? '');
  const inEditor = !sel.empty && editor.view.hasFocus();
  const selWords = inEditor || (!sel.empty && !pageSel) ? wordCount((editor.state.doc.cut(sel.from, sel.to).toJSON() ?? { type: 'doc' }) as JSONContent) : pageSel ? pageSel.split(/\s+/).filter(Boolean).length : 0;
  const anySel = selWords > 0;
  // The one word count, from the toolbar and from the menus: a small card under the bar.
  const allStats = () => documentStats({ type: 'doc', content: tabFragments(session.doc).flatMap(({ fragment }) => (yXmlFragmentToProsemirrorJSON(fragment) as JSONContent).content ?? []) });
  const counted = wcOpen ? allStats() : null;
  const countCard = counted && (
    <span className="cd-wc" role="status">
      <b>Word count</b>
      <span className="cd-wc-row"><span>Document</span><b><WordsNow editor={editor} count={() => allStats().words} /></b></span>
      {tabs.length > 1 && <span className="cd-wc-row"><span>This tab</span><b><WordsNow editor={editor} /></b></span>}
      <span className="cd-wc-row"><span>Selected</span><b>{anySel ? selWords : '–'}</b></span>
      <span className="cd-wc-row small"><span>Characters</span><span>{counted.characters}</span></span>
      <span className="cd-wc-row small"><span>Without spaces</span><span>{counted.charactersNoSpaces}</span></span>
      <span className="cd-wc-row small"><span>Paragraphs</span><span>{counted.paragraphs}</span></span>
      <span className="hint">About {counted.readingMinutes} {counted.readingMinutes === 1 ? 'minute' : 'minutes'} to read. The word count doesn’t include the reference list.</span>
    </span>
  );
  const showSide = mayRead && (side !== 'none' || (!page && (sugg.length > 0 || open.length > 0)));
  // The pane at the right: how the text looks, the settings of what was clicked, and the comments, as tabs. The version
  // history and the accessibility check take it until they are closed.
  const docked = !!page && !tight, paneFront = docked ? history.panel || a11y.panel || synonyms.panel || merge.panel || null : null;
  // Settings are for somebody who can change them: while suggesting only words change, so the pane has just the comments.
  const settles = writing && eff === 'edit';
  const paneOpen = docked && (!!paneFront || side !== 'none' || (eff === 'edit' && panels.right));
  const paneWidth = Math.max(PANE_WIDTHS.right, panes.widths.right);
  const closeFront = () => { history.close(); a11y.close(); synonyms.close(); merge.close(); };
  const openPane = () => { closeFront(); if (!panels.right) panels.toggleRight(); };
  const showNotes = (what: 'notes' | 'people' = 'notes') => { if (docked) { closeFront(); if (!paneOpen) panels.move(); } frontElementTab(false); setSide(what); };
  const showText = () => { setSide('none'); if (docked && !panels.right) panels.toggleRight(); };
  // Format → Paragraph…: the settings are in the pane, so it comes to them; a window without the pane has a small window.
  const showParagraph = () => {
    if (eff !== 'edit') return notWords.current();
    if (handheld) return setAllText('Paragraph');
    if (!docked) return setParagraphOpen('indents');
    closeFront(); frontElementTab(false); showText();
    window.setTimeout(() => { const at = document.querySelector<HTMLElement>('.text-pane section[aria-label="Paragraph"]'); at?.scrollIntoView({ block: 'start' }); at?.querySelector<HTMLElement>('[role=radio][aria-checked=true], button')?.focus({ preventScroll: true }); }, 60);
  };
  // The writing starts where they are reading, and with the press itself, or the phone keeps its keyboard down.
  const takePen = () => {
    const { state, view } = editor, seen = view.posAtCoords({ left: window.innerWidth / 2, top: view.dom.closest('.dp')!.querySelector('.dp-bar')!.getBoundingClientRect().bottom + 28 }), $at = state.doc.resolve(seen?.pos ?? state.selection.head);
    flushSync(() => { setPen(true); setSide('none'); });
    let at = $at.pos;
    for (let d = $at.depth; d > 0; d--) if ($at.node(d).isTextblock) at = $at.end(d);
    editor.setEditable(true);
    if (state.selection.empty) editor.commands.setTextSelection(at);
    editor.view.dom.focus({ preventScroll: true });
  };
  // The same in a task: its page opens with the press, and the keyboard comes with it.
  const openOwn = () => {
    if (!own || !writes) return setBig(true);
    flushSync(() => setBig(true));
    editor.setEditable(true);
    editor.view.dom.focus({ preventScroll: true });
  };
  const togglePane = () => {
    if (!paneOpen) return settles ? panels.toggleRight() : showNotes();
    closeFront(); setSide('none');
    if (settles && panels.right) panels.toggleRight(); else panels.move();
  };
  const notesShown = docked ? side !== 'none' && !paneFront && !(elTab.front && elTab.name !== null) : showSide;
  const toggleNotes = () => { if (!notesShown) return showNotes(); if (docked && !panels.right) panels.move(); setSide('none'); };
  const counts = side === 'people' ? contributions(session.doc, session.pud) : null;

  const ALIGN = TEXT_ALIGN;
  const alignNow = ALIGN.find(([a]) => a !== 'left' && editor.isActive({ textAlign: a })) ?? ALIGN[0];
  // The text being written in: the document, or its header or footer while one is open. The toolbar and the menus work on it.
  const writingIn = hf.editor ?? editor, inRunning = !!hf.at;
  // The writing tools, once each: the bar of a document and the smaller one of a class document inside a
  // lesson are made of the same tools, in the same order.
  // Page setup's Page numbers box adds a number to the footer, or takes the numbers away.
  const applySetup = (p: Partial<Layout>) => { const { pageNumbers, ...rest } = p; if (pageNumbers !== undefined) hf.setNumbered(pageNumbers); if (Object.keys(rest).length) stepLayout(rest); };
  const barTools = (editor: Editor) => {
  const undoTools = (<>
    {T('undo', () => editor.chain().focus().undo().run(), undefined, !editor.can().undo())}
    {T('redo', () => editor.chain().focus().redo().run(), undefined, !editor.can().redo())}
    <span className="tool-sep" aria-hidden="true" />
  </>);
  const textTools = (<>
    {T('bold', () => editor.chain().focus().toggleBold().run(), editor.isActive('bold'))}
    {T('italic', () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic'))}
    {T('underline', () => editor.chain().focus().toggleUnderline().run(), editor.isActive('underline'))}
    <TextColorTool editor={editor} />
    <HighlightTool editor={editor} />
  </>);
  const listTools = (<>
    {T('bulletList', () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList'))}
    {T('numberedList', () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList'))}
  </>);
  const alignTool = (
    <ToolButton label="Alignment" onClick={(e) => openMenuAt(e.currentTarget, ALIGN.map(([a, label, icon]) => ({ label, icon, onClick: () => editor.chain().focus().setTextAlign(a).run() })))}>
      <Glyph icon={alignNow[2]} />
    </ToolButton>
  );
  const pictureTool = <ToolButton label="Picture" onClick={() => pickPictures(editor)}><Glyph icon="picture" /></ToolButton>;
  const tableTool = <TableTool editor={editor} />;
  return { undoTools, textTools, listTools, alignTool, pictureTool, tableTool };
  };
  const { undoTools, textTools, listTools, alignTool, pictureTool, tableTool } = barTools(writingIn);
  // Each language tool only where the class allows it (learners write in these bars too).
  const languageTools = (<>
    {gate('definition') !== 'hide' && <ToolButton label="Definition" tip="Definition: select a word, then add its meaning" on={editor.isActive('definition')} disabled={editor.state.selection.empty && !editor.isActive('definition')} onClick={() => setDefOpen(true)}><Glyph icon="definition" /></ToolButton>}
    {gate('pron') !== 'hide' && <ProsodyTool editor={editor} />}
    {gate('symbols') !== 'hide' && <SymbolTool editor={editor} />}
    {gate('icons') !== 'hide' && <EmojiTool editor={editor} />}
  </>);
  const addPhonemic = () => editor.chain().focus().insertContent([{ type: 'text', text: ' ' }, newIpa('RP')]).run();
  const pressTool = (label: ToolName) => () => handheld ? setToolOpen(label) : host?.closest('.dp')?.querySelector<HTMLButtonElement>(`.cd-pagebar [aria-label="${label}"]`)?.click();
  const languageRows = [
    ...(gate('pron') !== 'hide' ? [
      { label: 'Phonemic symbols (IPA)', icon: 'ipa', disabled: !writing, run: () => { addPhonemic(); } },
      { label: 'Word stress', icon: 'stress', disabled: !writing, run: () => { questionFromWords(editor, 'stress'); } },
      { label: 'Pronunciation marks…', icon: 'ipa', keys: ['intonation', 'linking', 'sounds'], disabled: !writing, run: pressTool('Pronunciation') },
    ] : []),
    ...(gate('symbols') !== 'hide' ? [{ label: 'Symbols and grammar labels…', icon: 'labels', disabled: !writing, run: pressTool('Grammar') }] : []),
    ...(gate('definition') !== 'hide' ? [{ label: 'Definition…', icon: 'definition', disabled: !writing, run: () => { if (editor.state.selection.empty && !editor.isActive('definition')) return void tell('Select a word or phrase first, then add its definition.'); setDefOpen(true); } }] : []),
  ];
  const whole = !!wholeChosen(editor);
  const commentTool = canComment && <ToolButton label="Comment on the selection" tip={quote ? 'Comment on the selection' : 'Select some text first, then add your comment'} disabled={!quote && !whole} onClick={startComment}><Glyph icon="comment" /></ToolButton>;
  const addTool = (
    <button type="button" className="tb-box tb-add" aria-haspopup="dialog" onMouseDown={(e) => e.preventDefault()} onClick={() => setGallery({})} data-tip={ADD_TIP}>
      <Glyph icon="add" size={14} /> Add
    </button>
  );
  // The writing tools on a document page, in groups: history, style, text, lists, layout, language, writing, then comment and insert.
  const PageBar = () => (
    <OverflowToolbar>
      <span className="pb-g">{undoTools}</span>
      <span className="pb-g">
        <PageTools editor={writingIn} layout={layout} setLayout={setLayout} part="fonts" />
      </span>
      <span className="pb-g">
        <StyleMenu editor={writingIn} layout={layout} actions={styles} />
      </span>
      <span className="pb-g">{textTools}</span>
      <span className="pb-g">
        {listTools}
        {T('checklist', () => writingIn.chain().focus().toggleTaskList().run(), writingIn.isActive('taskList'))}
        {alignTool}
      </span>
      <span className="pb-g">
        {T('link', () => setLinkOpen(true), writingIn.isActive('link'), writingIn.state.selection.empty && !writingIn.isActive('link'))}
        {pictureTool}
        {tableTool}
      </span>
      {!inRunning && <span className="pb-g">{languageTools}</span>}
      <span className="pb-g">
        <ToolButton label="Show spaces and paragraph marks" on={!!marksKey.getState(writingIn.state)} onClick={() => writingIn.view.dispatch(writingIn.state.tr.setMeta(marksKey, !marksKey.getState(writingIn.state)))}><Glyph icon="marks" /></ToolButton>
        <span className="cd-wc-wrap">
          <ToolButton label="Word count" on={wcOpen} onClick={() => setWcOpen((v) => !v)}><Glyph icon="wordCount" /></ToolButton>
          {wcOpen && countCard}
        </span>
      </span>
      <span className="pb-g pb-end">
        {!inRunning && <><span className="tool-sep" aria-hidden="true" />{commentTool}{addTool}</>}
      </span>
      <FoldTop />
    </OverflowToolbar>
  );
  // The menus go into the top bar, under the document's name, as in Google Docs.
  const savedNote = besideSlot && !notSaved ? createPortal(<SaveState className={'cd-saved' + (saveStatus === 'error' ? ' error' : '')} status={saveStatus === 'saved' ? 'saved' : 'pending'} />, besideSlot) : null;
  const inBar = (menus: ReactNode) => (menuSlot ? createPortal(menus, menuSlot) : menus);
  const pageTools0 = page && toolSlot
    ? createPortal(
        <>
          <PeopleHere people={people} me={me.uid} label="In the document now" />
          {narrow && !phone && (
            <button type="button" className={'dp-ib cd-navbtn' + (navOver ? ' on' : '')} onClick={() => setNavOver(!navOver)} aria-expanded={navOver} aria-label="Tabs and outline" data-tip="Tabs and outline">
              <Glyph icon="toc" size={17} />
            </button>
          )}
          {mayRead && <button type="button" className={'dp-ib cd-cmt' + (notesShown ? ' on' : '')} aria-pressed={notesShown} onClick={toggleNotes} aria-label="Comments and suggestions" data-tip="Comments and suggestions">
            <UiIcon name="discuss" size={17} />
            {nSugg + open.length > 0 && <b>{nSugg + open.length}</b>}
          </button>}
          {handheld && writing && eff === 'suggest' && <span className="cd-suggesting">Suggesting</span>}
          {handheld && writing && <button type="button" className="cd-done" onClick={() => { editor.commands.blur(); setPen(false); }}>Done</button>}
          {locked ? <span className="cd-locked"><UiIcon name="lock" size={14} /> Locked</span> : handheld ? null : <span className="cd-mode"><Select value={mode} options={allowed.map((m) => ({ v: m, label: MODE_LABEL[m].label, icon: MODE_LABEL[m].icon }))} onChange={setMode} label="Document mode" search={false} /></span>}
        </>,
        toolSlot,
      )
    : null;
  const pageTools = (
    <>
      {pageTools0}
      {savedNote}
      {personAt && <PersonCard p={personAt.p} r={personAt.r} me={me.uid} onClose={() => setPersonAt(null)} />}
      {picFor && <PictureDialog editor={picFor} classId="" onClose={() => setPicFor(null)} />}
      {fileFor && <DownloadWindow start="word" keepFirst={!!teacher} review={fileFor.review} onClose={() => setFileFor(null)} onDownload={(c) => (c.kind === 'word' ? wordFile(fileFor.doc, fileFor.name, c.keep, c.password) : makePdf({ ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, style: citeStyle, layout: fullLayout }, c.password))} />}
      {comparing && <CompareWindow doc={session.doc} docKey={docKey} title={title} me={{ uid: me.uid, name: author.name }} schema={editor.schema} here={() => editor.getJSON()} onClose={() => setComparing(false)} />}
      {pdfPrev && <PdfPreview bytes={pdfPrev.bytes} name={pdfPrev.name} onClose={() => setPdfPrev(null)} />}
    </>
  );
  // The comments and suggestions: a tab of the pane at the right, or a side of their own where there is none.
  const commentsBody = () => <>
          {teacher && <span className="seg small-seg cd-tabs">
            <button type="button" className={side !== 'people' ? 'on' : ''} onClick={() => setSide('notes')}>
              {docked && settles ? 'Suggestions · Comments' : <>Suggestions {sugg.length ? `(${sugg.length})` : ''} · Comments {open.length ? `(${open.length})` : ''}</>}
            </button>
            <button type="button" className={side === 'people' ? 'on' : ''} onClick={() => setSide('people')}>
              Who wrote what
            </button>
          </span>}
          {side === 'people' && counts ? (
            <div className="cd-who">
              {[...counts.entries()]
                .filter(([, n]) => n > 0)
                .sort((a, b) => b[1] - a[1])
                .map(([uid, n]) => (
                  <button type="button" key={uid} className="cd-who-row" aria-pressed={wrote === uid} data-tip={wrote === uid ? 'Stop marking these words' : 'Mark these words in the text'} onClick={() => setWrote(wrote === uid ? null : uid)}>
                    <span className="cd-dot" style={{ background: colours[uid] ?? '#999' }} />
                    {who?.[uid]?.name ?? 'Someone'}
                    <b>about {n} {n === 1 ? 'word' : 'words'}</b>
                  </button>
                ))}
              <span className="hint">{counts.size ? `Press a name to mark that person’s words in the text${tabs.length > 1 ? ' of this tab' : ''}.` : 'Nothing written yet.'}</span>
            </div>
          ) : (
            <>
              {writing && canResolve && nSugg > 1 && (
                <span className="cd-all">
                  <button type="button" className="btn small-btn" onClick={() => editor.view.dispatch(resolveAll(editor.state, true))}>
                    Accept all
                  </button>
                  <button type="button" className="btn small-btn" onClick={() => editor.view.dispatch(resolveAll(editor.state, false))}>
                    Reject all
                  </button>
                </span>
              )}
              <CommentList notes={notes} open={activeComment} onOpen={(id) => (id ? openComment(id) : setActiveComment(null))} onHover={setPointed} placeKey={docKey} typing={writingNow} accept={acceptChange}
                empty={eff === 'suggest' ? 'Type to suggest a change. Others see it in your colour.' : canComment ? 'No comments yet. Select some words, a picture or a table, then ' + (handheld ? 'choose Comment.' : 'press the button beside your selection.') : 'Suggestions and comments will appear here.'} />
            </>
          )}
  </>;
  // The pane at the right (components/SettingsPane.tsx), beside the page. The page keeps to what is left.
  const inPanes = (main: ReactNode) => !page ? main : (
    <div className={'cd-panes lesson-layout' + (paneOpen ? '' : ' no-right') + (panels.moving ? ' panels-moving' : '')}>
      {main}
      {docked && (settles || paneOpen) && <div className="panel-toggles"><PanelToggle side="right" open={paneOpen} onClick={togglePane} label="the side panel" /></div>}
      {paneOpen && <PaneResizer side="right" width={paneWidth} onWidth={(w) => panes.set('right', Math.max(PANE_WIDTHS.right, w))} onReset={() => panes.reset('right')} />}
      {docked && (settles
        ? <SettingsPane label="Side panel" first="Text" leave={() => writingIn?.view.focus()} off={!paneOpen} front={paneFront} also={{ name: `Comments${nSugg + open.length ? ` (${nSugg + open.length})` : ''}`, on: side !== 'none', pick: (on) => (on ? showNotes() : showText()), children: <div className="cd-side">{commentsBody()}</div> }}>
            {(paneOpen || panels.moving) && side === 'none' && !(elTab.front && elTab.name !== null) && <TextPane editor={writingIn} layout={layout} setLayout={stepLayout} canEdit={eff === 'edit'} running={inRunning} paged={paged} styles={styles} onPickRef={() => setRefOpen(true)} />}
          </SettingsPane>
        : <SettingsPane label="Side panel" first="Comments" off front={paneFront}><div className="cd-side">{commentsBody()}</div></SettingsPane>)}
    </div>
  );
  // On its own in the class, over the whole page: Hand in is here, not under it. The document closes to what was handed in.
  const handIn = handing && big && !locked ? <button type="button" className="btn primary cd-hand" disabled={handing.off || handing.busy} onClick={() => { setBig(false); handing.run(); }}>{handing.busy ? 'One moment…' : 'Hand in'}</button> : null;
  const body = (
    <div className={'cd' + (big ? ' big' : '') + ' m-' + eff + (locked ? ' is-locked' : '') + (paneOpen ? ' has-pane' : '')} style={docked ? { ['--rw' as string]: `min(${paneWidth}px, max(${PANE_WIDTHS.right}px, 100vw - 760px))` } : undefined}>
      {pageTools}
      {own && big && <PhoneHead back={{ label: under, onClick: () => setBig(false) }} title={title || 'Shared document'}>
        {mayRead && <button type="button" className="pho-tool cd-own-cmt" onClick={() => setSide(side === 'none' ? 'notes' : 'none')} aria-label="Comments and suggestions"><UiIcon name="discuss" size={22} />{nSugg + open.length > 0 && <b>{nSugg + open.length}</b>}</button>}
        {handIn ?? (writes && <button type="button" className="btn link cd-own-done" onClick={() => setBig(false)}>Done</button>)}
      </PhoneHead>}
      {!(page && toolSlot) && !(own && big) && <div className="cd-top">
        <span className="cd-title">
          <UiIcon name="task" size={16} />
          {title || 'Shared document'}
        </span>
        {head}
        <PeopleHere people={people} me={me.uid} max={6} label="In the document now" />
        <span className="cd-mode">
          {locked ? (
            <span className="cd-locked">
              <UiIcon name="lock" size={14} /> Locked
            </span>
          ) : allowed.length > 1 ? (
            <NSelect value={mode} onChange={(e) => setMode(e.target.value as CollabMode)} aria-label="Mode">
              {allowed.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m].label}
                </option>
              ))}
            </NSelect>
          ) : (
            <span className="cd-mode-one">{MODE_LABEL[eff].label}</span>
          )}
        </span>
        {teacher && classId && (
          <button type="button" className={'btn small-btn cd-lock' + (flags.lock ? ' on' : '')} onClick={() => setLock(classId, docKey, !flags.lock)} data-tip={flags.lock ? 'Let learners edit again' : 'Stop learners editing'}>
            <UiIcon name={flags.lock ? 'lock' : 'unlock'} size={14} /> {flags.lock ? 'Locked' : 'Lock'}
          </button>
        )}
        {(teacher || canDownload) && <DownloadMenu teacher={!!teacher} review={() => reviewOf(editor.getJSON())} size={layout.sized ? layout.pt : undefined} onExport={(kind, o, keep) => (kind === 'word' ? wordNow(editor.getJSON(), title, keep, '', { ...o, layout: page ? fullLayout : undefined }) : void makePdf({ ...o, style: citeStyle, layout: page ? fullLayout : undefined }))} />}
        
        {page && mayRead && (
          <button type="button" className={'cd-icon cd-cmt' + (notesShown ? ' on' : '')} aria-pressed={notesShown} onClick={toggleNotes} aria-label="Comments and suggestions" data-tip="Comments and suggestions">
            <UiIcon name="discuss" size={16} />
            {nSugg + open.length > 0 && <b>{nSugg + open.length}</b>}
          </button>
        )}
        <span className="cd-words" data-tip="Without the reference list"><WordsNow editor={editor} /> words</span>
        {(display !== 'inline' || big) && !reading ? (
          <button type="button" className="cd-icon" onClick={() => (big ? setBig(false) : openOwn())} aria-label={big ? `Back to ${under}` : 'Full screen'} data-tip={big ? `Back to ${under} (Esc)` : 'Full screen'}>
            <UiIcon name={big ? 'fullscreenOff' : 'fullscreen'} size={16} />
          </button>
        ) : null}
        {handIn}
      </div>}
      {page && writing && <span className="document-page-setup"><EditorClassContext.Provider value={{ classId: mediaSpace || classId, classmates: [] }}><PageTools editor={editor} layout={{ ...layout, pageNumbers: hf.numbered }} setLayout={applySetup} part="setup" openRequest={pageSetupRequest} onRunning={eff === 'edit' && !locked ? () => void hf.write('header') : undefined} /></EditorClassContext.Provider></span>}
      {page && writing && profileTeacher && <span className="document-citation"><CiteTool editor={editor} openRequest={citationRequest} /></span>}
      {page && wcOpen && (handheld ? <PhoneSheet title="Word count" className="count-sheet" onClose={() => setWcOpen(false)}>{countCard}</PhoneSheet> : !writing && <span className="cd-wc-wrap is-free">{countCard}</span>)}
      {page && inBar(<DocumentMenuBar editor={writingIn} menus={[
        { label: 'File', items: [
          ...(fileRows ? [...fileRows.first, 'sep' as const] : []),
          ...(eff === 'edit' && !past ? [{ label: 'Page setup…', icon: 'pageSetup', run: () => setPageSetupRequest((n) => n + 1) }] : []),
          ...(citation ? [{ label: 'Citation style', icon: 'cite', keys: ['references', 'bibliography', 'harvard', 'apa', 'mla'], items: CITE_STYLES.map((c) => ({ label: c.label, checked: citation.style === c.k, disabled: !citation.set, run: () => citation.set?.(c.k) })) }] : []),
          { label: 'Version history…', icon: 'history', run: history.open },
          'sep',
          { label: 'Download', icon: 'download', disabled: !(teacher || canDownload), items: [
            { label: tabs.length > 1 ? 'Word document (all tabs)' : 'Word document (.docx)', icon: 'word', run: () => downloadWord(wholeDoc(), title) },
            ...(tabs.length > 1 ? [{ label: 'Word document (this tab)', icon: 'word', run: () => downloadWord(editor.getJSON(), tabName) }] : []),
            { label: tabs.length > 1 ? 'PDF (all tabs)' : 'PDF', keys: ['searchable'], icon: 'pdf', run: () => void makePdf({ ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, style: citeStyle, layout: fullLayout }) },
            ...(tabs.length > 1 ? [{ label: 'PDF (this tab)', icon: 'pdf', run: () => void makePdf({ ...EXPORT_DEFAULT, author: author0, space: mediaSpace || classId, style: citeStyle, layout: fullLayout }, '', editor.getJSON(), tabName) }] : []),
            { label: 'With a password…', icon: 'password', keys: ['protect', 'encrypt', 'lock'], run: () => setFileFor({ doc: wholeDoc(), name: title, review: reviewOf(wholeDoc()) }) },
            { label: 'Plain text (.txt)', icon: 'plainText', run: () => downloadText(wholeText(session.doc, editor.schema), title) },
          ] },
          { label: tabs.length > 1 ? 'Print (all tabs)' : 'Print', icon: 'print', disabled: !(teacher || canDownload), run: () => printAll.current() },
          ...(tabs.length > 1 ? [{ label: 'Print (this tab)', icon: 'print', disabled: !(teacher || canDownload), run: () => print(editor.getJSON(), tabName) }] : []),
          ...(writing ? [] : ['sep' as const, wordCountRow]),
          ...(fileRows ? ['sep' as const, ...fileRows.last] : []),
        ] },
        ...((editor: Editor): DocumentMenus => [...(!writing ? watching : menuList([{ label: 'Edit', items: [
          command('undo', () => { editor.chain().focus().undo().run(); }, { disabled: !editor.can().undo() }),
          command('redo', () => { editor.chain().focus().redo().run(); }, { disabled: !editor.can().redo() }),
          'sep',
          command('cut', () => void documentClipboard(editor, 'cut'), { disabled: eff !== 'edit' || editor.state.selection.empty }),
          command('copy', () => void documentClipboard(editor, 'copy'), { disabled: editor.state.selection.empty }),
          command('paste', () => void documentClipboard(editor, 'paste')),
          command('pastePlain', () => void documentClipboard(editor, 'plain')),
          'sep',
          command('selectAll', () => { editor.chain().focus().selectAll().run(); }),
          // One row for the one window, which finds and replaces.
          { ...command('find', documentTools.openFind), keys: [...(EDITOR_COMMANDS.find.keys ?? []), 'replace', 'replace all', 'change every'] },
          'sep',
          { ...command('moveUp', () => { editor.commands.focus(); moveBlock(editor, -1); }, { disabled: eff !== 'edit' || locked }), label: 'Move this paragraph up' },
          { ...command('moveDown', () => { editor.commands.focus(); moveBlock(editor, 1); }, { disabled: eff !== 'edit' || locked }), label: 'Move this paragraph down' },
          ...(teacher ? ['sep' as const,
            command('copyAsText', copyAsText),
            { label: 'Use your own AI…', icon: 'ai', keys: ['chatgpt', 'claude', 'gemini', 'copilot', 'paste from an ai chat'], disabled: eff !== 'edit' || locked, run: () => setOwnAi(editor.state.doc) },
          ] : []),
        ] }])),
        { label: 'View', items: [
          ...(eff === 'edit' && !past ? [{ label: 'Page layout', icon: 'pages', items: [
            { label: 'Pages', checked: layout.paged, run: () => setLayout({ paged: true }) },
            { label: 'Pageless', checked: !layout.paged, run: () => setLayout({ paged: false }) },
          ] }] : []),
          // How the page looks to you. The colour that prints is in Page setup.
          { label: 'Page on screen', icon: 'pageColour', items: [
            { label: 'Like the app', keys: ['page colour', 'dark page', 'white page'], checked: paperAppearance === 'auto', run: () => choosePaper('auto') },
            { label: 'White', checked: paperAppearance === 'white', run: () => choosePaper('white') },
            { label: 'Dark', keys: ['page colour', 'black page'], checked: paperAppearance === 'black', run: () => choosePaper('black') },
          ] },
          'sep',
          { label: 'Show tabs and outline', checked: narrow ? navOver : !navCollapsed, run: () => (narrow ? setNavOver(!navOver) : setNavCollapsed(!navCollapsed)) },
          ...(phone ? [] : [{ label: 'Show ruler', checked: showRuler, disabled: !layout.paged, run: () => setShowRuler(!showRuler) }]),
          { label: 'Show paragraph marks', checked: !!marksKey.getState(editor.state), run: () => editor.view.dispatch(editor.state.tr.setMeta(marksKey, !marksKey.getState(editor.state))) },
          ...(mayRead ? [{ label: 'Show comments and suggestions', checked: notesShown, run: toggleNotes }] : []),
          ...(docked && (writing || mayRead || paneOpen) ? [{ label: 'Show side panel', checked: paneOpen, keys: ['settings', 'text', 'style', 'right-hand pane', 'format'], run: togglePane }] : []),
          'sep',
          { label: 'Line focus', icon: 'lineFocus', items: ([[0, 'Off'], [1, 'One line'], [3, 'Three lines'], [5, 'Five lines']] as const).map(([n, label]) => ({ label, checked: lineFocus.size === n, keys: ['reading view', 'reading ruler', 'focus', 'read slowly'], run: () => lineFocus.set(n) })) },
          { ...command('fullscreen', () => {}), run: () => { const el = document.documentElement; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.().catch(() => tell('Your browser didn’t allow full screen. Try F11.')); } },
          ...(writing ? [] : [readRow]),
          ...(phone ? [] : [{ label: 'New window', icon: 'newWindow', keys: ['open again', 'side by side', 'second window'], run: () => { window.open(location.href, '_blank', 'noopener'); } }]),
        ] },
        ...(!writing ? [] : menuList([{ label: 'Insert', items: [
          command('picture', () => pickPictures(writingIn), { disabled: !writing }),
          insertTableItem(writingIn, 'Table', !writing),
          { label: 'Equation', icon: 'equation', disabled: eff !== 'edit' || inRunning, keys: ['formula', 'maths', 'math', 'fraction', 'latex', 'square root', 'symbols'], run: () => insertEquation(editor) },
          { label: 'Shape', icon: 'shape', disabled: inRunning, items: SHAPES.map((s) => ({ label: s.label, icon: 'shape', keys: ['drawing', 'draw'], run: () => insertShape(editor, s.value) })) },
          command('link', () => setLinkOpen(true), { disabled: !writing || writingIn.state.selection.empty }),
          ...(canComment && !inRunning ? [{ label: 'Comment', icon: 'comment', disabled: !quote, run: startComment }] : []),
          'sep',
          { label: 'Break', icon: 'breaks', disabled: inRunning, items: [
            command('pageBreak', () => { insertPageBreak(editor); }),
            { label: 'Section break', icon: 'section', run: () => newSection() },
            pagesTurned === 'landscape'
              ? { label: 'Upright pages from here', icon: 'page', keys: ['portrait', 'end landscape', 'vertical'], run: () => newSection('portrait') }
              : { label: 'Landscape section from here', icon: 'landscape', keys: ['landscape page', 'horizontal', 'sideways'], run: () => newSection('landscape') },
          ] },
          { label: 'Header and footer', icon: 'headerFooter', disabled: viewing || locked || !page, items: [
            { label: 'Header', icon: 'headerFooter', keys: ['running head', 'top of every page'], run: () => void hf.write('header') },
            { label: 'Footer', icon: 'headerFooter', keys: ['bottom of every page'], run: () => void hf.write('footer') },
            { label: 'Page numbers', icon: 'pageNumbers', keys: ['number the pages'], run: () => void hf.write('footer', true) },
          ] },
          { ...command('footnote', () => {}), disabled: inRunning, run: () => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'footnote', attrs: { text: '' } }).run(); } },
          { label: 'Endnote', icon: 'footnote', disabled: inRunning, keys: ['note at the end', 'sources'], run: () => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'footnote', attrs: { text: '', kind: 'end' } }).run(); } },
          { label: 'Table of contents', icon: 'toc', disabled: inRunning, run: () => addContents(editor) },
          { label: 'References', icon: 'bookmark', disabled: inRunning, items: [
            { label: 'Caption', icon: 'labels', keys: ['table 1', 'figure 1', 'label'], run: () => { if (!addCaption(editor)) void tell('Place the cursor next to the table or picture, then choose Caption again.'); } },
            { label: 'Cross-reference…', icon: 'link', keys: ['see table', 'see page', 'refer to'], run: () => setRefOpen(true) },
            'sep',
            ...CAP_KINDS.map((k) => ({ label: `List of ${k.toLowerCase()}s`, icon: 'toc' as const, run: () => { editor.chain().focus().insertContent({ type: 'toc', attrs: { of: k, pages: true } }).run(); } })),
            'sep',
            { label: 'Index entry', icon: 'bookmark', keys: ['mark a word for the index'], run: () => markEntry(editor) },
            { label: 'Index', icon: 'toc', keys: ['words and page numbers'], run: () => { editor.chain().focus().insertContent({ type: 'toc', attrs: { of: 'index', pages: true } }).run(); } },
          ] },
          { label: 'Document tab', icon: 'tab', disabled: eff !== 'edit' || locked, run: () => { newTab(); } },
          'sep',
          { label: 'Date', icon: 'date', disabled: !writing, run: () => { writingIn.chain().focus().insertContent({ type: 'dateChip', attrs: { date: today() } }).run(); } },
          { label: 'Person…', icon: 'person', disabled: inRunning, run: () => { personTrigger.current = null; const at = editor.view.coordsAtPos(editor.state.selection.from); setPersonAnchor({ left: at.left, top: at.top, bottom: at.bottom }); setPersonOpen(true); } },
          { label: 'Bookmark', icon: 'bookmark', disabled: inRunning, run: () => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'bookmark', attrs: { id: newBookmarkId(), label: editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to).slice(0, 80) } }).run(); } },
          command('special', () => setCharsOpen(true), { disabled: !writing }),
          { label: 'Horizontal line', icon: 'line', disabled: !writing, run: () => { writingIn.chain().focus().setHorizontalRule().run(); } },
          ...(profileTeacher ? [{ label: 'Cite a source…', icon: 'cite', disabled: inRunning, run: () => setCitationRequest((n) => n + 1) }] : []),
          'sep',
          { label: 'Building blocks', icon: 'building', disabled: inRunning, items: BUILDING_BLOCKS.map((b) => ({ label: b.label, icon: 'building', run: () => insertBlock(editor, b.key) })) },
          command('elements', () => setGallery({}), { disabled: inRunning }),
        ] },
        { label: 'Format', items: [
          { label: 'Text', icon: 'text', disabled: !writing, items: [
            command('bold', () => { editor.chain().focus().toggleBold().run(); }),
            command('italic', () => { editor.chain().focus().toggleItalic().run(); }),
            command('underline', () => { editor.chain().focus().toggleUnderline().run(); }),
            command('strike', () => { editor.chain().focus().toggleStrike().run(); }),
            command('superscript', () => { editor.chain().focus().toggleMark('superscript').run(); }),
            command('subscript', () => { editor.chain().focus().toggleMark('subscript').run(); }),
            'sep',
            command('highlight', () => { if (editor.isActive('highlight')) editor.chain().focus().unsetMark('highlight').run(); else editor.chain().focus().setMark('highlight', { color: 'yellow' }).run(); }),
            { label: 'Text colour', icon: 'textColour', items: textColourItems(editor) },
            ...(profileTeacher ? [{ label: 'Keep as written', icon: 'text', checked: isAsWritten(editor), disabled: editor.state.selection.empty, keys: ['mistake', 'learner error', 'ignore spelling', 'no corrections', 'deliberate'], run: () => toggleAsWritten(editor) }] : []),
            'sep',
            { label: 'Bigger text', icon: 'text', run: () => { stepTextSize(editor, 1, layout.pt); } },
            { label: 'Smaller text', icon: 'text', run: () => { stepTextSize(editor, -1, layout.pt); } },
          ] },
          { label: 'Change case', icon: 'changeCase', disabled: !writing || editor.state.selection.empty, items: ([['sentence', 'Sentence case.'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Capitalise Each Word']] as const).map(([k, l]) => ({ label: l, icon: 'changeCase', run: () => { changeCase(editor, k); } })) },
          { label: 'Paragraph styles', icon: 'styles', disabled: !writing, items: [
            command('normalText', () => styles.use('p'), { checked: styles.now() === 'p' }),
            { label: 'Title', icon: 'heading', checked: styles.now() === 'title', run: () => styles.use('title') },
            ...([1, 2, 3] as const).map((level) => command(`heading${level}`, () => styles.use('h' + level), { checked: styles.now() === 'h' + level })),
            ...stylesOf(layout.styles).filter((s) => isOwn(s.k)).slice(0, 6).map((s) => ({ label: s.label, icon: 'styles', checked: styles.now() === s.k, run: () => styles.use(s.k) })),
            { label: 'More styles', icon: 'styles', items: stylesOf(layout.styles).filter((s) => !SHORT_LIST.includes(s.k)).map((s) => ({ label: s.label, icon: 'styles', checked: styles.now() === s.k, run: () => styles.use(s.k) })) },
            'sep' as const,
            { label: `Update ${styles.label(styles.now())} to match`, icon: 'styles', disabled: eff !== 'edit' || inRunning, run: styles.update },
            { label: 'Make a new style…', icon: 'add', keys: ['own style', 'custom style', 'named style'], disabled: eff !== 'edit' || inRunning, run: () => void styles.make() },
            { label: 'Reset paragraph styles', icon: 'resetStyles', disabled: eff !== 'edit' || !Object.keys(layout.styles ?? {}).some((k) => !isOwn(k)), run: () => styles.reset() },
          ] },
          'sep',
          { label: 'Paragraph…', icon: 'paragraph', disabled: !writing, keys: ['keep with next', 'keep heading', 'keep lines together', 'widow', 'orphan', 'page break before', 'indents', 'spacing', 'line and page breaks'], run: showParagraph },
          { label: 'Align and indent', icon: 'align', disabled: !writing, items: [
            ...(['left', 'center', 'right', 'justify'] as const).map((a) => ({ label: a === 'center' ? 'Align centre' : a === 'justify' ? 'Justify' : 'Align ' + a, icon: 'align' + (a === 'center' ? 'Centre' : a[0].toUpperCase() + a.slice(1)), run: () => { editor.chain().focus().setTextAlign(a).run(); } })),
            'sep' as const,
            { label: 'Increase indent', icon: 'indentMore', run: () => { changeIndent(editor, 1); } },
            { label: 'Decrease indent', icon: 'indentLess', run: () => { changeIndent(editor, -1); } },
          ] },
          { label: 'Line and paragraph spacing', icon: 'lineSpacing', disabled: !writing, items: [
            ...([['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']] as const).map(([v, l]) => ({ label: l, checked: currentSpacing(editor).lineHeight === v, run: () => setSpacing(editor, { lineHeight: currentSpacing(editor).lineHeight === v ? null : v }) })),
            'sep' as const,
            { label: currentSpacing(editor).spaceBefore ? 'Remove space before paragraph' : 'Add space before paragraph', icon: 'lineSpacing', run: () => setSpacing(editor, { spaceBefore: currentSpacing(editor).spaceBefore ? null : 12 }) },
            { label: currentSpacing(editor).spaceAfter === 0 ? 'Add space after paragraph' : 'Remove space after paragraph', icon: 'lineSpacing', run: () => setSpacing(editor, { spaceAfter: currentSpacing(editor).spaceAfter === 0 ? null : 0 }) },
          ] },
          { label: 'Bullets and numbering', icon: 'bulletList', disabled: !writing, items: [
            command('bulletList', () => { editor.chain().focus().toggleBulletList().run(); }),
            command('numberedList', () => { editor.chain().focus().toggleOrderedList().run(); }),
            command('checklist', () => { editor.chain().focus().toggleTaskList().run(); }),
            ...listItems(editor, layout, eff === 'edit' && !inRunning ? stepLayout : null),
          ] },
          { label: 'Columns', icon: 'columns', disabled: !writing || eff !== 'edit', items: [1, 2, 3].map((columns) => ({ label: `${columns} ${columns === 1 ? 'column' : 'columns'}`, checked: (Number(editor.getAttributes('docSection').columns) || layout.columns) === columns, run: () => { if (!sectionColumns(editor, columns)) stepLayout({ columns }); } })) },
          ...(currentSectionOrientation(editor) !== undefined ? [{ label: 'This section', icon: 'portrait', disabled: !writing, items: (['landscape', 'portrait', null] as const).map((v) => ({ label: v === 'landscape' ? 'Landscape' : v === 'portrait' ? 'Portrait' : 'As the document', checked: currentSectionOrientation(editor) === v, run: () => void sectionOrientation(editor, v) })) }] : []),
          'sep',
          command('copyFormat', documentTools.copyFormatting, { disabled: !writing }),
          command('applyFormat', documentTools.applyFormatting, { disabled: !writing || !documentTools.hasFormatting }),
          command('clearFormat', () => { clearTextFormatting(editor); }, { disabled: !writing }),
        ] }])),
        ])(writingIn),
        ...(!writing ? [] : menuList([
        // As in a lesson: each row is there when its tool is, and opens the same panel.
        ...(languageRows.length && !inRunning ? [{ label: 'Language', items: languageRows }] : []),
        { label: 'Tools', items: [
          wordCountRow,
          ...(profileTeacher ? [{ label: 'Dictate', icon: 'dictate', checked: dictating || undefined, disabled: !writing && !dictating, keys: ['voice', 'speech to text', 'microphone', 'type by voice', 'speak'], run: () => setDictating(true) }] : []),
          readRow,
          'sep',
          { label: 'Review suggestions', icon: 'review', disabled: !sugg.length, items: [
            { label: 'Show suggestions', icon: 'comments', run: () => showNotes() },
            ...(canResolve ? ['sep' as const,
              { label: `Accept all (${sugg.length})`, icon: 'accept', run: () => editor.view.dispatch(resolveAll(editor.state, true)) },
              { label: `Reject all (${sugg.length})`, icon: 'reject', run: () => editor.view.dispatch(resolveAll(editor.state, false)) }] : []),
          ] },
          ...(teacher ? [{ label: 'Compare documents…', icon: 'compare' as const, keys: ['differences', 'versions', 'changes'], run: () => setComparing(true) }] : []),
          { label: 'Who wrote what', icon: 'contributions', keys: ['contributions'], run: () => showNotes('people') },
          'sep',
          { label: 'Synonyms', icon: 'thesaurus', keys: ['thesaurus', 'similar words', 'opposites', 'antonyms', 'another word'], run: synonyms.open },
          ...(canMerge ? [{ label: 'Mail merge…', icon: 'mailMerge', disabled: inRunning, keys: ['certificates', 'letters', 'for each learner', 'fields', 'names', 'csv'], run: () => { history.close(); a11y.close(); synonyms.close(); merge.open(); } }] : []),
          { label: 'Automatic corrections…', icon: 'changeCase', keys: ['autocorrect', 'smart quotes', 'curly quotes', 'replace as you type', 'typos', 'shortcuts for words'], run: () => setCorrectionsOpen(true) },
          { label: 'Check accessibility…', icon: 'accessibility', keys: ['alternative text', 'alt text', 'contrast', 'headings', 'screen reader'], run: a11y.open },
        ] },
        ...((editor: Editor): DocumentMenus => [{ label: 'Table', items: [
          insertTableItem(editor, 'Insert table', !settles),
          'sep',
          ...tableItems(editor, settles),
        ] },
        ])(writingIn),
        ])),
      ]} oneButton={phone} short={handheld ? ['Share', 'Find', 'Read aloud', 'Page setup', 'Version history', 'Download', 'Print', 'Word count'] : undefined} first={handheld ? [
        { label: 'Tabs and outline', icon: 'toc', run: () => setNavOver(true) },
        { label: nSugg + open.length ? `Comments and suggestions (${nSugg + open.length})` : 'Comments and suggestions', icon: 'comments', run: () => showNotes() },
        ...(!locked && allowed.filter((m) => m !== 'view').length > 1 ? [{ label: 'Document mode', icon: 'review', items: allowed.filter((m) => m !== 'view').map((m) => ({ label: MODE_LABEL[m].label, checked: mode === m, run: () => setMode(m) })) }] : []),
      ] : []} />)}
      <style>{stylesCss(layout.styles, `[data-doc-styles="${styleScope}"] .ProseMirror`, (c) => textColor(c) ?? c, { strong: true, muted: 'var(--doc-muted)' })}{numberingCss('.cd')}{viewing && stylesCss(layout.styles, `[data-doc-styles="${styleScope}"].cd-view`, (c) => textColor(c) ?? c, { strong: true, view: true, muted: 'var(--doc-muted)' })}</style>
      {charsOpen && <SpecialChars onPick={(c) => { writingIn.chain().focus().insertContent(c).run(); }} onClose={() => setCharsOpen(false)} />}
      {correctionsOpen && <CorrectionsWindow uid={me.uid} teacher={!!profileTeacher} value={corrections.value} save={corrections.save} onClose={() => setCorrectionsOpen(false)} />}
      {aloud && !dictating && <ReadBar parts={aloud} onClose={() => setAloud(null)} />}
      {dictating && !viewing && <DictationBar editor={writingIn} onClose={() => { setDictating(false); writingIn.commands.focus(); }} />}
      {ownAi && editor && <OwnAiWindow
        title={title}
        options={[
          { send: 'text', label: editor.state.selection.empty ? tabs.length > 1 ? 'This tab' : 'This document' : 'The selected text', detail: 'Your AI changes the text and gives you the full version back.' },
          { send: 'nothing', label: 'Nothing', detail: 'Make something new.' },
        ]}
        load={async () => plainText()}
        about={(_, send) => `${send === 'text' ? 'The answer replaces the text you sent.' : 'The answer is added at your cursor.'} Learners may be able to open this document, so we leave out the correct answers. You can undo this.`}
        onUse={(answer, send) => {
          if (send === 'text' && !editor.state.doc.eq(ownAi)) throw new Error('Someone changed the document while this window was open, so we didn’t replace the text. Close the window and send the text again. Your answer is still here.');
          return pasteAnswer(editor, answer.text, { space: mediaSpace || classId, types: SUITE_TYPES, replace: send === 'text' && editor.state.selection.empty, shared: true, step: () => undoOf(editor)?.stopCapturing() });
        }}
        onClose={() => { setOwnAi(null); window.requestAnimationFrame(() => editor.commands.focus()); }}
      />}
      {copyToast && <Toast message={copyToast} onDismiss={() => setCopyToast('')} />}
      {refOpen && writing && <CrossRefDialog editor={editor} onClose={() => setRefOpen(false)} />}
        {personOpen && <PersonPicker anchor={personAnchor} people={Object.entries({ ...who, ...Object.fromEntries(people.filter(person => person.uid).map(person => [person.uid!, person])) }).map(([uid, person]) => ({ uid, name: person.name, color: colours[uid] ?? person.color, online: people.some(current => current.uid === uid) }))} onPick={(person) => { setPersonOpen(false); const at = personTrigger.current; const insert = [{ type: 'personChip', attrs: { uid: person.uid, name: person.name, color: person.color } }, { type: 'text', text: ' ' }]; if (at !== null && at < editor.state.doc.content.size && editor.state.doc.textBetween(at, at + 1) === '@') editor.chain().focus().insertContentAt({ from: at, to: at + 1 }, insert).run(); else editor.chain().focus().insertContent(insert).run(); personTrigger.current = null; }} onClose={() => { setPersonOpen(false); personTrigger.current = null; editor.commands.focus(); }} />}
      {page && documentTools.panel}
      {page && !docked && a11y.panel}
      {(!page || !docked) && synonyms.panel}
      {(!page || !docked) && merge.panel}
      {lineFocus.overlay}
      {paragraphOpen && <ParagraphDialog editor={writingIn} initialTab={paragraphOpen} onClose={() => { setParagraphOpen(false); writingIn.commands.focus(); }} />}
      {page && !docked && history.panel}
      {page && <div className={'cd-top-back' + (paged && showRuler && !past ? ' has-ruler' : '')} aria-hidden="true" />}
      {writing && page && !phone && PageBar()}
      {writing && handheld && createPortal(<WritingBar editor={writingIn} onText={() => setTextOpen(true)} textOpen={textOpen} onPicture={() => pickPictures(writingIn)} onAdd={() => setGallery({})} end={<BarEnd editor={writingIn} onComment={canComment && quote && !inRunning ? startComment : undefined} />} />, document.body)}
      {handheld && inRunning && <RunningSheet hf={hf} body={editor} />}
      {writing && handheld && allText && <ToolSheet editor={writingIn} title="Text settings" className="all-text" onClose={() => { setAllText(''); writingIn.commands.focus(); }}><ScrollTo to={allText}><TextPane editor={writingIn} layout={layout} setLayout={stepLayout} canEdit={eff === 'edit'} running={false} paged={layout.paged} styles={styles} onPickRef={() => setRefOpen(true)} />{eff === 'edit' && !locked && <TabStops layout={layout} setLayout={stepLayout} />}</ScrollTo></ToolSheet>}
      {writing && handheld && textOpen && <PhoneSheet title="Text" clear onClose={() => { setTextOpen(false); writingIn.commands.focus(); }}>
        <TextChoices editor={writingIn} style={styles.now()} onStyle={styles.use} styles={PHONE_STYLES} font={page && <PageTools editor={writingIn} layout={layout} setLayout={setLayout} part="fonts" />} />
        {page && <SheetRow icon="tools" label="More text settings" hint="Styles, spacing, borders and tab stops" onClick={() => { setTextOpen(false); setAllText('all'); }} />}
      </PhoneSheet>}
      {writing && handheld && toolOpen === 'Pronunciation' && <ProsodyTool editor={writingIn} sheet={() => setToolOpen('')} />}
      {writing && handheld && toolOpen === 'Grammar' && <SymbolTool editor={writingIn} sheet={() => setToolOpen('')} />}
      {writing && handheld && toolOpen === 'Emoji' && <ToolSheet editor={writingIn} title="Emoji" className="emoji-sheet" onClose={() => setToolOpen('')}><EmojiPicker onPick={(emoji) => { insertEmoji(writingIn, emoji); setToolOpen(''); }} /></ToolSheet>}
      {page && reading && !past && synced && !aloud && <PhoneMain icon={quote ? 'discuss' : 'edit'} label={quote ? 'Comment' : eff === 'suggest' ? 'Suggest' : 'Edit'} onNear={() => { near.current = quote ? { from: sel.from, to: sel.to } : null; }}
        onClick={() => { const at = near.current; if (!at) return takePen(); editor.commands.setTextSelection(at); window.setTimeout(() => commentNow.current(), 0); }} />}
      {page && history.bar}
      {writing && !page && !phone && (
        <div className="ne-bar cd-bar" role="toolbar" aria-label="Formatting">
          {undoTools}
          {textTools}
          {gate('heading') !== 'hide' && (
            <NSelect
              className="ne-style tb-box"
              aria-label="Paragraph style"
              value={styles.now()}
              onChange={(e) => styles.use(e.target.value)}
            >
              <option value="p">Normal text</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
              {!['p', 'h1', 'h2', 'h3'].includes(styles.now()) && <option value={styles.now()}>{styles.label(styles.now())}</option>}
            </NSelect>
          )}
          {listTools}
          {alignTool}
          {gate('table') !== 'hide' && tableTool}
          {pictureTool}
          {profileTeacher && <CiteTool editor={editor} />}
          {languageTools}
          <span style={{ flex: 1 }} />
          <span className="tool-sep" aria-hidden="true" />
          {commentTool}
          {addTool}
        </div>
      )}
      {!writing && !past && canComment && !reading && (
        <div className="ne-bar cd-bar">
          <span className="hint">Select text, then add a comment.</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn small-btn" disabled={!quote} onClick={startComment}>
            <UiIcon name="discuss" size={14} /> Comment
          </button>
        </div>
      )}
      {flags.lock && (
        <div className={'cd-lockbar' + (teacher ? ' for-teacher' : '')} role="status">
          <UiIcon name="lock" size={16} />
          {teacher ? (
            <span>
              <b>Locked.</b> Learners can read it but can’t change it. You can still edit.
            </span>
          ) : (
            <span>
              <b>Your teacher has locked this document.</b> You can read it, but you can’t change it for now.
            </span>
          )}
        </div>
      )}
      {saveStatus === 'error' ? <div className="cd-save-status error" role="status">We couldn’t save your changes online yet. They’re still on this device. <button type="button" className="btn small-btn" onClick={() => session.provider.retrySave()}>Try again</button></div>
        : saveStatus === 'pending' && offline && <div className="cd-save-status" role="status">You’re offline. Your changes are on this device, and we’ll save them when you’re back online.</div>}
      {suggests && waiting && synced && !locked && <div className="cd-save-status left-out" role="status">Nothing here yet. Someone who can edit has to open the document before you can suggest changes.</div>}
      {history.tooLong && !longSeen && <div className="cd-save-status left-out" role="status">This tab is too long, so we can’t keep earlier versions. Your words are saved. <button type="button" className="btn small-btn" onClick={() => setLongSeen(true)}>Got it</button></div>}
      {leftOut > 0 && <div className="cd-save-status left-out" role="status">You’re suggesting, so you can only change the words. {allowed.includes('edit') ? 'To change the page, tables or styles, switch to Editing.' : 'Only people who can edit can change the page, tables and styles.'}</div>}
      {inPanes(<div className={'cd-main' + ((page && docked) || (page ? !showSide : !mayRead) ? ' no-side' : '') + (page ? ' has-nav' + (navCollapsed || narrow ? ' nav-collapsed' : '') : '')}>
        {narrow && navOver && <div className="cd-scrim" onClick={() => setNavOver(false)} />}
        {page && (!narrow || navOver) && <DocNav doc={session.doc} tabs={tabs} current={tabId} onTab={(id) => (openTab(id, true), setNavOver(false))} onNew={newTab} naming={nameTab} onNamed={() => setNameTab('')} onDelete={(t) => void deleteTab(t)} onWrite={() => edRef.current?.view.focus()} heads={heads} onHeading={(i) => (goHeading(heads[i], i), setNavOver(false))} bookmarks={bookmarksOf(editor.state.doc)} onBookmark={(id) => (goBookmark(id), setNavOver(false))} canEdit={eff === 'edit' && !locked} collapsed={!narrow && navCollapsed} onCollapse={(v) => (narrow ? setNavOver(!v) : setNavCollapsed(v))} />}
        <div ref={setPageEl} className={'cd-page' + (paged ? ' pg-on' : '') + (profileTeacher ? ' cd-teaching' : '')} onMouseDown={writing && !viewing && !inRunning ? (e) => clickOnPage(editor, e) : undefined}>
          {!page && <DocTabStrip tabs={tabs} current={tabId} onTab={openTab} />}
          {!page && heads.length > 0 && (
            <div className={'cd-toc' + (toc ? ' open' : '')}>
              <button type="button" className="cd-toc-btn" onClick={() => setToc((v) => !v)} aria-expanded={toc} aria-label={toc ? 'Hide the contents' : 'Show the contents'} data-tip={toc ? 'Hide the contents' : 'Contents'}>
                <Glyph icon="toc" size={16} />
              </button>
              {toc && (
                <nav className="cd-toc-list" aria-label="Contents">
                  <b>Contents</b>
                  {heads.map((h, i) => (
                    <button key={i} type="button" className={'l' + Math.min(3, h.level)} onClick={() => goHeading(h, i)}>
                      {h.num && <span className="dn-num">{h.num}</span>}{h.text}
                    </button>
                  ))}
                </nav>
              )}
            </div>
          )}
          {!synced && <span className="cd-sync">Opening the document…</span>}
          <OlderCopyBanner editor={editor} aw={session.provider.awareness} />
          <EditorClassContext.Provider value={{ classId: mediaSpace || classId, classmates: [] }}>
            {(() => {
              const hostEl = (
                <div className={'editor-host' + (page ? ' cd-host' : '') + (paged ? ' pg-host' : '')} ref={setHost} hidden={viewing} data-doc-styles={styleScope} data-reading={writing ? undefined : ''}>
                  <EditorContent editor={editor} className="doc cd-doc" />
                  {writing && !inRunning && <BlockHandles editor={editor} host={host} space={classId} elements={(type) => hasElementBar(type, DOC_OWN_TOOLS)} />}
                  {settles && !inRunning && <ElementBar editor={editor} host={host} space={classId} skip={DOC_OWN_TOOLS} />}
                  {settles && !inRunning && <TableHandles editor={editor} host={host} />}
                  {settles && !inRunning && <TableInsert editor={editor} host={host} />}
                </div>
              );
              const contents = <>
                {viewing && <div className="cd-view doc cd-doc" ref={setViewEl} data-doc-styles={styleScope}>
                  <DocLook.Provider value={docLook}><TaskRenderer content={viewDoc} responses={viewResp} onChange={(id, r) => setViewResp((x) => ({ ...x, [id]: r }))} classId={classId} /></DocLook.Provider>
                </div>}
                {hostEl}
              </>;
              return (
                <Paper hf={hf} tools={writing} sized={!!layout.sized && !phone} font={ownFont} editor={editor} layout={past ? { ...layout, ...past.layout, running: layout.running } : layout} appearance={paperAppearance} paged={paged} ruler={showRuler && !past} onMargins={eff === 'edit' && !locked ? (m) => stepLayout({ margin: m }) : undefined} onTabs={eff === 'edit' && !locked ? (t) => stepLayout({ tabs: t }) : undefined}>
                  {contents}
                </Paper>
              );
            })()}
            {viewing ? <PictureCredits className="cd-credits" lines={false} contents={[viewDoc]} /> : editor && <WritingCredits editor={editor} />}
            {page && teacher && <AnswerKey editor={editor} />}
          </EditorClassContext.Provider>
        </div>
        {pageEl && !inRunning && <DocComments
          host={pageEl} page={!!page} editor={editor} aw={session.provider.awareness} me={{ id: me.uid, name: author.name }} notes={notes} spots={spots} sugg={sugg} people={everyone} typing={writingNow} viewing={viewing} docKey={docKey} tab={tabId}
          draft={draft && draft.tab === tabId ? { n: draft.n, quote: draft.quote || wholeName(draft.about), from: draft.from, to: draft.to } : null} text={draftText} setText={setDraftText} post={postComment} cancel={() => { setDraft(null); setDraftText(''); backToText(editor); }} begin={startComment}
          open={activeComment} setOpen={setActiveComment} reply={reply} edit={editComment} remove={deleteThis} react={reactTo} done={canComment ? resolve : undefined} reopen={canComment ? (id) => void reopen(id) : undefined}
          accept={acceptChange} canComment={canComment} />}
        {pointed && pointed !== activeComment && <style>{`.cm-mark[data-comment="${pointed.replace(/[^\w-]/g, '')}"]{ background: color-mix(in srgb, var(--accent) 30%, transparent) !important; box-shadow: 0 2px 0 var(--accent); }`}</style>}
        {inRunning && (docked || hf.pane) && <RunningPane hf={hf} docked={docked} />}
        {page && <ElementPaneOpener open={docked && writing && (!paneOpen || !!paneFront) ? openPane : null} floats={!docked && !showSide && !narrow && !history.isOpen && !inRunning} />}
        {/* In a narrower window, and in a class document inside a lesson, the comments stand by themselves. */}
        {handheld && (page ? showSide : side !== 'none') && <PhoneSheet title={side === 'people' ? 'Who wrote what' : 'Comments and suggestions'} className="cd-notes-sheet" onClose={() => setSide('none')}>{commentsBody()}</PhoneSheet>}
        {mayRead && (page ? !docked && !phone && showSide : !(own && big)) && <aside className={'cd-side' + (side === 'none' && !sugg.length && !open.length ? ' empty' : '')}>
          <ElementTabs first="Comments" off={!page || narrow}>
          {page && narrow && <button type="button" className="win-btn cd-side-x" aria-label="Close comments and suggestions" onClick={() => setSide('none')}><UiIcon name="close" size={17} /></button>}
          {commentsBody()}
          </ElementTabs>
        </aside>}
      </div>)}
      <EditorClassContext.Provider value={{ classId: mediaSpace || classId, classmates: [] }}>
        <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
      </EditorClassContext.Provider>
      {own && reading && !past && synced && <div className="cd-own-foot"><button type="button" className="btn" onClick={openOwn}><UiIcon name="edit" size={18} />{eff === 'suggest' ? 'Suggest changes' : 'Write'}</button></div>}
      <LinkPop editor={writingIn} open={linkOpen} onClose={() => setLinkOpen(false)} places={[]} />
      {(page || teacher) && writing && (
        <EditorContextMenu
          editor={editor}
          host={host}
          menus
          onDefinition={() => setDefOpen(true)}
          onLink={() => setLinkOpen(true)}
          actions={{
            stress: () => questionFromWords(editor, 'stress'),
            ipa: addPhonemic,
          }}
          extra={[
            { label: 'Comment', icon: 'comment', run: startComment, show: (!!quote || whole) && canComment },
            { label: 'Footnote', icon: 'footnote', hint: commandHint('footnote'), run: () => { editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent({ type: 'footnote', attrs: { text: '' } }).run(); }, show: eff === 'edit', more: true },
            { label: 'Synonyms', icon: 'thesaurus', run: synonyms.open, show: !editor.state.selection.empty && !(editor.state.selection instanceof NodeSelection) },
            { label: isAsWritten(editor) ? 'Correct as usual' : 'Keep as written', icon: 'text', run: () => toggleAsWritten(editor), show: !!profileTeacher && eff === 'edit' && !editor.state.selection.empty, more: true },
            { label: 'Paragraph', icon: 'styles', items: [
              { label: 'Normal text', icon: 'text', hint: commandHint('normalText'), run: () => editor.chain().focus().setParagraph().run(), show: !editor.isActive('paragraph') },
              { label: 'Heading 1', icon: 'heading', hint: commandHint('heading1'), run: () => editor.chain().focus().setHeading({ level: 1 }).run(), show: !editor.isActive('heading', { level: 1 }) },
              { label: 'Heading 2', icon: 'heading', hint: commandHint('heading2'), run: () => editor.chain().focus().setHeading({ level: 2 }).run(), show: !editor.isActive('heading', { level: 2 }) },
              { label: 'Heading 3', icon: 'heading', hint: commandHint('heading3'), run: () => editor.chain().focus().setHeading({ level: 3 }).run(), show: !editor.isActive('heading', { level: 3 }) },
              'sep',
              { label: 'Bulleted list', icon: 'bulletList', hint: commandHint('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
              { label: 'Numbered list', icon: 'numberedList', hint: commandHint('numberedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
              { label: 'Checklist', icon: 'checklist', hint: commandHint('checklist'), run: () => editor.chain().focus().toggleTaskList().run() },
            ] },
            { label: 'Copy as text', icon: 'copyall', show: !!teacher, hint: keyHint(keyFor('copy-suite-script')), run: copyAsText, more: true },
            { label: 'Add…', icon: 'insert', hint: '/', run: () => setGallery({}), more: true },
          ]}
        />
      )}
      {inRunning && hf.editor && writing && <EditorContextMenu key="running" editor={hf.editor} host={hf.editor.view.dom.closest<HTMLElement>('.pg-hf')} onLink={() => setLinkOpen(true)} actions={{}} />}
      {writing && <SlashMenu editor={editor} slash={slash} groups={DOC_GROUPS} />}
      {gallery && (
        <InsertGallery
          commands={docCmds}
          host="document"
          query={gallery.query}
          where="The answer is added at your cursor."
          goto={docGoTo}
          suggest={(() => { const nodes = new Set<string>(); editor.state.doc.descendants((n) => { nodes.add(n.type.name); }); return suggestFor({ nodes, paper: page }, (k) => docCmds.some((c) => c.key === k)); })()}
          onClose={() => setGallery(null)}
          onPick={(key) => {
            setGallery(null);
            const c = docCmds.find((x) => x.key === key);
            if (c) window.setTimeout(() => c.run(editor), 0);
          }}
        />
      )}
    </div>
  );
  if (display === 'full' && !big)
    return (
      <button type="button" className="cd-open" onClick={openOwn}>
        <span className="cd-open-icon">
          <UiIcon name="task" size={22} />
        </span>
        <span className="cd-open-text">
          <strong>{title || 'Shared document'}</strong>
          <span className="hint">{people.length > 1 ? `${people.length} people are here now` : 'Open the document'}</span>
        </span>
        <UiIcon name="fullscreen" size={18} />
      </button>
    );
  return big ? createPortal(<div className={'cd-overlay' + (own ? ' is-own' : '')}>{body}</div>, document.body) : body;
}


/** What a phone's sheet can open of the computer's toolbar: the names of its buttons. */
type ToolName = 'Pronunciation' | 'Grammar' | 'Emoji';
/** The text settings, from the part asked for. */
function ScrollTo({ to, children }: { to: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = window.setTimeout(() => box.current?.querySelector(`section[aria-label="${to}"]`)?.scrollIntoView({ block: 'start' }), 60); return () => window.clearTimeout(id); }, [to]);
  return <div ref={box}>{children}</div>;
}

function DownloadMenu({ onExport, teacher, size, review }: { size?: number; onExport: (kind: 'word' | 'pdf', o: ExportOpts, keep: boolean) => void; teacher: boolean; review: () => Review | null }) {
  const [keep, setKeep] = useState(false);
  const [open, setOpen] = useState<'' | 'menu' | 'word' | 'pdf'>('');
  const [o, setO] = useState<ExportOpts>(() => {
    try {
      // Choices kept before the title was left out by default had it ticked for everyone.
      const { v, title, ...kept } = JSON.parse(localStorage.getItem('ll.exportOpts') || '{}');
      return { ...EXPORT_DEFAULT, ...kept, ...(v === 2 ? { title } : {}) };
    } catch {
      return EXPORT_DEFAULT;
    }
  });
  // A document with a size of its own downloads at that size.
  useEffect(() => { if (size) setO((x) => ({ ...x, size })); }, [size]);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen('');
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const kept = open === 'word' ? review() : null;
  const go = () => {
    try {
      localStorage.setItem('ll.exportOpts', JSON.stringify({ ...o, v: 2 }));
    } catch {
      /* fine */
    }
    onExport(open as 'word' | 'pdf', o, keep);
    setOpen('');
  };
  return (
    <span className="cd-dl" ref={ref}>
      <button type="button" className="cd-icon" onClick={() => setOpen((x) => (x ? '' : 'menu'))} aria-label="Download" data-tip="Download">
        <UiIcon name="import" size={16} />
      </button>
      {open === 'menu' && (
        <span className="cd-dl-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => setOpen('word')}>
            Word document (.docx)…
          </button>
          <button type="button" role="menuitem" onClick={() => setOpen('pdf')}>
            PDF, to save in My Files…
          </button>
        </span>
      )}
      {(open === 'word' || open === 'pdf') && (
        <span className="cd-dl-menu cd-export">
          <b>{open === 'word' ? 'Word document' : 'PDF'}</b>
          <label>
            Font
            <NSelect value={o.font} onChange={(e) => setO({ ...o, font: e.target.value })}>
              {FONTS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </NSelect>
          </label>
          <label>
            Size
            <NSelect value={o.size} onChange={(e) => setO({ ...o, size: Number(e.target.value) })}>
              {[...new Set([10, 10.5, 11, 12, 14, o.size])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {n} pt
                </option>
              ))}
            </NSelect>
          </label>
          <label>
            Line spacing
            <NSelect value={o.spacing} onChange={(e) => setO({ ...o, spacing: Number(e.target.value) })}>
              {[1, 1.15, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </NSelect>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={o.title} onChange={(e) => setO({ ...o, title: e.target.checked })} /> Title at the top
          </label>
          <label className="check-row">
            <input type="checkbox" checked={o.pageNumbers} onChange={(e) => setO({ ...o, pageNumbers: e.target.checked })} /> Page numbers
          </label>
          <label className="check-row">
            <input type="checkbox" checked={o.wordCount} onChange={(e) => setO({ ...o, wordCount: e.target.checked })} /> Word count at the end
          </label>
          {teacher && <label className="check-row">
            <input type="checkbox" checked={o.answerKey !== false} onChange={(e) => setO({ ...o, answerKey: e.target.checked })} /> Answer key at the end, if there are questions
          </label>}
          {open === 'word' && kept && <label className="check-row">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep comments and suggestions ({reviewWords(kept)})
          </label>}
          <button type="button" className="btn primary small-btn" onClick={go}>
            Download
          </button>
        </span>
      )}
    </span>
  );
}

// Format → Bullets and numbering: the bullets and numbers there are, starting again or going on, and numbered headings.
function listItems(editor: Editor, layout: Layout, setLayout: ((p: Partial<Layout>) => void) | null): DocumentMenuItem[] {
  const l = listNow(editor);
  return [
    'sep',
    { label: 'Bullet style', icon: 'bulletList', items: BULLETS.map((b) => ({ label: `${b.mark}  ${b.label}`, checked: !!l && !l.ordered && (l.bullet || 'disc') === b.k, run: () => setBullet(editor, b.k) })) },
    { label: 'Number style', icon: 'numberedList', keys: ['multilevel', 'levels', 'outline numbering'], items: [...LIST_TYPES, ...SCHEMES].map((t) => ({ label: t.label, checked: !!l?.ordered && (l.scheme ?? l.type) === t.k, run: () => setNumbering(editor, t.k) })) },
    { label: 'Continue numbering', icon: 'numberedList', checked: !!l?.follow, disabled: !l?.ordered || !l.canFollow, run: () => setListStart(editor, { follow: true }) },
    { label: 'Start again at 1', icon: 'numberedList', disabled: !l?.ordered || (!l.follow && l.start === 1), run: () => setListStart(editor, { follow: false, start: 1 }) },
    { label: 'Number the headings', icon: 'heading', disabled: !setLayout, keys: ['numbered headings', 'chapter numbers'], items: [{ k: null, label: 'No numbers' }, ...HEAD_SCHEMES].map((h) => ({ label: h.label, checked: (layout.headNumbers ?? null) === h.k, run: () => setLayout?.({ headNumbers: h.k }) })) },
  ];
}

// Someone in the document: who they are, and a message to them.
// Paragraph styles, each shown as it looks.
function StyleMenu({ editor, layout, actions }: { editor: Editor; layout: Layout; actions: StyleActions }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const focusOption = (index: number) => requestAnimationFrame(() => ref.current?.querySelectorAll<HTMLButtonElement>('.sm-o')[index]?.focus());
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    // Escape closes the style menu only, and the cursor goes back to the text.
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), setOpen(false), editor.commands.focus());
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc, true);
    return () => (document.removeEventListener('mousedown', away), document.removeEventListener('keydown', esc, true));
  }, [open, editor]);
  // The short list, the teacher's own, and the one the text has now. The rest are in the pane and the Format menu.
  const cur = actions.now(), STYLES = stylesOf(layout.styles).filter((s) => SHORT_LIST.includes(s.k) || isOwn(s.k) || s.k === cur);
  const pick = (k: string) => {
    actions.use(k);
    setOpen(false);
  };
  return (
    <span className="sm" ref={ref}>
      <button type="button" className="sm-btn tb-box" aria-haspopup="listbox" aria-expanded={open} aria-label="Paragraph style" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)} onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setOpen(true); focusOption(e.key === 'ArrowUp' ? STYLES.length - 1 : 0); }
      }}>
        <span className="sm-now">{actions.label(cur)}</span>
        <Chevron open={open} size={12} />
      </button>
      {open && (
        <span className="sm-list" role="listbox" aria-label="Paragraph style" onKeyDown={(e) => {
          if (e.key === 'Tab') { setOpen(false); return; }
          const options = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.sm-o')];
          const current = options.indexOf(document.activeElement as HTMLButtonElement);
          const next = e.key === 'ArrowDown' ? (current + 1) % options.length : e.key === 'ArrowUp' ? (current - 1 + options.length) % options.length : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1;
          if (next >= 0) { e.preventDefault(); e.stopPropagation(); options[next].focus(); }
        }}>
          {STYLES.map((x) => (
            <button key={x.k} type="button" role="option" aria-selected={cur === x.k} className={'sm-o ' + x.cls + (cur === x.k ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x.k)}>
              {x.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

// Everyone here now, as circles: their name on hover, and a click to message them.
export function PeopleHere({ people, me, max = 5, label = 'Here now' }: { people: { name: string; color: string; uid?: string }[]; me: string; max?: number; label?: string }) {
  const [at, setAt] = useState<{ p: { name: string; color: string; uid?: string }; r: DOMRect } | null>(null);
  return (
    <span className="cd-people" aria-label={label}>
      {people.slice(0, max).map((p, i) => (
        <button key={i} type="button" className="cd-avatar" style={{ background: p.color, ['--ring' as string]: p.color }} data-tip={p.uid === me ? `${p.name} (you)` : p.name} aria-label={p.name} onClick={(e) => setAt({ p, r: (e.currentTarget as HTMLElement).getBoundingClientRect() })}>
          <PersonFace id={p.uid} name={p.name} size={26} />
        </button>
      ))}
      {people.length > max && <span className="cd-more" data-tip={people.slice(max).map((p) => p.name).join(', ')}>+{people.length - max}</span>}
      {at && <PersonCard p={at.p} r={at.r} me={me} onClose={() => setAt(null)} />}
    </span>
  );
}

function PersonCard({ p, r, me, onClose }: { p: { name: string; color: string; uid?: string }; r: DOMRect; me: string; onClose: () => void }) {
  const { user, profile } = useAuth();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<{ email?: string; role?: string } | null>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.setTimeout(() => document.addEventListener('mousedown', close), 0);
    return () => document.removeEventListener('mousedown', close);
  }, [onClose]);
  useEffect(() => {
    if (!p.uid) return;
    void getDoc(fsDoc(db, 'users', p.uid))
      .then((s) => setInfo({ email: s.data()?.email, role: s.data()?.role }))
      .catch(() => setInfo({}));
  }, [p.uid]);
  const self = p.uid === me;
  const message = async () => {
    if (!user || !p.uid) return;
    setBusy(true);
    try {
      const role = (r: string | undefined) => (r === 'learner' ? 'learner' : 'teacher') as 'teacher' | 'learner';
      const id = await openChat({ key: user.uid, name: user.displayName || profile?.displayName || 'Me', role: role(profile?.role) }, [{ key: p.uid, name: p.name, role: role(info?.role) }]);
      window.open('/people?c=' + id, '_blank');
      onClose();
    } catch {
      setBusy(false);
    }
  };
  return createPortal(
    <div ref={ref} className="cd-person" role="dialog" aria-label={p.name} style={{ top: r.bottom + 8, left: Math.max(8, Math.min(r.left - 120, window.innerWidth - 268)) }}>
      <span className="cd-person-h">
        <span className="cd-avatar big" style={{ background: p.color, ['--ring' as string]: p.color }}>
          <PersonFace id={p.uid} name={p.name} size={42} />
        </span>
        <span>
          <b>{p.name}{self ? ' (you)' : ''}</b>
          <span className="hint">{info?.role === 'learner' ? 'Learner' : info?.role ? 'Teacher' : 'In this document now'}</span>
          {info?.email && info.role === 'learner' && profile?.role === 'teacher' && <span className="hint">{info.email}</span>}
        </span>
      </span>
      {!self && p.uid && (
        <button type="button" className="btn small-btn primary" disabled={busy} onClick={() => void message()}>
          <UiIcon name="message" size={14} /> Send a message
        </button>
      )}
    </div>,
    document.body,
  );
}
