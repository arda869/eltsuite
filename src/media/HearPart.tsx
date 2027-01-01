import './part.css';
import { useSyncExternalStore } from 'react';
import { clock, inside, type HeardAt } from '../lib/recordingPart';
import { useLiveAudio } from '../lib/liveAudio';
import { PlayIcon } from './SlimRow';
import { onSoundNow, soundNow, soundsOf, type Sound } from './sounds';

// Under a question that has been checked: the part of the recording with its answer. A teacher’s press plays the part
// for the class, like Play does; a learner’s is heard on its own and isn’t one of the plays that are counted.

const state = () => { const s = soundNow(); return s ? `${s.key}|${s.rules.until ?? ''}|${s.st.playing || s.st.starting}` : ''; };
export function HearPart({ at, taskId, teacher, n, said }: { at: HeardAt; taskId?: string; teacher?: boolean; /** Its number, when its line has more questions. */ n?: React.ReactNode; said: React.ReactNode }) {
  useSyncExternalStore(onSoundNow, state);
  const { mayPlay } = useLiveAudio(), has = (s: Sound) => s.owners > 0 && !!inside(at, s.part), mine = () => soundsOf(at.media, taskId).find(has) ?? soundsOf(at.media).find(has);
  if (!teacher && !mayPlay) return null;
  const now = soundNow(), on = !!now && now.mediaId === at.media && now.rules.until === at.b && (now.st.playing || now.st.starting);
  return (
    <button type="button" className="hear-part" aria-label={`${on ? 'Stop' : 'Hear the part'}, question ${said}, ${clock(Math.floor(at.a))}`} onClick={() => { const s = mine(); if (on) now!.pause(); else if (teacher) s?.playFrom(at.a, at.b); else s?.playApart(at.a, at.b); }}>
      <PlayIcon playing={on} size={12} />{n}<span>{on ? 'Stop' : 'Hear the part'}</span>
    </button>
  );
}
