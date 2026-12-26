import { worldOf } from '../minigames/worlds';
import { useOpenFile, type Click } from '../lib/openFile';
import { openDocPicture } from '../lib/pictures';
import { useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { UiIcon } from '../components/UiIcon';
import { BarButton, FileTile, PickHow, SelectionBar } from '../components/FileTile';
import { usePicks } from '../lib/filePicks';
import { FilePreview, ago } from './FilesHome';
import { FileIcon, kindColour, type FileKind } from '../components/FileIcon';
import { Loader } from '../components/Loader';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { ask, askText } from '../lib/ask';
import { currentOrg, libName, type DriveFolder } from '../lib/admin';
import { TOOL, TOOL_KINDS } from '../tools/model';
import { KIND_LABEL, newDocInFolder, removeSharedDoc, renameDoc, useFolderDocs, type DocKind, type SharedDoc, type SharedFolder } from '../lib/sharedDocs';
import { CopyToClass } from '../lessons/LessonFile';
import { MODE_ABOUT, MODE_ICON, MODE_LABEL, MODES, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { KIND_ICON, kindLabel, NEW_SELF_PRACTICE, SELF_PRACTICE } from '../lib/itemKind';
import { copyFile } from '../lib/copyFile';

// The organisation library: the organisation's own lessons and materials, kept by its admins and
// the teachers they let edit. Teachers copy a lesson into one of their classes in one step.

type LType = NonNullable<SharedDoc['ltype']>;
const NEW: { label: string; kind: DocKind; ltype?: LType; mode?: LessonMode; icon: string; hint: string }[] = [
  ...MODES.map((m) => ({ label: MODE_LABEL[m], kind: 'lesson' as DocKind, ltype: 'lesson' as LType, mode: m, icon: MODE_ICON[m], hint: MODE_ABOUT[m] })),
  { label: SELF_PRACTICE, kind: 'lesson', ltype: NEW_SELF_PRACTICE, icon: KIND_ICON.self, hint: 'Learners do it in their own time' },
  { label: 'Collab document', kind: 'doc', icon: 'discuss', hint: 'Written together, live' },
  { label: 'Flashcards', kind: 'flash', icon: 'pick', hint: 'A set of cards to study' },
  { label: 'Minigame', kind: 'minigame', icon: 'minigames', hint: 'A short game from words and clues' },
  ...TOOL_KINDS.map((k) => ({ label: KIND_LABEL[k], kind: k as DocKind, icon: TOOL[k].app, hint: { write: 'Learners write, you give feedback', map: 'A map or a plan', chart: 'A chart or a table', talk: 'Learners talk to an AI partner', say: 'Learners say words and record a sentence' }[k] })),
  { label: 'Reading Journal', kind: 'pd', icon: 'notebook', hint: 'Sources and notes for teachers' },
];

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
  const [copying, setCopying] = useState<SharedDoc | null>(null);
  const canAdd = roleOfFolder(f, uid) === 'edit';
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (docs ?? [])
      .filter((d) => (!kind || (kind === 'lesson' ? d.kind === 'lesson' : d.kind !== 'lesson')) && (!s || d.title.toLowerCase().includes(s)))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  }, [docs, q, kind]);
  const make = async (n: (typeof NEW)[number]) => {
    const id = await newDocInFolder(sf, me, n.kind, { ltype: n.ltype, mode: n.mode, title: n.ltype ? n.ltype === 'lesson' ? 'Untitled lesson' : 'Untitled self-practice' : undefined });
    open(`/doc/${id}`);
  };
  const open = useOpenFile(f.name);
  const openDoc = (d: SharedDoc, e?: Click) => { if (!openDocPicture(d, shown, e)) open(`/doc/${d.id}`, e); };
  const [note, setNote] = useState('');
  const toMine = async (list: SharedDoc[]) => {
    const what = list.length === 1 ? list[0].title : `${list.length} files`;
    setNote(`Copying ${what}…`);
    try {
      for (const d of list) await copyFile(d, me, null);
      setNote(`${what} ${list.length === 1 ? 'is' : 'are'} in My Files now.`);
    } catch (e) {
      console.error(e);
      setNote('We couldn’t make the copy. Check how much space you have left, then try again.');
    }
  };
  const menuFor = (d: SharedDoc): MenuItem[] => [
    { label: 'Open', icon: 'fullscreen', onClick: () => openDoc(d) },
    { label: 'Copy to My Files', icon: 'copyall', onClick: () => void toMine([d]) },
    ...(d.kind === 'lesson' ? [{ label: 'Copy to a class…', icon: 'copyall', onClick: () => setCopying(d) }] : []),
    ...(canAdd ? [{ label: 'Rename', icon: 'rename', onClick: () => void askText('New name', d.title, { ok: 'Rename' }).then((v) => typeof v === 'string' && v.trim() && void renameDoc(d.id, v).catch((e) => { void import('../lib/ask').then(({ tell }) => tell(e.message)); })) } as MenuItem] : []),
    ...(d.owner === uid ? [{ label: 'Delete', icon: 'trash', danger: true, onClick: () => void ask(`Delete “${d.title}” to the recycle bin? It can be restored for 30 days.`, { ok: 'Delete' }).then((ok) => ok && void removeSharedDoc(d.id)) } as MenuItem] : []),
  ];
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
            <button type="button" className="btn primary" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, NEW.flatMap((n, i): MenuItem[] => [...(i === MODES.length + 1 ? (['sep'] as MenuItem[]) : []), { label: n.label, hint: n.hint, icon: n.icon, onClick: () => void make(n) }]))}>
              + New
            </button>
          </span>
        )}
      </div>
      <div className="ma-toolwrap">
        <SelectionBar picks={picks}>
          {chosen && <BarButton icon="fullscreen" label="Open" onClick={() => openDoc(chosen)} />}
          {chosen?.kind === 'lesson' && <BarButton icon="copyall" label="Copy to a class" onClick={() => setCopying(chosen)} />}
          <BarButton icon="archive" label="Copy to My Files" onClick={() => void toMine(picked)} />
          {chosen && <BarButton icon="more" label="More" menu onClick={(e) => openMenuAt(e.currentTarget, menuFor(chosen))} />}
        </SelectionBar>
        <div className={'ma-bar-row ma-tools' + (picks.sel.size ? ' under' : '')} aria-hidden={picks.sel.size ? true : undefined}>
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
                preview={<FilePreview p={{ kind: d.kind as FileKind, title: d.title, colour: kindColour(d.kind as FileKind), img: worldOf(d) }} />}
                note={[d.kind === 'lesson' ? kindLabel(d) : KIND_LABEL[d.kind], d.updatedAt?.toMillis ? ago(d.updatedAt.toMillis()) : ''].filter(Boolean).join(' · ')} />
            ))}
          </div>
        ) : (
          <div className="ma-empty">
            <span className="hint">{q || kind ? 'Nothing matches.' : canAdd ? 'Nothing here yet. Use + New to add a lesson.' : 'Nothing here yet.'}</span>
          </div>
        )}
      </div>
      {copying && <CopyToClass docId={copying.id} title={copying.title} type={copying.ltype} mode={modeOfItem(copying) ?? undefined} onClose={() => setCopying(null)} />}
    </>
  );
}
