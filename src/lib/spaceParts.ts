import type { ArchiveItem } from './archive';
import type { SharedDoc } from './sharedDocs';

// What uses a teacher's space, sorted the same way under My Files' places and in Settings.

/** The space a picture, recording or video takes: its size in each class that has a copy. */
export const spaceOf = (i: Pick<ArchiveItem, 'size' | 'copies' | 'home' | 'thumb'>) => (i.size || 0) * (1 + Object.keys(i.copies ?? {}).filter((c) => c !== i.home?.classId).length) + (i.thumb?.length ?? 0);

/** `lessonBytes` is what the server measured for lessons (scripts/space.mjs). A file deleted for good no longer counts: the server clears it within minutes. */
export function spaceParts(allItems: ArchiveItem[], allDocs: SharedDoc[], lessonBytes = 0) {
  const items = allItems.filter((i) => !i.purgeRequestedAt), docs = allDocs.filter((d) => !d.purgeRequestedAt);
  const item = (f: (i: ArchiveItem) => boolean) => items.filter(f).reduce((n, i) => n + spaceOf(i), 0);
  const doc = (f: (d: SharedDoc) => boolean) => docs.filter(f).reduce((n, d) => n + (d.size ?? 0), 0);
  const media = (kind: ArchiveItem['kind']) => item((i) => i.kind === kind && !i.deletedAt);
  const files = (...kinds: SharedDoc['kind'][]) => doc((d) => kinds.includes(d.kind) && !d.deletedAt);
  const parts = {
    pictures: media('image'),
    recordings: media('audio'),
    videos: media('video'),
    lessons: lessonBytes + files('lesson'),
    documents: files('doc'),
    pdfs: files('pdf'),
    others: doc((d) => !['lesson', 'doc', 'pdf'].includes(d.kind) && !d.deletedAt),
    bin: item((i) => !!i.deletedAt) + doc((d) => !!d.deletedAt),
  };
  return { ...parts, total: Object.values(parts).reduce((n, b) => n + b, 0) };
}
