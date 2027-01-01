import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MenuItem } from '../components/ContextMenu';
import { dismissUndo, showUndo } from '../components/UndoToast';
import { askText, tell } from '../lib/ask';
import type { ClassDoc, Item } from '../lib/classes';
import { keepsClass } from '../lib/coteach';
import { copyBeside } from '../lib/copyFile';
import { copying, setJob } from '../lib/fileJobs';
import { nameFailed } from '../lib/fileNames';
import { useOpenFile } from '../lib/openFile';
import { siteOrigin } from '../lib/site';
import { asHow, lessonRows } from '../lib/lessonMenu';
import { storedModeOf } from '../lib/lessonMode';
import { useAppOn } from '../lib/admin';
import { fileLinkRows, linkRows } from '../lib/shareLink';
import { removeSharedDoc, renameDoc, restoreSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { sureOfSamples } from '../minigames/samples';
const ShareFile = lazy(() => import('./DocPage').then((m) => ({ default: m.ShareDialog })));
const CopyToClass = lazy(() => import('../lessons/LessonFile').then((m) => ({ default: m.CopyToClass })));
const ShareLesson = lazy(() => import('../components/ShareDialog').then((m) => ({ default: m.ShareDialog })));

// “Carry on with” on Home, on a phone: its rows have the same menu as in My Files and in the class, by the •••, by
// holding a finger and, for Share and Delete, by moving the row to the left (components/phone/RowSwipe).
export function useHomeRows(uid: string, name: string): { file: (d: SharedDoc) => MenuItem[]; lesson: (c: ClassDoc, i: Item) => MenuItem[]; windows: ReactNode } {
  const open = useOpenFile(), go = useNavigate();
  const withClasses = useAppOn()('classes'), [adding, setAdding] = useState<SharedDoc | null>(null);
  const [sharing, setSharing] = useState<SharedDoc | { c: ClassDoc; i: Item } | null>(null);
  const share = async (d: SharedDoc) => { if (d.kind !== 'minigame' || !d.mini?.sample || (await sureOfSamples(d.mini, 'Share it'))) setSharing(d); };
  const rename = async (d: SharedDoc) => {
    const to = (await askText('New name', d.title))?.trim();
    if (to && to !== d.title) await renameDoc(d.id, to).catch((e) => void tell(nameFailed(e)));
  };
  const remove = (d: SharedDoc) => {
    const gone = removeSharedDoc(d.id);
    showUndo(`Deleted “${d.title}”.`, () => gone.then(() => restoreSharedDoc(d)));
    gone.catch(() => { dismissUndo(); void tell(`We couldn’t delete “${d.title}”. Check your connection and try again.`); });
  };
  // A file in the organisation's library is looked after there.
  const copyIt = (d: SharedDoc) => void copying(d.title, () => copyBeside(d, { uid, name }), (id, job) => setJob(job, { open: () => open(`/doc/${id}`) }));
  const showIt = (d: SharedDoc) => go(`/my-files?show=files${d.path ? '&in=' + encodeURIComponent(d.path) : ''}`);
  const file = (d: SharedDoc): MenuItem[] => {
    const own = d.owner === uid && !d.folder;
    // A lesson's menu is the one it has everywhere (lib/lessonMenu.ts).
    if (d.kind === 'lesson') return lessonRows({
      open: () => open(`/doc/${d.id}`), share: own && { run: () => void share(d), swipe: 'Share' }, fileLink: asHow(fileLinkRows(d)[0]),
      rename: own && (() => void rename(d)), copy: () => copyIt(d), toClass: withClasses && (() => setAdding(d)), inFiles: own && (() => showIt(d)), remove: own && { run: () => remove(d), swipe: 'Delete' },
    });
    return [
      { label: 'Open', icon: 'fullscreen', onClick: () => open(`/doc/${d.id}`) },
      ...(own ? [{ label: 'Share…', icon: 'person', swipe: 'Share', onClick: () => void share(d) }] : []),
      ...fileLinkRows(d),
      ...(own ? [{ label: 'Rename', icon: 'rename', onClick: () => void rename(d) }] : []),
      ...(d.kind !== 'pd' && d.kind !== 'file' ? [{ label: 'Make a copy', icon: 'copyall', onClick: () => copyIt(d) }] : []),
      ...(own ? [
        { label: 'Show in My Files', icon: 'folder', onClick: () => showIt(d) },
        'sep' as const,
        { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => remove(d) },
      ] : []),
    ];
  };
  const lesson = (c: ClassDoc, i: Item): MenuItem[] => lessonRows({
    open: () => go(`/class/${c.id}/lesson/${i.id}`), toClassPage: () => go(`/class/${c.id}`), share: keepsClass(c, uid) && { run: () => setSharing({ c, i }), swipe: 'Share' },
    fileLink: asHow(linkRows(`${siteOrigin()}/class/${c.id}/lesson/${i.id}`)[0]),
  });
  const close = () => setSharing(null);
  return { file, lesson, windows: adding ? <Suspense fallback={null}><CopyToClass docId={adding.id} title={adding.title} type={adding.ltype} mode={storedModeOf(adding)} onClose={() => setAdding(null)} /></Suspense> : !sharing ? null : <Suspense fallback={null}>{'i' in sharing
    ? <ShareLesson what={{ kind: 'lesson', title: sharing.i.title, src: { classId: sharing.c.id, itemId: sharing.i.id }, item: Object.fromEntries(Object.entries(sharing.i).filter(([k, v]) => v !== undefined && !['id', 'createdAt', 'updatedAt', 'teachingAt'].includes(k))) }} onClose={close} />
    : <ShareFile d={sharing} onClose={close} />}</Suspense> };
}
