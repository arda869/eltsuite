import { makingFile, useMakeFile } from '../lib/useMaking';
import { worldOf } from '../minigames/worlds';
import { useOpenFile, type Click } from '../lib/openFile';
import { openDocPicture } from '../lib/pictures';
import { useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { UiIcon } from '../components/UiIcon';
import { usePhone } from '../components/phone';
import { BarButton, FileTile, PickHow, SelectionBar } from '../components/FileTile';
import { usePicks } from '../lib/filePicks';
import { firstIn } from '../lib/flash';
import { FilePreview, ago } from './FilesHome';
import { pageOfFile } from '../components/LessonPage';
import { FileIcon, kindColour, type FileKind } from '../components/FileIcon';
import { Loader } from '../components/Loader';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { ask, askText, tell } from '../lib/ask';
import { currentOrg, libName, useAppOn, type DriveFolder } from '../lib/admin';
import { KIND_LABEL, newDocInFolder, removeSharedDoc, renameDoc, useFolderDocs, type DocKind, type SharedDoc, type SharedFolder } from '../lib/sharedDocs';
import { AddSchoolFile } from '../beside/Adds';
import { uploadToFolder } from '../lib/uploadToFolder';
import { modeOfItem, type LessonMode } from '../lib/lessonMode';
import { kindLabel, NEW_SELF_PRACTICE } from '../lib/itemKind';
import { libraryCopyRows, newFileRows, schoolToClass } from '../lib/newFileMenu';
import { copyFile } from '../lib/copyFile';
import { copying } from '../lib/fileJobs';
import { nameFailed } from '../lib/fileNames';

// The organisation library: the organisation's own lessons and materials, kept by its admins and
// the teachers they let edit. Teachers copy a lesson into one of their classes in one step.

export function LibraryPage() {
  const [qs] = useSearchParams();
  return <Navigate to={'/my-files?library=' + encodeURIComponent(qs.get('f') || '')} replace />;
}


const roleOfFolder = (f: DriveFolder, uid: string) => (f.owner === uid ? 'edit' : ((f as DriveFolder & { members?: Record<string, { role: string }> }).members?.[uid]?.role ?? 'none'));

export function FolderPane({ f, uid, me }: { f: DriveFolder; uid: string; me: { uid: string; name: string } }) {
  const sf = f as unknown as SharedFolder;
  const docs = useFolderDocs(sf, uid);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'' | 'lesson' | 'other'>('');
  const [toClass, setToClass] = useState<SharedDoc | null>(null);
  const canAdd = roleOfFolder(f, uid) === 'edit';
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (docs ?? [])
      .filter((d) => (!kind || (kind === 'lesson' ? d.kind === 'lesson' : d.kind !== 'lesson')) && (!s || d.title.toLowerCase().includes(s)))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  }, [docs, q, kind]);
  const makeFile = useMakeFile(f.name), appOn = useAppOn(), withClasses = appOn('classes'), picker = useRef<HTMLInputElement>(null);
  const make = (k: DocKind, mode?: LessonMode, extra: { ltype?: SharedDoc['ltype']; title?: string } = {}) => void makeFile({ ...makingFile(k, mode ?? extra.ltype), where: `“${f.name}”` }, () => newDocInFolder(sf, me, k, { mode, ...extra, toOpen: true }));
  const open = useOpenFile(f.name);
  const openDoc = (d: SharedDoc, e?: Click) => { if (!openDocPicture(d, shown, e)) open(`/doc/${d.id}`, e); };
  const [note, setNote] = useState('');
  const toMine = async (list: SharedDoc[]) => {
    const what = list.length === 1 ? list[0].title : `${list.length} files`;
    setNote('');
    let all = true;
    for (const d of list) all = !!(await copying(d.title, () => copyFile(d, me, null), () => {})) && all;
    // One that wasn't copied is in the panel, with Try again.
    if (all) setNote(`${what} ${list.length === 1 ? 'is' : 'are'} in My Files now.`);
  };
  const menuFor = (d: SharedDoc): MenuItem[] => [
    { label: 'Open', icon: 'fullscreen', onClick: () => openDoc(d) },
    ...libraryCopyRows(d, () => void toMine([d]), withClasses ? () => setToClass(d) : undefined),
    ...(canAdd ? [{ label: 'Rename', icon: 'rename', onClick: () => void askText('New name', d.title, { ok: 'Rename' }).then((v) => typeof v === 'string' && v.trim() && void renameDoc(d.id, v).catch((e) => void tell(nameFailed(e)))) } as MenuItem] : []),
    ...(d.owner === uid ? [{ label: 'Delete', icon: 'trash', danger: true, onClick: () => void ask(`Move “${d.title}” to Recently deleted? You can restore it for 30 days.`, { ok: 'Delete' }).then((ok) => ok && void removeSharedDoc(d.id)) } as MenuItem] : []),
  ];
  const phone = usePhone();
  const picks = usePicks(shown.map((d) => d.id), (k, e) => { const d = shown.find((x) => x.id === k); if (d) openDoc(d, e); });
  const picked = shown.filter((d) => picks.sel.has(d.id)), chosen = picked.length === 1 ? picked[0] : null;
  return (
    <>
      <div className="ma-head">
        <div className="ma-head-text">
          <nav className="ma-crumbs" aria-label="Where you are">
            <button type="button" className="">
              {libName(currentOrg())}
            </button>
            <span className="ma-crumb">
              <span className="ma-crumb-sep" aria-hidden="true">›</span>
              <button type="button" className="here">
                {f.name}
              </button>
            </span>
          </nav>
          <h1 className="page-title">{f.name}</h1>
        </div>
        {canAdd && (
          <span className="ma-add">
            <button type="button" className="btn primary" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, newFileRows(make, { on: appOn, upload: () => picker.current?.click(), selfPractice: () => make('lesson', undefined, { ltype: NEW_SELF_PRACTICE, title: 'Untitled self-practice' }) }))}>
              + New
            </button>
            <input ref={picker} type="file" multiple hidden aria-label={`Upload files to ${f.name}`} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void uploadToFolder(l, sf, me, (id) => open(`/doc/${id}`)); }} />
          </span>
        )}
      </div>
      <div className="ma-toolwrap">
        <SelectionBar picks={picks}>
          {chosen && <BarButton icon="fullscreen" label="Open" onClick={() => openDoc(chosen)} />}
          {chosen && withClasses && schoolToClass(chosen) && <BarButton icon="classes" label="Add to a class" onClick={() => setToClass(chosen)} />}
          <BarButton icon="copyall" label="Copy to My Files" onClick={() => void toMine(picked)} />
          {chosen && <BarButton icon="more" label="More" menu onClick={(e) => openMenuAt(e.currentTarget, menuFor(chosen))} />}
        </SelectionBar>
        <div className={'ma-bar-row ma-tools' + (picks.sel.size && !phone ? ' under' : '')} aria-hidden={picks.sel.size && !phone ? true : undefined}>
          <span className="ma-search-wrap">
            <UiIcon name="search" size={15} />
            <input aria-label="Filter these files" className="ma-search" type="search" value={q} placeholder="Filter these files" onChange={(e) => setQ(e.target.value)} />
          </span>
          <span className="seg small-seg" role="radiogroup" aria-label="Show">
            {([['', 'Everything'], ['lesson', 'Lessons'], ['other', 'Other files']] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
                {l}
              </button>
            ))}
          </span>
        </div>
      </div>
      {note && (
        <span className="hint lb-note" role="status">
          {note}
        </span>
      )}
      <PickHow />
      <div className="ma-files">
        {docs === null ? (
          <Loader label="" />
        ) : shown.length ? (
          <div className="ftile-grid">
            {shown.map((d) => (
              <FileTile key={d.id} id={d.id} name={d.title} picks={picks} menu={() => menuFor(d)}
                icon={<FileIcon kind={d.kind as FileKind} sub={d.kind === 'lesson' ? modeOfItem(d) ?? d.ltype : undefined} size={20} />}
                preview={<FilePreview p={{ kind: d.kind as FileKind, title: d.title, colour: kindColour(d.kind as FileKind), img: worldOf(d), word: firstIn(d), page: pageOfFile(d) }} />}
                note={[d.kind === 'lesson' ? kindLabel(d) : KIND_LABEL[d.kind], d.updatedAt?.toMillis ? ago(d.updatedAt.toMillis()) : ''].filter(Boolean).join(' · ')} />
            ))}
          </div>
        ) : (
          <div className="ma-empty">
            <span className="hint">{q || kind ? 'Nothing matches.' : canAdd ? 'Nothing here yet. Use + New to make a lesson or another file, or to upload files.' : 'Nothing here yet.'}</span>
          </div>
        )}
      </div>
      {toClass && <AddSchoolFile d={toClass} school={libName(currentOrg())} onClose={() => setToClass(null)} />}
    </>
  );
}
