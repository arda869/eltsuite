import { useContext, useMemo } from 'react';
import { SoundTask } from '../media/HearAlike';
import { MediaPlayer, type ScriptMode } from '../media/Player';
import type { Span } from '../lib/recordingPart';
import type { Manifest, PausePoint, ScriptLine } from '../lib/archive';

type Props = { src: string; /** Its id in the class: a question can be linked to a part of it. */ media?: string; /** Only this part of it. */ part?: Span | null; video?: boolean; title?: string; duration?: number; script?: ScriptLine[]; scriptMode?: ScriptMode; inline?: boolean; size?: string; mute?: string[]; pauses?: PausePoint[] };

// The player of the lesson itself, with a recording that is in the file.
export function OfflineMedia({ src, media, part, video, title, duration = 0, script = [], scriptMode = 'karaoke', inline = false, size = 'm', mute = [], pauses }: Props) {
  // The same name each time its task is opened, so it goes on while another task is open.
  const at = useContext(SoundTask), id = media || `file-${src.length}-${src.slice(-32)}`;
  const manifest = useMemo<Manifest>(() => ({ kind: 'link', url: src, size: 0, video, title, duration, script, pauses }), [src, video, title, duration, script, pauses]);
  const player = <MediaPlayer classId="" itemId={at.itemId} taskId={at.taskId} mediaId={id} manifest={manifest} title={title} scriptMode={script.length ? scriptMode : 'none'} teaching inline={inline} mute={mute} pauses={{}} part={part} />;
  return inline ? <span className={'inline-media im-' + size}>{player}</span> : <div className="task-media">{player}</div>;
}
