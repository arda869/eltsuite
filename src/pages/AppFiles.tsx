import { CharacterLibrary } from '../design/Characters';
import { startDesigner, isImageFile } from '../design/DesignerFile';
import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Tpl } from '../design/templates';
const StartRow = lazy(() => import('../design/StartRow').then((m) => ({ default: m.StartRow })));
import { useAuth } from '../lib/auth';
import { FileLink, useOpenFile } from '../lib/openFile';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Loader } from '../components/Loader';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { Chevron } from '../components/Chevron';
import { PageFrame } from '../components/PageFrame';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { askText, tell } from '../lib/ask';
import { copyFile } from '../lib/copyFile';
import { libName, useAppOn, useDrive, useMyOrg } from '../lib/admin';
import { KIND_LABEL, newSharedDoc, removeSharedDoc, renameDoc, restoreSharedDoc, useMyDocs, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { useArchive, type ArchiveItem } from '../lib/archive';
import { useStars, setStar } from '../lib/stars';
import { MediaDialog } from '../media/MediaDialog';
import { useLibrary, type LibDoc } from './ArchiveLibrary';
import { useClassLessons, type ClassLesson } from '../lib/classFiles';
import { KIND_LABEL as LESSON_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { KindTile } from '../components/LessonModeSwitch';
import { FilePreview, ago } from './FilesHome';
import { MakeRow, type MakeCard } from '../startPages/MakeRow';
import { BlankPage, UploadPage } from '../startPages/Preview';
import { TemplateBrowser } from '../startPages/TemplateBrowser';
import { APP_COLOUR, TEMPLATES } from '../startPages/catalogue';
import { setStartPrefs, useStartPrefs } from '../startPages/prefs';
import { asksFirst, makeLabel, useMake } from '../startPages/useMake';
import type { MakingApp } from '../startPages/types';
import './app-files.css';
const ShareDialog = lazy(() => import('./DocPage').then((m) => ({ default: m.ShareDialog })));
const CopyToClass = lazy(() => import('../lessons/LessonFile').then((m) => ({ default: m.CopyToClass })));

// Lessons, Collab, Reading Journal, PDF and Recordings as apps of their own, the way Docs and Slides are
// apps in Google's suite as well as being in Drive: each lists the teacher's own files of that
// kind (with those that live in a class), the ones shared with them, the ones in their organisation's library, and the starred ones.
// Lessons, Collab and PDF start with a row of things to make (src/startPages): blank, then templates.

export type AppKey = 'lessons' | 'collab' | 'reading' | 'pdf' | 'recordings' | 'design';
type Tab = 'recent' | 'mine' | 'shared' | 'library' | 'starred';
type Sort = { by: 'name' | 'where' | 'who' | 'at'; up: boolean };
type Entry = { id: string; star: string; title: string; kind: FileKind; who: string; where?: string; at: number; to: string; doc?: SharedDoc; lesson?: KindKey };

const APP: Record<AppKey, { name: string; kinds: DocKind[]; color: string; empty: string }> = {
  lessons: { name: 'Lessons', kinds: ['lesson'], color: APP_COLOUR.lessons, empty: 'Lessons you make in your classes or on their own will appear here. Choose New lesson to start one.' },
  collab: { name: 'Collab', kinds: ['doc'], color: APP_COLOUR.collab, empty: 'Documents you write, on your own or with others, will appear here. Choose New document to start one.' },
  reading: { name: 'Reading Journal', kinds: ['pd'], color: '#6b5a8a', empty: 'The books and articles you read will appear here, with your notes and citations. Choose New Reading Journal to start one.' },
  design: { name: 'Design', kinds: ['design'], color: '#6d5bd0', empty: 'Posters, cards, labelled pictures and games you design will appear here. Make a design or start from a template above.' },
  pdf: { name: 'PDF', kinds: ['pdf'], color: APP_COLOUR.pdf, empty: 'PDFs you add will appear here, ready to write on. Upload one, or drop it on this page.' },
  recordings: { name: 'Recordings', kinds: [], color: '#a8473a', empty: 'Recordings you make or upload will appear here, ready for any lesson. Choose New recording to start one.' },
};
// The box on the page only narrows the list; the one in the bar looks everywhere.
const FILTER: Record<AppKey, string> = { lessons: 'Filter these lessons', collab: 'Filter these documents', reading: 'Filter these journals', design: 'Filter these designs', pdf: 'Filter these PDFs', recordings: 'Filter these recordings' };
const MINE: Record<AppKey, string> = { lessons: 'My lessons', collab: 'My documents', reading: 'My journals', design: 'My designs', pdf: 'My PDFs', recordings: 'My recordings' };
const MAKE: Record<MakingApp, string> = { lessons: 'Make a lesson', collab: 'Make a document', pdf: 'Start a PDF' };
const ms = (d: SharedDoc) => d.updatedAt?.toMillis?.() ?? 0;
const full = (t: number) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
/** Where a file is, when it isn't simply in the teacher's files. */
const whereOf = (e: Entry) => e.where ?? (e.doc?.path ? e.doc.path.split('/').at(-1)! : '');
const words = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true });

export function AppFiles({ app, embedded = false }: { app: AppKey; embedded?: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const a = APP[app];
  const appOn = useAppOn();
  const { mine, withMe, failed, retry } = useMyDocs(uid || undefined);
  const archive = useArchive(app === 'recordings' ? uid : null);
  // Documents and slides written inside a class's lessons live with the class, not in your files.
  const { lib } = useLibrary(app === 'collab' ? uid : undefined);
  // Lessons made in a class live with the class too.
  const { list: inClass, withMe: classWithMe } = useClassLessons(app === 'lessons' ? uid : undefined);
  const org = useMyOrg();
  const drives = useDrive(org);
  const stars = useStars(uid);
  const [tab, setTab] = useState<Tab>('recent');
  const [q, setQ] = useState('');
  // Newest change first until a heading is chosen; starred files keep the order they were starred in.
  const [sort, setSort] = useState<Sort | null>(null);
  const { view } = useStartPrefs();
  const [browsing, setBrowsing] = useState(false);
  const [sharing, setSharing] = useState<SharedDoc | null>(null);
  const [adding, setAdding] = useState<SharedDoc | null>(null);
  const [dropping, setDropping] = useState(false);
  const starter = useMake();
  const [recording, setRecording] = useState(false);
  const [characters, setCharacters] = useState(false);
  const [doing, setBusy] = useState('');
  const busy = starter.busy || doing;
  const open = useOpenFile();
  const pdfIn = useRef<HTMLInputElement>(null);
  const inLib = useMemo(() => new Set((drives ?? []).map((f) => f.id)), [drives]);

  const lists = useMemo(() => {
    const ofDoc = (d: SharedDoc): Entry => ({ id: d.id, star: d.id, title: d.title, kind: d.kind as FileKind, who: d.owner === uid ? '' : d.ownerName, at: ms(d), to: `/doc/${d.id}`, doc: d, ...(d.kind === 'lesson' ? { lesson: kindOfItem({ type: d.ltype, mode: d.mode }) } : {}) });
    const ofLesson = (l: ClassLesson): Entry => ({ id: `l:${l.classId}/${l.itemId}`, star: `l:${l.classId}/${l.itemId}`, title: l.title, kind: 'lesson', who: l.owner ?? '', where: l.topic ? `${l.className}, ${l.topic}` : l.className, at: l.at, to: `/class/${l.classId}/lesson/${l.itemId}`, lesson: kindOfItem(l) });
    const ofRec = (r: ArchiveItem): Entry => ({ id: 'a:' + r.id, star: 'a:' + r.id, title: r.name, kind: 'audio', who: '', at: r.updatedAt ?? r.createdAt, to: r.home && !r.link ? `/studio/sound/${r.id}` : `/my-files?show=files&q=${encodeURIComponent(r.name)}` });
    const ofClass = (d: LibDoc): Entry => ({ id: 'k:' + d.key, star: 'k:' + d.key, title: d.title, kind: d.kind, who: '', where: d.className, at: d.updated, to: `/doc/k/${encodeURIComponent(d.key)}?kind=${d.kind}&t=${encodeURIComponent(d.title)}&c=${encodeURIComponent(d.classId)}&m=edit,suggest,comment` });
    const fit = (d: SharedDoc) => a.kinds.includes(d.kind) || (app==='design' && isImageFile(d));
    const own = app === 'recordings' ? (archive ?? []).filter((r) => r.kind === 'audio').map(ofRec) : [...(mine ?? []).filter((d) => fit(d) && !(d.folder && inLib.has(d.folder))).map(ofDoc), ...(app === 'collab' ? (lib?.docs ?? []).map(ofClass) : []), ...(app === 'lessons' ? (inClass ?? []).map(ofLesson) : [])];
    const shared = [...(withMe ?? []).filter((d) => fit(d) && !(d.folder && inLib.has(d.folder))).map(ofDoc), ...(app === 'lessons' ? classWithMe.map(ofLesson) : [])];
    const library = [...(mine ?? []), ...(withMe ?? [])].filter((d) => fit(d) && !!d.folder && inLib.has(d.folder)).map(ofDoc);
    const every = new Map([...own, ...shared, ...library].map((e) => [e.star, e]));
    const starred = Object.entries(stars)
      .sort((x, y) => y[1] - x[1])
      .map(([k]) => every.get(k))
      .filter((e): e is Entry => !!e);
    const by = (l: Entry[]) => l.sort((x, y) => y.at - x.at);
    return { recent: by([...every.values()]), mine: by(own), shared: by(shared), library: by(library), starred };
  }, [mine, withMe, archive, lib, inClass, classWithMe, stars, inLib, a, app, uid]);

  const loading = app === 'recordings' ? archive === null : mine === null || withMe === null || ((tab === 'mine' || tab === 'recent') && !lists[tab].length && ((app === 'collab' && lib === null) || (app === 'lessons' && inClass === null)));
  const s = q.trim().toLowerCase();
  const kindWord = (e: Entry) => (e.lesson ? LESSON_LABEL[e.lesson] : e.kind === 'audio' ? 'Recording' : KIND_LABEL[e.kind as DocKind]);
  const found = lists[tab].filter((e) => !s || `${e.title} ${e.who} ${e.where ?? ''} ${e.lesson ? LESSON_LABEL[e.lesson] : ''}`.toLowerCase().includes(s));
  const cell = (e: Entry) => (sort!.by === 'name' ? e.title : sort!.by === 'where' ? whereOf(e) : e.who);
  // A missing place or owner goes last, whichever way round.
  const shown = !sort ? found : [...found].sort((x, y) => {
    const [a1, b1] = sort.by === 'at' ? ['', ''] : [cell(x), cell(y)];
    const c = sort.by === 'at' ? x.at - y.at : !a1 || !b1 ? 0 : words.compare(a1, b1);
    return a1 !== b1 && (!a1 || !b1) ? (a1 ? -1 : 1) : (sort.up ? c : -c) || y.at - x.at;
  });
  const sortBy = (by: Sort['by']) => setSort((o) => (o?.by === by ? { by, up: !o.up } : { by, up: by !== 'at' }));
  const tabs: [Tab, string][] = [
    ['recent', 'Recent'],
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

  const make = async (k: DocKind, designerType?: 'image') => {
    if (!uid) return;
    try {
      const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, k, designerType ? 'Untitled '+designerType : '');
      if(designerType) await startDesigner(id,designerType);
      open(`/doc/${id}`);
    }catch{void tell('We couldn’t make the file just now. Check your connection and try again.');}
  };
  // A new design from a template.
  const makeFrom = async (t: Tpl) => {
    if (!uid) return;
    setBusy('Making your design…');
    try {
      const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'design', t.group === 'teach' ? t.name : 'Untitled design');
      await startDesigner(id, 'image', t);
      open(`/doc/${id}`);
    } catch {
      void tell('We couldn’t make the design just now. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  };
  const news: { label: string; run: (el: HTMLElement) => void; menu?: boolean }[] =
    app === 'lessons'
      ? [{ label: 'New lesson', menu: true, run: starter.blankLesson }]
      : app === 'collab'
      ? [
          { label: 'New document', run: starter.blankDoc },
        ]
      : app === 'reading'
        ? [{ label: 'New Reading Journal', run: () => void make('pd') }]
        : app === 'design'
          ? [{ label: 'Characters', run: () => setCharacters(true) }, { label: 'New design', run: () => void make('design', 'image') }]
          : app === 'pdf'
          ? [{ label: 'New PDF', run: () => pdfIn.current?.click() }]
          : [
              { label: 'New recording', run: () => setRecording(true) },
            ];

  // The row at the top, for the apps that have templates.
  const making = app === 'lessons' || app === 'collab' || app === 'pdf' ? app : null;
  const cards: MakeCard[] = !making ? [] : [
    making === 'lessons' ? { id: 'new', name: 'Blank lesson', about: 'Start from nothing', art: <BlankPage />, menu: true, onPick: starter.blankLesson }
      : making === 'collab' ? { id: 'new', name: 'Blank document', about: 'Start from nothing', art: <BlankPage />, onPick: starter.blankDoc }
        : { id: 'new', name: 'Upload a PDF', about: 'Then write on it', art: <UploadPage />, onPick: () => pdfIn.current?.click() },
    ...TEMPLATES[making].map((t) => starter.card(t)),
  ];

  const say = (what: string) => () => void tell(`We couldn’t ${what} just now. Check your connection and try again.`);
  const remove = (d: SharedDoc) => void removeSharedDoc(d.id).then(() => showUndo(`Deleted “${d.title}”.`, () => restoreSharedDoc(d)), say(`delete “${d.title}”`));
  const rename = async (d: SharedDoc) => {
    const name = (await askText('What should it be called?', d.title))?.trim();
    if (name && name !== d.title) await renameDoc(d.id, name).catch(say('rename that'));
  };
  const copy = async (d: SharedDoc) => {
    setBusy(`Copying “${d.title}”…`);
    await copyFile(d, { uid, name: user?.displayName || 'Teacher' }, null, `${d.title} (copy)`).catch(say(`copy “${d.title}”`));
    setBusy('');
  };
  const menuFor = (e: Entry): MenuItem[] => {
    const d = e.doc, own = !!d && d.owner === uid, inLibrary = !!d?.folder && inLib.has(d.folder);
    return [
      { label: 'Open', icon: 'open', onClick: () => open(e.to) },
      { label: stars[e.star] ? 'Remove the star' : 'Star', icon: 'star', onClick: () => void setStar(uid, e.star, !stars[e.star]) },
      ...(own && !inLibrary ? [
        { label: 'Share…', icon: 'person', onClick: () => setSharing(d) },
        { label: 'Rename…', icon: 'rename', onClick: () => void rename(d) },
      ] : []),
      ...(d && d.kind !== 'pd' ? [{ label: 'Make a copy', icon: 'copyall', onClick: () => void copy(d) }] : []),
      ...(own && d.kind === 'lesson' ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => setAdding(d) }] : []),
      ...(own && !inLibrary ? [
        { label: 'Show in My Files', icon: 'folder', onClick: () => open(`/my-files?show=files${d.path ? '&in=' + encodeURIComponent(d.path) : ''}`) },
        'sep' as const,
        { label: 'Delete', icon: 'trash', danger: true, onClick: () => remove(d) },
      ] : []),
    ];
  };
  const whereText = (e: Entry) => whereOf(e) || (e.doc && e.doc.owner === uid ? 'My Files' : '');
  const people = (d?: SharedDoc) => (d && d.owner === uid && d.memberIds?.length ? `Shared with ${d.memberIds.length}` : '');

  // An app that isn't turned on for this teacher.
  if (!appOn(app === 'reading' ? 'development' : app))
    return (
      <div className={embedded ? "af-embedded" : "shell af-shell"} style={{ ['--app' as string]: a.color }}>
        {!embedded && <TopBar {...(app === 'reading' ? { title: a.name, path: [{ label: 'My Files', to: '/my-files' }] } : {})}><MainNav on="" /></TopBar>}
        <Frame embedded={embedded} label={a.name}>
          <div className="af-empty">
            <strong>{a.name} isn’t turned on for you yet</strong>
            <span className="hint">It’s new, and only some teachers have it for now.</span>
          </div>
        </Frame>
      </div>
    );
  const buttons = news.map((n, i) => (
    <button key={n.label} type="button" className={'btn ' + (i < news.length - 1 ? 'ghost' : 'primary')} disabled={!!busy} aria-haspopup={n.menu ? 'menu' : undefined} onClick={(e) => n.run(e.currentTarget)}>
      {/^New/.test(n.label) ? '+ ' : ''}{n.label}
    </button>
  ));
  // A PDF dropped anywhere on the page is uploaded.
  const drop = app !== 'pdf' ? undefined : {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); },
    onDrop: (e: React.DragEvent) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDropping(false); void starter.uploadPdf(e.dataTransfer.files[0]); } },
  };
  const heading = (by: Sort['by'], label: string) => (
    <button type="button" className={sort?.by === by ? 'on' : ''} aria-pressed={sort?.by === by} aria-label={`Sort by ${label.toLowerCase()}${sort?.by === by ? (sort.up ? ', now going up' : ', now going down') : ''}`} onClick={() => sortBy(by)}>
      {label}{sort?.by === by && <Chevron open={sort.up} />}
    </button>
  );
  const star = (e: Entry) => (
    <button type="button" className={'af-star' + (stars[e.star] ? ' on' : '')} aria-pressed={!!stars[e.star]} aria-label={stars[e.star] ? `Remove the star from ${e.title}` : `Star ${e.title}`} data-tip={stars[e.star] ? 'Starred' : 'Star'} onClick={() => void setStar(uid, e.star, !stars[e.star])}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={stars[e.star] ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
  const more = (e: Entry) => <button type="button" className="af-more" aria-label={`More for ${e.title}`} aria-haspopup="menu" onClick={(ev) => openMenuAt(ev.currentTarget, menuFor(e))}><UiIcon name="more" size={18} /></button>;
  const icon = (e: Entry) => (e.lesson ? <KindTile kind={e.lesson} /> : <FileIcon kind={e.kind} size={30} label={false} />);
  const things = FILTER[app].replace('Filter these ', '');
  return (
    <div className={embedded ? "af-embedded" : "shell af-shell"} style={{ ['--app' as string]: a.color }}>
      {!embedded && <TopBar {...(app === 'reading' ? { title: a.name, path: [{ label: 'My Files', to: '/my-files' }] } : {})}><MainNav on="" /></TopBar>}
      <Frame embedded={embedded} label={a.name} drop={drop} className={dropping ? 'dropping' : ''}>
        {!embedded && <h1 className="sr-only">{a.name}</h1>}
        {making ? (
          <MakeRow app={making} title={MAKE[making]} cards={cards} busy={!!busy} more={() => setBrowsing(true)} actions={<span className="af-head">{buttons}</span>} />
        ) : (
          <header className="af-head">
            {embedded && <h2 className="page-title">Reading Journal</h2>}
            <span className="af-grow" />
            {buttons}
          </header>
        )}
        {app === 'design' && <Suspense fallback={<div className="dz-row dz-row-wait" />}><StartRow busy={!!busy} onPick={(t) => void makeFrom(t)} /></Suspense>}
        <div className="af-bar">
          <span className="af-tabs" role="tablist" aria-label="Which files">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => (setTab(k), setSort(null))}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill={k === 'starred' && tab === k ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={TAB_D[k]} />
                </svg>
                {label}
                {lists[k].length > 0 && <span className="af-n">{lists[k].length}</span>}
              </button>
            ))}
          </span>
          <label className={'af-q' + (q ? ' on' : '')}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4.5 4.5" />
            </svg>
            <input type="search" placeholder={FILTER[app]} aria-label={FILTER[app]} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <span className="af-view" role="group" aria-label="Show files as">
            {([['list', 'viewList', 'A list'], ['cards', 'viewGrid', 'Cards']] as const).map(([k, ico, label]) => (
              <button key={k} type="button" aria-pressed={view === k} aria-label={label} data-tip={label} onClick={() => setStartPrefs({ view: k })}><UiIcon name={ico} size={17} /></button>
            ))}
          </span>
        </div>
        <span className={'af-busy' + (busy ? ' on' : '')} role="status">{busy}</span>
        {loading ? (
          <Loader label={`Opening ${a.name}`} />
        ) : failed && !shown.length ? (
          <div className="af-empty" role="alert">
            <strong>We couldn’t load your {things} just now</strong>
            <span className="hint">Check your connection and try again. Your files are safe.</span>
            <button type="button" className="btn ghost" onClick={retry}>Try again</button>
          </div>
        ) : shown.length && view === 'cards' ? (
          <ul className="af-cards">
            {shown.map((e) => (
              <li key={e.id} className="af-card" onContextMenu={(ev) => openMenu(ev, menuFor(e))}>
                <FileLink to={e.to} className="af-open">
                  <FilePreview p={{ kind: e.kind, title: e.title, colour: a.color }} />
                  <span className="af-t"><b title={e.title}>{e.title}</b><span>{[e.who ? `From ${e.who}` : '', ago(e.at)].filter(Boolean).join(' · ')}</span></span>
                </FileLink>
                <span className="af-acts">{star(e)}{more(e)}</span>
              </li>
            ))}
          </ul>
        ) : shown.length ? (
          <div className="af-table">
            <div className="af-th">{heading('name', 'Name')}{heading('where', 'Where')}{heading('who', 'Owner')}{heading('at', 'Changed')}</div>
            <ul className="af-list">
              {shown.map((e) => (
                <li key={e.id} className="af-row" onContextMenu={(ev) => openMenu(ev, menuFor(e))}>
                  <FileLink to={e.to} className="af-open">
                    {icon(e)}
                    <span className="af-t">
                      <b title={e.title}>{e.title}</b>
                      <span>{[kindWord(e), people(e.doc)].filter(Boolean).join(' · ')}{e.at ? <i className="af-when-phone"> · {ago(e.at)}</i> : null}</span>
                    </span>
                    <span className="af-where">{whereText(e)}</span>
                    <span className="af-who">{e.who || 'Me'}</span>
                    <span className="af-when" title={full(e.at)}>{e.at ? ago(e.at) : ''}</span>
                  </FileLink>
                  <span className="af-acts">{star(e)}{more(e)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="af-empty">
            <span className="af-empty-ico">
              <FileIcon kind={app === 'recordings' ? 'audio' : (a.kinds[0] as FileKind)} size={44} label={false} />
            </span>
            <strong>{s ? 'Nothing matches' : tab === 'starred' ? 'Nothing starred yet' : tab === 'shared' ? 'Nothing shared with you yet' : tab === 'library' ? 'Nothing in the library yet' : `No ${things} yet`}</strong>
            <span className="hint">{s ? 'Try other words, or look in all your files with Search at the top.' : tab === 'starred' ? 'Star a file to find it here quickly.' : tab === 'shared' ? `When someone shares ${app === 'lessons' ? 'a lesson' : 'a file'} with you, it appears here.` : tab === 'library' && app !== 'recordings' ? 'What your organisation’s teachers add to it appears here.' : tab === 'library' && app === 'recordings' ? 'Recordings aren’t kept in the library yet.' : a.empty}</span>
          </div>
        )}
      </Frame>
      <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void starter.uploadPdf(e.target.files[0]), (e.target.value = ''))} />
      {browsing && making && <TemplateBrowser kicker={a.name} list={TEMPLATES[making]} makeLabel={makeLabel} menu={asksFirst} busy={busy} onMake={starter.fromTemplate} onClose={() => setBrowsing(false)} />}
      {sharing && <Suspense fallback={null}><ShareDialog d={sharing} onClose={() => setSharing(null)} /></Suspense>}
      {adding && <Suspense fallback={null}><CopyToClass docId={adding.id} title={adding.title} type={adding.ltype} mode={adding.mode} onClose={() => setAdding(null)} /></Suspense>}
      {characters && <CharacterLibrary onClose={() => setCharacters(false)} />}
      {recording && uid && <MediaDialog classId={'user:' + uid} tab="record" noArchive onClose={() => setRecording(false)} onPick={() => setRecording(false)} />}
    </div>
  );
}

/** On its own page the shared frame; inside another page (the Reading Journal in its app), a plain part of it. */
function Frame({ embedded, label, className = '', drop, children }: { embedded: boolean; label: string; className?: string; drop?: Partial<Parameters<typeof PageFrame>[0]>; children: ReactNode }) {
  return embedded ? <section className="af" aria-label={label}>{children}</section> : <PageFrame className={('af ' + className).trim()} label={label} {...drop}>{children}</PageFrame>;
}
