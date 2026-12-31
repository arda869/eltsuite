import { useState } from 'react';
import type { ArchiveItem } from '../lib/archive';
import { useAuth } from '../lib/auth';
import type { SharedDoc } from '../lib/sharedDocs';
import { AddToLesson } from '../tools/AddToLesson';
import type { Into } from '../tools/model';
import { DOC_WAY, docWrites, giveDoc, giveMedia, giveSurvey } from './give';
import { surveyOf } from '../surveys/making';
import { DocHow, ScriptHow } from './ways';

// “Add to a class” where a document, a recording or a video is made: the one window every app has (tools/AddToLesson.tsx).

/** Whichever window a file has: from My Files, where every kind is. */
export function AddFile({ d, media, onClose }: { d?: SharedDoc; media?: ArchiveItem; onClose: () => void }) {
  return media ? <AddMedia media={media} onClose={onClose} /> : d!.kind === 'doc' ? <AddDoc d={d!} onClose={onClose} /> : d!.kind === 'survey' ? <AddSurvey d={d!} onClose={onClose} /> : <AddToLesson d={d!} onClose={onClose} />;
}
export function AddDoc({ d, into, onClose }: { d: SharedDoc; into?: Into; onClose: () => void }) {
  const [way, setWay] = useState(DOC_WAY);
  return <AddToLesson d={{ ...d, title: d.title || 'Document' }} into={into} onClose={onClose} stand={{ only: true, dated: docWrites(way.role), more: <DocHow way={way} set={setWay} />, give: (at) => giveDoc(d, way, at) }} />;
}
export function AddSurvey({ d, into, onClose }: { d: SharedDoc; into?: Into; onClose: () => void }) {
  const note = `Learners open the survey from the class, and can answer as soon as you add it. ${surveyOf(d.survey).anonymous ? 'Their answers are anonymous, so the class needs five learners or more.' : 'You see each learner’s name with their answers.'}`;
  return <AddToLesson d={{ ...d, title: d.title || 'Survey' }} into={into} onClose={onClose} stand={{ note, give: (at) => giveSurvey(d.id, at) }} />;
}
export function AddMedia({ media, onClose }: { media: ArchiveItem; onClose: () => void }) {
  const { user } = useAuth(), [script, setScript] = useState(true);
  return <AddToLesson media={media} onClose={onClose} stand={{ note: `Learners open the ${media.kind === 'video' ? 'video' : 'recording'} from the class. There’s nothing to hand in.`, more: media.script?.length ? <ScriptHow on={script} set={setScript} /> : undefined, give: (at) => giveMedia(media, user!.uid, script, at) }} />;
}
