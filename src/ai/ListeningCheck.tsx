import { useWeekOn } from './week';
import { useEffect } from 'react';
import { AiButton } from '../components/AiMark';
import { MediaPlayer } from '../media/Player';
import type { Way } from '../lib/listeningWays';

// A Fast and messy listening made with a task or a lesson: the teacher hears it before it goes in, and can make it
// again. No two are the same, and nobody can tell from the words how one will sound.
export type Listening = { id: string; title: string; status: string; mediaId?: string; way?: Way; plain?: boolean; round?: number; againFailed?: { way: Way; error: string; /** Its credit is kept for the next try. */ paid?: boolean } };
export const toHear = (a: Listening) => a.status === 'ready' && a.way === 'messy' && !!a.mediaId;
export const hearKey = (a: Listening) => `${a.id}:${a.round ?? 0}`;
export const allHeard = (media: Listening[], heard: string[]) => media.every((a) => !toHear(a) || heard.includes(hearKey(a)));

export function ListeningCheck({ asset, classId, heard, onHeard, onAgain, disabled }: { asset: Listening; classId: string; heard: boolean; onHeard: (key: string) => void; onAgain: (way: Way) => void; disabled?: boolean }) {
  const weekOn = useWeekOn();
  const cost = (way: Way) => (asset.againFailed?.paid && asset.againFailed.way === way ? undefined : 1);
  return (
    <div className="listening-check" role="group" aria-label={`Listen to ${asset.title}`}>
      <MediaPlayer classId={classId} mediaId={asset.mediaId!} title={asset.title} scriptMode="none" teacher below={(e) => <Heard playing={e.playing} on={() => onHeard(hearKey(asset))} />} />
      {asset.plain && <p role="status">We couldn’t put the voices over each other, so people take turns and there is no room sound.</p>}
      {asset.againFailed && <p className="error" role="alert">{asset.againFailed.error} This one is still here.{asset.againFailed.paid && (weekOn ? ' It didn’t use any of this week’s AI.' : ' If you try again, it won’t use another credit.')}</p>}
      <p>{heard ? 'If a voice is hard to understand, make the recording again. You can change the overlaps and the room sound later in Media Editor.' : 'Listen before you add the recording. Fast and messy sounds different each time.'}</p>
      <div>
        <AiButton type="button" className="btn small-btn" credits={cost('messy')} uses={cost('messy') && ['lessonAudio', 900]} disabled={disabled} onClick={() => onAgain('messy')}>Make it again</AiButton>
        <AiButton type="button" className="btn small-btn" credits={cost('natural')} uses={cost('natural') && ['lessonAudio', 900]} disabled={disabled} onClick={() => onAgain('natural')}>Make it Natural</AiButton>
      </div>
    </div>
  );
}
function Heard({ playing, on }: { playing: boolean; on: () => void }) {
  useEffect(() => { if (playing) on(); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
