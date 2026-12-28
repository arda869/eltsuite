import { lazy, Suspense, useState } from 'react';
import { openMenuAt } from '../../components/ContextMenu';
import { downloadItem, type ArchiveItem } from '../../lib/archive';
import { download } from '../../lib/fileJobs';
import { tell } from '../../lib/ask';
import { binMedia } from '../binMedia';

// ••• of a recording on a phone, and Add to a lesson.
const ShareMedia = lazy(() => import('../../components/ShareDialog').then((m) => ({ default: (p: { item: ArchiveItem; onClose: () => void }) => <m.ShareDialog what={m.shareOfMedia(p.item)} onClose={p.onClose} /> })));
const AddToLesson = lazy(() => import('../../tools/AddToLesson').then((m) => ({ default: m.AddToLesson })));

export function useRecordingMenu(uid: string, item: ArchiveItem | null, gone: () => void) {
  const [show, setShow] = useState<'' | 'share' | 'add'>('');
  const open = (el: HTMLElement) => item && openMenuAt(el, [
    { label: 'Share…', icon: 'person', onClick: () => setShow('share') },
    { label: 'Download', icon: 'import', onClick: () => void download(item.name, () => downloadItem(item)) },
    'sep',
    { label: 'Delete', icon: 'trash', danger: true, onClick: () => void binMedia(uid, item, 'audio').then((went) => { if (went) gone(); }, () => void tell(`We couldn’t delete “${item.name}” just now. Check your connection and try again.`)) },
  ]);
  const windows = item && show && <Suspense fallback={null}>{show === 'share' ? <ShareMedia item={item} onClose={() => setShow('')} /> : <AddToLesson media={item} onClose={() => setShow('')} />}</Suspense>;
  return { open: open as (el: HTMLElement) => void, add: () => setShow('add'), windows };
}
