import { makeThing, makingCopy, makingFile } from '../lib/useMaking';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import { MoveDialog } from '../components/MoveDialog';
import { dismissUndo, showUndo } from '../components/UndoToast';
import { useAppOn } from '../lib/admin';
import { leafOf, useArchive, useFolders } from '../lib/archive';
import { tell } from '../lib/ask';
import { copyBeside } from '../lib/copyFile';
import { movedWords } from '../lib/folderAccess';
import { fileLinkRows } from '../lib/shareLink';
import { moveBack, moveToFolder, newSharedDoc, removeSharedDoc, restoreSharedDoc, setDocPath, useMyDocs, type SharedDoc, type SharedFolder } from '../lib/sharedDocs';

// What the File menu of an open document or PDF does with the file itself: the same things as its menu in
// My Files. `first` goes at the top of File and `last` at its end; `windows` is drawn by the page.
export type FileRows = { first: DocumentMenuItem[]; last: DocumentMenuItem[] };

export function useFileRows({ d, me, teacher, owner, canRename, share, take, leaveTo }: {
  d: SharedDoc | null | undefined;
  me: { uid: string; name: string };
  /** A teacher's account: a learner has no files of their own to make. */
  teacher: boolean;
  owner: boolean;
  canRename: boolean;
  share: () => void;
  /** Makes a copy of a colleague's file, which asks first. */
  take?: () => void;
  /** Where the page goes once its file is in the recycle bin. */
  leaveTo: string;
}): { rows: FileRows | undefined; windows: ReactNode } {
  const go = useNavigate(), withDocs = useAppOn()('collab');
  const [moving, setMoving] = useState(false), [busy, setBusy] = useState(false);
  if (!d) return { rows: undefined, windows: null };
  const work = (job: () => Promise<void>, sorry: string) => {
    if (busy) return;
    setBusy(true);
    void job().catch((e) => { console.error(e); void tell(sorry); }).finally(() => setBusy(false));
  };
  const make = () => void makeThing(makingFile('doc'), async () => `/doc/${await newSharedDoc(me, 'doc', '', '', { toOpen: true })}`, go);
  const copy = () => (owner ? void makeThing({ ...makingCopy(d), failed: 'We couldn’t make the copy. The file itself is as it was. Check your connection and your space, then try again.' }, async () => `/doc/${await copyBeside(d, me)}`, go) : take?.());
  // Both show at once, as in My Files, and are taken back when they can't be kept.
  const bin = () => work(async () => {
    const gone = removeSharedDoc(d.id);
    go(leaveTo);
    showUndo(`Moved “${d.title}” to Recently deleted.`, () => gone.then(() => restoreSharedDoc(d)));
    await gone.catch((e) => { dismissUndo(); throw e; });
  }, `We couldn’t move “${d.title}” to Recently deleted. Check your connection and try again.`);
  const move = (to: string) => {
    setMoving(false);
    const from = d.path ?? '';
    if (to === from) return;
    work(async () => {
      const moved = setDocPath(d.id, to);
      showUndo(`Moved “${d.title}” to ${to ? `“${leafOf(to)}”` : 'My Files'}.`, () => moved.then(() => setDocPath(d.id, from)));
      await moved.catch((e) => { dismissUndo(); throw e; });
    }, `We couldn’t move “${d.title}”. It’s still where it was. Check your connection and try again.`);
  };
  const moveIn = (to: SharedFolder) => {
    setMoving(false);
    work(() => moveToFolder(d, to).then(() => showUndo(movedWords(d, null, to), () => moveBack(d))), `We couldn’t move “${d.title}”. It’s still where it was. Check your connection and try again.`);
  };
  // The name is changed where it shows: in the bar.
  const rename = () => window.setTimeout(() => document.querySelector<HTMLInputElement>('.dp-bar .file-name')?.focus(), 0);
  const first: DocumentMenuItem[] = [
    ...(teacher && withDocs && d.kind === 'doc' ? [{ label: 'New document', icon: 'pages', keys: ['blank', 'make a document'], disabled: busy, run: make }] : []),
    ...(owner || take ? [{ label: 'Make a copy', icon: 'copy', keys: ['duplicate', 'save as'], disabled: busy, run: copy }] : []),
    ...(owner ? [{ label: 'Share…', icon: 'person', keys: ['colleagues', 'link', 'send'], run: share }] : []),
    ...fileLinkRows(d).map((r) => ({ label: r.label, icon: r.icon, run: r.onClick })),
    'sep',
    ...(canRename ? [{ label: 'Rename', icon: 'rename', keys: ['title', 'name'], run: rename }] : []),
    // A file in the organisation library is moved there, not in My Files.
    ...(owner && !d.folder ? [{ label: 'Move to…', icon: 'folder', keys: ['folder'], disabled: busy, run: () => setMoving(true) }] : []),
  ];
  const last: DocumentMenuItem[] = owner ? [{ label: 'Move to Recently deleted', icon: 'trash', danger: true, keys: ['delete', 'remove'], disabled: busy, run: bin }] : [];
  return { rows: first.length > 1 || last.length ? { first, last } : undefined, windows: moving ? <MoveFile d={d} uid={me.uid} onClose={() => setMoving(false)} onMove={move} onShare={moveIn} /> : null };
}

// Move to a folder, with the teacher's folders read only once it is open.
function MoveFile({ d, uid, onClose, onMove, onShare }: { d: SharedDoc; uid: string; onClose: () => void; onMove: (to: string) => void; onShare: (to: SharedFolder) => void }) {
  const marks = useFolders(uid), { mine } = useMyDocs(uid), items = useArchive(uid);
  const folders = useMemo(() => {
    const all = new Set<string>();
    for (const f of [...marks, ...(mine ?? []).map((x) => x.path ?? ''), ...(items ?? []).map((x) => x.folder ?? '')]) f.split('/').forEach((_, i, parts) => all.add(parts.slice(0, i + 1).join('/')));
    // The folders of classes follow the classes.
    return [...all].filter((f) => f && f !== 'Classes' && !f.startsWith('Classes/')).sort((a, b) => a.localeCompare(b));
  }, [marks, mine, items]);
  return <MoveDialog uid={uid} folders={folders} names={[d.title]} count={1} from={d.path ?? ''} kinds={[d.kind]} onClose={onClose} onMove={onMove} onShare={onShare} />;
}
