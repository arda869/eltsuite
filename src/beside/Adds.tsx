import { useState } from 'react';
import type { ArchiveItem } from '../lib/archive';
import { useAuth } from '../lib/auth';
import type { SharedDoc } from '../lib/sharedDocs';
import { AddToLesson } from '../tools/AddToLesson';
import type { Into } from '../tools/model';
import { DOC_WAY, docWrites, giveDoc, giveMedia } from './give';
import { DocHow, ScriptHow } from './ways';

// “Add to a class” where a document, a recording or a video is made: the one window every app has (tools/AddToLesson.tsx).

/** Whichever window a file has: from My Files, where every kind is. */
export function AddFile({ d, media, onClose }: { d?: SharedDoc; media?: ArchiveItem; onClose: () => void }) {
  return media ? <AddMedia media={media} onClose={onClose} /> : d!.kind === 'doc' ? <AddDoc d={d!} onClose={onClose} /> : <AddToLesson d={d!} onClose={onClose} />;
}
export function AddDoc({ d, into, onClose }: { d: SharedDoc; into?: Into; onClose: () => void }) {
  const [way, setWay] = useState(DOC_WAY);
  return <AddToLesson d={{ ...d, title: d.title || 'Document' }} into={into} onClose={onClose} stand={{ only: true, own: !docWrites(way.role) || way.scope === 'class', dated: docWrites(way.role), more: <DocHow way={way} set={setWay} />, give: (at) => giveDoc(d, way, at) }} />;
}
export function AddMedia({ media, onClose }: { media: ArchiveItem; onClose: () => void }) {
  const { user } = useAuth(), [script, setScript] = useState(true);
  return <AddToLesson media={media} onClose={onClose} stand={{ note: `Learners open the ${media.kind === 'video' ? 'video' : 'recording'} from the class. There’s nothing to hand in.`, more: media.script?.length ? <ScriptHow on={script} set={setScript} /> : undefined, give: (at) => giveMedia(media, user!.uid, script, at) }} />;
}
