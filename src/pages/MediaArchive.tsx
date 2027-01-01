import { said } from '../lib/said';
import { hasTabs } from '../lib/useMedia';
import { fileLinkRows } from '../lib/shareLink';
import { makingFile, useMakeFile } from '../lib/useMaking';
import { fetchFilePage, fetchNextPage } from '../lib/fetchAhead';
import { notice } from '../schwa/store';
import { justMade, lessMotion, madeNow } from '../lib/motion';
import { rowsWillMove } from '../lib/rowMotion';
import { WAY_NAMES } from '../../functions/speech/ways.js';
import { hintOf, pressed, useNewHere, useShortcutPlace } from '../lib/shortcuts';
import { FileFacts } from './FileFacts';
import { libraryCopyRows, newFileRows } from '../lib/newFileMenu';
import { worldOf } from '../minigames/worlds';
import { WordPassword } from '../collab/word/Password';
import { DestinationPicker } from '../components/WorkWindows';
import { MoveDialog } from '../components/MoveDialog';
import { showToast, Window } from '../components/Window';
import {useResourceColumns} from '../components/ResizableColumns';
import { FileBin } from './FileBin';
import { useAccount, useSpaceLimit, noteSpace, useMyOrg, useAppOn, useDrive, libName, type DriveFolder } from '../lib/admin';
import { copyBeside, copyFile } from '../lib/copyFile';
import { NSelect } from '../components/Select';
import { newSharedDoc, removeSharedDoc, renameDoc, useMyDocs, KIND_LABEL, ROLES, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { MyFilesRow } from '../startPages/MyFilesRow';
import { SharePeople } from '../components/SharePeople';
import { copiesOfLesson } from '../lib/emailCopies';
import { shareLesson, sendLessonInChat, unshareLesson, useClassLessons, useHandIns, type ClassLesson, type HandIn } from '../lib/classFiles';
import { useDirectory } from '../lib/directory';
import { PhoneMain, PhoneSheet, RowSwipe, usePhone, usePhotos } from '../components/phone';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveDocs, SharedPlace, downloadTask } from './ArchiveLibrary';
import { type LibTask } from '../lib/libtasks';
import { ChainIcon, FolderDetail } from './FolderDetail';
import { ShareDialog, shareOfMedia } from '../components/ShareDialog';
import { standsAlone } from '../tools/model';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { newTab, useOpenFile, type Click } from '../lib/openFile';
import { TopBar, initials } from '../components/TopBar';
import { carry, usePicks } from '../lib/filePicks';
import { BarButton, FileTile, FolderTile, PickBox, PickHow, SelectionBar } from '../components/FileTile';
import { setStar, useStars } from '../lib/stars';
import { lessonStar } from '../lib/starKey';
import { useVideoProjects } from '../media/mediaList';
import type { SavedProject } from '../video/library';
import { Chevron } from '../components/Chevron';
import { FindBox, ViewSwitch, type FilesView } from '../components/FilesBar';
import { firstIn } from '../lib/flash';
import { FileFilters, FilterSheet, ORDERS, FilePreview, HomeView, SpaceBox, ago, ahead, changedSince, type Changed, type HomeFile, type HomeFolder } from './FilesHome';
import { pageOfFile, pageOfLesson } from '../components/LessonPage';
import { theme } from '../lib/themes';
import { kindColour } from '../components/FileIcon';
import { MainNav } from './ColleaguesPage';
import { UiIcon } from '../components/UiIcon';
import { Loader } from '../components/Loader';
import { useAuth } from '../lib/auth';
import { arrayRemove, arrayUnion, deleteField, doc as fsDoc, onSnapshot as fsSnap, updateDoc as fsUpdate } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addFolder, archiveRemove, archiveUpdate, downloadItem, downloadZip, findUses, formatBytes, inTree, leafOf, parentOf, removeFolderMarks, itemRef, moveFolderMarks, useArchive, useFolders, type ArchiveItem } from '../lib/archive';
import { nameFailed, readNamesAhead } from '../lib/fileNames';
import { spaceOf, spaceParts } from '../lib/spaceParts';
import { makeFolder } from '../lib/newFolder';
import { useMyShares } from '../lib/sharing';
import { CopyDialog } from '../components/CopyDialog';
import { asHow, lessonRows } from '../lib/lessonMenu';
import { madeRows } from '../lib/madeFrom';
import { openMenu, openMenuAt, openNext, type MenuItem } from '../components/ContextMenu';
import { useImageSrc } from '../lib/imageSrc';
import { MediaPlayer } from '../media/Player';
import { recordingEditorUrl } from '../lib/recordingScript';
import { fmtTime } from '../lib/sound';
import type { MediaTab } from '../media/MediaDialog';
import { openMaker } from '../media/make/maker';
import { MAX_FILE, downloadAnyFile, extOf, saveStart, type InLine } from '../lib/fileStore';
import { FileIcon, FolderIcon } from '../components/FileIcon';
import { ask, askText, tell } from '../lib/ask';
import { dismissUndo, showUndo } from '../components/UndoToast';
import { kindLabel } from '../lib/itemKind';
import { canPrint, modeOfItem, storedModeOf, MODE_LABEL, type LessonMode } from '../lib/lessonMode';
import { CantDownload, Stopped, leftOutLine, leftOutTitle, opensAlone, uploadEach, uploadKind } from '../lib/uploadPlan';
import { inOrder, oneByOne } from '../lib/atOnce';
import { addJobs, copying, download, dropJob, jobOf, setJob } from '../lib/fileJobs';
import { pageOf, pdfJob, type MadePdf } from '../lib/pdfJob';
import { PdfPreview } from '../components/PdfPreview';
import { aheadOf, foldersAhead, useAhead } from '../lib/ahead';
import { normalFileName, placeNamedFiles } from '../lib/fileNames';
import { saveUpload } from '../lib/uploadToFiles';
import { savedQ } from '../lib/audioEncode';
import type { PicQuality } from '../lib/picturePrepare';
import { isImageFile, openPictures, pictureOfDoc, pictureOfHandIn, pictureOfItem } from '../lib/pictures';
import { later } from '../components/later';
const DocShareDialog = later(() => import('./DocPage').then((m) => m.ShareDialog));
const MediaDialog = later(() => import('../media/MediaDialog').then((m) => m.MediaDialog));
const RecordTogether = later(() => import('./StudioSession').then((m) => m.RecordTogether));
const TaskDetail = later(() => import('./LibraryParts').then((m) => m.TaskDetail));
const TaskWindow = later(() => import('./LibraryParts').then((m) => m.TaskWindow));
const WorksheetDialog = later(() => import('../components/WorksheetDialog').then((m) => m.WorksheetDialog));

const AddFile = lazy(() => import('../beside/Adds').then((m) => ({ default: m.AddFile })));
const CopyToClass = lazy(() => import('../lessons/LessonFile').then((m) => ({ default: m.CopyToClass })));
const FolderPane = lazy(() => import('./LibraryPage').then((m) => ({ default: m.FolderPane })));

// The resources library: pictures, sounds, videos and tasks the teacher keeps, in folders, to use
// in any lesson. Works like a folder on a computer: tiles, a list or a timeline; click to choose,
// double-click to open (src/lib/filePicks.ts), drag a box to choose several, drag onto a folder to move,
// right-click for more, type over a name to rename it. Details, on the right, says more about it.

const KINDS = [
  { k: 'image', label: 'Pictures', icon: 'picture' },
  { k: 'audio', label: 'Recordings', icon: 'music' },
  { k: 'video', label: 'Videos', icon: 'video' },
] as const;
type Kind = 'game' | 'minigame' | 'survey' | 'map' | 'chart' | 'talk' | 'write' | 'say' | 'image' | 'audio' | 'video' | 'task' | 'lesson' | 'doc' | 'slides' | 'flash' | 'pd' | 'pdf' | 'storyboard' | 'file';
const ALL_KINDS: { k: Kind; label: string }[] = [{ k: 'game', label: 'Games' }, { k: 'lesson', label: 'Lessons' }, { k: 'doc', label: 'Collab documents' }, { k: 'flash', label: 'Flashcards' }, { k: 'minigame', label: 'Minigames' }, { k: 'survey', label: 'Surveys' }, { k: 'write', label: 'Writing tasks' }, { k: 'map', label: 'Maps' }, { k: 'chart', label: 'Charts' }, { k: 'talk', label: 'AI conversations' }, { k: 'say', label: 'Pronunciation practices' }, { k: 'pd', label: 'Reading Journal' }, { k: 'pdf', label: 'PDFs' }, ...KINDS.map((k) => ({ k: k.k as Kind, label: k.label })), { k: 'file', label: 'Other files' }];
type Sort = 'new' | 'name' | 'size' | 'type';
type Group = 'none' | 'type';
type View = 'icons' | 'list' | 'time';
const MOVE = 'application/x-ll-media';
const monthOf = (t: number) => (t ? said(t, { month: 'long', year: 'numeric' }) : 'Earlier');
const dayOf = (t: number) => (t ? said(t, { day: 'numeric', month: 'short' }) : '');
const nItems = (n: number) => (n === 1 ? '1 item' : `${n} items`);
const kindName = (k: string) => ({ game: 'Game', minigame: 'Minigame', survey: 'Survey', map: 'Map', chart: 'Chart', talk: 'AI conversation', write: 'Writing task', say: 'Pronunciation practice', image: 'Picture', video: 'Video', task: 'Task', audio: 'Recording', lesson: 'Lesson', doc: 'Collab document', pdf: 'PDF', slides: 'Slides', flash: 'Flashcards', pd: 'Reading Journal' })[k] ?? 'File';
const ORDER: Record<Kind, number> = { game: 4.5, minigame: 4.6, survey: 4.65, write: 4.7, map: 4.8, chart: 4.85, talk: 4.9, say: 4.95, lesson: 0, task: 1, doc: 2, slides: 3, flash: 4, pd: 5, pdf: 6, storyboard: 7, image: 8, audio: 9, video: 10, file: 11 };


// One thing in the library, whatever it is.
type Entry = { key: string; kind: Kind; name: string; folder: string; at: number; size: number; item?: ArchiveItem; task?: LibTask; doc?: SharedDoc; cls?: ClassLesson; hand?: HandIn; project?: SavedProject; foreign?: boolean };
// What belongs to a class, to Media Editor or to a colleague is opened here, but moved, renamed and deleted where it lives.
const fixed = (e: Entry) => !!(e.cls || e.hand || e.project || e.foreign);
const canDownload = (e: Entry) => !e.hand && !e.project && !e.foreign;
// The same star in every app: what this file is called in the apps’ own lists (AppFiles.tsx).
const appStar = (e: Entry) => (e.doc ? e.doc.id : e.cls ? lessonStar(e.cls.classId, e.cls.itemId) : e.item ? 'a:' + e.item.id : e.project ? e.key : '');
const CLASSES = 'Classes';
const entryOfLesson = (l: ClassLesson): Entry => ({ key: `l:${l.classId}/${l.itemId}`, kind: 'lesson', name: l.title, folder: `${CLASSES}/${l.className.replace(/\//g, '-')}${l.topic ? '/' + l.topic.replace(/\//g, '-') : ''}`, at: l.at, size: 0, cls: l });
// A learner's hand-in: in the class's folder, under Handed in and the learner's name.
const entryOfHandIn = (h: HandIn): Entry => ({ key: `h:${h.classId}/${h.id}`, kind: h.type.startsWith('image/') ? 'image' : h.type.startsWith('audio/') ? 'audio' : h.type.startsWith('video/') ? 'video' : 'pdf', name: h.name, folder: `${CLASSES}/${h.className.replace(/\//g, '-')}/Handed in/${h.learner.replace(/\//g, '-')}`, at: h.at, size: 0, hand: h });
const inClasses = (f: string) => f === CLASSES || f.startsWith(CLASSES + '/');
const dlName = (d: SharedDoc) => { const x = extOf(d.file?.name ?? ''); return !x || d.title.toLowerCase().endsWith('.' + x) ? d.title : `${d.title}.${x}`; };
// A lesson is one of three types (online when it was made before types); self-practice and older exams have none.
const modeOfEntry = (e: Entry) => (e.kind !== 'lesson' ? null : e.cls ? modeOfItem(e.cls) : modeOfItem(e.doc));
/** Its upload stopped, or is still going: there is nothing in it to use or send yet. */
const notWhole = (e: Entry) => e.doc?.uploadStatus === 'uploading';
const kindOf = (e: Entry) => { if (e.project) return 'Video being made'; if (notWhole(e)) return 'Upload not finished'; const m = modeOfEntry(e); return e.doc && isImageFile(e.doc) ? 'Picture' : m ? MODE_LABEL[m] : e.kind === 'lesson' ? kindLabel(e.cls ?? e.doc) : kindName(e.kind); };
const placeOf = (f: string) => ['My Files', ...f.split('/').filter(Boolean)].join(' › ');
const subOf = (e: Entry) => (e.doc?.kind === 'file' ? extOf(e.doc.file?.name ?? e.doc.title) || 'file' : e.kind === 'lesson' ? modeOfEntry(e) ?? (e.cls?.type ?? e.doc?.ltype) : undefined);
const entryOfDoc = (d: SharedDoc): Entry => ({ key: 'd:' + d.id, kind: (d.kind in KIND_LABEL ? d.kind : 'file') as Kind, name: d.title, folder: d.path ?? '', at: d.updatedAt?.toMillis?.() ?? d.createdAt?.toMillis?.() ?? 0, size: d.size ?? 0, doc: d });
const entryOfItem = (i: ArchiveItem): Entry => ({ key: i.id, kind: i.kind, name: i.name, folder: i.folder, at: i.updatedAt ?? i.createdAt, size: spaceOf(i), item: i });
// A video still being made in Media Editor.
const entryOfProject = (p: SavedProject): Entry => ({ key: 'v:' + p.id, kind: 'video', name: p.project.title || 'Video', folder: '', at: p.updatedAt, size: 0, project: p });
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const entryOfTask = (t: LibTask): Entry => ({ key: 't:' + t.id, kind: 'task', name: t.title, folder: t.folder, at: t.createdAt || t.updatedAt, size: 0, task: t });

// home: the start page (FilesHome). media: My Files itself, its folders, Recent and Starred.
type Section = 'home' | 'media' | 'folders' | 'docs' | 'shared' | 'colleagues' | 'bin' | 'library';

// Where you are in My Files is in the address, so a file goes back to the folder it was opened from.
type Place = { section: Section; folder: string; recent: boolean; starred: boolean; library: string };
const placeIn = (search: string): Place => {
  const p = new URLSearchParams(search), v = p.get('show');
  const section: Section = p.has('library') ? 'library' : v === 'files' || v === 'recent' || v === 'starred' || p.has('q') ? 'media' : v === 'bin' || v === 'docs' || v === 'shared' || v === 'folders' ? v : p.get('folder') ? 'folders' : 'home';
  return { section, folder: section === 'media' ? p.get('in') ?? '' : '', recent: v === 'recent', starred: v === 'starred', library: p.get('library') ?? '' };
};
// What the mark on a file says when it was opened from a place that isn’t a folder.
const PLACE_NAME: Record<string, string> = { recent: 'Recent', starred: 'Starred', shared: 'Shared with me', folders: 'Shared folders', docs: 'In my classes', bin: 'Recently deleted' };
const addressOf = (x: Place) => {
  if (x.section === 'home') return '/my-files';
  if (x.section === 'library') return '/my-files?library=' + encodeURIComponent(x.library);
  if (x.section !== 'media') return '/my-files?show=' + x.section;
  return `/my-files?show=${x.recent ? 'recent' : x.starred ? 'starred' : 'files'}${x.folder ? '&in=' + encodeURIComponent(x.folder) : ''}`;
};
const stored = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : (JSON.parse(v) as T);
  } catch {
    return d;
  }
};
const store = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* fine */
  }
};

let lastUpload: Promise<unknown> = Promise.resolve();
export function MediaArchive() {
  const { user } = useAuth();
  const uid = user?.uid;
  useEffect(() => fetchNextPage(fetchFilePage), []);
  const quota = useSpaceLimit();
  const acct = useAccount(uid);
  const dir = useDirectory();
  const phone = usePhone();
  const touch = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;
  const navigate = useNavigate();
  const { search: address } = useLocation();
  const place = useMemo(() => placeIn(address), [address]);
  const { section, folder, recent, starred: starredView, library: libraryId } = place;
  // Going somewhere in My Files is a step the browser's Back takes back. Two changes made together are one step.
  const at = useRef(place);
  at.current = place;
  const stepping = useRef(false);
  const goTo = (to: Partial<Place>, replace = false) => {
    const next = { ...at.current, ...to };
    if (addressOf(next) === addressOf(at.current)) return;
    at.current = next;
    navigate(addressOf(next), { replace: replace || stepping.current });
    stepping.current = true;
    queueMicrotask(() => (stepping.current = false));
  };
  // My Files opens on its Start; the files themselves are ?show=files.
  const pick = (k: Section) => goTo({ section: k, folder: '', recent: false, starred: false });
  const allItems = useArchive(uid, true);
  const items = useMemo(() => allItems?.filter((i) => !i.deletedAt) ?? null, [allItems]);
  // Standalone tasks are retired: every task lives in a lesson, so My Files lists none.
  const libTasks: LibTask[] = [];
  const keptMarkers = useFolders(uid);
  const shares = useMyShares(uid);
  const sharedIds = useMemo(() => new Set((shares ?? []).map((s) => s.src?.archiveId).filter(Boolean) as string[]), [shares]);
  const [cutIds,setCutIds]=useState<string[]>([]);
  useEffect(()=>{if(!uid)return;try{const v=JSON.parse(sessionStorage.getItem('elt.resources.cut.'+uid)||'[]');setCutIds(Array.isArray(v)?v.filter(x=>typeof x==='string'):[]);}catch{setCutIds([]);}},[uid]);
  const setCut=(ids:string[])=>{setCutIds(ids);try{if(uid)sessionStorage.setItem('elt.resources.cut.'+uid,JSON.stringify(ids));}catch{}};
  // Starred: kept with the teacher's account (users/{uid}.starredFiles), so it follows them.
  // The apps’ own lists keep theirs in `stars`; a file starred in either place is starred in both.
  const [starredHere, setStarred] = useState<string[]>([]);
  const appStars = useStars(uid);
  useEffect(() => { if (!uid) return; return fsSnap(fsDoc(db, 'users', uid), (d) => { const v = d.data()?.starredFiles; setStarred(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); }, () => {}); }, [uid]);
  const toggleStar = (keys: string[], on: boolean) => {
    if (!uid || !keys.length) return;
    if (on) keys.forEach((k) => justMade('star' + k));
    setStarred((s) => (on ? [...new Set([...s, ...keys])] : s.filter((k) => !keys.includes(k))));
    for (const k of keys) { const e = pool.find((x) => x.key === k), a = e && appStar(e); if (a && on !== !!appStars[a]) void setStar(uid, a, on); }
    void fsUpdate(fsDoc(db, 'users', uid), { starredFiles: on ? arrayUnion(...keys) : arrayRemove(...keys) }).catch(() => tell('We couldn’t save your star. Check your connection and try again.'));
  };
  const setFolder = (f: string, replace = false) => goTo({ section: 'media', folder: f, recent: false, starred: false }, replace);
  // From anywhere in My Files, such as its start page or the folders at the side.
  const openFolder = (f: string) => setFolder(f);
  const [kinds, setKindsS] = useState<Kind[]>([]); // none chosen: everything
  // Kept only while the page is open, like the other filters: a filter from last week must not hide files today.
  const setKinds = setKindsS;
  const [tag, setTag] = useState<string | null>(null);
  // The tools row's other filters (FileFilters): someone, when it changed, a class. Kept only while the page is open.
  const [person, setPerson] = useState('');
  const [changed, setChanged] = useState<Changed>('');
  const [clsF, setClsF] = useState('');
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q') || '');
  const [sheet, setSheet] = useState(false);
  const [sort, setSortS] = useState<Sort>(() => stored('ll.maSort', 'new' as Sort));
  const setSort = (v: Sort) => (setSortS(v), store('ll.maSort', v), setBack(false));
  // The other way round: a click on the heading the list is already ordered by.
  const [back, setBack] = useState(false);
  const sortBy = (v: Sort) => (v === sort ? setBack(!back) : setSort(v));
  const [group, setGroupS] = useState<Group>(() => stored('ll.maGroup', 'none' as Group));
  const setGroup = (v: Group) => (setGroupS(v), store('ll.maGroup', v));
  const [viewChosen, setViewS] = useState<View>(() => stored('ll.maView2', 'icons' as View));
  // Phones always show a list, like Drive: each row has ⋮ for its actions (an action sheet).
  const view: View = phone ? 'list' : viewChosen;
  const setView = (v: View) => (setViewS(v), store('ll.maView2', v));
  const [detailsKept, setDetailsS] = useState(() => stored('ll.maDetails', false)), details = detailsKept && !phone;
  const setDetails = (v: boolean) => (setDetailsS(v), store('ll.maDetails', v));
  // On a phone Details is a sheet about one thing. Nothing is chosen for it, so nothing else comes with it.
  const [about, setAbout] = useState('');
  const [dialog, setDialog] = useState<{ tab: MediaTab; file?: File } | null>(null);
  const [over, setOver] = useState(false);
  const [moving, setMoving] = useState<{ list: Entry[]; folders: string[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // a library task open in its window
  const [renaming, setRenaming] = useState<string | null>(null); // an entry key or 'f:' + path
  const [together, setTogether] = useState(false);
  const space = uid ? 'user:' + uid : '';
  const quality = (): PicQuality => {
    const v = stored<string>('ll.picQuality', 'standard');
    return v === 'high' || v === 'small' ? v : 'standard';
  };
  // A picture copied anywhere (a screenshot, a map) can be pasted straight into the folder.
  const addRef = useRef<(l: File[]) => void>(() => {});
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"]')) return;
      const pics = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (!pics.length) return;
      e.preventDefault();
      void addRef.current(pics.map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `Pasted picture ${new Date().toLocaleDateString('en-GB')}${pics.length > 1 ? ' ' + (i + 1) : ''}.png`, { type: f.type }))));
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, []);
  // Every way of adding files comes here. One PDF opens to write on, and one sound or video opens its editor.
  // Several are all kept, in the order they were chosen; Word files then ask, one at a time, what they should become.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => void (here.current = false); }, []);
  // Added while others are still going up: after them, so their names never mix. Leaving the site is asked about first.
  const inTurn = (run: () => Promise<unknown>) => { lastUpload = lastUpload.then(run, run); };
  const addFiles = (list: FileList | File[]) => {
    const files = Array.from(list);
    if (!files.length || !uid) return;
    const alone = opensAlone(files);
    if (alone && uploadKind(files[0]) !== 'pdf') return setDialog({ tab: 'upload', file: files[0] });
    const to = inClasses(folder) ? '' : folder;
    const how = { me: { uid, name: user?.displayName || 'Teacher' }, folder: to, picture: quality(), sound: savedQ() };
    const ids = addJobs(files.map((f) => ({ way: 'up' as const, name: f.name, state: 'waiting' as const })));
    ids.forEach((id) => setJob(id, { stop: () => setJob(id, { state: 'stopped', stop: undefined }) }));
    const words: File[] = [];
    // One file, with its place in the panel. A file that failed is tried again the same way.
    const one = async (f: File, id: number, ask = false, line: InLine = {}) => {
      if (jobOf(id)?.state === 'stopped') return;
      const kind = uploadKind(f);
      if (ask && kind === 'word' && f.size <= MAX_FILE && here.current) return void (words.push(f), dropJob(id));
      const canStop = kind === 'other' || kind === 'word';
      setJob(id, { state: 'going', part: undefined, why: undefined, again: undefined, ...(canStop ? { stop: () => setJob(id, { state: 'stopped', stop: undefined }) } : { stop: undefined }) });
      let made = '';
      const at = (part: number): void => { if (jobOf(id)?.state === 'stopped') throw new Stopped(); setJob(id, part < 1 ? { part } : { part, says: 'Finishing…', stop: undefined }); };
      const left = await uploadEach([f], async () => { made = (await saveUpload(f, kind, { ...how, at, ...line })) || ''; });
      if (jobOf(id)?.state === 'stopped') return;
      if (left.length) return setJob(id, { state: 'failed', says: undefined, stop: undefined, why: left[0].why.charAt(0).toUpperCase() + left[0].why.slice(1), again: () => { setJob(id, { state: 'waiting', why: undefined, again: undefined }); inTurn(() => one(f, id)); } });
      setJob(id, { state: 'done', part: 1, says: undefined, stop: undefined, ...(made ? { open: () => navigate(`/doc/${made}`) } : {}) });
      return made;
    };
    const run = async () => {
      // Three at a time. Each is listed once those chosen before it are, so they keep the order they were chosen in.
      const names = oneByOne(files.length);
      const [id] = await inOrder(files, (f, i, turn) => one(f, ids[i], true, { turn, make: (create) => names.step(i, create) }).finally(() => names.past(i)));
      if (alone && id && here.current) open(`/doc/${id}`);
      // The teacher has gone to another page, so nobody is there to ask: the Word files are kept as they are.
      if (!here.current) for (const f of words) await one(f, addJobs([{ way: 'up', name: f.name, state: 'waiting' }])[0]);
      else if (words.length) setWords((l) => [...l, ...words.map((f) => ({ f, to }))]);
    };
    inTurn(run);
  };
  addRef.current = addFiles;

  const { mine: allDocs, withMe: docsWithMe, failed: docsFailed, retry: retryDocs } = useMyDocs(uid || undefined, true);
  const myDocsTop = useMemo(() => allDocs?.filter((d) => !d.deletedAt) ?? null, [allDocs]);
  const all = items ?? [];
  const tasks = libTasks ?? [];
  const ownDocs = useMemo(() => (myDocsTop ?? []).filter((d) => !d.folder), [myDocsTop]);
  // Folders of the organisation library this teacher may add to.
  const myOrg = useMyOrg();
  const drive = useDrive(myOrg);
  const orgAdmin = !!myOrg && !!user?.email && myOrg.adminEmails.some((e) => e.toLowerCase() === user.email!.toLowerCase());
  const libraries = (drive || []).filter((f) => orgAdmin || f.owner === uid || f.memberIds.includes(uid || ''));
  const openLibrary = libraries.find((f) => f.id === libraryId) || (section === 'library' ? libraries[0] : null);
  const chooseLibrary = (id: string) => goTo({ section: 'library', library: id });
  const orgFolders = useMemo(() => (drive ?? []).filter((f) => f.owner === uid || (f as { members?: Record<string, { role: string }> }).members?.[uid ?? '']?.role === 'edit'), [drive, uid]);
  const [toOrg, setToOrg] = useState<SharedDoc | null>(null);
  const classLessons = useClassLessons(uid);
  const handIns = useHandIns(uid);
  const projects = useVideoProjects(uid);
  // These sources arrive separately. Until all have answered, a zero count is only
  // a partial result and must not be presented as an empty library.
  const libraryReady = items !== null && allDocs !== null && libTasks !== null && classLessons.list !== null && handIns !== null && projects !== null;
  // A finished video opens the project it was made from, so the two are one file here.
  const making = useMemo(() => {
    const finished = new Set((allItems ?? []).flatMap((r) => ['file-' + r.id, ...(r.videoProject && !r.deletedAt ? [r.videoProject] : [])]));
    return (projects ?? []).filter((p) => !finished.has(p.id)).map(entryOfProject);
  }, [projects, allItems]);
  const kept = useMemo(() => [...all.map(entryOfItem), ...making, ...ownDocs.map(entryOfDoc), ...(classLessons.list ?? []).map(entryOfLesson), ...(handIns ?? []).map(entryOfHandIn)], [all, making, ownDocs, classLessons.list, handIns]);
  // What was just moved, renamed or deleted shows at once (src/lib/ahead.ts); if it can't be kept, it goes back.
  const instant = useAhead();
  const entries = useMemo(() => aheadOf(kept, instant.steps, inClasses), [kept, instant.steps]);
  const markers = useMemo(() => foldersAhead(keptMarkers, instant.steps), [keptMarkers, instant.steps]);
  // Colleagues’ files, on the Start page beside your own.
  const foreignDocs = useMemo(() => (docsWithMe ?? []).filter((d) => d.owner !== uid).map((d): Entry => ({ ...entryOfDoc(d), foreign: true })), [docsWithMe, uid]);
  const pool = useMemo(() => [...entries, ...foreignDocs], [entries, foreignDocs]);
  const starred = useMemo(() => [...new Set([...starredHere, ...entries.filter((e) => appStars[appStar(e)]).map((e) => e.key)])], [starredHere, entries, appStars]);
  const appOn = useAppOn(), withClasses = appOn('classes');
  const [addingTo, setAddingTo] = useState<SharedDoc | null>(null), [placing, setPlacing] = useState<{ d?: SharedDoc; school?: string; media?: ArchiveItem } | null>(null);
  const [sharingLesson, setSharingLesson] = useState<ClassLesson | null>(null);
  const [exporting, setExporting] = useState<ClassLesson | null>(null);
  const [lessonWarned, setLessonWarned] = useState(false), [copyingLesson, setCopyingLesson] = useState<ClassLesson | null>(null);
  const [sharing, setSharing] = useState<SharedDoc | null>(null), [sharingMedia, setSharingMedia] = useState<ArchiveItem | null>(null);
  // Every folder, with the folders above it.
  const allFolders = useMemo(() => {
    const set = new Set<string>();
    [...markers, ...entries.map((e) => e.folder)].filter(Boolean).forEach((f) => {
      const parts = f.split('/');
      parts.forEach((_, k) => set.add(parts.slice(0, k + 1).join('/')));
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [markers, entries]);
  const kidsOf = (f: string) => allFolders.filter((x) => parentOf(x) === f);
  const countIn = (f: string) => entries.filter((e) => inTree(e.folder, f)).length;
  const tags = useMemo(() => {
    const m = new Map<string, number>();
    all.forEach((i) => i.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)));
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [all]);
  // Who else a file is with (its colleagues, its learner), and its classes: for People and Class.
  const peopleOf = (e: Entry): string[] => [
    ...Object.entries(e.doc?.members ?? {}).filter(([k]) => k !== uid).map(([, m]) => m.name),
    ...(e.doc && e.doc.owner !== uid ? [e.doc.ownerName] : []),
    ...Object.entries(e.cls?.editors ?? {}).filter(([k]) => k !== uid).map(([, n]) => n),
    ...(e.cls?.owner ? [e.cls.owner] : []),
    ...(e.hand ? [e.hand.learner] : []),
  ].filter(Boolean);
  const classesOf = (e: Entry): string[] => [e.cls?.className, e.hand?.className, ...Object.values(e.doc?.classes ?? {}).map((c) => c.name)].filter(Boolean) as string[];
  const since = changedSince(changed);
  const passes = (e: Entry) => (!kinds.length || kinds.includes(e.kind)) && (!person || peopleOf(e).includes(person)) && (!clsF || classesOf(e).includes(clsF)) && (!since || e.at >= since);
  const filtering = !!q.trim() || kinds.length > 0 || !!tag || !!person || !!changed || !!clsF;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    // Searching and filtering look through this folder and every folder in it; the timeline too.
    const list = entries
      .filter((e) => (starredView ? starred.includes(e.key) : true))
      .filter((e) => recent || starredView || (filtering || view === 'time' ? inTree(e.folder, folder) : e.folder === folder))
      .filter(passes)
      .filter((e) => !tag || (e.item?.tags ?? []).includes(tag))
      .filter((e) => !s || `${e.name} ${(e.item?.tags ?? []).join(' ')} ${(e.item?.script ?? []).map((l) => l.text).join(' ')} ${e.task?.instructions ?? ''}`.toLowerCase().includes(s));
    const by = sort === 'name' ? (a: Entry, b: Entry) => a.name.localeCompare(b.name) : sort === 'size' ? (a: Entry, b: Entry) => b.size - a.size : sort === 'type' ? (a: Entry, b: Entry) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name) : (a: Entry, b: Entry) => b.at - a.at;
    if (recent) return [...list].sort((a, b) => b.at - a.at).slice(0, 40);
    return [...list].sort(back ? (a, b) => by(b, a) : by);
  }, [back, entries, folder, kinds, tag, q, sort, filtering, view, recent, starredView, starred, person, changed, clsF]);
  const subFolders = filtering || view === 'time' || recent || starredView ? [] : back && sort === 'name' ? kidsOf(folder).reverse() : kidsOf(folder);
  const groups: [string, Entry[]][] = group === 'type' ? ALL_KINDS.map((k) => [k.label, shown.filter((e) => e.kind === k.k)] as [string, Entry[]]).filter(([, l]) => l.length) : [['', shown]];
  // Lessons are measured a few times an hour (scripts/space.mjs) and count too.
  const lessonBytes = acct?.lessonBytes ?? 0;
  const uses = useMemo(() => spaceParts(allItems ?? [], allDocs ?? [], lessonBytes), [allItems, allDocs, lessonBytes]), total = uses.total;
  useEffect(() => void (uid && allItems !== null && allDocs !== null && noteSpace(uid, total - lessonBytes)), [uid, allItems, allDocs, total, lessonBytes]);

  // ---------------------------------------------------------------- selecting
  // How is in usePicks; dragging on the empty space draws a box that chooses what it touches. Folders are 'f:' + path.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const rowsIn = (f: string): string[] => ['f:' + f, ...(expanded.has(f) && view === 'list' && !phone ? [...kidsOf(f).flatMap(rowsIn), ...filesIn(f).map((e) => e.key)] : [])];
  const filesIn = (f: string) => entries.filter((e) => e.folder === f).sort((a, b) => a.name.localeCompare(b.name));
  const homeOrder = useRef<string[]>([]);
  const order = [...subFolders.flatMap(rowsIn), ...groups.flatMap(([, l]) => l.map((e) => e.key))];
  const picks = usePicks(() => (section === 'home' ? homeOrder.current : order), (key, e) => openKey(key, e), section === 'media' || section === 'home');
  const { sel, setSel } = picks;
  useEffect(() => setSel(new Set()), [folder, kinds.join(), tag, q, section, recent, starredView, person, changed, clsF]);
  const selEntries = pool.filter((e) => sel.has(e.key));
  const selFolders = allFolders.filter((f) => sel.has('f:' + f));
  const one = sel.size === 1 ? [...sel][0] : null;
  // Lessons and hand-ins follow their classes: they are not moved, renamed or removed here.
  const movable = selEntries.filter((e) => !fixed(e));
  const freeFolders = selFolders.filter((f) => !inClasses(f));
  const fixedOne = !!one && (selEntries.some(fixed) || selFolders.some(inClasses));
  const filesRef = useRef<HTMLDivElement>(null);
  const columns=useResourceColumns(uid||'',filesRef);
  const [band, setBand] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const marquee = (e: React.PointerEvent) => {
    if (e.button !== 0 || touch) return;
    if ((e.target as HTMLElement).closest('[data-sel], button, a, input, select')) return;
    const host = filesRef.current;
    if (!host) return;
    e.preventDefault();
    const hr = host.getBoundingClientRect();
    const x0 = e.clientX - hr.left + host.scrollLeft;
    const y0 = e.clientY - hr.top + host.scrollTop;
    const keep = e.metaKey || e.ctrlKey || e.shiftKey ? new Set(sel) : new Set<string>();
    if (!keep.size) setSel(new Set());
    let moved = false;
    const mv = (ev: PointerEvent) => {
      const x1 = ev.clientX - hr.left + host.scrollLeft;
      const y1 = ev.clientY - hr.top + host.scrollTop;
      if (!moved && Math.hypot(x1 - x0, y1 - y0) < 4) return;
      moved = true;
      const r = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
      setBand(r);
      const next = new Set(keep);
      host.querySelectorAll<HTMLElement>('[data-sel]').forEach((el) => {
        const er = el.getBoundingClientRect();
        const ex = er.left - hr.left + host.scrollLeft;
        const ey = er.top - hr.top + host.scrollTop;
        if (ex < r.x + r.w && ex + er.width > r.x && ey < r.y + r.h && ey + er.height > r.y) next.add(el.dataset.sel!);
      });
      setSel(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setBand(null);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  // ---------------------------------------------------------------- actions
  const [pdf, setPdf] = useState<MadePdf | null>(null);
  const newFolder = async (inside = section === 'media' ? folder : '') => {
    if (!uid) return;
    let path: string | null;
    rowsWillMove('[data-sel]');
    try { path = await makeFolder(uid, allFolders, inside); }
    catch { await tell('We couldn’t make the folder. Check your connection and try again.'); return; }
    if (!path) return;
    if (inside !== folder) openFolder(inside);
    if (section !== 'media') return;
    if (!phone) return setSel(new Set(['f:' + path]));
    // On a phone the page goes to it and it lights up for a moment, and New stays where it was.
    const made = 'f:' + path, show = (tries: number) => {
      const row = document.querySelector<HTMLElement>(`[data-sel="${CSS.escape(made)}"]`);
      if (row) { row.scrollIntoView({ block: 'nearest' }); row.setAttribute('data-flash', ''); window.setTimeout(() => row.removeAttribute('data-flash'), 1600); } else if (tries) window.setTimeout(() => show(tries - 1), 100);
    };
    window.setTimeout(() => show(20), 60);
  };
  // Where an entry is kept, for the changes made together (placeNamedFiles).
  const refOf = (e: Entry) => (e.item ? itemRef(uid!, e.item.id) : fsDoc(db, 'sharedDocs', e.doc!.id));
  const placeAll = async (list: { e: Entry; to: string }[], patch = {}) => {
    const by = new Map<string, Entry[]>();
    list.filter(({ e }) => e.item || e.doc).forEach(({ e, to }) => by.set(to, [...(by.get(to) ?? []), e]));
    await Promise.all([...by].map(([to, es]) => placeNamedFiles(uid!, to, es.map((e) => ({ ref: refOf(e), name: e.name })), patch)));
  };
  // A folder with everything in it, under a new name or in another folder. Its own record goes last, so nothing
  // is ever without a folder.
  const placeFolder = async (from: string, to: string, inside: Entry[], folders: string[]) => {
    await placeAll(inside.map((e) => ({ e, to: to + e.folder.slice(from.length) })));
    await moveFolderMarks(uid!, from, to, folders);
  };
  const insideOf = (f: string) => entries.filter((e) => inTree(e.folder, f) && !fixed(e));
  const [badName, setBadName] = useState('');
  const nameTaken = (key: string, name: string): string => {
    const n = name.trim();
    if (key.startsWith('f:')) {
      const f = key.slice(2), leaf = n.replace(/\//g, '-'), to = parentOf(f) ? `${parentOf(f)}/${leaf}` : leaf;
      return allFolders.some((x) => x !== f && x.toLocaleLowerCase() === to.toLocaleLowerCase()) ? 'There’s already a folder with this name here.' : '';
    }
    const e = entries.find((x) => x.key === key);
    return e && entries.some((x) => x.key !== key && !fixed(x) && x.folder === e.folder && normalFileName(x.name) === normalFileName(n)) ? 'There’s already a file with this name here.' : '';
  };
  /** Keeps a new name. When the folder has that name already, says so and leaves the box open. */
  const doRename = async (key: string, name: string): Promise<boolean> => {
    const n = name.trim(), done = () => { setBadName(''); setRenaming(null); return true; };
    if (!n || !uid) return done();
    if (key.startsWith('f:')) {
      const f = key.slice(2), leaf = n.replace(/\//g, '-');
      if (leaf === leafOf(f)) return done();
      const to = parentOf(f) ? `${parentOf(f)}/${leaf}` : leaf;
      if (nameTaken(key, n)) return setBadName(nameTaken(key, n)), false;
      done();
      const inside = insideOf(f), folders = allFolders;
      const kept = instant.run({ folders: [[f, to]] }, () => placeFolder(f, to, inside, folders));
      if (inTree(folder, f)) setFolder(to + folder.slice(f.length), true);
      if (!phone) setSel(new Set(['f:' + to]));
      await kept.catch(() => {
        if (inTree(at.current.folder, to)) setFolder(f + at.current.folder.slice(to.length), true);
        void tell(`We couldn’t rename “${leafOf(f)}”. Check your connection and try again.`);
      });
      return true;
    }
    const e = entries.find((x) => x.key === key);
    if (!e || n === e.name || fixed(e)) return done();
    if (nameTaken(key, n)) return setBadName(nameTaken(key, n)), false;
    done();
    await instant.run({ files: { [key]: { name: n } } }, async () => { if (e.item) await archiveUpdate(uid, e.item, { name: n }); else if (e.doc) await renameDoc(e.doc.id, n); }).catch((x) => void tell(nameFailed(x)));
    return true;
  };
  /** Renaming starts: in a box on its row, or on a phone in the window New folder has, where the whole name shows. */
  const askName = async (key: string) => {
    if (!phone) return setRenaming(key);
    const folderKey = key.startsWith('f:'), was = folderKey ? leafOf(key.slice(2)) : entries.find((x) => x.key === key)?.name ?? '';
    const n = await askText(folderKey ? 'Rename the folder' : 'Rename the file', was, { ok: 'Save', check: (v) => (v.trim() ? nameTaken(key, v) : 'Type a name.') });
    if (n !== null) void doRename(key, n);
  };
  // Deleting works like a drive: files and documents go to the recycle bin (a folder's
  // contents too, keeping their place, so a restore brings the folder back); library
  // tasks in a deleted folder move up, because taking a task out of the library can't
  // be undone; the folder is forgotten only once everything inside has gone.
  const removeAll = async (picked: Entry[], pickedFolders: string[]) => {
    if (!uid) return;
    const lockedOut = pickedFolders.filter(inClasses);
    const folders = pickedFolders.filter((f) => f && !inClasses(f)).filter((f, _, a) => !a.some((g) => g !== f && inTree(f, g)));
    const inside = entries.filter((e) => folders.some((f) => inTree(e.folder, f)) && !picked.some((p) => p.key === e.key));
    const list = picked.filter((e) => !fixed(e));
    const binned = [...list.filter((e) => e.item || e.doc), ...inside.filter((e) => e.item || e.doc)];
    const stuck = inside.filter((e) => e.cls || e.hand);
    if (!list.length && !folders.length) {
      if (lockedOut.length || picked.length) await tell('Class folders, class lessons and hand-ins can’t be deleted here. Delete them in the class.');
      return;
    }
    // No question first: every delete shows an Undo, and files stay in the recycle bin for 30 days.
    const what = folders.length === 1 && !list.length
      ? `Deleted the folder “${leafOf(folders[0])}”${inside.length ? ` and the ${inside.length === 1 ? 'item' : `${inside.length} items`} in it` : ''}.`
      : list.length === 1 && !folders.length ? `Deleted “${list[0].name}”.`
      : `Deleted ${[folders.length ? `${folders.length} ${folders.length === 1 ? 'folder' : 'folders'}` : '', list.length ? `${list.length} ${list.length === 1 ? 'item' : 'items'}` : ''].filter(Boolean).join(' and ')}.`;
    const removedFolders = folders.flatMap((f) => [f, ...allFolders.filter((g) => g.startsWith(f + '/'))]);
    let failed: Entry[] = [], foldersLeft: string[] = [];
    const gone = [...binned];
    if (folders.some((f) => inTree(folder, f))) setFolder(parentOf(folders.find((f) => inTree(folder, f))!), true);
    setSel(new Set());
    // Folders with something that can't be deleted here stay.
    const going = folders.filter((f) => !stuck.some((e) => inTree(e.folder, f)));
    const step = instant.run({ files: Object.fromEntries(gone.map((e) => [e.key, { gone: true }])), folders: going.map((f) => [f, null]) }, async () => {
      const kept = await Promise.allSettled(gone.map((e) => (e.item ? archiveRemove(uid, e.item.id, e.item) : removeSharedDoc(e.doc!.id))));
      failed = gone.filter((_, k) => kept[k].status === 'rejected');
      // Keep the folder while anything in it is still there, so nothing is left without a place.
      foldersLeft = going.filter((f) => failed.some((e) => inTree(e.folder, f)));
      for (const f of going.filter((f) => !foldersLeft.includes(f))) await removeFolderMarks(uid, f, allFolders).catch(() => void foldersLeft.push(f));
      if (failed.length || foldersLeft.length) throw new Error('Not everything was deleted.');
    });
    if (gone.length || going.length) showUndo(what, async () => {
      await step.catch(() => {});
      const back = gone.filter((e) => !failed.includes(e));
      await Promise.all(removedFolders.map((f) => addFolder(uid, f)));
      await placeAll(back.map((e) => ({ e, to: e.folder })), { deletedAt: deleteField() });
      setSel(new Set(back.map((e) => e.key)));
    });
    await step.catch(() => {});
    if (failed.length) setSel(new Set(failed.map((e) => e.key)));
    const problems = [
      failed.length ? `We couldn’t delete ${failed.length === 1 ? `“${failed[0].name}”` : nItems(failed.length)}. ${failed.length === 1 ? 'It’s' : 'They’re'} still selected, so you can try again.` : foldersLeft.length ? 'We couldn’t delete the folder. Check your connection and try again.' : '',
      stuck.length ? `${stuck.length === 1 ? 'A class lesson or hand-in' : `${stuck.length} class lessons or hand-ins`} can’t be deleted here, so ${folders.length - going.length === 1 ? 'its folder stays' : 'their folders stay'}.` : '',
      lockedOut.length ? 'Class folders can’t be deleted here. Delete them in the class.' : '',
    ].filter(Boolean);
    if (problems.length) await tell(problems.join(' '));
  };
  const deleteF = (f: string) => removeAll([], [f]);
  const removeE = (list: Entry[]) => removeAll(list, []);
  const downloadOffline = (entry: Entry) => {
    const what = entry.doc?.kind === 'minigame' ? 'game' : 'lesson';
    void download(`${entry.name || kindOf(entry)}, for offline`, async (at) => {
      at(undefined, `Making the offline ${what}…`);
      const say = await (await import('../offline/export')).downloadOfflineLesson({ doc: entry.doc, lesson: entry.cls }).catch(() => { throw new CantDownload(`We couldn’t download the ${what}. Refresh the page and try again.`); });
      if (say) void tell(say);
    });
  };
  const downloadDoc = (d: SharedDoc) => void download(dlName(d), () => downloadAnyFile(d.id, d.file ? { ...d.file, name: dlName(d) } : undefined, d.title));
  // One document opens in the same viewer as from its own Download. Chosen with others it goes straight into the .zip.
  const showPdf = (d: SharedDoc) => pdfJob(d.title, async (at) => (await import('../lib/folderExport')).documentPdf(d, pageOf(at)), (made) => (here.current && setPdf(made), here.current));
  const downloadAll = (list: Entry[], folders: string[] = []) => {
    const every = [...new Map([...list, ...entries.filter((e) => folders.some((f) => inTree(e.folder, f)))].filter(canDownload).map((e) => [e.key, e])).values()];
    if (!every.length) return void tell('There’s nothing to download here. Open the hand-in or unfinished video first.');
    const alone = every.length === 1 && !folders.length ? every[0] : null;
    if (alone && (alone.cls || alone.doc?.kind === 'lesson')) return downloadOffline(alone);
    if (alone?.doc?.kind === 'file') return downloadDoc(alone.doc);
    if (alone?.doc?.kind === 'doc') return void showPdf(alone.doc);
    if (alone?.item) return alone.item.link ? void downloadItem(alone.item).catch(() => {}) : void download(alone.name, () => downloadItem(alone.item!));
    const base = folders.length === 1 && !list.length ? folders[0] : folder;
    const zip = folders.length === 1 && !list.length ? leafOf(folders[0]) : folder ? leafOf(folder) : 'My Files';
    void download(alone ? alone.name : `${zip}.zip`, async (at) => {
      // Documents, slides, flashcards, reading, PDFs and lessons, each in the form used outside the app.
      const { sharedDocFiles, classLessonFiles } = await import('../lib/folderExport');
      const others = every.filter((e) => e.doc || e.cls);
      const made: { folder: string; name: string; data: Uint8Array }[] = [];
      const say = (n: number) => at(n / every.length, `${n} of ${every.length} ${every.length === 1 ? 'file' : 'files'} ready`);
      for (let i = 0; i < others.length; i++) {
        const e = others[i];
        say(i);
        const cant = () => new CantDownload(`We couldn’t read “${e.name}”, so we didn’t download anything. Try again, or leave out that file.`);
        const out = await (e.doc ? sharedDocFiles(e.doc) : classLessonFiles(e.cls!)).catch(() => { throw cant(); });
        if (!out.length) throw cant();
        made.push(...out.map((f) => ({ folder: e.folder, name: f.name, data: f.data })));
      }
      await downloadZip(every.filter((e) => e.item).map((e) => e.item!), zip, base, (d) => say(others.length + d), [], made);
    });
  };
  const moveTo = (list: Entry[], to: string) => relocate(list.map((e) => e.key), to);
  const beginCut=(ids:string[])=>setCut(ids.filter(id=>id.startsWith('f:')?!inClasses(id.slice(2)):entries.some(e=>e.key===id&&!fixed(e))));
  const pasteCut = async (to = folder) => {
    if (cutIds.some((id) => (id.startsWith('f:') ? !allFolders.includes(id.slice(2)) : !entries.some((e) => e.key === id)))) return setCut([]), void tell('Something you cut has been moved or deleted since. Choose the files again.');
    if (await relocate(cutIds, to)) setCut([]);
  };
  // Every way of moving comes here: dropped on a folder, cut and pasted, Move to…. What moves shows in its new place
  // at once, one Undo brings all of it back, and what couldn't be moved is back where it was, still selected.
  const relocate = async (ids: string[], to: string): Promise<boolean> => {
    if (!uid || !ids.length) return false;
    if (inClasses(to)) return void tell('This folder follows its class, so files can’t be moved here. Add them to the class instead.'), false;
    const picked = ids.filter((k) => k.startsWith('f:')).map((k) => k.slice(2)).filter((f) => !inClasses(f)), top = picked.filter((f) => !picked.some((g) => g !== f && inTree(f, g)));
    if (top.some((f) => inTree(to, f))) return void tell('A folder can’t go inside itself. Choose another place.'), false;
    const dirs = top.map((from) => ({ from, to: to ? `${to}/${leafOf(from)}` : leafOf(from) })).filter((f) => f.from !== f.to);
    const taken = dirs.find((f) => allFolders.some((x) => x.toLocaleLowerCase() === f.to.toLocaleLowerCase()));
    if (taken) return void tell(`${to ? `“${leafOf(to)}”` : 'My Files'} already has a folder called “${leafOf(taken.to)}”. Rename one of the folders first.`), false;
    const files = entries.filter((e) => ids.includes(e.key) && !fixed(e) && e.folder !== to && !top.some((f) => inTree(e.folder, f)));
    if (!files.length && !dirs.length) return true;
    const folders = allFolders, contents = dirs.map((d) => insideOf(d.from)), was = folder;
    const moved = instant.run({ files: Object.fromEntries(files.map((e) => [e.key, { folder: to }])), folders: dirs.map((d) => [d.from, d.to]) }, async () => {
      await placeAll(files.map((e) => ({ e, to })));
      for (const [k, d] of dirs.entries()) await placeFolder(d.from, d.to, contents[k], folders);
    });
    const here = dirs.find((d) => inTree(folder, d.from)); // the folder you are in takes you along
    if (here) setFolder(here.to + folder.slice(here.from.length), true);
    const keys = [...files.map((e) => e.key), ...dirs.map((d) => 'f:' + d.to)];
    window.setTimeout(() => setSel(new Set(to === was ? keys : [])));
    const n = files.length + dirs.length;
    notice(['moved', { n, to }]);
    showUndo(`Moved ${n === 1 ? `“${files[0]?.name ?? leafOf(dirs[0].from)}”` : nItems(n)} to ${to ? `“${leafOf(to)}”` : 'My Files'}.`, async () => {
      await moved.catch(() => {});
      await instant.run({ files: Object.fromEntries(files.map((e) => [e.key, { folder: e.folder }])), folders: dirs.map((d) => [d.to, d.from]) }, async () => {
        await placeAll(files.map((e) => ({ e, to: e.folder })));
        for (const [k, d] of dirs.entries()) await placeFolder(d.to, d.from, contents[k].map((e) => ({ ...e, folder: d.to + e.folder.slice(d.from.length) })), folders.map((f) => (inTree(f, d.from) ? d.to + f.slice(d.from.length) : f)));
      });
    });
    return moved.then(() => true, () => {
      dismissUndo();
      if (here && inTree(at.current.folder, here.to)) setFolder(here.from + at.current.folder.slice(here.to.length), true);
      setSel(new Set([...files.map((e) => e.key), ...dirs.map((d) => 'f:' + d.from)]));
      void tell(`We couldn’t move ${n === 1 ? `“${files[0]?.name ?? leafOf(dirs[0].from)}”` : nItems(n)}. Check your connection and try again.`);
      return false;
    });
  };
  // Drag onto a folder (in the pane, the breadcrumbs or the files) to move it there.
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Set<string>>(new Set());
  const folderDrop = (f: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(MOVE) || inClasses(f) || dragging.has('f:' + f)) return; // class folders follow the classes
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDropOn(f);
    },
    onDragLeave: () => setDropOn((d) => (d === f ? null : d)),
    onDrop: (e: React.DragEvent) => {
      let ids: string[] = [];
      try { ids = JSON.parse(e.dataTransfer.getData(MOVE) || '[]'); } catch { /* not ours */ }
      if (!ids.length) return;
      e.preventDefault();
      e.stopPropagation();
      setDropOn(null);
      if (ids.includes('f:' + f)) return;
      void relocate(ids, f);
    },
  });
  // Dragging something chosen takes everything chosen with it.
  const dragOf = (key: string, stuck: boolean) => ({
    draggable: !touch && !stuck && renaming !== key,
    onDragStart: (e: React.DragEvent) => {
      const ids = sel.has(key) ? [...movable.map((x) => x.key), ...freeFolders.map((f) => 'f:' + f)] : [key];
      e.dataTransfer.setData(MOVE, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = 'move';
      carry(e, ids.length > 1 ? nItems(ids.length) : key.startsWith('f:') ? leafOf(key.slice(2)) : entries.find((x) => x.key === key)?.name ?? '');
      window.setTimeout(() => setDragging(new Set(ids)));
    },
    onDragEnd: () => { setDragging(new Set()); setDropOn(null); },
  });
  // Every file opens in this tab; Ctrl or ⌘ and Enter, or the middle button, opens a new one.
  const open = useOpenFile(section === 'home' ? 'My Files' : section === 'library' ? libName(myOrg) : folder ? leafOf(folder) : PLACE_NAME[recent ? 'recent' : starredView ? 'starred' : section] ?? 'My Files');
  const openHand = (h: HandIn) => void import('../lib/uploads').then(({ fileUrl }) => fileUrl(h.classId, h).then((u) => window.open(u, '_blank')));
  // A picture opens over the page, with the other pictures in the same list either side of it.
  const pictureOf = (en: Entry) => (en.hand ? (en.kind === 'image' ? pictureOfHandIn(en.hand) : null) : en.doc ? (isImageFile(en.doc) ? pictureOfDoc(en.doc) : null) : en.item?.kind === 'image' ? pictureOfItem(en.item) : null);
  const openPicture = (en: Entry, among: Entry[]) => {
    const p = pictureOf(en);
    if (!p) return false;
    // A file in a folder opened in place in the list has the pictures of its own folder beside it.
    const near = among.some((x) => x.key === en.key) ? among : entries.filter((x) => x.folder === en.folder).sort((a, b) => a.name.localeCompare(b.name));
    openPictures(near.flatMap((x) => pictureOf(x) ?? []), p.key);
    return true;
  };
  const openE = (en: Entry, e?: Click, among: Entry[] = groups.flatMap(([, list]) => list)): void => {
    if (!(newTab(e) && en.doc) && openPicture(en, among)) return;
    if (en.hand) return openHand(en.hand);
    if (en.cls) return open(`/class/${en.cls.classId}/lesson/${en.cls.itemId}`, e);
    if (en.doc) return open(`/doc/${en.doc.id}`, e);
    if (en.project) return open(`/media/video/${en.project.id}`, e);
    if (en.item?.kind === 'video' && en.item.home && !en.item.link) return open(`/media/video/file-${en.item.id}`, e);
    if (en.item?.kind === 'audio' && en.item.home && !en.item.link) return open(`/media/recording/${en.item.id}`, e);
    // Nothing opens it: Details shows and plays it.
    if (phone) return setAbout(en.key);
    if (section === 'home') goTo({ section: 'media', folder: en.folder });
    setDetails(true);
    window.setTimeout(() => setSel(new Set([en.key])));
  };
  const openKey = (key: string, e?: Click) => {
    if (key.startsWith('f:')) return newTab(e) ? void window.open(addressOf({ ...at.current, section: 'media', folder: key.slice(2), recent: false, starred: false }), '_blank') : setFolder(key.slice(2));
    const en = pool.find((x) => x.key === key);
    if (en) openE(en, e, section === 'home' ? homeOrder.current.flatMap((k) => pool.find((x) => x.key === k) ?? []) : undefined);
  };
  const makeCopy = (d: SharedDoc) => void copying(d.title, () => copyBeside(d, { uid: uid!, name: user?.displayName || 'Teacher' }), (id, job) => setJob(job, { open: () => navigate(`/doc/${id}`) }));
  // A file in the organisation's library: its copy goes to the top of My Files, as from the library's folder.
  const copyToMine = (d: SharedDoc) => void copying(d.title, () => copyFile(d, { uid: uid!, name: user?.displayName || 'Teacher' }, null), () => showToast(`${d.title} is in My Files now.`));
  const saveFile = (en: Entry) => downloadDoc(en.doc!);
  const starRow = (keys: string[]): MenuItem => {
    const on = keys.every((k) => starred.includes(k));
    return { label: on ? 'Remove star' : 'Star', icon: 'star', onClick: () => toggleStar(keys, !on) };
  };
  // Several chosen, files and folders together: one menu, whichever of them it is opened on.
  const manyMenu = (): MenuItem[] => {
    const files = selEntries.filter((e) => !e.foreign).map((e) => e.key), free = movable.length + freeFolders.length;
    return [
      ...(files.length ? [starRow(files)] : []),
      ...(free ? [
        { label: `Move ${nItems(free)} to…`, icon: 'folder', onClick: () => setMoving({ list: movable, folders: freeFolders }) },
      ] : []),
      { label: `Download ${nItems(sel.size)}`, icon: 'import', onClick: () => void downloadAll(selEntries, selFolders) },
      ...(free ? ['sep' as const, { label: `Delete ${nItems(free)}`, icon: 'trash', danger: true, onClick: () => void removeAll(movable, freeFolders) }] : []),
    ];
  };
  const entryMenu = (en: Entry): MenuItem[] => {
    if (sel.has(en.key) && sel.size > 1) return manyMenu();
    const base = entryMenuBase(en);
    if (en.foreign) return base;
    // A lesson's menu is the one it has everywhere (lib/lessonMenu.ts).
    if (en.cls || (en.doc?.kind === 'lesson' && !notWhole(en))) return lessonMenuOf(en);
    const star = starRow([en.key]);
    const tab: MenuItem[] = en.item || phone || !hasTabs() ? [] : [{ label: 'Open in a new tab', icon: 'open', onClick: () => (en.hand ? openHand(en.hand) : openE(en, { ctrlKey: true, metaKey: true, button: 0 })) }];
    const facts: MenuItem[] = phone ? (en.key === about ? [] : [{ label: 'Details', icon: 'info', onClick: () => setAbout(en.key) }]) : section === 'media' ? [{ label: 'Details', icon: 'info', onClick: () => (setDetails(true), setSel(new Set([en.key]))) }] : [];
    return [base[0], ...tab, star, ...facts, ...(base.length > 1 ? ['sep' as const] : []), ...base.slice(1)];
  };
  const madeOf = (d: SharedDoc) => (classLessons.list ?? []).filter((l) => l.fromFile === d.id);
  const lessonMenuOf = (en: Entry): MenuItem[] => {
    const { cls, doc: d } = en, prints = canPrint(modeOfItem(cls ?? d!));
    const rows = lessonRows({
      open: () => openE(en), newTab: !phone && hasTabs() && (() => openE(en, { ctrlKey: true, metaKey: true, button: 0 })),
      [starred.includes(en.key) ? 'unstar' : 'star']: () => toggleStar([en.key], !starred.includes(en.key)), details: phone ? en.key !== about && (() => setAbout(en.key)) : section === 'media' && (() => (setDetails(true), setSel(new Set([en.key])))),
      toClassPage: cls && (() => open(`/class/${cls.classId}`)),
      share: { run: () => (cls ? (setLessonWarned(false), setSharingLesson(cls)) : setSharing(d!)), swipe: 'Share' },
      fileLink: d && asHow(fileLinkRows(d)[0]),
      rename: d && { run: () => void askName(en.key), hint: hintOf('rename') },
      copy: d && (() => makeCopy(d)), toClass: d && withClasses && (() => setAddingTo(d)), toOtherClass: cls && !cls.shared && (() => setCopyingLesson(cls)),
      folder: d && (() => setMoving({ list: [en], folders: [] })),
      print: cls && prints && (() => setExporting(cls)), offline: prints && (() => void downloadOffline(en)),
      remove: d && { run: () => void removeE([en]), swipe: 'Delete' },
    }, d ? madeRows(madeOf(d), open) : []);
    // An organisation's own library is My Files' alone.
    return d && orgFolders.length ? [...rows.slice(0, -2), { label: `Copy to ${libName(myOrg)}…`, icon: 'copyall', onClick: () => setToOrg(d) }, ...rows.slice(-2)] : rows;
  };
  const entryMenuBase = (en: Entry): MenuItem[] => {
    if (en.hand || en.project || en.foreign)
      return [
        { label: 'Open', icon: 'fullscreen', onClick: () => openE(en) },
        ...(en.foreign && en.doc && libraries.some((f) => f.id === en.doc!.folder) ? libraryCopyRows(en.doc, () => void copyToMine(en.doc!), withClasses ? () => setPlacing({ d: en.doc!, school: libName(myOrg) }) : undefined) : []),
      ];
    if (en.doc && notWhole(en))
      return [
        { label: 'Open', icon: 'fullscreen', onClick: () => openE(en) },
        'sep',
        { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void removeE([en]) },
      ];
    if (en.doc)
      return [
        { label: 'Open', icon: 'fullscreen', onClick: () => openE(en) },
        { label: en.doc.kind === 'survey' ? 'Send…' : 'Share…', icon: 'person', swipe: en.doc.kind === 'survey' ? 'Send' : 'Share', onClick: () => setSharing(en.doc!) },
        ...fileLinkRows(en.doc),
        { label: 'Rename', icon: 'rename', hint: hintOf('rename'), onClick: () => void askName(en.key) },
        ...(en.doc.kind !== 'pd' && en.doc.kind !== 'file' ? [{ label: 'Make a copy', icon: 'copyall', onClick: () => makeCopy(en.doc!) } as MenuItem] : []),
        { label: 'Move to…', icon: 'folder', onClick: () => setMoving({ list: [en], folders: [] }) },
        ...(withClasses && en.doc.owner === uid && standsAlone(en.doc.kind) && en.doc.kind !== 'survey' ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => (en.doc!.kind === 'pdf' ? navigate(`/doc/${en.doc!.id}?add=1`) : setPlacing({ d: en.doc! })) } as MenuItem] : []),
        ...(en.doc.kind === 'minigame' ? [{ label: 'Download offline game', icon: 'import', onClick: () => void downloadOffline(en) } as MenuItem] : []), { label: en.doc.kind === 'minigame' ? 'Download the words' : 'Download', icon: 'import', onClick: () => (en.doc!.kind === 'file' ? saveFile(en) : void downloadAll([en])) } as MenuItem,
        ...(orgFolders.length ? [{ label: `Copy to ${libName(myOrg)}…`, icon: 'copyall', onClick: () => setToOrg(en.doc!) } as MenuItem] : []),
        'sep',
        { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void removeE([en]) },
      ];
    return [
      { label: en.task ? 'Edit' : 'Open', icon: en.task ? 'edit' : 'fullscreen', onClick: () => openE(en) },
      ...(en.item ? [{ label: 'Share…', icon: 'person', swipe: 'Share', onClick: () => setSharingMedia(en.item!) } as MenuItem] : []),
      { label: 'Rename', icon: 'rename', hint: hintOf('rename'), onClick: () => void askName(en.key) },
      { label: 'Move to…', icon: 'folder', onClick: () => setMoving({ list: [en], folders: [] }) },
      ...(withClasses && en.item && !en.item.link && (en.item.kind === 'audio' || en.item.kind === 'video') ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => setPlacing({ media: en.item! }) } as MenuItem] : []),
      en.item?.link ? { label: 'Open the link', icon: 'link', onClick: () => void downloadItem(en.item!).catch(() => {}) } : { label: en.task ? 'Download as .md' : 'Download', icon: 'import', hint: en.item?.script?.length ? '+ transcript' : undefined, onClick: () => void downloadAll([en]) },
      'sep',
      { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void removeE([en]) },
    ];
  };
  // Folders in Classes follow the classes: renaming one means renaming the class or topic there.
  const classOfFolder = (f: string) => entries.find((e) => e.cls && e.cls.className === f.split('/')[1])?.cls;
  const renameF = async (f: string) => {
    if (!inClasses(f)) return void (phone || setSel(new Set(['f:' + f])), askName('f:' + f));
    const parts = f.split('/'), cls = classOfFolder(f);
    if (parts.length < 2 || !cls) return void (await ask('The Classes folder follows your classes, so you can’t rename it here. Rename the class or topic instead.', { ok: 'Got it', cancel: '' }));
    const what = parts.length === 2 ? `the class “${parts[1]}”` : `the topic “${parts[parts.length - 1]}” in ${parts[1]}`;
    if (await ask(`This folder matches ${what}. To rename it, change the name in the class.`, { ok: 'Open the class', cancel: 'Cancel' })) open(`/class/${cls.classId}`);
  };
  const folderMenu = (f: string): MenuItem[] => sel.size > 1 && sel.has('f:' + f) ? manyMenu() : inClasses(f) ? [{ label: 'Open', icon: 'fullscreen', onClick: () => openFolder(f) }, ...(classOfFolder(f) ? [{ label: 'Open the class', icon: 'classes', onClick: () => open(`/class/${classOfFolder(f)!.classId}`) } as MenuItem] : [])] : [
    { label: 'Open', icon: 'fullscreen', onClick: () => openFolder(f) },
    { label: 'New folder inside', icon: 'plus', onClick: () => void newFolder(f) },
    ...(cutIds.length?[{label:'Paste items here',icon:'folder',onClick:()=>void pasteCut(f)} as MenuItem]:[]),
    { label: 'Rename', icon: 'rename', hint: hintOf('rename'), onClick: () => (phone ? void askName('f:' + f) : (openFolder(parentOf(f)), startRename('f:' + f))) },
    { label: 'Move to…', icon: 'folder', onClick: () => setMoving({ list: [], folders: [f] }) },
    { label: 'Download everything in it', icon: 'import', disabled: !countIn(f), onClick: () => void downloadAll([], [f]) },
    ...(phone && about !== 'f:' + f ? [{ label: 'Details', icon: 'info', onClick: () => setAbout('f:' + f) } as MenuItem] : []),
    'sep',
    { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void deleteF(f) },
  ];
  const pdfIn = useRef<HTMLInputElement>(null);
  const [pdfBusy, setPdfBusy] = useState('');
  // Any other file: kept as it is, to download and open elsewhere. A Word file can become a
  // Collab document instead.
  const anyIn = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState<{ f: File; to: string }[]>([]);
  const [word, setWord] = useState<{ f: File; lost: string[] | null; html?: string; title?: string; failed?: boolean; locked?: 'ask' | 'busy' | 'wrong' } | null>(null);
  // `file` is what was uploaded; `data` is what to read: the same file, or what was inside it once its password is given.
  const readWord = (file: File, data: Blob) => {
    void Promise.all([import('../lib/docxImport'), import('../collab/word/start')]).then(async ([{ docxToHtml, NeedsPassword }, { packStart }]) => {
      try {
        const r = await docxToHtml(data, file.name);
        setWord((x) => (x?.f === file ? { ...x, lost: r.lost, html: packStart(r.html, r.start), title: r.title, locked: undefined } : x));
      } catch (e) { setWord((x) => (x?.f === file ? { ...x, lost: [], ...(e instanceof NeedsPassword ? { locked: 'ask' as const } : { failed: true, locked: undefined }) } : x)); }
    }).catch(() => setWord((x) => (x?.f === file ? { ...x, lost: [], failed: true, locked: undefined } : x)));
  };
  // The password is used here, on this device, and forgotten.
  const unlockWord = async (file: File, password: string) => {
    setWord((x) => (x?.f === file ? { ...x, locked: 'busy' } : x));
    const { openWord, WrongPassword } = await import('../collab/word/office');
    try { readWord(file, await openWord(new Uint8Array(await file.arrayBuffer()), password)); }
    catch (e) { setWord((x) => (x?.f === file ? { ...x, ...(e instanceof WrongPassword ? { locked: 'wrong' as const } : { failed: true, locked: undefined }) } : x)); }
  };
  // The Word files waiting to be asked about, one at a time.
  const asked = words[0];
  useEffect(() => {
    if (!asked) return setWord(null);
    setWord({ f: asked.f, lost: null });
    readWord(asked.f, asked.f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  const nextWord = () => setWords((l) => l.slice(1));
  const keepWord = async () => {
    if (!uid || !asked) return;
    const { f, to } = asked;
    nextWord();
    setPdfBusy(`Uploading ${f.name}…`);
    const left = await uploadEach([f], () => saveUpload(f, 'other', { me: { uid, name: user?.displayName || 'Teacher' }, folder: to, picture: quality(), sound: savedQ() }));
    if (left.length) void tell(leftOutTitle(1, 1), { list: left.map(leftOutLine) });
    setPdfBusy('');
  };
  const wordToCollab = async () => {
    if (!uid || !asked || !word?.html) return;
    const { html, title } = word, { f, to } = asked, last = words.length === 1;
    nextWord();
    setPdfBusy('Making the Collab document…');
    let id = '';
    try {
      id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'doc', title, to);
      await saveStart(id, html);
      if (last && here.current) open(`/doc/${id}`);
    } catch {
      if (id) void removeSharedDoc(id).catch(() => {});
      void tell(`We couldn’t make “${f.name}” into a Collab document. Check your connection, then add it again.`);
    } finally {
      setPdfBusy('');
    }
  };
  const makeFile = useMakeFile(), nearMake = () => { if (uid) { readNamesAhead({ owner: uid, path: inClasses(folder) ? '' : folder }); fetchFilePage(); } };
  const makeDoc = (k: DocKind, mode?: LessonMode) => {
    if (!uid) return;
    const to = inClasses(folder) ? '' : folder;
    void makeFile({ ...makingFile(k, mode), ...(to ? { where: `“${leafOf(to)}”` } : {}) }, () => newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, k, '', to, { ...(mode ? { mode } : {}), toOpen: true }));
  };
  const photos = usePhotos(addFiles, { title: 'Add photos', many: true }), uploadRow: MenuItem = { label: 'Upload files…', icon: 'upload', onClick: () => anyIn.current?.click() };
  const newMenu: MenuItem[] = [
    { label: 'New folder', drawn: <FolderIcon size={22} />, onClick: () => void newFolder() },
    ...(phone ? photos.rows : []),
    uploadRow,
    'sep',
    ...newFileRows((k, mode) => void makeDoc(k, mode), { own: { recording: () => setDialog({ tab: 'record' }), video: () => open('/media/video/new') }, on: appOn }),
  ];
  useShortcutPlace(['files', 'start']);
  useNewHere(inClasses(folder) ? [] : [{ label: 'Folder', letter: 'F', icon: 'folder', run: () => void newFolder() }]);
  const emptyMenu: MenuItem[] = [
    ...(inClasses(folder) ? [] : [{ label: 'New folder', icon: 'folder', onClick: () => void newFolder() }, ...(phone ? photos.rows : []), uploadRow, { label: 'New', icon: 'plus', next: true, onClick: () => openNext(newMenu.slice(newMenu.indexOf('sep') + 1)) } as MenuItem, 'sep' as const]),
    ...(cutIds.length?[{label:'Paste items here',icon:'folder',hint:hintOf('paste'),disabled:inClasses(folder),onClick:()=>void pasteCut()} as MenuItem]:[]),
    ...(order.length ? [{ label: 'Select all', icon: 'selectAll', hint: hintOf('all'), onClick: picks.all } as MenuItem] : []),
  ];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (section !== 'media' && section !== 'home') || editing || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true], [role=separator], .wn-back')) return;
      if (pressed(e, 'cut') && (movable.length || freeFolders.length)) { e.preventDefault(); beginCut([...movable.map((x) => x.key), ...freeFolders.map((f) => 'f:' + f)]); }
      else if (pressed(e, 'paste') && cutIds.length) { e.preventDefault(); void pasteCut(); }
      else if (e.key === 'Escape') setCut([]);
      else if (pressed(e, 'rename') && one && !fixedOne) { e.preventDefault(); startRename(one); }
      else if (pressed(e, 'remove') && (selEntries.length || selFolders.length)) e.preventDefault(), void removeAll(selEntries, selFolders);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // A folder is renamed where it is kept; from the Start page that is another place.
  const startRename = (key: string) => {
    if (phone) return void askName(key);
    if (key.startsWith('f:') && section === 'home') setFolder(parentOf(key.slice(2)));
    window.setTimeout(() => (setSel(new Set([key])), setRenaming(key)));
  };
  const crumbs = folder ? folder.split('/').map((_, k, a) => a.slice(0, k + 1).join('/')) : [];
  const nameOf = (key: string, text: string, cls = 'ma-name') => nameBox(key, text, cls) ?? <span className={cls}>{text}</span>;
  const nameBox = (key: string, text: string, cls = 'ma-name') =>
    renaming === key ? (
      <span className="ma-renaming">
      <input
        className={'ma-rename ' + cls}
        defaultValue={text}
        autoFocus
        onFocus={(e) => {
          const v = e.target.value;
          const dot = key.startsWith('f:') ? -1 : v.search(/\.[a-z0-9]{1,5}$/i); // typing replaces the name, not .xlsx
          e.target.setSelectionRange(0, dot > 0 ? dot : v.length);
        }}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          // preventDefault: the same key press must not also press the button of a message this opens.
          if (e.key === 'Enter') (e.preventDefault(), (e.target as HTMLInputElement).blur());
          if (e.key === 'Escape') (setBadName(''), setRenaming(null));
        }}
        onInput={() => badName && setBadName('')}
        onBlur={(e) => { const box = e.target; void doRename(key, box.value).then((kept) => { if (!kept) window.setTimeout(() => box.isConnected && box.focus()); }); }}
        aria-label="New name"
        aria-invalid={!!badName || undefined}
        aria-describedby={badName ? 'ma-bad-name' : undefined}
      />
      {badName && <span id="ma-bad-name" className="ma-bad-name" role="alert">{badName}</span>}
      </span>
    ) : undefined;

  // ---------------------------------------------------------------- the folder tree
  const Tree = ({ parent, depth }: { parent: string; depth: number }) => (
    <>
      {kidsOf(parent).map((f) => (
        <span key={f} className="ma-folder" style={{ ['--d' as string]: depth }}>
          <button type="button" className={(section === 'media' && folder === f ? 'on' : '') + (dropOn === f ? ' drop' : '')} onClick={() => openFolder(f)} onContextMenu={(e) => openMenu(e, folderMenu(f))} {...folderDrop(f)}>
            <FolderIcon size={15} open={folder === f || dropOn === f} locked={inClasses(f)} />
            <span className="ma-fname">{leafOf(f) || 'Untitled folder'}</span> <b>{libraryReady ? countIn(f) : '…'}</b>
          </button>
          {inTree(folder, f) && <Tree parent={f} depth={depth + 1} />}
        </span>
      ))}
    </>
  );

  const editTask = tasks.find((t) => t.id === editing) ?? null;
  // The pane on the right: whatever is selected (one thing).
  const seen = phone ? about : one; // what Details is about
  const oneEntry = one && !one.startsWith('f:') ? pool.find((e) => e.key === one) ?? null : null;
  const oneFolder = one?.startsWith('f:') ? one.slice(2) : null;
  const seenEntry = phone ? (about && !about.startsWith('f:') ? pool.find((e) => e.key === about) ?? null : null) : oneEntry, seenFolder = seen?.startsWith('f:') ? seen.slice(2) : null;
  const pane = !!uid && (phone ? !!about : section === 'media' && details) && !!(seenEntry || seenFolder), shutPane = () => (phone ? setAbout('') : setDetails(false));
  const leave = (then: () => void) => { if (phone) setAbout(''); then(); }; // the sheet makes way for what it opens
  // Deleted, or moved out of reach: its sheet doesn't come back with it.
  useEffect(() => { if (about && libraryReady && !seenEntry && !seenFolder) setAbout(''); }, [about, libraryReady, !seenEntry && !seenFolder]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- Home and the shared tools row
  // + New: the same menu on Home and in My Files (a round + on phones). Class folders hold what the classes have.
  const addNew = inClasses(folder) ? null : phone ? (
    <PhoneMain label="New" onNear={nearMake} onClick={(e) => openMenuAt(e.currentTarget, newMenu)} />
  ) : (
    <span className="ma-add">
      <button type="button" className="btn primary" onPointerEnter={nearMake} onFocus={nearMake} onClick={(e) => openMenuAt(e.currentTarget, newMenu)} aria-haspopup="menu">
        + New
      </button>
    </span>
  );
  const peopleList = [...new Set([...entries, ...foreignDocs].flatMap(peopleOf))].sort((a, b) => a.localeCompare(b));
  const classList = [...new Set([...(classLessons.list ?? []).map((l) => l.className), ...(handIns ?? []).map((h) => h.className)])].sort((a, b) => a.localeCompare(b));
  const choices = {
    kinds, onKinds: setKinds, person, people: peopleList, onPerson: setPerson, changed, onChanged: setChanged, cls: clsF, classes: classList, onCls: setClsF,
    kindOptions: ALL_KINDS.map((k) => ({ k: k.k, label: k.label, count: (section === 'home' ? pool : entries.filter((e) => inTree(e.folder, folder))).filter((e) => e.kind === k.k).length })),
  };
  const nChosen = kinds.length + [person, changed, clsF].filter(Boolean).length;
  const find = <FindBox label="Filter these files" value={q} onChange={setQ} />;
  // One row: the box that finds, the filters, the order and how the files are shown. On a phone the filters are behind one button.
  const toolsRow = (home: boolean) => phone ? (
    <div className="ma-bar-row ma-tools ma-one">
      {find}
      <button type="button" className="ma-tool" aria-haspopup="dialog" onClick={() => setSheet(true)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>Filter{nChosen > 0 && <i>{nChosen}</i>}</button>
      {sheet && <FilterSheet {...choices} count={home ? homeFiles.length : shown.length} order={sort} onOrder={(k) => setSort(k as Sort)} onClose={() => setSheet(false)} />}
    </div>
  ) : (
    <div className={'ma-bar-row ma-tools' + (sel.size ? ' under' : '')} aria-hidden={sel.size > 0 || undefined}>
      {find}
      <FileFilters {...choices} />
      {tag && <button type="button" className="ap-chip on" onClick={() => setTag(null)}>{tag} ×</button>}
      {!home && (
        <button type="button" className="ma-tool wide af-order" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [
          ...ORDERS.map(([k, label]): MenuItem => ({ label, icon: sort === k ? 'check' : undefined, onClick: () => setSort(k) })), 'sep',
          { label: 'Group by kind', icon: group === 'type' ? 'check' : undefined, onClick: () => setGroup(group === 'type' ? 'none' : 'type') },
        ])}>{ORDERS.find(([k]) => k === sort)?.[1]}<Chevron size={14} /></button>
      )}
    </div>
  );
  const viewSwitch = (list: FilesView[]) => <ViewSwitch views={list} value={view === 'list' ? 'list' : view === 'time' && list.includes('time') ? 'time' : 'cards'} onPick={(k) => setView(k === 'cards' ? 'icons' : k)} />;
  // Files for this week: each says why it is here, from what the app knows (a lesson's planned date, self-practice
  // due, a hand-in, who shared it, when it was made or changed). Coming this week first, then the latest.
  const now = Date.now();
  const today0 = new Date(new Date(now).toDateString()).getTime();
  const dated = (what: string, t: number) => (t ? `${what} · ${ago(t, now)}` : what);
  const whyOf = (e: Entry, foreign: boolean): { reason: string; at: number; soon: boolean } => {
    if (foreign && e.doc) return { reason: dated(`From ${e.doc.ownerName}`, e.at), at: e.at, soon: false };
    if (e.cls) {
      const t = e.cls.schedule, due = e.cls.due;
      if (t && t >= today0 && t < today0 + 7 * 864e5) return { reason: `Teaching it ${ahead(t, now)} · ${e.cls.className}`, at: t, soon: true };
      if (due && due >= today0 && due < today0 + 7 * 864e5) return { reason: `Due ${ahead(due, now)} · ${e.cls.className}`, at: due, soon: true };
      return { reason: dated(`Added to ${e.cls.className}`, e.at), at: e.at, soon: false };
    }
    if (e.hand) return { reason: dated(`${e.hand.learner} added it`, e.at), at: e.at, soon: false };
    if (e.doc) {
      const made = e.doc.createdAt?.toMillis?.() ?? 0;
      const withOthers = Object.entries(e.doc.members ?? {}).some(([k, m]) => k !== uid && m.role === 'edit');
      if (made && e.at - made < 6e4) return { reason: dated(e.doc.kind === 'pdf' || e.doc.kind === 'file' ? 'You added it' : 'You made it', made), at: e.at, soon: false };
      return { reason: dated(`${withOthers ? 'Changed' : 'You changed it'}`, e.at), at: e.at, soon: false };
    }
    if (e.item) return { reason: dated(`${e.item.updatedAt ? 'You changed it' : 'You added it'}`, e.at), at: e.at, soon: false };
    if (e.project) return { reason: dated(`Being made`, e.at), at: e.at, soon: false };
    return { reason: dated(`Changed`, e.at), at: e.at, soon: false };
  };
  const classColour = new Map((classLessons.list ?? []).map((l) => [l.className, theme(l.themeColor).accent]));
  const myName = user?.displayName || 'You';
  const iconSub = (e: Entry) => (e.cls?.type && e.cls.type !== 'lesson' ? e.cls.type : subOf(e));
  // Small signs over a file’s picture.
  const marksOf = (e: Entry) => (
    <>
      {e.item?.duration ? <span className="ma-dur">{fmtTime(e.item.duration)}</span> : null}
      <span className="ma-badges">
        {starred.includes(e.key) && <span className={'ma-shared ma-starred' + madeNow('star' + e.key)} role="img" aria-label="Starred"><UiIcon name="star" size={11} /></span>}
        {e.item && sharedIds.has(e.item.id) && <SharedMark />}
        {(e.item?.script?.length ?? 0) > 0 && <span className="ma-badge" data-tip="Has a transcript"><UiIcon name="script" size={11} /></span>}
      </span>
    </>
  );
  const previewOf = (e: Entry) => {
    const yt = e.item?.link && e.item.kind === 'video' && /youtu/.test(e.item.link) ? `https://img.youtube.com/vi/${/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(e.item.link)?.[1] ?? ''}/mqdefault.jpg` : undefined;
    return { kind: e.kind, sub: iconSub(e), title: e.name || kindOf(e), colour: (e.cls && classColour.get(e.cls.className)) || kindColour(e.kind), img: (e.item?.kind === 'image' ? e.item.thumb || e.item.link : undefined) || yt || worldOf(e.doc), word: firstIn(e.doc), caption: e.item?.script?.[0]?.text, page: e.cls ? pageOfLesson(e.cls) : pageOfFile(e.doc) };
  };
  // Suggested first: what is taught or due this week, then the latest. Never only this week’s, so the page always
  // shows files when there are any.
  const homeFiles: HomeFile[] = (() => {
    const s = q.trim().toLowerCase();
    const list = pool.filter((e) => passes(e) && (!s || e.name.toLowerCase().includes(s))).map((e) => ({ e, why: whyOf(e, !!e.foreign) }));
    list.sort((a, b) => (a.why.soon !== b.why.soon ? (a.why.soon ? -1 : 1) : a.why.soon ? a.why.at - b.why.at : b.why.at - a.why.at));
    const top = list.slice(0, filtering ? 60 : 12);
    if (sort === 'name') top.sort((a, b) => a.e.name.localeCompare(b.e.name));
    else if (sort === 'type') top.sort((a, b) => ORDER[a.e.kind] - ORDER[b.e.kind] || a.e.name.localeCompare(b.e.name));
    else if (sort === 'size') top.sort((a, b) => b.e.size - a.e.size);
    return top.map(({ e, why }): HomeFile => {
      const owner = e.foreign ? e.doc!.ownerName : e.hand ? e.hand.learner : myName;
      return {
        key: e.key, name: e.name || kindOf(e), title: nameBox(e.key, e.name), kindLabel: kindOf(e), kind: e.kind, sub: iconSub(e),
        reason: why.reason, owner, ownerInitials: initials(owner), mine: !e.foreign && !e.hand,
        location: e.foreign ? 'Shared with me' : e.cls ? e.cls.className : e.hand ? e.hand.className : e.folder ? leafOf(e.folder) : 'My Files',
        preview: previewOf(e), marks: marksOf(e), starred: starred.includes(e.key), menu: () => entryMenu(e), drag: dragOf(e.key, fixed(e)),
      };
    });
  })();
  // Folders you use: the folders (a class's, or your own at the top) with the latest files in them.
  const homeFolders: HomeFolder[] = (() => {
    const latest = new Map<string, number>();
    for (const e of entries) {
      const top = inClasses(e.folder) ? e.folder.split('/').slice(0, 2).join('/') : e.folder.split('/')[0];
      if (!top || top === CLASSES) continue;
      latest.set(top, Math.max(latest.get(top) ?? 0, e.at));
    }
    return [...latest].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([path]) => {
      const n = countIn(path), files = n === 1 ? '1 file' : `${n} files`, name = leafOf(path);
      return {
        path, name, locked: inClasses(path),
        where: inClasses(path) ? `In my classes · ${files}` : `In My Files · ${files}`,
        colour: inClasses(path) ? classColour.get(name) ?? '#5d6f80' : 'var(--app-c, #2f6f9f)',
        menu: () => folderMenu(path), drag: { ...dragOf('f:' + path, inClasses(path)), ...folderDrop(path) }, over: dropOn === path,
      };
    });
  })();
  homeOrder.current = [...(filtering ? [] : homeFolders.map((f) => 'f:' + f.path)), ...homeFiles.map((f) => f.key)];
  // The places on the left, with counts where the app has them to hand.
  const PLACES: { k: string; label: string; icon: string; on: boolean; count?: number | string | null; go: () => void; drop?: ReturnType<typeof folderDrop> }[] = [
    { k: 'home', label: 'Start', icon: 'home', on: section === 'home', go: () => pick('home') },
    { k: 'files', label: 'My Files', icon: 'archive', on: section === 'media' && folder === '' && !recent && !starredView, count: libraryReady ? entries.length : '…', go: () => setFolder(''), drop: folderDrop('') },
    { k: 'shared', label: 'Shared', icon: 'groups', on: section === 'shared' || section === 'folders', go: () => pick('shared') },
    { k: 'recent', label: 'Recent', icon: 'timer', on: section === 'media' && recent, go: () => goTo({ section: 'media', folder: '', recent: true, starred: false }) },
    { k: 'starred', label: 'Starred', icon: 'star', on: section === 'media' && starredView, count: starred.length || null, go: () => goTo({ section: 'media', folder: '', recent: false, starred: true }) },
    { k: 'bin', label: 'Recently deleted', icon: 'trash', on: section === 'bin', go: () => pick('bin') },
  ];
  // The places are one row on a phone: the one you are in is always in sight.
  const placesRow = useRef<HTMLElement>(null), placeOn = PLACES.find((x) => x.on)?.k;
  useEffect(() => {
    const row = placesRow.current, on = phone ? row?.querySelector<HTMLElement>('[aria-current="page"]') : null;
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: lessMotion() ? 'auto' : 'smooth' });
  }, [placeOn, phone]);
  // The short space summary: lessons, recordings, pictures and other files; the full breakdown is in Settings.
  const spaceShown = [
    { label: 'Lessons', bytes: uses.lessons, colour: '#c8764a' },
    { label: 'Recordings', bytes: uses.recordings + uses.videos, colour: '#3f7a50' },
    { label: 'Pictures', bytes: uses.pictures, colour: '#6d5bd0' },
    { label: 'Other files', bytes: uses.documents + uses.pdfs + uses.others, colour: '#a9a49d' },
    { label: 'Recently deleted', bytes: uses.bin, colour: 'var(--muted)' },
  ];

  const cutOff = (key: string) => cutIds.includes(key);
  const tile = (en: Entry) => <FileTile key={en.key} id={en.key} name={en.name || kindOf(en)} title={nameBox(en.key, en.name)} picks={picks} menu={() => entryMenu(en)} drag={dragOf(en.key, fixed(en))} cut={cutOff(en.key)}
    icon={<FileIcon kind={en.kind} size={20} sub={iconSub(en)} />} preview={<FilePreview p={previewOf(en)} />} marks={marksOf(en)} note={[kindOf(en), en.at ? ago(en.at, now) : ''].filter(Boolean).join(' · ')} />;
  const folderTile = (f: string) => <FolderTile key={'f-' + f} id={'f:' + f} name={leafOf(f) || 'Untitled folder'} title={nameBox('f:' + f, leafOf(f))} picks={picks} menu={() => folderMenu(f)} drag={{ ...dragOf('f:' + f, inClasses(f)), ...folderDrop(f) }} cut={cutOff('f:' + f)}
    locked={inClasses(f)} over={dropOn === f} note={nItems(countIn(f))} />;
  // In the list, a folder's arrow shows what is in it below, indented. Its row is chosen and opened like a file's.
  const box = (key: string, name: string) => (touch || phone ? null : <PickBox id={key} name={name} picks={picks} />);
  const rowOf = (key: string, name: string, menu: () => MenuItem[]) => ({ role: 'row', tabIndex: 0, 'data-sel': key, 'data-cut': cutOff(key) || undefined, 'aria-selected': sel.has(key), 'aria-label': name, ...(renaming === key ? {} : picks.press(key)), onContextMenu: picks.menu(key, (e) => openMenu(e, picks.several(key, menu()))) });
  const folderRows = (f: string, depth: number): React.ReactNode[] => {
    const open = expanded.has(f);
    const head = (
      <div
        key={'f-' + f}
        {...rowOf('f:' + f, leafOf(f), () => folderMenu(f))}
        className={'ma-lrow ma-lfolder' + (dropOn === f ? ' drop' : '') + (sel.has('f:' + f) ? ' chosen' : '')}
        {...dragOf('f:' + f, inClasses(f))}
        {...folderDrop(f)}
      >
        <span role="gridcell" className="ma-lname" style={{ ['--depth' as string]: depth }}>
          {box('f:' + f, leafOf(f))}
          {!phone && <button type="button" className="ma-ltw" aria-expanded={open} aria-label={`What’s in ${leafOf(f)}`} onClick={(e) => (e.stopPropagation(), rowsWillMove('[data-sel]', true), setExpanded((x) => (x.has(f) ? new Set([...x].filter((y) => y !== f)) : new Set([...x, f]))))}><Chevron open={open} size={14} /></button>}
          <FolderIcon size={phone ? 24 : 18} locked={inClasses(f)} />
          {phone ? <span className="ma-lstack">{nameOf('f:' + f, leafOf(f), 'ma-lname-t')}<span className="ma-lmeta">Folder · {nItems(countIn(f))}</span></span> : nameOf('f:' + f, leafOf(f), 'ma-lname-t')}
        </span>
        <span role="gridcell" className="hint">Folder</span>
        <span role="gridcell" className="hint">{nItems(countIn(f))}</span>
        <span role="gridcell"/>
        <span role="gridcell"/>
        {phone && <span role="gridcell" className="ma-lmore-c"><button type="button" className="ma-lmore" aria-label={`More for ${leafOf(f)}`} aria-haspopup="menu" onClick={(e) => (e.stopPropagation(), openMenuAt(e.currentTarget, picks.several('f:' + f, folderMenu(f))))}><UiIcon name="more" size={18} /></button></span>}
      </div>
    );
    if (!open) return [head];
    return [head, ...kidsOf(f).flatMap((k) => folderRows(k, depth + 1)), ...filesIn(f).map((en) => row(en, depth + 1))];
  };
  const row = (en: Entry, depth = 0) => (
    <div key={en.key} {...rowOf(en.key, en.name, () => entryMenu(en))} {...dragOf(en.key, fixed(en))} className={'ma-lrow' + (sel.has(en.key) ? ' chosen' : '')}>
      <span role="gridcell" className="ma-lname" style={{ ['--depth' as string]: depth }}>
        {box(en.key, en.name)}
        {en.item && en.kind === 'image' && (en.item.thumb || en.item.link) ? <img className="ma-lthumb" src={en.item.thumb || en.item.link} alt="" draggable={false} /> : <FileIcon kind={en.kind} size={phone ? 24 : 18} sub={iconSub(en)} />}
        {phone ? <span className="ma-lstack">{nameOf(en.key, en.name, 'ma-lname-t')}<span className="ma-lmeta">{[kindOf(en), en.at ? dayOf(en.at) : ''].filter(Boolean).join(' · ')}</span></span> : nameOf(en.key, en.name, 'ma-lname-t')}
        {starred.includes(en.key) && <span className={'ma-star' + madeNow('star' + en.key)} aria-label="Starred" role="img"><UiIcon name="star" size={14} /></span>}
        {en.item && sharedIds.has(en.item.id) && <SharedMark />}
        {en.task && en.task.uses.length > 0 && (
          <span className="ma-linked" data-tip={`Linked in ${en.task.uses.length} ${en.task.uses.length === 1 ? 'lesson' : 'lessons'}`}>
            <ChainIcon />
          </span>
        )}
        {(en.item?.tags ?? []).slice(0, 2).map((t) => (
          <span key={t} className="ma-ltag">
            {t}
          </span>
        ))}
      </span>
      <span role="gridcell" className="hint">
        {kindOf(en)}
        {en.item?.duration ? ' · ' + fmtTime(en.item.duration) : ''}
      </span>
      <span role="gridcell" className="hint">{en.task ? (en.task.uses.length ? `${en.task.uses.length} ${en.task.uses.length === 1 ? 'lesson' : 'lessons'}` : '·') : en.item?.link ? 'Link' : formatBytes(en.size)}</span>
      <span role="gridcell" className="hint">{en.folder ? leafOf(en.folder) : '·'}</span>
      <span role="gridcell" className="hint">{dayOf(en.at)}</span>
      {phone && <span role="gridcell" className="ma-lmore-c"><button type="button" className="ma-lmore" aria-label={`More for ${en.name}`} aria-haspopup="menu" onClick={(e) => (e.stopPropagation(), openMenuAt(e.currentTarget, picks.several(en.key, entryMenu(en))))}><UiIcon name="more" size={18} /></button></span>}
    </div>
  );

  const selectionBar = (
    <SelectionBar picks={picks}>
      {one && <BarButton icon="fullscreen" label="Open" onClick={() => openKey(one)} />}
      {oneEntry?.doc && !oneEntry.foreign && <BarButton icon="person" label="Share" onClick={() => setSharing(oneEntry.doc!)} />}
      {!phone && (movable.length > 0 || freeFolders.length > 0) && <BarButton icon="cut" label="Cut" onClick={() => beginCut([...movable.map((e) => e.key), ...freeFolders.map((f) => 'f:' + f)])} />}
      {movable.length + freeFolders.length > 0 && <BarButton icon="folder" label="Move to…" onClick={() => setMoving({ list: movable, folders: freeFolders })} />}
      {(selEntries.some(canDownload) || selFolders.some(countIn)) && <BarButton icon="import" label="Download" onClick={() => void downloadAll(selEntries, selFolders)} />}
      {(movable.length > 0 || freeFolders.length > 0) && <BarButton icon="trash" label="Delete" onClick={() => void removeAll(movable, freeFolders)} />}
      {one && <BarButton icon="more" label="More" menu onClick={(e) => openMenuAt(e.currentTarget, oneFolder ? folderMenu(oneFolder) : oneEntry ? entryMenu(oneEntry) : [])} />}
    </SelectionBar>
  );
  const notLoaded = docsFailed && <div className="ma-full" role="alert"><b>We couldn’t load all your files.</b> Your files are safe. Check your connection and try again. <button type="button" className="btn small-btn" onClick={retryDocs}>Try again</button></div>;
  const showEverything = () => (setKinds([]), setPerson(''), setChanged(''), setClsF(''), setTag(null), setQ(''));

  return (
    <div className="shell lib-shell">
      <TopBar>
        <MainNav on="archive" />
      </TopBar>
      <div
        className={'ma' + (over ? ' dropping' : '') + (section === 'media' && details ? ' with-detail' : '')}
        onDragOver={(e) => {
          if ((section !== 'media' && section !== 'home') || !e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setOver(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        {over && <div className="ma-drop">Drop files here to add them{folder ? ` to ${leafOf(folder)}` : ''}</div>}
        <aside className="ma-side fh-side">
          <div className="fh-panel">
            <nav ref={placesRow} className="ma-nav ma-places" aria-label="My Files">
              {PLACES.map((x) => (
                <button key={x.k} type="button" className={x.on ? 'on' : ''} aria-current={x.on ? 'page' : undefined} onClick={x.go} {...(x.drop ?? {})}>
                  <UiIcon name={x.icon} size={16} />
                  <span className="ma-fname">{x.label}</span>
                  {x.count !== undefined && x.count !== null && <b>{x.count}</b>}
                </button>
              ))}
            </nav>
            {myOrg && <nav className="ma-nav ma-tree" aria-label={libName(myOrg)}><span className="ma-h">{libName(myOrg)}</span>{libraries.map((f) => <button key={f.id} type="button" className={section === 'library' && openLibrary?.id === f.id ? 'on' : ''} aria-current={section === 'library' && openLibrary?.id === f.id ? 'page' : undefined} onClick={() => chooseLibrary(f.id)}><FolderIcon size={16} /><span className="ma-fname">{f.name}</span></button>)}{!libraries.length && <span className="hint small">No folders here yet. Your organisation’s admins add them.</span>}</nav>}
            <nav className="ma-nav ma-tree" aria-label="Folders">
              <span className="ma-h">Folders</span>
              <Tree parent="" depth={1} />
              <button type="button" className="ma-new" onClick={() => void newFolder()}>
                <UiIcon name="plus" size={14} /> New folder
              </button>
            </nav>
            {tags.length > 0 && (
              <div className="ma-tags">
                <span className="ma-h">Tags</span>
                <span className="ma-tag-list">
                  {tags.map(([t, n]) => (
                    <button key={t} type="button" className={'ap-chip' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? null : t)}>
                      {t} <span className="hint">{n}</span>
                    </button>
                  ))}
                </span>
              </div>
            )}
          </div>
          <SpaceBox ready={libraryReady} total={total} gb={quota.gb} bytes={quota.bytes} parts={spaceShown} />
        </aside>

        {section === 'home' && (
          <main className="ma-main fh-main">
            <HomeView
              head={<h1 className="sr-only">My Files</h1>}
              make={<MyFilesRow onUploadPdf={() => pdfIn.current?.click()} />}
              tools={<>
                {acct?.over && <div className="ma-full" role="status"><b>Your space is full.</b> You can’t add new pictures, recordings or files until you delete some{quota.org ? ` or ${quota.org} gives you more space` : ' or ask us for more space'}.</div>}
                {notLoaded}
                <div className="ma-toolline"><div className="ma-toolwrap">
                  {selectionBar}
                  {toolsRow(true)}
                </div>{!phone && viewSwitch(['list', 'cards'])}{addNew}</div>
              </>}
              picks={picks}
              all={<button type="button" className="btn small-btn" onClick={() => setFolder('')}>See all your files</button>}
              folders={filtering ? [] : homeFolders}
              files={homeFiles}
              view={view === 'list' ? 'list' : 'grid'}
              ready={libraryReady}
              empty={filtering
                ? <div className="ma-empty fh-empty"><strong>Nothing matches</strong><span className="hint">Try another type, person, time or class.</span><button type="button" className="btn" onClick={showEverything}>Show everything</button></div>
                : <div className="ma-empty fh-empty"><strong>No files yet</strong><span className="hint">No files yet. {phone ? 'Make or add one with + New.' : 'Make one with + New, or drop files here to add them.'}</span></div>}
            />
          </main>
        )}
        {section === 'library' && uid && <main className="ma-main">{openLibrary ? <Suspense fallback={<Loader label="Opening the library" />}><FolderPane key={openLibrary.id} f={openLibrary} uid={uid} me={{ uid, name: user?.displayName || 'Teacher' }} /></Suspense> : <div className="ma-empty"><strong>Nothing in {libName(myOrg)} yet</strong><span className="hint">Your organisation’s admins haven’t added any folders yet.</span></div>}</main>}
        {section === 'bin' && uid && <main className="ma-main"><FileBin uid={uid} docs={allDocs || []} items={allItems || []} /></main>}
        {section === 'docs' && uid && (
          <main className="ma-main">
            <div className="ma-head">
              <div className="ma-head-text">
                <h1 className="page-title">In my classes</h1>
              </div>
            </div>
            <ArchiveDocs uid={uid} />
          </main>
        )}
        {(section === 'shared' || section === 'folders') && uid && (
          <main className="ma-main">
            <SharedPlace uid={uid} lessons={classLessons.withMe} onOpenLesson={(l, e) => open(`/class/${l.classId}/lesson/${l.itemId}`, e)} />
          </main>
        )}
        {section === 'colleagues' && <Navigate to="/people?show=colleagues" replace />}
        {section === 'media' && (
          <main className="ma-main">
            <div className={'ma-head' + (folder || recent || starredView ? '' : ' is-root')}>
              <div className="ma-head-text">
                <nav className="ma-crumbs" aria-label="Where you are">
                  <button type="button" className={folder ? '' : 'here'} onClick={() => setFolder('')} {...folderDrop('')}>
                    My Files
                  </button>
                  {crumbs.map((c) => (
                    <span key={c} className="ma-crumb">
                      <span className="ma-crumb-sep" aria-hidden="true">›</span>
                      <button type="button" className={c === folder ? 'here' : ''} onClick={() => setFolder(c)} onContextMenu={(e) => openMenu(e, folderMenu(c))} {...folderDrop(c)}>
                        {leafOf(c)}
                      </button>
                    </span>
                  ))}
                </nav>
                <h1 className="page-title">{recent ? 'Recent' : starredView ? 'Starred' : folder ? leafOf(folder) : 'My Files'}</h1>
              </div>
              {addNew}
              {/* Classes hold what the classes have; new things are made in My Files. */}
            </div>
            {acct?.over && <div className="ma-full" role="status"><b>Your space is full.</b> You can’t add new pictures, recordings or files until you delete some{quota.org ? ` or ${quota.org} gives you more space` : ' or ask us for more space'}.</div>}
            {notLoaded}
            {/* The selection bar sits over the tools, so nothing below moves when files are picked. */}
            <div className="ma-toolline"><div className="ma-toolwrap">
            {cutIds.length>0&&<div className="ma-selbar" role="status"><span>{cutIds.length} {cutIds.length===1?'item is':'items are'} ready to move.{inClasses(folder)?' Choose one of your own folders.':''}</span><button type="button" className="btn small-btn" disabled={inClasses(folder)} onClick={()=>void pasteCut()}>Paste items here</button><button type="button" className="btn small-btn" onClick={()=>setCut([])}>Cancel cut</button></div>}
            {selectionBar}
              {toolsRow(false)}
            </div>
              {/* Still there while files are chosen. */}
                {!phone && viewSwitch(['list', 'cards', 'time'])}
                <button type="button" className={'ma-tool' + (details ? ' on' : '')} aria-pressed={details} aria-label="Details" data-tip={details ? 'Hide details' : 'Show details'} onClick={() => setDetails(!details)}><UiIcon name="info" size={17} /></button>
            </div>
            <PickHow />
            <div ref={filesRef} className={'ma-files' + (band ? ' boxing' : '')} data-hold onPointerDown={marquee} onContextMenu={(e) => !(e.target as HTMLElement).closest('[data-sel]') && openMenu(e, emptyMenu)}>
              {!libraryReady && shown.length === 0 && subFolders.length === 0 ? (
                <Loader label="Opening your files" />
              ) : shown.length === 0 && subFolders.length === 0 ? (
                <div className="ma-empty">
                  <UiIcon name="archive" size={28} />
                  <strong>{starredView && !filtering ? 'Nothing starred yet' : entries.length ? (filtering ? 'Nothing matches' : 'This folder is empty') : 'No files yet'}</strong>
                  <span className="hint">{starredView && !filtering ? phone ? 'Press ••• beside a file and choose Star. Starred files appear here, wherever they are.' : 'Right-click a file and choose Star to find it here quickly.' : filtering ? 'Try another search, type, person, time, class or tag.' : entries.length ? phone ? 'Make or add something with + New.' : 'Make something with + New, or drop files here to add them.' : 'Pictures, recordings and videos from your tasks are here. You can also save tasks here to use again in other lessons.'}</span>
                  {filtering && <button type="button" className="btn" onClick={showEverything}>Show everything</button>}
                </div>
              ) : view === 'list' ? (<div className="ma-swipes">
                {phone && <RowSwipe menu={(k) => { const e = shown.find((x) => x.key === k); return e ? entryMenu(e) : k.startsWith('f:') ? folderMenu(k.slice(2)) : []; }} />}
                <div className={'ma-list' + (phone ? ' ma-phone' : '')} role="grid" aria-multiselectable="true" aria-label="Files" style={phone ? undefined : columns.style}>
                  {!phone && <span className="ma-lrow ma-lhead" role="row" onContextMenu={(e) => openMenu(e, [{ label: 'Reset column widths', icon: 'sync', onClick: columns.reset }])}>
                    {([['Name','name'],['Kind','type'],['Size','size'],['Folder',''],['Changed','new']] as [string,Sort|''][]).map(([label,by],i)=>{const on=!!by&&by===sort,up=by==='name'||by==='type'?!back:back;return <span key={label} role="columnheader" aria-sort={on?(up?'ascending':'descending'):undefined}>{by?<button type="button" className={'ma-sorter'+(on?' on':'')} onClick={()=>sortBy(by)}>{label}{on&&<Chevron open={up} size={13}/>}</button>:label}{columns.handle(i)}</span>;})}
                  </span>}
                  {subFolders.flatMap((f) => folderRows(f, 0))}
                  {groups.map(([g, list]) => (
                    <span key={g || 'all'} role="rowgroup" style={{ display: 'contents' }}>
                      {g && <span className="ma-group-h list" role="row"><span role="gridcell" aria-colspan={5}>{g}</span></span>}
                      {list.map((en) => row(en))}
                    </span>
                  ))}
                </div></div>
              ) : view === 'time' ? (
                <div className="ma-time">
                  {months(shown).map(([m, list]) => (
                    <section key={m} className="ma-tm">
                      <span className="ma-tm-h">
                        <i aria-hidden="true" />
                        <b>{m}</b>
                        <span className="hint">{nItems(list.length)}</span>
                      </span>
                      <div className="ma-tm-strip">
                        {list.map((en) => (
                          <span key={en.key} className="ma-tm-it">
                            <span className="ma-tm-day">{dayOf(en.at)}</span>
                            {tile(en)}
                          </span>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <>
                  {/* Folders first, then the files, under their own headings (or one for each kind when grouped). */}
                  {subFolders.length > 0 && (
                    <section className="ma-group" aria-label="Folders">
                      <h2 className="fh-kick">Folders</h2>
                      <div className="ftile-folders">{subFolders.map(folderTile)}</div>
                    </section>
                  )}
                  {groups.filter(([, list]) => list.length).map(([g, list]) => (
                    <section key={g || 'files'} className="ma-group" aria-label={g || 'Files'}>
                      <h2 className="fh-kick">{g || 'Files'}</h2>
                      <div className="ftile-grid">{list.map(tile)}</div>
                    </section>
                  ))}
                </>
              )}
              {band && <span className="ma-box" style={{ left: band.x, top: band.y, width: band.w, height: band.h }} aria-hidden="true" />}
            </div>
          </main>
        )}

        {pane && <Facts phone={phone} onClose={shutPane}>
        {seenEntry?.item && <Detail key={seenEntry.key} onShare={phone ? () => leave(() => setSharingMedia(seenEntry.item!)) : undefined} uid={uid!} item={seenEntry.item} folders={allFolders} shared={sharedIds.has(seenEntry.item.id)} onOpen={open} onClose={() => shutPane()} />}
        {seenEntry?.cls && (
          <FileFacts key={seenEntry.key} icon={<FileIcon kind="lesson" size={40} sub={subOf(seenEntry)} />} title={seenEntry.cls.title} kind={kindOf(seenEntry)} changed={seenEntry.at}
            where={['Classes', seenEntry.cls.className, seenEntry.cls.topic].filter(Boolean).join(' › ')} onWhere={() => open(`/class/${seenEntry.cls!.classId}`)}
            people={Object.entries(seenEntry.cls.editors ?? {}).map(([id, name]) => ({ id, name: String(name), can: 'Can edit' }))} owner={uid ? { id: uid, name: 'You' } : undefined}
            onOpen={() => leave(() => openE(seenEntry))} onShare={() => leave(() => (setLessonWarned(false), setSharingLesson(seenEntry.cls!)))} menu={() => entryMenu(seenEntry)} onClose={() => shutPane()}
            note="To move or rename this lesson, open its class." />
        )}
        {seenEntry?.doc && (
          <FileFacts key={seenEntry.key} icon={<FileIcon kind={seenEntry.kind} size={40} sub={subOf(seenEntry)} />} title={seenEntry.doc.title} kind={kindOf(seenEntry)} changed={seenEntry.at} made={seenEntry.doc.createdAt?.toMillis?.()}
            where={placeOf(seenEntry.folder)} onWhere={() => leave(() => openFolder(seenEntry.folder))} size={seenEntry.size > 0 ? formatBytes(seenEntry.size) : undefined} classes={seenEntry.doc.kind === 'lesson' && withClasses && seenEntry.doc.owner === uid ? madeOf(seenEntry.doc) : undefined}
            people={[
              ...Object.entries(seenEntry.doc.members ?? {}).map(([id, m]) => ({ id, name: m.name, can: ROLES.find((r) => r.k === m.role)?.label })),
              ...Object.entries(seenEntry.doc.classes ?? {}).map(([id, c]) => ({ id, name: c.name, can: 'The whole class' })),
            ]} owner={{ id: seenEntry.doc.owner, name: seenEntry.doc.owner === uid ? 'You' : seenEntry.doc.ownerName }}
            onOpen={() => leave(() => openE(seenEntry))} onShare={notWhole(seenEntry) ? undefined : () => leave(() => setSharing(seenEntry.doc!))} menu={() => entryMenu(seenEntry)} onClose={() => shutPane()} />
        )}
        {seenEntry?.task && <TaskDetail key={seenEntry.key} task={seenEntry.task} onOpen={() => leave(() => openE(seenEntry))} onDownload={() => downloadTask(seenEntry.task!)} onRemove={() => void removeE([seenEntry])} onClose={() => shutPane()} />}
        {seenEntry && (seenEntry.hand || seenEntry.project) && (
          <FileFacts key={seenEntry.key} icon={<FileIcon kind={seenEntry.kind} size={40} />} title={seenEntry.name} kind={kindOf(seenEntry)} changed={seenEntry.at}
            where={seenEntry.hand ? `Classes › ${seenEntry.hand.className} › Handed in` : 'Media Editor'} onOpen={() => leave(() => openE(seenEntry))} menu={() => entryMenu(seenEntry)} onClose={() => shutPane()}
            note={seenEntry.hand ? `${seenEntry.hand.learner} handed it in.` : 'You haven’t finished this video. Open it to carry on.'} />
        )}
        {seenFolder && (
          <FolderDetail
            key={seenFolder}
            locked={inClasses(seenFolder)}
            path={seenFolder}
            items={all.filter((i) => inTree(i.folder, seenFolder))}
            tasks={tasks.filter((t) => inTree(t.folder, seenFolder))}
            folders={allFolders.filter((f) => f.startsWith(seenFolder + '/'))}
            onOpen={() => leave(() => setFolder(seenFolder))}
            onRename={() => leave(() => void renameF(seenFolder))}
            onDownload={() => void downloadAll([], [seenFolder])}
            onDelete={() => void deleteF(seenFolder)}
            onClose={() => shutPane()}
          />
        )}
        </Facts>}
        {section === 'media' && details && uid && !oneEntry && !oneFolder && (
          <FolderDetail
            key={'here-' + folder}
            here
            locked={inClasses(folder)}
            path={folder}
            items={all.filter((i) => inTree(i.folder, folder))}
            tasks={tasks.filter((t) => inTree(t.folder, folder))}
            folders={allFolders.filter((f) => (folder ? f.startsWith(folder + '/') : true))}
            extra={[['Lessons, collab documents and more', entries.filter((e) => inTree(e.folder, folder) && (e.cls || e.doc)).length]]}
            onOpen={() => {}}
            onRename={() => void renameF(folder)}
            onDownload={() => void downloadAll([], [folder])}
            onDelete={() => void deleteF(folder)}
            onClose={() => setDetails(false)}
          />
        )}
        {photos.fields}
        <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && addFiles([e.target.files[0]]), (e.target.value = ''))} />
        <input ref={anyIn} type="file" multiple hidden onChange={(e) => (e.target.files?.length && addFiles(Array.from(e.target.files)), (e.target.value = ''))} />
        {pdfBusy && <span className="ma-toast" role="status">{pdfBusy}</span>}
        {word && (
          <Window title={<>Turn “{word.f.name}” into a Collab document?</>} label="A Word file" size="md" className="ma-word" onClose={nextWord}
      actions={<>
        <button type="button" className="btn" onClick={nextWord}>
                  {words.length > 1 ? 'Don’t add it' : 'Cancel'}
                </button>
                <button type="button" className="btn" onClick={() => void keepWord()}>
                  Keep it as a Word file
                </button>
                {appOn('collab') && <button type="button" className="btn primary" disabled={!word.html} onClick={() => void wordToCollab()}>
                  Make a Collab document
                </button>}
      </>}
    >
      {words.length > 1 && <p className="hint">{words.length - 1 === 1 ? 'There’s one more Word file after this one.' : `There are ${words.length - 1} more Word files after this one.`}</p>}
      <p>You can write in a Collab document with colleagues and learners, right here. If you keep the Word file, you can download it and open it in Word.</p>
              {word.lost === null ? (
                <p className="hint">Reading the file…</p>
              ) : word.locked ? (
                <WordPassword busy={word.locked === 'busy'} wrong={word.locked === 'wrong'} onOpen={(p) => void unlockWord(word.f, p)} />
              ) : word.failed ? (
                <p className="ma-word-warn">We couldn’t read this Word file, so you can only keep it as it is.</p>
              ) : (
                <div className="ma-word-warn">
                  <strong>Some things may be missing.</strong> The new document has the text and formatting, lists, tables, pictures, links, headers and footers, notes, comments and tracked changes. Check the document against the Word file.
                  {word.lost.length > 0 && (
                    <>
                      <span className="ma-word-l">These parts of the file won’t be in the document:</span>
                      <ul>
                        {word.lost.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
    </Window>
        )}
        {exporting && <WorksheetDialog classId={exporting.classId} itemId={exporting.itemId} onClose={() => setExporting(null)} />}
        {dialog && space && <MediaDialog classId={space} tab={dialog.tab} file={dialog.file} folder={folder} noArchive onPictures={addFiles} onClose={() => setDialog(null)} onPick={() => setDialog(null)} onMake={(kind) => openMaker(kind, { into: 'files', classId: space, folder })} />}
        {pdf && <PdfPreview bytes={pdf.bytes} name={pdf.name} onClose={() => setPdf(null)} />}
        {toOrg && <ToOrgDialog school={libName(myOrg)} d={toOrg} folders={orgFolders} me={{ uid: uid ?? '', name: user?.displayName || 'Teacher' }} onClose={() => setToOrg(null)} />}
        {moving && <MoveDialog uid={uid!} folders={allFolders.filter((f) => !inClasses(f) && !moving.folders.some((x) => inTree(f, x)))} names={[...moving.folders.map(leafOf), ...moving.list.map((entry) => entry.name)]} count={moving.list.length + moving.folders.length} from={moving.list.length + moving.folders.length === 1 ? moving.list[0]?.folder ?? parentOf(moving.folders[0]) : null} onClose={() => setMoving(null)}
          onMove={(to) => (void (moving.folders.length ? relocate([...moving.list.map((x) => x.key), ...moving.folders.map((f) => 'f:' + f)], to) : moveTo(moving.list, to)), setMoving(null))} />}
        {placing && <Suspense fallback={null}><AddFile {...placing} onClose={() => setPlacing(null)} /></Suspense>}
        {copyingLesson && <CopyDialog kind="lesson" fromClass={copyingLesson.classId} itemId={copyingLesson.itemId} title={copyingLesson.title} onClose={() => setCopyingLesson(null)} />}
        {addingTo && <Suspense fallback={null}><CopyToClass docId={addingTo.id} title={addingTo.title} type={addingTo.ltype} mode={storedModeOf(addingTo)} onClose={() => setAddingTo(null)} /></Suspense>}
        {sharingLesson && !lessonWarned && (
        <Window title={<>Share “{sharingLesson.title}”</>} label="Share the lesson" size="sm" role="alertdialog" onClose={() => setSharingLesson(null)}
      actions={<>
        <button type="button" className="btn" onClick={() => setSharingLesson(null)}>
                Cancel
              </button>
              <button type="button" className="btn primary" onClick={() => setLessonWarned(true)}>
                I understand, share it
              </button>
      </>}
    >
      <p>The colleagues you share it with edit the lesson in {sharingLesson.className} itself. You and your learners see their changes straight away.</p>
    </Window>
      )}
      {sharingLesson && lessonWarned && dir && (
        <SharePeople
          teachersOnly
          noRoles
          itemName={sharingLesson.title}
          ownerName={user?.displayName || 'You'}
          members={Object.fromEntries(Object.entries(sharingLesson.editors ?? {}).map(([k, n]) => [k, { role: 'edit' as const, name: n, kind: 'teacher' as const }]))}
          onShare={(people) => shareLesson(sharingLesson, people)}
          onTell={(people, note, me) => sendLessonInChat(sharingLesson, me, people, note)}
          email={{
            icon: 'lesson', open: null, teachersOnly: true,
            link: async (people) => { const fresh = people.filter((p) => !sharingLesson.editors?.[p.key]); if (fresh.length) await shareLesson(sharingLesson, fresh); return { type: 'lesson', classId: sharingLesson.classId, itemId: sharingLesson.itemId }; },
            linkNote: 'They can change the lesson in the class itself.',
            copies: copiesOfLesson(sharingLesson.classId, sharingLesson.itemId, sharingLesson.title), copyOf: { type: 'lesson', classId: sharingLesson.classId, itemId: sharingLesson.itemId },
          }}
          onRemove={(k) => void unshareLesson(sharingLesson, k)}
          onClose={() => setSharingLesson(null)}
        />
      )}
      {sharingMedia && <ShareDialog what={shareOfMedia(sharingMedia)} onClose={() => setSharingMedia(null)} />}
      {sharing && <DocShareDialog d={sharing} onClose={() => setSharing(null)} />}
      {together && <RecordTogether onClose={() => setTogether(false)} />}
        {editTask && uid && <TaskWindow uid={uid} task={editTask} onClose={() => setEditing(null)} />}
      </div>
    </div>
  );
}

/** Details: beside the files on a computer, in the usual sheet on a phone. */
const Facts = ({ phone, onClose, children }: { phone: boolean; onClose: () => void; children: React.ReactNode }) => (phone ? <PhoneSheet title="Details" className="ma-facts-sheet" onClose={onClose}>{children}</PhoneSheet> : <>{children}</>);

function SharedMark() {
  return (
    <span className="ma-shared" data-tip="Shared with colleagues" aria-label="Shared">
      <UiIcon name="groups" size={11} />
    </span>
  );
}

function months(list: Entry[]): [string, Entry[]][] {
  const m = new Map<string, Entry[]>();
  [...list].sort((a, b) => b.at - a.at).forEach((e) => {
    const k = monthOf(e.at);
    m.set(k, [...(m.get(k) ?? []), e]);
  });
  return [...m];
}


function BigPicture({ item }: { item: ArchiveItem }) {
  const url = useImageSrc(item.home?.classId ?? '', item.home ? 'media:' + item.home.mediaId : item.link ?? '');
  return url ? <img className="ma-big" src={url} alt="" /> : <span className="pic-wait" />;
}

function Detail({ uid, item, folders, shared, onOpen, onShare, onClose }: { onShare?: () => void; uid: string; item: ArchiveItem; folders: string[]; shared: boolean; onOpen: (to: string, e?: Click) => void; onClose: () => void }) {
  const [uses, setUses] = useState<Awaited<ReturnType<typeof findUses>> | 'loading' | null>(null);
  const [name, setName] = useState(item.name);
  const [tagText, setTagText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [dl, setDl] = useState('');
  const [sharing, setSharing] = useState(false);

  const save = (patch: Parameters<typeof archiveUpdate>[2]) => archiveUpdate(uid, item, patch).catch(() => {});
  const addTag = () => {
    const t = tagText.trim().replace(/^#/, '');
    if (t && !item.tags.includes(t)) save({ tags: [...item.tags, t] });
    setTagText('');
  };
  const classes = new Set([item.home?.classId, ...Object.keys(item.copies ?? {})].filter((c) => c && !c.startsWith('user:'))).size;
  return (
    <aside className="ma-detail" aria-label={item.name}>
      <div className="ma-detail-head">
        <span className="pop-type">{item.kind === 'image' ? 'Picture' : item.kind === 'video' ? 'Video' : 'Sound'}</span>
        <button type="button" className="ma-x big" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="ma-preview">{item.kind === 'image' ? <BigPicture item={item} /> : item.home ? <MediaPlayer classId={item.home.classId} mediaId={item.home.mediaId} title={item.name} teacher /> : null}</div>
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== item.name) void archiveUpdate(uid, item, { name: name.trim() }).catch((e) => { setName(item.name); void tell(nameFailed(e)); }); else setName(item.name); }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </label>
      <label className="field">
        <span>Folder</span>
        <NSelect value={item.folder} onChange={(e) => save({ folder: e.target.value })}>
          <option value="">My Files</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {'\u00a0\u00a0'.repeat(f.split('/').length - 1)}
              {leafOf(f)}
            </option>
          ))}
        </NSelect>
      </label>
      <div className="field">
        <span>Tags</span>
        <span className="ma-tag-edit">
          {item.tags.map((t) => (
            <span key={t} className="sed-chip">
              {t}
              <button type="button" aria-label={`Remove the tag ${t}`} onClick={() => save({ tags: item.tags.filter((x) => x !== t) })}>
                ×
              </button>
            </span>
          ))}
          <input aria-label={item.tags.length ? 'Add a tag' : 'Add tags: unit 4, food, B1…'}
            value={tagText}
            placeholder={item.tags.length ? 'Add a tag' : 'Add tags: unit 4, food, B1…'}
            onChange={(e) => setTagText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag();
              } else if (e.key === 'Backspace' && !tagText && item.tags.length) save({ tags: item.tags.slice(0, -1) });
            }}
            onBlur={addTag}
          />
        </span>
      </div>
      {!!item.credits?.length && (
        <div className="field">
          <span>Credits</span>
          <ul className="ma-credits">{item.credits.map((c) => <li key={c}>{c}</li>)}</ul>
          <button type="button" className="btn small-btn" onClick={() => void navigator.clipboard.writeText(item.credits!.join('\n')).then(() => setDl('Credits copied.'), () => setDl('We couldn’t copy the credits. Select and copy them yourself.'))}>Copy the credits</button>
        </div>
      )}
      <span className="ma-detail-acts">
        <button
          type="button"
          className="btn small-btn"
          onClick={async () => {
            setDl('Getting the file…');
            await downloadItem(item).catch(() => setDl('We couldn’t download the file. Try again.'));
            setDl('');
          }}
        >
          <UiIcon name={item.link ? 'link' : 'import'} size={14} /> {item.link ? 'Open the link' : 'Download'}
        </button>
        {item.kind !== 'image' && !item.link && item.home && (
          <button type="button" className="btn small-btn" onClick={(e) => onOpen(item.kind === 'video' ? `/media/video/file-${item.id}` : `/media/recording/${item.id}`, e)}>
            <UiIcon name="edit" size={14} /> Open in Media Editor
          </button>
        )}
        <button type="button" className="btn small-btn" onClick={onShare ?? (() => setSharing(true))}>
          <UiIcon name="link" size={14} /> Share…
        </button>
      </span>
      {sharing && (
        <ShareDialog
          what={shareOfMedia(item)}
          onClose={() => setSharing(false)}
        />
      )}
      {dl && <span className="hint">{dl}</span>}
      {item.kind !== 'image' && item.home && (
        <div className="field">
          <span>Karaoke script</span>
          <span className="hint">{item.script?.length ? `${item.script.length} lines${item.script.some((l) => l.t !== null) ? ', timed' : ', not timed yet'}. If you change the script here, it changes in every lesson that uses it.` : 'No script yet.'}</span>
          <button type="button" className="btn small-btn" style={{ alignSelf: 'flex-start' }} onClick={(e) => item.home && onOpen(recordingEditorUrl(item.home.classId, item.home.mediaId, item.id), e)}>
            <UiIcon name="script" size={14} /> {item.script?.length ? 'Edit the script and timing' : 'Add a script'}
          </button>
        </div>
      )}
      <dl className="ma-facts">
        <dt>Space</dt>
        <dd>{item.link ? 'None (a link)' : formatBytes(spaceOf(item))}</dd>
        {item.duration ? (
          <>
            <dt>Length</dt>
            <dd>{fmtTime(item.duration)}</dd>
          </>
        ) : null}
        {item.way && (
          <>
            <dt>How people speak</dt>
            <dd>{WAY_NAMES[item.way]}</dd>
          </>
        )}
        <dt>Used in</dt>
        <dd>
          {classes ? (
            <button type="button" className="btn link small ma-uses-btn" onClick={() => (uses && uses !== 'loading' ? setUses(null) : (setUses('loading'), void findUses(item).then(setUses, () => setUses([]))))}>
              {classes} {classes === 1 ? 'class' : 'classes'} · {uses && uses !== 'loading' ? 'hide the lessons' : 'show the lessons'}
            </button>
          ) : (
            'No class yet'
          )}
        </dd>
        {shared && (
          <>
            <dt>Shared</dt>
            <dd>With colleagues</dd>
          </>
        )}
        <dt>Added</dt>
        <dd>{said(item.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
        {item.link && (
          <>
            <dt>Address</dt>
            <dd className="ma-link">
              <a href={item.link} target="_blank" rel="noopener noreferrer">
                {item.link.replace(/^https?:\/\//, '')}
              </a>
            </dd>
          </>
        )}
      </dl>
      {uses && (
        <div className="ma-uses">
          {uses === 'loading' ? (
            <span className="hint">Checking your lessons…</span>
          ) : uses.length === 0 ? (
            <span className="hint">Not used in any lesson.</span>
          ) : (
            [...new Map(uses.map((u) => [u.classId + u.itemId, u])).values()].map((u) => (
              <Link key={u.classId + u.itemId} to={`/class/${u.classId}/lesson/${u.itemId}`} className="ma-use">
                <FileIcon kind="lesson" size={22} />
                <span>
                  <b>{u.lesson}</b>
                  <span className="hint">
                    {u.cls} · {uses.filter((x) => x.classId === u.classId && x.itemId === u.itemId).map((x) => x.task).join(', ')}
                  </span>
                </span>
              </Link>
            ))
          )}
        </div>
      )}
      {confirm ? (
        <span className="ma-confirm">
          <span className="hint">Delete the file from My Files? Lessons that already use it will keep it.</span>
          <button type="button" className="btn small-btn" onClick={() => setConfirm(false)}>
            Keep
          </button>
          <button type="button" className="btn small-btn danger" onClick={() => (archiveRemove(uid, item.id, item).catch(() => {}), onClose())}>
            Remove
          </button>
        </span>
      ) : (
        <button type="button" className="btn link ma-remove" onClick={() => setConfirm(true)}>
          <UiIcon name="trash" size={14} /> Remove from the library
        </button>
      )}
    </aside>
  );
}

// A copy of a file into a folder of the organisation library.
function ToOrgDialog({ d, school, folders, me, onClose }: { d: SharedDoc; /** What the school's files are called. */ school: string; folders: DriveFolder[]; me: { uid: string; name: string }; onClose: () => void }) {
  const recentKey = 'recent-org-folders:' + me.uid;
  const [recent] = useState<string[]>(() => {try{return JSON.parse(localStorage.getItem(recentKey) || '[]');}catch{return [];}});
  const [to, setTo] = useState(folders.find(folder => folder.id === recent[0])?.id ?? folders[0]?.id ?? '');
  const [error,setError] = useState('');
  const [busy, setBusy] = useState('');
  const go = async () => {
    const f = folders.find((x) => x.id === to);
    if (!f) return;
    setBusy('Copying…');setError('');
    try {
      await copyFile(d, me, f as unknown as Parameters<typeof copyFile>[2]);
      try {localStorage.setItem(recentKey,JSON.stringify([f.id,...recent.filter(id => id !== f.id)].slice(0,6)));}catch {/* local history is optional */}
      onClose();
      void tell(`${d.title} is in ${f.name} now, in ${school}. Your own copy stays in My Files.`);
    } catch (e) {
      console.error(e);
      setBusy('');setError('We couldn’t make the copy. Try again.');
    }
  };
  return (
    <Window title={`Copy to ${school}`} label={`Copy to ${school}`} onClose={onClose} closeDisabled={!!busy} size="md" steady className="wn-dest"
      note={busy ? <span role="status">{busy}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={!!busy}>Cancel</button>
        <button type="button" className="btn primary" disabled={!to || !!busy} onClick={() => void go()}>Copy</button>
      </>}>
        <span className="hint">Teachers who can open the folder can use the copy of “{d.title}”. Your own file stays as it is.</span>
        <DestinationPicker label="Organisation folders" items={[...folders].sort((a,b) => {const ai = recent.indexOf(a.id),bi = recent.indexOf(b.id);return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi) || a.name.localeCompare(b.name);}).map(folder => ({id:folder.id,label:folder.name,detail:recent.includes(folder.id) ? 'Recently used' : school}))} selected={to} onSelect={setTo} breadcrumbs={school}/>
        {to && <div className="destination-summary"><strong>{folders.find(folder => folder.id === to)?.name}</strong><br/>{folders.find(folder => folder.id === to)?.access.all !== 'none' ? 'Everyone who can open this folder can see the copy.' : 'Only the people and groups with access to this folder can see the copy.'} Your original stays in My Files.</div>}
        {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}
