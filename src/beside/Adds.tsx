import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { tell } from '../lib/ask';
import { modeOfItem } from '../lib/lessonMode';
import { placeOf } from '../lib/openFile';
import { COPY_FIRST, ownCopies } from '../lib/schoolFiles';
import { makeThing, makingCopy } from '../lib/useMaking';
import type { ArchiveItem } from '../lib/archive';
import { useAuth } from '../lib/auth';
import type { SharedDoc } from '../lib/sharedDocs';
import { AddToLesson } from '../tools/AddToLesson';
import type { Into } from '../tools/model';
import { DOC_WAY, docWrites, giveDoc, giveMedia } from './give';
import { fileWords, giveFiles } from './files';
import { DocHow, ScriptHow } from './ways';

// The window brings the lesson editor's parts with it, so it comes when it is asked for.
const CopyToClass = lazy(() => import('../lessons/LessonFile').then((m) => ({ default: m.CopyToClass })));

// “Add to a class” where a document, a recording or a video is made: the one window every app has (tools/AddToLesson.tsx).

/** Whichever window a file has: from My Files, where every kind is. */
export function AddFile({ d, school, media, onClose }: { d?: SharedDoc; /** The library's name, for a file in it. */ school?: string; media?: ArchiveItem; onClose: () => void }) {
  return d && school ? <AddSchoolFile d={d} school={school} onClose={onClose} /> : media ? <AddMedia media={media} onClose={onClose} /> : d!.kind === 'doc' ? <AddDoc d={d!} onClose={onClose} /> : <AddToLesson d={d!} onClose={onClose} />;
}
export function AddDoc({ d, into, onClose }: { d: SharedDoc; into?: Into; onClose: () => void }) {
  const [way, setWay] = useState(DOC_WAY);
  return <AddToLesson d={{ ...d, title: d.title || 'Document' }} into={into} onClose={onClose} stand={{ only: true, own: !docWrites(way.role) || way.scope === 'class', dated: docWrites(way.role), more: <DocHow way={way} set={setWay} docKey={d.docKey} />, give: (at) => giveDoc(d, way, at) }} />;
}
/** A file in the organisation's library, straight to a class. What the class copies anyway goes as it is. A lesson has its own
 *  window. A document, a PDF and a file go through a copy of the teacher's own in My Files (lib/schoolFiles.ts). */
export function AddSchoolFile({ d, school, onClose }: { d: SharedDoc; school: string; onClose: () => void }) {
  const { user } = useAuth(), me = { uid: user!.uid, name: user!.displayName || 'Teacher' }, [own] = useState(() => ownCopies(me)), [way, setWay] = useState(DOC_WAY);
  const note = d.owner === me.uid ? undefined : COPY_FIRST(d.title, school);
  if (d.kind === 'lesson') return <Suspense fallback={null}><CopyToClass docId={d.id} title={d.title} type={d.ltype} mode={modeOfItem(d) ?? undefined} onClose={onClose} /></Suspense>;
  if (d.kind === 'pdf') return <OpenPdfToAdd d={d} own={own} onClose={onClose} />;
  if (d.kind === 'doc') return <AddToLesson d={d} onClose={onClose} stand={{ only: true, own: !docWrites(way.role) || way.scope === 'class', dated: docWrites(way.role), viaMine: !!note, note, more: <DocHow way={way} set={setWay} docKey={note ? undefined : d.docKey} />, give: (at) => own(d, (mine) => giveDoc(mine, way, at)) }} />;
  if (d.kind === 'file') return <AddToLesson d={d} onClose={onClose} stand={{ only: true, own: true, viaMine: !!note, note, give: (at) => own(d, (mine) => giveFiles({ id: 'd-' + mine.id }, d.title, at)).catch((e) => { throw Object.assign(e as Error, { said: fileWords(e) }); }) }} />;
  return <AddToLesson d={d} onClose={onClose} />;
}
/** Only the open PDF can make the learners' copy, so the teacher's copy opens with its own “Add to a class”. */
function OpenPdfToAdd({ d, own, onClose }: { d: SharedDoc; own: ReturnType<typeof ownCopies>; onClose: () => void }) {
  const navigate = useNavigate(), here = placeOf(useLocation()), begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    void makeThing({ ...makingCopy(d), failed: () => void tell('We couldn’t make the copy. The PDF itself is as it was. Check your connection and your space, then try again.') }, async () => `/doc/${await own(d, async (mine) => mine.id)}?add=1`, (at) => navigate(at, { state: { from: here } })).finally(onClose);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
export function AddMedia({ media, onClose }: { media: ArchiveItem; onClose: () => void }) {
  const { user } = useAuth(), [script, setScript] = useState(true);
  return <AddToLesson media={media} onClose={onClose} stand={{ note: `Learners open the ${media.kind === 'video' ? 'video' : 'recording'} from the class. There’s nothing to hand in.`, more: media.script?.length ? <ScriptHow on={script} set={setScript} /> : undefined, give: (at) => giveMedia(media, user!.uid, script, at) }} />;
}
