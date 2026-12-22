import { CharacterLibrary } from '../design/Characters';
import { startDesigner, isImageFile } from '../design/DesignerFile';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Tpl } from '../design/templates';
const RecordTogether = lazy(() => import('./StudioSession').then((m) => ({ default: m.RecordTogether })));
const StartRow = lazy(() => import('../design/StartRow').then((m) => ({ default: m.StartRow })));
import { useAuth } from '../lib/auth';
import { FileLink, useOpenFile } from '../lib/openFile';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Loader } from '../components/Loader';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { ask, askChoice, askText, tell } from '../lib/ask';
import { libName, useAppOn, useDrive, useMyOrg } from '../lib/admin';
import { KIND_LABEL, newSharedDoc, removeSharedDoc, useMyDocs, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { archiveRemove, archiveRestore, archiveUpdate, downloadItem, findUses, useArchive, type ArchiveItem } from '../lib/archive';
import { useStars, setStar } from '../lib/stars';
import { useSharedWithMe, type Share } from '../lib/sharing';
import { fmtTime } from '../lib/sound';
import { showUndo } from '../components/UndoToast';
import { UiIcon } from '../components/UiIcon';
import { NewMedia, type NewKind } from '../media/NewMedia';
import { SHOWS, fileMedia, keepShow, lineOf, projectLength, projectLine, projectWords, showNow, useClassScripts, useVideoProjects, type Show } from '../media/mediaList';
import { removeProject, saveProject, type SavedProject } from '../video/library';
import { MAX_PDF, openPdf, pageSizes, saveFilePdf } from '../pdf/pdfData';
import { useLibrary, type LibDoc } from './ArchiveLibrary';
import { useClassLessons, type ClassLesson } from '../lib/classFiles';
import { KIND_LABEL as LESSON_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { KindTile, kindChoices } from '../components/LessonModeSwitch';
import type { LessonMode } from '../lib/lessonMode';

// Lessons, Collab, Reading Journal, PDF and Media Editor as apps of their own, the way Docs and Slides are
// apps in Google's suite as well as being in Drive: each lists the teacher's own files of that
// kind (with those that live in a class), the ones shared with them, the ones in their organisation's library, and the starred ones.

export type AppKey = 'lessons' | 'collab' | 'reading' | 'pdf' | 'media' | 'design';
type Tab = 'mine' | 'shared' | 'library' | 'starred';
type Entry = { id: string; star: string; title: string; kind: FileKind; who: string; where?: string; at: number; to: string; doc?: SharedDoc; lesson?: KindKey; media?: Media };
// Media Editor's rows: a recording or a finished video (item), or a video being made (project).
type Media = { is: 'audio' | 'video'; line: string; length: number; words: string; item?: ArchiveItem; project?: SavedProject };

const APP: Record<AppKey, { name: string; kinds: DocKind[]; color: string; empty: string }> = {
  lessons: { name: 'Lessons', kinds: ['lesson'], color: '#3f7a50', empty: 'Lessons you make in your classes or on their own will appear here. Choose New lesson to start one.' },
  collab: { name: 'Collab', kinds: ['doc'], color: '#2f6f9f', empty: 'Documents you write together, live, with colleagues or learners.' },
  reading: { name: 'Reading Journal', kinds: ['pd'], color: '#6b5a8a', empty: 'The books and articles you read, with your notes and citations.' },
  design: { name: 'Design', kinds: ['design'], color: '#6d5bd0', empty: 'Posters, cards, labelled pictures and games you design will appear here. Make a design or start from a template above.' },
  pdf: { name: 'PDF', kinds: ['pdf'], color: '#a6463a', empty: 'PDFs to write on, on your own or with others.' },
  media: { name: 'Media Editor', kinds: [], color: '#a8473a', empty: 'Recordings and videos you make or add to My Files will appear here. Choose New to make one.' },
};
// The box on the page only narrows the list; the one in the bar looks everywhere.
const FILTER: Record<AppKey, string> = { lessons: 'Filter these lessons', collab: 'Filter these documents', reading: 'Filter these journals', design: 'Filter these designs', pdf: 'Filter these PDFs', media: 'Filter these recordings and videos' };
const ms = (d: SharedDoc) => d.updatedAt?.toMillis?.() ?? 0;
const when = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '');

export function AppFiles({ app, embedded = false }: { app: AppKey; embedded?: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const a = APP[app];
  const Content = embedded ? 'section' : 'main';
  const appOn = useAppOn();
  const { mine, withMe } = useMyDocs(uid || undefined);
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
  // Documents and slides written inside a class's lessons live with the class, not in your files.
  const { lib } = useLibrary(app === 'collab' ? uid : undefined);
  // Lessons made in a class live with the class too.
  const { list: inClass, withMe: classWithMe } = useClassLessons(app === 'lessons' ? uid : undefined);
  const org = useMyOrg();
  const drives = useDrive(org);
  const stars = useStars(uid);
  const [tab, setTab] = useState<Tab>('mine');
  const [q, setQ] = useState('');
  const [making, setMaking] = useState<'ask' | 'together' | null>(null);
  const [characters, setCharacters] = useState(false);
  const [busy, setBusy] = useState('');
  const open = useOpenFile();
  const pdfIn = useRef<HTMLInputElement>(null);
  const scripts = useClassScripts(archive, !!q.trim());
  const inLib = useMemo(() => new Set((drives ?? []).map((f) => f.id)), [drives]);

  const lists = useMemo(() => {
    const ofDoc = (d: SharedDoc): Entry => ({ id: d.id, star: d.id, title: d.title, kind: d.kind as FileKind, who: d.owner === uid ? '' : d.ownerName, at: ms(d), to: `/doc/${d.id}`, doc: d, ...(d.kind === 'lesson' ? { lesson: kindOfItem({ type: d.ltype, mode: d.mode }) } : {}) });
    const ofLesson = (l: ClassLesson): Entry => ({ id: `l:${l.classId}/${l.itemId}`, star: `l:${l.classId}/${l.itemId}`, title: l.title, kind: 'lesson', who: l.owner ?? '', where: l.topic ? `${l.className}, ${l.topic}` : l.className, at: l.at, to: `/class/${l.classId}/lesson/${l.itemId}`, lesson: kindOfItem(l) });
    const ofItem = (r: ArchiveItem): Entry => {
      const is = r.kind as 'audio' | 'video';
      return { id: 'a:' + r.id, star: 'a:' + r.id, title: r.name, kind: is, who: '', at: r.updatedAt ?? r.createdAt, to: !r.home || r.link ? `/my-files?show=files&q=${encodeURIComponent(r.name)}` : is === 'audio' ? `/media/recording/${r.id}` : `/media/video/file-${r.id}`, media: { is, line: lineOf(r), length: r.duration ?? 0, words: (r.script ?? []).map((l) => l.text).join(' '), item: r } };
    };
    const ofProject = (p: SavedProject): Entry => ({ id: 'v:' + p.id, star: 'v:' + p.id, title: p.project.title || 'Video', kind: 'video', who: '', at: p.updatedAt, to: `/media/video/${p.id}`, media: { is: 'video', line: `Being made · ${projectLine(p.project)}`, length: projectLength(p.project), words: projectWords(p.project), project: p } });
    const ofShare = (x: Partial<Share> & { id: string }): Entry => ({ id: 's:' + x.id, star: 's:' + x.id, title: x.title ?? '', kind: x.archive!.kind as FileKind, who: x.ownerName ?? '', at: x.updated || x.at || 0, to: `/s/${x.id}`, media: { is: x.archive!.kind as 'audio' | 'video', line: '', length: x.archive!.duration ?? 0, words: (x.archive!.script ?? []).map((l) => l.text).join(' ') } });
    const ofFile = (d: SharedDoc): Entry => ({ ...ofDoc(d), kind: fileMedia(d)!, media: { is: fileMedia(d)!, line: '', length: 0, words: '' } });
    const ofClass = (d: LibDoc): Entry => ({ id: 'k:' + d.key, star: 'k:' + d.key, title: d.title, kind: d.kind, who: '', where: d.className, at: d.updated, to: `/doc/k/${encodeURIComponent(d.key)}?kind=${d.kind}&t=${encodeURIComponent(d.title)}&c=${encodeURIComponent(d.classId)}&m=edit,suggest,comment` });
    const fit = (d: SharedDoc) => a.kinds.includes(d.kind) || (app==='design' && isImageFile(d));
    // A finished video is edited in a project of its own (file-…): one row for the two of them.
    const finished = new Set((archive ?? []).map((r) => 'file-' + r.id));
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
    return { mine: by(own), shared: by(shared), library: by(library), starred };
  }, [mine, withMe, archive, projects, shares, lib, inClass, classWithMe, stars, inLib, a, app, uid]);

  const loading = app === 'media' ? archive === null || projects === null || (tab === 'shared' && shares === null) : mine === null || withMe === null || (app === 'collab' && tab === 'mine' && lib === null && !lists.mine.length) || (app === 'lessons' && tab === 'mine' && inClass === null && !lists.mine.length);
  const s = q.trim().toLowerCase();
  const wordsOf = (e: Entry) => (e.media ? `${e.media.words} ${e.media.item ? scripts[e.media.item.id] ?? '' : ''}` : '');
  const found = lists[tab].filter((e) => !s || `${e.title} ${e.who} ${e.where ?? ''} ${e.lesson ? LESSON_LABEL[e.lesson] : ''} ${wordsOf(e)}`.toLowerCase().includes(s));
  const shown = app === 'media' && show !== 'all' ? found.filter((e) => e.media?.is === show) : found;
  const tabs: [Tab, string][] = [
    ['mine', app === 'lessons' ? 'My lessons' : 'My Files'],
    ['shared', 'Shared with me'],
    ...(org ? ([['library', libName(org)]] as [Tab, string][]) : []),
    ['starred', 'Starred'],
  ];
  const TAB_D: Record<Tab, string> = {
    mine: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6',
    shared: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2',
    library: 'M4 4.5h3.5v15H4zM9.5 4.5H13v15H9.5zM15 5.2l3.3-.9 3.2 14.5-3.3.8z',
    starred: 'M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z',
  };

  const makeLesson = async (mode: LessonMode) => {
    if (!uid) return;
    try {
      open(`/doc/${await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'lesson', '', '', { mode })}`);
    } catch { void tell('We couldn’t make the lesson just now. Check your connection and try again.'); }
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
  const makePdf = async (f: File) => {
    if (!uid) return;
    if (f.size > MAX_PDF) return void tell('That PDF is over 30 MB. Make it smaller first, for example by saving it with smaller pictures.');
    setBusy('Uploading ' + f.name + '…');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pages = await pageSizes(await openPdf(bytes));
      const id = await newSharedDoc({ uid, name: user?.displayName || 'Teacher' }, 'pdf', f.name.replace(/\.pdf$/i, ''));
      await saveFilePdf(id, bytes, pages);
      open(`/doc/${id}`);
    } catch {
      void tell('We couldn’t open that file as a PDF.');
    } finally {
      setBusy('');
    }
  };
  const news: { label: string; run: (el: HTMLElement) => void; menu?: boolean }[] =
    app === 'lessons'
      ? [{ label: 'New lesson', menu: true, run: (el) => openMenuAt(el, kindChoices(null, (k) => k !== 'self' && void makeLesson(k))) }]
      : app === 'collab'
      ? [
          { label: 'New document', run: () => void make('doc') },
        ]
      : app === 'reading'
        ? [{ label: 'New Reading Journal', run: () => void make('pd') }]
        : app === 'design'
          ? [{ label: 'Characters', run: () => setCharacters(true) }, { label: 'New design', run: () => void make('design', 'image') }]
          : app === 'pdf'
          ? [{ label: 'New PDF', run: () => pdfIn.current?.click() }]
          : [
              { label: 'New', run: () => setMaking('ask') },
            ];

  const makeMedia = (k: NewKind) => {
    if (k === 'together') return setMaking('together');
    setMaking(null);
    open(k === 'video' ? '/media/video/new' : '/media/recording/new');
  };
  const rename = async (e: Entry) => {
    const { item, project } = e.media!, was = e.title;
    const name = (await askText(e.media!.is === 'video' ? 'Name the video' : 'Name the recording', was, { ok: 'Rename' }))?.trim();
    if (!name || name === was) return;
    try {
      if (item) await archiveUpdate(uid, item, { name });
      else if (project) await saveProject(uid, project.id, { ...project.project, title: name.slice(0, 160) });
    } catch { void tell('We couldn’t rename that just now. Check your connection and try again.'); }
  };
  // Deleting: a recording or a finished video goes to My Files' recycle bin, with Undo. When lessons use
  // it, they are named first. A video being made has no bin, so it always asks.
  const remove = async (e: Entry) => {
    const { item, project, is } = e.media!, ok = is === 'video' ? 'Delete video' : 'Delete recording';
    try {
      if (project) {
        if (await ask(`Delete “${e.title}”? The video you’re making goes. A finished video made from it stays. You can’t undo this.`, { ok, danger: true })) await removeProject(uid, project.id);
        return;
      }
      if (!item) return;
      const uses = await findUses(item);
      const lessons = [...new Set(uses.map((u) => `${u.lesson} (${u.cls})`))];
      if (lessons.length && (await askChoice(`Delete “${e.title}”? ${lessons.length === 1 ? 'A lesson uses it' : `${lessons.length} lessons use it`}:`, { list: lessons, after: `It goes to the recycle bin in My Files for 30 days. After that it goes from ${lessons.length === 1 ? 'that lesson' : 'those lessons'} too.`, ok, danger: true })) !== 'ok') return;
      await archiveRemove(uid, item.id, item);
      showUndo(`Deleted “${e.title}”.`, () => archiveRestore(uid, item));
    } catch { void tell(`We couldn’t delete “${e.title}” just now. Check your connection and try again.`); }
  };
  const menuFor = (e: Entry): MenuItem[] => [
    { label: 'Open', icon: 'open', onClick: () => open(e.to) },
    { label: stars[e.star] ? 'Remove the star' : 'Star', icon: 'star', onClick: () => void setStar(uid, e.star, !stars[e.star]) },
    ...(e.media?.item || e.media?.project ? [
      { label: 'Rename', icon: 'edit', onClick: () => void rename(e) } as MenuItem,
      ...(e.media.item ? [{ label: e.media.item.link ? 'Open the link' : 'Download', icon: e.media.item.link ? 'link' : 'import', onClick: () => void downloadItem(e.media!.item!).catch(() => void tell('We couldn’t download it just now. Check your connection and try again.')) } as MenuItem] : []),
      'sep' as const,
      { label: 'Delete…', icon: 'trash', danger: true, onClick: () => void remove(e) } as MenuItem,
    ] : []),
    ...(e.doc && e.doc.owner === uid && !(e.doc.folder && inLib.has(e.doc.folder))
      ? ['sep' as const, { label: 'Delete', icon: 'trash', danger: true, onClick: () => void ask(`Delete “${e.title}” to the recycle bin? It can be restored for 30 days.`).then((ok) => void (ok && removeSharedDoc(e.doc!.id))) }]
      : []),
  ];

  // An app that isn't turned on for this teacher.
  if (!appOn(app === 'reading' ? 'development' : app))
    return (
      <div className={embedded ? "af-embedded" : "shell af-shell"} style={{ ['--app' as string]: a.color }}>
        {!embedded && <TopBar {...(app === 'reading' ? { title: a.name, path: [{ label: 'My Files', to: '/my-files' }] } : {})}><MainNav on="" /></TopBar>}
        <Content className="af" aria-label={a.name}>
          <div className="af-empty">
            <strong>{a.name} isn’t turned on for you yet</strong>
            <span className="hint">It’s new, and only some teachers have it for now.</span>
          </div>
        </Content>
      </div>
    );
  return (
    <div className={embedded ? "af-embedded" : "shell af-shell"} style={{ ['--app' as string]: a.color }}>
      {!embedded && <TopBar {...(app === 'reading' ? { title: a.name, path: [{ label: 'My Files', to: '/my-files' }] } : {})}><MainNav on="" /></TopBar>}
      <Content className="af" aria-label={a.name}>
        <header className="af-head">
          <span className="af-title">
            {embedded ? <h2 className="page-title">Reading Journal</h2> : <h1 className="sr-only">{a.name}</h1>}
          </span>
          <span className="af-grow" />
          {news.map((n, i) => (
            <button key={n.label} type="button" className={'btn ' + (i < news.length - 1 ? 'ghost' : 'primary')} aria-haspopup={n.menu ? 'menu' : undefined} onClick={(e) => n.run(e.currentTarget)}>
              {/^New/.test(n.label) ? '+ ' : ''}{n.label}
            </button>
          ))}
        </header>
        {app === 'design' && <Suspense fallback={<div className="dz-row dz-row-wait" />}><StartRow busy={!!busy} onPick={(t) => void makeFrom(t)} /></Suspense>}
        <div className="af-bar">
          <span className="af-tabs" role="tablist" aria-label="Which files">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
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
        </div>
        {app === 'media' && !loading && (
          <span className="seg af-show" role="radiogroup" aria-label="Show">
            {SHOWS.map((k, i) => (
              <button key={k.k} type="button" role="radio" aria-checked={show === k.k} tabIndex={show === k.k ? 0 : -1} className={show === k.k ? 'on' : ''} onClick={() => choose(k.k)}
                onKeyDown={(e) => {
                  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                  if (!step) return;
                  e.preventDefault();
                  const to = (i + step + SHOWS.length) % SHOWS.length;
                  choose(SHOWS[to].k);
                  (e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus();
                }}>
                {k.label} <span className="af-show-n">{found.filter((e) => k.k === 'all' || e.media?.is === k.k).length}</span>
              </button>
            ))}
          </span>
        )}
        {busy && <span className="hint" role="status">{busy}</span>}
        {loading ? (
          <Loader label={`Opening ${a.name}`} />
        ) : shown.length ? (
          <ul className="af-list">
            {shown.map((e) => (
              <li key={e.id} className="af-row" onContextMenu={(ev) => openMenu(ev, menuFor(e))}>
                <FileLink to={e.to} className="af-open">
                  {e.lesson ? <KindTile kind={e.lesson} /> : <FileIcon kind={e.kind} size={30} label={false} />}
                  <span className="af-t">
                    <b>{e.title}</b>
                    <span>
                      {e.lesson ? LESSON_LABEL[e.lesson] : e.media ? (e.media.is === 'video' ? 'Video' : 'Recording') : KIND_LABEL[e.kind as DocKind]}
                      {e.media?.line ? ` · ${e.media.line}` : ''}
                      {e.who ? ` · From ${e.who}` : ''}
                      {e.where ? ` · In ${e.where}` : ''}
                    </span>
                  </span>
                  {e.media && <span className="af-len">{e.media.length >= 0.5 ? <><span className="sr-only">Length </span>{fmtTime(e.media.length)}</> : ''}</span>}
                  <span className="af-when">{when(e.at)}</span>
                </FileLink>
                <button type="button" className={'af-star' + (stars[e.star] ? ' on' : '')} aria-pressed={!!stars[e.star]} aria-label={stars[e.star] ? `Remove the star from ${e.title}` : `Star ${e.title}`} data-tip={stars[e.star] ? 'Starred' : 'Star'} onClick={() => void setStar(uid, e.star, !stars[e.star])}>
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={stars[e.star] ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  </svg>
                </button>
                {e.media && (
                  <button type="button" className="af-star af-more" aria-label={`More for ${e.title}`} data-tip="More" aria-haspopup="menu" onClick={(ev) => openMenuAt(ev.currentTarget, menuFor(e))}>
                    <UiIcon name="more" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="af-empty">
            <span className="af-empty-ico">
              <FileIcon kind={app === 'media' ? (show === 'video' ? 'video' : 'audio') : (a.kinds[0] as FileKind)} size={44} label={false} />
            </span>
            {app === 'media' ? <MediaEmpty tab={tab} show={show} searching={!!s} library={libName(org)} onNew={() => (show === 'all' ? setMaking('ask') : makeMedia(show === 'video' ? 'video' : 'recording'))} /> : <>
            <strong>{s ? 'Nothing matches' : tab === 'starred' ? 'Nothing starred yet' : tab === 'shared' ? 'Nothing shared with you yet' : tab === 'library' ? 'Nothing in the library yet' : `No ${FILTER[app].replace('Filter these ', '')} yet`}</strong>
            <span className="hint">{s ? 'Try other words.' : tab === 'starred' ? 'Star a file to find it here quickly.' : a.empty}</span>
            </>}
          </div>
        )}
      </Content>
      <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void makePdf(e.target.files[0]), (e.target.value = ''))} />
      {characters && <CharacterLibrary onClose={() => setCharacters(false)} />}
      {making === 'ask' && <NewMedia onPick={makeMedia} onClose={() => setMaking(null)} />}
      {making === 'together' && <Suspense fallback={null}><RecordTogether onClose={() => setMaking(null)} /></Suspense>}
    </div>
  );
}

// An empty tab of Media Editor says what will appear there and how to fill it.
function MediaEmpty({ tab, show, searching, library, onNew }: { tab: Tab; show: Show; searching: boolean; library: string; onNew: () => void }) {
  const what = show === 'audio' ? 'recordings' : show === 'video' ? 'videos' : 'recordings or videos';
  const one = show === 'audio' ? 'a recording' : show === 'video' ? 'a video' : 'a recording or a video';
  if (searching) return <><strong>Nothing matches</strong><span className="hint">Try other words. Titles, scripts and captions are all searched.</span></>;
  if (tab === 'starred') return <><strong>No starred {what} yet</strong><span className="hint">Choose the star beside {one} to find it here quickly.</span></>;
  const files = <Link className="btn" to="/my-files">Open My Files</Link>;
  if (tab === 'shared') return <><strong>No {what} shared with you yet</strong><span className="hint">When a colleague shares {one} with you, it appears here. They choose Share… on it in My Files and add your name.</span>{files}</>;
  if (tab === 'library') return <><strong>No {what} in {library} yet</strong><span className="hint">Sound and video files uploaded to its folders appear here. To share {one} from your own list, choose Share… on it in My Files.</span>{files}</>;
  return <><strong>No {what} yet</strong><span className="hint">Make one here, or add one to My Files. It can go in any of your lessons.</span><button type="button" className="btn" onClick={onNew}>{show === 'audio' ? 'Make a recording' : show === 'video' ? 'Make a video' : 'Make a recording or a video'}</button></>;
}
