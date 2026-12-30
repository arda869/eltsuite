import './caught.css';
import { useMemo } from 'react';
import type { JSONContent } from '@tiptap/react';
import { placeKey, soundsIn } from '../lib/recordingPart';
import { replayedMost } from '../lib/replayed';
import { fmtTime } from '../lib/sound';
import { tr } from '../lib/terms';
import { useSentences } from './caught';
import { useReplayed } from './replays';
import { PlayIcon } from './SlimRow';
import { playFrom } from './sounds';

/** The teacher, beside the answers: the sentences the class played again most. Totals without names, so it can be on a
 *  screen the class sees. */
export function ReplayedMost({ classId, taskId, content }: { classId: string; taskId: string; content: JSONContent | null }) {
  const list = useMemo(() => soundsIn(content), [content]);
  return <>{list.map((x) => <One key={placeKey(x.media, x.part)} classId={classId} taskId={taskId} at={x} many={list.length > 1} />)}</>;
}
function One({ classId, taskId, at, many }: { classId: string; taskId: string; at: ReturnType<typeof soundsIn>[number]; many: boolean }) {
  const { sentences, v } = useSentences(classId, at.media), d = useReplayed(classId, taskId, placeKey(at.media, at.part), v), { part } = at;
  const most = useMemo(() => (d ? replayedMost(part ? sentences.filter((s) => s.b > part.a + 0.05 && s.a < part.b - 0.05) : sentences, d.n ?? {}, d.all) : []), [d, sentences, part]);
  if (!d || !most.length) return null;
  const title = `Played again most${many ? ` in ${at.title || 'the recording'}` : ''}`;
  return (
    <div className="cau" role="group" aria-label={title}>
      <p className="cau-head">{title}</p>
      {most.map((p) => (
        <button key={p.a} type="button" className="cau-part cau-again" onClick={() => playFrom(at.media, Math.max(p.a, part?.a ?? 0), Math.min(p.b, part?.b ?? Infinity), taskId)} aria-label={`Play ${p.text ? `“${p.text}”` : `the part at ${fmtTime(p.a)}`}. ${p.n} of ${d.all} played ${p.text ? 'this sentence' : 'this part'} again.`}>
          <PlayIcon playing={false} size={14} /><span className="cau-said">{p.text || `${fmtTime(p.a)}–${fmtTime(p.b)}`}</span><span className="cau-many">{p.n} of {d.all}</span>
        </button>
      ))}
      <p className="cau-foot">{tr('How many learners played each sentence again. Nobody’s name is kept.')}</p>
    </div>
  );
}
