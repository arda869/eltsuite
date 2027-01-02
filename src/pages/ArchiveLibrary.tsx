import { pressed } from '../lib/shortcuts';
import { siteOrigin } from '../lib/site';
import { hasTabs, usePhone } from '../lib/useMedia';
import { copyLink } from '../lib/shareLink';
import { makingFile, useMakeFile } from '../lib/useMaking';
import { rowsWillMove } from '../lib/rowMotion';
import { inWords } from '../../functions/emoji/teaching.js';
import { Avatar } from '../components/avatars';
import { MoreButton } from '../components/MoreButton';
import { askFolderName } from '../lib/newFolder';
import './shared-place.css';
import { worldOf } from '../minigames/worlds';
import { DestinationPicker } from '../components/WorkWindows';
import { Window } from '../components/Window';
import { FileName } from '../components/FileName';
import { useOpenFile, type Click } from '../lib/openFile';
import { openDocPicture } from '../lib/pictures';
import { copyText } from '../lib/copyText';
import { NSelect } from '../components/Select';
import { ask, askText, tell } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { useAuth } from '../lib/auth';
import { lostNames, madeByOther, movedMembers, movedWords, whoWillSee } from '../lib/folderAccess';
import { uploadToFolder } from '../lib/uploadToFolder';
import { nameFailed } from '../lib/fileNames';
import { canAddTo, KIND_LABEL, renameDoc, rolesFor, moveBack, moveToFolder, newDocInFolder, setFolderRole, newFolder, removeFolder, restoreFolder, removeSharedDoc, restoreSharedDoc, renameFolder, sendFolderInChat, shareFolder, unshareFolder, useFolderDocs, useFolders, useMyDocs, type DocKind, type SharedDoc, type SharedFolder } from '../lib/sharedDocs';
import { SharePeople } from '../components/SharePeople';
import { exportLesson } from '../lib/textformat';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { newFileRows } from '../lib/newFileMenu';
import { useAppOn } from '../lib/admin';
import { FileIcon, FolderIcon, kindColour, type FileKind } from '../components/FileIcon';
import { FolderTile, TileGrid, type GridItem } from '../components/FileTile';
import { usePicks } from '../lib/filePicks';
import { firstIn } from '../lib/flash';
import { FilePreview } from './FilesHome';
import { pageOfFile, pageOfLesson } from '../components/LessonPage';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { canEdit } from '../lib/coteach';
import { useLibrary, type LibDoc, type LibTask } from '../lib/library';
import { theme } from '../lib/themes';
import type { ClassDoc } from '../lib/classes';
import { hasCollab } from '../lib/copy';
import { GROUP_ONE, groupOf } from '../lib/itemKind';
import { lessonModeOf, MODE_LABEL, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { Loader } from '../components/Loader';
import { UiIcon } from '../components/UiIcon';
import { CopyDialog } from '../components/CopyDialog';
import type { CollabAttrs } from '../collab/CollabTask';
import { ShareDialog, type ShareWhat } from '../components/ShareDialog';
import { colleagueLink, dropLink, forgetShare, makeColleagueLink, removeColleague, useColleagues, useMyLinks, useMyShares, useSharedWithMe, type Share } from '../lib/sharing';
import { later } from '../components/later';
const DocShareDialog = later(() => import('./DocPage').then((m) => m.ShareDialog));
const CollabTask = later(() => import('../collab/CollabTask').then((m) => m.CollabTask), true);

// The archive's Tasks and Documents: every task and every shared document or deck in all
// your classes, in one place, to find, open and copy.

// A task as a text file (the same convention lessons import from).
type TaskLike = { title: string; instructions: string; content?: unknown };
export const taskMd = (t: TaskLike) => exportLesson(t.title, [{ title: t.title, instructions: t.instructions, content: (t.content ?? { type: 'doc', content: [] }) as never }], false);
export function downloadTask(t: TaskLike) {
  const text = taskMd(t);
  const url = URL.createObjectURL(new Blob([inWords(text)], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${t.title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Task'}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const SCOPE: Record<string, string> = { class: 'Whole class', group: 'Each group', solo: 'Each learner' };
const when = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '');

function ClassFilter({ classes, value, onChange }: { classes: ClassDoc[]; value: string; onChange: (v: string) => void }) {
  return (
    <NSelect className="ma-sort" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Class">
      <option value="">All classes</option>
      {classes.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </NSelect>
  );
}

export function ArchiveTasks({ uid }: { uid: string }) {
  const { lib } = useLibrary(uid);
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const [copy, setCopy] = useState<LibTask | null>(null);
  const [sharing, setSharing] = useState<ShareWhat | null>(null);
  const [msg, setMsg] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (lib?.tasks ?? []).filter((t) => (!cls || t.classId === cls) && (!s || `${t.title} ${t.instructions} ${t.itemTitle} ${t.kinds.join(' ')}`.toLowerCase().includes(s)));
  }, [lib, q, cls]);
  if (!lib) return <Loader label="Gathering the tasks in your classes" />;
  const color = (id: string) => theme(lib.classes.find((c) => c.id === id)?.themeColor).accent;
  const editable = (id: string) => {
    const c = lib.classes.find((x) => x.id === id);
    return !!c && canEdit(c, uid);
  };
  return (
    <>
      <div className="ma-bar-row">
        <input aria-label="Filter these tasks" className="ma-search" type="search" value={q} placeholder="Filter these tasks" onChange={(e) => setQ(e.target.value)} />
        <ClassFilter classes={lib.classes} value={cls} onChange={setCls} />
        <span className="hint">
          {shown.length} {shown.length === 1 ? 'task' : 'tasks'}
        </span>
      </div>
      {msg && <span className="al-msg">{msg}</span>}
      {shown.length === 0 ? (
        <div className="ma-empty">
          <UiIcon name="task" size={28} />
          <strong>{lib.tasks.length ? 'Nothing matches' : 'No tasks yet'}</strong>
          <span className="hint">{lib.tasks.length ? 'Try another search or class.' : 'Write a task in any lesson to find it here.'}</span>
        </div>
      ) : (
        <div className="al-list">
          {shown.slice(0, 300).map((t) => (
            <div
              key={t.classId + t.id}
              className="al-row"
              data-hold=""
              style={{ ['--cc' as string]: color(t.classId) }}
              onContextMenu={(e) =>
                openMenu(e, [
                  { label: 'Open', icon: 'fullscreen', onClick: () => (window.location.href = `/class/${t.classId}/lesson/${t.itemId}?task=${t.id}`) },
                  ...(editable(t.classId) ? [{ label: 'Copy to…', icon: 'copyall', onClick: () => setCopy(t) }] : []),
                  { label: 'Share…', icon: 'person', onClick: () => setSharing({ kind: 'task', title: t.title, about: t.instructions, src: { classId: t.classId, itemId: t.itemId, taskId: t.id } }) },
                  { label: 'Download as a text file', icon: 'import', hint: '.md', onClick: () => downloadTask(t) },
                ])
              }
            >
              <FileIcon kind="task" size={30} />
              <span className="al-main">
                <Link to={`/class/${t.classId}/lesson/${t.itemId}?task=${t.id}`} className="al-title">
                  {t.title}
                </Link>
                {t.instructions && <span className="al-sub">{t.instructions}</span>}
                <span className="al-meta">
                  <span className="al-cls">
                    <i />
                    {t.className}
                  </span>
                  <span>
                    {GROUP_ONE[groupOf({ type: t.itemType })]} · {t.itemTitle}
                  </span>
                  {t.kinds.slice(0, 4).map((k) => (
                    <span key={k} className="ld-tag">
                      {k}
                    </span>
                  ))}
                </span>
              </span>
              <span className="al-when hint">{when(t.updated)}</span>
              <span className="al-acts">
                <Link className="btn small-btn" to={`/class/${t.classId}/lesson/${t.itemId}?task=${t.id}`}>
                  Open
                </Link>
                {editable(t.classId) && (
                  <button type="button" className="btn small-btn" onClick={() => setCopy(t)}>
                    Copy to…
                  </button>
                )}
                <button type="button" className="btn small-btn" onClick={() => setSharing({ kind: 'task', title: t.title, about: t.instructions, src: { classId: t.classId, itemId: t.itemId, taskId: t.id } })}>
                  Share…
                </button>
                <button type="button" className="btn small-btn icon-only" onClick={() => downloadTask(t)} aria-label="Download as a text file" data-tip="Download as a text file (.md)">
                  <UiIcon name="import" size={14} />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      {sharing && <ShareDialog what={sharing} onClose={() => setSharing(null)} />}
      {copy && <CopyDialog kind="task" fromClass={copy.classId} itemId={copy.itemId} taskId={copy.id} title={copy.title} onClose={() => setCopy(null)} onDone={setMsg} />}
    </>
  );
}

// Documents, slides, flashcards and reading in the teacher's own files, and shared folders.
function DocGrid({ docs, uid, from, f, folders, heading }: { docs: SharedDoc[]; uid: string; from: string; /** The shared folder they are in. */ f: SharedFolder; /** Every folder this person may put files in. */ folders: SharedFolder[]; heading?: ReactNode }) {
  const open = useOpenFile(from), phone = usePhone();
  const [moving, setMoving] = useState<SharedDoc | null>(null);
  const maker = (d: SharedDoc) => madeByOther(d);
  // What the move changed for the people in the folder, with Undo.
  const move = (d: SharedDoc, to: SharedFolder | null) => (rowsWillMove('[data-sel]'), void moveToFolder(d, to).then(() => showUndo(movedWords(d, f, to), () => moveBack(d)), () => tell(`We couldn’t move “${d.title}”. It’s still where it was. Check your connection and try again.`)));
  // A colleague's file goes back to them, and only they can put it in a folder again: asked first, because there is no Undo.
  const giveBack = async (d: SharedDoc) => {
    const who = d.ownerName || 'the colleague who made it';
    if (!(await ask(`Take “${d.title}” out of “${f.name}”? It goes back to ${who}, and the people in this folder can’t open it any more. Only ${who} can put it back.`, { ok: 'Take it out' }))) return;
    rowsWillMove('[data-sel]');
    await moveToFolder(d, null).catch(() => tell(`We couldn’t move “${d.title}”. It’s still where it was. Check your connection and try again.`));
  };
  const rename = (d: SharedDoc) => void askText('New name', d.title, { ok: 'Rename' }).then((v) => typeof v === 'string' && v.trim() && v.trim() !== d.title && void renameDoc(d.id, v).catch((e) => void tell(nameFailed(e))));
  const menuFor = (d: SharedDoc): MenuItem[] => {
    const mine = d.owner === uid, canName = mine || d.members?.[uid]?.role === 'edit';
    return [
      { label: 'Open', icon: 'fullscreen', onClick: () => { if (!openDocPicture(d, docs)) open(`/doc/${d.id}`); } },
      ...(!phone && hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(`/doc/${d.id}`, '_blank', 'noopener') }] : []),
      { label: 'Copy the link', icon: 'link', onClick: () => void copyLink(`${siteOrigin()}/doc/${d.id}`) },
      'sep',
      ...(canName ? [{ label: 'Rename', icon: 'rename', onClick: () => rename(d) } as MenuItem] : []),
      ...(mine && folders.some((x) => x.id !== f.id) ? [{ label: 'Move to…', icon: 'folder', onClick: () => setMoving(d) } as MenuItem] : []),
      ...(mine ? [{ label: 'Move out of the folder', icon: 'moveOut', onClick: () => move(d, null) } as MenuItem] : f.owner === uid ? [{ label: 'Take out of the folder…', icon: 'moveOut', onClick: () => void giveBack(d) } as MenuItem] : []),
      ...(mine ? ['sep' as MenuItem, { label: 'Delete', icon: 'trash', danger: true, onClick: () => (rowsWillMove('[data-sel]'), void removeSharedDoc(d.id).then(() => showUndo(`Deleted “${d.title}”.`, () => restoreSharedDoc(d)), () => tell('We couldn’t delete the document. Check your connection and try again.'))) } as MenuItem] : []),
    ];
  };
  // Who made it. In a shared folder everyone in it can open it, so that is not said again beside each file.
  const whose = (d: SharedDoc) => { const by = maker(d); return by?.uid === uid || (!by && d.owner === uid) ? 'You made it' : `Made by ${by ? by.name || 'a colleague' : d.ownerName || 'a colleague'}`; };
  return (
    <>
    <TileGrid from={from} heading={heading} items={docs.map((d) => ({
      id: 'd:' + d.id, name: d.title, to: `/doc/${d.id}`, menu: () => tidy(menuFor(d)),
      icon: <FileIcon kind={d.kind as FileKind} size={20} sub={d.kind === 'lesson' ? modeOfItem(d) ?? undefined : undefined} />,
      preview: <FilePreview p={{ kind: d.kind as FileKind, title: d.title, colour: kindColour(d.kind as FileKind), img: worldOf(d), word: firstIn(d), page: pageOfFile(d) }} />,
      note: [KIND_LABEL[d.kind], whose(d), Object.values(d.classes ?? {}).map((c) => c.name).join(', ')].filter(Boolean).join(' · '),
      open: (e) => { if (!openDocPicture(d, docs, e)) open(`/doc/${d.id}`, e); },
    }))} />
    {moving && <MoveToShared d={moving} uid={uid} folders={folders.filter((x) => x.id !== f.id)} onClose={() => setMoving(null)} onMove={(to) => move(moving, to)} />}
    </>
  );
}
// Into another shared folder.
function MoveToShared({ d, uid, folders, onClose, onMove }: { d: SharedDoc; uid: string; folders: SharedFolder[]; onClose: () => void; onMove: (f: SharedFolder) => void }) {
  const [to, setTo] = useState(folders[0]?.id ?? ''), f = folders.find((x) => x.id === to);
  const move = () => {
    onClose();
    if (f) onMove(f);
  };
  return (
    <Window title="Move to a shared folder" label="Move" onClose={onClose} size="md" steady className="wn-dest"
      head={<span className="wn-chip ma-move-chip">{d.title}</span>} note={f && <span aria-live="polite">{whoWillSee(f, [d.kind], uid)}</span>}
      actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!to} onClick={move}>Move here</button></>}>
      <DestinationPicker label="Shared folders" items={folders.map((x) => ({ id: x.id, label: x.name, detail: x.owner === uid ? 'Your shared folder' : `${x.ownerName}’s shared folder`, icon: 'groups' }))} selected={to} onSelect={setTo} />
    </Window>
  );
}
// No line at the end of a menu, or two together.
const tidy = (items: MenuItem[]) => items.filter((it, i, a) => it !== 'sep' || (i > 0 && i < a.length - 1 && a[i + 1] !== 'sep'));

/** Files cut in My Files, waiting to be pasted. */
type Cut = { n: number; paste: (f: SharedFolder) => void; cancel: () => void };
function FolderView({ f, uid, cut, onBack, folders }: { f: SharedFolder; uid: string; cut?: Cut; onBack: () => void; folders: SharedFolder[] }) {
  const { user } = useAuth();
  const docs = useFolderDocs(f, uid);
  const [sharing, setSharing] = useState(false);
  const own = f.owner === uid;
  const canAdd = own || f.members?.[uid]?.role === 'edit';
  const others = Object.keys(f.members ?? {}).length;
  const makeFile = useMakeFile(f.name), appOn = useAppOn(), openFile = useOpenFile(f.name);
  const add = (k: DocKind, mode?: LessonMode) => void makeFile({ ...makingFile(k, mode), where: `“${f.name}”` }, () => newDocInFolder(f, me, k, { mode, toOpen: true }));
  const people = Object.entries(f.members ?? {});
  const paste = useRef<(() => void) | undefined>(undefined);
  paste.current = cut && canAdd ? () => cut.paste(f) : undefined;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !paste.current || !pressed(e, 'paste') || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true], .wn-back')) return;
      e.preventDefault();
      paste.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const me = { uid, name: user?.displayName || 'Teacher' }, picker = useRef<HTMLInputElement>(null);
  const drop = async () => {
    const inside = docs ?? [], theirs = inside.filter((d) => d.owner !== uid), n = theirs.length;
    if (n && !(await ask(`Delete the folder “${f.name}”? No files are deleted. ${n === 1 ? 'One file here belongs to a colleague. It goes back to them, and only they can share it again.' : `${n} files here belong to colleagues. They go back to them, and only they can share them again.`}`, { ok: 'Delete folder' }))) return;
    const lost = inside.some((d) => lostNames(movedMembers(d, null), d.members).length);
    const words = `Deleted the folder “${f.name}”. ${n ? 'Its files are back with the people they belong to.' : 'Its files are still in My Files.'}${lost ? ' People in the folder can’t open them now, except files shared with them by name.' : ''}`;
    await Promise.all(inside.map((d) => moveToFolder(d, null))).then(() => removeFolder(f)).then(() => (onBack(), showUndo(words, () => restoreFolder(f, inside))), () => tell('We couldn’t delete the folder. Check your connection and try again.'));
  };
  return (
    <section className="fd">
      <div className="ma-head">
        <div className="ma-head-text fd-title">
          <button type="button" className="fd-up" onClick={onBack}>Shared</button>
          {own ? <h1 className="page-title"><FileName className="fd-rename" label="Folder name" value={f.name} onSave={(name) => renameFolder(f, name)} /></h1> : <h1 className="page-title">{f.name}</h1>}
        </div>
        <span className="fd-acts">
          <span className="fd-people">
            {people.slice(0, 4).map(([k, m]) => <Avatar key={k} k={k} name={m.name} size={30} />)}
            <span>{own ? (others ? `Shared with ${others} ${others === 1 ? 'person' : 'people'}` : 'Not shared with anyone yet') : `${f.ownerName}’s folder`}</span>
          </span>
          {own && <button type="button" className="btn" onClick={() => setSharing(true)}>Share</button>}
          {canAdd && <button type="button" className="btn primary" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, newFileRows(add, { on: appOn, upload: () => picker.current?.click() }))}>+ New</button>}
          {canAdd && <input ref={picker} type="file" multiple hidden aria-label={`Upload files to ${f.name}`} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void uploadToFolder(l, f, me, (id) => openFile(`/doc/${id}`)); }} />}
          {own && <MoreButton label="Folder actions" items={() => [{ label: 'Rename', icon: 'rename', onClick: () => window.setTimeout(() => document.querySelector<HTMLInputElement>('.fd-rename')?.focus()) }, 'sep', { label: 'Delete', icon: 'trash', danger: true, onClick: () => void drop() }]} />}
        </span>
      </div>
      {cut && <div className="ma-selbar fd-cut" role="status"><span>{cut.n} {cut.n === 1 ? 'item is' : 'items are'} ready to move.{canAdd ? '' : ' You can’t add files to this folder.'}</span><button type="button" className="btn small-btn" disabled={!canAdd} onClick={() => cut.paste(f)}>Paste items here</button><button type="button" className="btn small-btn" onClick={cut.cancel}>Cancel cut</button></div>}
      <div className="ma-files fd-panel">
      {docs && docs.length > 0 ? <DocGrid docs={docs} uid={uid} from="Shared" f={f} folders={folders} /> : docs && (
        <div className="ma-empty fd-empty"><FolderIcon size={56} open /><strong>Nothing in here yet</strong><span className="hint">{canAdd ? 'Make something or upload files with + New, or choose Move to… on a file in My Files. Everyone in the folder can open what you add.' : `What ${f.ownerName.split(' ')[0]} adds appears here.`}</span></div>
      )}
      </div>
      {sharing && (
        <SharePeople
          roles={rolesFor('folder')}
          says={{ edit: 'They can open everything in this folder, and add to it.', comment: 'They can open everything in this folder and add comments. They can’t change it.', view: 'They can open everything in this folder. They can’t change it.' }}
          itemName={f.name}
          ownerId={f.owner}
          ownerName={f.ownerName}
          members={f.members ?? {}}
          onShare={(people, role) => shareFolder(f, people, role, docs ?? [])}
          onTell={(people, note, me) => sendFolderInChat(f, me, people, docs ?? [], note)}
          email={{
            icon: 'folder', open: null, teachersOnly: true, copies: [],
            // Someone already in the folder keeps what they can do in it.
            link: async (people) => { const fresh = people.filter((p) => !f.members?.[p.key]); if (fresh.length) await shareFolder(f, fresh, 'view', docs ?? []); return { type: 'folder', id: f.id }; },
          }}
          onRole={(k, role) => void setFolderRole(f, k, role, docs ?? []).then((left) => { if (left.length) void tell(`${f.members[k].name}’s role in the folder is changed, but not in these files, which were added before folder roles covered files. To change the role in a file, open the file and choose Share.`, { list: left }); }, () => tell('We couldn’t change the role. Check your connection and try again.'))}
          onRemove={(k) => void unshareFolder(f, k, docs ?? []).then((still) => { if (still.length) void tell(`${f.members[k].name} is no longer in the folder but can still open these files. They made them, or you shared them by name. To stop sharing a file, open it and choose Share.`, { list: still }); }, () => tell('We couldn’t change who is in the folder. Check your connection and try again.'))}
          onClose={() => setSharing(false)}
        />
      )}
    </section>
  );
}

type ClassLesson = { classId: string; itemId: string; title: string; className: string; type?: string; mode?: unknown };
const sharedOn = (t?: number) => (t ? when(t) : '');

// Shared: what colleagues share with you, and what you share, in My Files’ own tiles. Folders first.
export function SharedPlace({ uid, cut, lessons, onOpenLesson }: { uid: string; cut?: Cut; lessons: ClassLesson[]; onOpenLesson: (l: ClassLesson, e?: Click) => void }) {
  const { user } = useAuth();
  const { mine: myDocs, withMe: theirDocs } = useMyDocs(uid);
  const folders = useFolders(uid);
  const inShares = useSharedWithMe(uid), outShares = useMyShares(uid);
  const colleagues = useColleagues(uid);
  const [qs, setQs] = useSearchParams();
  const byMe = qs.get('by') === 'me';
  const openId = qs.get('folder') ?? '';
  const go = useOpenFile('Shared'), phone = usePhone();
  const [managing, setManaging] = useState<Share | null>(null);
  const [sharing, setSharing] = useState<SharedDoc | null>(null);
  // The organisation's folders live in the Organisation library app, not here.
  const real = (l?: SharedFolder[] | null) => (l ?? []).filter((f) => !(f as { org?: string }).org);
  const open = [...real(folders.mine), ...real(folders.withMe)].find((f) => f.id === openId);
  const setOpen = (id: string) => setQs((q) => (id ? q.set('folder', id) : q.delete('folder'), q), { replace: true });
  const setBy = (me: boolean) => setQs((q) => (me ? q.set('by', 'me') : q.delete('by'), q), { replace: true });
  const shown = real(byMe ? folders.mine : folders.withMe);
  const picks = usePicks(shown.map((f) => f.id), (k) => setOpen(k), !open);
  if (open) return <FolderView f={open} uid={uid} cut={cut} onBack={() => setOpen('')} folders={[...(folders.mine ?? []), ...(folders.withMe ?? [])].filter((x) => canAddTo(x, uid))} />;

  const docs = (byMe ? (myDocs ?? []).filter((d) => Object.keys(d.members ?? {}).length) : (theirDocs ?? []).filter((d) => d.owner !== uid)).filter((d) => !d.folder);
  const shares = (byMe ? outShares : inShares) ?? [];
  const nameOf = (id: string) => colleagues?.find((c) => c.id === id)?.name.split(' ')[0] ?? 'a colleague';
  const waiting = byMe ? outShares === null || myDocs === null : inShares === null || theirDocs === null;
  const withWhom = (names: string[]) => (names.length > 2 ? `With ${names[0]} and ${names.length - 1} more` : names.length ? `With ${names.join(' and ')}` : 'Not shared with anyone');
  const wordsFor = (x: Parameters<typeof modeOfItem>[0]) => { const m = modeOfItem(x); return m ? MODE_LABEL[m] : undefined; };
  const items: (GridItem & { at: number })[] = [
    ...(byMe ? [] : lessons).map((l) => ({
      id: `l:${l.classId}/${l.itemId}`, at: Date.now(), name: l.title, to: `/class/${l.classId}/lesson/${l.itemId}`, icon: <FileIcon kind="lesson" size={20} sub={modeOfItem(l) ?? l.type} />,
      preview: <FilePreview p={{ kind: 'lesson', title: l.title, colour: kindColour('lesson'), page: pageOfLesson(l) }} />, note: `In ${l.className}, with you as a teacher`, what: wordsFor(l), open: (e?: Click) => onOpenLesson(l, e),
    })),
    ...docs.map((d) => ({
      id: 'd:' + d.id, at: d.updatedAt?.toMillis?.() ?? 0, name: d.title, to: `/doc/${d.id}`,
      icon: <FileIcon kind={d.kind as FileKind} size={20} sub={d.kind === 'lesson' ? modeOfItem(d) ?? undefined : undefined} />,
      preview: <FilePreview p={{ kind: d.kind as FileKind, title: d.title, colour: kindColour(d.kind as FileKind), img: worldOf(d), word: firstIn(d), page: pageOfFile(d) }} />,
      lead: byMe ? undefined : <Avatar k={d.owner} name={d.ownerName} size={22} />,
      what: d.kind === 'lesson' ? wordsFor(d) : KIND_LABEL[d.kind],
      note: byMe ? withWhom(Object.values(d.members ?? {}).map((m) => m.name.split(' ')[0])) : d.ownerName,
      open: (e?: Click) => { if (!openDocPicture(d, docs, e)) go(`/doc/${d.id}`, e); },
      menu: (): MenuItem[] => [
        { label: 'Open', icon: 'fullscreen', onClick: () => { if (!openDocPicture(d, docs)) go(`/doc/${d.id}`); } },
        ...(!phone && hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(`/doc/${d.id}`, '_blank', 'noopener') }] : []),
        { label: 'Copy the link', icon: 'link', onClick: () => void copyLink(`${siteOrigin()}/doc/${d.id}`) },
        ...(byMe ? [{ label: 'Who can open it…', icon: 'person', swipe: 'Share', onClick: () => setSharing(d) } as MenuItem] : []),
      ],
    })),
    ...shares.map((x) => {
      const kind = (x.kind ?? 'lesson') as FileKind, taught = kind === 'lesson' ? (x.item ? modeOfItem(x.item) : lessonModeOf({ mode: x.lessonMode })) : null;
      return {
        id: 's:' + x.id, at: x.updated ?? x.at ?? 0, name: x.title ?? 'No name', to: `/s/${x.id}`, icon: <FileIcon kind={kind} size={20} sub={taught ?? (x.item?.type as string | undefined)} />,
        preview: <FilePreview p={{ kind, title: x.title ?? '', colour: kindColour(kind) }} />,
        lead: byMe ? undefined : <Avatar k={(x as Share).owner} name={x.ownerName} size={22} />,
        what: taught ? MODE_LABEL[taught] : undefined,
        note: byMe ? ((x as Share).mode === 'link' ? 'Anyone with the link' : withWhom(((x as Share).people ?? []).map(nameOf))) : [x.ownerName, sharedOn(x.updated ?? x.at)].filter(Boolean).join(' · '),
        open: (e?: Click) => go(`/s/${x.id}`, e),
        menu: (): MenuItem[] => [
          { label: 'Open', icon: 'fullscreen', onClick: () => go(`/s/${x.id}`) },
          ...(!phone && hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(`/s/${x.id}`, '_blank', 'noopener') }] : []),
          ...(!byMe ? [{ label: 'Make a copy', icon: 'copyall', onClick: () => go(`/s/${x.id}?copy`) } as MenuItem] : []),
          ...(byMe ? [{ label: 'Who can open it…', icon: 'person', swipe: 'Share', onClick: () => setManaging(x as Share) } as MenuItem] : (x as Share).people?.includes(uid) ? [] : [{ label: 'Remove from this list', icon: 'close', onClick: () => void forgetShare(uid, x.id) } as MenuItem]),
        ],
      };
    }),
  ].sort((a, b) => b.at - a.at);
  const addFolder = async () => {
    const name = await askFolderName((n) => real(folders.mine).some((f) => f.name.toLocaleLowerCase() === n.toLocaleLowerCase()));
    if (name) setOpen(await newFolder({ uid, name: user?.displayName || 'Teacher' }, name));
  };
  return (
    <section className="fd">
      <div className="ma-head">
        <div className="ma-head-text"><h1 className="page-title">Shared</h1></div>
        <button type="button" className="btn" onClick={() => void addFolder()}><UiIcon name="folder" size={16} /> New shared folder</button>
      </div>
      <span className="seg fd-by" role="tablist" aria-label="Whose files">
        <button type="button" role="tab" aria-selected={!byMe} className={byMe ? '' : 'on'} onClick={() => setBy(false)}>With me</button>
        <button type="button" role="tab" aria-selected={byMe} className={byMe ? 'on' : ''} onClick={() => setBy(true)}>By me</button>
      </span>
      <div className="ma-files fd-panel">
        {waiting ? <Loader label="Opening what’s shared" /> : !items.length && !shown.length ? (
          <div className="ma-empty fd-empty">
            <strong>{byMe ? 'You haven’t shared anything yet' : 'Nothing shared with you yet'}</strong>
            <span className="hint">{byMe ? 'Open a file and press Share, or make a shared folder for a team.' : 'When a colleague shares something with you, it’ll be here.'}</span>
          </div>
        ) : (<>
          {shown.length > 0 && <section className="ma-group" aria-label="Folders"><h2 className="fh-kick">Folders</h2><div className={'ftile-folders' + (phone ? ' is-rows' : '')}>{shown.map((f) => <FolderTile key={f.id} id={f.id} name={f.name} picks={picks} note={byMe ? (Object.keys(f.members ?? {}).length ? withWhom(Object.values(f.members ?? {}).map((m) => m.name.split(' ')[0])) : 'Only you') : `From ${f.ownerName}`} menu={() => [{ label: 'Open', icon: 'fullscreen', onClick: () => setOpen(f.id) }]} />)}</div></section>}
          {items.length > 0 && <section className="ma-group" aria-label="Files"><TileGrid from="Shared" heading={<h2 className="fh-kick">Files</h2>} items={items} /></section>}
        </>)}
      </div>
      {sharing && <DocShareDialog d={sharing} onClose={() => setSharing(null)} />}
      {managing && <ShareDialog what={{ kind: managing.kind, title: managing.title, src: managing.src, item: managing.item, archive: managing.archive }} onClose={() => setManaging(null)} />}
    </section>
  );
}

export function ArchiveDocs({ uid }: { uid: string }) {
  const { lib } = useLibrary(uid);
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const [kind, setKind] = useState<'' | 'doc' | 'slides'>('');
  const [open, setOpen] = useState<LibDoc | null>(null);
  const [sharing, setSharing] = useState<LibDoc | null>(null);
  const [mates, setMates] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!open) return;
    getDocs(collection(db, 'classes', open.classId, 'learners'))
      .then((s) => setMates(s.docs.map((d) => ({ id: d.id, name: String(d.data().displayName ?? '') }))))
      .catch(() => setMates([]));
  }, [open]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (lib?.docs ?? []).filter((d) => (!cls || d.classId === cls) && (!kind || d.kind === kind) && (!s || `${d.title} ${d.className} ${d.uses.map((u) => u.itemTitle).join(' ')}`.toLowerCase().includes(s)));
  }, [lib, q, cls, kind]);
  if (!lib) return <Loader label="Gathering your shared documents" />;
  const color = (id: string) => theme(lib.classes.find((c) => c.id === id)?.themeColor).accent;
  const c = open && lib.classes.find((x) => x.id === open.classId);
  return (
    <>

      <div className="ma-bar-row">
        <input aria-label="Filter these documents" className="ma-search" type="search" value={q} placeholder="Filter these documents" onChange={(e) => setQ(e.target.value)} />
        {lib.docs.some((d) => d.kind === 'slides') && <span className="seg small-seg" role="radiogroup" aria-label="Kind">
          {(
            [
              ['', 'All'],
              ['doc', 'Collab documents'],
              ['slides', 'Slides'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </span>}
        <ClassFilter classes={lib.classes} value={cls} onChange={setCls} />
      </div>
      {shown.length === 0 ? (
        <div className="ma-empty">
          <UiIcon name="discuss" size={28} />
          <strong>{lib.docs.length ? 'Nothing matches' : 'No shared documents yet'}</strong>
          <span className="hint">{lib.docs.length ? 'Try another search or class.' : 'Add a document to a task to find it here.'}</span>
        </div>
      ) : (
        <TileGrid items={shown.map((d) => ({
          id: d.classId + d.key, name: d.title, open: () => setOpen(d),
          icon: <FileIcon kind={d.kind} size={20} />, preview: <FilePreview p={{ kind: d.kind, title: d.title, colour: color(d.classId) }} />,
          note: [d.className, SCOPE[d.scope], d.uses.length ? `In ${d.uses[0].itemTitle}${d.uses.length > 1 ? ` and ${d.uses.length - 1} more` : ''}` : 'Not in a task'].filter(Boolean).join(' · '),
        }))} />
      )}
      {sharing && <ShareDialog what={{ kind: 'doc', title: sharing.title, src: { classId: sharing.classId, docKey: sharing.key, docKind: sharing.kind } }} onClose={() => setSharing(null)} />}
      {open && c && (
        <Window steady title={open.title} label={open.title} kicker={`${c.name} · ${SCOPE[open.scope]}`} size="xl" className="al-open" onClose={() => setOpen(null)} contained box={{ style: { ['--accent' as string]: theme(c.themeColor).accent, ['--accent-text' as string]: theme(c.themeColor).text } }}
          actions={<>
            <button type="button" className="btn" onClick={() => (setSharing(open), setOpen(null))}>Share…</button>
            {open.uses[0] && <Link className="btn" to={`/class/${open.uses[0].classId}/lesson/${open.uses[0].itemId}?task=${open.uses[0].id}`}>Go to the task</Link>}
          </>}
        >
      <CollabTask
              a={{ id: open.key, title: open.title, start: null, modes: ['edit', 'suggest', 'comment'], download: true, groupSet: '', ...(open.attrs ?? {}), docKey: open.key, kind: open.kind, scope: (open.scope as CollabAttrs['scope']) || 'class', display: 'inline' }}
              classId={open.classId}
              teacher
              classmates={mates}
            />
    </Window>
      )}
    </>
  );
}

export const hasDocs = hasCollab;

export function ArchiveColleagues({ uid, me, inviteOnly }: { uid: string; me: { name: string; email: string }; inviteOnly?: boolean }) {
  const colleagues = useColleagues(uid);
  const links = useMyLinks(uid);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const fresh = links[0];
  const copy = (t: string) => copyText(colleagueLink(t, me.name)).then(() => (setCopied(t), window.setTimeout(() => setCopied(''), 1800)));
  const make = async () => {
    setBusy(true);
    try {
      const t = await makeColleagueLink({ uid, ...me });
      copy(t);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cl">
      <section className="cl-invite">
        <span className="cl-invite-t">
          <b>Invite a colleague</b>
          <span className="hint">Send them a link. When they open it and accept, you become colleagues and can share with each other. Nobody can find you by searching.</span>
        </span>
        {fresh ? (
          <span className="sh-link">
            <input readOnly value={colleagueLink(fresh.id, me.name)} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn small-btn" onClick={() => copy(fresh.id)}>
              {copied === fresh.id ? 'Copied' : 'Copy link'}
            </button>
            <button type="button" className="btn small-btn" onClick={() => dropLink(fresh.id)} data-tip="Turn off this link">
              End link
            </button>
          </span>
        ) : (
          <button type="button" className="btn primary" disabled={busy} onClick={make}>
            {busy ? 'Making a link…' : 'Make an invitation link'}
          </button>
        )}
        {fresh && (
          <button type="button" className="btn link" disabled={busy} onClick={make}>
            Make another link
          </button>
        )}
      </section>
      {!inviteOnly && (<>
      <span className="eyebrow">Your colleagues {colleagues?.length ? `· ${colleagues.length}` : ''}</span>
      {colleagues === null ? (
        <Loader label="Opening" />
      ) : colleagues.length === 0 ? (
        <span className="hint">No colleagues yet.</span>
      ) : (
        <div className="cl-list">
          {colleagues.map((c) => (
            <div key={c.id} className="cl-row">
              <span className="sh-av">{c.name.trim().slice(0, 1).toUpperCase()}</span>
              <span className="sh-pt">
                <b>{c.name}</b>
                <span className="hint">
                  {c.title || 'Colleague'}{c.org ? ` · ${c.orgName ?? ''}` : c.at ? ` · since ${when(c.at)}` : ''}
                </span>
              </span>
{!c.org && (              <button type="button" className="btn link small" onClick={() => void ask(`Stop being colleagues with ${c.name}? You can both still open what you’ve shared, until you stop sharing it.`).then((ok) => { if (ok) removeColleague(uid, c.id); })}>
                Remove
              </button>)}
            </div>
          ))}
        </div>
      )}
      </>)}
      {links.length > 1 && (
        <span className="hint">
          {links.length} invitation links are open.{' '}
          <button type="button" className="btn link small" onClick={() => links.slice(1).forEach((l) => dropLink(l.id))}>
            Turn off the older links
          </button>
        </span>
      )}
    </div>
  );
}
