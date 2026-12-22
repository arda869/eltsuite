import { CharacterLibrary } from '../design/Characters';
import { startDesigner, isImageFile } from '../design/DesignerFile';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import type { Tpl } from '../design/templates';
const StartRow = lazy(() => import('../design/StartRow').then((m) => ({ default: m.StartRow })));
import { useAuth } from '../lib/auth';
import { FileLink, useOpenFile } from '../lib/openFile';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Loader } from '../components/Loader';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { ask, tell } from '../lib/ask';
import { libName, useAppOn, useDrive, useMyOrg } from '../lib/admin';
import { KIND_LABEL, newSharedDoc, removeSharedDoc, useMyDocs, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { useArchive, type ArchiveItem } from '../lib/archive';
import { useStars, setStar } from '../lib/stars';
import { lessonStar } from '../lib/starKey';
import { MediaDialog } from '../media/MediaDialog';
import { MAX_PDF, openPdf, pageSizes, saveFilePdf } from '../pdf/pdfData';
import { useLibrary, type LibDoc } from './ArchiveLibrary';
import { useClassLessons, type ClassLesson } from '../lib/classFiles';
import { KIND_LABEL as LESSON_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { KindTile, kindChoices } from '../components/LessonModeSwitch';
import type { LessonMode } from '../lib/lessonMode';

// Lessons, Collab, Reading Journal, PDF and Recordings as apps of their own, the way Docs and Slides are
// apps in Google's suite as well as being in Drive: each lists the teacher's own files of that
// kind (with those that live in a class), the ones shared with them, the ones in their organisation's library, and the starred ones.

export type AppKey = 'lessons' | 'collab' | 'reading' | 'pdf' | 'recordings' | 'design';
type Tab = 'mine' | 'shared' | 'library' | 'starred';
type Entry = { id: string; star: string; title: string; kind: FileKind; who: string; where?: string; at: number; to: string; doc?: SharedDoc; lesson?: KindKey };

const APP: Record<AppKey, { name: string; kinds: DocKind[]; color: string; empty: string }> = {
  lessons: { name: 'Lessons', kinds: ['lesson'], color: '#3f7a50', empty: 'Lessons you make in your classes or on their own will appear here. Choose New lesson to start one.' },
  collab: { name: 'Collab', kinds: ['doc'], color: '#2f6f9f', empty: 'Documents you write together, live, with colleagues or learners.' },
  reading: { name: 'Reading Journal', kinds: ['pd'], color: '#6b5a8a', empty: 'The books and articles you read, with your notes and citations.' },
  design: { name: 'Design', kinds: ['design'], color: '#6d5bd0', empty: 'Posters, cards, labelled pictures and games you design will appear here. Make a design or start from a template above.' },
  pdf: { name: 'PDF', kinds: ['pdf'], color: '#a6463a', empty: 'PDFs to write on, on your own or with others.' },
  recordings: { name: 'Recordings', kinds: [], color: '#a8473a', empty: 'Recordings you make or upload, with scripts, to use in any lesson.' },
};
// The box on the page only narrows the list; the one in the bar looks everywhere.
const FILTER: Record<AppKey, string> = { lessons: 'Filter these lessons', collab: 'Filter these documents', reading: 'Filter these journals', design: 'Filter these designs', pdf: 'Filter these PDFs', recordings: 'Filter these recordings' };
const ms = (d: SharedDoc) => d.updatedAt?.toMillis?.() ?? 0;
const when = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '');

export function AppFiles({ app, embedded = false }: { app: AppKey; embedded?: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const a = APP[app];
  const Content = embedded ? 'section' : 'main';
  const appOn = useAppOn();
  const { mine, withMe } = useMyDocs(uid || undefined);
  const archive = useArchive(app === 'recordings' ? uid : null);
  // Documents and slides written inside a class's lessons live with the class, not in your files.
  const { lib } = useLibrary(app === 'collab' ? uid : undefined);
  // Lessons made in a class live with the class too.
  const { list: inClass, withMe: classWithMe } = useClassLessons(app === 'lessons' ? uid : undefined);
  const org = useMyOrg();
  const drives = useDrive(org);
  const stars = useStars(uid);
  const [tab, setTab] = useState<Tab>('mine');
  const [q, setQ] = useState('');
  const [recording, setRecording] = useState(false);
  const [characters, setCharacters] = useState(false);
  const [busy, setBusy] = useState('');
  const open = useOpenFile();
  const pdfIn = useRef<HTMLInputElement>(null);
  const inLib = useMemo(() => new Set((drives ?? []).map((f) => f.id)), [drives]);

  const lists = useMemo(() => {
    const ofDoc = (d: SharedDoc): Entry => ({ id: d.id, star: d.id, title: d.title, kind: d.kind as FileKind, who: d.owner === uid ? '' : d.ownerName, at: ms(d), to: `/doc/${d.id}`, doc: d, ...(d.kind === 'lesson' ? { lesson: kindOfItem({ type: d.ltype, mode: d.mode }) } : {}) });
    const ofLesson = (l: ClassLesson): Entry => ({ id: lessonStar(l.classId, l.itemId), star: lessonStar(l.classId, l.itemId), title: l.title, kind: 'lesson', who: l.owner ?? '', where: l.topic ? `${l.className}, ${l.topic}` : l.className, at: l.at, to: `/class/${l.classId}/lesson/${l.itemId}`, lesson: kindOfItem(l) });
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
    return { mine: by(own), shared: by(shared), library: by(library), starred };
  }, [mine, withMe, archive, lib, inClass, classWithMe, stars, inLib, a, app, uid]);

  const loading = app === 'recordings' ? archive === null : mine === null || withMe === null || (app === 'collab' && tab === 'mine' && lib === null && !lists.mine.length) || (app === 'lessons' && tab === 'mine' && inClass === null && !lists.mine.length);
  const s = q.trim().toLowerCase();
  const shown = lists[tab].filter((e) => !s || `${e.title} ${e.who} ${e.where ?? ''} ${e.lesson ? LESSON_LABEL[e.lesson] : ''}`.toLowerCase().includes(s));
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
              { label: 'New recording', run: () => setRecording(true) },
            ];

  const menuFor = (e: Entry): MenuItem[] => [
    { label: 'Open', icon: 'open', onClick: () => open(e.to) },
    { label: stars[e.star] ? 'Remove the star' : 'Star', icon: 'star', onClick: () => void setStar(uid, e.star, !stars[e.star]) },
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
                      {e.lesson ? LESSON_LABEL[e.lesson] : e.kind === 'audio' ? 'Recording' : KIND_LABEL[e.kind as DocKind]}
                      {e.who ? ` · From ${e.who}` : ''}
                      {e.where ? ` · In ${e.where}` : ''}
                    </span>
                  </span>
                  <span className="af-when">{when(e.at)}</span>
                </FileLink>
                <button type="button" className={'af-star' + (stars[e.star] ? ' on' : '')} aria-pressed={!!stars[e.star]} aria-label={stars[e.star] ? `Remove the star from ${e.title}` : `Star ${e.title}`} data-tip={stars[e.star] ? 'Starred' : 'Star'} onClick={() => void setStar(uid, e.star, !stars[e.star])}>
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={stars[e.star] ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="af-empty">
            <span className="af-empty-ico">
              <FileIcon kind={app === 'recordings' ? 'audio' : (a.kinds[0] as FileKind)} size={44} label={false} />
            </span>
            <strong>{s ? 'Nothing matches' : tab === 'starred' ? 'Nothing starred yet' : tab === 'shared' ? 'Nothing shared with you yet' : tab === 'library' ? 'Nothing in the library yet' : `No ${FILTER[app].replace('Filter these ', '')} yet`}</strong>
            <span className="hint">{s ? 'Try other words.' : tab === 'starred' ? 'Star a file to find it here quickly.' : tab === 'library' && app === 'recordings' ? 'Recordings aren’t kept in the library yet.' : a.empty}</span>
          </div>
        )}
      </Content>
      <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void makePdf(e.target.files[0]), (e.target.value = ''))} />
      {characters && <CharacterLibrary onClose={() => setCharacters(false)} />}
      {recording && uid && <MediaDialog classId={'user:' + uid} tab="record" noArchive onClose={() => setRecording(false)} onPick={() => setRecording(false)} />}
    </div>
  );
}
