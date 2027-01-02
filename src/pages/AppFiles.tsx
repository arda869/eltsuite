import { hasTabs, onPhone } from '../lib/useMedia';
import { fileLinkRows } from '../lib/shareLink';
import { openMaker } from '../media/make/maker';
import { rowsWillMove } from '../lib/rowMotion';
import { MAKING_GAME, useOfflineGame } from '../offline/OfflineGame';
import { gameOfFile } from '../offline/gameSource';
import { FindBox, ViewSwitch } from '../components/FilesBar';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { showToast } from '../components/Window';
import { recordingEditorUrl } from '../lib/recordingScript';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { FileLink, useOpenFile, placeOf } from '../lib/openFile';
import { TopBar } from '../components/TopBar';
import { CopyDialog } from '../components/CopyDialog';
import { MainNav } from './ColleaguesPage';
import { Loader } from '../components/Loader';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { PhoneMain, RowSwipe, usePhone } from '../components/phone';
import { MakeSheet } from '../startPages/MakeSheet';
import { PhoneMedia } from '../media/phone/PhoneMedia';
import { BarButton, FileTile, PickHow, SelectionBar } from '../components/FileTile';
import { usePicks } from '../lib/filePicks';
import { typingIn } from '../lib/keys';
import { covered, hintOf, pressed, useShortcutPlace } from '../lib/shortcuts';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { Chevron } from '../components/Chevron';
import { PageFrame } from '../components/PageFrame';
import { UiIcon } from '../components/UiIcon';
import { dismissUndo, showUndo } from '../components/UndoToast';
import { useAhead } from '../lib/ahead';
import { ask, askText, tell } from '../lib/ask';
import { copyBeside } from '../lib/copyFile';
import { nameFailed } from '../lib/fileNames';
import { libName, useAppOn, useDrive, useMyOrg } from '../lib/admin';
import { asHow, lessonRows } from '../lib/lessonMenu';
import { madeRows } from '../lib/madeFrom';
import { canPrint, modeOfItem } from '../lib/lessonMode';
import { copying as copyJob, download, setJob } from '../lib/fileJobs';
import { KIND_LABEL, removeSharedDoc, renameDoc, restoreSharedDoc, useMyDocs, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { archiveUpdate, downloadItem, useArchive, type ArchiveItem } from '../lib/archive';
import { binMedia } from '../media/binMedia';
import { useStars, setStar } from '../lib/stars';
import { lessonStar } from '../lib/starKey';
import { useSharedWithMe, type Share } from '../lib/sharing';
import { fmtTime } from '../lib/sound';
import { NewMedia, type NewKind } from '../media/NewMedia';
import { backToNew } from '../media/returnFocus';
import { FilesArt, RecordingArt, SongArt, SpeechArt, TogetherArt, VideoArt } from '../media/startCards';
import { SHOWS, fileMedia, keepShow, lineOf, projectLength, projectLine, projectWords, showNow, useClassScripts, useVideoProjects, type Show } from '../media/mediaList';
import { removeProject, saveProject, type SavedProject } from '../video/library';
import { useLibrary, type LibDoc } from '../lib/library';
import { useClassLessons, type ClassLesson } from '../lib/classFiles';
import { KIND_LABEL as LESSON_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { KindTile } from '../components/LessonModeSwitch';
import { cardsIn, firstIn } from '../lib/flash';
import { FilePreview, ago } from './FilesHome';
import { pageOfFile, pageOfLesson } from '../components/LessonPage';
import type { CardLesson } from '../lib/lessonPages';
import { LessonGames } from '../startPages/LessonGames';
import { MakeRow, type MakeCard } from '../startPages/MakeRow';
import { BlankPage, GameWorld, UploadPage } from '../startPages/Preview';
import { WordFiles, type WordFile } from '../collab/word/WordFiles';
import { JoinPdfs, PdfDrop, PdfPicture, usePdfMaking, usePdfPages } from '../pdf/PdfList';
import { TemplateBrowser } from '../startPages/TemplateBrowser';
import { APP_COLOUR, TEMPLATES } from '../startPages/catalogue';
import { TOOL_COLOURS } from '../components/suiteIcons';
import { setStartPrefs, useStartPrefs } from '../startPages/prefs';
import { readyIn } from '../minigames/kinds';
import { sureOfSamples } from '../minigames/samples';
import { miniGroup, miniGroups, miniName, type MiniGroup } from '../minigames/model';
import { PlayWays } from '../components/PlayWays';
import { waysOfMini } from '../lib/playWays';
import { worldOf } from '../minigames/worlds';
import { asksFirst, makeLabel, useMake } from '../startPages/useMake';
import type { StartTemplate } from '../startPages/types';
import { schoolToClass } from '../lib/newFileMenu';
import { addName, FEEDBACK_WORD, isFeedback, standsAlone, usedLine, type ToolKind } from '../tools/model';
import { feedbackWays, FeedbackStart, LateToCheck, useToCheck } from '../feedback/FeedbackStart';
import { newsIsIn, useToolNews } from '../tools/news';
import { AddToLesson } from '../tools/AddToLesson';
import { AddDoc, AddMedia, AddSchoolFile } from '../beside/Adds';
import { newsOf, stateLine, useMySurveys } from '../surveys/store';
import './app-files.css';
const RecordTogether = lazy(() => import('./StudioSession').then((m) => ({ default: m.RecordTogether })));
const ShareDialog = lazy(() => import('./DocPage').then((m) => ({ default: m.ShareDialog })));
const ShareMedia = lazy(() => import('../components/ShareDialog').then((m) => ({ default: (p: { item: ArchiveItem; onClose: () => void }) => <m.ShareDialog what={m.shareOfMedia(p.item)} onClose={p.onClose} /> })));
const CopyToClass = lazy(() => import('../lessons/LessonFile').then((m) => ({ default: m.CopyToClass })));

// Lessons, Collab, Reading Journal, PDF and Media Editor as apps of their own, the way Docs and Slides are
// apps in Google's suite as well as being in Drive: each lists the teacher's own files of that
// kind (with those that live in a class), the ones shared with them, the ones in their organisation's library, and the starred ones.
// Lessons, Collab, PDF, Minigames and Media Editor start with a row of things to make (src/startPages): blank, then templates.

export type AppKey = 'lessons' | 'collab' | 'reading' | 'pdf' | 'media' | 'minigames' | 'surveys' | ToolApp;
/** The extra tools. AI Language Feedback makes three kinds of task; the others make one kind of file each. */
type ToolApp = 'feedback' | 'flashcards';
type OneTool = Exclude<ToolApp, 'feedback'>;
type Tab = 'recent' | 'mine' | 'shared' | 'library' | 'starred';
type Sort = { by: 'name' | 'where' | 'length' | 'who' | 'at'; up: boolean };
type Entry = { id: string; star: string; title: string; kind: FileKind; who: string; where?: string; at: number; to: string; doc?: SharedDoc; lesson?: KindKey; cls?: ClassLesson; /** A lesson in a class of your own. */ inClass?: { classId: string; itemId: string }; /** A class lesson's first page. */ page?: CardLesson; media?: Media };
// Media Editor's rows: a recording or a finished video (item), or a video being made (project).
type Media = { is: 'audio' | 'video'; line: string; length: number; words: string; item?: ArchiveItem; project?: SavedProject };

const APP: Record<AppKey, { name: string; kinds: DocKind[]; color: string; empty: string }> = {
  lessons: { name: 'Lessons', kinds: ['lesson'], color: APP_COLOUR.lessons, empty: 'Choose New lesson to start your first one.' },
  collab: { name: 'Collab', kinds: ['doc'], color: APP_COLOUR.collab, empty: 'Choose New document to start your first one.' },
  reading: { name: 'Reading Journal', kinds: ['pd'], color: '#4d6b8a', empty: 'Keep notes and citations for the books and articles you read. Choose New Reading Journal to start one.' },
  pdf: { name: 'PDF', kinds: ['pdf'], color: APP_COLOUR.pdf, empty: 'Upload a PDF to start.' },
  minigames: { name: 'Minigames', kinds: ['minigame'], color: APP_COLOUR.minigames, empty: 'Choose New minigame to make your first one.' },
  surveys: { name: 'Surveys', kinds: ['survey'], color: APP_COLOUR.surveys, empty: 'Choose New survey to make your first one.' },
  flashcards: { name: 'Flashcards', kinds: ['flash'], color: APP_COLOUR.flashcards, empty: 'Choose an option above to start your first set.' },
  feedback: { name: 'AI Language Feedback', kinds: ['write', 'talk', 'say'], color: TOOL_COLOURS.feedback, empty: 'Make a writing or speaking task above. This list will show how many answers you still have to check.' },
  media: { name: 'Media Editor', kinds: [], color: '#3f7a50', empty: 'Choose New to make your first recording or video.' },
};
// The box on the page only narrows the list; the one in the bar looks everywhere.
const FILTER: Record<AppKey, string> = { lessons: 'Filter these lessons', collab: 'Filter these documents', reading: 'Filter these journals', pdf: 'Filter these PDFs', minigames: 'Filter these minigames', surveys: 'Filter these surveys', flashcards: 'Filter these sets', feedback: 'Filter these tasks', media: 'Filter this list' };
const MINE: Record<AppKey, string> = { lessons: 'My lessons', collab: 'My documents', reading: 'My journals', pdf: 'My PDFs', minigames: 'My minigames', surveys: 'My surveys', flashcards: 'My sets', feedback: 'My tasks', media: 'My Files' };
const MAKE: Record<Exclude<AppKey, 'reading'>, string> = { lessons: 'Make a lesson', collab: 'Make a document', pdf: 'Start a PDF', minigames: 'Make a minigame', surveys: 'Make a survey', flashcards: 'Make a set of cards', feedback: 'Ready-made tasks', media: 'Make a recording or a video' };
/** Media Editor's ways to start, in the New menu. */
const WAY_ICON: Record<string, string> = { recording: 'mic', video: 'video', speech: 'announce', song: 'music', together: 'groups' };
/** Extra tools: what is in one file, the blank card, and what the ready-made ones are called. */
const TOOLS: Record<OneTool, { kind: ToolKind | 'flash'; make: string; blank: [string, string] }> = {
  flashcards: { kind: 'flash', make: 'New set', blank: ['Blank set', 'Type, paste a list or use AI'] },
};
/** AI Language Feedback's two parts, for the ready-made tasks and the list (/language-feedback?show=speaking). */
type Part = 'write' | 'speak';
const PARTS: { k: Part; name: string; param: string }[] = [{ k: 'write', name: 'Writing', param: 'writing' }, { k: 'speak', name: 'Speaking', param: 'speaking' }];
/** Each part's ready-made tasks. All has some of each at the start, as only one line of them shows. */
const SPEAK = [...TEMPLATES.talks, ...TEMPLATES.pronunciation], MIX = [TEMPLATES.writing, TEMPLATES.talks, TEMPLATES.pronunciation] as StartTemplate[][];
const readyMade: Record<Part | 'all', StartTemplate[]> = { write: TEMPLATES.writing, speak: SPEAK, all: Array.from({ length: Math.max(...MIX.map((x) => x.length)) }, (_, i) => MIX.flatMap((x) => x[i] ?? [])).flat() };
const partOf = (kind: string): Part => (kind === 'write' ? 'write' : 'speak');
const NONE: Entry[] = [];
const ms = (d: SharedDoc) => d.updatedAt?.toMillis?.() ?? 0;
const full = (t: number) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
/** Where a file is, when it isn't simply in the teacher's files. */
const whereOf = (e: Entry) => e.where ?? (e.doc?.path ? e.doc.path.split('/').at(-1)! : '');
const words = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true });

const NO_LESSONS: ClassLesson[] = [];

export function AppFiles({ app }: { app: AppKey }) {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const a = APP[app];
  const tool = app in TOOLS ? TOOLS[app as OneTool] : null, language = app === 'feedback', extra = !!tool || language;
  const { mine, withMe, failed, retry } = useMyDocs(uid || undefined);
  const archive = useArchive(app === 'media' ? uid : null, true);
  const projects = useVideoProjects(app === 'media' ? uid : null);
  const shares = useSharedWithMe(app === 'media' ? uid : undefined);
  const [params, setParams] = useSearchParams();
  const show = showNow(params.get('show'));
  const choose = (k: Show) => {
    keepShow(k);
    const next = new URLSearchParams(params), at = SHOWS.find((x) => x.k === k)!.param;
    if (at) next.set('show', at); else next.delete('show');
    setParams(next, { replace: true });
  };
  const part = PARTS.find((x) => x.param === params.get('show'))?.k ?? 'all', [everyReady, setEveryReady] = useState(false);
  const choosePart = (k: string) => { const next = new URLSearchParams(params), at = PARTS.find((x) => x.k === k)?.param; if (at) next.set('show', at); else next.delete('show'); setParams(next, { replace: true }); };
  // Documents and slides written inside a class's lessons live with the class, not in your files.
  const { lib } = useLibrary(app === 'collab' ? uid : undefined);
  // Lessons made in a class live with the class too, and go with it while Classes is off for this teacher.
  const withClasses = useAppOn()('classes');
  const [copying, setCopying] = useState<Entry | null>(null);
  const [copied, setCopied] = useState(0);
  const fromClasses = useClassLessons(app === 'lessons' ? uid : undefined, copied);
  const inClass = withClasses ? fromClasses.list : NO_LESSONS, classWithMe = withClasses ? fromClasses.withMe : NO_LESSONS;
  const org = useMyOrg();
  const drives = useDrive(org);
  const stars = useStars(uid);
  const [tab, setTab] = useState<Tab>(extra ? 'mine' : 'recent');
  const [gameGroup, setGameGroup] = useState<MiniGroup>('words'), wanted = params.get('game');
  // A game found in Search: the kind it belongs to is open.
  useEffect(() => { if (app !== 'minigames' || !wanted) return; setGameGroup(miniGroup(wanted)); if (onPhone()) setMakeOpen(true); }, [app, wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState('');
  // Newest change first until a heading is chosen; starred files keep the order they were starred in.
  const [sort, setSort] = useState<Sort | null>(null);
  const { view: asked, folded } = useStartPrefs(), handheld = usePhone(), view = handheld ? 'list' : asked;
  const [makeOpen, setMakeOpen] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [sharing, setSharing] = useState<SharedDoc | null>(null);
  const [sharingMedia, setSharingMedia] = useState<ArchiveItem | null>(null);
  const [adding, setAdding] = useState<SharedDoc | null>(null);
  const [placing, setPlacing] = useState<SharedDoc | null>(null);
  const [placingMedia, setPlacingMedia] = useState<ArchiveItem | null>(null);
  const toolNews = useToolNews(language ? mine : null);
  const starter = useMake(), sent = useMySurveys(app === 'surveys' ? uid : undefined);
  const blankOf = (kind: ToolKind | 'flash') => (kind === 'flash' ? starter.blankCards() : starter.blankTool(kind));
  const [making, setMaking] = useState<'ask' | 'together' | null>(null);
  const offline = useOfflineGame();
  const busy = offline.making ? MAKING_GAME : '';
  const open = useOpenFile();
  const pdfs = usePdfMaking(starter);
  const scripts = useClassScripts(archive, !!q.trim());
  const inLib = useMemo(() => new Set((drives ?? []).map((f) => f.id)), [drives]);

  const lists = useMemo(() => {
    const ofDoc = (d: SharedDoc): Entry => ({ id: d.id, star: d.id, title: d.title, kind: d.kind as FileKind, who: d.owner === uid ? '' : d.ownerName, at: ms(d), to: `/doc/${d.id}`, doc: d, ...(d.kind === 'lesson' ? { lesson: kindOfItem({ type: d.ltype, mode: d.mode }) } : {}) });
    const ofLesson = (l: ClassLesson): Entry => ({ id: lessonStar(l.classId, l.itemId), star: lessonStar(l.classId, l.itemId), title: l.title, kind: 'lesson', who: l.owner ?? '', where: l.topic ? `${l.className}, ${l.topic}` : l.className, at: l.at, to: `/class/${l.classId}/lesson/${l.itemId}`, lesson: kindOfItem(l), cls: l, page: pageOfLesson(l), ...(l.shared ? {} : { inClass: { classId: l.classId, itemId: l.itemId } }) });
    const ofItem = (r: ArchiveItem): Entry => {
      const is = r.kind as 'audio' | 'video';
      return { id: 'a:' + r.id, star: 'a:' + r.id, title: r.name, kind: is, who: '', at: r.updatedAt ?? r.createdAt, to: !r.home || r.link ? `/my-files?show=files&q=${encodeURIComponent(r.name)}` : is === 'audio' ? `/media/recording/${r.id}` : `/media/video/file-${r.id}`, media: { is, line: lineOf(r), length: r.duration ?? 0, words: (r.script ?? []).map((l) => l.text).join(' '), item: r } };
    };
    const ofProject = (p: SavedProject): Entry => ({ id: 'v:' + p.id, star: 'v:' + p.id, title: p.project.title || 'Video', kind: 'video', who: '', at: p.updatedAt, to: `/media/video/${p.id}`, media: { is: 'video', line: `Being made · ${projectLine(p.project)}`, length: projectLength(p.project), words: projectWords(p.project), project: p } });
    const ofShare = (x: Partial<Share> & { id: string }): Entry => ({ id: 's:' + x.id, star: 's:' + x.id, title: x.title ?? '', kind: x.archive!.kind as FileKind, who: x.ownerName ?? '', at: x.updated || x.at || 0, to: `/s/${x.id}`, media: { is: x.archive!.kind as 'audio' | 'video', line: '', length: x.archive!.duration ?? 0, words: (x.archive!.script ?? []).map((l) => l.text).join(' ') } });
    const ofFile = (d: SharedDoc): Entry => ({ ...ofDoc(d), kind: fileMedia(d)!, media: { is: fileMedia(d)!, line: '', length: 0, words: '' } });
    const ofClass = (d: LibDoc): Entry => ({ id: 'k:' + d.key, star: 'k:' + d.key, title: d.title, kind: d.kind, who: '', where: d.className, at: d.updated, to: `/doc/k/${encodeURIComponent(d.key)}?kind=${d.kind}&t=${encodeURIComponent(d.title)}&c=${encodeURIComponent(d.classId)}&m=edit,suggest,comment` });
    const fit = (d: SharedDoc) => a.kinds.includes(d.kind);
    // A finished video opens the project it was made from (or one of its own, file-…): one row for the two of them.
    const finished = new Set((archive ?? []).flatMap((r) => ['file-' + r.id, ...(r.videoProject && !r.deletedAt ? [r.videoProject] : [])]));
    const own = app === 'media' ? [...(archive ?? []).filter((r) => !r.deletedAt && (r.kind === 'audio' || r.kind === 'video')).map(ofItem), ...(projects ?? []).filter((p) => !finished.has(p.id)).map(ofProject)] : [...(mine ?? []).filter((d) => fit(d) && !(d.folder && inLib.has(d.folder))).map(ofDoc), ...(app === 'collab' ? (lib?.docs ?? []).map(ofClass) : []), ...(app === 'lessons' ? (inClass ?? []).map(ofLesson) : [])];
    const shared = app === 'media' ? (shares ?? []).filter((x) => x.kind === 'media' && (x.archive?.kind === 'audio' || x.archive?.kind === 'video')).map(ofShare) : [...(withMe ?? []).filter((d) => fit(d) && !(d.folder && inLib.has(d.folder))).map(ofDoc), ...(app === 'lessons' ? classWithMe.map(ofLesson) : [])];
    const inFolders = [...(mine ?? []), ...(withMe ?? [])].filter((d) => !!d.folder && inLib.has(d.folder));
    const library = app === 'media' ? inFolders.filter(fileMedia).map(ofFile) : inFolders.filter(fit).map(ofDoc);
    const every = new Map([...own, ...shared, ...library].map((e) => [e.star, e]));
    const starred = Object.entries(stars)
      .sort((x, y) => y[1] - x[1])
      .map(([k]) => every.get(k))
      .filter((e): e is Entry => !!e);
    const by = (l: Entry[]) => l.sort((x, y) => y.at - x.at);
    return { recent: by([...every.values()]), mine: by(own), shared: by(shared), library: by(library), starred };
  }, [mine, withMe, archive, projects, shares, lib, inClass, classWithMe, stars, inLib, a, app, uid]);

  const loading = app === 'media' ? archive === null || projects === null || (tab === 'shared' && shares === null) : mine === null || withMe === null || ((tab === 'mine' || tab === 'recent') && !lists[tab].length && ((app === 'collab' && lib === null) || (app === 'lessons' && inClass === null)));
  const s = q.trim().toLowerCase();
  const kindWord = (e: Entry) => (e.lesson ? LESSON_LABEL[e.lesson] : e.media ? (e.media.is === 'video' ? 'Video' : 'Recording') : e.doc?.mini ? miniName(e.doc.mini.game) : language && isFeedback(e.kind) ? FEEDBACK_WORD[e.kind] : KIND_LABEL[e.kind as DocKind]);
  const pageCounts = usePdfPages(app === 'pdf' ? lists[tab] : NONE);
  const wordsIn = (e: Entry) => (e.doc?.mini ? readyIn(e.doc.mini) : e.doc?.kind === 'flash' ? cardsIn(e.doc) : pageCounts[e.id] ? `${pageCounts[e.id]} ${pageCounts[e.id] === 1 ? 'page' : 'pages'}` : '');
  const wordsOf = (e: Entry) => (e.media ? `${e.media.words} ${e.media.item ? scripts[e.media.item.id] ?? '' : ''}` : '');
  // A new name shows at once, and so does a file that was deleted; if it can't be kept, it is back as it was (lib/ahead.ts, as in My Files).
  const instant = useAhead();
  const now = instant.steps.reduce((l, step) => l.flatMap((e) => { const c = step.files?.[e.id]; return c?.gone ? [] : c?.name ? [{ ...e, title: c.name }] : [e]; }), lists[tab]);
  const found = now.filter((e) => !s || `${e.title} ${e.who} ${e.where ?? ''} ${e.lesson ? LESSON_LABEL[e.lesson] : ''} ${wordsOf(e)}`.toLowerCase().includes(s));
  const listed = app === 'media' && show !== 'all' ? found.filter((e) => e.media?.is === show) : language && part !== 'all' ? found.filter((e) => partOf(e.kind) === part) : found;
  /** Whether your own survey is open, and how many have answered. */
  const surveyLine = (e: Entry) => (app === 'surveys' && e.doc?.owner === uid ? stateLine(sent[e.doc.id]) : '');
  const whereText = (e: Entry) => app === 'surveys' ? surveyLine(e) : extra && e.doc ? (e.doc.owner === uid ? toolNews[e.doc.id]?.line || (tool?.kind === 'flash' && !Object.keys(e.doc.used ?? {}).length ? '' : usedLine(e.doc.used)) : '') : whereOf(e) || (e.doc && e.doc.owner === uid ? 'My Files' : '');
  const cell = (e: Entry) => (sort!.by === 'name' ? e.title : sort!.by === 'where' ? (extra || app === 'surveys' ? whereText(e) : whereOf(e)) : e.who);
  // A missing place or owner goes last, whichever way round.
  const shown = !sort ? listed : [...listed].sort((x, y) => {
    const [a1, b1] = sort.by === 'at' || sort.by === 'length' ? ['', ''] : [cell(x), cell(y)];
    const c = sort.by === 'at' ? x.at - y.at : sort.by === 'length' ? (x.media?.length ?? 0) - (y.media?.length ?? 0) : !a1 || !b1 ? 0 : words.compare(a1, b1);
    return a1 !== b1 && (!a1 || !b1) ? (a1 ? -1 : 1) : (sort.up ? c : -c) || y.at - x.at;
  });
  const picks = usePicks(shown.map((e) => e.id), (k, ev) => { const e = shown.find((x) => x.id === k); if (e) open(e.to, ev); });
  const picked = shown.filter((e) => picks.sel.has(e.id)), one = picked.length === 1 ? picked[0] : null;
  useEffect(() => picks.clear(), [tab, q, view, app]);
  const sortBy = (by: Sort['by']) => setSort((o) => (o?.by === by ? { by, up: !o.up } : { by, up: by !== 'at' }));
  const tabs: [Tab, string][] = [
    ...(extra ? [] : ([['recent', 'Recent']] as [Tab, string][])),
    ['mine', MINE[app]],
    ['shared', 'Shared with me'],
    ...(org ? ([['library', libName(org)]] as [Tab, string][]) : []),
    ['starred', 'Starred'],
  ];
  const TAB_D: Record<Tab, string> = {
    recent: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.3l3 1.8',
    mine: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6',
    shared: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2',
    library: 'M4 4.5h3.5v15H4zM9.5 4.5H13v15H9.5zM15 5.2l3.3-.9 3.2 14.5-3.3.8z',
    starred: 'M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z',
  };

  const news: { label: string; run: (el: HTMLElement) => void; menu?: boolean }[] =
    app === 'lessons'
      ? [{ label: 'New lesson', menu: true, run: starter.blankLesson }]
      : app === 'collab'
      ? [
          { label: 'New document', run: starter.blankDoc },
        ]
      : app === 'surveys'
      ? [{ label: 'New survey', run: () => starter.blank('survey') }]
      : app === 'reading'
        ? [{ label: 'New Reading Journal', run: () => starter.blank('pd') }]
          : app === 'pdf'
          ? [{ label: 'New PDF', menu: true, run: (el) => openMenuAt(el, pdfs.menu) }]
          : app === 'minigames'
          ? [{ label: 'New minigame', menu: true, run: (el) => openMenuAt(el, miniGroups().flatMap((s, _, all) => s.games.map((g, i): MenuItem => ({ label: g.name, drawn: <span className="mk-gamepic"><GameWorld game={g.k} /></span>, about: <PlayWays ways={waysOfMini(g.k)} />, group: i || all.length < 2 ? undefined : s.name, onClick: () => starter.blankMini(g.k) })))) }]
          : [
              // With the ways to start on the page, the button is the same list as a menu. Hidden, it asks what to make.
              folded.media ? { label: 'New', run: () => setMaking('ask') } : { label: 'New', menu: true, run: (el) => openMenuAt(el, cards.map((c): MenuItem => ({ label: c.name, icon: WAY_ICON[c.id], onClick: () => c.onPick(el) }))) },
            ];
  // An extra tool's blank card is always in its row, so the button is there only when the row is hidden.
  if (extra) news.splice(0, news.length, ...(tool && folded[app] ? [{ label: tool.make, run: () => blankOf(tool.kind) }] : []));

  const makeMedia = (k: NewKind) => {
    if (k === 'together') return setMaking('together');
    setMaking(null);
    open(k === 'video' ? '/media/video/new' : '/media/recording/new');
  };

  const go = useNavigate(), here = useLocation(), record = () => go('/media/recording/new', { state: { from: placeOf(here), record: true } });

  const soundFile = useRef<HTMLInputElement>(null), wordFile = useRef<HTMLInputElement>(null), [wordFiles, setWordFiles] = useState<WordFile[]>([]);
  const uploadSound = async (f: File) => {
    setMakeOpen(false); showToast(`Putting “${f.name}” in My Files…`);
    try {
      const { keepFile } = await import('../media/phone/takes'), k = await keepFile(uid, f);
      go(recordingEditorUrl('user:' + uid, k.mediaId, k.archiveId), { state: { from: placeOf(here), quiet: true } });
    } catch (e) { console.warn(e); showToast(`We couldn’t use “${f.name}”. Check that the file has sound in it and try again.`); }
  };

  // The row at the top: blank first, then what is ready to change. Media Editor's are ways to start.
  const starts = app === 'media' || app === 'reading' || app === 'feedback' ? null : app;
  const gameCard = (g: ReturnType<typeof miniGroups>[number]['games'][number]): MakeCard => ({ id: g.k, name: g.name, about: g.line, keep: true, under: <PlayWays ways={waysOfMini(g.k)} />, art: <GameWorld game={g.k} />, onPick: () => starter.blankMini(g.k) });
  const cards: MakeCard[] = app === 'media' ? [
    handheld ? { id: 'recording', name: 'Record', about: 'Your voice, kept in My Files', art: <RecordingArt />, onPick: record } : { id: 'recording', name: 'Blank recording', about: 'Record your voice or add sounds', art: <RecordingArt />, onPick: () => makeMedia('recording') },
    { id: 'video', name: 'Blank video', about: 'Pictures, video, sound and captions', art: <VideoArt />, onPick: () => makeMedia('video') },
    { id: 'speech', name: 'Make a listening', about: 'AI writes a script and reads it aloud', art: <SpeechArt />, onPick: () => openMaker('listening', { into: 'files', classId: `user:${uid}` }) },
    { id: 'song', name: 'Make a song', about: 'AI writes lyrics and sings them', art: <SongArt />, onPick: () => openMaker('song', { into: 'files', classId: `user:${uid}` }) },
    ...(handheld ? [{ id: 'upload', name: 'Upload a sound', about: 'From this phone, with a script', art: <FilesArt />, onPick: () => soundFile.current?.click() } satisfies MakeCard] : []),
    { id: 'together', name: 'Record together', about: 'On a call with colleagues', art: <TogetherArt />, onPick: () => makeMedia('together') },
  ] : language ? readyMade[part].map((t) => ({ ...starter.card(t), keep: part !== 'all' || everyReady })) : !starts ? [] : tool ? [
    { id: 'new', name: tool.blank[0], about: tool.blank[1], art: <BlankPage />, onPick: () => blankOf(tool.kind) },
    ...(TEMPLATES[starts] as StartTemplate[]).map((t) => starter.card(t)),
  ] : starts === 'pdf' ? pdfs.cards : starts === 'minigames' ? [
    ...(miniGroups().find((g) => g.k === gameGroup)?.games ?? []).map(gameCard),
    ...TEMPLATES.minigames.filter((t) => miniGroup(t.game) === gameGroup).map((t) => starter.card(t)),
  ] : [
    starts === 'lessons' ? { id: 'new', name: 'Blank lesson', about: 'Start from nothing', art: <BlankPage />, menu: true, onPick: starter.blankLesson }
      : starts === 'surveys' ? { id: 'new', name: 'Blank survey', about: 'Write your own questions', art: <BlankPage />, onPick: () => starter.blank('survey') }
      : { id: 'new', name: 'Blank document', about: 'Start from nothing', art: <BlankPage />, onPick: starter.blankDoc },
    ...(starts === 'collab' ? [{ id: 'word', name: 'Open a Word file', about: 'It becomes a Collab document', art: <UploadPage />, onPick: () => wordFile.current?.click() } satisfies MakeCard] : []),
    ...(TEMPLATES[starts] as StartTemplate[]).map((t) => starter.card(t)),
  ];

  // On a phone the files come first, and making one is a button that opens a sheet.
  const sheeted = handheld && (app === 'media' || language || !!starts);
  // Media Editor on a phone is Record and your recordings. Everything else is behind See all.
  const front = handheld && app === 'media' && !params.has('show') && !params.has('all');
  const say = (what: string) => () => void tell(`We couldn’t ${what}. Check your connection and try again.`);
  const remove = (d: SharedDoc) => {
    const step = instant.run({ files: { [d.id]: { gone: true } } }, () => removeSharedDoc(d.id));
    showUndo(`Deleted “${d.title}”.`, () => step.then(() => restoreSharedDoc(d)));
    step.catch(() => { dismissUndo(); say(`delete “${d.title}”`)(); });
  };
  const rename = async (d: SharedDoc) => {
    const name = (await askText('New name', d.title))?.trim();
    if (name && name !== d.title) await instant.run({ files: { [d.id]: { name } } }, () => renameDoc(d.id, name)).catch((e) => void tell(nameFailed(e)));
  };
  const copy = (d: SharedDoc) => void copyJob(d.title, () => copyBeside(d, { uid, name: user?.displayName || 'Teacher' }), (id, job) => setJob(job, { open: () => open(`/doc/${id}`) }));
  const renameMedia = async (e: Entry) => {
    const { item, project } = e.media!, was = e.title;
    const name = (await askText(e.media!.is === 'video' ? 'Name the video' : 'Name the recording', was, { ok: 'Rename' }))?.trim();
    if (!name || name === was) return;
    try {
      if (item) await archiveUpdate(uid, item, { name });
      else if (project) await saveProject(uid, project.id, { ...project.project, title: name.slice(0, 160) });
    } catch (e) { void tell(nameFailed(e)); }
  };
  // Deleting: a recording or a finished video goes to My Files' recycle bin, with Undo. When lessons use
  // it, they are named first. A video being made has no bin, so it always asks.
  const removeMedia = async (e: Entry) => {
    const { item, project, is } = e.media!, ok = is === 'video' ? 'Delete video' : 'Delete recording';
    try {
      if (project) {
        if (await ask(`Delete “${e.title}”? Your unfinished video will be deleted. Any finished video you made from it stays. You can’t undo this.`, { ok, danger: true })) await removeProject(uid, project.id);
        return;
      }
      if (!item) return;
      await binMedia(uid, item, is);
    } catch { void tell(`We couldn’t delete “${e.title}”. Check your connection and try again.`); }
  };
  // A lesson's menu is the one it has everywhere (lib/lessonMenu.ts).
  const lessonMenuOf = (e: Entry, own: boolean): MenuItem[] => {
    const d = e.doc, cls = e.inClass, mine = d && own;
    return lessonRows({
      open: () => open(e.to), newTab: !onPhone() && hasTabs() && (() => void window.open(e.to, '_blank', 'noopener')), [stars[e.star] ? 'unstar' : 'star']: () => void setStar(uid, e.star, !stars[e.star]),
      toClassPage: cls && (() => open(`/class/${cls.classId}`)),
      share: mine && { run: () => setSharing(d), swipe: 'Share' }, fileLink: mine && asHow(fileLinkRows(d)[0]),
      rename: mine && { run: () => void rename(d), hint: hintOf('rename') },
      copy: d && (() => void copy(d)), toClass: d && withClasses && (() => setAdding(d)), toOtherClass: cls && (() => setCopying(e)),
      inFiles: mine && (() => open(`/my-files?show=files${d.path ? '&in=' + encodeURIComponent(d.path) : ''}`)),
      offline: canPrint(modeOfItem(d ?? e.cls)) && (() => void download(`${e.title || 'Lesson'}, for offline`, async (at) => { at(undefined, 'Making the offline lesson…'); const say = await (await import('../offline/export')).downloadOfflineLesson(d ? { doc: d } : { lesson: e.cls }); if (say) void tell(say); })),
      remove: mine && { run: () => remove(d), swipe: 'Delete', hint: hintOf('remove') },
    }, d ? madeRows((fromClasses.list ?? []).filter((l) => l.fromFile === d.id), open) : []);
  };
  const menuFor = (e: Entry): MenuItem[] => {
    const m = e.media, d = m ? undefined : e.doc, own = !!d && d.owner === uid, inLibrary = !!d?.folder && inLib.has(d.folder);
    if (e.kind === 'lesson') return lessonMenuOf(e, own && !inLibrary);
    return [
      { label: 'Open', icon: 'fullscreen', onClick: () => open(e.to) },
      ...(!onPhone() && hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(e.to, '_blank', 'noopener') }] : []),
      { label: stars[e.star] ? 'Remove star' : 'Star', icon: 'star', onClick: () => void setStar(uid, e.star, !stars[e.star]) },
      ...(m?.item || m?.project ? [
        ...(m.item ? [{ label: 'Share…', icon: 'person', swipe: 'Share', onClick: () => setSharingMedia(m.item!) }] : []),
        ...(m.item && withClasses ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => setPlacingMedia(m.item!) }] : []),
        { label: 'Rename', icon: 'rename', hint: hintOf('rename'), onClick: () => void renameMedia(e) },
        ...(m.item ? [{ label: m.item.link ? 'Open the link' : 'Download', icon: m.item.link ? 'link' : 'import', onClick: () => (m.item!.link ? void downloadItem(m.item!) : download(m.item!.name, () => downloadItem(m.item!))) }] : []),
        'sep' as const,
        { label: 'Delete', icon: 'trash', swipe: 'Delete', hint: hintOf('remove'), danger: true, onClick: () => void removeMedia(e) },
      ] : []),
      ...(own && !inLibrary ? [
        { label: d.kind === 'survey' ? 'Send…' : 'Share…', icon: 'person', swipe: d.kind === 'survey' ? 'Send' : 'Share', onClick: () => void (async () => { if (d.kind !== 'minigame' || !d.mini?.sample || (await sureOfSamples(d.mini, 'Share it'))) setSharing(d); })() },
        ...fileLinkRows(d),
        { label: 'Rename', icon: 'rename', hint: hintOf('rename'), onClick: () => void rename(d) },
      ] : []),
      ...(d && d.kind !== 'pd' ? [{ label: 'Make a copy', icon: 'copyall', onClick: () => void copy(d) }] : []),
      ...(d && !own && inLibrary && withClasses && schoolToClass(d) ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => setPlacing(d) }] : []),
      ...(own && withClasses && (extra || ['minigame', 'doc', 'pdf'].includes(d.kind)) ? [{ label: `${addName(d.kind)}…`, icon: standsAlone(d.kind) ? 'classes' : 'plus', onClick: () => (d.kind === 'pdf' ? open(`/doc/${d.id}?add=1`) : setPlacing(d)) }] : []),
      ...(d?.kind === 'minigame' ? [{ label: 'Download offline game', icon: 'import', onClick: () => void offline.download(gameOfFile(d)) }] : []),
      ...(own && !inLibrary ? [
        { label: 'Show in My Files', icon: 'folder', onClick: () => open(`/my-files?show=files${d.path ? '&in=' + encodeURIComponent(d.path) : ''}`) },
        'sep' as const,
        { label: 'Delete', icon: 'trash', swipe: 'Delete', hint: hintOf('remove'), danger: true, onClick: () => remove(d) },
      ] : []),
    ];
  };
  // What several files have in common: a star, and deleting your own.
  const mineToDelete = (e: Entry) => !e.media && !!e.doc && e.doc.owner === uid && !(e.doc.folder && inLib.has(e.doc.folder));
  const removeAll = (list: SharedDoc[]) => (rowsWillMove('[data-sel]'), void Promise.all(list.map((d) => removeSharedDoc(d.id))).then(() => { picks.clear(); showUndo(`Deleted ${list.length} files.`, async () => { for (const d of list) await restoreSharedDoc(d); }); }, say('delete all of those')));
  // F2 and Delete, as in My Files: what the menu of the chosen files offers.
  useShortcutPlace(['start', 'files']);
  const fileKeys = useRef<(e: KeyboardEvent) => void>(() => {});
  fileKeys.current = (e) => {
    const what = pressed(e, 'rename') ? 'Rename' : pressed(e, 'remove') ? 'Delete' : '';
    if (!what || !picked.length || e.defaultPrevented || typingIn(e.target) || covered() || (e.target as Element).closest?.('[role=menu], [role=separator]')) return;
    if (picked.length > 1) { if (what === 'Delete' && picked.every(mineToDelete)) { e.preventDefault(); removeAll(picked.map((x) => x.doc!)); } return; }
    const row = menuFor(picked[0]).find((x) => x !== 'sep' && x.label === what);
    if (row && row !== 'sep') { e.preventDefault(); row.onClick(); }
  };
  useEffect(() => { const key = (e: KeyboardEvent) => fileKeys.current(e); window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, []);
  const allStarred = picked.length > 0 && picked.every((e) => stars[e.star]);
  const filter = app === 'media' ? { list: SHOWS as { k: string; label: string }[], on: show as string, pick: (k: string) => choose(k as Show), of: (e: Entry) => e.media?.is as string }
    : language ? { list: [{ k: 'all', label: 'All' }, ...PARTS.map((x) => ({ k: x.k as string, label: x.name }))], on: part as string, pick: choosePart, of: (e: Entry) => partOf(e.kind) as string } : null;
  // In AI Language Feedback this one choice is for the ready-made tasks and the list, so it stands above both.
  const choice = filter && (
    <span className="seg af-show" role="radiogroup" aria-label="Show">
      {filter.list.map((k, i) => (
        <button key={k.k} type="button" role="radio" aria-checked={filter.on === k.k} tabIndex={filter.on === k.k ? 0 : -1} className={filter.on === k.k ? 'on' : ''} onClick={() => filter.pick(k.k)}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            const to = (i + step + filter.list.length) % filter.list.length;
            filter.pick(filter.list[to].k);
            (e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus();
          }}>
          {k.label}{!language && <> <span className="af-show-n">{found.filter((e) => k.k === 'all' || filter.of(e) === k.k).length}</span></>}
        </button>
      ))}
    </span>
  );
  const toCheck = useToCheck(uid, lists.mine.flatMap((e) => { const waits = toolNews[e.id]?.waits; return waits && isFeedback(e.kind) ? [{ kind: e.kind, waits }] : []; }), language && !failed && newsIsIn(mine, toolNews));
  /** How many of a task's answers wait for the teacher. */
  const due = (e: Entry) => { const news = app === 'surveys' && e.doc?.owner === uid ? newsOf(sent[e.doc.id]) : ''; if (news) return <em className="fbs-n">{news}</em>; const n = toolNews[e.id]?.waits?.n; return n ? <em className="fbs-n">{n} to check</em> : null; };
  const longOf = (e: Entry) => (e.media && e.media.length >= 0.5 ? fmtTime(e.media.length) : '');
  const people = (d?: SharedDoc) => (d && d.owner === uid && d.memberIds?.length ? `Shared with ${d.memberIds.length}` : '');

  const countOf = (k: Tab) => (language && part !== 'all' ? lists[k].filter((e) => partOf(e.kind) === part) : lists[k]).length;

  const buttons = news.map((n, i) => (
    <button key={n.label} type="button" ref={app === 'media' ? backToNew : undefined} className={'btn ' + (i < news.length - 1 ? 'ghost' : 'primary')} disabled={!!busy} aria-haspopup={n.menu ? 'menu' : undefined} onClick={(e) => n.run(e.currentTarget)}>
      {/^New/.test(n.label) ? '+ ' : ''}{n.label}
    </button>
  ));
  const heading = (by: Sort['by'], label: string) => (
    <button type="button" className={sort?.by === by ? 'on' : ''} aria-pressed={sort?.by === by} aria-label={`Sort by ${label.toLowerCase()}${sort?.by === by ? (sort.up ? ', now going up' : ', now going down') : ''}`} onClick={() => sortBy(by)}>
      {label}{sort?.by === by && <Chevron open={sort.up} />}
    </button>
  );
  const star = (e: Entry) => (
    <button type="button" className={'af-star' + (stars[e.star] ? ' on' : '')} aria-pressed={!!stars[e.star]} aria-label={stars[e.star] ? `Remove the star from ${e.title}` : `Star ${e.title}`} data-tip={stars[e.star] ? 'Starred' : 'Star'} onClick={() => void setStar(uid, e.star, !stars[e.star])}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
  const more = (e: Entry) => <button type="button" className="af-more" aria-label={`More for ${e.title}`} aria-haspopup="menu" onClick={(ev) => openMenuAt(ev.currentTarget, picks.several(e.id, menuFor(e)))}><UiIcon name="more" size={18} /></button>;
  const icon = (e: Entry) => (e.lesson ? <KindTile kind={e.lesson} /> : <FileIcon kind={e.kind} size={30} />);
  const preview = (e: Entry) => <FilePreview p={{ kind: e.kind, title: e.title, colour: a.color, img: worldOf(e.doc), word: firstIn(e.doc), page: e.page ?? pageOfFile(e.doc) }} />;
  const things = FILTER[app].replace('Filter these ', '');
  return (
    <div className="shell af-shell" style={{ ['--app' as string]: a.color }}>
      <TopBar {...(extra ? { kicker: <span className="suite-k">Extra tools</span> } : app === 'reading' ? { title: a.name, path: [{ label: 'My Files', to: '/my-files' }] } : {})}><MainNav on="" /></TopBar>
      <PageFrame className="af" label={a.name}>
        <h1 className="sr-only">{a.name}</h1>
        {front ? <PhoneMedia uid={uid} list={archive === null ? null : lists.recent.filter((e) => e.media).map((e) => ({ id: e.id, to: e.to, video: e.media!.is === 'video', name: e.title, who: e.who, long: longOf(e), at: e.at }))} onRecord={record} onMake={() => setMakeOpen(true)} onAll={() => setParams({ all: '1' })} menu={(id) => { const e = lists.recent.find((x) => x.id === id); return e ? menuFor(e) : []; }} /> : <>
        {language && <><FeedbackStart due={toCheck} cards={!sheeted} onMake={(k) => starter.blankTool(k)} onNear={() => starter.near('write')} />
          <div className="fbs-show">{choice}<LateToCheck due={toCheck} /></div></>}
        {sheeted ? <PhoneMain label="Make" onClick={() => setMakeOpen(true)} style={{ ['--pho-on' as string]: a.color }} /> : app !== 'reading' ? (
          <MakeRow app={app} title={MAKE[app]} cards={cards} busy={!!busy} onNear={() => starter.near(APP[app].kinds[0])} across={starts === 'minigames' ? Math.max(...miniGroups().map((g) => g.games.length)) : undefined} kinds={starts === 'minigames' ? { label: 'Kinds of game', list: miniGroups(), on: gameGroup, onPick: (k) => setGameGroup(k as MiniGroup) } : undefined} {...(language ? { things: 'tasks' } : starts ? { more: () => setBrowsing(true) } : { things: 'ways to start' })} actions={language ? part === 'all' && !handheld && !everyReady && <button type="button" className="btn ghost mk-more" onClick={() => setEveryReady(true)}>Show all {cards.length}</button> : buttons.length ? <span className="af-head" data-called={MAKE[app]}>{buttons}</span> : undefined} />
        ) : (
          <header className="af-head">
            <span className="af-grow" />
            {buttons}
          </header>
        )}
        {app === 'minigames' && <LessonGames play={params.get('play') ?? ''} onPlayed={() => setParams({}, { replace: true })} onMake={starter.lessonWithGame} busy={!!busy} />}
        <div className="ma-toolwrap">
        <SelectionBar picks={picks}>
          {one && <BarButton icon="fullscreen" label="Open" onClick={() => open(one.to)} />}
          <BarButton icon="star" label={allStarred ? 'Remove star' : 'Star'} onClick={() => picked.forEach((e) => void setStar(uid, e.star, !allStarred))} />
          {picked.length > 1 && picked.every(mineToDelete) && <BarButton icon="trash" label="Delete" onClick={() => removeAll(picked.map((e) => e.doc!))} />}
          {one && <BarButton icon="more" label="More" menu onClick={(ev) => openMenuAt(ev.currentTarget, menuFor(one))} />}
        </SelectionBar>
        <div className={'af-bar' + (picks.sel.size && !handheld ? ' under' : '')} aria-hidden={(picks.sel.size > 0 && !handheld) || undefined}>
          <span className="af-tabs" role="tablist" aria-label="Which files">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => (setTab(k), setSort(null))}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill={k === 'starred' && tab === k ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={TAB_D[k]} />
                </svg>
                {label}
                {countOf(k) > 0 && <span className="af-n">{countOf(k)}</span>}
              </button>
            ))}
          </span>
          {/* On a phone a few recordings need no filter. */}
          {(!handheld || app !== 'media' || !!q || lists.recent.length > 8) && <FindBox label={FILTER[app]} value={q} onChange={setQ} />}
          {!handheld && <ViewSwitch value={view} onPick={(k) => setStartPrefs({ view: k === 'list' ? 'list' : 'cards' })} />}
        </div>
        </div>
        <PickHow />
        {!language && !loading && (!handheld || show !== 'all' || new Set(lists.recent.map((e) => e.media?.is)).size > 1 || app !== 'media') && choice}
        <span className={'af-busy' + (busy ? ' on' : '')} role="status">{busy}</span>
        {loading ? (
          <Loader label={`Opening ${a.name}`} />
        ) : failed && !shown.length ? (
          <div className="af-empty" role="alert">
            <strong>We couldn’t load your {things}</strong>
            <span className="hint">Check your connection and try again. Your files are safe.</span>
            <button type="button" className="btn ghost" onClick={retry}>Try again</button>
          </div>
        ) : shown.length && view === 'cards' ? (
          <div className="ftile-grid">
            {shown.map((e) => (
              <FileTile key={e.id} id={e.id} name={e.title} className="af-card" picks={picks} to={e.to} menu={() => menuFor(e)} acts={star(e)}
                icon={e.lesson ? <KindTile kind={e.lesson} /> : <FileIcon kind={e.kind} size={20} />}
                preview={app === 'pdf' ? <PdfPicture id={e.id} at={e.at} instead={preview(e)} /> : preview(e)}
                note={[app === 'pdf' ? '' : wordsIn(e), surveyLine(e), e.who ? `From ${e.who}` : '', longOf(e), ago(e.at)].filter(Boolean).join(' · ')} />
            ))}
          </div>
        ) : shown.length ? (
          <div className={'af-table' + (language ? ' is-tasks' : '')}>
            {handheld && <RowSwipe menu={(k) => { const e = shown.find((x) => x.id === k); return e ? menuFor(e) : []; }} />}
            <div className="af-th">{heading('name', 'Name')}{app === 'media' ? heading('length', 'Length') : heading('where', app === 'surveys' ? 'Answers' : extra ? 'Used in' : 'Where')}{heading('who', 'Owner')}{heading('at', 'Changed')}</div>
            <ul className="af-list">
              {shown.map((e) => (
                <li key={e.id} className={'af-row' + (picks.sel.has(e.id) ? ' chosen' : '')} data-sel={e.id} onContextMenu={picks.menu(e.id, (ev) => openMenu(ev, picks.several(e.id, menuFor(e))))}>
                  <FileLink to={e.to} className="af-open" data-main draggable={false} aria-describedby="file-how" {...picks.press(e.id)}>
                    {picks.sel.has(e.id) && <span className="sr-only">Chosen: </span>}
                    {icon(e)}
                    <span className="af-t">
                      <b title={e.title}>{e.title}{handheld && stars[e.star] && <span className="af-starred" role="img" aria-label="Starred"><UiIcon name="star" size={15} /></span>}</b>
                      <span>{!handheld && due(e)}{(handheld ? language ? [isFeedback(e.kind) ? FEEDBACK_WORD[e.kind].split(' · ').at(-1) : ''] : [a.kinds.length > 1 || e.lesson || e.doc?.mini ? kindWord(e) : '', longOf(e), surveyLine(e), e.at ? ago(e.at) : '', wordsIn(e), e.media?.line, people(e.doc)] : [kindWord(e), wordsIn(e), e.media?.line, people(e.doc)]).filter(Boolean).join(' · ')}</span>
                      {handheld && language && <span>{whereText(e)}</span>}
                    </span>
                    {handheld && due(e)}
                    {e.media ? <span className="af-where af-long">{longOf(e) && <><span className="sr-only">Length </span>{longOf(e)}</>}</span> : <span className="af-where">{whereText(e)}</span>}
                    <span className="af-who">{e.who || 'Me'}</span>
                    <span className="af-when" title={full(e.at)}>{e.at ? ago(e.at) : ''}</span>
                  </FileLink>
                  <span className="af-acts">{!handheld && star(e)}{more(e)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="af-empty">
            <span className="af-empty-ico">
              <FileIcon kind={app === 'media' ? (show === 'video' ? 'video' : 'audio') : (a.kinds[0] as FileKind)} size={44} />
            </span>
            {app === 'media' ? <MediaEmpty tab={tab} show={show} searching={!!s} library={libName(org)} onNew={() => (show === 'all' ? setMaking('ask') : makeMedia(show === 'video' ? 'video' : 'recording'))} /> : <>
            <strong>{s ? 'Nothing matches' : tab === 'starred' ? 'Nothing starred yet' : tab === 'shared' ? 'Nothing shared with you yet' : tab === 'library' ? `Nothing in ${libName(org)} yet` : `No ${language && part !== 'all' ? `${part === 'write' ? 'writing' : 'speaking'} ` : ''}${things} yet`}</strong>
            <span className="hint">{s ? 'Try other words, or use Search at the top to look in all your files.' : tab === 'starred' ? 'Star a file to find it here quickly.' : tab === 'shared' ? `When someone shares ${app === 'lessons' ? 'a lesson' : 'a file'} with you, it’ll be here.` : tab === 'library' ? 'Files your organisation’s teachers add there show here.' : a.empty}</span>
            </>}
          </div>
        )}
        </>}
      </PageFrame>
      {app === 'pdf' && <>{pdfs.inputs}<PdfDrop onDrop={pdfs.drop} />{pdfs.joining && <JoinPdfs key={pdfs.joining} photos={pdfs.joining === 'photos'} making={pdfs} onClose={() => pdfs.setJoining('')} />}</>}
      {sheeted && makeOpen && <MakeSheet title={language ? 'Make a task' : MAKE[starts ?? 'media']} colour={a.color} busy={busy} onClose={() => setMakeOpen(false)} ways={language ? feedbackWays((k) => starter.blankTool(k)) : undefined} at={wanted ?? undefined} groups={starts === 'minigames' ? miniGroups().map((g) => ({ name: g.name, cards: g.games.map(gameCard) })) : undefined} cards={language ? readyMade.all.map((t) => starter.card(t)) : starts === 'minigames' ? TEMPLATES.minigames.slice(0, 4).map((t) => starter.card(t)) : tool ? cards : cards.slice(0, starts === 'pdf' ? 5 : app === 'media' ? 6 : 3)} or={starts === 'pdf' || app === 'media' ? 'Or start another way' : 'Or start from a template'} onAll={app === 'media' || language ? undefined : () => setBrowsing(true)} goes={(c) => app === 'media' || starts === 'pdf' && ['new', 'photos', 'join'].includes(c.id)} />}
      {browsing && starts && <TemplateBrowser list={TEMPLATES[starts]} makeLabel={makeLabel} menu={asksFirst} onMake={starter.fromTemplate} onClose={() => setBrowsing(false)} />}
      {sharing && <Suspense fallback={null}><ShareDialog d={sharing} onClose={() => setSharing(null)} /></Suspense>}
      {sharingMedia && <Suspense fallback={null}><ShareMedia item={sharingMedia} onClose={() => setSharingMedia(null)} /></Suspense>}
      {placing && (placing.owner !== uid && !!placing.folder && inLib.has(placing.folder) ? <AddSchoolFile d={placing} school={libName(org)} onClose={() => setPlacing(null)} /> : placing.kind === 'doc' ? <AddDoc d={placing} onClose={() => setPlacing(null)} /> : <AddToLesson d={placing} onClose={() => setPlacing(null)} />)}
      {placingMedia && <AddMedia media={placingMedia} onClose={() => setPlacingMedia(null)} />}
      {copying?.inClass && <CopyDialog kind="lesson" fromClass={copying.inClass.classId} itemId={copying.inClass.itemId} title={copying.title} onClose={() => setCopying(null)} onDone={() => setCopied((n) => n + 1)} />}
      {adding && <Suspense fallback={null}><CopyToClass docId={adding.id} title={adding.title} type={adding.ltype} mode={adding.mode} onClose={() => setAdding(null)} /></Suspense>}
      {making === 'ask' && <NewMedia onPick={makeMedia} onClose={() => setMaking(null)} />}
      <input ref={wordFile} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setMakeOpen(false); setWordFiles([{ f, to: '' }]); } }} />
      <WordFiles files={wordFiles} next={() => setWordFiles([])} me={uid ? { uid, name: user?.displayName || 'Teacher' } : null} make busy={(says) => says && showToast(says)} onMade={(id) => open(`/doc/${id}`)} />
      <input ref={soundFile} type="file" accept="audio/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void uploadSound(f); }} />
      {making === 'together' && <Suspense fallback={null}><RecordTogether onClose={() => setMaking(null)} /></Suspense>}
    </div>
  );
}

// An empty tab of Media Editor says what will appear there and how to fill it.
function MediaEmpty({ tab, show, searching, library, onNew }: { tab: Tab; show: Show; searching: boolean; library: string; onNew: () => void }) {
  const what = show === 'audio' ? 'recordings' : show === 'video' ? 'videos' : 'recordings or videos';
  const one = show === 'audio' ? 'a recording' : show === 'video' ? 'a video' : 'a recording or a video';
  if (searching) return <><strong>Nothing matches</strong><span className="hint">Try other words. We look in titles, scripts and captions.</span></>;
  if (tab === 'starred') return <><strong>No starred {what} yet</strong><span className="hint">Star {one} to find it here quickly.</span></>;
  const files = <Link className="btn" to="/my-files">Open My Files</Link>;
  if (tab === 'shared') return <><strong>No {what} shared with you yet</strong><span className="hint">When a colleague shares {one} with you, it’ll be here. They choose Share… in My Files and add your name.</span>{files}</>;
  if (tab === 'library') return <><strong>No {what} in {library} yet</strong><span className="hint">Sound and video files from the library’s folders show here. To share {one} of your own, choose Share… in My Files.</span>{files}</>;
  return <><strong>No {what} yet</strong><span className="hint">Make a file here or add one to My Files, then use it in any lesson.</span><button type="button" className="btn" onClick={onNew}>{show === 'audio' ? 'Make a recording' : show === 'video' ? 'Make a video' : 'Make a recording or a video'}</button></>;
}
