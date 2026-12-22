import { DestinationPicker } from '../components/WorkWindows';
import { Window } from '../components/Window';
import {useResourceColumns} from '../components/ResizableColumns';
import { FileBin } from './FileBin';
import { createPortal } from 'react-dom';
import { useAccount, useSpaceLimit, noteSpace, useMyOrg, useDrive, useAppOn, libName, type DriveFolder } from '../lib/admin';
import { copyFile } from '../lib/copyFile';
import { NSelect } from '../components/Select';
import { newSharedDoc, removeSharedDoc, restoreSharedDoc, renameDoc, setDocPath, useMyDocs, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { MyFilesRow } from '../startPages/MyFilesRow';
import { ShareDialog as DocShareDialog, SharePeople as DocSharePeople } from './DocPage';
import { shareLesson, unshareLesson, useClassLessons, useHandIns, type ClassLesson, type HandIn } from '../lib/classFiles';
import { useDirectory } from '../lib/directory';
import { usePhone } from '../lib/useMedia';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FileDocs, ArchiveDocs, ArchiveShared, downloadTask, taskMd } from './ArchiveLibrary';
import { moveLibTasks, removeLibTask, restoreLibTask, renameLibTask, type LibTask } from '../lib/libtasks';
import { ChainIcon, FolderDetail, TaskDetail, TaskWindow } from './LibraryParts';
import { RecordTogether } from './StudioSession';
import { ShareDialog } from '../components/ShareDialog';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FileLink, newTab, useOpenFile, type Click } from '../lib/openFile';
import { TopBar, initials } from '../components/TopBar';
import { FileFilters, HomeView, SpaceBox, ago, ahead, changedSince, type Changed, type HomeFile, type HomeFolder } from './FilesHome';
import { theme } from '../lib/themes';
import { kindColour } from '../components/FileIcon';
import { MainNav } from './ColleaguesPage';
import { UiIcon } from '../components/UiIcon';
import { Loader } from '../components/Loader';
import { useAuth } from '../lib/auth';
import { arrayRemove, arrayUnion, doc as fsDoc, onSnapshot as fsSnap, updateDoc as fsUpdate } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addFolder, archiveRemove, archiveRestore, archiveUpdate, downloadItem, downloadZip, findUses, formatBytes, inTree, leafOf, moveItems, parentOf, removeFolderMarks, renameFolder, useArchive, useFolders, type ArchiveItem } from '../lib/archive';
import { makeFolder } from '../lib/newFolder';
import { useMyShares } from '../lib/sharing';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { useImageSrc } from '../editor/PackNode';
import { MediaPlayer } from '../media/Player';
import { recordingEditorUrl } from '../lib/recordingScript';
import { fmtTime } from '../lib/sound';
import { MediaDialog, type MediaTab } from '../media/MediaDialog';
import { WorksheetDialog } from '../components/WorksheetDialog';
import { MAX_PDF, openPdf, pageSizes, saveFilePdf } from '../pdf/pdfData';
import { MAX_FILE, downloadAnyFile, extOf, isWord, saveAnyFile, saveStart } from '../lib/fileStore';
import { FileIcon, FolderIcon } from '../components/FileIcon';
import { ask, tell } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { kindLabel } from '../lib/itemKind';
import { canPrint, modeOfItem, MODES, MODE_ICON, MODE_LABEL, type LessonMode } from '../lib/lessonMode';
import { uploadPicture, type PicQuality } from '../editor/PackNode';

const FolderPane = lazy(() => import('./LibraryPage').then((m) => ({ default: m.FolderPane })));

// The resources library: pictures, sounds, videos and tasks the teacher keeps, in folders, to use
// in any lesson. Works like a folder on a computer: icons, a list or a timeline; click to select,
// double-click to open, drag a box to select several, drag onto a folder to move, right-click for
// more, type over a name to rename it. The pane on the right shows whatever is selected.

const KINDS = [
  { k: 'image', label: 'Pictures', icon: 'picture' },
  { k: 'audio', label: 'Recordings', icon: 'music' },
  { k: 'video', label: 'Videos', icon: 'video' },
] as const;
type Kind = 'game' | 'image' | 'audio' | 'video' | 'task' | 'lesson' | 'doc' | 'slides' | 'flash' | 'pd' | 'pdf' | 'storyboard' | 'file' | 'design';
const ALL_KINDS: { k: Kind; label: string }[] = [{ k: 'game', label: 'Games' }, { k: 'lesson', label: 'Lessons' }, { k: 'doc', label: 'Collab documents' }, { k: 'flash', label: 'Flashcards' }, { k: 'pd', label: 'Reading Journal' }, { k: 'pdf', label: 'PDFs' }, { k: 'design', label: 'Designs' }, ...KINDS.map((k) => ({ k: k.k as Kind, label: k.label })), { k: 'file', label: 'Other files' }];
const COLLAB_KINDS: Kind[] = ['doc', 'slides', 'pdf', 'file', 'design'];
type Sort = 'new' | 'name' | 'size' | 'type';
type Group = 'none' | 'type';
type View = 'icons' | 'list' | 'time';
const VIEWS: { k: View; label: string }[] = [
  { k: 'icons', label: 'Icons' },
  { k: 'list', label: 'List' },
  { k: 'time', label: 'Timeline' },
];
const MOVE = 'application/x-ll-media';
const monthOf = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : 'Earlier');
const dayOf = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const nItems = (n: number) => (n === 1 ? '1 item' : `${n} items`);
const kindName = (k: string) => ({ game: 'Game', image: 'Picture', video: 'Video', task: 'Task', audio: 'Recording', lesson: 'Lesson', doc: 'Collab document', pdf: 'PDF', slides: 'Slides', flash: 'Flashcards', pd: 'Reading Journal', design: 'Design' })[k] ?? 'File';
const ORDER: Record<Kind, number> = { game: 4.5, lesson: 0, task: 1, doc: 2, slides: 3, flash: 4, pd: 5, pdf: 6, storyboard: 7, image: 8, audio: 9, video: 10, file: 11, design: 7.5 };

// The space an item takes: its size in each class that has a copy.
const spaceOf = (i: ArchiveItem) => (i.size || 0) * (1 + Object.keys(i.copies ?? {}).filter((c) => c !== i.home?.classId).length) + (i.thumb?.length ?? 0);

// One thing in the library, whatever it is.
type Entry = { key: string; kind: Kind; name: string; folder: string; at: number; size: number; item?: ArchiveItem; task?: LibTask; doc?: SharedDoc; cls?: ClassLesson; hand?: HandIn };
const CLASSES = 'Classes';
const entryOfLesson = (l: ClassLesson): Entry => ({ key: `l:${l.classId}/${l.itemId}`, kind: 'lesson', name: l.title, folder: `${CLASSES}/${l.className.replace(/\//g, '-')}${l.topic ? '/' + l.topic.replace(/\//g, '-') : ''}`, at: l.at, size: 0, cls: l });
// A learner's hand-in: in the class's folder, under Handed in and the learner's name.
const entryOfHandIn = (h: HandIn): Entry => ({ key: `h:${h.classId}/${h.id}`, kind: h.type.startsWith('image/') ? 'image' : h.type.startsWith('audio/') ? 'audio' : h.type.startsWith('video/') ? 'video' : 'pdf', name: h.name, folder: `${CLASSES}/${h.className.replace(/\//g, '-')}/Handed in/${h.learner.replace(/\//g, '-')}`, at: h.at, size: 0, hand: h });
const inClasses = (f: string) => f === CLASSES || f.startsWith(CLASSES + '/');
const dlName = (d: SharedDoc) => { const x = extOf(d.file?.name ?? ''); return !x || d.title.toLowerCase().endsWith('.' + x) ? d.title : `${d.title}.${x}`; };
// A lesson is one of three types (online when it was made before types); self-practice and older exams have none.
const modeOfEntry = (e: Entry) => (e.kind !== 'lesson' ? null : e.cls ? modeOfItem(e.cls) : modeOfItem(e.doc));
const kindOf = (e: Entry) => { const m = modeOfEntry(e); return m ? MODE_LABEL[m] : e.kind === 'lesson' ? kindLabel(e.cls ?? e.doc) : kindName(e.kind); };
const subOf = (e: Entry) => (e.doc?.kind === 'file' ? extOf(e.doc.file?.name ?? e.doc.title) || 'file' : e.kind === 'lesson' ? modeOfEntry(e) ?? (e.cls?.type ?? e.doc?.ltype) : undefined);
const entryOfDoc = (d: SharedDoc): Entry => ({ key: 'd:' + d.id, kind: d.kind as Kind, name: d.title, folder: d.path ?? '', at: d.updatedAt?.toMillis?.() ?? d.createdAt?.toMillis?.() ?? 0, size: d.size ?? 0, doc: d });
const entryOfItem = (i: ArchiveItem): Entry => ({ key: i.id, kind: i.kind, name: i.name, folder: i.folder, at: i.createdAt, size: spaceOf(i), item: i });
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
const PLACE_NAME: Record<string, string> = { recent: 'Recent', starred: 'Starred', shared: 'Shared with me', folders: 'Shared folders', docs: 'In my classes', bin: 'Recycle bin' };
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

export function MediaArchive() {
  const { user } = useAuth();
  const uid = user?.uid;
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
  const markers = useFolders(uid);
  const shares = useMyShares(uid);
  const sharedIds = useMemo(() => new Set((shares ?? []).map((s) => s.src?.archiveId).filter(Boolean) as string[]), [shares]);
  const [cutIds,setCutIds]=useState<string[]>([]),[pasting,setPasting]=useState(false);
  useEffect(()=>{if(!uid)return;try{const v=JSON.parse(sessionStorage.getItem('elt.resources.cut.'+uid)||'[]');setCutIds(Array.isArray(v)?v.filter(x=>typeof x==='string'):[]);}catch{setCutIds([]);}},[uid]);
  const setCut=(ids:string[])=>{setCutIds(ids);try{if(uid)sessionStorage.setItem('elt.resources.cut.'+uid,JSON.stringify(ids));}catch{}};
  // Starred: kept with the teacher's account (users/{uid}.starredFiles), so it follows them.
  const [starred, setStarred] = useState<string[]>([]);
  useEffect(() => { if (!uid) return; return fsSnap(fsDoc(db, 'users', uid), (d) => { const v = d.data()?.starredFiles; setStarred(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); }, () => {}); }, [uid]);
  const toggleStar = (keys: string[], on: boolean) => {
    if (!uid || !keys.length) return;
    setStarred((s) => (on ? [...new Set([...s, ...keys])] : s.filter((k) => !keys.includes(k))));
    void fsUpdate(fsDoc(db, 'users', uid), { starredFiles: on ? arrayUnion(...keys) : arrayRemove(...keys) }).catch(() => tell('We couldn’t save your star just now. Check your connection and try again.'));
  };
  const setFolder = (f: string, replace = false) => goTo({ section: 'media', folder: f, recent: false, starred: false }, replace);
  // From anywhere in My Files, such as its start page or the folders at the side.
  const openFolder = (f: string) => setFolder(f);
  const [kinds, setKindsS] = useState<Kind[]>(() => stored('ll.maKinds', [] as Kind[])); // none chosen: everything
  const setKinds = (k: Kind[]) => (setKindsS(k), store('ll.maKinds', k));
  const [tag, setTag] = useState<string | null>(null);
  // The tools row's other filters (FileFilters): someone, when it changed, a class. Kept only while the page is open.
  const [person, setPerson] = useState('');
  const [changed, setChanged] = useState<Changed>('');
  const [clsF, setClsF] = useState('');
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q') || '');
  const [searching, setSearching] = useState(() => new URLSearchParams(window.location.search).has('q'));
  const [sort, setSortS] = useState<Sort>(() => stored('ll.maSort', 'new' as Sort));
  const setSort = (v: Sort) => (setSortS(v), store('ll.maSort', v));
  const [group, setGroupS] = useState<Group>(() => stored('ll.maGroup', 'none' as Group));
  const setGroup = (v: Group) => (setGroupS(v), store('ll.maGroup', v));
  const [viewChosen, setViewS] = useState<View>(() => stored('ll.maView2', 'icons' as View));
  // Phones always show a list, like Drive: each row has ⋮ for its actions (an action sheet).
  const view: View = phone ? 'list' : viewChosen;
  const setView = (v: View) => (setViewS(v), store('ll.maView2', v));
  const [dialog, setDialog] = useState<{ tab: MediaTab; file?: File } | null>(null);
  const makePdfRef = useRef<(f: File) => Promise<void>>(async () => {});
  const uploadRef = useRef<(l: File[]) => Promise<void>>(async () => {});
  const [upBusy, setUpBusy] = useState('');
  const [over, setOver] = useState(false);
  const [moving, setMoving] = useState<Entry[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // a library task open in its window
  const [renaming, setRenaming] = useState<string | null>(null); // an entry key or 'f:' + path
  const [together, setTogether] = useState(false);
  const space = uid ? 'user:' + uid : '';
  const quality = (): PicQuality => {
    const v = stored<string>('ll.picQuality', 'standard');
    return v === 'high' || v === 'small' ? v : 'standard';
  };
  const addPictures = async (pics: File[]) => {
    if (!pics.length || !space) return;
    setUpBusy(pics.length > 1 ? `Adding ${pics.length} pictures…` : 'Adding the picture…');
    try {
      for (const f of pics) await uploadPicture(space, f, quality(), undefined, inClasses(folder) ? "" : folder);
      setUpBusy('');
    } catch {
      setUpBusy('We couldn’t add a picture. Try a smaller one.');
    }
  };
  // A picture copied anywhere (a screenshot, a map) can be pasted straight into the folder.
  const picIn = useRef<HTMLInputElement>(null);
  const addRef = useRef(addPictures);
  addRef.current = addPictures;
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
  // Pictures go straight in; a sound opens the editor first.
  const addFiles = (list: FileList | File[]) => {
    const files = Array.from(list);
    void addPictures(files.filter((f) => f.type.startsWith('image/')));
    const sound = files.find((f) => f.type.startsWith('audio/') || f.type.startsWith('video/'));
    if (sound) setDialog({ tab: 'upload', file: sound });
    // PDFs open to write on; any other file is kept as it is.
    const pdf = files.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (pdf) void makePdfRef.current(pdf);
    const rest = files.filter((f) => f !== pdf && f !== sound && !f.type.startsWith('image/') && !f.type.startsWith('audio/') && !f.type.startsWith('video/'));
    if (rest.length) void uploadRef.current(rest);
  };

  const { mine: allDocs, withMe: docsWithMe } = useMyDocs(uid || undefined, true);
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
  // These sources arrive separately. Until all have answered, a zero count is only
  // a partial result and must not be presented as an empty library.
  const libraryReady = items !== null && allDocs !== null && libTasks !== null && classLessons.list !== null && handIns !== null;
  const entries = useMemo(() => [...all.map(entryOfItem), ...ownDocs.map(entryOfDoc), ...(classLessons.list ?? []).map(entryOfLesson), ...(handIns ?? []).map(entryOfHandIn)], [all, ownDocs, classLessons.list, handIns]);
  const [sharingLesson, setSharingLesson] = useState<ClassLesson | null>(null);
  const [exporting, setExporting] = useState<ClassLesson | null>(null);
  const [lessonWarned, setLessonWarned] = useState(false);
  const [sharing, setSharing] = useState<SharedDoc | null>(null);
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
    return [...list].sort(by);
  }, [entries, folder, kinds, tag, q, sort, filtering, view, recent, starredView, starred, person, changed, clsF]);
  const subFolders = filtering || view === 'time' || recent || starredView ? [] : kidsOf(folder);
  const groups: [string, Entry[]][] = group === 'type' ? ALL_KINDS.map((k) => [k.label, shown.filter((e) => e.kind === k.k)] as [string, Entry[]]).filter(([, l]) => l.length) : [['', shown]];
  const docBytes = (allDocs ?? []).reduce((s, d) => s + (d.size ?? 0), 0);
  // Lessons are measured a few times an hour (scripts/space.mjs) and count too.
  const lessonBytes = acct?.lessonBytes ?? 0;
  const total = (allItems || []).reduce((s, i) => s + spaceOf(i), 0) + docBytes + lessonBytes;
  useEffect(() => void (uid && allItems !== null && allDocs !== null && noteSpace(uid, total - lessonBytes)), [uid, allItems, allDocs, total, lessonBytes]);

  // ---------------------------------------------------------------- selecting
  // Click selects one, Ctrl/Cmd or Shift click adds, and dragging on the empty space draws a box
  // that selects what it touches. Folders are 'f:' + path.
  const [sel, setSel] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const cursor = useRef<string | null>(null);
  const order = [...subFolders.map((f) => 'f:' + f), ...groups.flatMap(([, l]) => l.map((e) => e.key))];
  useEffect(() => setSel(new Set()), [folder, kinds.join(), tag, q, section, person, changed, clsF]);
  const select = (id: string, e: React.MouseEvent | { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
    if (e.shiftKey && anchor.current) {
      const a = order.indexOf(anchor.current);
      const b = order.indexOf(id);
      if (a >= 0 && b >= 0) return setSel(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1)));
    }
    anchor.current = id;
    cursor.current = id;
    if (e.metaKey || e.ctrlKey) return setSel((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
    setSel(new Set([id]));
  };
  const selEntries = shown.filter((e) => sel.has(e.key));
  const selFolders = subFolders.filter((f) => sel.has('f:' + f));
  const one = sel.size === 1 ? [...sel][0] : null;
  // Lessons and hand-ins follow their classes: they are not moved, renamed or removed here.
  const movable = selEntries.filter((e) => !e.cls && !e.hand);
  const fixedOne = !!one && selEntries.some((e) => e.key === one && (e.cls || e.hand));
  const filesRef = useRef<HTMLDivElement>(null);
  const columns=useResourceColumns(uid||'',filesRef);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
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
      setBox(r);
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
      setBox(null);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  // ---------------------------------------------------------------- actions
  const [busy, setBusy] = useState('');
  const newFolder = async (inside = section === 'media' ? folder : '') => {
    if (!uid) return;
    let path: string | null;
    try { path = await makeFolder(uid, allFolders, inside); }
    catch { await tell('We couldn’t make the folder. Check your connection and try again.'); return; }
    if (!path) return;
    if (inside !== folder) openFolder(inside);
    setSel(new Set(['f:' + path]));
  };
  const doRename = async (key: string, name: string) => {
    setRenaming(null);
    const n = name.trim();
    if (!n || !uid) return;
    if (key.startsWith('f:')) {
      const f = key.slice(2);
      const leaf = n.replace(/\//g, '-');
      if (leaf === leafOf(f)) return;
      const to = parentOf(f) ? `${parentOf(f)}/${leaf}` : leaf;
      if (allFolders.some((x) => x.toLocaleLowerCase() === to.toLocaleLowerCase())) return void tell('A folder with that name already exists here.');
      let folderRenamed = false;
      try {
        await renameFolder(uid, f, to, all, allFolders);
        folderRenamed = true;
        const results = await Promise.allSettled([
          ...tasks.filter((t) => inTree(t.folder, f)).map((t) => moveLibTasks(uid, [t.id], to + t.folder.slice(f.length))),
          ...ownDocs.filter((d) => inTree(d.path || '', f)).map((d) => setDocPath(d.id, to + (d.path || '').slice(f.length))),
        ]);
        if (results.some((result) => result.status === 'rejected')) throw new Error('Some contents could not be moved.');
      } catch {
        await tell('We couldn’t finish renaming this folder and moving everything inside it. Check both folder names and retry any items left behind.');
        if (folderRenamed && inTree(folder, f)) setFolder(to + folder.slice(f.length), true);
        setSel(new Set(['f:' + (folderRenamed ? to : f)]));
        return;
      }
      if (inTree(folder, f)) setFolder(to + folder.slice(f.length), true);
      setSel(new Set(['f:' + to]));
      return;
    }
    const e = entries.find((x) => x.key === key);
    if (!e || n === e.name || e.cls) return;
    if (e.item) await archiveUpdate(uid, e.item, { name: n }).catch((e) => void tell(e.message));
    else if (e.task) await renameLibTask(uid, e.task.id, n).catch(() => void tell('We couldn’t rename this task. Try again.'));
    else if (e.doc) await renameDoc(e.doc.id, n).catch((e) => void tell(e.message));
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
    const list = picked.filter((e) => !e.cls && !e.hand);
    const binned = [...list.filter((e) => e.item || e.doc), ...inside.filter((e) => e.item || e.doc)];
    const moving = inside.filter((e) => e.task);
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
    const failed: Entry[] = [];
    for (const e of binned) {
      try {
        if (e.item) await archiveRemove(uid, e.item.id, e.item);
        else if (e.doc) await removeSharedDoc(e.doc.id);
      } catch { failed.push(e); }
    }
    for (const e of list.filter((x) => x.task)) {
      try { await removeLibTask(uid, e.task!); } catch { failed.push(e); }
    }
    let foldersLeft = 0;
    for (const f of folders) {
      const tasksHere = moving.filter((e) => inTree(e.folder, f)).map((e) => e.task!.id);
      try { if (tasksHere.length) await moveLibTasks(uid, tasksHere, parentOf(f)); } catch { failed.push(...moving.filter((e) => inTree(e.folder, f))); }
      // Keep the folder while anything in it is still there, so nothing is left without a place.
      if (failed.some((e) => inTree(e.folder, f)) || stuck.some((e) => inTree(e.folder, f))) { foldersLeft++; continue; }
      try { await removeFolderMarks(uid, f, allFolders); } catch { foldersLeft++; }
    }
    if (folders.some((f) => inTree(folder, f)) && !foldersLeft) setFolder(parentOf(folders.find((f) => inTree(folder, f))!), true);
    setSel(new Set(failed.map((e) => e.key)));
    const gone = [...binned, ...list.filter((x) => x.task)].filter((e) => !failed.includes(e));
    const movedBack = moving.filter((e) => !failed.includes(e));
    const foldersGone = foldersLeft ? [] : removedFolders;
    if (gone.length || foldersGone.length) showUndo(what, async () => {
      for (const f of foldersGone) await addFolder(uid, f);
      for (const e of gone) {
        if (e.item) await archiveRestore(uid, e.item);
        else if (e.doc) await restoreSharedDoc(e.doc);
        else if (e.task) await restoreLibTask(uid, e.task);
      }
      for (const f of [...new Set(movedBack.map((e) => e.folder))]) await moveLibTasks(uid, movedBack.filter((e) => e.folder === f).map((e) => e.task!.id), f);
      setSel(new Set(gone.map((e) => e.key)));
    });
    const problems = [
      failed.length ? `We couldn’t delete ${failed.length === 1 ? '1 item' : `${failed.length} items`}: ${failed.map((e) => e.name).join(', ')}. They’re still selected, so you can try again.` : '',
      stuck.length ? `${stuck.length === 1 ? 'A class lesson or hand-in' : `${stuck.length} class lessons or hand-ins`} can’t be deleted here, so ${foldersLeft === 1 ? 'its folder stays' : 'their folders stay'}.` : '',
      lockedOut.length ? 'Class folders can’t be deleted here. Delete them in the class.' : '',
    ].filter(Boolean);
    if (problems.length) await tell(problems.join(' '));
  };
  const deleteF = (f: string) => removeAll([], [f]);
  const removeE = (list: Entry[]) => removeAll(list, []);
  const downloadOffline = async (entry: Entry) => {
    setBusy('Preparing offline HTML and embedding media…');
    try {
      const {makeOfflineFile,saveOfflineFile} = await import('../offline/export');
      const file = await makeOfflineFile({doc:entry.doc,lesson:entry.cls});
      if(file.warnings.length && !(await ask('Some content needs internet and will be labelled in the file:\n'+file.warnings.join('\n'),{ok:'Download with these notes'}))) {setBusy('');return;}
      saveOfflineFile(file);setBusy('');
    } catch(error) {setBusy('');await tell(error instanceof Error?error.message:'Could not prepare the offline file.');}
  };
  const download = async (list: Entry[], folders: string[] = []) => {
    const every = [...new Map([...list, ...entries.filter((e) => folders.some((f) => inTree(e.folder, f)))].map((e) => [e.key, e])).values()];
    if (!every.length) return;
    if(every.length===1&&!folders.length&&(every[0].cls||every[0].doc?.kind==='lesson'))return downloadOffline(every[0]);
    if (every.length === 1 && !folders.length && every[0].doc?.kind === 'file') return void downloadAnyFile(every[0].doc.id, every[0].doc.file ? { ...every[0].doc.file, name: dlName(every[0].doc) } : undefined).catch((error) => void tell(error instanceof Error ? error.message : 'We couldn’t download the file just now. Try again.'));
    if (every.length === 1 && !folders.length && (every[0].item || every[0].task)) return every[0].item ? void downloadItem(every[0].item).catch(() => {}) : every[0].task && downloadTask(every[0].task);
    setBusy('Putting the files together…');
    const base = folders.length === 1 && !list.length ? folders[0] : folder;
    try {
      // Documents, slides, flashcards, reading, PDFs and lessons, each in the form used outside the app.
      const { sharedDocFiles, classLessonFiles } = await import('../lib/folderExport');
      const others = every.filter((e) => e.doc || e.cls);
      const made: { folder: string; name: string; data: Uint8Array }[] = [];
      for (let i = 0; i < others.length; i++) {
        const e = others[i];
        setBusy(`Making the files… ${i + 1} of ${others.length}`);
        const out = await (e.doc ? sharedDocFiles(e.doc) : classLessonFiles(e.cls!)).catch(() => { throw new Error(`Could not prepare “${e.name}”. No ZIP was saved.`); });
        if (!out.length) throw new Error(`“${e.name}” produced no file. No ZIP was saved.`);
        made.push(...out.map((f) => ({ folder: e.folder, name: f.name, data: f.data })));
      }
      await downloadZip(
        every.filter((e) => e.item).map((e) => e.item!),
        folders.length === 1 && !list.length ? leafOf(folders[0]) : folder ? leafOf(folder) : 'My Files',
        base,
        (d, t) => setBusy(`Putting the files together… ${d} of ${t}`),
        every.filter((e) => e.task).map((e) => ({ folder: e.folder, name: e.name, text: taskMd(e.task!) })),
        made,
      );
      setBusy('');
    } catch (error) {
      setBusy('');
      await tell(error instanceof Error ? error.message : 'We couldn’t make the download. Try fewer items.');
    }
  };
  const moveTo = async (list: Entry[], to: string) => {
    if (!uid) return;
    if (inClasses(to)) return;
    list = list.filter((e) => !e.cls && !e.hand);
    const moving = list.filter((e) => e.folder !== to);
    const outcomes = await Promise.allSettled(moving.map((e) =>
      e.item ? moveItems(uid, [e.item], to) : e.task ? moveLibTasks(uid, [e.task.id], to) : e.doc ? setDocPath(e.doc.id, to) : Promise.resolve()));
    const failed = moving.filter((_, index) => outcomes[index].status === 'rejected');
    setSel(new Set(failed.map((e) => e.key)));
    if (failed.length) await tell(`${failed.length} ${failed.length === 1 ? 'item could' : 'items could'} not be moved: ${failed.map((e) => e.name).join(', ')}. The remaining selection is ready to retry.`);
  };
  const beginCut=(ids:string[])=>setCut(ids.filter(id=>id.startsWith('f:')?!inClasses(id.slice(2)):entries.some(e=>e.key===id&&!e.cls&&!e.hand)));
  const pasteCut=async(to=folder)=>{
    if(!uid||!cutIds.length||pasting)return;
    if(inClasses(to))return void tell('Class folders follow their classes. Choose a personal folder to paste these items.');
    const folders=cutIds.filter(k=>k.startsWith('f:')).map(k=>k.slice(2)).filter(f=>!cutIds.some(k=>k.startsWith('f:')&&k.slice(2)!==f&&inTree(f,k.slice(2))));
    if(folders.some(f=>inTree(to,f)))return void tell('Choose a destination outside the folder you cut.');
    const changed=folders.map(from=>({from,to:to?to+'/'+leafOf(from):leafOf(from)})).filter(f=>f.from!==f.to);
    if(changed.some(f=>allFolders.some(x=>x.toLocaleLowerCase()===f.to.toLocaleLowerCase())))return void tell('A folder with that name already exists at the destination. Choose another folder.');
    const files=entries.filter(e=>cutIds.includes(e.key)&&!e.cls&&!e.hand&&!folders.some(f=>inTree(e.folder,f)));
    if(cutIds.some(id=>!id.startsWith('f:')&&!entries.some(e=>e.key===id)))return void tell('A cut item is no longer available. Cancel the cut, refresh My Files and select the remaining items.');
    setPasting(true);
    try{
      for(const f of changed){await renameFolder(uid,f.from,f.to,all,allFolders);for(const t of tasks.filter(t=>inTree(t.folder,f.from)))await moveLibTasks(uid,[t.id],f.to+t.folder.slice(f.from.length));for(const d of ownDocs.filter(d=>inTree(d.path||'',f.from)))await setDocPath(d.id,f.to+(d.path||'').slice(f.from.length));}
      const its=files.filter(e=>e.item&&e.folder!==to).map(e=>e.item!);if(its.length)await moveItems(uid,its,to);
      const ts=files.filter(e=>e.task&&e.folder!==to).map(e=>e.task!.id);if(ts.length)await moveLibTasks(uid,ts,to);
      await Promise.all(files.filter(e=>e.doc&&e.folder!==to).map(e=>setDocPath(e.doc!.id,to)));
      setCut([]);setSel(new Set([...files.map(e=>e.key),...changed.map(f=>'f:'+f.to)]));
    }catch{await tell('We couldn’t finish moving every item. Your files have not been deleted. Check the source and destination folders, then retry any items that remain.');}
    finally{setPasting(false);}
  };
  // Drag onto a folder (in the pane, the breadcrumbs or the files) to move it there.
  const [dropOn, setDropOn] = useState<string | null>(null);
  const folderDrop = (f: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(MOVE) || inClasses(f)) return; // class folders follow the classes
      e.preventDefault();
      setDropOn(f);
    },
    onDragLeave: () => setDropOn((d) => (d === f ? null : d)),
    onDrop: (e: React.DragEvent) => {
      const ids = (e.dataTransfer.getData(MOVE) || '').split(',').filter(Boolean);
      if (!ids.length) return;
      e.preventDefault();
      e.stopPropagation();
      setDropOn(null);
      void moveTo(entries.filter((x) => ids.includes(x.key)), f);
    },
  });
  const dragE = (en: Entry) => (e: React.DragEvent) => {
    if (en.cls) return e.preventDefault();
    const ids = sel.has(en.key) ? selEntries.map((x) => x.key) : [en.key];
    e.dataTransfer.setData(MOVE, ids.join(','));
    e.dataTransfer.effectAllowed = 'move';
  };
  // Every file opens in this tab; Ctrl or ⌘ and a click, or the middle button, opens a new one.
  const open = useOpenFile(section === 'home' ? 'My Files' : section === 'library' ? libName(myOrg) : folder ? leafOf(folder) : PLACE_NAME[recent ? 'recent' : starredView ? 'starred' : section] ?? 'My Files');
  const openingPicture = useRef(false);
  const openHand = (h: HandIn) => void import('../lib/uploads').then(({ fileUrl }) => fileUrl(h.classId, h).then((u) => window.open(u, '_blank')));
  const openDesignerImage = async (item: ArchiveItem, e?: Click) => {
    if(!uid||openingPicture.current)return;
    if(item.designerId)return open('/doc/'+item.designerId,e);
    openingPicture.current=true;
    const w=newTab(e)?window.open('about:blank','_blank'):null;
    try {
      const [{audioUrl},{storePicture,pagesCol,elsCol,saveMeta},{doc,writeBatch},{db}]=await Promise.all([import('../lib/media'),import('../design/model'),import('firebase/firestore'),import('../lib/firebase')]);
      const source=item.home?await audioUrl(item.home.classId,item.home.mediaId):item.link;
      if(!source)throw Error('No image');
      const response=await fetch(source);if(!response.ok)throw Error('Image unavailable');
      const id=await newSharedDoc({uid,name:user?.displayName||'Teacher'},'design',item.name);
      const picture=await storePicture(id,await response.blob()),b=writeBatch(db);
      b.set(doc(pagesCol(id),'canvas'),{order:0,w:picture.w,h:picture.h,bg:'#ffffff'});
      b.set(doc(elsCol(id),'original'),{page:'canvas',t:'image',z:0,x:0,y:0,w:picture.w,h:picture.h,iw:picture.w,ih:picture.h,img:picture.id,name:item.name});
      await b.commit();await saveMeta(id,{type:'image'});await archiveUpdate(uid,item,{designerId:id});
      if(w)w.location.href='/doc/'+id;else open('/doc/'+id);
    }catch{w?.close();void tell('We couldn’t open this picture in Design. Your original is unchanged.');}finally{openingPicture.current=false;}
  };
  const openE = (en: Entry, e?: Click): void => {
    if (en.hand) return openHand(en.hand);
    if (en.cls) return open(`/class/${en.cls.classId}/lesson/${en.cls.itemId}`, e);
    if (en.doc) return open(`/doc/${en.doc.id}`, e);
    if (en.item?.kind === 'image') return void openDesignerImage(en.item, e);
    if (en.item?.kind === 'video' && en.item.home && !en.item.link) return open(`/studio/video/file-${en.item.id}`, e);
    if (en.item?.kind === 'audio' && en.item.home && !en.item.link) return open(`/studio/sound/${en.item.id}`, e);
    setSel(new Set([en.key]));
  };
  const saveFile = (en: Entry) => void downloadAnyFile(en.doc!.id, en.doc!.file ? { ...en.doc!.file, name: dlName(en.doc!) } : undefined, en.doc!.title).catch((error) => void tell(error instanceof Error ? error.message : 'We couldn’t download the file just now. Try again.'));
  const entryMenu = (en: Entry): MenuItem[] => {
    const base = entryMenuBase(en);
    const keys = sel.has(en.key) && sel.size > 1 ? selEntries.map((e) => e.key) : [en.key];
    if (!keys.length) return base;
    const on = keys.every((k) => starred.includes(k));
    const star: MenuItem = { label: on ? 'Remove star' : 'Star', icon: 'star', onClick: () => toggleStar(keys, !on) };
    return [...base.slice(0, 1), star, ...base.slice(1)];
  };
  const entryMenuBase = (en: Entry): MenuItem[] => {
    if (sel.has(en.key) && sel.size > 1)
      return [
        ...(selEntries.length ? [{ label:'Cut',icon:'cut',hint:'Ctrl/⌘ X',onClick:()=>beginCut([...selEntries.map(e=>e.key),...selFolders.map(f=>'f:'+f)]) } as MenuItem,{ label: `Move ${selEntries.length} items to…`, icon: 'folder', onClick: () => setMoving(selEntries) } as MenuItem] : []),
        { label: `Download ${sel.size} items`, icon: 'import', onClick: () => void download(selEntries, selFolders) },
        ...(selEntries.length || selFolders.length ? ['sep' as const, { label: `Delete ${selEntries.length + selFolders.length} ${selEntries.length + selFolders.length === 1 ? 'item' : 'items'}`, icon: 'trash', danger: true, onClick: () => void removeAll(selEntries, selFolders) } as MenuItem] : []),
      ];
    if (en.hand)
      return [{ label: 'Open', icon: 'fullscreen', onClick: () => openE(en) }];
    if (en.cls)
      return [
        { label: 'Open', icon: 'fullscreen', onClick: () => openE(en) },
        ...(canPrint(modeOfItem(en.cls)) ? [{ label: 'Download offline HTML', icon: 'import', onClick: () => void downloadOffline(en) } as MenuItem, { label: 'Export as a worksheet…', icon: 'import', onClick: () => setExporting(en.cls!) } as MenuItem] : []),
        { label: 'Share with a colleague…', icon: 'person', onClick: () => (setLessonWarned(false), setSharingLesson(en.cls!)) },
      ];
    if (en.doc)
      return [
        ...(en.doc.kind==='lesson'&&canPrint(modeOfItem(en.doc))?[{label:'Download offline HTML',icon:'import',onClick:()=>void downloadOffline(en)} as MenuItem]:[]),
        { label: 'Open', icon: 'fullscreen', onClick: () => openE(en) },
        ...(en.doc.kind === 'file' ? [{ label: 'Download', icon: 'import', onClick: () => saveFile(en) } as MenuItem] : []),
        { label: COLLAB_KINDS.includes(en.kind) ? 'Share…' : 'Share with colleagues…', icon: 'person', onClick: () => setSharing(en.doc!) },
        { label: 'Rename', icon: 'edit', hint: 'F2', onClick: () => setRenaming(en.key) },
        { label: 'Cut', icon:'cut', hint:'Ctrl/⌘ X', onClick:()=>beginCut([en.key]) },
        { label: 'Move to…', icon: 'folder', onClick: () => setMoving([en]) },
        ...(orgFolders.length ? [{ label: `Copy to ${libName(myOrg)}…`, icon: 'copyall', onClick: () => setToOrg(en.doc!) } as MenuItem] : []),
        'sep',
        { label: 'Delete', icon: 'trash', danger: true, onClick: () => void removeE([en]) },
      ];
    return [
      { label: en.task ? 'Edit' : 'Open', icon: en.task ? 'edit' : 'fullscreen', onClick: () => openE(en) },
      { label: 'Rename', icon: 'edit', hint: 'F2', onClick: () => setRenaming(en.key) },
      { label: 'Cut', icon:'cut', hint:'Ctrl/⌘ X', onClick:()=>beginCut([en.key]) },
        { label: 'Move to…', icon: 'folder', onClick: () => setMoving([en]) },
      en.item?.link ? { label: 'Open the link', icon: 'link', onClick: () => void downloadItem(en.item!).catch(() => {}) } : { label: en.task ? 'Download as .md' : 'Download', icon: 'import', hint: en.item?.script?.length ? '+ transcript' : undefined, onClick: () => void download([en]) },
      'sep',
      { label: 'Delete', icon: 'trash', danger: true, onClick: () => void removeE([en]) },
    ];
  };
  // Folders in Classes follow the classes: renaming one means renaming the class or topic there.
  const renameF = async (f: string) => {
    if (!inClasses(f)) return setSel(new Set(['f:' + f])), setRenaming('f:' + f);
    const parts = f.split('/');
    const cls = entries.find((e) => e.cls && e.cls.className === parts[1])?.cls;
    if (parts.length < 2 || !cls) return void (await ask('The Classes folder keeps your lessons in step with your classes, so you can’t rename it here. Rename a class or a topic in the class, and its folder follows.', { ok: 'Got it', cancel: '' }));
    const what = parts.length === 2 ? `the class “${parts[1]}”` : `the topic “${parts[parts.length - 1]}” in ${parts[1]}`;
    if (await ask(`This folder follows ${what}. To rename it, rename it in the class: the folder changes with it.`, { ok: 'Open the class', cancel: 'Cancel' })) open(`/class/${cls.classId}`);
  };
  const folderMenu = (f: string): MenuItem[] => inClasses(f) ? [{ label: 'Open', icon: 'folder', onClick: () => openFolder(f) }, { label: 'Rename', icon: 'edit', onClick: () => void renameF(f) }] : [
    { label: 'Open', icon: 'folder', onClick: () => openFolder(f) },
    { label: 'New folder inside', icon: 'plus', onClick: () => void newFolder(f) },
    {label:'Cut',icon:'cut',hint:'Ctrl/⌘ X',onClick:()=>beginCut(['f:'+f])},
    ...(cutIds.length?[{label:'Paste items here',icon:'folder',disabled:pasting,onClick:()=>void pasteCut(f)} as MenuItem]:[]),
    { label: 'Rename', icon: 'edit', hint: 'F2', onClick: () => (openFolder(parentOf(f)), setSel(new Set(['f:' + f])), setRenaming('f:' + f)) },
    { label: 'Download everything in it', icon: 'import', disabled: !countIn(f), onClick: () => void download([], [f]) },
    'sep',
    { label: 'Delete the folder', icon: 'trash', danger: true, onClick: () => void deleteF(f) },
  ];
  // A PDF: uploaded into the file itself, then opened to write on.
  const pdfIn = useRef<HTMLInputElement>(null);
  const [pdfBusy, setPdfBusy] = useState('');
  const makePdf = async (f: File) => {
    if (!uid) return;
    if (f.size > MAX_PDF) return void tell('That PDF is over 30 MB. Make it smaller first, for example by saving it with smaller pictures.');
    setPdfBusy('Uploading ' + f.name + '…');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pages = await pageSizes(await openPdf(bytes));
      const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'pdf', f.name.replace(/\.pdf$/i, ''), inClasses(folder) ? '' : folder);
      await saveFilePdf(id, bytes, pages);
      if (folder && !inClasses(folder)) await setDocPath(id, folder).catch(() => {});
      open(`/doc/${id}`);
    } catch {
      void tell('We couldn’t open that file as a PDF.');
    } finally {
      setPdfBusy('');
    }
  };
  makePdfRef.current = makePdf;
  // Any other file: kept as it is, to download and open elsewhere. A Word file can become a
  // Collab document instead.
  const anyIn = useRef<HTMLInputElement>(null);
  const [word, setWord] = useState<{ f: File; lost: string[] | null; html?: string; title?: string; failed?: boolean } | null>(null);
  const upload = async (list: File[]) => {
    if (!uid) return;
    const big = list.filter((f) => f.size > MAX_FILE);
    if (big.length) void tell(`${big.map((f) => f.name).join(', ')} ${big.length === 1 ? 'is' : 'are'} over 30 MB, so ${big.length === 1 ? 'it wasn’t' : 'they weren’t'} added. Make ${big.length === 1 ? 'it' : 'them'} smaller first.`);
    const ok = list.filter((f) => f.size <= MAX_FILE);
    const w = ok.find(isWord);
    if (w) {
      setWord({ f: w, lost: null });
      void import('../lib/docxImport').then(({ docxToHtml }) => docxToHtml(w, w.name)).then(
        (r) => setWord((x) => (x?.f === w ? { ...x, lost: r.lost, html: r.html, title: r.title } : x)),
        () => setWord((x) => (x?.f === w ? { ...x, lost: [], failed: true } : x)),
      );
    }
    const others = ok.filter((f) => f !== w);
    for (let i = 0; i < others.length; i++) {
      setPdfBusy(`Uploading ${others[i].name}…${others.length > 1 ? ` ${i + 1} of ${others.length}` : ''}`);
      await saveAnyFile({ uid, name: user?.displayName || 'Teacher' }, others[i], folder && !inClasses(folder) ? folder : '').catch(() => void tell(`We couldn’t upload ${others[i].name}. Check your connection and try again.`));
    }
    setPdfBusy('');
  };
  uploadRef.current = upload;
  const keepWord = async (f: File) => {
    if (!uid) return;
    setWord(null);
    setPdfBusy(`Uploading ${f.name}…`);
    await saveAnyFile({ uid, name: user?.displayName || 'Teacher' }, f, folder && !inClasses(folder) ? folder : '').catch(() => void tell(`We couldn’t upload ${f.name}. Check your connection and try again.`));
    setPdfBusy('');
  };
  const wordToCollab = async () => {
    if (!uid || !word?.html) return;
    const { html, title } = word;
    setWord(null);
    setPdfBusy('Making the Collab document…');
    try {
      const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'doc', title, inClasses(folder) ? '' : folder);
      await saveStart(id, html);
      if (folder && !inClasses(folder)) await setDocPath(id, folder).catch(() => {});
      open(`/doc/${id}`);
    } catch {
      void tell('We couldn’t make the Collab document just now. Check your connection and try again.');
    } finally {
      setPdfBusy('');
    }
  };
  const appOn = useAppOn();
  const makeDoc = async (k: DocKind, mode?: LessonMode) => {
    if (!uid) return;
    const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, k, '', inClasses(folder) ? '' : folder, mode ? { mode } : undefined);
    if (folder && !inClasses(folder)) await setDocPath(id, folder).catch(() => {});
    open(`/doc/${id}`);
  };
  const newMenu: MenuItem[] = [
    { label: 'Folder', icon: 'folder', onClick: () => void newFolder() },
    'sep',
    { label: 'Collab document', icon: 'discuss', hint: 'with learners too', onClick: () => void makeDoc('doc') },
    ...MODES.map((m): MenuItem => ({ label: MODE_LABEL[m], icon: MODE_ICON[m], onClick: () => void makeDoc('lesson', m) })),
    { label: 'Flashcards', icon: 'pick', onClick: () => void makeDoc('flash') },
    { label: 'Reading Journal', icon: 'notebook', onClick: () => void makeDoc('pd') },
    ...(appOn('design') ? [{ label: 'Design', icon: 'design', hint: 'posters, cards and pictures', onClick: () => void makeDoc('design') } as MenuItem] : []),
    { label: 'PDF…', icon: 'annotate', hint: 'write on it with others', onClick: () => pdfIn.current?.click() },
    { label: 'Upload a file…', icon: 'upload', hint: 'Word, Excel or any other kind', onClick: () => anyIn.current?.click() },
    'sep',
    { label: 'Video editor', icon: 'video', hint: 'edit clips and reuse characters', onClick: () => open('/studio/video/new') },
    { label: 'Recording', icon: 'mic', onClick: () => setDialog({ tab: 'record' }) },
    { label: 'Recording, with colleagues', icon: 'person', onClick: () => setTogether(true) },
    { label: 'Pictures…', icon: 'picture', hint: 'or paste one here', onClick: () => picIn.current?.click() },
    { label: 'Recordings or videos…', icon: 'upload', onClick: () => setDialog({ tab: 'upload' }) },
  ];
  const emptyMenu: MenuItem[] = [
    ...(cutIds.length?[{label:'Paste items here',icon:'folder',hint:'Ctrl/⌘ V',disabled:pasting||inClasses(folder),onClick:()=>void pasteCut()} as MenuItem]:[]),
    ...(inClasses(folder) ? [] : newMenu),
    ...(view==='list'?[{label:'Reset column widths',icon:'sync',onClick:columns.reset} as MenuItem]:[]),
    ...(order.length ? ['sep' as const, { label: 'Select everything', icon: 'check', hint: 'Ctrl A', onClick: () => setSel(new Set(order)) } as MenuItem] : []),
  ];
  // A click opens; Shift and a click, the box on a file, or a box drawn around files choose them.
  const clickFolder = (f: string) => (e: React.MouseEvent) => (e.shiftKey ? select('f:' + f, e) : newTab(e) ? void window.open(addressOf({ ...at.current, section: 'media', folder: f, recent: false, starred: false }), '_blank') : setFolder(f));
  const clickE = (en: Entry) => (e: React.MouseEvent) => (e.shiftKey ? select(en.key, e) : openE(en, e));
  const middleE = (en: Entry) => (e: React.MouseEvent) => { if (e.button === 1) { e.preventDefault(); openE(en, e); } };
  const pickBox = (key: string, name: string) => touch || phone ? null : (
    <button type="button" role="checkbox" className="ma-pick" aria-checked={sel.has(key)} aria-label={`Choose ${name}`} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); select(key, { shiftKey: e.shiftKey, metaKey: true, ctrlKey: true }); }}>
      {sel.has(key) && <UiIcon name="check" size={12} />}
    </button>
  );
  const menuE = (en: Entry) => (e: React.MouseEvent) => (sel.has(en.key) || setSel(new Set([en.key])), openMenu(e, entryMenu(en)));
  const menuF = (f: string) => (e: React.MouseEvent) => (sel.has('f:' + f) || setSel(new Set(['f:' + f])), openMenu(e, folderMenu(f)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || section !== 'media' || editing || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true], [role=separator], .scrim')) return;
      if ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='x'&&(movable.length||selFolders.length)){e.preventDefault();beginCut([...movable.map(x=>x.key),...selFolders.map(f=>'f:'+f)]);}
      else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='v'&&cutIds.length){e.preventDefault();void pasteCut();}
      else if ((e.metaKey || e.ctrlKey) && e.key === 'a') e.preventDefault(), setSel(new Set(order));
      else if (e.key === 'Escape') {setSel(new Set());setCut([]);}
      else if (e.key.startsWith('Arrow') && order.length) {
        // Arrows move between files; with Shift they select as they go.
        e.preventDefault();
        const from = cursor.current && order.includes(cursor.current) ? cursor.current : anchor.current && order.includes(anchor.current) ? anchor.current : '';
        const to = from ? stepFrom(order, from, e.key) : order[0];
        if (!to) return;
        cursor.current = to;
        if (e.shiftKey && anchor.current && order.includes(anchor.current)) {
          const a = order.indexOf(anchor.current);
          const b = order.indexOf(to);
          setSel(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1)));
        } else {
          anchor.current = to;
          setSel(new Set([to]));
        }
        document.querySelector(`[data-sel="${CSS.escape(to)}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if ((e.key === 'F2' || e.key === 'Enter') && one && !e.metaKey) {
        e.preventDefault();
        const chosen = selEntries.find((x) => x.key === one);
        if (e.key === 'Enter' && one.startsWith('f:')) setFolder(one.slice(2));
        else if (e.key === 'Enter' && chosen) openE(chosen, e.ctrlKey ? { ctrlKey: true, metaKey: false, button: 0 } : null);
        else setRenaming(one);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (selEntries.length || selFolders.length)) e.preventDefault(), void removeAll(selEntries, selFolders);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const crumbs = folder ? folder.split('/').map((_, k, a) => a.slice(0, k + 1).join('/')) : [];
  const nameOf = (key: string, text: string, cls = 'ma-name') =>
    renaming === key ? (
      <input
        className={'ma-rename ' + cls}
        defaultValue={text}
        autoFocus
        onFocus={(e) => {
          const v = e.target.value;
          const dot = key.startsWith('f:') ? -1 : -1;
          e.target.setSelectionRange(0, dot > 0 ? dot : v.length);
        }}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setRenaming(null);
        }}
        onBlur={(e) => void doRename(key, e.target.value)}
        aria-label="New name"
      />
    ) : (
      <span className={cls}>{text}</span>
    );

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
  const oneEntry = one && !one.startsWith('f:') ? entries.find((e) => e.key === one) ?? null : null;
  const oneFolder = one?.startsWith('f:') ? one.slice(2) : null;
  const pane = section === 'media' && uid && (oneEntry || oneFolder);

  // ---------------------------------------------------------------- Home and the shared tools row
  // + New: the same menu on Home and in My Files (a round + on phones). Class folders hold what the classes have.
  const addNew = inClasses(folder) ? null : phone ? (
    <button type="button" className="ma-fab" aria-label="New" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, newMenu)}>
      <UiIcon name="plus" size={24} />
    </button>
  ) : (
    <span className="ma-add">
      <button type="button" className="btn primary" onClick={(e) => openMenu(e, newMenu)} aria-haspopup="menu">
        + New
      </button>
    </span>
  );
  const foreignDocs = useMemo(() => (docsWithMe ?? []).filter((d) => d.owner !== uid).map(entryOfDoc), [docsWithMe, uid]);
  const peopleList = [...new Set([...entries, ...foreignDocs].flatMap(peopleOf))].sort((a, b) => a.localeCompare(b));
  const classList = [...new Set([...(classLessons.list ?? []).map((l) => l.className), ...(handIns ?? []).map((h) => h.className)])].sort((a, b) => a.localeCompare(b));
  const filters = (
    <FileFilters
      kinds={kinds}
      kindOptions={ALL_KINDS.map((k) => ({ k: k.k, label: k.label, count: entries.filter((e) => e.kind === k.k && (section === 'home' || inTree(e.folder, folder))).length }))}
      onKinds={setKinds}
      person={person} people={peopleList} onPerson={setPerson}
      changed={changed} onChanged={setChanged}
      cls={clsF} classes={classList} onCls={setClsF}
    />
  );
  const viewSwitch = (list: View[]) => (
    <span className="seg small-seg ma-views" role="radiogroup" aria-label="View">
      {VIEWS.filter((v) => list.includes(v.k)).map((v) => (
        <button key={v.k} type="button" role="radio" aria-checked={(view === 'time' && !list.includes('time') ? 'icons' : view) === v.k} className={(view === 'time' && !list.includes('time') ? 'icons' : view) === v.k ? 'on' : ''} onClick={() => setView(v.k)} aria-label={v.label} data-tip={v.label}>
          <ViewGlyph k={v.k} />
        </button>
      ))}
    </span>
  );
  const sortSelect = (
    <NSelect className="ma-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
      <option value="new">Newest first</option>
      <option value="name">By name</option>
      <option value="type">By kind</option>
      <option value="size">Largest first</option>
    </NSelect>
  );
  // Files for this week: each says why it is here, from what the app knows (a lesson's planned date, self-practice
  // due, a hand-in, who shared it, when it was made or changed). Coming this week first, then the latest.
  const now = Date.now();
  const today0 = new Date(new Date(now).toDateString()).getTime();
  const whyOf = (e: Entry, foreign: boolean): { reason: string; at: number; soon: boolean } => {
    if (foreign && e.doc) return { reason: `From ${e.doc.ownerName} · ${ago(e.at, now)}`, at: e.at, soon: false };
    if (e.cls) {
      const t = e.cls.schedule, due = e.cls.due;
      if (t && t >= today0 && t < today0 + 7 * 864e5) return { reason: `Teaching it ${ahead(t, now)} · ${e.cls.className}`, at: t, soon: true };
      if (due && due >= today0 && due < today0 + 7 * 864e5) return { reason: `Due ${ahead(due, now)} · ${e.cls.className}`, at: due, soon: true };
      return { reason: `Added to ${e.cls.className} · ${ago(e.at, now)}`, at: e.at, soon: false };
    }
    if (e.hand) return { reason: `${e.hand.learner} handed it in · ${ago(e.at, now)}`, at: e.at, soon: false };
    if (e.doc) {
      const made = e.doc.createdAt?.toMillis?.() ?? 0;
      const withOthers = Object.entries(e.doc.members ?? {}).some(([k, m]) => k !== uid && m.role === 'edit');
      if (made && e.at - made < 6e4) return { reason: `You made it · ${ago(made, now)}`, at: e.at, soon: false };
      return { reason: `${withOthers ? 'Changed' : 'You changed it'} · ${ago(e.at, now)}`, at: e.at, soon: false };
    }
    if (e.item) return { reason: `You added it · ${ago(e.at, now)}`, at: e.at, soon: false };
    return { reason: `Changed · ${ago(e.at, now)}`, at: e.at, soon: false };
  };
  const classColour = new Map((classLessons.list ?? []).map((l) => [l.className, theme(l.themeColor).accent]));
  const myName = user?.displayName || 'You';
  // Renaming happens where the file or folder sits, so from Home, Rename opens that folder in My Files first.
  const renameThere = (items: MenuItem[], at: string, key: string): MenuItem[] => items.map((it) => (it !== 'sep' && it.label === 'Rename' ? { ...it, onClick: () => (setFolder(at), setSel(new Set([key])), setRenaming(key)) } : it));
  const homeFiles: HomeFile[] = (() => {
    const s = q.trim().toLowerCase();
    const list = [...entries.map((e) => ({ e, foreign: false })), ...foreignDocs.map((e) => ({ e, foreign: true }))]
      .filter(({ e }) => passes(e) && (!s || e.name.toLowerCase().includes(s)))
      .map((x) => ({ ...x, why: whyOf(x.e, x.foreign) }))
      .filter(({ why }) => why.soon || why.at >= now - 7 * 864e5);
    list.sort((a, b) => (a.why.soon !== b.why.soon ? (a.why.soon ? -1 : 1) : a.why.soon ? a.why.at - b.why.at : b.why.at - a.why.at));
    const top = list.slice(0, 12);
    if (sort === 'name') top.sort((a, b) => a.e.name.localeCompare(b.e.name));
    else if (sort === 'type') top.sort((a, b) => ORDER[a.e.kind] - ORDER[b.e.kind] || a.e.name.localeCompare(b.e.name));
    else if (sort === 'size') top.sort((a, b) => b.e.size - a.e.size);
    return top.map(({ e, foreign, why }): HomeFile => {
      const sub = e.cls?.type && e.cls.type !== 'lesson' ? e.cls.type : subOf(e);
      const owner = foreign ? e.doc!.ownerName : e.hand ? e.hand.learner : myName;
      const yt = e.item?.link && e.item.kind === 'video' && /youtu/.test(e.item.link) ? `https://img.youtube.com/vi/${/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(e.item.link)?.[1] ?? ''}/mqdefault.jpg` : undefined;
      const foreignMenu: MenuItem[] = [{ label: 'Open', icon: 'fullscreen', onClick: () => open(`/doc/${e.doc?.id}`) }];
      return {
        key: e.key, name: e.name || kindOf(e), kindLabel: kindOf(e), kind: e.kind, sub,
        reason: why.reason, owner, ownerInitials: initials(owner), mine: !foreign && !e.hand,
        location: foreign ? 'Shared with me' : e.cls ? e.cls.className : e.hand ? e.hand.className : e.folder ? leafOf(e.folder) : 'My Files',
        preview: { kind: e.kind, sub, title: e.name || kindOf(e), colour: (e.cls && classColour.get(e.cls.className)) || kindColour(e.kind), img: (e.item?.kind === 'image' ? e.item.thumb || e.item.link : undefined) || yt, caption: e.item?.script?.[0]?.text },
        starred: starred.includes(e.key),
        onOpen: (ev) => (foreign ? open(`/doc/${e.doc?.id}`, ev) : openE(e, ev)),
        onMenu: (el) => (foreign ? openMenuAt(el, foreignMenu) : (setSel(new Set([e.key])), openMenuAt(el, renameThere(entryMenu(e), e.folder, e.key)))),
        onContext: (ev) => (foreign ? openMenu(ev, foreignMenu) : (setSel(new Set([e.key])), openMenu(ev, renameThere(entryMenu(e), e.folder, e.key)))),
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
        colour: inClasses(path) ? classColour.get(name) ?? '#5d6f80' : 'var(--app-c, #3667a6)',
        onOpen: () => openFolder(path),
        onMenu: (el) => openMenuAt(el, renameThere(folderMenu(path), parentOf(path), 'f:' + path)),
      };
    });
  })();
  // The places on the left, with counts where the app has them to hand.
  const withMeCount = docsWithMe === null ? null : docsWithMe.filter((d) => d.owner !== uid).length + classLessons.withMe.length;
  const PLACES: { k: string; label: string; icon: string; on: boolean; count?: number | string | null; go: () => void; drop?: ReturnType<typeof folderDrop> }[] = [
    { k: 'home', label: 'Start', icon: 'home', on: section === 'home', go: () => pick('home') },
    { k: 'files', label: 'My Files', icon: 'archive', on: section === 'media' && folder === '' && !recent && !starredView, count: libraryReady ? entries.length : '…', go: () => setFolder(''), drop: folderDrop('') },
    { k: 'shared', label: 'Shared with me', icon: 'person', on: section === 'shared', count: withMeCount || null, go: () => pick('shared') },
    { k: 'folders', label: 'Shared folders', icon: 'groups', on: section === 'folders', go: () => pick('folders') },
    { k: 'docs', label: 'In my classes', icon: 'classes', on: section === 'docs', go: () => pick('docs') },
    { k: 'recent', label: 'Recent', icon: 'timer', on: section === 'media' && recent, go: () => goTo({ section: 'media', folder: '', recent: true, starred: false }) },
    { k: 'starred', label: 'Starred', icon: 'star', on: section === 'media' && starredView, count: starred.length || null, go: () => goTo({ section: 'media', folder: '', recent: false, starred: true }) },
    { k: 'bin', label: 'Recycle bin', icon: 'trash', on: section === 'bin', go: () => pick('bin') },
  ];
  // The short space summary: lessons, recordings, pictures and other files; the full breakdown is in Settings.
  const docBytesOf = (f: (d: SharedDoc) => boolean) => (allDocs ?? []).filter(f).reduce((n, d) => n + (d.size ?? 0), 0);
  const itemBytesOf = (f: (i: ArchiveItem) => boolean) => (allItems ?? []).filter(f).reduce((n, i) => n + spaceOf(i), 0);
  const spaceParts = [
    { label: 'Lessons', bytes: lessonBytes + docBytesOf((d) => d.kind === 'lesson'), colour: '#c8764a' },
    { label: 'Recordings', bytes: itemBytesOf((i) => i.kind === 'audio' || i.kind === 'video'), colour: '#a8473a' },
    { label: 'Pictures', bytes: itemBytesOf((i) => i.kind === 'image') + docBytesOf((d) => d.kind === 'design'), colour: '#6d5bd0' },
    { label: 'Other files', bytes: docBytesOf((d) => d.kind !== 'lesson' && d.kind !== 'design'), colour: '#a9a49d' },
  ];

  const tile = (en: Entry) => <Card key={en.key} entry={en} chosen={sel.has(en.key)} shared={!!en.item && sharedIds.has(en.item.id)} onClick={renaming === en.key ? () => {} : clickE(en)} onMiddle={middleE(en)} onDragStart={dragE(en)} onMenu={menuE(en)} name={nameOf(en.key, en.name)} box={pickBox(en.key, en.name)} />;
  // In the list, a folder opens in place with a click: what is in it shows below, indented.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const folderRows = (f: string, depth: number): React.ReactNode[] => {
    const open = expanded.has(f);
    const head = (
      <div
        role="row" tabIndex={0}
        key={'f-' + f}
        data-sel={'f:' + f}
        className={'ma-lrow ma-lfolder' + (dropOn === f ? ' drop' : '') + (sel.has('f:' + f) ? ' chosen' : '') + (open ? ' open' : '')}
        onClick={(e) => (phone || touch || e.shiftKey || newTab(e) ? clickFolder(f)(e) : renaming !== 'f:' + f && setExpanded((x) => (x.has(f) ? new Set([...x].filter((y) => y !== f)) : new Set([...x, f]))))}
        onDoubleClick={() => renaming !== 'f:' + f && setFolder(f)}
        onContextMenu={menuF(f)}
        {...folderDrop(f)}
      >
        <span role="cell" className="ma-lname" style={{ ['--depth' as string]: depth }}>
          {pickBox('f:' + f, leafOf(f))}
          <span className={'ma-ltw' + (open ? ' on' : '')} aria-hidden="true">›</span>
          <FolderIcon size={phone ? 24 : 18} locked={inClasses(f)} />
          {phone ? <span className="ma-lstack">{nameOf('f:' + f, leafOf(f), 'ma-lname-t')}<span className="ma-lmeta">Folder · {nItems(countIn(f))}</span></span> : nameOf('f:' + f, leafOf(f), 'ma-lname-t')}
        </span>
        <span role="cell" className="hint">Folder</span>
        <span role="cell" className="hint">{nItems(countIn(f))}</span>
        <span role="cell"/>
        <span role="cell"/>
        {phone && <span role="cell" className="ma-lmore-c"><button type="button" className="ma-lmore" aria-label={`More for ${leafOf(f)}`} aria-haspopup="menu" onClick={(e) => (e.stopPropagation(), openMenuAt(e.currentTarget, folderMenu(f)))}><UiIcon name="more" size={18} /></button></span>}
      </div>
    );
    if (!open) return [head];
    const files = entries.filter((e) => e.folder === f).sort((a, b) => a.name.localeCompare(b.name));
    return [head, ...kidsOf(f).flatMap((k) => folderRows(k, depth + 1)), ...files.map((en) => row(en, depth + 1))];
  };
  const row = (en: Entry, depth = 0) => (
    <div role="row" tabIndex={0} key={en.key} data-sel={en.key} data-cut={cutIds.includes(en.key)} draggable={renaming !== en.key} onDragStart={dragE(en)} className={'ma-lrow' + (sel.has(en.key) ? ' chosen' : '')} onClick={renaming === en.key ? undefined : clickE(en)} onAuxClick={middleE(en)} onContextMenu={menuE(en)}>
      <span role="cell" className="ma-lname" style={{ ['--depth' as string]: depth }}>
        {pickBox(en.key, en.name)}
        {en.item && en.kind === 'image' && (en.item.thumb || en.item.link) ? <img className="ma-lthumb" src={en.item.thumb || en.item.link} alt="" draggable={false} /> : <FileIcon kind={en.kind} size={phone ? 24 : 18} label={false} sub={en.cls?.type && en.cls.type !== 'lesson' ? en.cls.type : subOf(en)} />}
        {phone ? <span className="ma-lstack">{nameOf(en.key, en.name, 'ma-lname-t')}<span className="ma-lmeta">{[kindOf(en), en.at ? dayOf(en.at) : ''].filter(Boolean).join(' · ')}</span></span> : nameOf(en.key, en.name, 'ma-lname-t')}
        {starred.includes(en.key) && <span className="ma-star" aria-label="Starred" role="img"><UiIcon name="star" size={14} /></span>}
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
      <span role="cell" className="hint">
        {kindOf(en)}
        {en.item?.duration ? ' · ' + fmtTime(en.item.duration) : ''}
      </span>
      <span role="cell" className="hint">{en.task ? (en.task.uses.length ? `${en.task.uses.length} ${en.task.uses.length === 1 ? 'lesson' : 'lessons'}` : '·') : en.item?.link ? 'Link' : formatBytes(en.size)}</span>
      <span role="cell" className="hint">{en.folder ? leafOf(en.folder) : '·'}</span>
      <span role="cell" className="hint">{dayOf(en.at)}</span>
      {phone && <span role="cell" className="ma-lmore-c"><button type="button" className="ma-lmore" aria-label={`More for ${en.name}`} aria-haspopup="menu" onClick={(e) => (e.stopPropagation(), openMenuAt(e.currentTarget, entryMenu(en)))}><UiIcon name="more" size={18} /></button></span>}
    </div>
  );

  return (
    <div className="shell lib-shell">
      <TopBar>
        <MainNav on="archive" />
      </TopBar>
      <div
        className={'ma' + (over ? ' dropping' : '') + (pane ? ' with-detail' : '')}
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
        {over && <div className="ma-drop">Drop pictures or sounds to add them{folder ? ` to ${leafOf(folder)}` : ''}</div>}
        <aside className="ma-side fh-side">
          <div className="fh-panel">
            <nav className="ma-nav ma-places" aria-label="My Files">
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
          <SpaceBox ready={libraryReady} total={total} gb={quota.gb} bytes={quota.bytes} parts={spaceParts} />
        </aside>

        {section === 'home' && (
          <main className="ma-main fh-main">
            {(upBusy || busy) && <BusyToast text={upBusy || busy} onClose={() => (setBusy(''), setUpBusy(''))} />}
            <HomeView
              head={<div className="ma-head fh-head"><h1 className="page-title">Start</h1>{addNew}</div>}
              make={<MyFilesRow onUploadPdf={() => pdfIn.current?.click()} />}
              tools={<>
                {acct?.over && <div className="ma-full" role="status"><b>Your space is full.</b> You can’t add new pictures, recordings or files until you delete some, or {quota.org ? `${quota.org} gives you more` : 'ask for more space'}.</div>}
                <div className="ma-bar-row ma-tools fh-tools">{filters}<span style={{ flex: 1 }} />{sortSelect}{!phone && viewSwitch(['icons', 'list'])}</div>
              </>}
              folders={filtering ? [] : homeFolders}
              files={homeFiles}
              view={view === 'list' ? 'list' : 'grid'}
              ready={libraryReady}
              empty={filtering
                ? <div className="ma-empty fh-empty"><strong>Nothing this week matches</strong><span className="hint">Try another type, person, time or class, or choose Everything.</span></div>
                : <div className="ma-empty fh-empty"><strong>Nothing for this week yet</strong><span className="hint">Files you make, change or teach this week appear here. Make one with + New, or drop files here to add them.</span></div>}
            />
          </main>
        )}
        {section === 'library' && uid && <main className="ma-main">{openLibrary ? <Suspense fallback={<Loader label="Opening the library" />}><FolderPane key={openLibrary.id} f={openLibrary} uid={uid} me={{ uid, name: user?.displayName || 'Teacher' }} /></Suspense> : <div className="ma-empty"><strong>Nothing in {libName(myOrg)} yet</strong><span className="hint">Your organisation’s admins add its folders. They’ll appear here.</span></div>}</main>}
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
        {section === 'shared' && uid && (
          <main className="ma-main">
            <div className="ma-head">
              <div className="ma-head-text">
                <h1 className="page-title">Shared with me</h1>
              </div>
            </div>
            {classLessons.withMe.length > 0 && (
              <section className="fd">
                <h2 className="fd-h">Lessons shared with you</h2>
                <div className="al-grid">
                  {classLessons.withMe.map((l) => (
                    <FileLink key={l.classId + l.itemId} to={`/class/${l.classId}/lesson/${l.itemId}`} label="Shared with me" className="al-doc fd-doc k-lesson">
                      <span className="al-doc-art k-lesson">
                        <FileIcon kind="lesson" size={40} sub={modeOfItem(l) ?? l.type} />
                      </span>
                      <span className="al-doc-t">
                        <b>{l.title}</b>
                        <span className="al-meta">{l.className}: changes show in the class</span>
                      </span>
                    </FileLink>
                  ))}
                </div>
              </section>
            )}
            <FileDocs uid={uid} mode="shared" />
            <ArchiveShared uid={uid} />
          </main>
        )}
        {section === 'folders' && uid && (
          <main className="ma-main">
            <FileDocs uid={uid} mode="folders" />
          </main>
        )}
        {section === 'colleagues' && <Navigate to="/colleagues" replace />}
        {section === 'media' && (
          <main className="ma-main">
            <div className="ma-head">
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
            {acct?.over && <div className="ma-full" role="status"><b>Your space is full.</b> You can’t add new pictures, recordings or files until you delete some, or {quota.org ? `${quota.org} gives you more` : 'ask for more space'}.</div>}
            {(upBusy || busy) && <BusyToast text={upBusy || busy} onClose={() => (setBusy(''), setUpBusy(''))} />}
            {/* The selection bar sits over the tools, so nothing below moves when files are picked. */}
            <div className="ma-toolwrap">
            {cutIds.length>0&&<div className="ma-selbar" role="status"><span>{cutIds.length} {cutIds.length===1?'item is':'items are'} ready to move.{inClasses(folder)?' Choose a personal folder to paste.':''}</span><button type="button" className="btn small-btn" disabled={pasting||inClasses(folder)} onClick={()=>void pasteCut()}>{pasting?'Moving…':'Paste items here'}</button><button type="button" className="btn small-btn" disabled={pasting} onClick={()=>setCut([])}>Cancel cut</button></div>}
            {sel.size > 0 && (
              <div className="ma-selbar">
                <b>{sel.size} selected</b>
                {(movable.length>0||selFolders.some(f=>!inClasses(f)))&&<button type="button" className="btn small-btn" onClick={()=>beginCut([...movable.map(e=>e.key),...selFolders.map(f=>'f:'+f)])}><UiIcon name="cut" size={14}/> Cut</button>}
                {movable.length > 0 && (
                  <button type="button" className="btn small-btn" onClick={() => setMoving(movable)}>
                    <UiIcon name="folder" size={14} /> Move to…
                  </button>
                )}
                <button type="button" className="btn small-btn" onClick={() => void download(selEntries, selFolders)}>
                  <UiIcon name="import" size={14} /> Download
                </button>
                {one && !fixedOne && (
                  <button type="button" className="btn small-btn" onClick={() => setRenaming(one)}>
                    <UiIcon name="edit" size={14} /> Rename
                  </button>
                )}
                {movable.length > 0 && (
                  <button type="button" className="btn small-btn" onClick={() => void removeE(movable)}>
                    <UiIcon name="trash" size={14} /> Delete
                  </button>
                )}
                <span style={{ flex: 1 }} />
                <button type="button" className="btn link small" onClick={() => setSel(new Set(order))}>
                  Select all
                </button>
                <button type="button" className="btn link small" onClick={() => setSel(new Set())}>
                  Clear
                </button>
              </div>
            )}
              <div className={'ma-bar-row ma-tools' + (sel.size ? ' under' : '')} aria-hidden={sel.size > 0 || undefined}>
                {searching || q ? (
                  <span className="ma-search-wrap">
                    <UiIcon name="search" size={15} />
                    <input aria-label="Filter these files" className="ma-search" type="search" autoFocus value={q} placeholder="Filter these files" onChange={(e) => setQ(e.target.value)} onBlur={() => !q && setSearching(false)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), setSearching(false))} />
                  </span>
                ) : (
                  <button type="button" className="ma-tool" onClick={() => setSearching(true)} aria-label="Filter these files" data-tip="Filter these files">
                    <UiIcon name="search" size={16} />
                  </button>
                )}
                {filters}
                {tag && (
                  <button type="button" className="ap-chip on" onClick={() => setTag(null)}>
                    {tag} ×
                  </button>
                )}
                <span style={{ flex: 1 }} />
                {sortSelect}
                <NSelect className="ma-sort" value={group} onChange={(e) => setGroup(e.target.value as Group)} aria-label="Group">
                  <option value="none">No groups</option>
                  <option value="type">Group by kind</option>
                </NSelect>
                {viewSwitch(['icons', 'list', 'time'])}
              </div>
            </div>
            <div ref={filesRef} className={'ma-files' + (box ? ' boxing' : '')} onPointerDown={marquee} onContextMenu={(e) => !(e.target as HTMLElement).closest('[data-sel]') && openMenu(e, emptyMenu)}>
              {!libraryReady && shown.length === 0 && subFolders.length === 0 ? (
                <Loader label="Opening your resources library" />
              ) : shown.length === 0 && subFolders.length === 0 ? (
                <div className="ma-empty">
                  <UiIcon name="archive" size={28} />
                  <strong>{starredView && !filtering ? 'Nothing starred yet' : entries.length ? (filtering ? 'Nothing matches' : 'This folder is empty') : 'Your resources library is empty'}</strong>
                  <span className="hint">{starredView && !filtering ? 'Right-click a file and choose Star. It’ll appear here, wherever it is.' : filtering ? 'Try another search, type, person, time, class or tag.' : entries.length ? 'Drop files here, add media, or make a task. Drag items onto a folder to move them.' : 'Pictures, recordings and videos you add to a task appear here. Save tasks here from any lesson, or make new ones, to use again in other lessons.'}</span>
                </div>
              ) : view === 'list' ? (
                <div className={'ma-list' + (phone ? ' ma-phone' : '')} role="table" aria-label="Library" style={phone ? undefined : columns.style}>
                  {!phone && <span className="ma-lrow ma-lhead" role="row">
                    {['Name','Kind','Size','Folder','Added'].map((label,i)=><span key={label} role="columnheader">{label}{columns.handle(i)}</span>)}
                  </span>}
                  {subFolders.flatMap((f) => folderRows(f, 0))}
                  {groups.map(([g, list]) => (
                    <span key={g || 'all'} role="rowgroup" style={{ display: 'contents' }}>
                      {g && <span className="ma-group-h list" role="row"><span role="cell" aria-colspan={5}>{g}</span></span>}
                      {list.map((en) => row(en))}
                    </span>
                  ))}
                </div>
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
                  {/* Folders first, then everything else, in one grid (or one grid per kind when grouped). */}
                  {(group === 'none' ? [['', shown] as [string, Entry[]]] : [['', [] as Entry[]] as [string, Entry[]], ...groups]).map(([g, list], gi) =>
                    gi > 0 || group === 'none' || subFolders.length ? (
                      <section key={g || 'top'} className="ma-group">
                        {g && (
                          <span className="ma-group-h">
                            {g} <span className="hint">{list.length}</span>
                          </span>
                        )}
                        <div className="ma-grid">
                          {gi === 0 &&
                            subFolders.map((f) => (
                              <span key={'f-' + f} className="ma-cardw"><button type="button" data-sel={'f:' + f} className={'ma-card ma-fcard' + (dropOn === f ? ' drop' : '') + (sel.has('f:' + f) ? ' chosen' : '')} onClick={renaming === 'f:' + f ? undefined : clickFolder(f)} onContextMenu={menuF(f)} {...folderDrop(f)}>
                                <span className="ma-thumb ma-fthumb">
                                  <FolderIcon size={46} open={dropOn === f} locked={inClasses(f)} />
                                </span>
                                {nameOf('f:' + f, leafOf(f) || 'Untitled folder')}
                              </button>{pickBox('f:' + f, leafOf(f) || 'Untitled folder')}</span>
                            ))}
                          {list.map(tile)}
                        </div>
                      </section>
                    ) : null,
                  )}
                </>
              )}
              {box && <span className="ma-box" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} aria-hidden="true" />}
            </div>
          </main>
        )}

        {pane && oneEntry?.item && <Detail key={oneEntry.key} uid={uid!} item={oneEntry.item} folders={allFolders} shared={sharedIds.has(oneEntry.item.id)} onOpen={open} onClose={() => setSel(new Set())} />}
        {pane && oneEntry?.cls && (
          <aside className="ma-detail" aria-label={oneEntry.cls.title}>
            <div className="ma-detail-head">
              <span className="pop-type">Lesson</span>
              <button type="button" className="ma-x big" onClick={() => setSel(new Set())} aria-label="Close">
                ×
              </button>
            </div>
            <div className="lt-preview dd" onDoubleClick={() => openE(oneEntry)} title="Double-click to edit the lesson">
              <FileIcon kind="lesson" size={56} sub={modeOfItem(oneEntry.cls) ?? oneEntry.cls.type} />
              <b className="lt-preview-t">{oneEntry.cls.title}</b>
              <span className="ld-where">
                <span className="hint">Where it is</span>
                <span>
                  <b>{oneEntry.cls.className}</b>
                  {oneEntry.cls.topic && <> › {oneEntry.cls.topic}</>}
                </span>
              </span>
              {Object.keys(oneEntry.cls.editors ?? {}).length > 0 && <span className="hint">Shared with {Object.values(oneEntry.cls.editors).join(', ')}</span>}
              <span className="hint">Lessons stay where the class puts them. Move or rename them in the class.</span>
            </div>
            <span className="ma-detail-acts">
              <button type="button" className="btn small-btn" onClick={() => openE(oneEntry)}>
                <UiIcon name="edit" size={14} /> Edit the lesson
              </button>
              <button type="button" className="btn small-btn" onClick={() => (setLessonWarned(false), setSharingLesson(oneEntry.cls!))}>
                <UiIcon name="person" size={14} /> Share with a colleague
              </button>
              <button type="button" className="btn small-btn" onClick={() => setExporting(oneEntry.cls!)}>
                <UiIcon name="import" size={14} /> Export
              </button>
              <button type="button" className="btn small-btn" onClick={()=>void downloadOffline(oneEntry)}>Download offline HTML</button>
            </span>
          </aside>
        )}
        {pane && oneEntry?.doc && (
          <aside className="ma-detail" aria-label={oneEntry.doc.title}>
            <div className="ma-detail-head">
              <span className="pop-type">{kindName(oneEntry.kind)}</span>
              <button type="button" className="ma-x big" onClick={() => setSel(new Set())} aria-label="Close">
                ×
              </button>
            </div>
            <div className="lt-preview dd" onDoubleClick={() => openE(oneEntry)} title="Double-click to open">
              <FileIcon kind={oneEntry.kind} size={56} sub={oneEntry.cls?.type && oneEntry.cls.type !== 'lesson' ? oneEntry.cls.type : subOf(oneEntry)} />
              <b className="lt-preview-t">{oneEntry.doc.title}</b>
              <span className="hint">
                {Object.keys(oneEntry.doc.members ?? {}).length ? `Shared with ${Object.values(oneEntry.doc.members).map((m) => m.name.split(' ')[0]).join(', ')}` : 'Only you'}
                {oneEntry.doc.classes && Object.keys(oneEntry.doc.classes).length ? ` · in ${Object.values(oneEntry.doc.classes).map((c) => c.name).join(', ')}` : ''}
              </span>
              {oneEntry.size > 0 && <span className="hint">{formatBytes(oneEntry.size)}</span>}
              <span className="hint">{COLLAB_KINDS.includes(oneEntry.kind) ? 'Can be shared with colleagues and learners.' : 'Can be shared with other teachers.'}</span>
            </div>
            <span className="ma-detail-acts">
              <button type="button" className="btn small-btn" onClick={() => openE(oneEntry)}>
                <UiIcon name="fullscreen" size={14} /> Open
              </button>
              {oneEntry.doc.kind === 'lesson' && canPrint(modeOfItem(oneEntry.doc)) && <button className="btn small-btn" onClick={()=>void downloadOffline(oneEntry)}>Download offline HTML</button>}
              <button type="button" className="btn small-btn" onClick={() => setSharing(oneEntry.doc!)}>
                <UiIcon name="person" size={14} /> Share
              </button>
              <button type="button" className="btn link small" onClick={() => void removeE([oneEntry])}>
                Delete
              </button>
            </span>
          </aside>
        )}
        {pane && oneEntry?.task && <TaskDetail key={oneEntry.key} task={oneEntry.task} onOpen={() => openE(oneEntry)} onDownload={() => downloadTask(oneEntry.task!)} onRemove={() => void removeE([oneEntry])} onClose={() => setSel(new Set())} />}
        {pane && oneFolder && (
          <FolderDetail
            key={oneFolder}
            locked={inClasses(oneFolder)}
            path={oneFolder}
            items={all.filter((i) => inTree(i.folder, oneFolder))}
            tasks={tasks.filter((t) => inTree(t.folder, oneFolder))}
            folders={allFolders.filter((f) => f.startsWith(oneFolder + '/'))}
            onOpen={() => setFolder(oneFolder)}
            onRename={() => void renameF(oneFolder)}
            onDownload={() => void download([], [oneFolder])}
            onDelete={() => void deleteF(oneFolder)}
            onClose={() => setSel(new Set())}
          />
        )}
        {section === 'media' && uid && !oneEntry && !oneFolder && (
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
            onDownload={() => void download([], [folder])}
            onDelete={() => void deleteF(folder)}
            onClose={() => {}}
          />
        )}
        <input ref={picIn} type="file" accept="image/*" multiple hidden onChange={(e) => (e.target.files && void addPictures(Array.from(e.target.files)), (e.target.value = ''))} />
        <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void makePdf(e.target.files[0]), (e.target.value = ''))} />
        <input ref={anyIn} type="file" multiple hidden onChange={(e) => (e.target.files?.length && addFiles(Array.from(e.target.files)), (e.target.value = ''))} />
        {pdfBusy && <span className="ma-toast" role="status">{pdfBusy}</span>}
        {word && (
          <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setWord(null)}>
            <div className="dialog ma-word" role="dialog" aria-label="A Word file">
              <h2>Turn “{word.f.name}” into a Collab document?</h2>
              <p>You can write in it together with colleagues and learners, right here. Or keep the Word file as it is, to download and open in Word.</p>
              {word.lost === null ? (
                <p className="hint">Reading the file…</p>
              ) : word.failed ? (
                <p className="ma-word-warn">We couldn’t read this Word file, so it can only be kept as it is.</p>
              ) : (
                <div className="ma-word-warn">
                  <strong>Some things may not come across.</strong> Text, headings, lists, tables, pictures and links do. Check the new document against the Word file.
                  {word.lost.length > 0 && (
                    <>
                      <span className="ma-word-l">In this file, these won’t:</span>
                      <ul>
                        {word.lost.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
              <div className="row-between" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setWord(null)}>
                  Cancel
                </button>
                <button type="button" className="btn" onClick={() => void keepWord(word.f)}>
                  Keep it as a Word file
                </button>
                <button type="button" className="btn primary" disabled={!word.html} onClick={() => void wordToCollab()}>
                  Make a Collab document
                </button>
              </div>
            </div>
          </div>
        )}
        {exporting && <WorksheetDialog classId={exporting.classId} itemId={exporting.itemId} onClose={() => setExporting(null)} />}
        {dialog && space && <MediaDialog classId={space} tab={dialog.tab} file={dialog.file} folder={folder} noArchive onPictures={(f) => void addPictures(f)} onClose={() => setDialog(null)} onPick={() => setDialog(null)} />}
        {toOrg && <ToOrgDialog d={toOrg} folders={orgFolders} me={{ uid: uid ?? '', name: user?.displayName || 'Teacher' }} onClose={() => setToOrg(null)} />}
        {moving && <MoveDialog uid={uid!} folders={allFolders.filter((f) => !inClasses(f))} names={moving.map(entry => entry.name)} count={moving.length} from={moving.length === 1 ? moving[0].folder : null} onClose={() => setMoving(null)} onMove={(to) => (void moveTo(moving, to), setMoving(null))} />}
        {sharingLesson && !lessonWarned && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setSharingLesson(null)}>
          <div className="dialog" role="alertdialog" aria-label="Share the lesson">
            <h2>Share “{sharingLesson.title}”</h2>
            <p>The colleagues you share it with edit the lesson in {sharingLesson.className} itself. Every change they make shows straight away in the class, for you and your learners.</p>
            <div className="row-between" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setSharingLesson(null)}>
                Cancel
              </button>
              <button type="button" className="btn primary" onClick={() => setLessonWarned(true)}>
                I understand, share it
              </button>
            </div>
          </div>
        </div>
      )}
      {sharingLesson && lessonWarned && dir && (
        <DocSharePeople
          teachersOnly
          noRoles
          title={`Share “${sharingLesson.title}” with colleagues`}
          itemName={sharingLesson.title}
          ownerName={user?.displayName || 'You'}
          members={Object.fromEntries(Object.entries(sharingLesson.editors ?? {}).map(([k, n]) => [k, { role: 'edit' as const, name: n, kind: 'teacher' as const }]))}
          chatLabel="Send them a message with the lesson"
          onShare={(people, _r, tell, note) => shareLesson(sharingLesson, people, dir.me, tell, note)}
          onRemove={(k) => void unshareLesson(sharingLesson, k)}
          onClose={() => setSharingLesson(null)}
        />
      )}
      {sharing && <DocShareDialog d={sharing} onClose={() => setSharing(null)} />}
      {together && <RecordTogether onClose={() => setTogether(false)} />}
        {editTask && uid && <TaskWindow uid={uid} task={editTask} onClose={() => setEditing(null)} />}
      </div>
    </div>
  );
}

function SharedMark() {
  return (
    <span className="ma-shared" data-tip="Shared with colleagues" aria-label="Shared">
      <UiIcon name="groups" size={11} />
    </span>
  );
}

function MoveDialog({ uid, folders, names, count, from, onClose, onMove }: { uid: string; folders: string[]; names: string[]; count: number; from: string | null; onClose: () => void; onMove: (to: string) => void }) {
  const [to,setTo] = useState(from ?? ''), [error,setError] = useState('');
  const [made,setMade] = useState<string[]>([]);
  const all = [...new Set([...folders,...made])].sort();
  const create = async () => {
    setError('');
    try {
      const path = await makeFolder(uid, all, to);
      if (path) { setMade(current => [...current,path]); setTo(path); }
    } catch { setError('We couldn’t make the folder. Check your connection and try again.'); }
  };
  return <Window kicker="My Files" title={count === 1 ? 'Move to a folder' : `Move ${count} items to a folder`} label="Move" onClose={onClose} size="md" steady className="wn-dest ma-move-win"
    head={<>{names.slice(0,3).map((n, i) => <span key={i} className="wn-chip ma-move-chip">{n}</span>)}{names.length > 3 && <span className="wn-chip ma-move-chip">and {names.length - 3} more</span>}</>}
    note={<>Move to <b>My Files{to ? ` / ${to}` : ''}</b></>}
    actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={from !== null && to === from} onClick={() => onMove(to)}>Move here</button></>}>
    <DestinationPicker label="Folders" items={[{id:'',label:'My Files',detail:'My Files',icon:'archive'},...all.map(folder => ({id:folder,label:leafOf(folder),detail:'My Files / ' + folder,icon:'folder'}))]} selected={to} onSelect={setTo} breadcrumbs={<>My Files{to ? ' / ' + to : ''}</>} onNewFolder={() => void create()}/>
    {error && <p className="error" role="alert">{error}</p>}
  </Window>;
}

function Card({ entry, chosen, shared, name, box, onClick, onMiddle, onDragStart, onMenu }: { entry: Entry; chosen: boolean; shared: boolean; name: ReactNode; box: ReactNode; onClick: (e: React.MouseEvent) => void; onMiddle: (e: React.MouseEvent) => void; onDragStart: (e: React.DragEvent) => void; onMenu: (e: React.MouseEvent) => void }) {
  const item = entry.item;
  return (
    <span className="ma-cardw"><button type="button" data-sel={entry.key} className={'ma-card' + (chosen ? ' chosen' : '')} onClick={onClick} onAuxClick={onMiddle} onContextMenu={onMenu} draggable onDragStart={onDragStart} title={entry.task ? `${entry.name}${entry.task.uses.length ? `\nIn ${entry.task.uses.length} ${entry.task.uses.length === 1 ? 'lesson' : 'lessons'}, linked` : ''}` : undefined}>
      <span className={'ma-thumb k-' + entry.kind}>
        {item && item.kind === 'image' && (item.thumb || item.link) ? (
          <img src={item.thumb || item.link} alt="" draggable={false} />
        ) : item?.link && item.kind === 'video' && /youtu/.test(item.link) ? (
          <img src={`https://img.youtube.com/vi/${/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(item.link)?.[1] ?? ''}/mqdefault.jpg`} alt="" draggable={false} />
        ) : (
          <FileIcon kind={entry.kind} size={42} sub={entry.cls?.type && entry.cls.type !== 'lesson' ? entry.cls.type : subOf(entry)} />
        )}
        {item?.duration ? <span className="ma-dur">{fmtTime(item.duration)}</span> : null}
        <span className="ma-badges">
          {shared && <SharedMark />}
          {entry.task && entry.task.uses.length > 0 && (
            <span className="ma-shared" data-tip={`Linked in ${entry.task.uses.length} ${entry.task.uses.length === 1 ? 'lesson' : 'lessons'}`}>
              <ChainIcon />
            </span>
          )}
          {(item?.script?.length ?? 0) > 0 && (
            <span className="ma-badge" data-tip="Has a transcript">
              <UiIcon name="script" size={11} />
            </span>
          )}
        </span>
      </span>
      {name}
    </button>{box}</span>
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

function ViewGlyph({ k }: { k: View }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      {k === 'icons' ? (
        <>
          <rect x="2" y="2" width="5" height="5" rx="1.2" />
          <rect x="9" y="2" width="5" height="5" rx="1.2" />
          <rect x="2" y="9" width="5" height="5" rx="1.2" />
          <rect x="9" y="9" width="5" height="5" rx="1.2" />
        </>
      ) : k === 'list' ? (
        <path d="M2.5 4h1M6 4h7.5M2.5 8h1M6 8h7.5M2.5 12h1M6 12h7.5" />
      ) : (
        <>
          <path d="M3.5 2v12" />
          <circle cx="3.5" cy="4.5" r="1.4" fill="currentColor" />
          <circle cx="3.5" cy="10.5" r="1.4" fill="currentColor" />
          <path d="M7 4.5h6.5M7 10.5h4.5" />
        </>
      )}
    </svg>
  );
}

function BigPicture({ item }: { item: ArchiveItem }) {
  const url = useImageSrc(item.home?.classId ?? '', item.home ? 'media:' + item.home.mediaId : item.link ?? '');
  return url ? <img className="ma-big" src={url} alt="" /> : <span className="pic-wait" />;
}

function Detail({ uid, item, folders, shared, onOpen, onClose }: { uid: string; item: ArchiveItem; folders: string[]; shared: boolean; onOpen: (to: string, e?: Click) => void; onClose: () => void }) {
  const [uses, setUses] = useState<Awaited<ReturnType<typeof findUses>> | 'loading' | null>(null);
  const [name, setName] = useState(item.name);
  const [tagText, setTagText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [dl, setDl] = useState('');
  const [sharing, setSharing] = useState(false);
  const phone = usePhone();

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
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== item.name && save({ name: name.trim() })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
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
      <span className="ma-detail-acts">
        <button
          type="button"
          className="btn small-btn"
          onClick={async () => {
            setDl('Getting the file…');
            await downloadItem(item).catch(() => setDl('We couldn’t download it. Try again.'));
            setDl('');
          }}
        >
          <UiIcon name={item.link ? 'link' : 'import'} size={14} /> {item.link ? 'Open the link' : 'Download'}
        </button>
        {item.kind === 'video' && !item.link && item.home && !phone && (<button type="button" className="btn small-btn" onClick={(e) => onOpen(`/studio/video/file-${item.id}`, e)}><UiIcon name="video" size={14} /> Video editor</button>)}
        {item.kind === 'audio' && !item.link && item.home && !phone && (
          <button type="button" className="btn small-btn" onClick={(e) => onOpen(`/studio/sound/${item.id}`, e)}>
            <UiIcon name="edit" size={14} /> Recording editor
          </button>
        )}
        <button type="button" className="btn small-btn" onClick={() => setSharing(true)}>
          <UiIcon name="link" size={14} /> Share…
        </button>
      </span>
      {sharing && (
        <ShareDialog
          what={{ kind: 'media', title: item.name, src: { archiveId: item.id }, archive: Object.fromEntries(Object.entries({ kind: item.kind, name: item.name, tags: item.tags, size: item.size, link: item.link, home: item.home, thumb: item.thumb, script: item.script, duration: item.duration }).filter(([, v]) => v !== undefined)) }}
          onClose={() => setSharing(false)}
        />
      )}
      {dl && <span className="hint">{dl}</span>}
      {item.kind !== 'image' && item.home && (
        <div className="field">
          <span>Karaoke script</span>
          <span className="hint">{item.script?.length ? `${item.script.length} lines${item.script.some((l) => l.t !== null) ? ', timed' : ', not timed yet'}. Changes reach every lesson that uses it.` : 'No script yet.'}</span>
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
        <dd>{new Date(item.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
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
            <span className="hint">Looking through your lessons…</span>
          ) : uses.length === 0 ? (
            <span className="hint">No lesson uses it right now.</span>
          ) : (
            [...new Map(uses.map((u) => [u.classId + u.itemId, u])).values()].map((u) => (
              <Link key={u.classId + u.itemId} to={`/class/${u.classId}/lesson/${u.itemId}`} className="ma-use">
                <FileIcon kind="lesson" size={22} label={false} />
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
          <span className="hint">Delete it from My Files? Lessons that use it keep it.</span>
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

// Work in progress, floating at the foot of the screen so nothing on the page moves: a spinner,
// and a bar when the work is counted ("3 of 8"). A message that is not work in progress can be closed.
function BusyToast({ text, onClose }: { text: string; onClose: () => void }) {
  const m = text.match(/(\d+) of (\d+)/);
  const working = text.includes('…');
  const label = text.replace(/\s*\d+ of \d+$/, '');
  const pct = m ? Math.min(100, (Number(m[1]) / Math.max(1, Number(m[2]))) * 100) : null;
  return createPortal(
    <div className={'busy-toast' + (working ? '' : ' done')} role="status" aria-live="polite">
      {working && <span className="busy-spin" aria-hidden="true" />}
      <span className="busy-body">
        <span className="busy-row">
          <b>{label}</b>
          {m && <span className="hint">{m[1]} of {m[2]}</span>}
        </span>
        {working && <span className={'busy-bar' + (pct === null ? ' loose' : '')}><i style={pct === null ? undefined : { width: `${pct}%` }} /></span>}
      </span>
      {!working && (
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      )}
    </div>,
    document.body,
  );
}

// The next item with the arrow keys, as laid out on the screen: left and right in order, up and
// down to the nearest item in the row above or below.
export function stepFrom(order: string[], from: string, key: string): string {
  const i = order.indexOf(from);
  if (key === 'ArrowLeft') return order[Math.max(0, i - 1)];
  if (key === 'ArrowRight') return order[Math.min(order.length - 1, i + 1)];
  const rect = (k: string) => document.querySelector(`[data-sel="${CSS.escape(k)}"]`)?.getBoundingClientRect();
  const r0 = rect(from);
  if (!r0) return from;
  const down = key === 'ArrowDown';
  let best = '';
  let bestD = Infinity;
  for (const k of order) {
    const r = rect(k);
    if (!r || (down ? r.top <= r0.top + 4 : r.top >= r0.top - 4)) continue;
    const d = Math.abs(r.top - r0.top) * 4 + Math.abs(r.left + r.width / 2 - (r0.left + r0.width / 2));
    if (d < bestD) (bestD = d), (best = k);
  }
  return best || from;
}

// A copy of a file into a folder of the organisation library.
function ToOrgDialog({ d, folders, me, onClose }: { d: SharedDoc; folders: DriveFolder[]; me: { uid: string; name: string }; onClose: () => void }) {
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
      void tell(`${d.title} is in ${f.name} now. Your own copy stays in My Files.`);
    } catch (e) {
      console.error(e);
      setBusy('');setError('We couldn’t make the copy. Try again.');
    }
  };
  return (
    <Window kicker="Organisation library" title="Copy to the organisation library" label="Copy to the organisation library" onClose={onClose} closeDisabled={!!busy} size="md" steady className="wn-dest"
      note={busy ? <span role="status">{busy}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={!!busy}>Cancel</button>
        <button type="button" className="btn primary" disabled={!to || !!busy} onClick={() => void go()}>Copy</button>
      </>}>
        <span className="hint">A copy of “{d.title}” goes into the folder. Teachers who can see the folder can use it, and your own file stays as it is.</span>
        <DestinationPicker label="Organisation folders" items={[...folders].sort((a,b) => {const ai = recent.indexOf(a.id),bi = recent.indexOf(b.id);return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi) || a.name.localeCompare(b.name);}).map(folder => ({id:folder.id,label:folder.name,detail:recent.includes(folder.id) ? 'Recently used' : 'Organisation library'}))} selected={to} onSelect={setTo} breadcrumbs="Organisation library"/>
        {to && <div className="destination-summary"><strong>{folders.find(folder => folder.id === to)?.name}</strong><br/>{folders.find(folder => folder.id === to)?.access.all !== 'none' ? 'Visible to everyone with access to this organisation’s library, subject to the folder’s existing permissions.' : 'Visible to the people and groups already granted access to this folder.'} Your original stays in My Files.</div>}
        {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}
